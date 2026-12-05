import jwt

from core.config import settings
from tests.conftest import register


def test_register_returns_token_and_user(client):
    r = client.post("/api/auth/register", json={"name": "Asha", "email": "Asha@Example.com", "password": "Secret123"})
    assert r.status_code == 201
    body = r.json()
    assert body["user"]["email"] == "asha@example.com"  # normalised to lowercase
    assert "password" not in str(body).lower().replace("password_hash", "")
    assert "fg_refresh" in r.cookies


def test_duplicate_email_is_case_insensitive(client):
    register(client, email="asha@example.com")
    r = client.post("/api/auth/register", json={"name": "X", "email": "ASHA@example.com", "password": "Secret123"})
    assert r.status_code == 409


def test_registration_validation(client):
    bad = [
        {"name": "A", "email": "not-an-email", "password": "Secret123"},
        {"name": "", "email": "a@b.com", "password": "Secret123"},
        {"name": "A", "email": "a@b.com", "password": "short1"},
        {"name": "A", "email": "a@b.com", "password": "onlyletters"},
        {"name": "A", "email": "a@b.com", "password": "a1" * 40},  # > 72 bytes
    ]
    for body in bad:
        assert client.post("/api/auth/register", json=body).status_code == 422, body


def test_login_success_and_wrong_password(client):
    register(client)
    ok = client.post("/api/auth/login", json={"email": "ASHA@example.com", "password": "Secret123"})
    assert ok.status_code == 200 and ok.json()["access_token"]
    bad = client.post("/api/auth/login", json={"email": "asha@example.com", "password": "Wrong1234"})
    assert bad.status_code == 401 and bad.json()["detail"] == "Invalid email or password"
    unknown = client.post("/api/auth/login", json={"email": "nobody@example.com", "password": "Wrong1234"})
    assert unknown.status_code == 401 and unknown.json()["detail"] == bad.json()["detail"]


def test_protected_routes_need_a_valid_token(client, auth):
    assert client.get("/api/expenses").status_code == 401
    assert client.get("/api/expenses", headers={"Authorization": "Bearer garbage"}).status_code == 401
    # token signed with another secret
    forged = jwt.encode({"sub": "1", "tv": 0, "type": "access", "exp": 9999999999}, "x" * 40, algorithm="HS256")
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {forged}"}).status_code == 401
    # correctly signed but no expiry
    no_exp = jwt.encode({"sub": "1", "tv": 0, "type": "access"}, settings.SECRET_KEY, algorithm="HS256")
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {no_exp}"}).status_code == 401
    # a refresh token cannot be used as an access token
    refresh = client.cookies.get("fg_refresh")
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {refresh}"}).status_code == 401
    assert client.get("/api/auth/me", headers=auth).status_code == 200


def test_refresh_and_logout_revoke_tokens(client, auth):
    r = client.post("/api/auth/refresh")
    assert r.status_code == 200
    new_auth = {"Authorization": f"Bearer {r.json()['access_token']}"}
    assert client.get("/api/auth/me", headers=new_auth).status_code == 200

    assert client.post("/api/auth/logout").status_code == 200
    # every token issued before logout is now invalid
    assert client.get("/api/auth/me", headers=auth).status_code == 401
    assert client.get("/api/auth/me", headers=new_auth).status_code == 401
    assert client.post("/api/auth/refresh").status_code == 401


def test_change_password(client, auth):
    r = client.post("/api/auth/change-password", headers=auth,
                    json={"current_password": "Wrong1234", "new_password": "NewSecret456"})
    assert r.status_code == 400
    r = client.post("/api/auth/change-password", headers=auth,
                    json={"current_password": "Secret123", "new_password": "NewSecret456"})
    assert r.status_code == 200
    assert client.get("/api/auth/me", headers=auth).status_code == 401  # old token revoked
    assert client.post("/api/auth/login", json={"email": "asha@example.com", "password": "NewSecret456"}).status_code == 200


def test_login_rate_limit(client):
    register(client)
    codes = [client.post("/api/auth/login", json={"email": "asha@example.com", "password": "Wrong1234"}).status_code
             for _ in range(6)]
    assert codes[:5] == [401] * 5 and codes[5] == 429


def test_profile_update_and_validation(client, auth):
    r = client.patch("/api/users/me", headers=auth, json={"name": "Asha K", "user_type": "student", "timezone": "Asia/Dubai"})
    assert r.status_code == 200 and r.json()["timezone"] == "Asia/Dubai"
    assert client.patch("/api/users/me", headers=auth, json={"user_type": "admin"}).status_code == 422
    assert client.patch("/api/users/me", headers=auth, json={"name": None}).status_code == 422
    assert client.patch("/api/users/me", headers=auth, json={"timezone": "Mars/Base"}).status_code == 422
    r = client.post("/api/users/me/onboarding-complete", headers=auth)
    assert r.json()["onboarded_at"] is not None


def test_delete_account_removes_everything(client, auth):
    from tests.conftest import add_expense
    add_expense(client, auth, 100)
    assert client.request("DELETE", "/api/users/me", headers=auth, json={"password": "nope"}).status_code == 400
    assert client.request("DELETE", "/api/users/me", headers=auth, json={"password": "Secret123"}).status_code == 204
    assert client.post("/api/auth/login", json={"email": "asha@example.com", "password": "Secret123"}).status_code == 401
    from core.database import SessionLocal
    from models import Expense
    with SessionLocal() as db:
        assert db.query(Expense).count() == 0


def test_production_refuses_unsafe_settings():
    """ENV=production must not start with SQLite, insecure cookies, the in-process scheduler or no jobs token."""
    import pytest
    from pydantic import ValidationError

    from core.config import Settings

    base = {"ENV": "production", "SECRET_KEY": "x" * 40, "_env_file": None}
    with pytest.raises(ValidationError) as exc:
        Settings(**base, DATABASE_URL="sqlite:///./prod.db", COOKIE_SECURE=False, ENABLE_SCHEDULER=True, JOBS_TOKEN="")
    msg = str(exc.value)
    for fragment in ("SQLite", "COOKIE_SECURE", "ENABLE_SCHEDULER", "JOBS_TOKEN"):
        assert fragment in msg
    ok = Settings(**base, DATABASE_URL="postgres://u:p@db.example.com/fg?sslmode=require", COOKIE_SECURE=True,
                  ENABLE_SCHEDULER=False, JOBS_TOKEN="j" * 40)
    assert ok.DATABASE_URL.startswith("postgresql+psycopg://")


def test_jobs_endpoint_rejects_non_ascii_token(client):
    r = client.post("/api/jobs/daily", headers={"X-Jobs-Token": "töken".encode("utf-8")})
    assert r.status_code == 403
