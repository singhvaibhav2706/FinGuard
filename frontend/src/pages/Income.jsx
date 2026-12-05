/** Income ledger: salary, freelance, gifts... Income is what makes "net savings" possible. */
import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Pencil, Plus, Repeat, Trash2, Wallet } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { invalidateFinanceData } from '../lib/queryClient';
import { fmtDate, inr, rangePreset } from '../lib/format';
import { useMeta } from '../hooks/useMeta';
import { Badge, PageHeader, Pagination, StatCard } from '../components/ui/Display';
import { EmptyState, ErrorState, Skeleton } from '../components/ui/States';
import { Button } from '../components/ui/Button';
import { Select } from '../components/ui/Field';
import { ConfirmDialog } from '../components/ui/Modal';
import { IncomeDialog } from '../components/forms/IncomeDialog';

const RANGES = [
  ['this_month', 'This month'],
  ['last_month', 'Last month'],
  ['last_90', 'Last 90 days'],
  ['all', 'All time'],
];

export default function Income() {
  const { meta } = useMeta();
  const [range, setRange] = useState('all');
  const [source, setSource] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(undefined); // undefined = closed, null = new, object = edit
  const [toDelete, setToDelete] = useState(null);

  const dates = rangePreset(range);
  const params = {
    page,
    page_size: 20,
    ...(dates.start && { start: dates.start, end: dates.end }),
    ...(source && { source }),
  };
  const list = useQuery({
    queryKey: ['incomes', params],
    queryFn: () => api.get('/incomes', { params }).then((r) => r.data),
    placeholderData: keepPreviousData,
  });
  const status = useQuery({ queryKey: ['budget-status', 'current'], queryFn: () => api.get('/budgets/status').then((r) => r.data) });
  const report = useQuery({ queryKey: ['reports', 'yearly', 'current'], queryFn: () => api.get('/reports/yearly').then((r) => r.data) });

  const remove = useMutation({
    mutationFn: (id) => api.delete(`/incomes/${id}`),
    onSuccess: () => {
      toast.success('Income deleted');
      setToDelete(null);
      invalidateFinanceData();
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const data = list.data;
  return (
    <>
      <PageHeader title="Income" description="Money coming in. Recurring income (like a salary) is added automatically each period."
        actions={<Button onClick={() => setEditing(null)}><Plus className="h-4 w-4" />Add income</Button>} />

      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {status.data ? (
          <>
            <StatCard label="This month" value={inr(status.data.income)} hint="Income recorded" tone="green" />
            <StatCard label="Net savings this month" value={inr(status.data.net_savings)} hint="Income minus spending" />
          </>
        ) : (
          [0, 1].map((i) => <div key={i} className="card card-pad space-y-2"><Skeleton className="h-3 w-1/2" /><Skeleton className="h-6 w-2/3" /></div>)
        )}
        {report.data ? (
          <StatCard label={`Year ${report.data.label}`} value={inr(report.data.total_income)} hint={report.data.savings_rate === null ? 'Savings rate –' : `Savings rate ${report.data.savings_rate.toFixed(0)}%`} />
        ) : (
          <div className="card card-pad space-y-2"><Skeleton className="h-3 w-1/2" /><Skeleton className="h-6 w-2/3" /></div>
        )}
      </div>

      <section className="card" aria-label="Income list">
        <div className="flex flex-wrap gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
          <Select aria-label="Date range" value={range} onChange={(e) => { setRange(e.target.value); setPage(1); }} className="w-40">
            {RANGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
          <Select aria-label="Source" value={source} onChange={(e) => { setSource(e.target.value); setPage(1); }} className="w-48">
            <option value="">All sources</option>
            {(meta?.income_sources || []).map((s) => <option key={s}>{s}</option>)}
          </Select>
        </div>
        {list.isLoading ? (
          <div className="space-y-3 p-4" role="status" aria-label="Loading income">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-10" />)}</div>
        ) : list.isError ? (
          <ErrorState error={list.error} onRetry={list.refetch} />
        ) : !data.items.length ? (
          <EmptyState icon={Wallet} title="No income recorded" message="Add your salary or any money you receive so FinGuard can work out your savings."
            action={<Button onClick={() => setEditing(null)}><Plus className="h-4 w-4" />Add income</Button>} />
        ) : (
          <>
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.items.map((i) => (
                <li key={i.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{i.description || i.source}</p>
                    <p className="muted mt-0.5 flex flex-wrap items-center gap-1.5 text-xs">
                      {i.source} · {fmtDate(i.income_date)}
                      {i.is_recurring && <Badge tone="blue"><Repeat className="h-3 w-3" aria-hidden="true" />{i.recurrence_type}</Badge>}
                      {i.recurrence_source_id && <Badge>auto-added</Badge>}
                    </p>
                  </div>
                  <span className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">+{inr(i.amount, { exact: true })}</span>
                  <button type="button" className="icon-btn" onClick={() => setEditing(i)} aria-label={`Edit income ${i.description || i.source}`}><Pencil className="h-4 w-4" /></button>
                  <button type="button" className="icon-btn hover:text-red-600" onClick={() => setToDelete(i)} aria-label={`Delete income ${i.description || i.source}`}><Trash2 className="h-4 w-4" /></button>
                </li>
              ))}
            </ul>
            <Pagination page={data.page} pages={data.pages} total={data.total} onChange={setPage} noun={data.total === 1 ? 'entry' : 'entries'} />
          </>
        )}
      </section>

      {editing !== undefined && <IncomeDialog key={editing?.id ?? 'new'} income={editing} onClose={() => setEditing(undefined)} />}
      <ConfirmDialog open={Boolean(toDelete)} onClose={() => setToDelete(null)} onConfirm={() => remove.mutate(toDelete.id)} loading={remove.isPending}
        title="Delete this income?" message={toDelete ? `${inr(toDelete.amount, { exact: true })} from ${toDelete.source} on ${fmtDate(toDelete.income_date)}. This cannot be undone.` : ''}>
        {toDelete?.is_recurring && <p className="mt-2 text-sm text-amber-700 dark:text-amber-300">This is recurring. Deleting it stops future entries; ones already added stay.</p>}
      </ConfirmDialog>
    </>
  );
}
