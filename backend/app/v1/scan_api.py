import secrets
from typing import Annotated

from fastapi import APIRouter, Cookie, Depends, HTTPException, status
from fastapi.responses import RedirectResponse
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker
from starlette.background import BackgroundTask

from db import get_db
from db.base import AsyncSessionLocal
from models import Users
from schemas.scans import ScanOut
from services import get_current_user, gmail_client, gmail_oauth
from services.gmail_client import GmailError
from services.scan_handler import begin_scan, latest_scan, run_scan

STATE_COOKIE = "gmail_state"
STATE_COOKIE_PATH = "/api/v1/scans"
DASHBOARD = "/dashboard"

scan_router = APIRouter(prefix="/api/v1/scans", tags=["scans"])


def get_session_factory() -> async_sessionmaker[AsyncSession]:
    return AsyncSessionLocal


def valid_state(state: str | None, cookie: str | None) -> bool:
    if not state or not cookie:
        return False
    return secrets.compare_digest(state.encode(), cookie.encode())


def back_to_dashboard(
    query: str = "", task: BackgroundTask | None = None
) -> RedirectResponse:
    response = RedirectResponse(
        DASHBOARD + query, status_code=status.HTTP_303_SEE_OTHER
    )
    response.background = task
    response.delete_cookie(
        key=STATE_COOKIE,
        path=STATE_COOKIE_PATH,
        httponly=True,
        secure=True,
        samesite="lax",
    )
    return response


@scan_router.get("/connect", dependencies=[Depends(get_current_user)])
async def connect_gmail() -> RedirectResponse:
    if not gmail_oauth.is_configured():
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google OAuth not configured",
        )
    state = secrets.token_urlsafe(32)
    response = RedirectResponse(
        gmail_oauth.authorize_url(state), status_code=status.HTTP_302_FOUND
    )
    response.set_cookie(
        key=STATE_COOKIE,
        value=state,
        httponly=True,
        secure=True,
        samesite="lax",
        max_age=600,
        path=STATE_COOKIE_PATH,
    )
    return response


@scan_router.get("/callback")
async def gmail_callback(
    user: Users = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
    factory: async_sessionmaker[AsyncSession] = Depends(get_session_factory),
    code: str | None = None,
    state: str | None = None,
    error: str | None = None,
    gmail_state: Annotated[str | None, Cookie()] = None,
) -> RedirectResponse:
    if error:
        return back_to_dashboard("?scan_error=denied")
    if not code or not valid_state(state, gmail_state):
        return back_to_dashboard("?scan_error=state")
    try:
        async with gmail_client.new_http_client() as http:
            token = await gmail_oauth.exchange_code(http, code)
    except GmailError:
        return back_to_dashboard("?scan_error=oauth")
    scan = await begin_scan(session, user.id)
    if scan is None:
        return back_to_dashboard()
    task = BackgroundTask(run_scan, factory, scan.id, user.id, token)
    return back_to_dashboard(task=task)


@scan_router.get("/latest")
async def get_latest_scan(
    user: Users = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
) -> ScanOut | None:
    scan = await latest_scan(session, user.id)
    return ScanOut.model_validate(scan) if scan else None
