import pyotp
import pytest
from sqlalchemy import select

from models import Users
from test_findings_api import (  # noqa: F401
    TEST_DB_URL,
    add_organisations,
    factory,
    make_client,
    make_user,
)

pytestmark = [
    pytest.mark.anyio,
    pytest.mark.skipif(not TEST_DB_URL, reason="TEST_DB_URL is not set"),
]

ORGS = "/api/v1/organisations"


async def setup(factory):
    user = await make_user(factory)
    await add_organisations(factory, user)
    client = make_client(factory, user)
    first = (await client.get(ORGS)).json()["items"][0]
    return user, client, first


async def test_new_organisation_is_todo(factory):
    _, client, org = await setup(factory)
    assert org["status"] == "todo"
    assert org["requested_at"] is None


async def test_request_then_erased_lifecycle(factory):
    _, client, org = await setup(factory)
    url = f"{ORGS}/{org['id']}"

    early = await client.post(f"{url}/erased")
    assert early.status_code == 409

    sent = (await client.post(f"{url}/request")).json()
    assert sent["status"] == "pending"
    again = (await client.post(f"{url}/request")).json()
    assert again["requested_at"] == sent["requested_at"]

    done = (await client.post(f"{url}/erased")).json()
    assert done["status"] == "erased"
    assert (await client.get(url)).json()["status"] == "erased"


async def test_status_filter(factory):
    _, client, org = await setup(factory)
    await client.post(f"{ORGS}/{org['id']}/request")
    pending = (await client.get(ORGS, params={"status": "pending"})).json()
    todo = (await client.get(ORGS, params={"status": "todo"})).json()
    assert pending["total"] == 1
    assert todo["total"] == 4


async def test_organisation_is_private_and_missing_is_404(factory):
    _, client, org = await setup(factory)
    other = make_client(factory, await make_user(factory, "other@example.com"))
    for method in (other.get, other.post):
        url = f"{ORGS}/{org['id']}" + ("" if method == other.get else "/request")
        assert (await method(url)).status_code == 404
    missing = "00000000-0000-0000-0000-000000000000"
    assert (await client.get(f"{ORGS}/{missing}")).status_code == 404


async def test_api_key_lifecycle_and_auth(factory):
    _, client, _ = await setup(factory)
    created = (await client.post("/api/v1/api-keys", json={"name": "cli"})).json()
    assert created["key"].startswith("tr_")
    assert created["prefix"] == created["key"][:7]

    listed = (await client.get("/api/v1/api-keys")).json()
    assert len(listed) == 1 and "key" not in listed[0]

    anonymous = make_client(factory)
    assert (await anonymous.get(ORGS)).status_code == 401
    ok = await anonymous.get(ORGS, headers={"X-API-Key": created["key"]})
    assert ok.status_code == 200 and ok.json()["total"] == 5
    bad = await anonymous.get(ORGS, headers={"X-API-Key": "tr_nope"})
    assert bad.status_code == 401
    assert (await client.get("/api/v1/api-keys")).json()[0]["last_used_at"]

    gone = await client.delete(f"/api/v1/api-keys/{created['id']}")
    assert gone.status_code == 204
    revoked = await anonymous.get(ORGS, headers={"X-API-Key": created["key"]})
    assert revoked.status_code == 401
    assert (await client.delete(f"/api/v1/api-keys/{created['id']}")).status_code == 404


async def test_api_key_name_is_validated(factory):
    _, client, _ = await setup(factory)
    assert (await client.post("/api/v1/api-keys", json={"name": " "})).status_code == 422


async def test_profile_update_export_and_delete(factory):
    user, client, _ = await setup(factory)
    renamed = await client.patch("/api/v1/auth/me", json={"name": "New Name"})
    assert renamed.json()["name"] == "New Name"
    assert (await client.patch("/api/v1/auth/me", json={"name": ""})).status_code == 422

    exported = await client.get("/api/v1/auth/me/export")
    body = exported.json()
    assert "attachment" in exported.headers["content-disposition"]
    assert body["account"]["name"] == "New Name"
    assert len(body["organisations"]) == 5

    assert (await client.delete("/api/v1/auth/me")).status_code == 204
    async with factory() as session:
        assert await session.get(Users, user.id) is None


async def test_two_factor_setup_enable_login_disable(factory):
    async with factory() as session:
        from services import register_user
        from schemas import RegisterRequest

        await register_user(
            session,
            RegisterRequest(name="T", email="t@example.com", password="password123"),
        )
        await session.commit()
    client = make_client(factory)
    login = {"email": "t@example.com", "password": "password123"}
    assert (await client.post("/api/v1/auth/login", json=login)).status_code == 200
    assert (await client.get("/api/v1/auth/me")).json()["totp_enabled"] is False

    secret = (await client.post("/api/v1/auth/2fa/setup")).json()["secret"]
    totp = pyotp.TOTP(secret)
    assert (await client.post("/api/v1/auth/2fa/enable", json={"code": "000000"})).status_code == 400
    code = totp.now()
    assert (await client.post("/api/v1/auth/2fa/enable", json={"code": code})).status_code == 204
    assert (await client.get("/api/v1/auth/me")).json()["totp_enabled"] is True

    fresh = make_client(factory)
    needs = await fresh.post("/api/v1/auth/login", json=login)
    assert needs.status_code == 401 and needs.json()["detail"] == "2fa required"
    replay = await fresh.post("/api/v1/auth/login", json={**login, "code": code})
    assert replay.status_code == 401

    async with factory() as session:
        user = await session.scalar(select(Users).where(Users.email == "t@example.com"))
        user.totp_last_step = 0
        await session.commit()
    bad = await client.post("/api/v1/auth/2fa/disable", json={"code": "000000"})
    assert bad.status_code == 400
    ok = await client.post("/api/v1/auth/2fa/disable", json={"code": totp.now()})
    assert ok.status_code == 204
    assert (await fresh.post("/api/v1/auth/login", json=login)).status_code == 200
