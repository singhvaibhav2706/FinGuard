/**
 * Reports for a day, week, month, year or custom range. Numbers come from GET /api/reports/{period}.
 * "Download CSV" exports the raw rows; "Print / PDF" uses the browser's print dialog
 * (choose "Save as PDF"), and the print stylesheet hides the menus.
 */
import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ArrowDownRight, ArrowUpRight, Download, Minus, PieChart, Printer } from 'lucide-react';
import { api, downloadFile, errorMessage } from '../lib/api';
import { fmtDate, inr, isoDate, PAYMENT_LABELS, percent, rangePreset } from '../lib/format';
import { Badge, CategoryDot, PageHeader, ProgressBar, StatCard, Tabs } from '../components/ui/Display';
import { CardSkeleton, EmptyState, ErrorState } from '../components/ui/States';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Field';
import { CategoryDonut, IncomeExpenseBars, SpendingArea } from '../components/charts/Charts';
import { InsightCard } from '../components/dashboard/InsightCard';

const PERIODS = [
  { value: 'daily', label: 'Day' },
  { value: 'weekly', label: 'Week' },
  { value: 'monthly', label: 'Month' },
  { value: 'yearly', label: 'Year' },
  { value: 'custom', label: 'Custom' },
];

function Change({ comparison }) {
  const pct = comparison.expense_change_pct;
  if (pct === null || pct === undefined) return <span className="muted">No earlier data to compare</span>;
  const up = comparison.expense_change > 0;
  const Icon = comparison.expense_change === 0 ? Minus : up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={`inline-flex items-center gap-1 ${up ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {percent(Math.abs(pct))} {up ? 'more' : 'less'} than the previous period
    </span>
  );
}

export default function Reports() {
  const today = isoDate();
  const [period, setPeriod] = useState('monthly');
  const [anchor, setAnchor] = useState(today);
  const month = rangePreset('this_month');
  const [custom, setCustom] = useState({ start: month.start, end: today });
  const [downloading, setDownloading] = useState(false);

  const params = period === 'custom' ? { date: custom.start, end: custom.end } : { date: anchor };
  const customInvalid = period === 'custom' && (!custom.start || !custom.end || custom.end < custom.start);
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['reports', period, params],
    queryFn: () => api.get(`/reports/${period}`, { params }).then((r) => r.data),
    placeholderData: keepPreviousData,
    enabled: !customInvalid,
  });

  async function exportCsv() {
    if (!data) return;
    setDownloading(true);
    try {
      await downloadFile('/reports/export/csv', { start: data.start, end: data.end }, `finguard_${data.start}_${data.end}.csv`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setDownloading(false);
    }
  }

  const isCurrentPeriod = data && data.start <= today && today <= data.end;

  return (
    <>
      <PageHeader
        title="Reports"
        description={data ? `${data.label}` : 'Your income and spending for any period.'}
        actions={
          <>
            <Button variant="secondary" onClick={exportCsv} loading={downloading} disabled={!data}><Download className="h-4 w-4" />Download CSV</Button>
            <Button variant="secondary" onClick={() => window.print()} disabled={!data}><Printer className="h-4 w-4" />Print / PDF</Button>
          </>
        }
      />

      <div className="no-print mb-4 flex flex-wrap items-end gap-3">
        <Tabs label="Report period" tabs={PERIODS} value={period} onChange={setPeriod} />
        {period === 'custom' ? (
          <div className="flex items-end gap-2">
            <Input label="From" type="date" value={custom.start} max={custom.end || undefined} onChange={(e) => setCustom({ ...custom, start: e.target.value })} />
            <Input label="To" type="date" value={custom.end} min={custom.start || undefined} onChange={(e) => setCustom({ ...custom, end: e.target.value })} error={customInvalid ? 'End must be after start' : undefined} />
          </div>
        ) : (
          <Input aria-label={`Any date in the ${PERIODS.find((p) => p.value === period).label.toLowerCase()}`} type="date" value={anchor} onChange={(e) => setAnchor(e.target.value || today)} className="w-44" />
        )}
      </div>

      {customInvalid ? (
        <div className="card"><EmptyState title="Choose a valid date range" message="The end date must be on or after the start date (at most 2 years)." /></div>
      ) : isLoading ? (
        <div className="space-y-4"><CardSkeleton lines={2} /><CardSkeleton lines={6} /></div>
      ) : isError ? (
        <div className="card"><ErrorState error={error} onRetry={refetch} /></div>
      ) : (
        <div className={`space-y-4 ${isFetching ? 'opacity-70 transition-opacity' : ''}`}>
          <p className="hidden text-sm print:block">FinGuard report · {data.label} · {fmtDate(data.start)} to {fmtDate(data.end)}</p>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Income" value={inr(data.total_income)} tone="green" icon={ArrowDownRight} />
            <StatCard label="Spending" value={inr(data.total_expenses)} hint={<Change comparison={data.comparison} />} tone="red" icon={ArrowUpRight} />
            <StatCard label="Net savings" value={inr(data.net_savings)} hint={data.savings_rate === null ? 'No income in this period' : `Savings rate ${percent(data.savings_rate)}`} />
            <StatCard label="Average per day" value={inr(data.average_daily_spend)} hint={`${data.transaction_count} expense${data.transaction_count === 1 ? '' : 's'} over ${data.days_counted} day${data.days_counted === 1 ? '' : 's'}`} />
          </div>

          {data.invested > 0 && <p className="muted text-sm">{inr(data.invested)} was moved to investments in this period. It counts as savings, not spending.</p>}

          {data.budget && (
            <section className="card card-pad">
              <div className="flex items-center justify-between">
                <h2 className="section-title">Budget</h2>
                <span className="muted text-sm">{inr(data.total_expenses)} of {inr(data.budget.total_budget)}</span>
              </div>
              <ProgressBar className="mt-3" value={data.budget.percentage_used} label="Budget used" />
              <p className="muted mt-2 text-sm">{percent(data.budget.percentage_used)} used · {Number(data.budget.remaining) >= 0 ? `${inr(data.budget.remaining)} left` : `${inr(-data.budget.remaining)} over`}{isCurrentPeriod ? ` · projected ${inr(data.budget.projected_spend)} (estimate)` : ''}</p>
            </section>
          )}

          {data.transaction_count === 0 && Number(data.total_income) === 0 ? (
            <div className="card"><EmptyState icon={PieChart} title="Nothing recorded in this period" message="Pick another period, or add expenses and income first." /></div>
          ) : (
            <>
              <section className="card card-pad">
                <h2 className="section-title">{period === 'yearly' ? 'By month' : period === 'daily' ? 'Last 7 days' : 'By day'}</h2>
                <div className="mt-3">
                  {period === 'yearly' || period === 'weekly' || period === 'daily' ? <IncomeExpenseBars data={data.trend} /> : <SpendingArea data={data.trend} />}
                </div>
              </section>

              <div className="grid gap-4 lg:grid-cols-2">
                <section className="card card-pad">
                  <h2 className="section-title">By category</h2>
                  {data.category_breakdown.length ? (
                    <div className="mt-3 grid items-center gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                      <CategoryDonut data={data.category_breakdown} height={200} />
                      <table className="table-base">
                        <caption className="sr-only">Spending by category</caption>
                        <tbody>
                          {data.category_breakdown.map((c) => (
                            <tr key={c.category}>
                              <td className="px-0 py-2"><span className="flex items-center gap-2"><CategoryDot color={c.color} />{c.category}</span></td>
                              <td className="px-0 py-2 text-right">{inr(c.amount)}</td>
                              <td className="muted py-2 pr-0 text-right text-xs">{percent(c.percentage)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : <p className="muted mt-3 text-sm">No spending in this period.</p>}
                </section>
                <section className="card card-pad">
                  <h2 className="section-title">Largest expenses</h2>
                  {data.largest_expenses.length ? (
                    <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
                      {data.largest_expenses.map((e) => (
                        <li key={e.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                          <div className="min-w-0"><p className="truncate font-medium">{e.description || e.category}</p><p className="muted text-xs">{e.category} · {fmtDate(e.date, 'd MMM')}</p></div>
                          <span className="font-semibold">{inr(e.amount, { exact: true })}</span>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="muted mt-3 text-sm">No expenses.</p>}
                  {data.payment_methods.length > 0 && (
                    <>
                      <h3 className="mt-5 text-sm font-medium">Payment methods</h3>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {data.payment_methods.map((p) => <Badge key={p.payment_method}>{PAYMENT_LABELS[p.payment_method] || p.payment_method}: {inr(p.amount)} ({percent(p.percentage)})</Badge>)}
                      </div>
                    </>
                  )}
                </section>
              </div>
            </>
          )}

          {isCurrentPeriod && (period === 'monthly' || period === 'weekly') && (
            <div className="no-print"><InsightCard kind={period} /></div>
          )}
        </div>
      )}
    </>
  );
}
