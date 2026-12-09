from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from db import get_db
from models import Users
from schemas.analytics import Summary
from services import get_current_user
from services.analytics_handler import build_summary

analytics_router = APIRouter(prefix="/api/v1/analytics", tags=["analytics"])


@analytics_router.get("/summary")
async def get_summary(
    user: Users = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
) -> Summary:
    return await build_summary(session, user.id, datetime.now(timezone.utc))
