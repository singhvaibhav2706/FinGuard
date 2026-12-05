"""AI layer: no real network calls. We replace the HTTP call and inspect what would be sent."""
import json

import httpx
import pytest

from core.config import settings
from services.ai import client as ai_client
from tests.conftest import add_expense, add_income, set_budget


@pytest.fixture
def fake_ai(monkeypatch):
    """Pretends Gemini is configured; records every request; answers with a canned reply."""
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "fake-key")
    calls = []

    def fake_call(provider, messages, max_tokens, temperature):
        calls.append({"provider": provider.name, "model": provider.model, "messages": messages})
        return "You spent ₹1,500 on Food this month."

    monkeypatch.setattr(ai_client, "_call", fake_call)
    return calls


def test_finbot_uses_verified_facts_only(client, auth, fake_ai):
    set_budget(client, auth, 20000)
    add_income(client, auth, 40000)
    add_expense(client, auth, 1500, "Food", "2026-12-10", description="Groceries run")
    add_expense(client, auth, 700, "Food", "2026-11-10")
    r = client.post("/api/chatbot/message", headers=auth, json={"message": "How much did I spend on food this month?"})
    assert r.status_code == 200 and r.json()["status"] == "ok"
    system = fake_ai[-1]["messages"][0]["content"]
    facts = json.loads(system.split("FACTS:\n", 1)[1])
    assert facts["this_month"]["spent"] == 1500
    assert facts["this_month"]["by_category"][0] == {"category": "Food", "amount": 1500.0, "share_pct": 100.0}
    assert facts["last_month"]["spent"] == 700  # enables "compare with last month" without guessing
    assert facts["budget_this_month"]["monthly_budget"] == 20000
    sent = json.dumps(fake_ai[-1]["messages"])
    assert "asha@example.com" not in sent and "Asha" not in sent  # no personal identifiers
    assert fake_ai[-1]["messages"][-1] == {"role": "user", "content": "How much did I spend on food this month?"}


def test_finbot_history_is_bounded_and_ordered(client, auth, fake_ai):
    for i in range(6):
        client.post("/api/chatbot/message", headers=auth, json={"message": f"question {i}"})
    msgs = fake_ai[-1]["messages"]
    assert msgs[0]["role"] == "system"
    assert len(msgs) == 1 + 8 + 1  # system + last 8 history messages + new question
    assert msgs[-2]["role"] == "assistant" and msgs[-3]["content"] == "question 4"
    hist = client.get("/api/chatbot/history", headers=auth).json()
    assert len(hist) == 12 and hist[0]["content"] == "question 0"


def test_finbot_falls_back_when_ai_unavailable(client, auth, monkeypatch):
    add_expense(client, auth, 1234, "Food")
    r = client.post("/api/chatbot/message", headers=auth, json={"message": "Summarise my month"})
    body = r.json()
    assert r.status_code == 200 and body["status"] == "fallback"
    assert "₹1,234" in body["content"] and "System Error" not in body["content"]

    # Fallback answers must not be sent back to the AI as history later.
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "fake-key")
    seen = []
    monkeypatch.setattr(ai_client, "_call", lambda p, m, mt, t: seen.append(m) or "ok")
    client.post("/api/chatbot/message", headers=auth, json={"message": "again"})
    roles = [m["role"] for m in seen[0]]
    assert roles == ["system", "user", "user"]  # earlier question kept, fallback reply dropped
    assert all("can't reach the AI" not in m["content"] for m in seen[0])


def test_chat_validation_and_rate_limit(client, auth, fake_ai):
    assert client.post("/api/chatbot/message", headers=auth, json={"message": ""}).status_code == 422
    assert client.post("/api/chatbot/message", headers=auth, json={"message": "x" * 1001}).status_code == 422
    codes = [client.post("/api/chatbot/message", headers=auth, json={"message": "hi"}).status_code for _ in range(11)]
    assert codes[-1] == 429 and codes[:10] == [200] * 10


