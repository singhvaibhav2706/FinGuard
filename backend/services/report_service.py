"""Financial reports for a day, week, month, year or custom range — numbers only, no AI.

AI commentary lives in services/ai/insights.py and is fetched separately, so reports are
always fast and always available even when the AI provider is down.
"""
import csv
import io
from datetime import date, timedelta
from typing import Literal

from sqlalchemy import select
from sqlalchemy.orm import Session

from core.timeutils import add_months, days_between, month_bounds, week_bounds, year_bounds
from models import Expense, Income
from services import finance_service as fs

Period = Literal["daily", "weekly", "monthly", "yearly", "custom"]
MAX_CUSTOM_DAYS = 366 * 2


def period_range(period: Period, anchor: date, end: date | None = None) -> tuple[date, date]:
    if period == "daily":
        return anchor, anchor
    if period == "weekly":
        return week_bounds(anchor)
    if period == "monthly":
        return month_bounds(anchor.year, anchor.month)
    if period == "yearly":
        return year_bounds(anchor.year)
    if end is None or end < anchor:
        raise ValueError("custom period needs end >= start")
    if days_between(anchor, end) > MAX_CUSTOM_DAYS:
        raise ValueError("custom period can be at most 2 years")
    return anchor, end


def previous_range(period: Period, start: date, end: date) -> tuple[date, date]:
    if period == "monthly":
        p = add_months(start, -1)
        return month_bounds(p.year, p.month)
    if period == "yearly":
        return year_bounds(start.year - 1)
    length = days_between(start, end)
    return start - timedelta(days=length), start - timedelta(days=1)


def _label(period: Period, start: date, end: date) -> str:
    if period == "daily":
        return start.strftime("%d %b %Y")
    if period == "monthly":
        return start.strftime("%B %Y")
    if period == "yearly":
        return str(start.year)
    return f"{start.strftime('%d %b %Y')} – {end.strftime('%d %b %Y')}"


def _trend(db: Session, user_id: int, period: Period, start: date, end: date) -> list[dict]:
    if period == "yearly":
        spend, inc = fs.daily_totals(db, user_id, start, end)
        out = []
        for m in range(1, 13):
            ms, me = month_bounds(start.year, m)
            e = sum((a for d, a in spend.items() if ms <= d <= me), fs.ZERO)
            i = sum((a for d, a in inc.items() if ms <= d <= me), fs.ZERO)
            out.append({"label": ms.strftime("%b"), "date": ms.isoformat(), "expenses": e, "income": i})
        return out
    if period == "daily":
        # A single day's chart is more useful as "the last 7 days ending on that day".
        start = end - timedelta(days=6)
    spend, inc = fs.daily_totals(db, user_id, start, end)
    out, cumulative, d = [], fs.ZERO, start
    while d <= end:
        e = spend.get(d, fs.ZERO)
        cumulative += e
        label = d.strftime("%a") if period in ("daily", "weekly") else d.strftime("%d %b")
        out.append({"label": label, "date": d.isoformat(), "expenses": e, "income": inc.get(d, fs.ZERO),
                    "cumulative": cumulative})
        d += timedelta(days=1)
    return out


def build_report(db: Session, user_id: int, period: Period, start: date, end: date, today: date) -> dict:
    total_exp = fs.sum_expenses(db, user_id, start, end)
    total_inc = fs.sum_incomes(db, user_id, start, end)
    invested = fs.sum_transfers(db, user_id, start, end)
    categories = fs.category_breakdown(db, user_id, start, end)

    # Average daily spend only counts days that have already happened.
    effective_end = min(end, today)
    elapsed = days_between(start, effective_end) if effective_end >= start else 0
    avg_daily = fs.D(total_exp / elapsed) if elapsed > 0 else fs.ZERO

    p_start, p_end = previous_range(period, start, end)
    prev_exp = fs.sum_expenses(db, user_id, p_start, p_end)
    prev_inc = fs.sum_incomes(db, user_id, p_start, p_end)
    change = total_exp - prev_exp

    budget = None
    if period == "monthly":
        status = fs.budget_status(db, user_id, start.year, start.month, today)
        budget = {
            "total_budget": status["total_budget"], "percentage_used": status["percentage_used"],
            "remaining": status["remaining"], "projected_spend": status["projected_spend"],
            "categories": status["categories"],
        }

    largest = fs.largest_expenses(db, user_id, start, end, limit=5)

    return {
        "period": period,
        "label": _label(period, start, end),
        "start": start.isoformat(),
        "end": end.isoformat(),
        "total_income": total_inc,
        "total_expenses": total_exp,
        "invested": invested,
        "net_savings": total_inc - total_exp,
        "savings_rate": fs.pct(total_inc - total_exp, total_inc) if total_inc > 0 else None,
        "transaction_count": fs.count_expenses(db, user_id, start, end),
        "average_daily_spend": avg_daily,
        "days_counted": elapsed,
        "top_category": categories[0]["category"] if categories else None,
        "category_breakdown": categories,
        "payment_methods": fs.payment_method_breakdown(db, user_id, start, end),
        "largest_expenses": [
            {"id": e.id, "date": e.expense_date.isoformat(), "amount": fs.D(e.amount), "category": e.category,
             "description": e.description}
            for e in largest
        ],
        "trend": _trend(db, user_id, period, start, end),
        "comparison": {
            "previous_start": p_start.isoformat(),
            "previous_end": p_end.isoformat(),
            "previous_expenses": prev_exp,
            "previous_income": prev_inc,
            "expense_change": change,
            "expense_change_pct": fs.pct(change, prev_exp) if prev_exp > 0 else None,
        },
        "budget": budget,
    }


def export_csv(db: Session, user_id: int, start: date, end: date) -> str:
    """All transactions (expenses and incomes) in the range as CSV, oldest first."""
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["date", "type", "category_or_source", "amount_inr", "payment_method", "description", "tags"])
    rows = []
    for e in db.scalars(select(Expense).where(Expense.user_id == user_id, Expense.expense_date >= start,
                                              Expense.expense_date <= end)):
        rows.append((e.expense_date, "expense", e.category, fs.D(e.amount), e.payment_method, e.description or "", e.tags or ""))
    for i in db.scalars(select(Income).where(Income.user_id == user_id, Income.income_date >= start,
                                             Income.income_date <= end)):
        rows.append((i.income_date, "income", i.source, fs.D(i.amount), "", i.description or "", ""))
    for r in sorted(rows, key=lambda r: (r[0], r[1])):
        # Prefix cells that spreadsheet apps would treat as formulas (CSV injection protection).
        safe = [("'" + str(c)) if isinstance(c, str) and c[:1] in ("=", "+", "-", "@") else c for c in r]
        w.writerow([safe[0].isoformat(), *safe[1:]])
    return buf.getvalue()
