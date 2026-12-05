"""FinGuard API entry point.

Run locally (from the backend/ folder):
    alembic upgrade head          # create / update the database tables
    uvicorn main:app --reload     # start the API on http://localhost:8000  (docs: /docs)
"""
import logging
import time
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from core import scheduler
from core.config import settings
from core.logging_config import request_id_var, setup_logging
from routers import (
    alerts,
    auth,
    budgets,
    chatbot,
    dashboard,
    expenses,
    incomes,
    insights,
    investments,
    jobs,
    meta,
    reports,
    users,
)

setup_logging()
log = logging.getLogger("finguard")


@asynccontextmanager
async def lifespan(app: FastAPI):
    log.info("starting FinGuard API env=%s db=%s ai_provider=%s", settings.ENV,
             "sqlite" if settings.is_sqlite else "postgresql", settings.AI_PROVIDER)
    scheduler.start()
    yield
    scheduler.stop()


app = FastAPI(
    title="FinGuard API",
    description="AI-powered personal finance management. All money values are in INR.",
    version="2.0.0",
    lifespan=lifespan,
    docs_url=None if settings.is_production else "/docs",
    redoc_url=None,
    openapi_url=None if settings.is_production else "/openapi.json",
)


@app.middleware("http")
async def request_context(request: Request, call_next):
    """Adds a request id (for log correlation), security headers, and an access log line."""
    rid = request.headers.get("x-request-id") or uuid.uuid4().hex[:12]
    token = request_id_var.set(rid)
    started = time.perf_counter()
    try:
        response = await call_next(request)
    except Exception:
        log.exception("unhandled error on %s %s", request.method, request.url.path)
        response = JSONResponse(status_code=500, content={"detail": "Internal server error", "request_id": rid})
    finally:
        request_id_var.reset(token)
    response.headers["X-Request-ID"] = rid
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    if settings.is_production:
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    if request.url.path != "/api/health":
        log.info("%s %s -> %s (%d ms)", request.method, request.url.path, response.status_code,
                 (time.perf_counter() - started) * 1000)
    return response


app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,  # needed for the httpOnly refresh-token cookie
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Request-ID"],
)

for r in (meta, auth, users, dashboard, expenses, incomes, budgets, reports, insights, alerts, chatbot, investments, jobs):
    app.include_router(r.router, prefix="/api")


@app.get("/", include_in_schema=False)
def root():
    return {"name": "FinGuard API", "status": "running", "health": "/api/health"}
