import csv
import io
import os
from datetime import datetime, timedelta, timezone
from urllib.parse import parse_qs, urlsplit

import httpx
import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.router import app
from app.v1.scan_api import get_session_factory
from core import create_access_token
from db import Base, get_db
from models import Notifications, Organisations, Scans, Users
from services import gmail_client
from services.export_handler import COLUMNS

TEST_DB_URL = os.environ.get("TEST_DB_URL", "")
NOW = datetime.now(timezone.utc)

pytestmark = [
    pytest.mark.anyio,
    pytest.mark.skipif(not TEST_DB_URL, reason="TEST_DB_URL is not set"),
]

ROWS = [
    ("Netflix", "netflix.com", "streaming", 30, 400, 5),
    ("PayPal", "paypal.com", "finance", 85, 900, 12),
    ("Zalando", "zalando.fr", "shopping", 55, 20, 8),
    ("Facebook", "facebook.com", "social", 72, 3, 30),
    ("Le Monde", "lemonde.fr", "news", 15, 700, 2),
]


def gmail_message(sender, subject, days_ago, unsubscribe=False):
    date = NOW - timedelta(days=days_ago)
    headers = [
        {"name": "From", "value": sender},
        {"name": "Subject", "value": subject},
    ]
    if unsubscribe:
        headers.append({"name": "List-Unsubscribe", "value": "<x@y.z>"})
    millis = int(date.timestamp() * 1000)
    return {"internalDate": str(millis), "payload": {"headers": headers}}


MESSAGES = {
    "m1": gmail_message("Netflix <info@mail.netflix.com>", "Welcome", 30),
    "m2": gmail_message(
        "PayPal <service@paypal.com>", "Confirm your account", 900
    ),
    "m3": gmail_message("friend@gmail.com", "Welcome home", 5),
    "m4": gmail_message("shop@unknown-shop.fr", "Your order", 400, True),
    "m5": gmail_message("news@netflix.com", "Welcome back", 10),
}


def google_handler(messages, token_status=200, gmail_status=200):
    def handler(request):
        if request.url.host == "oauth2.googleapis.com":
            if token_status != 200:
                return httpx.Response(token_status, json={})
            return httpx.Response(200, json={"access_token": "tok"})
        assert request.headers["authorization"] == "Bearer tok"
        if gmail_status != 200:
            return httpx.Response(gmail_status, json={})
        if request.url.path.endswith("/messages"):
            ids = [{"id": key} for key in messages]
            return httpx.Response(200, json={"messages": ids})
        return httpx.Response(
            200, json=messages[request.url.path.split("/")[-1]]
        )

    return handler


def use_google(monkeypatch, handler):
    def new_client():
        return httpx.AsyncClient(transport=httpx.MockTransport(handler))

    monkeypatch.setattr(gmail_client, "new_http_client", new_client)


@pytest.fixture
async def factory():
    assert TEST_DB_URL.endswith("_test")
    engine = create_async_engine(TEST_DB_URL)
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.drop_all)
        await connection.run_sync(Base.metadata.create_all)
    yield async_sessionmaker(engine, expire_on_commit=False)
    app.dependency_overrides.clear()
    await engine.dispose()


async def make_user(factory, email="me@example.com"):
    async with factory() as session:
        user = Users(name="Me", email=email)
        session.add(user)
        await session.commit()
        return user


def make_client(factory, user=None):
    async def override_db():
        async with factory() as session:
            yield session

    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[get_session_factory] = lambda: factory
    client = httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="https://api.test"
    )
    if user:
        token = create_access_token(user.id)
        client.cookies.set(
            "access_token", token, domain="api.test", path="/api"
        )
    return client


async def add_organisations(factory, user, rows=ROWS):
    async with factory() as session:
        for site, domain, kind, risk, days, emails in rows:
            last = NOW - timedelta(days=days)
            session.add(
                Organisations(
                    user_id=user.id,
                    site=site,
                    domain=domain,
                    type=kind,
                    risk=risk,
                    found=["name", "email"],
                    signals=["welcome"],
                    emails=emails,
                    marketing=False,
                    first_seen=last - timedelta(days=100),
                    last_seen=last,
                )
            )
        await session.commit()


