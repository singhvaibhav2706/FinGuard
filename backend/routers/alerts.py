"""Alert centre: list, mark read, dismiss, manual check."""
from datetime import date

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from core.database import get_db
from core.deps import get_current_user, get_user_today
from core.timeutils import utcnow
from models import Alert, User
from routers._crud import get_owned
from schemas.alert import AlertOut
from schemas.common import Message
from services import alert_service

router = APIRouter(prefix="/alerts", tags=["Alerts"])


@router.get("", response_model=list[AlertOut])
def list_alerts(unread_only: bool = False, limit: int = Query(default=100, ge=1, le=200),
                user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    stmt = select(Alert).where(Alert.user_id == user.id, Alert.dismissed_at.is_(None))
    if unread_only:
        stmt = stmt.where(Alert.is_read.is_(False))
    return db.scalars(stmt.order_by(Alert.is_read.asc(), Alert.created_at.desc()).limit(limit)).all()


@router.get("/unread-count")
def unread_count(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    n = db.scalar(select(func.count(Alert.id)).where(
        Alert.user_id == user.id, Alert.is_read.is_(False), Alert.dismissed_at.is_(None)))
    return {"count": int(n or 0)}


@router.post("/{alert_id}/read", response_model=AlertOut)
def mark_read(alert_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    alert = get_owned(db, Alert, alert_id, user.id, "Alert")
    alert.is_read = True
    db.commit()
    return alert


@router.post("/read-all", response_model=Message)
def mark_all_read(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.execute(update(Alert).where(Alert.user_id == user.id, Alert.is_read.is_(False)).values(is_read=True))
    db.commit()
    return Message(message="All alerts marked as read")


@router.delete("/{alert_id}", status_code=status.HTTP_204_NO_CONTENT)
def dismiss(alert_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Hides the alert. The row is kept (soft delete) so the same condition never re-alerts."""
    alert = get_owned(db, Alert, alert_id, user.id, "Alert")
    alert.is_read = True
    alert.dismissed_at = utcnow()
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/check")
def run_check(user: User = Depends(get_current_user), today: date = Depends(get_user_today),
              db: Session = Depends(get_db)):
    created = alert_service.check_budget_rules(db, user, today)
    db.commit()
    return {"created": len(created)}
