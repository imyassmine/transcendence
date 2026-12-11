#!/bin/sh
# One-shot Vault bootstrap, run by the "vault-init" compose service.
# Idempotent: safe to run at every "docker compose up".
set -eu

STATE_DIR=/vault/state
CREDS_DIR=/vault/creds
ENV_FILE=/vault/.env
UNSEAL_KEY_FILE="$STATE_DIR/unseal_key"
ROOT_TOKEN_FILE="$STATE_DIR/root_token"

# Value of a KEY=value line of the .env file (surrounding quotes removed).
env_value() {
  value=$(grep -E "^$1=" "$ENV_FILE" | head -n 1 | cut -d= -f2- \
    | sed -e "s/^[\"']//" -e "s/[\"']\$//")
  if [ -z "$value" ]; then
    echo "$1 is missing in .env" >&2
    exit 1
  fi
  printf '%s' "$value"
}

# One field of "vault status" (Initialized or Sealed); empty if unreachable.
status_field() {
  vault status 2>/dev/null | awk -v field="$1" '$1 == field { print $2 }'
}

echo "Waiting for Vault..."
tries=0
until [ -n "$(status_field Initialized)" ]; do
  tries=$((tries + 1))
  if [ "$tries" -ge 60 ]; then
    echo "Vault is unreachable" >&2
    exit 1
  fi
  sleep 1
done

# 1. Initialize (first start only). Keys go to a private volume, never to the logs.
if [ "$(status_field Initialized)" = "false" ]; then
  echo "Initializing Vault..."
  (
    umask 077
    vault operator init -key-shares=1 -key-threshold=1 > "$STATE_DIR/init.out"
    awk '/^Unseal Key 1:/ { print $NF }' "$STATE_DIR/init.out" > "$UNSEAL_KEY_FILE"
    awk '/^Initial Root Token:/ { print $NF }' "$STATE_DIR/init.out" > "$ROOT_TOKEN_FILE"
    rm -f "$STATE_DIR/init.out"
  )
fi

if [ ! -s "$UNSEAL_KEY_FILE" ] || [ ! -s "$ROOT_TOKEN_FILE" ]; then
  echo "Vault is initialized but its keys are missing." >&2
  echo "Remove the vault_data and vault_state volumes to start over." >&2
  exit 1
fi

# 2. Unseal (needed at every Vault restart).
if [ "$(status_field Sealed)" = "true" ]; then
  echo "Unsealing Vault..."
  vault operator unseal "$(cat "$UNSEAL_KEY_FILE")" > /dev/null
fi

VAULT_TOKEN=$(cat "$ROOT_TOKEN_FILE")
export VAULT_TOKEN

# 3. Enable the KV v2 engine and the AppRole method (only if missing).
vault secrets list | grep -q '^secret/' \
  || vault secrets enable -path=secret kv-v2 > /dev/null
vault auth list | grep -q '^approle/' \
  || vault auth enable approle > /dev/null

# 4. Copy the secrets of .env into Vault (.env stays the source of truth).
JWT_SECRET=$(env_value JWT_SECRET)
TOTP_ENCRYPTION_KEY=$(env_value TOTP_ENCRYPTION_KEY)
GOOGLE_CLIENT_ID=$(env_value GOOGLE_CLIENT_ID)
GOOGLE_CLIENT_SECRET=$(env_value GOOGLE_CLIENT_SECRET)
vault kv put secret/transcendence/backend \
  JWT_SECRET="$JWT_SECRET" \
  TOTP_ENCRYPTION_KEY="$TOTP_ENCRYPTION_KEY" \
  GOOGLE_CLIENT_ID="$GOOGLE_CLIENT_ID" \
  GOOGLE_CLIENT_SECRET="$GOOGLE_CLIENT_SECRET" > /dev/null

# 5. Policy + AppRole: the backend can only read its own secrets.
vault policy write backend-read - > /dev/null <<'EOF'
path "secret/data/transcendence/backend" {
  capabilities = ["read"]
}
EOF
vault write auth/approle/role/backend \
  token_policies=backend-read token_ttl=1h token_max_ttl=4h > /dev/null

# 6. Hand the AppRole credentials to the backend through a shared volume.
vault read -field=role_id auth/approle/role/backend/role-id > "$CREDS_DIR/role_id"
vault write -f -field=secret_id auth/approle/role/backend/secret-id > "$CREDS_DIR/secret_id"
chmod 644 "$CREDS_DIR/role_id" "$CREDS_DIR/secret_id"

echo "Vault is ready."