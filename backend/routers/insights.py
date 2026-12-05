"""AI insights (cached). Kept separate from /reports so numbers never wait for the AI."""
from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from core.database import get_db
from core.deps import get_current_user, get_user_today
from core.rate_limit import limiter
from models import User
from services.ai import insights

router = APIRouter(prefix="/insights", tags=["AI Insights"])


@router.get("/{kind}")
def get_insight(kind: Literal["monthly", "weekly"], refresh: bool = False, user: User = Depends(get_current_user),
                today: date = Depends(get_user_today), db: Session = Depends(get_db)):
    """Returns the cached insight; generates a new one only if the numbers changed.
    status: ok | stale | no_data | unavailable | not_generated."""
    if refresh:
        limiter.check(f"insight:{user.id}", limit=10, window_seconds=3600)
    return insights.get_insight(db, user, kind, today, allow_generate=True)
