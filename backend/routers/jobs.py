"""Endpoints for the external cron to trigger background jobs. Protected by JOBS_TOKEN."""
import hmac

from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy.orm import Session

from core.config import settings
from core.database import get_db
from services.jobs_service import JOBS

router = APIRouter(prefix="/jobs", tags=["Jobs (internal)"], include_in_schema=False)


@router.post("/{name}")
def run_job(name: str, x_jobs_token: str = Header(default=""), db: Session = Depends(get_db)):
    # Compare bytes in constant time (str comparison would raise on non-ASCII input).
    if not settings.JOBS_TOKEN or not hmac.compare_digest(x_jobs_token.encode(), settings.JOBS_TOKEN.encode()):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Forbidden")
    job = JOBS.get(name)
    if job is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Unknown job")
    return {"job": name, "result": job(db)}
