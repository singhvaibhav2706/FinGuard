"""Monthly budgets and category limits."""
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import delete
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from core.database import get_db
from core.deps import get_current_user, get_user_today
from core.timeutils import prev_month
from models import Budget, CategoryLimit, User
from schemas.budget import BudgetIn, BudgetOut, CategoryLimitsIn
from schemas.common import Month, Year
from services import alert_service
from services import finance_service as fs

router = APIRouter(prefix="/budgets", tags=["Budgets"])


@router.get("/status")
def get_status(year: Year | None = None, month: Month | None = None, user: User = Depends(get_current_user),
               today: date = Depends(get_user_today), db: Session = Depends(get_db)):
    """Budget vs actual for a month (default: current month), including category limits."""
    return fs.budget_status(db, user.id, year or today.year, month or today.month, today)


@router.get("/history")
def get_history(months: int = Query(default=6, ge=1, le=24), user: User = Depends(get_current_user),
                today: date = Depends(get_user_today), db: Session = Depends(get_db)):
    return fs.budget_history(db, user.id, today, months)


@router.put("/{year}/{month}", response_model=BudgetOut)
def upsert_budget(year: Year, month: Month, data: BudgetIn, user: User = Depends(get_current_user),
                  today: date = Depends(get_user_today), db: Session = Depends(get_db)):
    """Create or replace the budget for a month. PUT is idempotent: one budget per month."""
    budget = fs.get_budget(db, user.id, year, month)
    if budget is None:
        budget = Budget(user_id=user.id, year=year, month=month, **data.model_dump())
        db.add(budget)
    else:
        for k, v in data.model_dump().items():
            setattr(budget, k, v)
    try:
        db.commit()
    except IntegrityError:  # concurrent create -> the other request won; apply our values to it
        db.rollback()
        budget = fs.get_budget(db, user.id, year, month)
        for k, v in data.model_dump().items():
            setattr(budget, k, v)
        db.commit()
    if (year, month) == (today.year, today.month):
        alert_service.check_budget_rules(db, user, today)
        db.commit()
    return budget


@router.delete("/{year}/{month}", status_code=status.HTTP_204_NO_CONTENT)
def delete_budget(year: Year, month: Month, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    budget = fs.get_budget(db, user.id, year, month)
    if budget is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Budget not found")
    db.delete(budget)
    db.execute(delete(CategoryLimit).where(CategoryLimit.user_id == user.id, CategoryLimit.year == year,
                                           CategoryLimit.month == month))
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.put("/{year}/{month}/category-limits")
def replace_category_limits(year: Year, month: Month, data: CategoryLimitsIn, user: User = Depends(get_current_user),
                            today: date = Depends(get_user_today), db: Session = Depends(get_db)):
    """Replace the whole set of category limits for a month in ONE transaction."""
    db.execute(delete(CategoryLimit).where(CategoryLimit.user_id == user.id, CategoryLimit.year == year,
                                           CategoryLimit.month == month))
    for lim in data.limits:
        db.add(CategoryLimit(user_id=user.id, year=year, month=month, category=lim.category, limit_amount=lim.limit_amount))
    db.commit()
    if (year, month) == (today.year, today.month):
        alert_service.check_budget_rules(db, user, today)
        db.commit()
    return fs.budget_status(db, user.id, year, month, today)["categories"]


@router.post("/{year}/{month}/copy-previous", response_model=BudgetOut, status_code=status.HTTP_201_CREATED)
def copy_previous(year: Year, month: Month, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Start a month with last month's budget and category limits."""
    if fs.get_budget(db, user.id, year, month):
        raise HTTPException(status.HTTP_409_CONFLICT, "This month already has a budget")
    py, pm = prev_month(year, month)
    prev = fs.get_budget(db, user.id, py, pm)
    if prev is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No budget found for the previous month")
    budget = Budget(user_id=user.id, year=year, month=month, total_budget=prev.total_budget,
                    daily_estimate=prev.daily_estimate, savings_goal=prev.savings_goal)
    db.add(budget)
    for lim in fs.get_category_limits(db, user.id, py, pm):
        db.add(CategoryLimit(user_id=user.id, year=year, month=month, category=lim.category, limit_amount=lim.limit_amount))
    db.commit()
    return budget
