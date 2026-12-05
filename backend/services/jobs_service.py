"""Background jobs. Each job is idempotent: running it twice has the same effect as once.

They can be triggered by (a) the in-process scheduler in local development, or
(b) an external cron (GitHub Actions / Render Cron Job) calling POST /api/jobs/{name} in
production — which works even when a free-tier server is asleep, and never runs twice in
parallel because there is only one trigger.
"""
import logging
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from core.timeutils import today_for, week_bounds
from models import Expense, User
from services import alert_service, recurring_service
from services.ai import client, insights

log = logging.getLogger(__name__)


def run_daily(db: Session) -> dict:
    """Generate due recurring entries, run alert rules and reminders for every user."""
    stats = {"users": 0, "recurring_created": 0, "alerts_created": 0, "errors": 0}
    for user in db.scalars(select(User)).all():
        try:
            today = today_for(user.timezone)
            stats["recurring_created"] += recurring_service.materialize_for_user(db, user.id, today)
            stats["alerts_created"] += len(alert_service.check_budget_rules(db, user, today))
            stats["alerts_created"] += len(alert_service.check_daily_reminders(db, user, today))
            db.commit()
            stats["users"] += 1
        except Exception:  # one user's problem must not stop the others
            db.rollback()
            stats["errors"] += 1
            log.exception("daily job failed for user_id=%s", user.id)
    log.info("daily job done %s", stats)
    return stats


def run_weekly_ai(db: Session) -> dict:
    """Write an AI weekly summary (as an alert) for users who logged expenses this week."""
    stats = {"users": 0, "insights": 0, "skipped": 0, "errors": 0}
    if not client.is_configured():
        log.info("weekly AI job skipped: no AI provider configured")
        return {**stats, "skipped_reason": "AI not configured"}
    for user in db.scalars(select(User)).all():
        try:
            today = today_for(user.timezone)
            ws, we = week_bounds(today)
            if not db.scalar(select(Expense.id).where(Expense.user_id == user.id, Expense.expense_date >= ws,
                                                      Expense.expense_date <= we).limit(1)):
                stats["skipped"] += 1
                continue
            result = insights.get_insight(db, user, "weekly", today)
            if result["status"] == "ok" and result["content"]:
                iso = today.isocalendar()
                alert_service.create_alert(
                    db, user.id, f"ai_weekly:{iso.year}-W{iso.week:02d}", "INFO",
                    f"Your weekly AI summary ({ws.strftime('%d %b')} – {(ws + timedelta(days=6)).strftime('%d %b')})",
                    result["content"], source="ai",
                )
                db.commit()
                stats["insights"] += 1
            stats["users"] += 1
        except Exception:
            db.rollback()
            stats["errors"] += 1
            log.exception("weekly AI job failed for user_id=%s", user.id)
    log.info("weekly AI job done %s", stats)
    return stats


JOBS = {"daily": run_daily, "weekly-ai": run_weekly_ai}
