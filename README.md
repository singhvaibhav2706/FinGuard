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

## Screenshots

Try the app live at https://fin-guard-bd85.vercel.app (create a free account; no real money is involved).



| Dashboard | Budget |
|---|---|
| ![Dashboard](screenshots/dashboard.png) | ![Budget](screenshots/budget.png) |
| **Reports** | **FinBot** |
| ![Reports](screenshots/reports.png) | ![FinBot](screenshots/finbot.png) |

<table>
  <tr>
    <th>Light mode</th>
    <th>Phone</th>
  </tr>
  <tr>
    <td valign="middle"><img src="screenshots/light-mode.png" alt="FinGuard dashboard in light mode" width="560"></td>
    <td align="center" valign="middle"><img src="screenshots/phone.jpg" alt="FinGuard dashboard on a phone" width="240"></td>
  </tr>
</table>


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
├── .github/workflows/       ci.yml (tests) and jobs.yml (scheduled jobs)
└── render.yaml              how Render builds and starts the backend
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

## Environment variables

The backend reads its settings from environment variables: `backend/.env` locally, the hosting dashboard in production. `backend/.env.example` lists all of them with comments. The frontend needs none.

| Variable | Local value | Production value |
|---|---|---|
| `ENV` | `development` | `production` (turns on the safety checks and hides `/docs`) |
| `DATABASE_URL` | `sqlite:///./finguard.db` | PostgreSQL connection string with `?sslmode=require` |
| `SECRET_KEY` | any 32+ random characters | a different 32+ random value (changing it logs everyone out) |
| `COOKIE_SECURE` | `false` | `true` |
| `CORS_ORIGINS` | `http://localhost:5173` | the frontend's URL, without a trailing slash |
| `GEMINI_API_KEY` | optional | your Google AI Studio key |
| `GEMINI_MODEL` | `gemini-flash-lite-latest` | same |
| `AI_PROVIDER` | `gemini` | `gemini` (`openrouter` or `none` also possible) |
| `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` | empty | optional backup AI provider |
| `JOBS_TOKEN` | empty | a 32+ character secret, shared with the scheduled-jobs workflow |
| `ENABLE_SCHEDULER` | `false` (or `true` to run jobs locally) | `false` |
| `DEFAULT_TIMEZONE` | `Asia/Kolkata` | same |

Never commit a real `.env` file. It is listed in `.gitignore`.

## Database

- **Local:** SQLite, a single file (`backend/finguard.db`), with nothing to install.
- **Production:** PostgreSQL 17. Any provider works; FinGuard uses Neon's free tier. Use the **direct** connection string (not the "pooled" one) and keep `sslmode=require`. `postgres://` and `postgresql://` URLs are both accepted.
- **Tables are created and updated by Alembic migrations**, never by hand:
  ```powershell
  cd backend
  alembic upgrade head                                  # create / update the tables
  alembic revision --autogenerate -m "describe change"  # after editing models/
  ```
  The production server runs `alembic upgrade head` on every start.
- **Money** is stored as exact decimals (`NUMERIC(12,2)`), not floating point.
- **Deleting an account** deletes all of that user's data (`ON DELETE CASCADE`).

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

## API documentation

Run the backend locally and open http://localhost:8000/docs for the interactive API reference, which lists every endpoint with its inputs and outputs. It is switched off in production.

## Deploy your own copy

