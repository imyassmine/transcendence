from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from db import get_db
from models import Users
from schemas.api_keys import ApiKeyCreate, ApiKeyCreated, ApiKeyOut
from services import get_current_user
from services.api_key_handler import create_key, list_keys, revoke_key

api_key_router = APIRouter(prefix="/api/v1/api-keys", tags=["api-keys"])


@api_key_router.get("")
async def list_api_keys(
    user: Users = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
) -> list[ApiKeyOut]:
    return [ApiKeyOut.model_validate(k) for k in await list_keys(session, user.id)]


@api_key_router.post("", status_code=status.HTTP_201_CREATED)
async def create_api_key(
    data: ApiKeyCreate,
    user: Users = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
) -> ApiKeyCreated:
    created = await create_key(session, user.id, data.name)
    if created is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "too many API keys")
    row, secret = created
    return ApiKeyCreated(**ApiKeyOut.model_validate(row).model_dump(), key=secret)


@api_key_router.delete("/{key_id}", status_code=status.HTTP_204_NO_CONTENT)
async def revoke_api_key(
    key_id: UUID,
    user: Users = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
) -> Response:
    if not await revoke_key(session, user.id, key_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "key not found")
    return Response(status_code=status.HTTP_204_NO_CONTENT)
