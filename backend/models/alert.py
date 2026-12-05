from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Index, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from core.database import Base
from core.timeutils import utcnow


class Alert(Base):
    __tablename__ = "alerts"
    __table_args__ = (
        # dedupe_key identifies the CONDITION (e.g. "budget:2026-12:80"); the same condition
        # can never create a second alert, no matter how often the checks run.
        UniqueConstraint("user_id", "dedupe_key", name="uq_alerts_user_dedupe"),
        Index("ix_alerts_user_created", "user_id", "created_at"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    type: Mapped[str] = mapped_column(String(10))       # INFO / WARNING / DANGER
    source: Mapped[str] = mapped_column(String(10), default="rule")  # rule / anomaly / ai
    title: Mapped[str] = mapped_column(String(200))
    message: Mapped[str] = mapped_column(Text)
    dedupe_key: Mapped[str] = mapped_column(String(120))
    is_read: Mapped[bool] = mapped_column(Boolean, default=False)
    # Dismissed alerts are hidden but kept, so their dedupe_key keeps blocking repeats.
    dismissed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    user = relationship("User", back_populates="alerts")
