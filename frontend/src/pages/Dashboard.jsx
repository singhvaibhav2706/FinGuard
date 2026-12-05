/**
 * Dashboard: ONE request (GET /api/dashboard) returns every number on this page, all computed
 * by the backend's finance service. The AI card loads separately so numbers never wait for AI.
 */
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowDownRight, ArrowUpRight, CalendarClock, PiggyBank, Plus, Receipt, Target, TrendingUp, Wallet } from 'lucide-react';
import { api } from '../lib/api';
import { fmtDate, inr, monthName, PAYMENT_LABELS, percent, toneForPercent } from '../lib/format';
import { useAuth } from '../store/auth';
import { useUI } from '../store/ui';
import { Badge, CategoryDot, PageHeader, ProgressBar, StatCard } from '../components/ui/Display';
import { CardSkeleton, EmptyState, ErrorState, Skeleton } from '../components/ui/States';
import { Button } from '../components/ui/Button';
import { CategoryDonut, IncomeExpenseBars } from '../components/charts/Charts';
import { InsightCard } from '../components/dashboard/InsightCard';

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function DashboardSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="Loading dashboard">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="card card-pad space-y-3">
            <Skeleton className="h-3 w-1/2" />
            <Skeleton className="h-7 w-2/3" />
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <CardSkeleton lines={5} className="lg:col-span-2" />
        <CardSkeleton lines={5} />
      </div>
    </div>
  );
}