@pytest.fixture
async def user(factory):
    owner = await make_user(factory)
    await add_organisations(factory, owner)
    return owner


@pytest.fixture
async def client(factory, user):
    async with make_client(factory, user) as http:
        yield http


async def sites(client, **params):
    response = await client.get("/api/v1/organisations", params=params)
    assert response.status_code == 200
    return [item["site"] for item in response.json()["items"]]


async def test_search_defaults_to_highest_risk_first(client):
    assert await sites(client) == [
        "PayPal",
        "Facebook",
        "Zalando",
        "Netflix",
        "Le Monde",
    ]


async def test_search_text_matches_site_or_domain_words(client):
    assert await sites(client, q="pay") == ["PayPal"]
    assert await sites(client, q="lemonde") == ["Le Monde"]
    assert await sites(client, q="monde fr") == ["Le Monde"]
    assert await sites(client, q="ZALANDO") == ["Zalando"]
    assert await sites(client, q="nothing") == []


async def test_search_text_treats_wildcards_literally(client):
    assert await sites(client, q="%") == []
    assert await sites(client, q="_") == []


async def test_search_filters_by_type_level_and_range(client):
    assert await sites(client, type=["finance", "social"]) == [
        "PayPal",
        "Facebook",
    ]
    assert await sites(client, level="high") == ["PayPal", "Facebook"]
    assert await sites(client, level="medium") == ["Zalando"]
    assert await sites(client, level="low") == ["Netflix", "Le Monde"]
    assert await sites(client, min_risk=50, max_risk=80) == [
        "Facebook",
        "Zalando",
    ]
    assert await sites(client, level="high", max_risk=80) == ["Facebook"]


async def test_search_filters_by_last_email_date(client):
    today = NOW.date()
    recent = (today - timedelta(days=30)).isoformat()
    old = (today - timedelta(days=600)).isoformat()
    assert await sites(client, seen_from=recent) == ["Facebook", "Zalando"]
    assert await sites(client, seen_to=old) == ["PayPal", "Le Monde"]
    day = (today - timedelta(days=3)).isoformat()
    assert await sites(client, seen_from=day, seen_to=day) == ["Facebook"]


async def test_search_sorts_in_both_directions(client):
    asc = await sites(client, sort="site", order="asc")
    assert asc == ["Facebook", "Le Monde", "Netflix", "PayPal", "Zalando"]
    desc = await sites(client, sort="emails", order="desc")
    assert desc[:2] == ["Facebook", "PayPal"]
    oldest = await sites(client, sort="last_seen", order="asc")
    assert oldest[0] == "PayPal"


async def test_search_paginates_and_reports_total(client):
    response = await client.get(
        "/api/v1/organisations", params={"limit": 2, "offset": 2}
    )
    body = response.json()
    assert body["total"] == 5
    assert body["limit"] == 2
    assert body["offset"] == 2
    assert [item["site"] for item in body["items"]] == ["Zalando", "Netflix"]


async def test_search_total_ignores_pagination_but_not_filters(client):
    response = await client.get(
        "/api/v1/organisations", params={"level": "high", "limit": 1}
    )
    body = response.json()
    assert body["total"] == 2
    assert len(body["items"]) == 1


@pytest.mark.parametrize(
    "params",
    [
        {"limit": 0},
        {"limit": 101},
        {"offset": -1},
        {"sort": "nope"},
        {"order": "sideways"},
        {"type": "bogus"},
        {"level": "extreme"},
        {"min_risk": 101},
        {"seen_from": "yesterday"},
    ],
)
async def test_search_rejects_invalid_parameters(client, params):
    response = await client.get("/api/v1/organisations", params=params)
    assert response.status_code == 422


async def test_search_only_returns_my_organisations(factory, client):
    other = await make_user(factory, "other@example.com")
    await add_organisations(
        factory, other, [("Secret", "secret.io", "tech", 99, 1, 1)]
    )
    assert "Secret" not in await sites(client)
    assert await sites(client, q="secret") == []


