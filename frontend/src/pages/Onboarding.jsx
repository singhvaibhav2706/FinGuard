/**
 * First-run setup wizard. Each answer is saved through the normal API:
 *   profile type   -> PATCH /users/me
 *   monthly income -> POST /incomes (recurring monthly)
 *   budget         -> PUT /budgets/{year}/{month}
 *   category caps  -> PUT /budgets/{year}/{month}/category-limits
 *   done           -> POST /users/me/onboarding-complete
 * Everything can be changed later, and every step except the budget can be skipped.
 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Check, Plus, Trash2 } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { inr, isoDate, USER_TYPE_LABELS } from '../lib/format';
import { collectErrors, validateAmount } from '../lib/validate';
import { useMeta } from '../hooks/useMeta';
import { useAuth } from '../store/auth';
import { Button } from '../components/ui/Button';
import { Input, Select } from '../components/ui/Field';
import { Logo } from '../components/layout/Logo';
import { ThemeToggle } from '../components/layout/AppLayout';

const STEPS = ['About you', 'Income', 'Budget', 'Category limits'];

export default function Onboarding() {
  const { meta } = useMeta();
  const user = useAuth((s) => s.user);
  const setUser = useAuth((s) => s.setUser);
  const logout = useAuth((s) => s.logout);
  const navigate = useNavigate();
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;

  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [userType, setUserType] = useState(user?.user_type || 'professional');
  const [income, setIncome] = useState({ amount: '', source: 'Salary', date: isoDate(new Date(year, month - 1, 1)) });
  const [budget, setBudget] = useState({ total: '', daily: '', savings: '' });
  const [limits, setLimits] = useState([{ category: 'Food', amount: '' }]);

  async function run(fn) {
    setSaving(true);
    try {
      await fn();
      return true;
    } catch (err) {
      toast.error(errorMessage(err));
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function next() {
    setErrors({});
    if (step === 0) {
      if (await run(() => api.patch('/users/me', { user_type: userType }))) setStep(1);
    } else if (step === 1) {
      if (!income.amount) return setStep(2); // skipped
      const errs = collectErrors({ amount: validateAmount(income.amount) });
      if (Object.keys(errs).length) return setErrors(errs);
      const ok = await run(() =>
        api.post('/incomes', {
          amount: income.amount.trim(),
          source: income.source,
          income_date: income.date,
          description: `${income.source} (monthly)`,
          is_recurring: true,
          recurrence_type: 'monthly',
        }),
      );
      if (ok) {
        setIncome((i) => ({ ...i, amount: '', saved: i.amount }));
        setStep(2);
      }
    } else if (step === 2) {
      const errs = collectErrors({
        total: validateAmount(budget.total, { label: 'Monthly budget' }),
        daily: validateAmount(budget.daily, { allowZero: true, label: 'Daily estimate' }),
        savings: validateAmount(budget.savings, { allowZero: true, label: 'Savings goal' }),
      });
      if (!errs.daily && budget.daily && Number(budget.daily) > Number(budget.total)) errs.daily = 'Cannot be more than the monthly budget';
      if (Object.keys(errs).length) return setErrors(errs);
      const ok = await run(() =>
        api.put(`/budgets/${year}/${month}`, {
          total_budget: budget.total.trim(),
          daily_estimate: budget.daily.trim() || '0',
          savings_goal: budget.savings.trim() || '0',
        }),
      );
      if (ok) setStep(3);
    } else if (step === 3) {
      const filled = limits.filter((l) => l.amount.trim());
      const errs = {};
      filled.forEach((l) => {
        const e = validateAmount(l.amount, { label: l.category });
        if (e) errs[`limit-${l.category}`] = e;
      });
      if (new Set(filled.map((l) => l.category)).size !== filled.length) errs.limits = 'Each category can be used once';
      if (Object.keys(errs).length) return setErrors(errs);
      const ok = await run(async () => {
        if (filled.length) {
          await api.put(`/budgets/${year}/${month}/category-limits`, { limits: filled.map((l) => ({ category: l.category, limit_amount: l.amount.trim() })) });
        }
        const { data } = await api.post('/users/me/onboarding-complete');
        setUser(data);
      });
      if (ok) {
        toast.success('All set! Welcome to FinGuard.');
        navigate('/dashboard', { replace: true });
      }
    }
  }

  const categories = (meta?.expense_categories || []).filter((c) => !c.is_transfer);
  const suggested = income.saved ? Math.round(Number(income.saved) * 0.7) : null;

  return (
    <div className="min-h-screen">
      <header className="flex items-center justify-between p-4">
        <Logo />
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <button type="button" className="btn-ghost btn-sm" onClick={logout}>Log out</button>
        </div>
      </header>
      <main className="mx-auto max-w-xl px-4 pb-16">
        <ol className="mb-6 flex gap-2" aria-label="Setup progress">
          {STEPS.map((s, i) => (
            <li key={s} className="flex-1">
              <div className={`h-1.5 rounded-full ${i <= step ? 'bg-brand-600' : 'bg-slate-200 dark:bg-slate-800'}`} />
              <p className={`mt-2 hidden text-xs sm:block ${i === step ? 'font-medium' : 'muted'}`} aria-current={i === step ? 'step' : undefined}>
                {i < step && <Check className="mr-1 inline h-3 w-3" aria-hidden="true" />}
                {s}
              </p>
            </li>
          ))}
        </ol>

        <div className="card card-pad sm:p-7">
          <p className="muted text-xs font-medium uppercase tracking-wide">Step {step + 1} of {STEPS.length}</p>

          {step === 0 && (
            <>
              <h1 className="mt-1 text-xl font-semibold">Hi {user?.name?.split(' ')[0]}! What describes you best?</h1>
              <p className="muted mt-1 text-sm">This only personalises tips. It does not change any numbers.</p>
              <div className="mt-5 grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Profile type">
                {(meta?.user_types || Object.keys(USER_TYPE_LABELS)).map((t) => (
                  <button key={t} type="button" role="radio" aria-checked={userType === t} onClick={() => setUserType(t)}
                    className={`rounded-xl border px-4 py-3 text-left text-sm font-medium transition-colors ${
                      userType === t ? 'border-brand-600 bg-brand-50 text-brand-800 dark:bg-brand-900/30 dark:text-brand-200' : 'border-slate-200 hover:border-slate-300 dark:border-slate-700'
                    }`}>
                    {USER_TYPE_LABELS[t] || t}
                  </button>
                ))}
              </div>
            </>
          )}

          {step === 1 && (
            <>
              <h1 className="mt-1 text-xl font-semibold">What is your regular monthly income?</h1>
              <p className="muted mt-1 text-sm">It is added as a monthly recurring income, so savings can be calculated. Skip it if your income varies; you can log each payment later.</p>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <Input label="Amount per month" prefix="₹" inputMode="decimal" value={income.amount} onChange={(e) => setIncome({ ...income, amount: e.target.value })} error={errors.amount} />
                <Select label="Source" value={income.source} onChange={(e) => setIncome({ ...income, source: e.target.value })}>
                  {(meta?.income_sources || ['Salary']).map((s) => <option key={s}>{s}</option>)}
                </Select>
                <Input className="sm:col-span-2" label="Paid on" type="date" value={income.date} onChange={(e) => setIncome({ ...income, date: e.target.value })} help="The next payments are added on the same day each month." />
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <h1 className="mt-1 text-xl font-semibold">Set this month's budget</h1>
              <p className="muted mt-1 text-sm">
                The most you want to spend this month.{suggested ? ` A common starting point is 70% of income: ${inr(suggested)}.` : ''}
              </p>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <Input className="sm:col-span-2" label="Monthly budget" prefix="₹" inputMode="decimal" value={budget.total} onChange={(e) => setBudget({ ...budget, total: e.target.value })} error={errors.total} required />
                <Input label="Usual daily spend" prefix="₹" inputMode="decimal" value={budget.daily} onChange={(e) => setBudget({ ...budget, daily: e.target.value })} error={errors.daily} help="Alerts you if a day is double this." />
                <Input label="Savings goal" prefix="₹" inputMode="decimal" value={budget.savings} onChange={(e) => setBudget({ ...budget, savings: e.target.value })} error={errors.savings} help="What you want left this month." />
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <h1 className="mt-1 text-xl font-semibold">Any category limits? (optional)</h1>
              <p className="muted mt-1 text-sm">Get an alert at 80% and 100% of a category, e.g. food delivery or shopping.</p>
              <div className="mt-5 space-y-3">
                {limits.map((l, i) => (
                  <div key={i} className="flex items-end gap-2">
                    <Select className="flex-1" label={i === 0 ? 'Category' : undefined} aria-label="Category" value={l.category}
                      onChange={(e) => setLimits(limits.map((x, j) => (j === i ? { ...x, category: e.target.value } : x)))}>
                      {categories.map((c) => <option key={c.name}>{c.name}</option>)}
                    </Select>
                    <Input className="w-36" label={i === 0 ? 'Limit' : undefined} aria-label={`${l.category} limit`} prefix="₹" inputMode="decimal" value={l.amount}
                      error={errors[`limit-${l.category}`]}
                      onChange={(e) => setLimits(limits.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} />
                    <button type="button" className="icon-btn mb-0.5" aria-label={`Remove ${l.category}`} onClick={() => setLimits(limits.filter((_, j) => j !== i))}>
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
                {errors.limits && <p className="error-text">{errors.limits}</p>}
                {limits.length < categories.length && (
                  <Button variant="secondary" size="sm" onClick={() => setLimits([...limits, { category: categories.find((c) => !limits.some((l) => l.category === c.name))?.name || 'Other', amount: '' }])}>
                    <Plus className="h-4 w-4" /> Add category
                  </Button>
                )}
              </div>
            </>
          )}

          <div className="mt-7 flex items-center justify-between gap-2">
            <Button variant="ghost" onClick={() => setStep((s) => s - 1)} disabled={step === 0 || saving}>Back</Button>
            <div className="flex gap-2">
              {step === 1 && !income.amount && <span className="muted self-center text-xs">Leave empty to skip</span>}
              <Button onClick={next} loading={saving}>{step === STEPS.length - 1 ? 'Finish setup' : 'Continue'}</Button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
