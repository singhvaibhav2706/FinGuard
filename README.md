# # 🛡️ FinGuard

An AI-powered personal finance management app built with **FastAPI** (Python) backend and **React** (Vite) frontend. Track expenses, manage budgets, get AI insights, and chat with FinBot — your personal finance assistant.

---

## 📁 Project Structure

```
FinGuard/
├── backend/                  # FastAPI Python backend
│   ├── main.py               # App entry point, CORS, router setup
│   ├── config.py             # Environment config (settings)
│   ├── database.py           # SQLAlchemy DB setup (SQLite)
│   ├── requirements.txt      # Python dependencies
│   ├── .env                  # Backend environment variables
│   ├── FinGuard.db       # SQLite database (auto-created)
│   ├── models/               # SQLAlchemy ORM models
│   │   ├── user.py
│   │   ├── expense.py
│   │   ├── budget.py
│   │   ├── alert.py
│   │   ├── investment.py
│   │   └── chat_message.py
│   ├── routers/              # API route handlers
│   │   ├── auth.py           # Register / Login / Me
│   │   ├── expenses.py       # CRUD for expenses
│   │   ├── budgets.py        # Budget & category limits
│   │   ├── reports.py        # Daily / Weekly / Monthly reports
│   │   ├── alerts.py         # Alert management
│   │   ├── chatbot.py        # FinBot chat endpoint
│   │   └── users.py          # User profile management
│   ├── schemas/              # Pydantic request/response schemas
│   ├── services/             # Business logic
│   │   ├── ai_service.py     # OpenRouter / Gemini AI calls
│   │   ├── alert_service.py  # Rule-based & AI alert generation
│   │   ├── report_service.py # Report aggregation logic
│   │   └── scheduler.py      # APScheduler periodic jobs
│   └── utils/
│       ├── auth.py           # JWT creation & password hashing
│       └── helpers.py        # Shared utility functions
│
└── frontend/                 # React + Vite frontend
    ├── index.html
    ├── package.json
    ├── vite.config.js
    ├── tailwind.config.js
    ├── .env                  # Frontend environment variables
    └── src/
        ├── App.jsx           # Routes, auth pages, layout
        ├── main.jsx          # React entry point
        ├── api/
        │   └── client.js     # Axios instance with JWT interceptor
        ├── store/
        │   └── useStore.js   # Zustand global state
        ├── pages/
        │   ├── Dashboard.jsx
        │   ├── AddExpense.jsx
        │   ├── Budget.jsx
        │   ├── Reports.jsx
        │   ├── Alerts.jsx
        │   ├── Chatbot.jsx
        │   ├── Profile.jsx
        │   ├── Onboarding.jsx
        │   ├── LoadingScreen.jsx
        │   └── FAQ.jsx
        ├── components/
        │   ├── Layout/       # Sidebar, Navbar, MobileNav
        │   ├── Cards/        # SummaryCard, BudgetProgressCard, etc.
        │   ├── Charts/       # Recharts-based chart components
        │   ├── FinBot.jsx
        │   └── AlertBanner.jsx
        └── utils/
            ├── constants.js  # Categories, payment methods, user types
            └── formatters.js # Currency, date formatting helpers
```

---

## ✅ Prerequisites

Make sure the following are installed on your machine before starting:

| Tool | Version | Download |
|------|---------|----------|
| Python | 3.10 or higher | https://python.org |
| Node.js | 18 or higher | https://nodejs.org |
| npm | comes with Node.js | — |
| Git | any | https://git-scm.com |

> **Tip:** To check versions, run `python --version`, `node --version`, `npm --version` in your terminal.

---

## ⚙️ Environment Setup

### Backend `.env` — `FinGuard/backend/.env`

```env
DATABASE_URL=sqlite:///./FinGuard.db
SECRET_KEY=your-super-secret-jwt-key-change-this-in-production
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=10080
OPENROUTER_API_KEY=your-openrouter-api-key-here
FRONTEND_URL=http://localhost:5173
```

**How to get the OpenRouter API Key:**
1. Go to https://openrouter.ai
2. Sign up / Log in
3. Go to **Keys** → **Create Key**
4. Copy the key and paste it as `OPENROUTER_API_KEY`
5. The app uses `google/gemini-2.0-flash-lite-preview-02-05:free` (a free model — no billing required)

> ⚠️ **Important:** Change `SECRET_KEY` to a long random string before deploying. Never commit your real `.env` to GitHub.

---

### Frontend `.env` — `FinGuard/frontend/.env`

```env
VITE_API_BASE_URL=http://localhost:8000/api
```

This tells the React app where to find the backend. Keep it as-is for local development.

---

## 🚀 Running the Project Locally

Open **two terminal windows** — one for backend, one for frontend.

---

### Terminal 1 — Backend (FastAPI)

```bash
# 1. Navigate to the backend folder
cd FinGuard/backend

# 2. Create a Python virtual environment
python -m venv venv

# 3. Activate the virtual environment
# On Windows:
venv\Scripts\activate
# On Mac/Linux:
source venv/bin/activate

# 4. Install dependencies
pip install -r requirements.txt

# 5. Start the backend server
uvicorn main:app --reload
```

✅ Backend will be running at: **http://localhost:8000**

You can view the interactive API docs at: **http://localhost:8000/docs**

---

### Terminal 2 — Frontend (React + Vite)

```bash
# 1. Navigate to the frontend folder
cd FinGuard/frontend

# 2. Install Node.js dependencies
npm install

# 3. Start the development server
npm run dev
```

✅ Frontend will be running at: **http://localhost:5173**

---

## 🖥️ Using the App

