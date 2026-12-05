"""FastAPI dependencies shared by routers: the current user and their local 'today'."""
from datetime import date

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from core.database import get_db
from core.security import TokenError, decode_token
from core.timeutils import today_for
from models import User

bearer = HTTPBearer(auto_error=False)

UNAUTHORIZED = HTTPException(
    status_code=status.HTTP_401_UNAUTHORIZED,
    detail="Not authenticated",
    headers={"WWW-Authenticate": "Bearer"},
)


def get_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> User:
    if creds is None or creds.scheme.lower() != "bearer":
        raise UNAUTHORIZED
    try:
        payload = decode_token(creds.credentials, "access")
        user_id = int(payload["sub"])
    except (TokenError, ValueError):
        raise UNAUTHORIZED from None
    user = db.get(User, user_id)
    if user is None or user.token_version != payload["tv"]:
        raise UNAUTHORIZED  # user deleted, logged out, or password changed
    return user


def get_user_today(user: User = Depends(get_current_user)) -> date:
    return today_for(user.timezone)
