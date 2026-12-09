from datetime import datetime, timezone
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.ext.asyncio import AsyncSession

from db import get_db
from models import Users
from schemas.organisations import (
    OrganisationFilters,
    OrganisationOut,
    OrganisationPage,
)
from services import get_current_user
from services.export_handler import render_csv, render_json
from services.organisation_handler import (
    list_organisations,
    search_organisations,
)

organisation_router = APIRouter(
    prefix="/api/v1/organisations", tags=["organisations"]
)


@organisation_router.get("")
async def search(
    filters: Annotated[OrganisationFilters, Query()],
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    user: Users = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
) -> OrganisationPage:
    total, rows = await search_organisations(
        session, user.id, filters, limit, offset
    )
    return OrganisationPage(
        items=[OrganisationOut.model_validate(row) for row in rows],
        total=total,
        limit=limit,
        offset=offset,
    )


@organisation_router.get("/export")
async def export(
    filters: Annotated[OrganisationFilters, Query()],
    file_format: Literal["csv", "json"] = Query("csv", alias="format"),
    user: Users = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
) -> Response:
    rows = await list_organisations(session, user.id, filters)
    now = datetime.now(timezone.utc)
    if file_format == "csv":
        body, media_type = render_csv(rows), "text/csv; charset=utf-8"
    else:
        body, media_type = render_json(rows, now), "application/json"
    filename = f"organisations-{now.date().isoformat()}.{file_format}"
    return Response(
        content=body,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