async def test_export_csv_respects_filters(client):
    response = await client.get(
        "/api/v1/organisations/export", params={"level": "high"}
    )
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/csv")
    disposition = response.headers["content-disposition"]
    assert disposition.startswith('attachment; filename="organisations-')
    assert disposition.endswith('.csv"')
    text = response.content.decode("utf-8-sig")
    rows = list(csv.reader(io.StringIO(text)))
    assert tuple(rows[0]) == COLUMNS
    assert [row[0] for row in rows[1:]] == ["PayPal", "Facebook"]
    assert rows[1][4] == "high"
    assert rows[1][5] == "name;email"


async def test_export_csv_neutralises_spreadsheet_formulas(
    factory, user, client
):
    evil = [('=HYPERLINK("http://x")', "evil.com", "other", 50, 1, 1)]
    await add_organisations(factory, user, evil)
    response = await client.get("/api/v1/organisations/export")
    text = response.content.decode("utf-8-sig")
    cells = [row[0] for row in csv.reader(io.StringIO(text))]
    assert '\'=HYPERLINK("http://x")' in cells
    assert not any(cell.startswith("=") for cell in cells)


async def test_export_json_contains_levels_and_count(client):
    response = await client.get(
        "/api/v1/organisations/export", params={"format": "json"}
    )
    assert response.headers["content-type"] == "application/json"
    assert response.headers["content-disposition"].endswith('.json"')
    body = response.json()
    assert body["count"] == 5
    assert body["organisations"][0]["site"] == "PayPal"
    assert body["organisations"][0]["level"] == "high"
    assert isinstance(body["organisations"][0]["found"], list)


async def test_export_rejects_unknown_format(client):
    response = await client.get(
        "/api/v1/organisations/export", params={"format": "xml"}
    )
    assert response.status_code == 422


async def test_summary_aggregates_everything(client):
    response = await client.get("/api/v1/analytics/summary")
    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 5
    assert body["average_risk"] == 51
    assert body["levels"] == {"low": 2, "medium": 1, "high": 2}
    assert body["dormant"] == 3
    assert [item["type"] for item in body["types"]] == [
        "finance",
        "news",
        "shopping",
        "social",
        "streaming",
    ]
    assert [item["site"] for item in body["top"]] == [
        "PayPal",
        "Facebook",
        "Zalando",
        "Netflix",
        "Le Monde",
    ]
    assert body["years"][-1]["year"] == NOW.year
    assert sum(item["count"] for item in body["years"]) == 5
    assert body["last_scan"] is None


async def test_summary_for_empty_account(factory):
    user = await make_user(factory)
    async with make_client(factory, user) as http:
        body = (await http.get("/api/v1/analytics/summary")).json()
    assert body["total"] == 0
    assert body["average_risk"] == 0
    assert body["levels"] == {"low": 0, "medium": 0, "high": 0}
    assert body["types"] == []
    assert body["years"] == []
    assert body["top"] == []


async def test_summary_limits_top_to_five(factory):
    user = await make_user(factory)
    rows = [(f"Org{n}", f"org{n}.com", "tech", n, 1, 1) for n in range(8)]
    await add_organisations(factory, user, rows)
    async with make_client(factory, user) as http:
        body = (await http.get("/api/v1/analytics/summary")).json()
    assert [item["site"] for item in body["top"]] == [
        "Org7",
        "Org6",
        "Org5",
        "Org4",
        "Org3",
    ]


@pytest.mark.parametrize(
    "path",
    [
        "/api/v1/organisations",
        "/api/v1/organisations/export",
        "/api/v1/analytics/summary",
        "/api/v1/scans/latest",
        "/api/v1/scans/connect",
        "/api/v1/scans/callback",
    ],
)
async def test_every_endpoint_requires_login(factory, path):
    async with make_client(factory) as http:
        assert (await http.get(path)).status_code == 401


