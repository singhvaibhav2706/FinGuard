from datetime import datetime
from typing import Annotated

from pydantic import EmailStr, Field, field_validator

from schemas.common import InModel, OutModel

# bcrypt only looks at the first 72 BYTES, so longer passwords are rejected instead of truncated.
Password = Annotated[str, Field(min_length=8, max_length=72)]


def _check_password(v: str) -> str:
    if len(v.encode("utf-8")) > 72:
        raise ValueError("Password is too long (max 72 bytes)")
    if v.strip() != v or not any(c.isalpha() for c in v) or not any(c.isdigit() for c in v):
        raise ValueError("Password must contain letters and numbers, without leading/trailing spaces")
    return v


class RegisterIn(InModel):
    name: Annotated[str, Field(min_length=1, max_length=100)]
    email: EmailStr
    password: Password

    @field_validator("email")
    @classmethod
    def lower_email(cls, v: str) -> str:
        return v.lower()

    _pw = field_validator("password")(classmethod(lambda cls, v: _check_password(v)))


class LoginIn(InModel):
    email: EmailStr
    password: Annotated[str, Field(min_length=1, max_length=200)]

    @field_validator("email")
    @classmethod
    def lower_email(cls, v: str) -> str:
        return v.lower()


class ChangePasswordIn(InModel):
    current_password: Annotated[str, Field(min_length=1, max_length=200)]
    new_password: Password

    _pw = field_validator("new_password")(classmethod(lambda cls, v: _check_password(v)))


class UserOut(OutModel):
    id: int
    name: str
    email: str
    user_type: str
    timezone: str
    onboarded_at: datetime | None
    created_at: datetime


class TokenOut(OutModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserOut
