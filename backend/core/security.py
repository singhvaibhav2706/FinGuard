"""Password hashing (bcrypt) and JWT creation/verification (PyJWT).

Token strategy
--------------
* Access token  – short-lived (30 min), sent by the frontend in the `Authorization: Bearer` header.
                  The frontend keeps it only in memory.
* Refresh token – long-lived (7 days), stored in an httpOnly cookie that JavaScript cannot read.
                  Used only by POST /api/auth/refresh to obtain a new access token.
* Both tokens carry `tv` (token version). Logging out increments the user's token_version,
  which instantly invalidates every token issued before.
"""
import uuid
from datetime import UTC, datetime, timedelta

import bcrypt
import jwt

from core.config import settings

# A precomputed hash used when the email does not exist, so login takes the same time
# whether or not the account exists (prevents account enumeration by timing).
_DUMMY_HASH = bcrypt.hashpw(b"finguard-dummy-password", bcrypt.gensalt())


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, hashed: str | None) -> bool:
    candidate = password.encode("utf-8")
    if not hashed:
        bcrypt.checkpw(candidate, _DUMMY_HASH)
        return False
    try:
        return bcrypt.checkpw(candidate, hashed.encode("utf-8"))
    except ValueError:
        return False


def _create_token(user_id: int, token_version: int, token_type: str, lifetime: timedelta) -> str:
    now = datetime.now(UTC)
    payload = {
        "sub": str(user_id),
        "tv": token_version,
        "type": token_type,
        "iat": now,
        "exp": now + lifetime,
        "jti": uuid.uuid4().hex,
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def create_access_token(user_id: int, token_version: int) -> str:
    return _create_token(user_id, token_version, "access", timedelta(minutes=settings.ACCESS_TOKEN_MINUTES))


def create_refresh_token(user_id: int, token_version: int) -> str:
    return _create_token(user_id, token_version, "refresh", timedelta(days=settings.REFRESH_TOKEN_DAYS))


class TokenError(Exception):
    pass


def decode_token(token: str, expected_type: str) -> dict:
    try:
        payload = jwt.decode(
            token,
            settings.SECRET_KEY,
            algorithms=[settings.JWT_ALGORITHM],
            options={"require": ["exp", "sub", "type", "tv"]},
        )
    except jwt.PyJWTError as exc:
        raise TokenError(str(exc)) from exc
    if payload.get("type") != expected_type:
        raise TokenError("wrong token type")
    return payload
