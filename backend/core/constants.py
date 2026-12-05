"""Fixed vocabularies shared by validation, reports and the frontend (GET /api/meta).

Keeping them on the backend means the server is the single source of truth: the frontend
reads them from /api/meta instead of keeping its own copy that could drift.
"""

EXPENSE_CATEGORIES: dict[str, str] = {
    # name -> chart colour
    "Food": "#F97316",
    "Groceries": "#84CC16",
    "Transport": "#3B82F6",
    "Rent": "#8B5CF6",
    "Bills & Utilities": "#06B6D4",
    "Shopping": "#EC4899",
    "Entertainment": "#EAB308",
    "Health": "#EF4444",
    "Education": "#14B8A6",
    "Travel": "#6366F1",
    "Investment": "#22C55E",
    "Other": "#94A3B8",
}

# Money moved into investments is not "spent": it is excluded from spending totals and
# counts towards savings instead.
TRANSFER_CATEGORIES = {"Investment"}

# Usually paid once a month: the projection counts these once instead of extrapolating them daily.
FIXED_CATEGORIES = {"Rent", "Bills & Utilities", "Education"}

PAYMENT_METHODS = ["cash", "upi", "card", "netbanking", "wallet", "other"]

INCOME_SOURCES = ["Salary", "Freelance", "Business", "Pocket Money", "Investment Returns", "Gift", "Refund", "Other"]

USER_TYPES = ["student", "professional", "businessman", "general"]

INVESTMENT_TYPES = ["SIP", "FD", "RD", "Stocks", "PPF", "Gold", "Crypto", "Other"]

RECURRENCE_TYPES = ["daily", "weekly", "monthly"]


def category_color(name: str) -> str:
    return EXPENSE_CATEGORIES.get(name, "#94A3B8")
