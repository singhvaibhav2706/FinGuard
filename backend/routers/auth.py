"""Registration, login, token refresh, logout and password change."""
from fastapi import APIRouter, Cookie, Depends, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from core.config import settings
from core.database import get_db
from core.deps import get_current_user
from core.rate_limit import client_ip, limiter
from core.security import TokenError, create_access_token, create_refresh_token, decode_token, hash_password, verify_password
from models import User
from schemas.auth import ChangePasswordIn, LoginIn, RegisterIn, TokenOut, UserOut
from schemas.common import Message

router = APIRouter(prefix="/auth", tags=["Authentication"])

REFRESH_COOKIE = "fg_refresh"
COOKIE_PATH = "/api/auth"  # the browser only sends the refresh cookie to auth endpoints


def _issue_tokens(response: Response, user: User) -> TokenOut:
    refresh = create_refresh_token(user.id, user.token_version)
    response.set_cookie(
        REFRESH_COOKIE, refresh, max_age=settings.REFRESH_TOKEN_DAYS * 86400, httponly=True,
        secure=settings.COOKIE_SECURE, samesite="lax", path=COOKIE_PATH,
    )
    return TokenOut(access_token=create_access_token(user.id, user.token_version),
                    expires_in=settings.ACCESS_TOKEN_MINUTES * 60, user=UserOut.model_validate(user))


@router.post("/register", response_model=TokenOut, status_code=status.HTTP_201_CREATED)
def register(data: RegisterIn, request: Request, response: Response, db: Session = Depends(get_db)):
    limiter.check(f"register:{client_ip(request)}", limit=5, window_seconds=3600)
    if db.scalar(select(User.id).where(User.email == data.email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "An account with this email already exists")
    user = User(name=data.name, email=data.email, password_hash=hash_password(data.password),
                timezone=settings.DEFAULT_TIMEZONE)
    db.add(user)
    try:
        db.commit()
    except IntegrityError:  # two simultaneous registrations with the same email
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "An account with this email already exists") from None
    return _issue_tokens(response, user)


@router.post("/login", response_model=TokenOut)
def login(data: LoginIn, request: Request, response: Response, db: Session = Depends(get_db)):
    limiter.check(f"login-ip:{client_ip(request)}", limit=20, window_seconds=300)
    limiter.check(f"login-email:{data.email}", limit=5, window_seconds=300)
    user = db.scalar(select(User).where(User.email == data.email))
    if not verify_password(data.password, user.password_hash if user else None):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid email or password")
    return _issue_tokens(response, user)


@router.post("/refresh", response_model=TokenOut)
def refresh(response: Response, fg_refresh: str | None = Cookie(default=None), db: Session = Depends(get_db)):
    if not fg_refresh:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Session expired, please log in again")
    try:
        payload = decode_token(fg_refresh, "refresh")
        user = db.get(User, int(payload["sub"]))
    except (TokenError, ValueError):
        user, payload = None, {}
    if user is None or user.token_version != payload.get("tv"):
        response.delete_cookie(REFRESH_COOKIE, path=COOKIE_PATH)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Session expired, please log in again")
    return _issue_tokens(response, user)  # rotates the refresh cookie too


@router.post("/logout", response_model=Message)
def logout(response: Response, fg_refresh: str | None = Cookie(default=None), db: Session = Depends(get_db)):
    """Invalidates every token of this user (all devices) and clears the cookie.
    Works with just the refresh cookie, so it succeeds even if the access token already expired."""
    if fg_refresh:
        try:
            payload = decode_token(fg_refresh, "refresh")
            user = db.get(User, int(payload["sub"]))
            if user and user.token_version == payload["tv"]:
                user.token_version += 1
                db.commit()
        except (TokenError, ValueError):
            pass
    response.delete_cookie(REFRESH_COOKIE, path=COOKIE_PATH)
    return Message(message="Logged out")


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    return user


@router.post("/change-password", response_model=TokenOut)
def change_password(data: ChangePasswordIn, response: Response, user: User = Depends(get_current_user),
                    db: Session = Depends(get_db)):
    limiter.check(f"change-pw:{user.id}", limit=5, window_seconds=900)
    if not verify_password(data.current_password, user.password_hash):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Current password is incorrect")
    user.password_hash = hash_password(data.new_password)
    user.token_version += 1  # sign out other devices
    db.commit()
    return _issue_tokens(response, user)
