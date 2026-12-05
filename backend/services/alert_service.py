"""Deterministic alert rules. No AI is needed to decide WHETHER to alert.

Every alert has a dedupe_key describing the condition (for example "budget:2026-12:80").
The database has a UNIQUE(user_id, dedupe_key) constraint, so the same condition can never
produce a second alert, no matter how often the checks run.
"""
import logging
import statistics
from datetime import date, timedelta
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from core.timeutils import month_bounds, prev_month
from models import Alert, Expense, User
from services import finance_service as fs

log = logging.getLogger(__name__)

BUDGET_THRESHOLDS = [(100, "DANGER"), (80, "WARNING"), (50, "INFO")]
CATEGORY_THRESHOLDS = [(100, "DANGER"), (80, "WARNING")]
ANOMALY_MIN_HISTORY = 5
ANOMALY_MULTIPLIER = Decimal("3")
ANOMALY_MIN_EXCESS = Decimal("500")


def inr(x: Decimal) -> str:
    """Indian digit grouping: 1234567.5 -> ₹12,34,567.50 (drops .00)."""
    x = fs.D(x)
    sign = "-" if x < 0 else ""
    whole, frac = f"{abs(x):.2f}".split(".")
    if len(whole) > 3:
        head, tail = whole[:-3], whole[-3:]
        groups = []
        while len(head) > 2:
            groups.insert(0, head[-2:])
            head = head[:-2]
        if head:
            groups.insert(0, head)
        whole = ",".join(groups + [tail])
    return f"{sign}₹{whole}" + ("" if frac == "00" else f".{frac}")


def create_alert(db: Session, user_id: int, dedupe_key: str, type_: str, title: str, message: str,
                 source: str = "rule") -> Alert | None:
    """Insert the alert unless this condition already alerted. Safe against concurrent runs."""
    if db.scalar(select(Alert.id).where(Alert.user_id == user_id, Alert.dedupe_key == dedupe_key)):
        return None
    alert = Alert(user_id=user_id, dedupe_key=dedupe_key, type=type_, title=title, message=message, source=source)
    try:
        with db.begin_nested():  # savepoint: a duplicate only rolls back this insert
            db.add(alert)
        return alert
    except IntegrityError:
        return None


def check_budget_rules(db: Session, user: User, today: date) -> list[Alert]:
    created: list[Alert] = []
    ym = f"{today.year}-{today.month:02d}"
    status = fs.budget_status(db, user.id, today.year, today.month, today)

    # 1. Monthly budget thresholds (only the highest crossed threshold alerts).
    total = status["total_budget"]
    if total and total > 0:
        used = status["percentage_used"]
        for threshold, level in BUDGET_THRESHOLDS:
            if used >= threshold:
                title = "Monthly budget exceeded" if threshold == 100 else f"{threshold}% of monthly budget used"
                msg = (f"You have spent {inr(status['spent'])} of your {inr(total)} budget ({used:.0f}%) "
                       f"with {status['days_remaining']} day(s) left this month.")
                a = create_alert(db, user.id, f"budget:{ym}:{threshold}", level, title, msg)
                if a:
                    created.append(a)
                break

        # 2. Pace warning: on track to overshoot, while still under budget.
        if today.day >= 7 and status["projected_over_budget"] and status["spent"] < total:
            a = create_alert(
                db, user.id, f"pace:{ym}", "WARNING", "On track to exceed your budget",
                f"At your current pace you may spend about {inr(status['projected_spend'])} this month, "
                f"above your {inr(total)} budget. Staying under {inr(status['safe_daily_spend'])}/day keeps you on budget.",
            )
            if a:
                created.append(a)

    # 3. Category limits.
    for c in status["categories"]:
        for threshold, level in CATEGORY_THRESHOLDS:
            if c["percentage_used"] >= threshold:
                title = (f"{c['category']} limit exceeded" if threshold == 100
                         else f"{c['category']} at {threshold}% of limit")
                msg = f"{c['category']}: {inr(c['spent'])} spent of {inr(c['limit'])} limit this month."
                a = create_alert(db, user.id, f"cat:{ym}:{c['category']}:{threshold}", level, title, msg)
                if a:
                    created.append(a)
                break

    # 4. Today's spending vs daily estimate.
    daily_est = status["daily_estimate"]
    if daily_est > 0:
        today_spent = fs.sum_expenses(db, user.id, today, today)
        if today_spent >= daily_est * 2:
            a = create_alert(db, user.id, f"daily:{today.isoformat()}", "WARNING", "High spending today",
                             f"You spent {inr(today_spent)} today, at least double your daily estimate of {inr(daily_est)}.")
            if a:
                created.append(a)

    # 5. Savings goal at risk (from day 10, when the projection is meaningful).
    goal = status["savings_goal"]
    if goal > 0 and status["income"] > 0 and today.day >= 10:
        projected_net = status["income"] - status["projected_spend"]
        if projected_net < goal:
            a = create_alert(db, user.id, f"savings:{ym}:at_risk", "WARNING", "Savings goal at risk",
                             f"Projected savings this month are about {inr(projected_net)}, below your goal of {inr(goal)}.")
            if a:
                created.append(a)
    return created


