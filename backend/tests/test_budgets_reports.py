from tests.conftest import add_expense, add_income, set_budget


def test_budget_upsert_is_idempotent_and_validated(client, auth):
    a = set_budget(client, auth, 20000, daily=500, goal=5000)
    b = set_budget(client, auth, 25000, daily=600, goal=5000)
    assert a["id"] == b["id"] and b["total_budget"] == 25000
    assert client.put("/api/budgets/2026/13", headers=auth, json={"total_budget": 100}).status_code == 422
    assert client.put("/api/budgets/2026/12", headers=auth, json={"total_budget": -5}).status_code == 422
    assert client.put("/api/budgets/2026/12", headers=auth, json={"total_budget": 100, "daily_estimate": 500}).status_code == 422


def test_budget_status_numbers(client, auth):
    set_budget(client, auth, 30000, daily=1000, goal=10000)
    add_income(client, auth, 60000)
    add_expense(client, auth, 6000, "Rent", "2026-12-01")
    add_expense(client, auth, 1500, "Food", "2026-12-10")
    add_expense(client, auth, 5000, "Investment", "2026-12-05")  # transfer, not spending
    add_expense(client, auth, 999, "Food", "2026-11-30")         # previous month
    s = client.get("/api/budgets/status", headers=auth).json()
    assert s["spent"] == 7500
    assert s["remaining"] == 22500
    assert s["percentage_used"] == 25.0
    assert s["income"] == 60000 and s["invested"] == 5000
    assert s["net_savings"] == 52500
    assert s["days_in_month"] == 31 and s["days_elapsed"] == 15 and s["days_remaining"] == 17
    # fixed Rent 6000 counted once; variable Food 1500 over 15 days -> 100/day x 16 days to come
    assert s["projected_spend"] == 7500 + 1600
    assert s["safe_daily_spend"] == round(22500 / 17, 2)
    assert s["savings_goal_progress"] == 525.0


def test_category_limits(client, auth):
    set_budget(client, auth, 30000)
    add_expense(client, auth, 900, "Food")
    dup = {"limits": [{"category": "Food", "limit_amount": 100}, {"category": "Food", "limit_amount": 200}]}
    assert client.put("/api/budgets/2026/12/category-limits", headers=auth, json=dup).status_code == 422
    r = client.put("/api/budgets/2026/12/category-limits", headers=auth,
                   json={"limits": [{"category": "Food", "limit_amount": 1000}, {"category": "Travel", "limit_amount": 500}]})
    cats = {c["category"]: c for c in r.json()}
    assert cats["Food"]["status"] == "warning" and cats["Food"]["spent"] == 900
    assert cats["Travel"]["status"] == "ok"
    r = client.put("/api/budgets/2026/12/category-limits", headers=auth, json={"limits": [{"category": "Food", "limit_amount": 800}]})
    assert [c["category"] for c in r.json()] == ["Food"] and r.json()[0]["status"] == "exceeded"


def test_copy_previous_month_and_history(client, auth):
    set_budget(client, auth, 20000, year=2026, month=11)
    client.put("/api/budgets/2026/11/category-limits", headers=auth, json={"limits": [{"category": "Food", "limit_amount": 3000}]})
    r = client.post("/api/budgets/2026/12/copy-previous", headers=auth)
    assert r.status_code == 201 and r.json()["total_budget"] == 20000
    assert client.post("/api/budgets/2026/12/copy-previous", headers=auth).status_code == 409
    assert client.get("/api/budgets/status", headers=auth).json()["categories"][0]["limit"] == 3000
    add_expense(client, auth, 5000, d="2026-11-10")
    hist = client.get("/api/budgets/history?months=3", headers=auth).json()
    assert [h["label"] for h in hist] == ["Oct 2026", "Nov 2026", "Dec 2026"]
    assert hist[1]["spent"] == 5000 and hist[1]["percentage_used"] == 25.0 and hist[0]["budget"] is None


