"""One request that returns everything the dashboard shows, all computed from the database."""
import logging
from datetime import date

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from core.database import get_db
from core.deps import get_current_user, get_user_today
from core.timeutils import month_bounds
from models import Alert, User
from services import finance_service as fs
from services import recurring_service

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])
log = logging.getLogger(__name__)


@router.get("")
def dashboard(user: User = Depends(get_current_user), today: date = Depends(get_user_today),
              db: Session = Depends(get_db)):
    # Make sure recurring entries due today exist even if the daily job has not run yet.
    try:
        if recurring_service.materialize_for_user(db, user.id, today):
            db.commit()
    except IntegrityError:
        db.rollback()  # another request created them at the same moment: fine
    ms, me = month_bounds(today.year, today.month)
    status = fs.budget_status(db, user.id, today.year, today.month, today)
    unread = db.scalar(select(func.count(Alert.id)).where(Alert.user_id == user.id, Alert.is_read.is_(False),
                                                          Alert.dismissed_at.is_(None)))
    recent = fs.recent_expenses(db, user.id, limit=6)
    return {
        "today": today.isoformat(),
        "today_spent": fs.sum_expenses(db, user.id, today, today),
        "month": status,
        "category_breakdown": fs.category_breakdown(db, user.id, ms, me),
        "monthly_trend": fs.monthly_trend(db, user.id, today, months=6),
        "recent_transactions": [
            {"id": e.id, "date": e.expense_date.isoformat(), "amount": fs.D(e.amount), "category": e.category,
             "description": e.description, "payment_method": e.payment_method}
            for e in recent
        ],
        "health": fs.financial_health(status),
        "unread_alerts": int(unread or 0),
        "has_any_data": bool(recent) or status["income"] > 0,
    }
