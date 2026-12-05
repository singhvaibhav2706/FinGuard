from datetime import date
from decimal import Decimal

from sqlalchemy import Boolean, CheckConstraint, Date, ForeignKey, Index, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from core.database import Base
from models.base import Money, TimestampMixin


class Expense(TimestampMixin, Base):
    __tablename__ = "expenses"
    __table_args__ = (
        CheckConstraint("amount > 0", name="amount_positive"),
        # A recurring template can generate at most one copy per date -> the job is idempotent.
        UniqueConstraint("recurrence_source_id", "expense_date", name="uq_expenses_recurrence_date"),
        Index("ix_expenses_user_date", "user_id", "expense_date"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    amount: Mapped[Decimal] = mapped_column(Money)
    category: Mapped[str] = mapped_column(String(30))
    description: Mapped[str | None] = mapped_column(String(200), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    payment_method: Mapped[str] = mapped_column(String(20), default="cash")
    tags: Mapped[str | None] = mapped_column(String(200), nullable=True)
    expense_date: Mapped[date] = mapped_column(Date)
    # Recurring: the ORIGINAL row is the template (is_recurring=True). The scheduler creates
    # normal copies that point back to it through recurrence_source_id.
    is_recurring: Mapped[bool] = mapped_column(Boolean, default=False)
    recurrence_type: Mapped[str | None] = mapped_column(String(10), nullable=True)
    # Last date the scheduler generated a copy for (templates only). Stored instead of derived,
    # so deleting a generated copy does not make it come back.
    recurrence_last_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    recurrence_source_id: Mapped[int | None] = mapped_column(
        ForeignKey("expenses.id", ondelete="SET NULL"), nullable=True, index=True
    )

    user = relationship("User", back_populates="expenses")
