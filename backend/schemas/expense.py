from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import Field, field_validator, model_validator

from schemas.common import (
    MIN_DATE,
    ExpenseCategory,
    InModel,
    MoneyOut,
    OutModel,
    PaymentMethod,
    PositiveMoney,
    RecurrenceType,
    ShortText,
)

Notes = Annotated[str, Field(max_length=1000)]
Tags = Annotated[str, Field(max_length=200)]


def _clean_tags(v: str | None) -> str | None:
    if v is None:
        return None
    tags = [t.strip().lower() for t in v.split(",") if t.strip()]
    return ",".join(dict.fromkeys(tags)) or None


def _check_date(v: date) -> date:
    if v < MIN_DATE:
        raise ValueError("Date is too far in the past")
    return v


class ExpenseIn(InModel):
    amount: PositiveMoney
    category: ExpenseCategory
    description: ShortText | None = None
    notes: Notes | None = None
    payment_method: PaymentMethod = "cash"
    tags: Tags | None = None
    expense_date: date
    is_recurring: bool = False
    recurrence_type: RecurrenceType | None = None

    _tags = field_validator("tags")(classmethod(lambda cls, v: _clean_tags(v)))
    _date = field_validator("expense_date")(classmethod(lambda cls, v: _check_date(v)))

    @model_validator(mode="after")
    def recurrence_consistent(self):
        if self.is_recurring and not self.recurrence_type:
            raise ValueError("recurrence_type is required when is_recurring is true")
        if not self.is_recurring:
            self.recurrence_type = None
        return self


class ExpenseUpdateIn(InModel):
    """PATCH semantics: send only the fields you want to change. null is only allowed for optional text."""
    amount: PositiveMoney = None  # type: ignore[assignment]
    category: ExpenseCategory = None  # type: ignore[assignment]
    description: ShortText | None = None
    notes: Notes | None = None
    payment_method: PaymentMethod = None  # type: ignore[assignment]
    tags: Tags | None = None
    expense_date: date = None  # type: ignore[assignment]
    is_recurring: bool = None  # type: ignore[assignment]
    recurrence_type: RecurrenceType | None = None

    _tags = field_validator("tags")(classmethod(lambda cls, v: _clean_tags(v)))
    _date = field_validator("expense_date")(classmethod(lambda cls, v: _check_date(v)))


class ExpenseOut(OutModel):
    id: int
    amount: MoneyOut
    category: str
    description: str | None
    notes: str | None
    payment_method: str
    tags: str | None
    expense_date: date
    is_recurring: bool
    recurrence_type: str | None
    recurrence_source_id: int | None
    created_at: datetime
    updated_at: datetime


ExpenseSort = Literal["date_desc", "date_asc", "amount_desc", "amount_asc"]
