from decimal import Decimal

from sqlalchemy import CheckConstraint, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from core.database import Base
from models.base import Money, TimestampMixin


class Budget(TimestampMixin, Base):
    """One budget per user per calendar month (enforced by the unique constraint)."""
    __tablename__ = "budgets"
    __table_args__ = (
        UniqueConstraint("user_id", "year", "month", name="uq_budgets_user_period"),
        CheckConstraint("month BETWEEN 1 AND 12", name="month_range"),
        CheckConstraint("total_budget >= 0", name="total_non_negative"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    year: Mapped[int] = mapped_column(Integer)
    month: Mapped[int] = mapped_column(Integer)
    total_budget: Mapped[Decimal] = mapped_column(Money)
    daily_estimate: Mapped[Decimal] = mapped_column(Money, default=0)
    savings_goal: Mapped[Decimal] = mapped_column(Money, default=0)

    user = relationship("User", back_populates="budgets")


class CategoryLimit(TimestampMixin, Base):
    __tablename__ = "category_limits"
    __table_args__ = (
        UniqueConstraint("user_id", "year", "month", "category", name="uq_category_limits_user_period_cat"),
        CheckConstraint("month BETWEEN 1 AND 12", name="month_range"),
        CheckConstraint("limit_amount > 0", name="limit_positive"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    year: Mapped[int] = mapped_column(Integer)
    month: Mapped[int] = mapped_column(Integer)
    category: Mapped[str] = mapped_column(String(30))
    limit_amount: Mapped[Decimal] = mapped_column(Money)

    user = relationship("User", back_populates="category_limits")