def test_provider_errors_are_retried_then_hidden(monkeypatch):
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "fake-key")
    monkeypatch.setattr(ai_client.time, "sleep", lambda s: None)
    attempts = []

    def flaky_post(url, json, headers, timeout):
        attempts.append(url)
        req = httpx.Request("POST", url)
        if len(attempts) == 1:
            return httpx.Response(429, text="rate limited sk-secret", request=req)
        return httpx.Response(200, json={"choices": [{"message": {"content": "Hello"}}]}, request=req)

    monkeypatch.setattr(ai_client.httpx, "post", flaky_post)
    result = ai_client.complete([{"role": "user", "content": "hi"}])
    assert result.text == "Hello" and len(attempts) == 2
    assert attempts[0].startswith("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions")

    monkeypatch.setattr(ai_client.httpx, "post",
                        lambda url, json, headers, timeout: httpx.Response(401, text="bad key", request=httpx.Request("POST", url)))
    with pytest.raises(ai_client.AIUnavailable) as exc:
        ai_client.complete([{"role": "user", "content": "hi"}])
    assert "bad key" not in str(exc.value)

    monkeypatch.setattr(ai_client.httpx, "post",
                        lambda url, json, headers, timeout: httpx.Response(200, json={"choices": [{"message": {"content": ""}}]},
                                                                           request=httpx.Request("POST", url)))
    with pytest.raises(ai_client.AIUnavailable):
        ai_client.complete([{"role": "user", "content": "hi"}])


def test_openrouter_fallback_provider(monkeypatch):
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "g")
    monkeypatch.setattr(settings, "OPENROUTER_API_KEY", "o")
    monkeypatch.setattr(settings, "OPENROUTER_MODEL", "some/model")
    used = []

    def fake_call(provider, messages, max_tokens, temperature):
        used.append(provider.name)
        if provider.name == "gemini":
            raise ValueError("empty answer")
        return "from openrouter"

    monkeypatch.setattr(ai_client, "_call", fake_call)
    assert ai_client.complete([{"role": "user", "content": "x"}]).provider == "openrouter"
    assert used == ["gemini", "openrouter"]


def test_insights_are_cached_until_numbers_change(client, auth, fake_ai):
    assert client.get("/api/insights/monthly", headers=auth).json()["status"] == "no_data"
    add_expense(client, auth, 500, "Food")
    first = client.get("/api/insights/monthly", headers=auth).json()
    assert first["status"] == "ok" and first["content"]
    n = len(fake_ai)
    client.get("/api/insights/monthly", headers=auth)
    assert len(fake_ai) == n  # cached: no new AI call
    add_expense(client, auth, 200, "Transport")
    client.get("/api/insights/monthly", headers=auth)
    assert len(fake_ai) == n + 1  # numbers changed: regenerated


def test_insight_unavailable_without_ai(client, auth):
    add_expense(client, auth, 500)
    r = client.get("/api/insights/monthly", headers=auth).json()
    assert r["status"] == "unavailable" and r["content"] is None
    # numbers are still available independently of AI
    assert client.get("/api/reports/monthly", headers=auth).json()["total_expenses"] == 500


def test_weekly_ai_job_creates_one_alert(client, auth, fake_ai):
    add_expense(client, auth, 500, d="2026-12-15")
    for _ in range(2):
        client.post("/api/jobs/weekly-ai", headers={"X-Jobs-Token": "test-jobs-token"})
    ai_alerts = [a for a in client.get("/api/alerts", headers=auth).json() if a["source"] == "ai"]
    assert len(ai_alerts) == 1


def test_error_reason_is_logged_without_the_key():
    key = "AIzaSyTESTKEY1234567890abcdef"
    google = httpx.Response(400, json=[{"error": {"code": 400, "status": "INVALID_ARGUMENT",
                                                  "message": f"API key not valid ({key}). Please pass a valid API key."}}])
    reason = ai_client._error_reason(google, key)
    assert reason.startswith("API key not valid") and key not in reason and "[key]" in reason
    # another key-looking value that is not the configured one is masked too
    assert "AIzaSyOTHER" not in ai_client._error_reason(httpx.Response(400, text="bad AIzaSyOTHERKEY123456789"), key)
    assert ai_client._error_reason(httpx.Response(400, json={"error": {"status": "FAILED_PRECONDITION"}}), "") == "FAILED_PRECONDITION"
