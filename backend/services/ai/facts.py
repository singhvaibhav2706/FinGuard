"""Builds the compact, verified fact sheet that the AI is allowed to talk about."""
import json
from datetime import date
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy.orm import Session

from core.timeutils import last_n_days_range, month_bounds, prev_month, week_bounds, year_bounds
from models import User
from services import finance_service as fs


def to_jsonable(obj):
    if isinstance(obj, Decimal):
        # Money is sent as whole rupees, rounded the same way the screen rounds them, so FinBot
        # never says ₹1,326 when the dashboard shows ₹1,327 (the AI tends to cut off paise).
        return int(obj.quantize(Decimal("1"), rounding=ROUND_HALF_UP))
    if isinstance(obj, date):
        return obj.isoformat()
    if isinstance(obj, dict):
        return {k: to_jsonable(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [to_jsonable(v) for v in obj]
    return obj


def dumps(obj) -> str:
    return json.dumps(to_jsonable(obj), ensure_ascii=False, separators=(",", ":"))


def _period(db: Session, uid: int, start: date, end: date, top: int = 6) -> dict:
    cats = fs.category_breakdown(db, uid, start, end)
    return {
        "from": start, "to": end,
        "spent": fs.sum_expenses(db, uid, start, end),
        "income": fs.sum_incomes(db, uid, start, end),
        "invested": fs.sum_transfers(db, uid, start, end),
        "transactions": fs.count_expenses(db, uid, start, end),
        "by_category": [{"category": c["category"], "amount": c["amount"], "share_pct": c["percentage"]} for c in cats[:top]],
    }


def build_fact_sheet(db: Session, user: User, today: date) -> dict:
    uid = user.id
    status = fs.budget_status(db, uid, today.year, today.month, today)
    ms, me = month_bounds(today.year, today.month)
    py, pm = prev_month(today.year, today.month)
    ps, pe = month_bounds(py, pm)
    ws, we = week_bounds(today)
    ys, _ = year_bounds(today.year)

    this_month = _period(db, uid, ms, me, top=12)
    this_month["net_savings"] = status["net_savings"]
    last_month = _period(db, uid, ps, pe, top=12)
    last_month["net_savings"] = last_month["income"] - last_month["spent"]

    budget = None
    if status["has_budget"]:
        budget = {
            "monthly_budget": status["total_budget"], "spent": status["spent"], "remaining": status["remaining"],
            "percentage_used": status["percentage_used"], "days_remaining": status["days_remaining"],
            "safe_daily_spend_for_rest_of_month": status["safe_daily_spend"],
            "projected_spend": status["projected_spend"], "projected_over_budget": status["projected_over_budget"],
            "daily_estimate": status["daily_estimate"], "savings_goal": status["savings_goal"],
            "savings_goal_progress_pct": status["savings_goal_progress"],
            "category_limits": [{"category": c["category"], "limit": c["limit"], "spent": c["spent"],
                                 "status": c["status"]} for c in status["categories"]],
        }

    recent = fs.recent_expenses(db, uid, limit=10)
    largest = fs.largest_expenses(db, uid, ms, me, limit=5)
    l7s, l7e = last_n_days_range(today, 7)
    return {
        "user": {"type": user.user_type},
        "today": {"date": today, "spent": fs.sum_expenses(db, uid, today, today)},
        "last_7_days": _period(db, uid, l7s, l7e),
        "this_week": _period(db, uid, ws, we),
        "this_month": this_month,
        "last_month": last_month,
        "year_to_date": _period(db, uid, ys, today),
        "budget_this_month": budget or "No budget set for this month",
        "largest_expenses_this_month": [
            {"date": e.expense_date, "amount": fs.D(e.amount), "category": e.category,
             "description": (e.description or "")[:60]} for e in largest
        ],
        "recent_transactions": [
            {"date": e.expense_date, "amount": fs.D(e.amount), "category": e.category,
             "description": (e.description or "")[:60]} for e in recent
        ],
    }