def check_anomaly(db: Session, user: User, expense: Expense) -> Alert | None:
    """Flag an expense that is far above the user's usual spending in that category.

    Rule: at least 5 earlier expenses in the category during the last 90 days, and the new
    amount is >= 3x their median AND at least ₹500 above it. The median ignores one-off spikes
    better than the average does."""
    since = expense.expense_date - timedelta(days=90)
    history = [fs.D(a) for a in db.scalars(
        select(Expense.amount).where(
            Expense.user_id == user.id, Expense.category == expense.category, Expense.id != expense.id,
            Expense.expense_date >= since, Expense.expense_date <= expense.expense_date,
        )
    )]
    if len(history) < ANOMALY_MIN_HISTORY:
        return None
    median = fs.D(statistics.median(history))
    amount = fs.D(expense.amount)
    if median > 0 and amount >= median * ANOMALY_MULTIPLIER and amount - median >= ANOMALY_MIN_EXCESS:
        ratio = float(amount / median)
        return create_alert(
            db, user.id, f"anomaly:expense:{expense.id}", "WARNING", f"Unusual {expense.category} expense",
            f"{inr(amount)} on {expense.expense_date.strftime('%d %b')} is {ratio:.1f}x your typical "
            f"{expense.category} expense ({inr(median)}). If this was planned, you can ignore this alert.",
            source="anomaly",
        )
    return None


def check_daily_reminders(db: Session, user: User, today: date) -> list[Alert]:
    """Run once a day by the scheduled job (not on every request)."""
    created = []
    has_any = db.scalar(select(Expense.id).where(Expense.user_id == user.id).limit(1))
    if has_any:
        recent = db.scalar(select(Expense.id).where(Expense.user_id == user.id,
                                                    Expense.expense_date >= today - timedelta(days=2)).limit(1))
        if not recent:
            a = create_alert(db, user.id, f"reminder:{today.isoformat()}", "INFO", "Don't forget to log expenses",
                             "No expenses recorded in the last 3 days. Small purchases add up!")
            if a:
                created.append(a)

    # On the 1st, review last month's savings goal.
    if today.day == 1:
        py, pm = prev_month(today.year, today.month)
        status = fs.budget_status(db, user.id, py, pm, today)
        goal = status["savings_goal"]
        if goal > 0 and status["income"] > 0:
            label = month_bounds(py, pm)[0].strftime("%B")
            if status["net_savings"] >= goal:
                a = create_alert(db, user.id, f"savings:{py}-{pm:02d}:reached", "INFO", f"Savings goal reached in {label} 🎉",
                                 f"You saved {inr(status['net_savings'])} against a goal of {inr(goal)}.")
            else:
                a = create_alert(db, user.id, f"savings:{py}-{pm:02d}:missed", "WARNING", f"Savings goal missed in {label}",
                                 f"You saved {inr(status['net_savings'])} against a goal of {inr(goal)}.")
            if a:
                created.append(a)
    return created