### Step 1 — Register
Go to **http://localhost:5173/register** and create a new account with your name, email, and password (minimum 6 characters).

### Step 2 — Onboarding
After registering, you'll be taken to the **Onboarding wizard**. Fill in:
- Your **user type** (Student / Professional / Businessman / General)
- Your **monthly income**
- Your **monthly budget** target
- Your **daily spending estimate**
- Your **savings goal**

### Step 3 — Dashboard
The dashboard shows:
- **Summary cards** — today's spending, monthly total, budget remaining, savings
- **AI Insights card** — spending forecast and personalized tips
- **Recent expenses** list
- **Budget progress** bar

### Step 4 — Add Expenses
Click **Add Expense** in the sidebar to log a new expense:
- Enter the amount (₹)
- Select a **category** (Food, Transport, Entertainment, Shopping, Health, Education, Rent, Investment, Other)
- Choose a **payment method** (Cash, UPI, Card, Net Banking)
- Add an optional **note**
- The AI will automatically detect if the expense is unusually high compared to your average

### Step 5 — Budget Management
Go to **Budget** to:
- Set your monthly budget for the current month
- Add **category limits** (e.g., max ₹3000 on Food)
- View how much you've used vs. your limits

### Step 6 — Reports
Go to **Reports** to view:
- **Daily Report** — hourly spending breakdown with bar chart
- **Weekly Report** — day-by-day breakdown for the current week
- **Monthly Report** — full month trend with a line chart
- Each report includes an **AI-generated summary** with insights and suggestions

### Step 7 — FinBot (AI Chatbot)
Go to **Chatbot** to chat with FinBot — your personal finance assistant.
- FinBot has access to your last 30 days of financial data
- Ask things like:
  - *"How much did I spend on food this month?"*
  - *"Am I going to exceed my budget?"*
  - *"Where can I cut back?"*
  - *"What's my biggest expense category?"*

### Step 8 — Alerts
Go to **Alerts** to view:
- **Rule-based alerts** — triggered when you hit 70% of your budget, exceed category limits, etc.
- **AI alerts** — generated when the AI detects unusual spending spikes
- You can mark alerts as read or dismiss them

### Step 9 — Profile
Go to **Profile** to:
- Update your name, user type, income, budget, daily estimate, and savings goal
- Log out of your account

---

## 📦 Expense Categories

| Category | Icon |
|----------|------|
| Food | 🍔 |
| Transport | 🚗 |
| Entertainment | 🎬 |
| Shopping | 🛍️ |
| Health | 🏥 |
| Education | 📚 |
| Rent | 🏠 |
| Investment | 📈 |
| Other | 📦 |

---

## 🤖 AI Features Summary

| Feature | Where | Description |
|---------|-------|-------------|
| **Report Summary** | Reports page | AI analyzes your spending and gives a personalized written summary |
| **Spending Forecast** | Dashboard | Predicts your end-of-month spending based on current pace |
| **Weekly Tips** | Dashboard | 3 personalized money-saving tips based on your week |
| **Anomaly Detection** | Add Expense | Alerts you if a new expense is unusually high (3× your average in that category) |
| **AI Alerts** | Alerts page | Flags unusual patterns like weekend overspending or sudden spikes |
| **FinBot Chat** | Chatbot page | Conversational AI with full access to your financial data |

All AI features use **OpenRouter** with the free **Gemini 2.0 Flash** model.

---

## 🔧 Common Issues & Fixes

### ❌ `ModuleNotFoundError` on backend start
Make sure you activated your virtual environment before running uvicorn:
```bash
venv\Scripts\activate   # Windows
source venv/bin/activate  # Mac/Linux
```

### ❌ Frontend shows "Network Error" or can't reach backend
- Make sure the backend is running on port 8000
- Check that `VITE_API_BASE_URL=http://localhost:8000/api` is set in `frontend/.env`

### ❌ AI features show "AI analysis temporarily unavailable"
- Your `OPENROUTER_API_KEY` in `backend/.env` is missing or invalid
- Get a free key at https://openrouter.ai

### ❌ `bcrypt` version conflict
If you see bcrypt errors, install the pinned version:
```bash
pip install bcrypt==4.0.1
```

### ❌ Port already in use
If port 8000 is taken, run uvicorn on a different port:
```bash
uvicorn main:app --reload --port 8001
```
Then update `frontend/.env` to `VITE_API_BASE_URL=http://localhost:8001/api`

---

## 🏗️ Building for Production

### Backend
Deploy using a production ASGI server like **Gunicorn**:
```bash
pip install gunicorn
gunicorn main:app -w 4 -k uvicorn.workers.UvicornWorker
```

### Frontend
Build the static files:
```bash
cd frontend
npm run build
# Output will be in frontend/dist/
```
Deploy the `dist/` folder to any static host (Netlify, Vercel, Nginx, etc.).

> ⚠️ Before deploying, update `FRONTEND_URL` in `backend/.env` and `VITE_API_BASE_URL` in `frontend/.env` to your real domain URLs.

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| Backend Framework | FastAPI |
| Database | SQLite via SQLAlchemy ORM |
| Auth | JWT (python-jose) + bcrypt |
| AI / LLM | OpenRouter API (Gemini 2.0 Flash) |
| Scheduler | APScheduler |
| Frontend Framework | React 18 + Vite |
| Styling | Tailwind CSS |
| State Management | Zustand |
| HTTP Client | Axios |
| Charts | Recharts |
| Icons | Lucide React |
| Toasts | React Hot Toast |
| Date Handling | date-fns |

---

## 📄 License

This project is for personal/educational use. Feel free to modify and extend it as needed.
