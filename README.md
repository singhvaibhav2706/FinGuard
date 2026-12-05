# FinGuard

**A personal finance app for India:** track expenses and income, set monthly budgets, get alerts before you overspend, and ask **FinBot** questions about your own money in plain English.

**Live:** https://fin-guard-bd85.vercel.app

> The backend runs on a free server that sleeps when unused. The first visit after a quiet period can take up to about 50 seconds.

---

## Features

| Area | What it does |
|---|---|
| **Expenses** | Add, edit, delete, search and filter by date, category, payment method and amount. Daily, weekly or monthly **recurring** entries are added automatically. |
| **Income** | An income ledger (salary, freelance, …) so savings are real numbers, not guesses. Recurring income is supported. |
| **Budgets** | A monthly budget, a daily estimate, a savings goal and per-category limits. One click copies last month's budget. |
| **Dashboard** | Spent vs budget, safe-to-spend per day, a month-end estimate, a 0–100 financial health score with its reasons, and charts. |
| **Alerts** | At 50%, 80% and 100% of the budget, at 80% and 100% of a category limit, for a pace warning, a high-spending day, an unusual expense, a savings goal at risk, and a reminder to log expenses. Each alert fires **once**. |
| **Reports** | Daily, weekly, monthly, yearly or custom ranges with charts. **CSV export** and **Print / PDF**. |
| **FinBot** | A chat assistant powered by Google Gemini. It answers **only from figures FinGuard computed**, so it can't invent numbers. If the AI is unavailable, it still replies with your key numbers. |
| **AI insights** | A short monthly and weekly summary on the dashboard and in reports. It's cached until your numbers change. |
| **Account** | Onboarding, a profile and time-zone setting, change password (signs out other devices), and delete account with all its data. |
| **UI** | Responsive from phones to desktops, light and dark theme, keyboard-accessible dialogs, and loading, empty and error states on every page. |

## How it is built

```mermaid
flowchart LR
  U[Browser] -->|HTTPS| V["Vercel<br/>React app + security headers"]
  V -->|"/api/* forwarded"| R["Render<br/>FastAPI backend (Python)"]
  R -->|SQL over TLS| N[("Neon<br/>PostgreSQL")]
  R -->|HTTPS| G["Google Gemini API"]
  GH["GitHub Actions"] -->|"daily / weekly jobs"| R
  GH -.->|"tests on every push"| GH
```

| Part | Technology | Its job |
|---|---|---|
| Frontend | **React 19**, **Vite 8**, **Tailwind CSS**, React Router, TanStack Query, Zustand, Recharts, Axios | The screens. It shows numbers but never calculates money: every figure comes from the API. |
| Backend | **FastAPI** (Python 3.13), **SQLAlchemy 2**, **Pydantic 2**, **Alembic** | Login, validation and **all** money calculations, alerts, reports and AI prompts. |
| Database | **PostgreSQL 17** on **Neon** (SQLite for local development) | Stores users, expenses, incomes, budgets, alerts, chats and cached insights. Money is stored as exact decimals. |
| AI | **Google Gemini** (OpenRouter as an optional backup) | Turns a computed fact sheet into friendly sentences. It never does the maths. |
| Hosting | **Vercel** (frontend), **Render** (backend, US region), **Neon** (database) | All on free plans. |
| Automation | **GitHub Actions** | Runs the tests on every push, and triggers the daily and weekly jobs. |

## Repository layout

```
FG_Rework/
├── backend/                 FastAPI app
│   ├── main.py              app setup, middleware (request id, security headers), routers
│   ├── core/                settings, database, JWT and passwords, rate limiter, time helpers
│   ├── models/              database tables (SQLAlchemy)
│   ├── schemas/             request and response shapes plus validation (Pydantic)
│   ├── routers/             HTTP endpoints only: no business logic
│   ├── services/            business logic: finance maths, alerts, reports, recurring, jobs
│   │   └── ai/              fact sheet, FinBot, insights, Gemini/OpenRouter client
│   ├── alembic/             database migrations
│   ├── scripts/check_ai.py  checks that the AI key works
│   └── tests/               50 pytest tests
├── frontend/                React app
│   ├── src/lib/             api client (tokens and refresh), formatting, query cache
│   ├── src/store/           session and UI state (Zustand)
│   ├── src/pages/           one file per screen
│   ├── src/components/      UI kit, layout, forms, charts
│   ├── src/test/            29 Vitest tests
│   └── vercel.json          /api forwarding, security headers, caching
├── docs/                    audit, phase reports, deployment guide, technical reference
├── .github/workflows/       ci.yml (tests) and jobs.yml (scheduled jobs)
├── render.yaml              how Render builds and starts the backend
└── CHANGES_LOG.txt          every change, explained in plain language
```

