"""The Alembic migrations must build exactly the schema the models describe."""
import os
import subprocess
import sys
import tempfile
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]


def _database_url() -> str:
    """A fresh SQLite file, or the PostgreSQL test database (emptied first) when TEST_DATABASE_URL is set."""
    if os.environ.get("TEST_DATABASE_URL"):
        from sqlalchemy import text

        from core.database import Base, engine
        Base.metadata.drop_all(engine)  # the autouse fixture created the tables; migrations must start empty
        with engine.begin() as conn:
            conn.execute(text("DROP TABLE IF EXISTS alembic_version"))
        return os.environ["TEST_DATABASE_URL"]
    return f"sqlite:///{(Path(tempfile.mkdtemp()) / 'mig.db').as_posix()}"


def test_alembic_upgrade_and_no_pending_changes():
    env = {**os.environ, "DATABASE_URL": _database_url()}
    up = subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"], cwd=BACKEND, env=env,
                        capture_output=True, text=True)
    assert up.returncode == 0, up.stderr
    check = subprocess.run([sys.executable, "-m", "alembic", "check"], cwd=BACKEND, env=env, capture_output=True, text=True)
    assert check.returncode == 0, check.stdout + check.stderr
    down = subprocess.run([sys.executable, "-m", "alembic", "downgrade", "base"], cwd=BACKEND, env=env,
                          capture_output=True, text=True)
    assert down.returncode == 0, down.stderr
