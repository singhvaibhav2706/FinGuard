"""All ORM models. Importing this package registers every table on Base.metadata."""
from models.ai_insight import AIInsight
from models.alert import Alert
from models.budget import Budget, CategoryLimit
from models.chat_message import ChatMessage
from models.expense import Expense
from models.income import Income
from models.investment import Investment
from models.user import User

__all__ = ["User", "Expense", "Income", "Budget", "CategoryLimit", "Alert", "Investment", "ChatMessage", "AIInsight"]
