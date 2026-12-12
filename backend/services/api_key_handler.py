import hashlib
import secrets
from datetime import datetime, timedelta, timezone
from uuid import UUID

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from models import ApiKeys, Users

KEY_PREFIX = "tr_"
PREFIX_LENGTH = 7
MAX_KEYS = 20
TOUCH_EVERY = timedelta(minutes=1)


def hash_key(key: str) -> str:
    return hashlib.sha256(key.encode()).hexdigest()


async def list_keys(session: AsyncSession, user_id: UUID) -> list[ApiKeys]:
    rows = await session.scalars(
        select(ApiKeys)
        .where(ApiKeys.user_id == user_id)
        .order_by(ApiKeys.created_at.desc())
    )
    return list(rows)


async def create_key(
    session: AsyncSession, user_id: UUID, name: str
) -> tuple[ApiKeys, str] | None:
    if len(await list_keys(session, user_id)) >= MAX_KEYS:
        return None
    secret = KEY_PREFIX + secrets.token_urlsafe(24)
    row = ApiKeys(
        user_id=user_id,
        name=name,
        prefix=secret[:PREFIX_LENGTH],
        key_hash=hash_key(secret),
    )
    session.add(row)
    await session.commit()
    await session.refresh(row)
    return row, secret


async def revoke_key(
    session: AsyncSession, user_id: UUID, key_id: UUID
) -> bool:
    result = await session.execute(
        delete(ApiKeys).where(ApiKeys.id == key_id, ApiKeys.user_id == user_id)
    )
    await session.commit()
    return result.rowcount > 0


async def user_from_key(session: AsyncSession, key: str) -> Users | None:
    row = await session.scalar(
        select(ApiKeys).where(ApiKeys.key_hash == hash_key(key))
    )
    if row is None:
        return None
    now = datetime.now(timezone.utc)
    if row.last_used_at is None or now - row.last_used_at > TOUCH_EVERY:
        row.last_used_at = now
        await session.commit()
    return await session.get(Users, row.user_id)
