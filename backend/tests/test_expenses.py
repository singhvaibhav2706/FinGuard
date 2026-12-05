from tests.conftest import add_expense


def test_create_and_validate_expense(client, auth):
    e = add_expense(client, auth, 250.5, description="Lunch", tags="Work, work , Team")
    assert e["amount"] == 250.5 and e["tags"] == "work,team"
    bad = [
        {"amount": -10, "category": "Food", "expense_date": "2026-12-10"},
        {"amount": 0, "category": "Food", "expense_date": "2026-12-10"},
        {"amount": 1.234, "category": "Food", "expense_date": "2026-12-10"},
        {"amount": 10, "category": "<script>", "expense_date": "2026-12-10"},
        {"amount": 10, "category": "Food", "payment_method": "bitcoin", "expense_date": "2026-12-10"},
        {"amount": 10, "category": "Food", "expense_date": "1990-01-01"},
        {"amount": 10, "category": "Food", "expense_date": "2026-12-10", "is_recurring": True},
        {"amount": 10, "category": "Food", "expense_date": "2026-12-10", "unknown": 1},
    ]
    for body in bad:
        assert client.post("/api/expenses", headers=auth, json=body).status_code == 422, body


def test_update_and_delete(client, auth):
    e = add_expense(client, auth, 100)
    r = client.patch(f"/api/expenses/{e['id']}", headers=auth, json={"amount": 120, "description": "Dinner"})
    assert r.status_code == 200 and r.json()["amount"] == 120
    assert client.patch(f"/api/expenses/{e['id']}", headers=auth, json={"amount": None}).status_code == 422
    r = client.patch(f"/api/expenses/{e['id']}", headers=auth, json={"description": None})
    assert r.status_code == 200 and r.json()["description"] is None
    assert client.delete(f"/api/expenses/{e['id']}", headers=auth).status_code == 204
    assert client.get(f"/api/expenses/{e['id']}", headers=auth).status_code == 404


def test_list_filters_search_sort_and_pagination(client, auth):
    add_expense(client, auth, 100, "Food", "2026-12-01", description="Pizza night", payment_method="upi")
    add_expense(client, auth, 300, "Transport", "2026-12-05", description="Cab", payment_method="card")
    add_expense(client, auth, 50, "Food", "2026-11-20", description="Tea", tags="office")
    add_expense(client, auth, 1000, "Shopping", "2026-12-12", notes="birthday PIZZA gift")

    page = client.get("/api/expenses", headers=auth).json()
    assert page["total"] == 4 and [i["amount"] for i in page["items"]][0] == 1000  # newest first
    r = client.get("/api/expenses?category=Food", headers=auth).json()
    assert r["total"] == 2
    r = client.get("/api/expenses?category=Food&category=Transport&start=2026-12-01", headers=auth).json()
    assert r["total"] == 2
    r = client.get("/api/expenses?payment_method=card", headers=auth).json()
    assert [i["description"] for i in r["items"]] == ["Cab"]
    r = client.get("/api/expenses?q=pizza", headers=auth).json()
    assert r["total"] == 2  # description and notes, case-insensitive
    r = client.get("/api/expenses?q=office", headers=auth).json()
    assert r["total"] == 1  # tags
    r = client.get("/api/expenses?q=%25", headers=auth).json()
    assert r["total"] == 0  # '%' is searched literally, not as a wildcard
    r = client.get("/api/expenses?sort=amount_asc&page_size=2&page=2", headers=auth).json()
    assert [i["amount"] for i in r["items"]] == [300, 1000] and r["pages"] == 2
    r = client.get("/api/expenses?min_amount=100&max_amount=300", headers=auth).json()
    assert r["total"] == 2
    for q in ["page=0", "page_size=500", "sort=random", "min_amount=-5", "category=Nope"]:
        assert client.get(f"/api/expenses?{q}", headers=auth).status_code == 422, q


def test_summary_uses_user_today(client, auth):
    add_expense(client, auth, 100, d="2026-12-15")   # today (fixed in tests)
    add_expense(client, auth, 200, d="2026-12-14")   # this week (Mon 14 Dec)
    add_expense(client, auth, 400, d="2026-12-02")   # this month
    add_expense(client, auth, 800, "Investment", d="2026-12-15")  # transfer: excluded from spending
    s = client.get("/api/expenses/summary", headers=auth).json()
    assert s["today"]["total"] == 100 and s["this_week"]["total"] == 300 and s["this_month"]["total"] == 700


def test_recurring_expenses_materialise_once(client, auth):
    rent = add_expense(client, auth, 15000, "Rent", "2026-09-30", is_recurring=True, recurrence_type="monthly")
    client.get("/api/dashboard", headers=auth)
    client.get("/api/dashboard", headers=auth)  # second call must not duplicate
    items = client.get("/api/expenses?category=Rent&sort=date_asc", headers=auth).json()["items"]
    assert [i["expense_date"] for i in items] == ["2026-09-30", "2026-10-30", "2026-11-30"]
    assert all(i["recurrence_source_id"] == rent["id"] for i in items[1:])
    # deleting a generated copy does not bring it back
    client.delete(f"/api/expenses/{items[-1]['id']}", headers=auth)
    client.get("/api/dashboard", headers=auth)
    assert client.get("/api/expenses?category=Rent", headers=auth).json()["total"] == 2


def test_monthly_recurrence_clamps_day():
    from datetime import date

    from services.recurring_service import next_date
    assert next_date(date(2026, 1, 31), "monthly", 31) == date(2026, 2, 28)
    assert next_date(date(2026, 2, 28), "monthly", 31) == date(2026, 3, 31)
