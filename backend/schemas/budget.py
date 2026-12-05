from pydantic import model_validator

from schemas.common import ExpenseCategory, InModel, MoneyOut, NonNegativeMoney, OutModel, PositiveMoney


class BudgetIn(InModel):
    total_budget: PositiveMoney
    daily_estimate: NonNegativeMoney = 0
    savings_goal: NonNegativeMoney = 0

    @model_validator(mode="after")
    def sane(self):
        if self.daily_estimate > self.total_budget:
            raise ValueError("daily_estimate cannot be larger than the monthly budget")
        return self


class BudgetOut(OutModel):
    id: int
    year: int
    month: int
    total_budget: MoneyOut
    daily_estimate: MoneyOut
    savings_goal: MoneyOut


class CategoryLimitIn(InModel):
    category: ExpenseCategory
    limit_amount: PositiveMoney


class CategoryLimitsIn(InModel):
    limits: list[CategoryLimitIn]

    @model_validator(mode="after")
    def unique_categories(self):
        cats = [lim.category for lim in self.limits]
        if len(cats) != len(set(cats)):
            raise ValueError("Each category can only have one limit")
        return self
