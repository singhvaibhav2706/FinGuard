from datetime import datetime

from sqlalchemy import DateTime, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from core.database import Base
from models.base import TimestampMixin


class User(TimestampMixin, Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    email: Mapped[str] = mapped_column(String(254), unique=True, index=True)  # always stored lowercase
    password_hash: Mapped[str] = mapped_column(String(255))
    user_type: Mapped[str] = mapped_column(String(20), default="general")
    timezone: Mapped[str] = mapped_column(String(64), default="Asia/Kolkata")
    # Incremented on logout / password change -> every older token becomes invalid.
    token_version: Mapped[int] = mapped_column(Integer, default=0)
    onboarded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    # cascade + passive_deletes: deleting a user deletes all of their financial data.
    expenses = relationship("Expense", back_populates="user", cascade="all, delete-orphan", passive_deletes=True)
    incomes = relationship("Income", back_populates="user", cascade="all, delete-orphan", passive_deletes=True)
    budgets = relationship("Budget", back_populates="user", cascade="all, delete-orphan", passive_deletes=True)
    category_limits = relationship("CategoryLimit", back_populates="user", cascade="all, delete-orphan", passive_deletes=True)
    alerts = relationship("Alert", back_populates="user", cascade="all, delete-orphan", passive_deletes=True)
    investments = relationship("Investment", back_populates="user", cascade="all, delete-orphan", passive_deletes=True)
    chat_messages = relationship("ChatMessage", back_populates="user", cascade="all, delete-orphan", passive_deletes=True)
    ai_insights = relationship("AIInsight", back_populates="user", cascade="all, delete-orphan", passive_deletes=True)
