"""Turns recurring templates into real dated entries.

A recurring expense/income is stored once as a "template" (is_recurring=True). This service
creates the copies that are due up to today. Copies point back to the template through
recurrence_source_id, and the UNIQUE(recurrence_source_id, date) constraint makes it safe to
run any number of times: it never creates the same occurrence twice.
"""
import calendar
from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from core.timeutils import add_months
from models import Expense, Income

MAX_OCCURRENCES_PER_RUN = 400


def next_date(d: date, recurrence: str, anchor_day: int) -> date:
    if recurrence == "daily":
        return d + timedelta(days=1)
    if recurrence == "weekly":
        return d + timedelta(weeks=1)
    # monthly: keep the template's day of month where possible (31st -> 30th/28th as needed)
    nxt = add_months(d.replace(day=1), 1)
    return nxt.replace(day=min(anchor_day, calendar.monthrange(nxt.year, nxt.month)[1]))


def _materialize(db: Session, model, date_attr: str, user_id: int, today: date, copy_fields: list[str]) -> int:
    created = 0
    templates = db.scalars(select(model).where(
        model.user_id == user_id, model.is_recurring.is_(True), model.recurrence_source_id.is_(None)
    )).all()
    for t in templates:
        tdate = getattr(t, date_attr)
        last = t.recurrence_last_date or tdate
        d = next_date(last, t.recurrence_type, tdate.day)
        n = 0
        while d <= today and n < MAX_OCCURRENCES_PER_RUN:
            fields = {f: getattr(t, f) for f in copy_fields}
            db.add(model(user_id=user_id, recurrence_source_id=t.id, is_recurring=False, recurrence_type=None,
                         **{date_attr: d}, **fields))
            created += 1
            n += 1
            t.recurrence_last_date = d
            d = next_date(d, t.recurrence_type, tdate.day)
    if created:
        db.flush()
    return created


def materialize_for_user(db: Session, user_id: int, today: date) -> int:
    n = _materialize(db, Expense, "expense_date", user_id, today,
                     ["amount", "category", "description", "notes", "payment_method", "tags"])
    n += _materialize(db, Income, "income_date", user_id, today, ["amount", "source", "description"])
    return n
