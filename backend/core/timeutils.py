"""Time helpers. All "today / this month" logic uses the USER's timezone, not the server's.

The server on Render runs in UTC; an Indian user at 01:00 IST is still on the previous day
in UTC. Every period calculation therefore goes through these helpers.
"""
import calendar
from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from core.config import settings


def utcnow() -> datetime:
    return datetime.now(UTC)


def get_zone(tz_name: str | None) -> ZoneInfo:
    try:
        return ZoneInfo(tz_name or settings.DEFAULT_TIMEZONE)
    except (ZoneInfoNotFoundError, ValueError):
        return ZoneInfo(settings.DEFAULT_TIMEZONE)


def is_valid_timezone(tz_name: str) -> bool:
    try:
        ZoneInfo(tz_name)
        return True
    except (ZoneInfoNotFoundError, ValueError):
        return False


def today_for(tz_name: str | None) -> date:
    return datetime.now(get_zone(tz_name)).date()


def month_bounds(year: int, month: int) -> tuple[date, date]:
    last = calendar.monthrange(year, month)[1]
    return date(year, month, 1), date(year, month, last)


def week_bounds(d: date) -> tuple[date, date]:
    start = d - timedelta(days=d.weekday())
    return start, start + timedelta(days=6)


def year_bounds(year: int) -> tuple[date, date]:
    return date(year, 1, 1), date(year, 12, 31)


def prev_month(year: int, month: int) -> tuple[int, int]:
    return (year - 1, 12) if month == 1 else (year, month - 1)


def add_months(d: date, months: int) -> date:
    """Add months, clamping the day (31 Jan + 1 month = 28/29 Feb)."""
    m = d.month - 1 + months
    y = d.year + m // 12
    m = m % 12 + 1
    return date(y, m, min(d.day, calendar.monthrange(y, m)[1]))


def days_between(start: date, end: date) -> int:
    """Inclusive day count."""
    return (end - start).days + 1


def last_n_days_range(today: date, n: int) -> tuple[date, date]:
    """The n days ending today, inclusive."""
    return today - timedelta(days=n - 1), today
