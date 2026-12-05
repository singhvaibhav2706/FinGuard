/**
 * Budget planning for any month: total budget, daily estimate, savings goal, category limits,
 * history and investment plans. Status numbers come from GET /api/budgets/status.
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ChevronLeft, ChevronRight, Copy, LineChart, Pencil, Plus, Target, Trash2 } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { invalidateFinanceData } from '../lib/queryClient';
import { fmtDate, inr, monthName, percent, toneForPercent } from '../lib/format';
import { collectErrors, validateAmount } from '../lib/validate';
import { useMeta } from '../hooks/useMeta';
import { Badge, PageHeader, ProgressBar, StatCard, Tabs } from '../components/ui/Display';
import { CardSkeleton, EmptyState, ErrorState } from '../components/ui/States';
import { Button } from '../components/ui/Button';
import { Input, Select } from '../components/ui/Field';
import { ConfirmDialog, Modal } from '../components/ui/Modal';
import { BudgetHistoryBars } from '../components/charts/Charts';
import { InvestmentDialog } from '../components/forms/InvestmentDialog';

function BudgetForm({ status, year, month, onClose }) {
  const [form, setForm] = useState({
    total: status.has_budget ? String(status.total_budget) : '',
    daily: status.has_budget && Number(status.daily_estimate) ? String(status.daily_estimate) : '',
    savings: status.has_budget && Number(status.savings_goal) ? String(status.savings_goal) : '',
  });
  const [errors, setErrors] = useState({});
  const save = useMutation({
    mutationFn: (payload) => api.put(`/budgets/${year}/${month}`, payload),
    onSuccess: () => {
      toast.success('Budget saved');
      invalidateFinanceData();
      onClose();
    },
    onError: (err) => toast.error(errorMessage(err)),
  });
  function submit(e) {
    e.preventDefault();
    const errs = collectErrors({
      total: validateAmount(form.total, { label: 'Monthly budget' }),
      daily: validateAmount(form.daily, { allowZero: true, label: 'Daily estimate' }),
      savings: validateAmount(form.savings, { allowZero: true, label: 'Savings goal' }),
    });
    if (!errs.daily && !errs.total && form.daily && Number(form.daily) > Number(form.total)) errs.daily = 'Cannot be more than the monthly budget';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    save.mutate({ total_budget: form.total.trim(), daily_estimate: form.daily.trim() || '0', savings_goal: form.savings.trim() || '0' });
  }
  return (
    <Modal open onClose={onClose} title={`${status.has_budget ? 'Edit' : 'Set'} budget · ${monthName(year, month)}`}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="budget-form" loading={save.isPending}>Save budget</Button></>}>
      <form id="budget-form" onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <Input className="sm:col-span-2" label="Monthly budget" prefix="₹" inputMode="decimal" value={form.total} onChange={(e) => setForm({ ...form, total: e.target.value })} error={errors.total} required help="The most you want to spend this month (investments are not counted)." />
        <Input label="Usual daily spend" prefix="₹" inputMode="decimal" value={form.daily} onChange={(e) => setForm({ ...form, daily: e.target.value })} error={errors.daily} help="Alert when a day is double this." />
        <Input label="Savings goal" prefix="₹" inputMode="decimal" value={form.savings} onChange={(e) => setForm({ ...form, savings: e.target.value })} error={errors.savings} help="Income minus spending you aim for." />
      </form>
    </Modal>
  );
}

function LimitsEditor({ status, year, month }) {
  const { meta } = useMeta();
  const categories = (meta?.expense_categories || []).filter((c) => !c.is_transfer);
  const initial = status.categories.map((c) => ({ category: c.category, amount: String(c.limit) }));
  const [rows, setRows] = useState(initial);
  const [errors, setErrors] = useState({});
  const dirty = JSON.stringify(rows) !== JSON.stringify(initial);
  const save = useMutation({
    mutationFn: (limits) => api.put(`/budgets/${year}/${month}/category-limits`, { limits }),
    onSuccess: () => {
      toast.success('Category limits saved');
      invalidateFinanceData();
    },
    onError: (err) => toast.error(errorMessage(err)),
  });
  function submit() {
    const errs = {};
    rows.forEach((r, i) => {
      const e = validateAmount(r.amount, { label: 'Limit' });
      if (e) errs[i] = e;
    });
    if (new Set(rows.map((r) => r.category)).size !== rows.length) errs.dup = 'Each category can only have one limit';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    save.mutate(rows.map((r) => ({ category: r.category, limit_amount: r.amount.trim() })));
  }
  const spentOf = (cat) => status.categories.find((c) => c.category === cat);
  const unused = categories.filter((c) => !rows.some((r) => r.category === c.name));

  return (
    <section className="card card-pad">
      <div className="mb-4">
        <h2 className="section-title">Category limits</h2>
        <p className="muted text-sm">Alerts at 80% and 100% of each limit. Leave categories without a limit if you do not need one.</p>
      </div>
      {rows.length === 0 && <EmptyState icon={Target} title="No category limits" message="Add one for categories where spending tends to creep up, like Food or Shopping." className="py-6" />}
      <ul className="space-y-4">
        {rows.map((r, i) => {
          const s = spentOf(r.category);
          return (
            <li key={i} className="space-y-2">
              <div className="flex items-start gap-2">
                <Select className="flex-1" aria-label="Category" value={r.category} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, category: e.target.value } : x)))}>
                  {categories.map((c) => <option key={c.name} disabled={c.name !== r.category && rows.some((x) => x.category === c.name)}>{c.name}</option>)}
                </Select>
                <Input className="w-36" aria-label={`${r.category} limit`} prefix="₹" inputMode="decimal" value={r.amount} error={errors[i]} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} />
                <button type="button" className="icon-btn mt-0.5" onClick={() => setRows(rows.filter((_, j) => j !== i))} aria-label={`Remove ${r.category} limit`}><Trash2 className="h-4 w-4" /></button>
              </div>
              {s && (
                <div>
                  <ProgressBar value={s.percentage_used} label={`${r.category} limit used`} />
                  <p className="muted mt-1 text-xs">{inr(s.spent)} spent of {inr(s.limit)} · {s.remaining >= 0 ? `${inr(s.remaining)} left` : `${inr(-s.remaining)} over`}</p>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {errors.dup && <p className="error-text mt-2">{errors.dup}</p>}
      <div className="mt-5 flex flex-wrap justify-between gap-2">
        <Button variant="secondary" size="sm" disabled={!unused.length} onClick={() => setRows([...rows, { category: unused[0].name, amount: '' }])}><Plus className="h-4 w-4" />Add limit</Button>
        <div className="flex gap-2">
          {dirty && <Button variant="ghost" size="sm" onClick={() => { setRows(initial); setErrors({}); }}>Discard</Button>}
          <Button size="sm" onClick={submit} loading={save.isPending} disabled={!dirty}>Save limits</Button>
        </div>
      </div>
    </section>
  );
}

function Overview({ status, year, month, onEdit }) {
  const qc = useQueryClient();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const copy = useMutation({
    mutationFn: () => api.post(`/budgets/${year}/${month}/copy-previous`),
    onSuccess: () => { toast.success('Copied last month’s budget and limits'); invalidateFinanceData(); },
    onError: (err) => toast.error(errorMessage(err)),
  });
  const remove = useMutation({
    mutationFn: () => api.delete(`/budgets/${year}/${month}`),
    onSuccess: () => { toast.success('Budget removed'); setConfirmDelete(false); invalidateFinanceData(); qc.invalidateQueries({ queryKey: ['budget-status'] }); },
    onError: (err) => toast.error(errorMessage(err)),
  });

  if (!status.has_budget) {
    return (
      <div className="card">
        <EmptyState icon={Target} title={`No budget for ${monthName(year, month)}`} message="Set a spending limit for the month, or start from last month's numbers."
          action={<div className="flex flex-wrap justify-center gap-2"><Button onClick={onEdit}>Set budget</Button><Button variant="secondary" onClick={() => copy.mutate()} loading={copy.isPending}><Copy className="h-4 w-4" />Copy last month</Button></div>} />
      </div>
    );
  }
  const isPast = status.days_remaining === 0 && status.days_elapsed === status.days_in_month;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Budget" value={inr(status.total_budget)} hint={Number(status.daily_estimate) ? `~${inr(status.daily_estimate)} a day` : undefined} />
        <StatCard label="Spent" value={inr(status.spent)} hint={`${percent(status.percentage_used)} of budget`} tone={toneForPercent(status.percentage_used) === 'green' ? 'neutral' : 'red'} />
        <StatCard label="Remaining" value={inr(status.remaining)} hint={status.days_remaining ? `${inr(status.safe_daily_spend)} a day for ${status.days_remaining} days` : 'Month finished'} />
        <StatCard label="Net savings" value={inr(status.net_savings)} hint={!Number(status.savings_goal) ? 'No savings goal' : status.savings_goal_progress >= 100 ? `Goal of ${inr(status.savings_goal)} reached` : `${percent(status.savings_goal_progress)} of ${inr(status.savings_goal)} goal`} />
      </div>
      <section className="card card-pad">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="section-title">Progress</h2>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={onEdit}><Pencil className="h-3.5 w-3.5" />Edit</Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(true)}><Trash2 className="h-3.5 w-3.5" />Remove</Button>
          </div>
        </div>
        <ProgressBar className="mt-4 h-3" value={status.percentage_used} label="Budget used" marker={status.total_budget ? (status.projected_spend / status.total_budget) * 100 : null} />
        <div className="muted mt-2 flex flex-wrap justify-between gap-2 text-sm">
          <span>{inr(status.spent)} spent</span>
          {!isPast && status.days_elapsed > 0 && <span>Projected: <strong className={status.projected_over_budget ? 'text-red-600 dark:text-red-400' : 'text-slate-900 dark:text-white'}>{inr(status.projected_spend)}</strong> (estimate)</span>}
          <span>{inr(status.total_budget)} budget</span>
        </div>
        {status.invested > 0 && <p className="muted mt-3 text-xs">{inr(status.invested)} moved to investments this month is counted as savings, not spending.</p>}
      </section>
      <ConfirmDialog open={confirmDelete} onClose={() => setConfirmDelete(false)} onConfirm={() => remove.mutate()} loading={remove.isPending}
        title="Remove this month's budget?" message="The budget and its category limits for this month are deleted. Your expenses are not affected." confirmLabel="Remove budget" />
    </div>
  );
}

function History() {
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ['budget-history'], queryFn: () => api.get('/budgets/history', { params: { months: 6 } }).then((r) => r.data) });
  if (isLoading) return <CardSkeleton lines={6} />;
  if (isError) return <div className="card"><ErrorState error={error} onRetry={refetch} /></div>;
  return (
    <section className="card card-pad">
      <h2 className="section-title flex items-center gap-2"><LineChart className="h-4 w-4" aria-hidden="true" />Last 6 months</h2>
      <div className="mt-3"><BudgetHistoryBars data={data} /></div>
      <div className="mt-4 overflow-x-auto">
        <table className="table-base">
          <thead><tr><th scope="col">Month</th><th scope="col" className="text-right">Budget</th><th scope="col" className="text-right">Spent</th><th scope="col" className="text-right">Used</th><th scope="col" className="text-right">Income</th><th scope="col" className="text-right">Net savings</th></tr></thead>
          <tbody>
            {[...data].reverse().map((h) => (
              <tr key={h.label}>
                <td>{h.label}</td>
                <td className="text-right">{h.budget == null ? '–' : inr(h.budget)}</td>
                <td className="text-right">{inr(h.spent)}</td>
                <td className="text-right">{h.percentage_used == null ? '–' : <Badge tone={toneForPercent(h.percentage_used)}>{percent(h.percentage_used)}</Badge>}</td>
                <td className="text-right">{inr(h.income)}</td>
                <td className={`text-right font-medium ${h.net_savings < 0 ? 'text-red-600 dark:text-red-400' : ''}`}>{inr(h.net_savings)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Investments() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(undefined);
  const [toDelete, setToDelete] = useState(null);
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ['investments'], queryFn: () => api.get('/investments').then((r) => r.data) });
  const remove = useMutation({
    mutationFn: (id) => api.delete(`/investments/${id}`),
    onSuccess: () => { toast.success('Investment removed'); setToDelete(null); qc.invalidateQueries({ queryKey: ['investments'] }); },
    onError: (err) => toast.error(errorMessage(err)),
  });
  const monthly = (data || []).reduce((s, i) => s + ({ monthly: 1, quarterly: 1 / 3, yearly: 1 / 12 }[i.frequency] ?? 0) * Number(i.amount), 0);
  return (
    <section className="card">
      <div className="flex flex-wrap items-center justify-between gap-2 p-4 sm:px-5">
        <div>
          <h2 className="section-title">Investment plans</h2>
          <p className="muted text-sm">{data?.length ? `About ${inr(monthly)} a month across ${data.length} plan${data.length === 1 ? '' : 's'}.` : 'Track SIPs, FDs and other plans.'}</p>
        </div>
        <Button size="sm" onClick={() => setEditing(null)}><Plus className="h-4 w-4" />Add</Button>
      </div>
      {isLoading ? <CardSkeleton lines={3} className="border-0 shadow-none" /> : isError ? <ErrorState error={error} onRetry={refetch} /> : !data.length ? (
        <EmptyState title="No investment plans" message="Add an SIP or FD to keep an eye on what you invest regularly." />
      ) : (
        <ul className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800">
          {data.map((i) => (
            <li key={i.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{i.name}</p>
                <p className="muted text-xs">{i.type} · {i.frequency}{i.start_date ? ` · since ${fmtDate(i.start_date, 'MMM yyyy')}` : ''}</p>
              </div>
              <span className="text-sm font-semibold">{inr(i.amount)}</span>
              <button type="button" className="icon-btn" onClick={() => setEditing(i)} aria-label={`Edit ${i.name}`}><Pencil className="h-4 w-4" /></button>
              <button type="button" className="icon-btn hover:text-red-600" onClick={() => setToDelete(i)} aria-label={`Delete ${i.name}`}><Trash2 className="h-4 w-4" /></button>
            </li>
          ))}
        </ul>
      )}
      {editing !== undefined && <InvestmentDialog key={editing?.id ?? 'new'} investment={editing} onClose={() => setEditing(undefined)} />}
      <ConfirmDialog open={Boolean(toDelete)} onClose={() => setToDelete(null)} onConfirm={() => remove.mutate(toDelete.id)} loading={remove.isPending}
        title="Remove this investment plan?" message={toDelete ? `${toDelete.name} (${inr(toDelete.amount)} ${toDelete.frequency}). Your expense records are not changed.` : ''} confirmLabel="Remove" />
    </section>
  );
}

export default function Budget() {
  const now = new Date();
  const [ym, setYm] = useState({ year: now.getFullYear(), month: now.getMonth() + 1 });
  const [tab, setTab] = useState('overview');
  const [editing, setEditing] = useState(false);
  const { year, month } = ym;
  const isCurrent = year === now.getFullYear() && month === now.getMonth() + 1;

  const { data: status, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['budget-status', year, month],
    queryFn: () => api.get('/budgets/status', { params: { year, month } }).then((r) => r.data),
  });

  function shift(delta) {
    const d = new Date(year, month - 1 + delta, 1);
    setYm({ year: d.getFullYear(), month: d.getMonth() + 1 });
  }

  return (
    <>
      <PageHeader title="Budget" description="Plan how much to spend, set limits per category and track investments." />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Tabs label="Budget sections" value={tab} onChange={setTab} tabs={[
          { value: 'overview', label: 'Overview' }, { value: 'limits', label: 'Category limits' }, { value: 'history', label: 'History' }, { value: 'investments', label: 'Investments' },
        ]} />
        {(tab === 'overview' || tab === 'limits') && (
          <div className="flex items-center gap-1" aria-label="Choose month">
            <button type="button" className="icon-btn" onClick={() => shift(-1)} aria-label="Previous month"><ChevronLeft className="h-4 w-4" /></button>
            <span className="min-w-[9rem] text-center text-sm font-medium" aria-live="polite">{monthName(year, month)}</span>
            <button type="button" className="icon-btn" onClick={() => shift(1)} aria-label="Next month"><ChevronRight className="h-4 w-4" /></button>
            {!isCurrent && <button type="button" className="btn-ghost btn-sm" onClick={() => setYm({ year: now.getFullYear(), month: now.getMonth() + 1 })}>Today</button>}
          </div>
        )}
      </div>

      {tab === 'history' ? <History /> : tab === 'investments' ? <Investments /> : isLoading ? <CardSkeleton lines={5} /> : isError ? (
        <div className="card"><ErrorState error={error} onRetry={refetch} /></div>
      ) : tab === 'overview' ? (
        <Overview status={status} year={year} month={month} onEdit={() => setEditing(true)} />
      ) : !status.has_budget ? (
        <div className="card"><EmptyState icon={Target} title="Set a monthly budget first" message="Category limits belong to a month's budget." action={<Button onClick={() => setEditing(true)}>Set budget</Button>} /></div>
      ) : (
        <LimitsEditor key={`${year}-${month}-${status.categories.map((c) => c.category + c.limit).join()}`} status={status} year={year} month={month} />
      )}

      {editing && status && <BudgetForm status={status} year={year} month={month} onClose={() => setEditing(false)} />}
    </>
  );
}
