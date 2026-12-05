"""Test setup: a throwaway database, a fixed 'today', and no real AI calls.

By default the tests use a temporary SQLite file. Set TEST_DATABASE_URL to run the same
tests against PostgreSQL (CI does this), e.g. postgresql://postgres:postgres@localhost/finguard_test
WARNING: every table in that database is dropped and recreated.
"""
import os
import tempfile
from datetime import date

_tmp = tempfile.mkdtemp(prefix="finguard-tests-")
os.environ.update({
    "ENV": "test",
    "DATABASE_URL": os.environ.get("TEST_DATABASE_URL") or f"sqlite:///{_tmp}/test.db",
    "SECRET_KEY": "test-secret-key-that-is-long-enough-1234567890",
    "AI_PROVIDER": "gemini",
    "GEMINI_API_KEY": "",
    "OPENROUTER_API_KEY": "",
    "ENABLE_SCHEDULER": "false",
    "JOBS_TOKEN": "test-jobs-token",
    "LOG_LEVEL": "WARNING",
})

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

import models  # noqa: E402,F401
from core.database import Base, engine  # noqa: E402
from core.rate_limit import limiter  # noqa: E402

FIXED_TODAY = date(2026, 12, 15)  # mid-month, so day-based rules are predictable


@pytest.fixture(autouse=True)
def fresh_db(monkeypatch):
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    limiter.reset()
    import core.deps
    import services.jobs_service
    monkeypatch.setattr(core.deps, "today_for", lambda tz: FIXED_TODAY)
    monkeypatch.setattr(services.jobs_service, "today_for", lambda tz: FIXED_TODAY)
    yield


@pytest.fixture
def client():
    from main import app
    with TestClient(app) as c:
        yield c


def register(client, email="asha@example.com", password="Secret123", name="Asha"):
    r = client.post("/api/auth/register", json={"name": name, "email": email, "password": password})
    assert r.status_code == 201, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture
def auth(client):
    return register(client)


@pytest.fixture
def auth_b(client):
    return register(client, email="bob@example.com", name="Bob")


def add_expense(client, headers, amount, category="Food", d="2026-12-10", **extra):
    r = client.post("/api/expenses", headers=headers,
                    json={"amount": amount, "category": category, "expense_date": d, **extra})
    assert r.status_code == 201, r.text
    return r.json()


def add_income(client, headers, amount, d="2026-12-01", source="Salary", **extra):
    r = client.post("/api/incomes", headers=headers, json={"amount": amount, "source": source, "income_date": d, **extra})
    assert r.status_code == 201, r.text
    return r.json()


def set_budget(client, headers, total, year=2026, month=12, daily=0, goal=0):
    r = client.put(f"/api/budgets/{year}/{month}", headers=headers,
                   json={"total_budget": total, "daily_estimate": daily, "savings_goal": goal})
    assert r.status_code == 200, r.text
    return r.json()