async def start_scan(client, code="abc", state=None):
    if state is None:
        connect = await client.get("/api/v1/scans/connect")
        assert connect.status_code == 302
        query = parse_qs(urlsplit(connect.headers["location"]).query)
        state = query["state"][0]
    return await client.get(
        "/api/v1/scans/callback", params={"code": code, "state": state}
    )


async def test_connect_redirects_to_google_with_gmail_scope(factory):
    user = await make_user(factory)
    async with make_client(factory, user) as http:
        response = await http.get("/api/v1/scans/connect")
    location = urlsplit(response.headers["location"])
    query = parse_qs(location.query)
    assert location.netloc == "accounts.google.com"
    assert query["client_id"] == ["test-client-id"]
    assert query["scope"] == [
        "https://www.googleapis.com/auth/gmail.readonly"
    ]
    assert query["redirect_uri"] == [
        "https://localhost:8443/api/v1/scans/callback"
    ]
    assert query["response_type"] == ["code"]
    assert (
        "gmail_state=" + query["state"][0] in response.headers["set-cookie"]
    )


async def test_full_scan_finds_scores_and_saves_organisations(
    factory, monkeypatch
):
    user = await make_user(factory)
    use_google(monkeypatch, google_handler(MESSAGES))
    async with make_client(factory, user) as http:
        response = await start_scan(http)
        assert response.status_code == 303
        assert response.headers["location"] == "/dashboard"
        scan = (await http.get("/api/v1/scans/latest")).json()
        found = (await http.get("/api/v1/organisations")).json()
        summary = (await http.get("/api/v1/analytics/summary")).json()
    assert scan["status"] == "completed"
    assert scan["error"] is None
    assert scan["messages_scanned"] == 5
    assert scan["organisations_found"] == 3
    assert scan["organisations_new"] == 3
    assert scan["finished_at"] is not None
    by_domain = {item["domain"]: item for item in found["items"]}
    assert set(by_domain) == {"netflix.com", "paypal.com", "unknown-shop.fr"}
    assert by_domain["netflix.com"]["type"] == "streaming"
    assert by_domain["netflix.com"]["emails"] == 2
    assert by_domain["paypal.com"]["type"] == "finance"
    assert by_domain["unknown-shop.fr"]["site"] == "Unknown Shop"
    assert by_domain["unknown-shop.fr"]["marketing"] is True
    assert by_domain["unknown-shop.fr"]["signals"] == ["order"]
    assert all(0 < item["risk"] <= 100 for item in found["items"])
    assert found["items"][0]["domain"] == "paypal.com"
    assert summary["total"] == 3
    assert summary["last_scan"]["status"] == "completed"


async def test_scan_creates_a_notification(factory, monkeypatch):
    user = await make_user(factory)
    use_google(monkeypatch, google_handler(MESSAGES))
    async with make_client(factory, user) as http:
        await start_scan(http)
    async with factory() as session:
        rows = (await session.execute(select(Notifications))).scalars().all()
    assert [row.message for row in rows] == ["Gmail scan completed"]
    assert rows[0].user_id == user.id


async def test_scanning_twice_updates_instead_of_duplicating(
    factory, monkeypatch
):
    user = await make_user(factory)
    use_google(monkeypatch, google_handler(MESSAGES))
    async with make_client(factory, user) as http:
        await start_scan(http)
        await start_scan(http)
        scan = (await http.get("/api/v1/scans/latest")).json()
        found = (await http.get("/api/v1/organisations")).json()
    assert found["total"] == 3
    assert scan["organisations_found"] == 3
    assert scan["organisations_new"] == 0
    async with factory() as session:
        scans = (await session.execute(select(Scans))).scalars().all()
    assert len(scans) == 2


async def test_second_scan_keeps_older_data(factory, monkeypatch):
    user = await make_user(factory)
    use_google(monkeypatch, google_handler(MESSAGES))
    async with make_client(factory, user) as http:
        await start_scan(http)
        newer = {"m9": gmail_message("a@netflix.com", "Welcome", 1)}
        use_google(monkeypatch, google_handler(newer))
        await start_scan(http)
        found = (await http.get("/api/v1/organisations")).json()
    by_domain = {item["domain"]: item for item in found["items"]}
    assert by_domain["netflix.com"]["emails"] == 2
    assert "paypal.com" in by_domain
    last = datetime.fromisoformat(by_domain["netflix.com"]["last_seen"])
    assert (NOW - last).days <= 1


