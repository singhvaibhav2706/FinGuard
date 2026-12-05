from datetime import date
from decimal import Decimal

from sqlalchemy import Boolean, CheckConstraint, Date, ForeignKey, Index, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from core.database import Base
from models.base import Money, TimestampMixin


class Income(TimestampMixin, Base):
    __tablename__ = "incomes"
    __table_args__ = (
        CheckConstraint("amount > 0", name="amount_positive"),
        UniqueConstraint("recurrence_source_id", "income_date", name="uq_incomes_recurrence_date"),
        Index("ix_incomes_user_date", "user_id", "income_date"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    amount: Mapped[Decimal] = mapped_column(Money)
    source: Mapped[str] = mapped_column(String(30))
    description: Mapped[str | None] = mapped_column(String(200), nullable=True)
    income_date: Mapped[date] = mapped_column(Date)
    is_recurring: Mapped[bool] = mapped_column(Boolean, default=False)
    recurrence_type: Mapped[str | None] = mapped_column(String(10), nullable=True)
    # Last date the scheduler generated a copy for (templates only). Stored instead of derived,
    # so deleting a generated copy does not make it come back.
    recurrence_last_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    recurrence_source_id: Mapped[int | None] = mapped_column(
        ForeignKey("incomes.id", ondelete="SET NULL"), nullable=True, index=True
    )

    user = relationship("User", back_populates="incomes")
