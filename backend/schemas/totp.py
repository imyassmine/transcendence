from pydantic import BaseModel, Field, field_validator


class TotpSetupResponse(BaseModel):
    otpauth_uri: str
    secret: str


class TotpCodeRequest(BaseModel):
    code: str = Field(min_length=6, max_length=6)

    @field_validator("code")
    @classmethod
    def code_must_be_digits(cls, value: str) -> str:
        if not (value.isascii() and value.isdigit()):
            raise ValueError("code must be 6 digits")
        return value
