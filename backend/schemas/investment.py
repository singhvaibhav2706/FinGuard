from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import Field

from schemas.common import InModel, InvestmentType, MoneyOut, OutModel, PositiveMoney

Frequency = Literal["monthly", "quarterly", "yearly", "one-time"]


class InvestmentIn(InModel):
    name: Annotated[str, Field(min_length=1, max_length=100)]
    type: InvestmentType
    amount: PositiveMoney
    frequency: Frequency = "monthly"
    start_date: date | None = None
    notes: Annotated[str, Field(max_length=1000)] | None = None


class InvestmentUpdateIn(InModel):
    name: Annotated[str, Field(min_length=1, max_length=100)] = None  # type: ignore[assignment]
    type: InvestmentType = None  # type: ignore[assignment]
    amount: PositiveMoney = None  # type: ignore[assignment]
    frequency: Frequency = None  # type: ignore[assignment]
    start_date: date | None = None
    notes: Annotated[str, Field(max_length=1000)] | None = None


class InvestmentOut(OutModel):
    id: int
    name: str
    type: str
    amount: MoneyOut
    frequency: str
    start_date: date | None
    notes: str | None
    created_at: datetime
