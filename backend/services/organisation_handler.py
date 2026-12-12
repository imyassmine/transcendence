from datetime import datetime, time, timedelta, timezone
from uuid import UUID

from sqlalchemy import Select, and_, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from models import Organisations
from schemas.organisations import OrganisationFilters
from services.scoring import LEVEL_RANGES

SORTS = {
    "risk": Organisations.risk,
    "site": func.lower(Organisations.site),
    "type": Organisations.type,
    "first_seen": Organisations.first_seen,
    "last_seen": Organisations.last_seen,
    "emails": Organisations.emails,
}


STATUSES = {
    "todo": and_(
        Organisations.requested_at.is_(None), Organisations.erased_at.is_(None)
    ),
    "pending": and_(
        Organisations.requested_at.is_not(None),
        Organisations.erased_at.is_(None),
    ),
    "erased": Organisations.erased_at.is_not(None),
}


def start_of_day(day) -> datetime:
    return datetime.combine(day, time.min, tzinfo=timezone.utc)


def filtered(
    user_id: UUID, filters: OrganisationFilters
) -> Select[Organisations]:
    query = select(Organisations).where(Organisations.user_id == user_id)
    for word in filters.q.split():
        query = query.where(
            or_(
                Organisations.site.icontains(word, autoescape=True),
                Organisations.domain.icontains(word, autoescape=True),
            )
        )
    if filters.type:
        query = query.where(Organisations.type.in_(filters.type))
    if filters.status:
        query = query.where(or_(*(STATUSES[name] for name in filters.status)))
    low, high = filters.min_risk, filters.max_risk
    if filters.level:
        level_low, level_high = LEVEL_RANGES[filters.level]
        low, high = max(low, level_low), min(high, level_high)
    query = query.where(Organisations.risk.between(low, high))
    if filters.seen_from:
        query = query.where(
            Organisations.last_seen >= start_of_day(filters.seen_from)
        )
    if filters.seen_to:
        end = start_of_day(filters.seen_to) + timedelta(days=1)
        query = query.where(Organisations.last_seen < end)
    return query


def ordered(
    query: Select[Organisations], filters: OrganisationFilters
) -> Select[Organisations]:
    column = SORTS[filters.sort]
    direction = column.asc() if filters.order == "asc" else column.desc()
    return query.order_by(direction, Organisations.site, Organisations.id)


async def search_organisations(
    session: AsyncSession,
    user_id: UUID,
    filters: OrganisationFilters,
    limit: int,
    offset: int,
) -> tuple[int, list[Organisations]]:
    query = filtered(user_id, filters)
    total = await session.scalar(
        select(func.count()).select_from(query.subquery())
    )
    rows = await session.scalars(
        ordered(query, filters).limit(limit).offset(offset)
    )
    return total or 0, list(rows)


async def list_organisations(
    session: AsyncSession, user_id: UUID, filters: OrganisationFilters
) -> list[Organisations]:
    rows = await session.scalars(ordered(filtered(user_id, filters), filters))
    return list(rows)


async def get_organisation(
    session: AsyncSession, user_id: UUID, organisation_id: UUID
) -> Organisations | None:
    return await session.scalar(
        select(Organisations).where(
            Organisations.id == organisation_id,
            Organisations.user_id == user_id,
        )
    )


async def mark_requested(
    session: AsyncSession, org: Organisations
) -> Organisations:
    if org.requested_at is None:
        org.requested_at = datetime.now(timezone.utc)
        await session.commit()
        await session.refresh(org)
    return org


async def mark_erased(
    session: AsyncSession, org: Organisations
) -> Organisations:
    if org.requested_at is None:
        raise ValueError("no request was sent")
    if org.erased_at is None:
        org.erased_at = datetime.now(timezone.utc)
        await session.commit()
        await session.refresh(org)
    return org
