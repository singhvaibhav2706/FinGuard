from tests.conftest import add_expense, add_income, set_budget


def titles(client, auth):
    return sorted(a["title"] for a in client.get("/api/alerts", headers=auth).json())


def test_budget_thresholds_alert_once(client, auth):
    set_budget(client, auth, 10000)
    add_expense(client, auth, 5200)  # 52% used by day 15 -> also on pace to overspend
    first = ["50% of monthly budget used", "On track to exceed your budget"]
    assert titles(client, auth) == first
    for _ in range(3):
        client.post("/api/alerts/check", headers=auth)
    assert titles(client, auth) == first  # no duplicates
    add_expense(client, auth, 3000)
    add_expense(client, auth, 2000)
    t = titles(client, auth)
    assert "80% of monthly budget used" in t and "Monthly budget exceeded" in t
    assert client.get("/api/alerts/unread-count", headers=auth).json()["count"] == len(t)


def test_category_limit_daily_and_pace_alerts(client, auth):
    set_budget(client, auth, 20000, daily=500)
    client.put("/api/budgets/2026/12/category-limits", headers=auth, json={"limits": [{"category": "Food", "limit_amount": 1000}]})
    add_expense(client, auth, 1200, "Food", "2026-12-15")
    t = titles(client, auth)
    assert "Food limit exceeded" in t and "High spending today" in t
    add_expense(client, auth, 9000, "Shopping", "2026-12-02")  # 10200 by day 15 -> pace ~21080 > 20000
    assert "On track to exceed your budget" in titles(client, auth)


def test_dismissed_alert_does_not_come_back(client, auth):
    set_budget(client, auth, 1000)
    add_expense(client, auth, 600)
    for alert in client.get("/api/alerts", headers=auth).json():
        assert client.delete(f"/api/alerts/{alert['id']}", headers=auth).status_code == 204
    client.post("/api/alerts/check", headers=auth)
    assert client.get("/api/alerts", headers=auth).json() == []


def test_mark_read_and_read_all(client, auth):
    set_budget(client, auth, 1000, daily=10)
    add_expense(client, auth, 900, d="2026-12-15")
    alerts = client.get("/api/alerts", headers=auth).json()
    assert len(alerts) >= 2
    client.post(f"/api/alerts/{alerts[0]['id']}/read", headers=auth)
    assert client.get("/api/alerts/unread-count", headers=auth).json()["count"] == len(alerts) - 1
    client.post("/api/alerts/read-all", headers=auth)
    assert client.get("/api/alerts/unread-count", headers=auth).json()["count"] == 0


def test_anomaly_detection(client, auth):
    for d, amt in [("2026-11-20", 200), ("2026-11-25", 250), ("2026-12-01", 180), ("2026-12-05", 220), ("2026-12-08", 300)]:
        add_expense(client, auth, amt, "Food", d)
    assert not [a for a in client.get("/api/alerts", headers=auth).json() if a["source"] == "anomaly"]
    add_expense(client, auth, 400, "Food", "2026-12-10")   # under 3x median: fine
    big = add_expense(client, auth, 2500, "Food", "2026-12-12", description="Party")
    anomalies = [a for a in client.get("/api/alerts", headers=auth).json() if a["source"] == "anomaly"]
    assert len(anomalies) == 1 and "Unusual Food expense" == anomalies[0]["title"]
    assert "₹2,500" in anomalies[0]["message"]
    assert big["id"]


def test_anomaly_needs_history(client, auth):
    add_expense(client, auth, 100, "Health")
    add_expense(client, auth, 50000, "Health")
    assert client.get("/api/alerts", headers=auth).json() == []


def test_jobs_endpoint_requires_token(client, auth):
    assert client.post("/api/jobs/daily").status_code == 403
    assert client.post("/api/jobs/daily", headers={"X-Jobs-Token": "wrong"}).status_code == 403
    assert client.post("/api/jobs/nope", headers={"X-Jobs-Token": "test-jobs-token"}).status_code == 404


def test_daily_job_reminder_and_recurring(client, auth):
    add_expense(client, auth, 100, d="2026-12-01")
    add_income(client, auth, 30000, d="2026-11-15", is_recurring=True, recurrence_type="monthly")
    r = client.post("/api/jobs/daily", headers={"X-Jobs-Token": "test-jobs-token"})
    assert r.status_code == 200
    res = r.json()["result"]
    assert res["users"] == 1 and res["errors"] == 0 and res["recurring_created"] == 1
    assert "Don't forget to log expenses" in titles(client, auth)
    client.post("/api/jobs/daily", headers={"X-Jobs-Token": "test-jobs-token"})
    assert titles(client, auth).count("Don't forget to log expenses") == 1
    assert client.get("/api/incomes", headers=auth).json()["total"] == 2


def test_weekly_ai_job_skips_without_ai(client, auth):
    r = client.post("/api/jobs/weekly-ai", headers={"X-Jobs-Token": "test-jobs-token"}).json()
    assert r["result"]["skipped_reason"] == "AI not configured"


def test_inr_formatting():
    from decimal import Decimal

    from services.alert_service import inr
    assert inr(Decimal("1234567.5")) == "₹12,34,567.50"
    assert inr(Decimal("999")) == "₹999"
    assert inr(Decimal("100000")) == "₹1,00,000"
