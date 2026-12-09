import asyncio
from dataclasses import dataclass
from datetime import datetime, timezone
from email.utils import parseaddr

import httpx

GMAIL_API = "https://gmail.googleapis.com/gmail/v1/users/me/messages"
HEADERS = ("From", "Subject", "List-Unsubscribe")
RETRY_STATUSES = {429, 500, 502, 503, 504}
RATE_REASONS = {"rateLimitExceeded", "userRateLimitExceeded"}
ATTEMPTS = 4
BACKOFF_SECONDS = 0.5
PAGE_SIZE = 500
CONCURRENCY = 5


class GmailError(Exception):
    def __init__(self, code: str) -> None:
        super().__init__(code)
        self.code = code


@dataclass(frozen=True)
class Mail:
    sender: str
    subject: str
    date: datetime
    unsubscribe: bool


def new_http_client() -> httpx.AsyncClient:
    return httpx.AsyncClient(timeout=20)


def is_rate_limited(response: httpx.Response) -> bool:
    if response.status_code in RETRY_STATUSES:
        return True
    if response.status_code != 403:
        return False
    try:
        errors = response.json()["error"]["errors"]
        return any(item.get("reason") in RATE_REASONS for item in errors)
    except (ValueError, KeyError, TypeError, AttributeError):
        return False


def parse_mail(data: dict) -> Mail | None:
    payload = data.get("payload") or {}
    headers = {
        item["name"].lower(): item["value"]
        for item in payload.get("headers", [])
    }
    sender = parseaddr(headers.get("from", ""))[1].strip().lower()
    if "@" not in sender:
        return None
    try:
        millis = int(data["internalDate"])
    except (KeyError, TypeError, ValueError):
        return None
    return Mail(
        sender=sender,
        subject=headers.get("subject", ""),
        date=datetime.fromtimestamp(millis / 1000, tz=timezone.utc),
        unsubscribe="list-unsubscribe" in headers,
    )


class GmailClient:
    def __init__(self, http: httpx.AsyncClient, token: str) -> None:
        self.http = http
        self.headers = {"Authorization": f"Bearer {token}"}

    async def get(self, url: str, params: dict) -> dict | None:
        for attempt in range(ATTEMPTS):
            try:
                response = await self.http.get(
                    url, params=params, headers=self.headers
                )
            except httpx.HTTPError as error:
                raise GmailError("gmail_unavailable") from error
            if not is_rate_limited(response):
                break
            await asyncio.sleep(BACKOFF_SECONDS * 2**attempt)
        return self.read(response)

    @staticmethod
    def read(response: httpx.Response) -> dict | None:
        if response.status_code == 200:
            return response.json()
        if response.status_code == 404:
            return None
        if response.status_code == 401:
            raise GmailError("gmail_unauthorized")
        if response.status_code == 403 and not is_rate_limited(response):
            raise GmailError("gmail_forbidden")
        raise GmailError("gmail_unavailable")

    async def list_ids(self, query: str, limit: int) -> list[str]:
        ids: list[str] = []
        page_token = None
        while len(ids) < limit:
            params = {
                "q": query,
                "maxResults": min(PAGE_SIZE, limit - len(ids)),
            }
            if page_token:
                params["pageToken"] = page_token
            data = await self.get(GMAIL_API, params) or {}
            ids += [item["id"] for item in data.get("messages", [])]
            page_token = data.get("nextPageToken")
            if not page_token:
                break
        return ids[:limit]

    async def fetch(self, message_id: str) -> Mail | None:
        params = {
            "format": "metadata",
            "metadataHeaders": list(HEADERS),
            "fields": "internalDate,payload/headers",
        }
        data = await self.get(f"{GMAIL_API}/{message_id}", params)
        return parse_mail(data) if data else None

    async def fetch_many(self, ids: list[str]) -> list[Mail]:
        gate = asyncio.Semaphore(CONCURRENCY)

        async def fetch_one(message_id: str) -> Mail | None:
            async with gate:
                return await self.fetch(message_id)

        results = await asyncio.gather(
            *(fetch_one(item) for item in ids), return_exceptions=True
        )
        mails = []
        for result in results:
            if isinstance(result, BaseException):
                raise result
            if result is not None:
                mails.append(result)
        return mails
