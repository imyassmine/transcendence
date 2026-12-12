import os
from pathlib import Path

import httpx

# KV v2: the API path contains "data/" (the CLI hides it).
LOGIN_PATH = "/v1/auth/approle/login"
SECRET_PATH = "/v1/secret/data/transcendence/backend"
CREDENTIALS_DIR = Path("/run/vault")
TIMEOUT_SECONDS = 5.0


class VaultError(RuntimeError):
    """Raised when the secrets cannot be read from Vault."""


def read_backend_secrets() -> dict[str, str]:
    """Log in with AppRole, then read the backend secrets from Vault."""
    try:
        addr = os.environ["VAULT_ADDR"].rstrip("/")
        credentials = {
            "role_id": (CREDENTIALS_DIR / "role_id").read_text().strip(),
            "secret_id": (CREDENTIALS_DIR / "secret_id").read_text().strip(),
        }
    except (KeyError, OSError) as exc:
        raise VaultError(f"cannot read Vault credentials: {exc}") from None

    try:
        with httpx.Client(base_url=addr, timeout=TIMEOUT_SECONDS) as client:
            login = client.post(LOGIN_PATH, json=credentials)
            login.raise_for_status()
            token = login.json()["auth"]["client_token"]
            response = client.get(
                SECRET_PATH, headers={"X-Vault-Token": token}
            )
            response.raise_for_status()
            return response.json()["data"]["data"]
    except (httpx.HTTPError, KeyError, ValueError) as exc:
        raise VaultError(f"cannot read secrets from Vault: {exc}") from exc
