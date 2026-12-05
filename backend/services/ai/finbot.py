"""FinBot: answers questions using ONLY numbers computed by FinGuard.

Flow: verify user -> compute fact sheet (Python, from the DB) -> build prompt with facts +
short history -> call the LLM -> store and return the answer. If the AI is unavailable, the
user still gets a useful answer built from the same facts, clearly marked as such.
"""
import logging
from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from models import ChatMessage, User
from services.ai import client
from services.ai.facts import build_fact_sheet, dumps
from services.ai.prompts import FINBOT_SYSTEM
from services.alert_service import inr

log = logging.getLogger(__name__)
HISTORY_MESSAGES = 8
HISTORY_CHARS = 600


def _history(db: Session, user_id: int) -> list[dict]:
    rows = db.scalars(
        select(ChatMessage).where(ChatMessage.user_id == user_id, ChatMessage.status == "ok")
        .order_by(ChatMessage.created_at.desc(), ChatMessage.id.desc()).limit(HISTORY_MESSAGES)
    ).all()
    return [{"role": m.role, "content": m.content[:HISTORY_CHARS]} for m in reversed(rows)]


def fallback_answer(facts: dict) -> str:
    m = facts["this_month"]
    lines = ["I can't reach the AI service right now, so here are your key numbers straight from your records:",
             f"- Spent this month: {inr(m['spent'])} across {m['transactions']} transactions",
             f"- Income this month: {inr(m['income'])} (net savings {inr(m['net_savings'])})"]
    if m["by_category"]:
        top = m["by_category"][0]
        lines.append(f"- Top category: {top['category']} at {inr(top['amount'])} ({top['share_pct']:.0f}% of spending)")
    b = facts["budget_this_month"]
    if isinstance(b, dict):
        lines.append(f"- Budget used: {b['percentage_used']:.0f}% of {inr(b['monthly_budget'])}, "
                     f"{b['days_remaining']} day(s) left")
    lines.append(f"- Last month you spent {inr(facts['last_month']['spent'])}")
    lines.append("Please try your question again in a little while.")
    return "\n".join(lines)


def answer(db: Session, user: User, message: str, today: date) -> ChatMessage:
    facts = build_fact_sheet(db, user, today)
    history = _history(db, user.id)

    db.add(ChatMessage(user_id=user.id, role="user", content=message, status="ok"))
    messages = [{"role": "system", "content": FINBOT_SYSTEM.format(today=today.isoformat(), facts=dumps(facts))},
                *history, {"role": "user", "content": message}]
    try:
        result = client.complete(messages, temperature=0.2)
        reply = ChatMessage(user_id=user.id, role="assistant", content=result.text, status="ok")
    except client.AIUnavailable:
        reply = ChatMessage(user_id=user.id, role="assistant", content=fallback_answer(facts), status="fallback")
    db.add(reply)
    db.commit()
    return reply