async def test_failed_gmail_access_marks_scan_failed(factory, monkeypatch):
    user = await make_user(factory)
    use_google(monkeypatch, google_handler({}, gmail_status=401))
    async with make_client(factory, user) as http:
        response = await start_scan(http)
        scan = (await http.get("/api/v1/scans/latest")).json()
    assert response.status_code == 303
    assert scan["status"] == "failed"
    assert scan["error"] == "gmail_unauthorized"
    assert scan["organisations_found"] == 0
    async with factory() as session:
        rows = (await session.execute(select(Notifications))).scalars().all()
    assert [row.message for row in rows] == ["Gmail scan failed"]


async def test_callback_rejects_wrong_state(factory, monkeypatch):
    user = await make_user(factory)
    use_google(monkeypatch, google_handler(MESSAGES))
    async with make_client(factory, user) as http:
        await http.get("/api/v1/scans/connect")
        response = await start_scan(http, state="forged")
        latest = (await http.get("/api/v1/scans/latest")).json()
    assert response.headers["location"] == "/dashboard?scan_error=state"
    assert latest is None


async def test_callback_without_prior_connect_is_rejected(factory):
    user = await make_user(factory)
    async with make_client(factory, user) as http:
        response = await start_scan(http, state="anything")
    assert response.headers["location"] == "/dashboard?scan_error=state"


async def test_callback_reports_denied_consent(factory):
    user = await make_user(factory)
    async with make_client(factory, user) as http:
        response = await http.get(
            "/api/v1/scans/callback", params={"error": "access_denied"}
        )
    assert response.headers["location"] == "/dashboard?scan_error=denied"


async def test_callback_reports_failed_token_exchange(factory, monkeypatch):
    user = await make_user(factory)
    use_google(monkeypatch, google_handler(MESSAGES, token_status=400))
    async with make_client(factory, user) as http:
        response = await start_scan(http)
        latest = (await http.get("/api/v1/scans/latest")).json()
    assert response.headers["location"] == "/dashboard?scan_error=oauth"
    assert latest is None


async def test_only_one_scan_runs_per_user(factory, monkeypatch):
    user = await make_user(factory)
    use_google(monkeypatch, google_handler(MESSAGES))
    async with factory() as session:
        session.add(Scans(user_id=user.id))
        await session.commit()
    async with make_client(factory, user) as http:
        response = await start_scan(http)
        latest = (await http.get("/api/v1/scans/latest")).json()
    assert response.headers["location"] == "/dashboard"
    assert latest["status"] == "running"
    async with factory() as session:
        scans = (await session.execute(select(Scans))).scalars().all()
        found = (await session.execute(select(Organisations))).scalars().all()
    assert len(scans) == 1
    assert found == []


async def test_stale_running_scan_is_expired_and_replaced(
    factory, monkeypatch
):
    user = await make_user(factory)
    use_google(monkeypatch, google_handler(MESSAGES))
    async with factory() as session:
        stale = Scans(user_id=user.id)
        stale.started_at = NOW - timedelta(minutes=30)
        session.add(stale)
        await session.commit()
    async with make_client(factory, user) as http:
        before = (await http.get("/api/v1/scans/latest")).json()
        await start_scan(http)
        after = (await http.get("/api/v1/scans/latest")).json()
    assert before["status"] == "failed"
    assert before["error"] == "interrupted"
    assert after["status"] == "completed"


async def test_scans_are_private_to_each_user(factory, monkeypatch):
    first = await make_user(factory)
    second = await make_user(factory, "second@example.com")
    use_google(monkeypatch, google_handler(MESSAGES))
    async with make_client(factory, first) as http:
        await start_scan(http)
    async with make_client(factory, second) as http:
        assert (await http.get("/api/v1/scans/latest")).json() is None
        assert (await http.get("/api/v1/organisations")).json()["total"] == 0
