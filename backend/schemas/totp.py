from typing import Annotated

from pydantic import AfterValidator, BaseModel, Field


def _digits_only(value: str) -> str:
    if not (value.isascii() and value.isdigit()):
        raise ValueError("code must be 6 digits")
    return value


TotpCode = Annotated[
    str, Field(min_length=6, max_length=6), AfterValidator(_digits_only)
]


class TotpSetupResponse(BaseModel):
    otpauth_uri: str
    secret: str


class TotpCodeRequest(BaseModel):
    code: TotpCode
