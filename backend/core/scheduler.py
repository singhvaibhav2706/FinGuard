"""In-process scheduler for LOCAL DEVELOPMENT ONLY (ENABLE_SCHEDULER=true).

In production, leave it off and let an external cron call POST /api/jobs/{name}; that avoids
duplicate runs when several workers start, and it works on free tiers that sleep.
"""
import logging

from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger

from core.config import settings
from core.database import SessionLocal

log = logging.getLogger(__name__)
_scheduler: BackgroundScheduler | None = None


def _run(name: str) -> None:
    from services.jobs_service import JOBS
    db = SessionLocal()
    try:
        JOBS[name](db)
    finally:
        db.close()


def start() -> None:
    global _scheduler
    if not settings.ENABLE_SCHEDULER or _scheduler is not None:
        return
    _scheduler = BackgroundScheduler(timezone=settings.DEFAULT_TIMEZONE)
    _scheduler.add_job(_run, CronTrigger(hour=21, minute=0), args=["daily"], id="daily", replace_existing=True,
                       max_instances=1, coalesce=True)
    _scheduler.add_job(_run, CronTrigger(day_of_week="sun", hour=20, minute=0), args=["weekly-ai"], id="weekly-ai",
                       replace_existing=True, max_instances=1, coalesce=True)
    _scheduler.start()
    log.info("in-process scheduler started (development mode)")


def stop() -> None:
    global _scheduler
    if _scheduler:
        _scheduler.shutdown(wait=False)
        _scheduler = None
