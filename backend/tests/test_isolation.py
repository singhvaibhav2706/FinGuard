"""User A must never see or change user B's data."""
from tests.conftest import add_expense, add_income, set_budget


def test_users_cannot_touch_each_others_records(client, auth, auth_b):
    e = add_expense(client, auth, 500)
    i = add_income(client, auth, 50000)
    inv = client.post("/api/investments", headers=auth, json={"name": "SIP", "type": "SIP", "amount": 2000}).json()

    for method, url, body in [
        ("GET", f"/api/expenses/{e['id']}", None),
        ("PATCH", f"/api/expenses/{e['id']}", {"amount": 1}),
        ("DELETE", f"/api/expenses/{e['id']}", None),
        ("GET", f"/api/incomes/{i['id']}", None),
        ("PATCH", f"/api/incomes/{i['id']}", {"amount": 1}),
        ("DELETE", f"/api/incomes/{i['id']}", None),
        ("PATCH", f"/api/investments/{inv['id']}", {"amount": 1}),
        ("DELETE", f"/api/investments/{inv['id']}", None),
    ]:
        assert client.request(method, url, headers=auth_b, json=body).status_code == 404, (method, url)

    assert client.get("/api/expenses", headers=auth_b).json()["total"] == 0
    assert client.get("/api/incomes", headers=auth_b).json()["total"] == 0
    assert client.get("/api/investments", headers=auth_b).json() == []
    assert client.get("/api/reports/monthly", headers=auth_b).json()["total_expenses"] == 0
    assert client.get("/api/dashboard", headers=auth_b).json()["today_spent"] == 0
    # A's data is untouched
    assert client.get(f"/api/expenses/{e['id']}", headers=auth).json()["amount"] == 500


def test_alerts_and_chat_are_private(client, auth, auth_b):
    set_budget(client, auth, 1000)
    add_expense(client, auth, 900)
    alerts_a = client.get("/api/alerts", headers=auth).json()
    assert alerts_a
    assert client.get("/api/alerts", headers=auth_b).json() == []
    assert client.post(f"/api/alerts/{alerts_a[0]['id']}/read", headers=auth_b).status_code == 404
    assert client.delete(f"/api/alerts/{alerts_a[0]['id']}", headers=auth_b).status_code == 404
    client.post("/api/chatbot/message", headers=auth, json={"message": "hi"})
    assert client.get("/api/chatbot/history", headers=auth_b).json() == []
