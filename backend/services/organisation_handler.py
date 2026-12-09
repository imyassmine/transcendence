from datetime import datetime, time, timedelta, timezone
from uuid import UUID

from sqlalchemy import Select, func, or_, select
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
