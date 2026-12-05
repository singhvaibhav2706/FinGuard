"""THE single place where FinGuard calculates money figures.

Dashboard, reports, budgets, alerts and FinBot all call these functions, so a number can
never disagree between two screens, and the AI never has to calculate anything itself.
All functions are deterministic: same database rows in -> same numbers out.
"""
from collections import defaultdict
from dataclasses import dataclass
from datetime import date
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from core.constants import FIXED_CATEGORIES, TRANSFER_CATEGORIES, category_color
from core.timeutils import days_between, month_bounds
from models import Budget, CategoryLimit, Expense, Income

ZERO = Decimal("0.00")
CENT = Decimal("0.01")


def D(value) -> Decimal:
    """Normalise anything numeric (None, float from SQLite, Decimal from Postgres) to 2-dp Decimal."""
    if value is None:
        return ZERO
    if not isinstance(value, Decimal):
        value = Decimal(str(value))
    return value.quantize(CENT, rounding=ROUND_HALF_UP)


def pct(part: Decimal, whole: Decimal) -> float:
    if whole <= 0:
        return 0.0
    return round(float(part / whole * 100), 1)


# ───────────────────────── basic aggregates ─────────────────────────

def _spending_filter(stmt, include_transfers: bool):
    if not include_transfers:
        stmt = stmt.where(Expense.category.not_in(TRANSFER_CATEGORIES))
    return stmt


def sum_expenses(db: Session, user_id: int, start: date, end: date, category: str | None = None,
                 include_transfers: bool = False) -> Decimal:
    stmt = select(func.coalesce(func.sum(Expense.amount), 0)).where(
        Expense.user_id == user_id, Expense.expense_date >= start, Expense.expense_date <= end
    )
    if category:
        stmt = stmt.where(Expense.category == category)
    else:
        stmt = _spending_filter(stmt, include_transfers)
    return D(db.scalar(stmt))


def sum_transfers(db: Session, user_id: int, start: date, end: date) -> Decimal:
    stmt = select(func.coalesce(func.sum(Expense.amount), 0)).where(
        Expense.user_id == user_id, Expense.expense_date >= start, Expense.expense_date <= end,
        Expense.category.in_(TRANSFER_CATEGORIES),
    )
    return D(db.scalar(stmt))


def sum_incomes(db: Session, user_id: int, start: date, end: date) -> Decimal:
    stmt = select(func.coalesce(func.sum(Income.amount), 0)).where(
        Income.user_id == user_id, Income.income_date >= start, Income.income_date <= end
    )
    return D(db.scalar(stmt))


def count_expenses(db: Session, user_id: int, start: date, end: date) -> int:
    stmt = _spending_filter(select(func.count(Expense.id)).where(
        Expense.user_id == user_id, Expense.expense_date >= start, Expense.expense_date <= end
    ), False)
    return int(db.scalar(stmt) or 0)


def category_breakdown(db: Session, user_id: int, start: date, end: date) -> list[dict]:
    """Spending per category (transfers excluded), largest first, with share of total."""
    rows = db.execute(
        _spending_filter(
            select(Expense.category, func.sum(Expense.amount), func.count(Expense.id))
            .where(Expense.user_id == user_id, Expense.expense_date >= start, Expense.expense_date <= end)
            .group_by(Expense.category),
            False,
        )
    ).all()
    total = sum((D(r[1]) for r in rows), ZERO)
    out = [
        {"category": cat, "amount": D(amt), "count": int(cnt), "percentage": pct(D(amt), total), "color": category_color(cat)}
        for cat, amt, cnt in rows
    ]
    return sorted(out, key=lambda x: x["amount"], reverse=True)


def payment_method_breakdown(db: Session, user_id: int, start: date, end: date) -> list[dict]:
    rows = db.execute(
        _spending_filter(
            select(Expense.payment_method, func.sum(Expense.amount), func.count(Expense.id))
            .where(Expense.user_id == user_id, Expense.expense_date >= start, Expense.expense_date <= end)
            .group_by(Expense.payment_method),
            False,
        )
    ).all()
    total = sum((D(r[1]) for r in rows), ZERO)
    out = [{"payment_method": m, "amount": D(a), "count": int(c), "percentage": pct(D(a), total)} for m, a, c in rows]
    return sorted(out, key=lambda x: x["amount"], reverse=True)


def daily_totals(db: Session, user_id: int, start: date, end: date) -> tuple[dict[date, Decimal], dict[date, Decimal]]:
    """Returns ({date: spending}, {date: income}) for days that have entries."""
    exp = db.execute(
        _spending_filter(
            select(Expense.expense_date, func.sum(Expense.amount))
            .where(Expense.user_id == user_id, Expense.expense_date >= start, Expense.expense_date <= end)
            .group_by(Expense.expense_date),
            False,
        )
    ).all()
    inc = db.execute(
        select(Income.income_date, func.sum(Income.amount))
        .where(Income.user_id == user_id, Income.income_date >= start, Income.income_date <= end)
        .group_by(Income.income_date)
    ).all()
    return {d: D(a) for d, a in exp}, {d: D(a) for d, a in inc}