## Run it locally (Windows)

You need **Python 3.13** (newer versions also work) and **Node.js 22.12+**.

**1. Backend** (in a terminal):
```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
copy .env.example .env
```
Edit `backend/.env`:
- Set `SECRET_KEY` to a long random value. Generate one with `python -c "import secrets;print(secrets.token_urlsafe(48))"`.
- Optional: set `GEMINI_API_KEY` (from https://aistudio.google.com/apikey).

Then:
```powershell
alembic upgrade head
uvicorn main:app --reload
```
The API runs at http://localhost:8000, and its interactive docs are at http://localhost:8000/docs.

**2. Frontend** (in a second terminal):
```powershell
cd frontend
npm install
npm run dev
```
Open http://localhost:5173. Vite forwards `/api` to the backend, so no extra settings are needed.

**Optional checks:**
- `python -m scripts.check_ai` (in `backend`) tests the Gemini key without printing it.
- Set `ENABLE_SCHEDULER=true` in `backend/.env` to run the daily and weekly jobs inside the local server. Leave it `false` in production, where the jobs run differently.

## Tests

```powershell
cd backend;  python -m pytest;  python -m ruff check .
cd frontend; npm test;          npm run lint;  npm run build
```

| Suite | What it covers |
|---|---|
| Backend (50) | Auth and token revocation, users can't see each other's data, expenses and filters, recurring entries, budget maths, reports, CSV safety, alerts firing once, jobs, the AI fact sheet and fallbacks, key masking in logs, migrations |
| Frontend (29) | Formatting, the API client's refresh logic, components, and the security header configuration in `vercel.json` |

GitHub Actions runs the backend suite on **both SQLite and PostgreSQL 17** on every push, plus frontend lint, tests, build and a dependency audit.

## Security in short

- **Passwords:** hashed with bcrypt, never stored as plain text.
- **Sessions:**
  - A short **access token** (30 minutes) is kept only in memory.
  - A **refresh token** (7 days) sits in an **httpOnly cookie**, which JavaScript can't read.
  - Logging out or changing the password invalidates all of the user's older tokens.
- **Data isolation:** every query is limited to the logged-in user, and another user's record returns 404.
- **Rate limits:** on login, registration, password change, FinBot and AI insights.
- **Website protection:**
  - A **Content-Security-Policy** allows only FinGuard's own scripts.
  - Pages can't be framed, which prevents clickjacking.
  - HTTPS is enforced (HSTS).
- **Secrets:**
  - They live only in the hosting dashboards. `.env` files are never committed.
  - The production server **refuses to start** with unsafe settings (SQLite, insecure cookies, missing job token).
- **AI:**
  - Gemini receives only computed figures, never your email or name.
  - Provider errors are logged with keys masked and are never shown to users.

## Documentation

| Document | Contents |
|---|---|
| [docs/05_TECHNICAL_REFERENCE.md](docs/05_TECHNICAL_REFERENCE.md) | **Start here for the internals:** architecture, request flow, login and refresh, data model, money rules, alerts, AI pipeline, jobs, API, configuration, operations |
| [docs/04_DEPLOYMENT.md](docs/04_DEPLOYMENT.md) | Step-by-step deployment to Neon, Render, Vercel and GitHub Actions; troubleshooting |
| [docs/03_PHASE4_FRONTEND.md](docs/03_PHASE4_FRONTEND.md) | How the frontend was rebuilt and tested |
| [docs/02_PHASE3_BACKEND.md](docs/02_PHASE3_BACKEND.md) | How the backend was rebuilt and tested |
| [docs/01_AUDIT_REPORT.md](docs/01_AUDIT_REPORT.md) | Audit of the original app: every problem found |
| [CHANGES_LOG.txt](CHANGES_LOG.txt) | Every change in plain language, plus "How FinGuard works, the simple version" |

## Known limits

- **Free hosting:** the backend sleeps after about 15 minutes idle.
- **Gemini region:** the backend must run in a region where Google offers the free Gemini API. It runs in Render's US (Virginia) region, because Singapore was refused.
- **Single instance:** the rate limiter lives in memory, so the app is designed for **one** backend instance.
- **No bank import:** expenses and income are entered by hand.
- **Not financial advice:** FinBot's answers explain your own numbers and are not financial advice.
