from datetime import date, datetime

from pydantic import field_validator, model_validator

from schemas.common import MIN_DATE, IncomeSource, InModel, MoneyOut, OutModel, PositiveMoney, RecurrenceType, ShortText


def _check_date(v: date) -> date:
    if v < MIN_DATE:
        raise ValueError("Date is too far in the past")
    return v


class IncomeIn(InModel):
    amount: PositiveMoney
    source: IncomeSource
    description: ShortText | None = None
    income_date: date
    is_recurring: bool = False
    recurrence_type: RecurrenceType | None = None

    _date = field_validator("income_date")(classmethod(lambda cls, v: _check_date(v)))

    @model_validator(mode="after")
    def recurrence_consistent(self):
        if self.is_recurring and not self.recurrence_type:
            raise ValueError("recurrence_type is required when is_recurring is true")
        if not self.is_recurring:
            self.recurrence_type = None
        return self


class IncomeUpdateIn(InModel):
    amount: PositiveMoney = None  # type: ignore[assignment]
    source: IncomeSource = None  # type: ignore[assignment]
    description: ShortText | None = None
    income_date: date = None  # type: ignore[assignment]
    is_recurring: bool = None  # type: ignore[assignment]
    recurrence_type: RecurrenceType | None = None

    _date = field_validator("income_date")(classmethod(lambda cls, v: _check_date(v)))


class IncomeOut(OutModel):
    id: int
    amount: MoneyOut
    source: str
    description: str | None
    income_date: date
    is_recurring: bool
    recurrence_type: str | None
    recurrence_source_id: int | None
    created_at: datetime
    updated_at: datetime
