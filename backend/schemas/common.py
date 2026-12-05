"""Reusable field types and base classes for request/response validation."""
from datetime import date
from decimal import Decimal
from typing import Annotated, Generic, TypeVar

from pydantic import BaseModel, ConfigDict, Field, PlainSerializer

from core.constants import EXPENSE_CATEGORIES, INCOME_SOURCES, INVESTMENT_TYPES, PAYMENT_METHODS, RECURRENCE_TYPES, USER_TYPES

# Money coming IN: positive, at most 2 decimal places, at most ₹99,99,99,999.99.
PositiveMoney = Annotated[Decimal, Field(gt=0, max_digits=12, decimal_places=2)]
NonNegativeMoney = Annotated[Decimal, Field(ge=0, max_digits=12, decimal_places=2)]
# Money going OUT: sent to the browser as a plain JSON number (not a string).
MoneyOut = Annotated[Decimal, PlainSerializer(lambda v: float(v), return_type=float, when_used="json")]


def _literal(values):
    from typing import Literal
    return Literal[tuple(values)]  # type: ignore[valid-type]


ExpenseCategory = _literal(EXPENSE_CATEGORIES.keys())
PaymentMethod = _literal(PAYMENT_METHODS)
IncomeSource = _literal(INCOME_SOURCES)
UserType = _literal(USER_TYPES)
InvestmentType = _literal(INVESTMENT_TYPES)
RecurrenceType = _literal(RECURRENCE_TYPES)

ShortText = Annotated[str, Field(max_length=200)]
Year = Annotated[int, Field(ge=2000, le=2100)]
Month = Annotated[int, Field(ge=1, le=12)]
MIN_DATE = date(2000, 1, 1)


class InModel(BaseModel):
    """Base for request bodies: trims strings and rejects unknown fields."""
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")


class OutModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


T = TypeVar("T")


class Page(BaseModel, Generic[T]):
    items: list[T]
    total: int
    page: int
    page_size: int
    pages: int


class Message(BaseModel):
    message: str
