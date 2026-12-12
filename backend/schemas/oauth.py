from pydantic import BaseModel, EmailStr


class GoogleProfile(BaseModel):
    sub: str
    name: str | None = None
    email: EmailStr
    email_verified: bool
