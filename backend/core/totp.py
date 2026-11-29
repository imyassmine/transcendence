import hmac
import time

import pyotp
from cryptography.fernet import Fernet

from core import get_config

_fernet = Fernet(get_config().TOTP_ENCRYPTION_KEY)
TOTP_INTERVAL = 30


def generate_secret() -> str:
    """Generates shared secret"""
    return pyotp.random_base32()


def encrypt_secret(secret: str) -> str:
    return _fernet.encrypt(secret.encode()).decode()


def decrypt_secret(token: str) -> str:
    return _fernet.decrypt(token.encode()).decode()


def provisioning_uri(secret: str, email: str) -> str:
    return pyotp.TOTP(secret).provisioning_uri(
        name=email, issuer_name="Transcendence"
    )


def verify_code(secret: str, code: str, last_step: int | None) -> int | None:
    totp = pyotp.TOTP(secret)
    current_step = int(time.time() / TOTP_INTERVAL)
    for step in range(current_step - 1, current_step + 2):
        if last_step is not None and step <= last_step:
            continue
        if hmac.compare_digest(code, totp.at(step * TOTP_INTERVAL)):
            return step
    return None