def largest_expenses(db: Session, user_id: int, start: date, end: date, limit: int = 5) -> list[Expense]:
    return list(db.scalars(
        _spending_filter(
            select(Expense).where(Expense.user_id == user_id, Expense.expense_date >= start, Expense.expense_date <= end),
            False,
        ).order_by(Expense.amount.desc()).limit(limit)
    ))


def recent_expenses(db: Session, user_id: int, limit: int = 5) -> list[Expense]:
    return list(db.scalars(
        select(Expense).where(Expense.user_id == user_id)
        .order_by(Expense.expense_date.desc(), Expense.id.desc()).limit(limit)
    ))


# ───────────────────────── budgets ─────────────────────────

def get_budget(db: Session, user_id: int, year: int, month: int) -> Budget | None:
    return db.scalar(select(Budget).where(Budget.user_id == user_id, Budget.year == year, Budget.month == month))


def get_category_limits(db: Session, user_id: int, year: int, month: int) -> list[CategoryLimit]:
    return list(db.scalars(
        select(CategoryLimit).where(CategoryLimit.user_id == user_id, CategoryLimit.year == year, CategoryLimit.month == month)
        .order_by(CategoryLimit.category)
    ))


@dataclass
class MonthProgress:
    days_in_month: int
    days_elapsed: int      # including today; 0 for future months
    days_remaining: int    # including today; 0 for past months


def month_progress(year: int, month: int, today: date) -> MonthProgress:
    start, end = month_bounds(year, month)
    total = days_between(start, end)
    if today < start:
        return MonthProgress(total, 0, total)
    if today > end:
        return MonthProgress(total, total, 0)
    return MonthProgress(total, today.day, total - today.day + 1)


def fixed_spend(db: Session, user_id: int, start: date, end: date) -> Decimal:
    """Spending that happens once a month (rent, bills, fees, anything recurring)."""
    stmt = select(func.coalesce(func.sum(Expense.amount), 0)).where(
        Expense.user_id == user_id, Expense.expense_date >= start, Expense.expense_date <= end,
        Expense.category.not_in(TRANSFER_CATEGORIES),
        or_(Expense.category.in_(FIXED_CATEGORIES), Expense.is_recurring.is_(True),
            Expense.recurrence_source_id.is_not(None)),
    )
    return D(db.scalar(stmt))


def projected_month_spend(spent: Decimal, fixed: Decimal, prog: MonthProgress) -> Decimal:
    """Month-end ESTIMATE (labelled as such in the UI and to the AI, never a promise).

    Fixed costs (rent, bills, recurring) are counted once, not repeated every day.
    Day-to-day ("variable") spending continues at its average pace so far:
        projected = spent so far + (variable spent / days elapsed) x days still to come
    """
    if prog.days_elapsed == 0:
        return ZERO
    days_to_come = prog.days_in_month - prog.days_elapsed
    if days_to_come <= 0:
        return spent
    variable = max(spent - fixed, ZERO)
    return D(spent + variable / prog.days_elapsed * days_to_come)


def category_status(spent: Decimal, limit: Decimal) -> str:
    if spent > limit:
        return "exceeded"
    if limit > 0 and spent >= limit * Decimal("0.8"):
        return "warning"
    return "ok"


def budget_status(db: Session, user_id: int, year: int, month: int, today: date) -> dict:
    """Everything the Budget page and FinBot need about one month."""
    start, end = month_bounds(year, month)
    budget = get_budget(db, user_id, year, month)
    spent = sum_expenses(db, user_id, start, end)
    income = sum_incomes(db, user_id, start, end)
    invested = sum_transfers(db, user_id, start, end)
    prog = month_progress(year, month, today)
    projected = projected_month_spend(spent, fixed_spend(db, user_id, start, min(end, today)), prog)
    by_cat = {c["category"]: c["amount"] for c in category_breakdown(db, user_id, start, end)}

    categories = []
    for lim in get_category_limits(db, user_id, year, month):
        cat_spent = by_cat.get(lim.category, ZERO)
        limit_amt = D(lim.limit_amount)
        categories.append({
            "category": lim.category,
            "limit": limit_amt,
            "spent": cat_spent,
            "remaining": limit_amt - cat_spent,
            "percentage_used": pct(cat_spent, limit_amt),
            "status": category_status(cat_spent, limit_amt),
            "color": category_color(lim.category),
        })

    total_budget = D(budget.total_budget) if budget else None
    remaining = (total_budget - spent) if total_budget is not None else None
    net_savings = income - spent  # money invested is still the user's money -> counts as saved
    savings_goal = D(budget.savings_goal) if budget else ZERO

    return {
        "year": year,
        "month": month,
        "has_budget": budget is not None,
        "budget_id": budget.id if budget else None,
        "total_budget": total_budget,
        "daily_estimate": D(budget.daily_estimate) if budget else ZERO,
        "savings_goal": savings_goal,
        "spent": spent,
        "remaining": remaining,
        "percentage_used": pct(spent, total_budget) if total_budget else 0.0,
        "income": income,
        "invested": invested,
        "net_savings": net_savings,
        "savings_goal_progress": pct(max(net_savings, ZERO), savings_goal) if savings_goal > 0 else 0.0,
        "days_in_month": prog.days_in_month,
        "days_elapsed": prog.days_elapsed,
        "days_remaining": prog.days_remaining,
        "safe_daily_spend": D(remaining / prog.days_remaining) if (remaining is not None and remaining > 0 and prog.days_remaining) else ZERO,
        "projected_spend": projected,
        "projected_over_budget": (projected > total_budget) if total_budget else False,
        "categories": categories,
    }


