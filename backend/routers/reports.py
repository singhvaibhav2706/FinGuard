"""Financial reports (numbers only) and CSV export."""
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import Response
from sqlalchemy.orm import Session

from core.database import get_db
from core.deps import get_current_user, get_user_today
from models import User
from services import report_service

router = APIRouter(prefix="/reports", tags=["Reports"])


@router.get("/{period}")
def get_report(
    period: report_service.Period,
    anchor: date | None = Query(default=None, alias="date", description="Any date inside the period (default today)"),
    end: date | None = Query(default=None, description="Only for period=custom"),
    user: User = Depends(get_current_user),
    today: date = Depends(get_user_today),
    db: Session = Depends(get_db),
):
    """period = daily | weekly | monthly | yearly | custom (custom needs ?date=START&end=END)."""
    anchor = anchor or today
    try:
        start, finish = report_service.period_range(period, anchor, end)
    except ValueError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(exc)) from exc
    return report_service.build_report(db, user.id, period, start, finish, today)


@router.get("/export/csv")
def export_csv(start: date, end: date, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if end < start or (end - start).days > 366 * 5:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Choose a range of up to 5 years with end >= start")
    content = report_service.export_csv(db, user.id, start, end)
    filename = f"finguard_{start.isoformat()}_{end.isoformat()}.csv"
    return Response(content="﻿" + content, media_type="text/csv; charset=utf-8",  # BOM so Excel shows ₹ correctly
                    headers={"Content-Disposition": f'attachment; filename="{filename}"'})