You need free accounts on GitHub, [Neon](https://neon.tech), [Render](https://render.com) and [Vercel](https://vercel.com), plus a Gemini key from [Google AI Studio](https://aistudio.google.com/apikey).

1. **GitHub:** push this repository. The **CI** workflow runs all tests on every push.
2. **Database (Neon):** create a PostgreSQL 17 project in a **US region** (e.g. AWS US East 1). Under **Connect**, turn **Connection pooling off** and copy the connection string.
3. **Backend (Render):**
   - Choose **New → Blueprint** and pick the repository. Render reads `render.yaml`: Python 3.13, region `virginia`, migrations on start, health check `/api/health`, and auto-generated `SECRET_KEY` and `JOBS_TOKEN`.
   - When asked, enter `DATABASE_URL` (the Neon string), `GEMINI_API_KEY`, and `CORS_ORIGINS` (use a placeholder until step 5).
   - When the service is live, `https://<your-service>.onrender.com/api/health` should show `"status":"ok"`.
4. **Frontend (Vercel):**
   - In `frontend/vercel.json`, set the `/api/:path*` rewrite's `destination` to your Render URL, then commit and push.
   - Choose **Add New → Project**, import the repository, set **Root Directory** to `frontend` (Vite is detected automatically), and deploy.
5. **Connect them:** on Render, set `CORS_ORIGINS` to your Vercel URL (no trailing slash).
6. **Scheduled jobs:**
   - Under GitHub → Settings → Secrets and variables → Actions, add `FINGUARD_API_URL` (your Render URL) and `FINGUARD_JOBS_TOKEN` (the `JOBS_TOKEN` value from Render).
   - Under Actions → **Scheduled jobs → Run workflow**, choose `daily` to test it. Afterwards the jobs run every day at 21:00 IST and on Sundays at 20:00 IST.

**Why `/api` goes through Vercel:** the browser only ever talks to one domain. The login cookie therefore works even in browsers that block third-party cookies, and the Content-Security-Policy can forbid connections to any other domain.

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| The backend won't start: "Unsafe production configuration" | A required production setting is missing or unsafe | The log lists each problem; correct it in the Render environment |
| `/api/health` fails with a database error | Wrong `DATABASE_URL`, or the pooled host | Use the direct (non-`-pooler`) connection string with `sslmode=require` |
| The first request takes about a minute | The free Render server was asleep | Expected on the free plan; a paid plan doesn't sleep |
| Logged out on every page reload | The browser calls Render directly instead of `/api` on Vercel | Check the rewrite destination in `frontend/vercel.json` |
| FinBot shows "Basic answer, AI unavailable" | The AI call failed | In the Render logs, search for `reason=`. "API key not valid": paste the key again. "User location is not supported": the backend must run in a supported region, such as the US. `status=429`: a quota limit; wait and retry. |
| Scheduled job fails with 403 | The GitHub secret doesn't match `JOBS_TOKEN` | Copy the value from Render again, without spaces |
| Blank page with a `Content-Security-Policy` error | The inline script in `frontend/index.html` was changed | Run `npm test`; it prints the new hash to put in `vercel.json` |
| `alembic upgrade head` fails locally | An old `finguard.db` from an earlier schema | Delete `backend/finguard.db` (local test data only) and run it again |
| `python -m scripts.check_ai` reports a failure | Missing or invalid `GEMINI_API_KEY` in `backend/.env` | Create or copy a key from Google AI Studio |

## Future improvements

- **Bank and UPI statement import** (CSV/PDF) with automatic categorisation, instead of manual entry only.
- **Real-time alerts** with WebSockets or browser push notifications, instead of polling every minute.
- **Scaling out:** move the rate limiter to Redis, run several backend instances, and run migrations as a pre-deploy step.
- **Deploy only after CI passes**, instead of deploying every push.
- **Shared budgets** for families or flatmates.
- **More languages** (Hindi first) and multiple currencies.
- **Goal-based savings plans** and reminders for bills and SIP dates.
- **End-to-end browser tests** (e.g. Playwright) alongside the current unit and API tests.

## Known limits

- **Free hosting:** the backend sleeps after about 15 minutes idle.
- **Gemini region:** the backend must run in a region where Google offers the free Gemini API. It runs in Render's US (Virginia) region, because Singapore was refused.
- **Single instance:** the rate limiter lives in memory, so the app is designed for **one** backend instance.
- **No bank import:** expenses and income are entered by hand.
- **Not financial advice:** FinBot's answers explain your own numbers and are not financial advice.
