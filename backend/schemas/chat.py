from datetime import datetime
from typing import Annotated

from pydantic import Field

from schemas.common import InModel, OutModel


class ChatIn(InModel):
    message: Annotated[str, Field(min_length=1, max_length=1000)]


class ChatMessageOut(OutModel):
    id: int
    role: str
    content: str
    status: str
    created_at: datetime