def test_monthly_report(client, auth):
    set_budget(client, auth, 20000)
    add_income(client, auth, 50000)
    add_expense(client, auth, 3000, "Food", "2026-12-02")
    add_expense(client, auth, 1000, "Transport", "2026-12-03")
    add_expense(client, auth, 2000, "Food", "2026-11-15")
    r = client.get("/api/reports/monthly", headers=auth).json()
    assert r["total_expenses"] == 4000 and r["total_income"] == 50000 and r["net_savings"] == 46000
    assert r["savings_rate"] == 92.0
    assert r["top_category"] == "Food" and r["category_breakdown"][0]["percentage"] == 75.0
    assert r["average_daily_spend"] == round(4000 / 15, 2)
    assert r["comparison"]["previous_expenses"] == 2000 and r["comparison"]["expense_change_pct"] == 100.0
    assert len(r["trend"]) == 31 and r["trend"][2]["cumulative"] == 4000
    assert r["budget"]["percentage_used"] == 20.0


def test_other_report_periods(client, auth):
    add_expense(client, auth, 100, d="2026-12-15")
    add_expense(client, auth, 200, d="2026-12-14")
    add_expense(client, auth, 400, d="2026-03-01")
    assert client.get("/api/reports/daily", headers=auth).json()["total_expenses"] == 100
    weekly = client.get("/api/reports/weekly?date=2026-12-15", headers=auth).json()
    assert weekly["total_expenses"] == 300 and weekly["start"] == "2026-12-14" and len(weekly["trend"]) == 7
    yearly = client.get("/api/reports/yearly", headers=auth).json()
    assert yearly["total_expenses"] == 700 and len(yearly["trend"]) == 12 and yearly["trend"][2]["expenses"] == 400
    custom = client.get("/api/reports/custom?date=2026-12-01&end=2026-12-14", headers=auth).json()
    assert custom["total_expenses"] == 200
    for q in ["/api/reports/custom?date=2026-12-10&end=2026-12-01", "/api/reports/custom",
              "/api/reports/monthly?date=yesterday", "/api/reports/hourly"]:
        assert client.get(q, headers=auth).status_code == 422, q


def test_csv_export(client, auth):
    add_expense(client, auth, 100, d="2026-12-01", description="=HYPERLINK(\"http://x\")")
    add_income(client, auth, 5000, d="2026-12-02")
    r = client.get("/api/reports/export/csv?start=2026-12-01&end=2026-12-31", headers=auth)
    assert r.status_code == 200 and "attachment" in r.headers["content-disposition"]
    lines = r.text.lstrip("﻿").strip().splitlines()
    assert lines[0].startswith("date,type") and len(lines) == 3
    assert "'=HYPERLINK" in lines[1]  # formula neutralised
    assert client.get("/api/reports/export/csv?start=2026-12-31&end=2026-12-01", headers=auth).status_code == 422


def test_dashboard_and_health_score(client, auth):
    set_budget(client, auth, 30000, goal=10000)
    add_income(client, auth, 50000)
    add_expense(client, auth, 3000, "Food", "2026-12-15")
    client.put("/api/budgets/2026/12/category-limits", headers=auth, json={"limits": [{"category": "Food", "limit_amount": 5000}]})
    d = client.get("/api/dashboard", headers=auth).json()
    assert d["today_spent"] == 3000 and d["month"]["spent"] == 3000 and d["has_any_data"] is True
    assert len(d["monthly_trend"]) == 6 and d["monthly_trend"][-1]["income"] == 50000
    h = d["health"]
    assert h["score"] == 100 and h["label"] == "Excellent"
    assert [c["name"] for c in h["components"]] == ["Savings rate", "Budget pace", "Category discipline"]


def test_income_crud_and_validation(client, auth):
    i = add_income(client, auth, 45000, source="Salary", is_recurring=True, recurrence_type="monthly", d="2026-10-01")
    assert client.post("/api/incomes", headers=auth, json={"amount": 10, "source": "Lottery", "income_date": "2026-12-01"}).status_code == 422
    client.get("/api/dashboard", headers=auth)  # materialise recurring salary
    assert client.get("/api/incomes", headers=auth).json()["total"] == 3  # Oct (template), Nov, Dec
    r = client.patch(f"/api/incomes/{i['id']}", headers=auth, json={"amount": 50000})
    assert r.json()["amount"] == 50000
    assert client.delete(f"/api/incomes/{i['id']}", headers=auth).status_code == 204
