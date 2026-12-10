from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from core import (
    decrypt_secret,
    encrypt_secret,
    generate_secret,
    provisioning_uri,
    verify_code,
)
from db import get_db
from models import Users
from schemas import TotpCodeRequest, TotpSetupResponse
from services import get_current_user

doublefa_router = APIRouter(prefix="/api/v1/auth/2fa")


@doublefa_router.post("/setup")
async def setup(
    user: Users = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
) -> TotpSetupResponse:
    if user.totp_enabled:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="2fa already enabled"
        )
    if user.hashed_pwd is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="2fa is only available for password accounts",
        )
    secret = generate_secret()
    user.totp_secret_enc = encrypt_secret(secret)
    await session.commit()
    return TotpSetupResponse(
        otpauth_uri=provisioning_uri(secret, user.email), secret=secret
    )


@doublefa_router.post("/enable", status_code=status.HTTP_204_NO_CONTENT)
async def enable(
    code_request: TotpCodeRequest,
    user: Users = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
) -> None:
    if user.totp_secret_enc is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="2fa setup required",
        )
    step = verify_code(
        decrypt_secret(user.totp_secret_enc),
        code_request.code,
        user.totp_last_step,
    )
    if step is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid code"
        )
    user.totp_last_step = step
    user.totp_enabled = True
    await session.commit()


@doublefa_router.post("/disable", status_code=status.HTTP_204_NO_CONTENT)
async def disable(
    code_request: TotpCodeRequest,
    user: Users = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
) -> None:
    if not user.totp_enabled or user.totp_secret_enc is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="2fa not enabled"
        )
    step = verify_code(
        decrypt_secret(user.totp_secret_enc),
        code_request.code,
        user.totp_last_step,
    )
    if step is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid code"
        )
    user.totp_enabled = False
    user.totp_secret_enc = None
    user.totp_last_step = None
    await session.commit()