function BudgetCard({ m }) {
  if (!m.has_budget) {
    return (
      <section className="card card-pad lg:col-span-2">
        <h2 className="section-title">Monthly budget</h2>
        <EmptyState icon={Target} title="No budget for this month" message="Set one to get progress tracking, a month-end projection and alerts." action={<Link to="/budget" className="btn-primary">Set a budget</Link>} />
      </section>
    );
  }
  const pct = m.percentage_used;
  const projectedPct = m.total_budget ? (Number(m.projected_spend) / Number(m.total_budget)) * 100 : null;
  return (
    <section className="card card-pad lg:col-span-2" aria-labelledby="budget-title">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="budget-title" className="section-title">{monthName(m.year, m.month)} budget</h2>
          <p className="muted text-sm">Day {m.days_elapsed} of {m.days_in_month} · {m.days_remaining} days left</p>
        </div>
        <Badge tone={toneForPercent(pct)}>{percent(pct)} used</Badge>
      </div>
      <div className="mt-4 flex items-baseline justify-between gap-2">
        <p className="text-2xl font-semibold">{inr(m.spent)}</p>
        <p className="muted text-sm">of {inr(m.total_budget)}</p>
      </div>
      <ProgressBar className="mt-2" value={pct} label="Budget used" marker={projectedPct} />
      <dl className="mt-5 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
        <div>
          <dt className="muted">Remaining</dt>
          <dd className={`mt-0.5 font-semibold ${Number(m.remaining) < 0 ? 'text-red-600 dark:text-red-400' : ''}`}>{inr(m.remaining)}</dd>
        </div>
        <div>
          <dt className="muted">Safe to spend / day</dt>
          <dd className="mt-0.5 font-semibold">{inr(m.safe_daily_spend)}</dd>
        </div>
        <div>
          <dt className="muted" title="Spent so far + everyday spending continuing at the current daily average. Fixed costs are counted once.">Projected month-end</dt>
          <dd className={`mt-0.5 font-semibold ${m.projected_over_budget ? 'text-red-600 dark:text-red-400' : ''}`}>{inr(m.projected_spend)}</dd>
        </div>
        <div>
          <dt className="muted">Daily estimate</dt>
          <dd className="mt-0.5 font-semibold">{Number(m.daily_estimate) ? inr(m.daily_estimate) : '–'}</dd>
        </div>
      </dl>
      {m.projected_over_budget && (
        <p className="mt-4 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          At the current pace you may end the month about {inr(Number(m.projected_spend) - Number(m.total_budget))} over budget. This is an estimate, not a prediction.
        </p>
      )}
      {m.categories.length > 0 && (
        <div className="mt-5 space-y-3">
          <h3 className="text-sm font-medium">Category limits</h3>
          {m.categories.map((c) => (
            <div key={c.category}>
              <div className="mb-1 flex justify-between text-sm">
                <span className="flex items-center gap-2"><CategoryDot color={c.color} />{c.category}</span>
                <span className="muted">{inr(c.spent)} / {inr(c.limit)}</span>
              </div>
              <ProgressBar value={c.percentage_used} label={`${c.category} limit used`} />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function HealthCard({ health }) {
  const tone = health.score === null ? 'neutral' : health.score >= 60 ? 'green' : health.score >= 40 ? 'amber' : 'red';
  return (
    <section className="card card-pad" aria-labelledby="health-title">
      <div className="flex items-center justify-between">
        <h2 id="health-title" className="section-title">Financial health</h2>
        {health.label && <Badge tone={tone}>{health.label}</Badge>}
      </div>
      <p className="mt-3 text-4xl font-semibold">
        {health.score ?? '–'}
        <span className="muted text-base font-normal"> / 100</span>
      </p>
      <ul className="mt-4 space-y-3">
        {health.components.map((c) => (
          <li key={c.name} className="text-sm">
            <div className="flex justify-between">
              <span className="font-medium">{c.name}</span>
              <span className="muted">{c.score === null ? 'not scored' : `${c.score}/${c.max}`}</span>
            </div>
            <p className="muted mt-0.5 text-xs">{c.detail}</p>
          </li>
        ))}
      </ul>
      <p className="muted mt-4 text-xs">A simple score from your savings rate, budget pace and category limits, all calculated from your records.</p>
    </section>
  );
}

export default function Dashboard() {
  const user = useAuth((s) => s.user);
  const openExpense = useUI((s) => s.openExpenseDialog);
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api.get('/dashboard').then((r) => r.data),
  });

  const header = (
    <PageHeader
      title={`${greeting()}, ${user?.name?.split(' ')[0] || 'there'}`}
      description={data ? `Here is where you stand on ${fmtDate(data.today, 'EEEE, d MMMM')}.` : 'Your money at a glance.'}
    />
  );

  if (isLoading) return <>{header}<DashboardSkeleton /></>;
  if (isError) return <>{header}<div className="card"><ErrorState error={error} onRetry={refetch} /></div></>;

  const m = data.month;
  if (!data.has_any_data && !m.has_budget) {
    return (
      <>
        {header}
        <div className="card">
          <EmptyState icon={Wallet} title="Nothing here yet" message="Add your first expense or income and this dashboard fills in with your budget, trends and health score."
            action={<div className="flex flex-wrap justify-center gap-2"><Button onClick={() => openExpense()}><Plus className="h-4 w-4" />Add expense</Button><Link to="/income" className="btn-secondary">Add income</Link></div>} />
        </div>
      </>
    );
  }

  return (
    <>
      {header}
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Spent this month" value={inr(m.spent)} hint={m.invested > 0 ? `${inr(m.invested)} invested (not counted)` : `${inr(data.today_spent)} today`} icon={ArrowUpRight} tone="red" />
          <StatCard label="Income this month" value={inr(m.income)} hint={m.income > 0 ? 'Recorded so far' : <Link to="/income" className="text-brand-600 hover:underline dark:text-brand-400">Add income</Link>} icon={ArrowDownRight} tone="green" />
          <StatCard label="Net savings" value={inr(m.net_savings)} hint="Income minus spending" icon={PiggyBank} tone={Number(m.net_savings) < 0 ? 'red' : 'blue'} />
          <StatCard
            label="Savings goal"
            value={!Number(m.savings_goal) ? '–' : m.savings_goal_progress >= 100 ? 'Reached' : percent(m.savings_goal_progress)}
            hint={!Number(m.savings_goal) ? 'No goal set' : m.savings_goal_progress >= 100 ? `${inr(m.net_savings)} saved, goal ${inr(m.savings_goal)}` : `of ${inr(m.savings_goal)} goal`}
            icon={Target}
            tone="amber"
          />
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <BudgetCard m={m} />
          <HealthCard health={data.health} />
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <section className="card card-pad" aria-labelledby="cat-title">
            <h2 id="cat-title" className="section-title">Where it went this month</h2>
            {data.category_breakdown.length ? (
              <>
                <CategoryDonut data={data.category_breakdown} height={200} />
                <ul className="mt-3 space-y-1.5 text-sm">
                  {data.category_breakdown.slice(0, 6).map((c) => (
                    <li key={c.category} className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2"><CategoryDot color={c.color} />{c.category}</span>
                      <span className="muted">{inr(c.amount)} · {percent(c.percentage)}</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <EmptyState icon={Receipt} title="No spending this month" />
            )}
          </section>
          <section className="card card-pad lg:col-span-2" aria-labelledby="trend-title">
            <div className="flex items-center justify-between">
              <h2 id="trend-title" className="section-title flex items-center gap-2"><TrendingUp className="h-4 w-4" aria-hidden="true" />Last 6 months</h2>
              <Link to="/reports" className="text-sm font-medium text-brand-600 hover:underline dark:text-brand-400">Reports</Link>
            </div>
            <div className="mt-3"><IncomeExpenseBars data={data.monthly_trend} /></div>
          </section>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <section className="card lg:col-span-2" aria-labelledby="recent-title">
            <div className="flex items-center justify-between px-4 pt-4 sm:px-5">
              <h2 id="recent-title" className="section-title flex items-center gap-2"><CalendarClock className="h-4 w-4" aria-hidden="true" />Recent expenses</h2>
              <Link to="/transactions" className="text-sm font-medium text-brand-600 hover:underline dark:text-brand-400">View all</Link>
            </div>
            {data.recent_transactions.length ? (
              <ul className="divide-y divide-slate-100 px-4 py-2 dark:divide-slate-800 sm:px-5">
                {data.recent_transactions.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{t.description || t.category}</p>
                      <p className="muted text-xs">{t.category} · {fmtDate(t.date, 'd MMM')} · {PAYMENT_LABELS[t.payment_method] || t.payment_method}</p>
                    </div>
                    <span className="shrink-0 text-sm font-semibold">{inr(t.amount, { exact: true })}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState icon={Receipt} title="No expenses yet" action={<Button size="sm" onClick={() => openExpense()}><Plus className="h-4 w-4" />Add expense</Button>} />
            )}
          </section>
          <InsightCard kind="monthly" />
        </div>
      </div>
    </>
  );
}
