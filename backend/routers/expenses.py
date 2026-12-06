"""Expense CRUD with search, filters, sorting and pagination."""
import logging
from datetime import date
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from core.database import get_db
from core.deps import get_current_user, get_user_today
from core.timeutils import month_bounds, week_bounds
from models import Expense, User
from routers._crud import ensure_not_future, get_owned, paginate
from schemas.common import ExpenseCategory, Page, PaymentMethod
from schemas.expense import ExpenseIn, ExpenseOut, ExpenseSort, ExpenseUpdateIn
from services import alert_service
from services import finance_service as fs

router = APIRouter(prefix="/expenses", tags=["Expenses"])
log = logging.getLogger(__name__)

SORTS = {
    "date_desc": (Expense.expense_date.desc(), Expense.id.desc()),
    "date_asc": (Expense.expense_date.asc(), Expense.id.asc()),
    "amount_desc": (Expense.amount.desc(), Expense.id.desc()),
    "amount_asc": (Expense.amount.asc(), Expense.id.asc()),
}


def _run_checks(db: Session, user: User, expense: Expense, today: date, anomaly: bool) -> None:
    """Alert checks after a change. A failing check is logged, never breaks the save."""
    try:
        if anomaly:
            alert_service.check_anomaly(db, user, expense)
        if (expense.expense_date.year, expense.expense_date.month) == (today.year, today.month):
            alert_service.check_budget_rules(db, user, today)
        db.commit()
    except Exception:
        db.rollback()
        log.exception("alert checks failed for user_id=%s", user.id)


@router.get("", response_model=Page[ExpenseOut])
def list_expenses(
    start: date | None = None,
    end: date | None = None,
    category: list[ExpenseCategory] | None = Query(default=None),
    payment_method: list[PaymentMethod] | None = Query(default=None),
    q: str | None = Query(default=None, max_length=100, description="Search description, notes and tags"),
    min_amount: Decimal | None = Query(default=None, ge=0),
    max_amount: Decimal | None = Query(default=None, ge=0),
    recurring_only: bool = False,
    sort: ExpenseSort = "date_desc",
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(Expense).where(Expense.user_id == user.id)
    if start:
        stmt = stmt.where(Expense.expense_date >= start)
    if end:
        stmt = stmt.where(Expense.expense_date <= end)
    if category:
        stmt = stmt.where(Expense.category.in_(category))
    if payment_method:
        stmt = stmt.where(Expense.payment_method.in_(payment_method))
    if min_amount is not None:
        stmt = stmt.where(Expense.amount >= min_amount)
    if max_amount is not None:
        stmt = stmt.where(Expense.amount <= max_amount)
    if recurring_only:
        stmt = stmt.where(Expense.is_recurring.is_(True))
    if q:
        # Parameterised LIKE (SQLAlchemy binds the value) -> no SQL injection; wildcards escaped.
        term = "%" + q.lower().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
        stmt = stmt.where(or_(
            Expense.description.ilike(term, escape="\\"), Expense.notes.ilike(term, escape="\\"),
            Expense.tags.ilike(term, escape="\\"), Expense.category.ilike(term, escape="\\"),
        ))
    return paginate(db, stmt.order_by(*SORTS[sort]), page, page_size)


@router.get("/summary")
def expense_summary(user: User = Depends(get_current_user), today: date = Depends(get_user_today),
                    db: Session = Depends(get_db)):
    """Today / this week / this month totals for the expenses page header."""
    ws, we = week_bounds(today)
    ms, me = month_bounds(today.year, today.month)
    out = {}
    for key, (s, e) in {"today": (today, today), "this_week": (ws, we), "this_month": (ms, me)}.items():
        out[key] = {"total": float(fs.sum_expenses(db, user.id, s, e)), "count": fs.count_expenses(db, user.id, s, e),
                    "start": s.isoformat(), "end": e.isoformat()}
    return out


@router.post("", response_model=ExpenseOut, status_code=status.HTTP_201_CREATED)
def create_expense(data: ExpenseIn, user: User = Depends(get_current_user), today: date = Depends(get_user_today),
                   db: Session = Depends(get_db)):
    ensure_not_future(data.expense_date, today, "expense_date")
    expense = Expense(user_id=user.id, **data.model_dump())
    db.add(expense)
    db.commit()
    _run_checks(db, user, expense, today, anomaly=True)
    return expense


@router.get("/{expense_id}", response_model=ExpenseOut)
def get_expense(expense_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return get_owned(db, Expense, expense_id, user.id, "Expense")


@router.patch("/{expense_id}", response_model=ExpenseOut)
def update_expense(expense_id: int, data: ExpenseUpdateIn, user: User = Depends(get_current_user),
                   today: date = Depends(get_user_today), db: Session = Depends(get_db)):
    expense = get_owned(db, Expense, expense_id, user.id, "Expense")
    changes = data.model_dump(exclude_unset=True)
    ensure_not_future(changes.get("expense_date"), today, "expense_date")  # only if the date is being changed
    if expense.recurrence_source_id is not None and changes.get("is_recurring"):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT,
                            "This entry was generated from a recurring expense; edit the original instead")
    for key, value in changes.items():
        setattr(expense, key, value)
    if expense.is_recurring and not expense.recurrence_type:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "recurrence_type is required when is_recurring is true")
    if not expense.is_recurring:
        expense.recurrence_type = None
    db.commit()
    _run_checks(db, user, expense, today, anomaly=False)
    return expense


@router.delete("/{expense_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_expense(expense_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.delete(get_owned(db, Expense, expense_id, user.id, "Expense"))
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
