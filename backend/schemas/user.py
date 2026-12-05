from typing import Annotated

from pydantic import Field, field_validator

from core.timeutils import is_valid_timezone
from schemas.common import InModel, UserType


class UserUpdateIn(InModel):
    # "= None" defaults + non-optional types: a field may be OMITTED, but sending null is rejected.
    name: Annotated[str, Field(min_length=1, max_length=100)] = None  # type: ignore[assignment]
    user_type: UserType = None  # type: ignore[assignment]
    timezone: Annotated[str, Field(max_length=64)] = None  # type: ignore[assignment]

    @field_validator("timezone")
    @classmethod
    def valid_tz(cls, v: str) -> str:
        if not is_valid_timezone(v):
            raise ValueError("Unknown timezone (use an IANA name such as Asia/Kolkata)")
        return v
