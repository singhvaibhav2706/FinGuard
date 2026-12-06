"""Small helpers shared by the CRUD routers."""
import math
from datetime import date

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session


def get_owned(db: Session, model, obj_id: int, user_id: int, label: str):
    """Fetch a row only if it belongs to the user. Someone else's row looks exactly like a
    missing row (404), so users cannot even discover that other records exist."""
    obj = db.scalar(select(model).where(model.id == obj_id, model.user_id == user_id))
    if obj is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"{label} not found")
    return obj


def ensure_not_future(value: date | None, today: date, field: str) -> None:
    """Money can only be recorded for today or earlier. "Today" is the USER's date (their time
    zone), so someone in India adding an expense at 00:30 is not refused because the server's
    clock still says yesterday. A future date would count in totals and alerts too early."""
    if value is not None and value > today:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT,
                            [{"loc": ["body", field], "msg": "Date can't be in the future", "type": "value_error"}])


def paginate(db: Session, stmt, page: int, page_size: int) -> dict:
    total = db.scalar(select(func.count()).select_from(stmt.order_by(None).subquery())) or 0
    items = db.scalars(stmt.offset((page - 1) * page_size).limit(page_size)).all()
    return {"items": items, "total": total, "page": page, "page_size": page_size,
            "pages": max(1, math.ceil(total / page_size))}
