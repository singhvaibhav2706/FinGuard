"""AI-written insights, cached per user and period.

The numbers behind an insight are hashed. If the user's numbers have not changed since the
last insight, the cached text is returned and no AI call is made.
"""
import hashlib
from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from core.timeutils import month_bounds, utcnow, week_bounds
from models import AIInsight, User
from services import finance_service as fs
from services.ai import client
from services.ai.facts import dumps
from services.ai.prompts import INSIGHT_SYSTEM, INSIGHT_USER


def _data(db: Session, user: User, kind: str, today: date) -> tuple[str, dict]:
    if kind == "monthly":
        start, end = month_bounds(today.year, today.month)
        key = f"{today.year}-{today.month:02d}"
        status = fs.budget_status(db, user.id, today.year, today.month, today)
        extra = {"budget": status["total_budget"], "percentage_used": status["percentage_used"],
                 "projected_spend": status["projected_spend"], "savings_goal": status["savings_goal"],
                 "days_remaining": status["days_remaining"],
                 "over_limit_categories": [c["category"] for c in status["categories"] if c["status"] == "exceeded"]}
    else:
        start, end = week_bounds(today)
        iso = today.isocalendar()
        key = f"{iso.year}-W{iso.week:02d}"
        extra = {}
    cats = fs.category_breakdown(db, user.id, start, end)
    data = {
        "period": key, "from": start, "to": min(end, today),
        "spent": fs.sum_expenses(db, user.id, start, end), "income": fs.sum_incomes(db, user.id, start, end),
        "transactions": fs.count_expenses(db, user.id, start, end),
        "by_category": [{"category": c["category"], "amount": c["amount"], "share_pct": c["percentage"]} for c in cats[:6]],
        **extra,
    }
    return key, data


def get_insight(db: Session, user: User, kind: str, today: date, allow_generate: bool = True) -> dict:
    period_key, data = _data(db, user, kind, today)
    if data["transactions"] == 0 and data["income"] == 0:
        return {"kind": kind, "period": period_key, "status": "no_data", "content": None, "generated_at": None}

    data_json = dumps(data)
    data_hash = hashlib.sha256(f"{user.user_type}|{data_json}".encode()).hexdigest()
    cached = db.scalar(select(AIInsight).where(AIInsight.user_id == user.id, AIInsight.kind == kind,
                                               AIInsight.period_key == period_key))
    if cached and (cached.data_hash == data_hash or not allow_generate):
        return {"kind": kind, "period": period_key, "status": "ok" if cached.data_hash == data_hash else "stale",
                "content": cached.content, "generated_at": cached.created_at}
    if not allow_generate:
        return {"kind": kind, "period": period_key, "status": "not_generated", "content": None, "generated_at": None}

    messages = [
        {"role": "system", "content": INSIGHT_SYSTEM},
        {"role": "user", "content": INSIGHT_USER.format(period_name="month-to-date" if kind == "monthly" else "this week's",
                                                       user_type=user.user_type, data=data_json)},
    ]
    try:
        result = client.complete(messages, temperature=0.4)
    except client.AIUnavailable:
        if cached:
            return {"kind": kind, "period": period_key, "status": "stale", "content": cached.content,
                    "generated_at": cached.created_at}
        return {"kind": kind, "period": period_key, "status": "unavailable", "content": None, "generated_at": None}

    if cached:
        cached.content, cached.data_hash, cached.model = result.text, data_hash, result.model
        cached.created_at = utcnow()
        row = cached
    else:
        row = AIInsight(user_id=user.id, kind=kind, period_key=period_key, data_hash=data_hash,
                        content=result.text, model=result.model)
        db.add(row)
    db.commit()
    return {"kind": kind, "period": period_key, "status": "ok", "content": row.content, "generated_at": row.created_at}

