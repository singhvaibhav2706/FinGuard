from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from core.database import Base
from core.timeutils import utcnow


class AIInsight(Base):
    """Cache of AI-written insights. Regenerated only when the underlying numbers change
    (detected through data_hash), so viewing the dashboard does not cost an AI call."""
    __tablename__ = "ai_insights"
    __table_args__ = (UniqueConstraint("user_id", "kind", "period_key", name="uq_ai_insights_user_kind_period"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(20))        # monthly / weekly
    period_key: Mapped[str] = mapped_column(String(20))  # 2026-12 / 2026-W49
    data_hash: Mapped[str] = mapped_column(String(64))
    content: Mapped[str] = mapped_column(Text)
    model: Mapped[str] = mapped_column(String(100))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    user = relationship("User", back_populates="ai_insights")