def budget_history(db: Session, user_id: int, today: date, months: int = 6) -> list[dict]:
    """Budget vs actual spending for the last N months (oldest first)."""
    out = []
    y, m = today.year, today.month
    periods = []
    for _ in range(months):
        periods.append((y, m))
        y, m = (y - 1, 12) if m == 1 else (y, m - 1)
    for y, m in reversed(periods):
        start, end = month_bounds(y, m)
        budget = get_budget(db, user_id, y, m)
        spent = sum_expenses(db, user_id, start, end)
        income = sum_incomes(db, user_id, start, end)
        total = D(budget.total_budget) if budget else None
        out.append({
            "year": y, "month": m, "label": start.strftime("%b %Y"),
            "budget": total, "spent": spent, "income": income, "net_savings": income - spent,
            "percentage_used": pct(spent, total) if total else None,
        })
    return out


# ───────────────────────── health score ─────────────────────────

def financial_health(status: dict) -> dict:
    """A transparent 0-100 score built from three rules anyone can verify.

    * Savings rate (50 pts): (income - spending) / income. 20%+ saved = full marks.
    * Budget pace (30 pts): projected month spend vs budget. At or under budget = full marks.
    * Category discipline (20 pts): share of category limits not exceeded.
    Missing inputs (no income / no budget / no limits) are reported, not guessed.
    """
    components = []
    income, spent = status["income"], status["spent"]
    if income > 0:
        rate = float((income - spent) / income)
        pts = max(0.0, min(1.0, rate / 0.20)) * 50
        components.append({"name": "Savings rate", "score": round(pts), "max": 50,
                           "detail": f"You kept {rate * 100:.0f}% of this month's income (target 20%+)."})
    else:
        components.append({"name": "Savings rate", "score": None, "max": 50, "detail": "Add your income to score this."})

    total = status["total_budget"]
    if total:
        ratio = float(status["projected_spend"] / total) if total > 0 else 0
        pts = 30 if ratio <= 1 else max(0.0, 30 * (1 - (ratio - 1) / 0.5))
        components.append({"name": "Budget pace", "score": round(pts), "max": 30,
                           "detail": f"At this pace you will use {ratio * 100:.0f}% of your monthly budget."})
    else:
        components.append({"name": "Budget pace", "score": None, "max": 30, "detail": "Set a monthly budget to score this."})

    cats = status["categories"]
    if cats:
        ok = sum(1 for c in cats if c["status"] != "exceeded")
        components.append({"name": "Category discipline", "score": round(20 * ok / len(cats)), "max": 20,
                           "detail": f"{ok} of {len(cats)} category limits respected."})
    else:
        components.append({"name": "Category discipline", "score": None, "max": 20, "detail": "Set category limits to score this."})

    scored = [c for c in components if c["score"] is not None]
    max_pts = sum(c["max"] for c in scored)
    score = round(sum(c["score"] for c in scored) * 100 / max_pts) if max_pts else None
    label = None
    if score is not None:
        label = "Excellent" if score >= 80 else "Good" if score >= 60 else "Needs attention" if score >= 40 else "At risk"
    return {"score": score, "label": label, "components": components}


# ───────────────────────── trends ─────────────────────────

def monthly_trend(db: Session, user_id: int, today: date, months: int = 6) -> list[dict]:
    """Income vs spending per month for the last N months (oldest first), in 2 queries."""
    y, m = today.year, today.month
    for _ in range(months - 1):
        y, m = (y - 1, 12) if m == 1 else (y, m - 1)
    start = date(y, m, 1)
    end = month_bounds(today.year, today.month)[1]
    spend_by_day, inc_by_day = daily_totals(db, user_id, start, end)
    agg: dict[tuple[int, int], dict] = defaultdict(lambda: {"expenses": ZERO, "income": ZERO})
    for d, a in spend_by_day.items():
        agg[(d.year, d.month)]["expenses"] += a
    for d, a in inc_by_day.items():
        agg[(d.year, d.month)]["income"] += a
    out = []
    cy, cm = y, m
    for _ in range(months):
        v = agg[(cy, cm)]
        out.append({"label": date(cy, cm, 1).strftime("%b %y"), "year": cy, "month": cm,
                    "expenses": v["expenses"], "income": v["income"], "net": v["income"] - v["expenses"]})
        cy, cm = (cy + 1, 1) if cm == 12 else (cy, cm + 1)
    return out

