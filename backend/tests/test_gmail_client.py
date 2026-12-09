import httpx
import pytest

from services import gmail_client
from services.gmail_client import GmailClient, GmailError, parse_mail

pytestmark = pytest.mark.anyio


def message(sender, subject="Welcome", millis=1700000000000, extra=None):
    headers = [
        {"name": "From", "value": sender},
        {"name": "Subject", "value": subject},
    ]
    headers += extra or []
    return {"internalDate": str(millis), "payload": {"headers": headers}}


def client_for(handler):
    http = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    return GmailClient(http, "token-123")


@pytest.fixture(autouse=True)
def no_backoff(monkeypatch):
    monkeypatch.setattr(gmail_client, "BACKOFF_SECONDS", 0)


def test_parse_mail_reads_sender_subject_date_and_unsubscribe():
    data = message(
        '"Spotify" <No-Reply@Spotify.com>',
        extra=[{"name": "List-Unsubscribe", "value": "<mailto:x@y.z>"}],
    )
    mail = parse_mail(data)
    assert mail.sender == "no-reply@spotify.com"
    assert mail.subject == "Welcome"
    assert mail.unsubscribe is True
    assert mail.date.year == 2023


def test_parse_mail_rejects_unusable_messages():
    assert parse_mail(message("nobody")) is None
    assert parse_mail({"payload": {}}) is None
    assert parse_mail({"internalDate": "abc", "payload": {}}) is None


async def test_list_ids_follows_pages_and_respects_limit():
    pages = {
        None: {"messages": [{"id": "a"}, {"id": "b"}], "nextPageToken": "p2"},
        "p2": {"messages": [{"id": "c"}, {"id": "d"}]},
    }
    seen = []

    def handler(request):
        seen.append(dict(request.url.params))
        token = request.url.params.get("pageToken")
        return httpx.Response(200, json=pages[token])

    gmail = client_for(handler)
    assert await gmail.list_ids("q", 10) == ["a", "b", "c", "d"]
    assert await gmail.list_ids("q", 3) == ["a", "b", "c"]
    assert seen[0]["q"] == "q"


async def test_requests_carry_the_bearer_token():
    def handler(request):
        assert request.headers["authorization"] == "Bearer token-123"
        return httpx.Response(200, json={})

    assert await client_for(handler).list_ids("q", 5) == []


async def test_fetch_many_skips_deleted_messages():
    def handler(request):
        if request.url.path.endswith("/gone"):
            return httpx.Response(404, json={})
        return httpx.Response(200, json=message("a@shop.com"))

    mails = await client_for(handler).fetch_many(["one", "gone", "two"])
    assert [mail.sender for mail in mails] == ["a@shop.com", "a@shop.com"]


async def test_fetch_requests_only_needed_headers():
    def handler(request):
        params = request.url.params
        assert params["format"] == "metadata"
        assert params.get_list("metadataHeaders") == [
            "From",
            "Subject",
            "List-Unsubscribe",
        ]
        return httpx.Response(200, json=message("a@shop.com"))

    assert await client_for(handler).fetch("x") is not None


@pytest.mark.parametrize(
    ("status", "code"),
    [
        (401, "gmail_unauthorized"),
        (403, "gmail_forbidden"),
        (400, "gmail_unavailable"),
    ],
)
async def test_http_errors_become_gmail_errors(status, code):
    gmail = client_for(lambda request: httpx.Response(status, json={}))
    with pytest.raises(GmailError) as raised:
        await gmail.list_ids("q", 5)
    assert raised.value.code == code


async def test_rate_limits_are_retried_then_succeed():
    calls = []

    def handler(request):
        calls.append(1)
        if len(calls) < 3:
            return httpx.Response(429, json={})
        return httpx.Response(200, json={"messages": [{"id": "a"}]})

    assert await client_for(handler).list_ids("q", 5) == ["a"]
    assert len(calls) == 3


async def test_rate_limit_403_is_retried_not_forbidden():
    calls = []
    body = {"error": {"errors": [{"reason": "userRateLimitExceeded"}]}}

    def handler(request):
        calls.append(1)
        if len(calls) == 1:
            return httpx.Response(403, json=body)
        return httpx.Response(200, json={"messages": []})

    assert await client_for(handler).list_ids("q", 5) == []
    assert len(calls) == 2


async def test_persistent_rate_limit_gives_up():
    gmail = client_for(lambda request: httpx.Response(429, json={}))
    with pytest.raises(GmailError) as raised:
        await gmail.list_ids("q", 5)
    assert raised.value.code == "gmail_unavailable"


async def test_network_failure_becomes_unavailable():
    def handler(request):
        raise httpx.ConnectError("boom")

    with pytest.raises(GmailError) as raised:
        await client_for(handler).list_ids("q", 5)
    assert raised.value.code == "gmail_unavailable"


async def test_fetch_many_propagates_errors():
    gmail = client_for(lambda request: httpx.Response(401, json={}))
    with pytest.raises(GmailError):
        await gmail.fetch_many(["a", "b"])
