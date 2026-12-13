#!/bin/sh

set -eu # Le script s'arrête si une commande échoue ou si une variable n'est pas définie
umask 077

STATE_DIR=/vault/state
CREDS_DIR=/vault/creds
ENV_FILE=/vault/.env
UNSEAL_KEY_FILE="$STATE_DIR/unseal_key"
ROOT_TOKEN_FILE="$STATE_DIR/root_token"

# récupère et print la valeur d'une variable d'env à partir de son nom
env_value() {
  value=$(grep -E "^$1=" "$ENV_FILE" | tail -n 1 | cut -d= -f2- \
    | sed -e "s/^[\"']//" -e "s/[\"']\$//")
  if [ -z "$value" ]; then
    echo "$1 is missing in .env" >&2
    exit 1
  fi
  printf '%s' "$value"
}

# récupère et print la valeur d'un champ de vault status à partir de son nom
status_field() {
  vault status 2>/dev/null | awk -v field="$1" '$1 == field { print $2 }'
}

# initialise vault si pas encore fait
# génère une clé de dévérouillage et un token root, et les stocke dans des fichiers
if [ "$(status_field Initialized)" = "false" ]; then
  echo "Initializing Vault..."
  vault operator init -key-shares=1 -key-threshold=1 > "$STATE_DIR/init.out"
  awk '/^Unseal Key 1:/ { print $NF }' "$STATE_DIR/init.out" > "$UNSEAL_KEY_FILE"
  awk '/^Initial Root Token:/ { print $NF }' "$STATE_DIR/init.out" > "$ROOT_TOKEN_FILE"
  rm -f "$STATE_DIR/init.out"
fi

# vérifie que les fichiers de clés existent et ne sont pas vides
if [ ! -s "$UNSEAL_KEY_FILE" ] || [ ! -s "$ROOT_TOKEN_FILE" ]; then
  echo "Vault is initialized but its keys are missing." >&2
  exit 1
fi

# dévérouille vault si nécessaire
if [ "$(status_field Sealed)" = "true" ]; then
  echo "Unsealing Vault..."
  vault operator unseal "$(cat "$UNSEAL_KEY_FILE")" > /dev/null
fi

# une variable exportée est transmise aux sous-processus, ce qui permet à vault d'utiliser le token root pour les commandes suivantes
VAULT_TOKEN=$(cat "$ROOT_TOKEN_FILE")
export VAULT_TOKEN

# liste les secrets et active le moteur de secrets kv-v2 si ils n'existent pas encore
vault secrets list | grep -q '^secret/' \
  || vault secrets enable -path=secret kv-v2 > /dev/null
# liste les méthodes d'authentification et active AppRole si elle n'est pas encore activée
vault auth list | grep -q '^approle/' \
  || vault auth enable approle > /dev/null

# Copie les secrets du backend depuis le fichier .env dans le moteur de secrets kv-v2 de Vault
JWT_SECRET=$(env_value JWT_SECRET)
TOTP_ENCRYPTION_KEY=$(env_value TOTP_ENCRYPTION_KEY)
GOOGLE_CLIENT_ID=$(env_value GOOGLE_CLIENT_ID)
GOOGLE_CLIENT_SECRET=$(env_value GOOGLE_CLIENT_SECRET)
vault kv put secret/transcendence/backend \
  JWT_SECRET="$JWT_SECRET" \
  TOTP_ENCRYPTION_KEY="$TOTP_ENCRYPTION_KEY" \
  GOOGLE_CLIENT_ID="$GOOGLE_CLIENT_ID" \
  GOOGLE_CLIENT_SECRET="$GOOGLE_CLIENT_SECRET" > /dev/null

# Donne au backend l'accès en lecture aux secrets du moteur kv-v2 de Vault
vault policy write backend-read - > /dev/null <<'EOF'
path "secret/data/transcendence/backend" {
  capabilities = ["read"]
}
EOF
# Crée un rôle AppRole pour le backend avec la politique backend-read et des durées de vie pour le token
vault write auth/approle/role/backend \
  token_policies=backend-read token_ttl=1h token_max_ttl=4h > /dev/null

# Récupère le role_id et le secret_id du rôle AppRole et les stocke dans des fichiers pour que le backend puisse les utiliser
vault read -field=role_id auth/approle/role/backend/role-id > "$CREDS_DIR/role_id"
vault write -f -field=secret_id auth/approle/role/backend/secret-id > "$CREDS_DIR/secret_id"
chmod 644 "$CREDS_DIR/role_id" "$CREDS_DIR/secret_id"

echo "Vault is ready."