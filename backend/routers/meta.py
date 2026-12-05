"""Public, non-sensitive app metadata: health check, vocabularies and FAQ."""
from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from core.constants import (
    EXPENSE_CATEGORIES,
    INCOME_SOURCES,
    INVESTMENT_TYPES,
    PAYMENT_METHODS,
    RECURRENCE_TYPES,
    TRANSFER_CATEGORIES,
    USER_TYPES,
)
from core.database import get_db
from services.ai import client

router = APIRouter(tags=["Meta"])


@router.get("/health")
def health(db: Session = Depends(get_db)):
    """Used by Render to check the service: verifies the database answers."""
    db.execute(text("SELECT 1"))
    return {"status": "ok", "database": "ok", "ai_configured": client.is_configured()}


@router.get("/meta")
def meta():
    return {
        "expense_categories": [{"name": n, "color": c, "is_transfer": n in TRANSFER_CATEGORIES}
                               for n, c in EXPENSE_CATEGORIES.items()],
        "payment_methods": PAYMENT_METHODS,
        "income_sources": INCOME_SOURCES,
        "user_types": USER_TYPES,
        "investment_types": INVESTMENT_TYPES,
        "recurrence_types": RECURRENCE_TYPES,
        "currency": "INR",
    }


FAQ = [
    {"category": "Getting started", "items": [
        {"q": "How do I set up my account?", "a": "After registering, the setup wizard asks for your income, monthly budget, daily estimate and optional category limits. You can change all of them later on the Budget and Income pages."},
        {"q": "Can I edit or delete an expense?", "a": "Yes. Open Transactions, then use the edit or delete button on any row. Deleting asks for confirmation first."},
    ]},
    {"category": "Budgets & savings", "items": [
        {"q": "How is 'net savings' calculated?", "a": "Net savings = income recorded this month minus spending this month. Money logged in the Investment category is not counted as spending, because it is still your money."},
        {"q": "What is the projection?", "a": "What you have spent so far, plus your everyday spending continuing at its current daily average for the rest of the month. Fixed costs like rent, bills and recurring payments are counted once. It is an estimate, not a prediction."},
        {"q": "When do I get budget alerts?", "a": "When you cross 50%, 80% and 100% of your monthly budget, 80% and 100% of a category limit, when today's spending is double your daily estimate, and when your pace would exceed the budget. Each condition alerts only once."},
    ]},
    {"category": "AI features", "items": [
        {"q": "How does FinBot work?", "a": "FinGuard first calculates your figures (this month, last month, categories, budget) from your records. FinBot only receives those verified numbers and explains them, so it does not make up amounts."},
        {"q": "What data is sent to the AI provider?", "a": "Totals, category amounts, dates and short expense descriptions. Your name, email and password are never sent. The AI provider is Google Gemini."},
        {"q": "What if the AI is unavailable?", "a": "Everything except the AI text keeps working. FinBot replies with your key numbers straight from your records instead."},
    ]},
    {"category": "Privacy & security", "items": [
        {"q": "Can other users see my data?", "a": "No. Every request is checked against your login, and every database query is limited to your own records."},
        {"q": "How do I delete my account?", "a": "Profile -> Delete account. This permanently removes your account and all your financial data."},
    ]},
]


@router.get("/faq")
def faq():
    return FAQ
