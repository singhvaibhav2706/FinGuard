"""Income ledger CRUD."""
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from core.database import get_db
from core.deps import get_current_user, get_user_today
from models import Income, User
from routers._crud import ensure_not_future, get_owned, paginate
from schemas.common import IncomeSource, Page
from schemas.income import IncomeIn, IncomeOut, IncomeUpdateIn

router = APIRouter(prefix="/incomes", tags=["Incomes"])


@router.get("", response_model=Page[IncomeOut])
def list_incomes(
    start: date | None = None,
    end: date | None = None,
    source: list[IncomeSource] | None = Query(default=None),
    sort: str = Query(default="date_desc", pattern="^(date_desc|date_asc|amount_desc|amount_asc)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(Income).where(Income.user_id == user.id)
    if start:
        stmt = stmt.where(Income.income_date >= start)
    if end:
        stmt = stmt.where(Income.income_date <= end)
    if source:
        stmt = stmt.where(Income.source.in_(source))
    order = {
        "date_desc": (Income.income_date.desc(), Income.id.desc()), "date_asc": (Income.income_date.asc(), Income.id.asc()),
        "amount_desc": (Income.amount.desc(), Income.id.desc()), "amount_asc": (Income.amount.asc(), Income.id.asc()),
    }[sort]
    return paginate(db, stmt.order_by(*order), page, page_size)


@router.post("", response_model=IncomeOut, status_code=status.HTTP_201_CREATED)
def create_income(data: IncomeIn, user: User = Depends(get_current_user), today: date = Depends(get_user_today),
                  db: Session = Depends(get_db)):
    ensure_not_future(data.income_date, today, "income_date")
    income = Income(user_id=user.id, **data.model_dump())
    db.add(income)
    db.commit()
    return income


@router.get("/{income_id}", response_model=IncomeOut)
def get_income(income_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return get_owned(db, Income, income_id, user.id, "Income")


@router.patch("/{income_id}", response_model=IncomeOut)
def update_income(income_id: int, data: IncomeUpdateIn, user: User = Depends(get_current_user),
                  today: date = Depends(get_user_today), db: Session = Depends(get_db)):
    income = get_owned(db, Income, income_id, user.id, "Income")
    changes = data.model_dump(exclude_unset=True)
    ensure_not_future(changes.get("income_date"), today, "income_date")  # only if the date is being changed
    if income.recurrence_source_id is not None and changes.get("is_recurring"):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT,
                            "This entry was generated from a recurring income; edit the original instead")
    for key, value in changes.items():
        setattr(income, key, value)
    if income.is_recurring and not income.recurrence_type:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "recurrence_type is required when is_recurring is true")
    if not income.is_recurring:
        income.recurrence_type = None
    db.commit()
    return income


@router.delete("/{income_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_income(income_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.delete(get_owned(db, Income, income_id, user.id, "Income"))
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
