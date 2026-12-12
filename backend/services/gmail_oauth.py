from urllib.parse import urlencode, urljoin

import httpx

from core import get_config
from services.gmail_client import GmailError

GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.readonly"
CALLBACK_PATH = "/api/v1/scans/callback"


def is_configured() -> bool:
    config = get_config()
    return all(
        [
            config.GOOGLE_CLIENT_ID,
            config.GOOGLE_CLIENT_SECRET,
            config.GOOGLE_REDIRECT_URI,
        ]
    )


def redirect_uri() -> str:
    return urljoin(get_config().GOOGLE_REDIRECT_URI, CALLBACK_PATH)


def authorize_url(state: str) -> str:
    params = {
        "client_id": get_config().GOOGLE_CLIENT_ID,
        "redirect_uri": redirect_uri(),
        "response_type": "code",
        "scope": GMAIL_SCOPE,
        "access_type": "online",
        "state": state,
    }
    return f"{GOOGLE_AUTH_URL}?{urlencode(params)}"


async def exchange_code(http: httpx.AsyncClient, code: str) -> str:
    config = get_config()
    try:
        response = await http.post(
            GOOGLE_TOKEN_URL,
            data={
                "code": code,
                "client_id": config.GOOGLE_CLIENT_ID,
                "client_secret": config.GOOGLE_CLIENT_SECRET,
                "redirect_uri": redirect_uri(),
                "grant_type": "authorization_code",
            },
        )
        response.raise_for_status()
        return response.json()["access_token"]
    except (httpx.HTTPError, KeyError, ValueError) as error:
        raise GmailError("oauth_failed") from error
