/**
 * Expenses list. Filtering, search, sorting and paging all happen on the server
 * (GET /api/expenses?...), so it stays fast with thousands of rows.
 */
import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Pencil, Plus, Receipt, Repeat, Search, Trash2, X } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { invalidateFinanceData } from '../lib/queryClient';
import { fmtDate, inr, PAYMENT_LABELS, rangePreset } from '../lib/format';
import { useDebounced } from '../hooks/useDebounced';
import { useMeta } from '../hooks/useMeta';
import { useUI } from '../store/ui';
import { Badge, CategoryDot, PageHeader, Pagination, StatCard } from '../components/ui/Display';
import { EmptyState, ErrorState, Skeleton } from '../components/ui/States';
import { Button } from '../components/ui/Button';
import { Input, Select } from '../components/ui/Field';
import { ConfirmDialog } from '../components/ui/Modal';

const RANGES = [
  ['this_month', 'This month'],
  ['last_month', 'Last month'],
  ['last_30', 'Last 30 days'],
  ['last_90', 'Last 90 days'],
  ['all', 'All time'],
  ['custom', 'Custom range'],
];

const SORTS = [
  ['date_desc', 'Newest first'],
  ['date_asc', 'Oldest first'],
  ['amount_desc', 'Highest amount'],
  ['amount_asc', 'Lowest amount'],
];

const EMPTY_FILTERS = { range: 'this_month', start: '', end: '', category: '', payment_method: '', q: '', sort: 'date_desc', recurring_only: false };

export default function Transactions() {
  const { meta, colorOf } = useMeta();
  const openExpense = useUI((s) => s.openExpenseDialog);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [toDelete, setToDelete] = useState(null);
  const q = useDebounced(filters.q.trim());

  const update = (key) => (e) => {
    const value = e?.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e;
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  };

  const dates = filters.range === 'custom' ? { start: filters.start || null, end: filters.end || null } : rangePreset(filters.range);
  const params = {
    page,
    page_size: 20,
    sort: filters.sort,
    ...(dates.start && { start: dates.start }),
    ...(dates.end && { end: dates.end }),
    ...(filters.category && { category: filters.category }),
    ...(filters.payment_method && { payment_method: filters.payment_method }),
    ...(q && { q }),
    ...(filters.recurring_only && { recurring_only: true }),
  };

  const list = useQuery({
    queryKey: ['expenses', params],
    queryFn: () => api.get('/expenses', { params }).then((r) => r.data),
    placeholderData: keepPreviousData, // keep showing the old page while the next one loads
  });
  const summary = useQuery({ queryKey: ['expenses', 'summary'], queryFn: () => api.get('/expenses/summary').then((r) => r.data) });

  const remove = useMutation({
    mutationFn: (id) => api.delete(`/expenses/${id}`),
    onSuccess: () => {
      toast.success('Expense deleted');
      setToDelete(null);
      invalidateFinanceData();
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const filtersActive = JSON.stringify(filters) !== JSON.stringify(EMPTY_FILTERS);
  const data = list.data;

  return (
    <>
      <PageHeader
        title="Expenses"
        description="Every expense you have logged. Search, filter, edit or delete."
        actions={<Button onClick={() => openExpense()}><Plus className="h-4 w-4" />Add expense</Button>}
      />

      <div className="mb-4 grid grid-cols-3 gap-3">
        {[['today', 'Today'], ['this_week', 'This week'], ['this_month', 'This month']].map(([k, label]) => (
          summary.data ? (
            <StatCard key={k} label={label} value={inr(summary.data[k].total)} hint={`${summary.data[k].count} expense${summary.data[k].count === 1 ? '' : 's'}`} />
          ) : (
            <div key={k} className="card card-pad space-y-2"><Skeleton className="h-3 w-1/2" /><Skeleton className="h-6 w-2/3" /></div>
          )
        ))}
      </div>

      <section className="card" aria-label="Expense list">
        <div className="grid gap-3 border-b border-slate-200 p-4 dark:border-slate-800 sm:grid-cols-2 md:grid-cols-4 xl:grid-cols-6">
          <div className="relative sm:col-span-2 md:col-span-4 xl:col-span-2">
            <label htmlFor="exp-search" className="sr-only">Search expenses</label>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input id="exp-search" type="search" className="input pl-9" placeholder="Search description, notes, tags…" value={filters.q} onChange={update('q')} maxLength={100} />
          </div>
          <Select aria-label="Date range" value={filters.range} onChange={update('range')}>
            {RANGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
          <Select aria-label="Category" value={filters.category} onChange={update('category')}>
            <option value="">All categories</option>
            {(meta?.expense_categories || []).map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
          </Select>
          <Select aria-label="Payment method" value={filters.payment_method} onChange={update('payment_method')}>
            <option value="">All payment methods</option>
            {(meta?.payment_methods || []).map((m) => <option key={m} value={m}>{PAYMENT_LABELS[m] || m}</option>)}
          </Select>
          <Select aria-label="Sort by" value={filters.sort} onChange={update('sort')}>
            {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
          {filters.range === 'custom' && (
            <>
              <Input type="date" aria-label="From date" value={filters.start} onChange={update('start')} />
              <Input type="date" aria-label="To date" value={filters.end} min={filters.start || undefined} onChange={update('end')} />
            </>
          )}
          <div className="flex items-center justify-between gap-3 sm:col-span-2 md:col-span-4 xl:col-span-6">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500" checked={filters.recurring_only} onChange={update('recurring_only')} />
              Recurring only
            </label>
            {filtersActive && (
              <button type="button" className="btn-ghost btn-sm" onClick={() => { setFilters(EMPTY_FILTERS); setPage(1); }}>
                <X className="h-3.5 w-3.5" /> Clear filters
              </button>
            )}
          </div>
        </div>

        {list.isLoading ? (
          <div className="space-y-3 p-4" role="status" aria-label="Loading expenses">
            {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-10 w-full" />)}
          </div>
        ) : list.isError ? (
          <ErrorState error={list.error} onRetry={list.refetch} />
        ) : !data.items.length ? (
          <EmptyState
            icon={Receipt}
            title={filtersActive ? 'No expenses match these filters' : 'No expenses this month yet'}
            message={filtersActive ? 'Try a wider date range or clear the filters.' : 'Log what you spend and FinGuard keeps the totals for you.'}
            action={filtersActive ? <Button variant="secondary" onClick={() => setFilters(EMPTY_FILTERS)}>Clear filters</Button> : <Button onClick={() => openExpense()}><Plus className="h-4 w-4" />Add expense</Button>}
          />
        ) : (
          <div className={list.isFetching && list.isPlaceholderData ? 'opacity-60 transition-opacity' : ''}>
            {/* Table on larger screens */}
            <div className="hidden overflow-x-auto md:block">
              <table className="table-base">
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Description</th>
                    <th scope="col">Category</th>
                    <th scope="col">Paid with</th>
                    <th scope="col" className="text-right">Amount</th>
                    <th scope="col"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((e) => (
                    <tr key={e.id}>
                      <td className="whitespace-nowrap">{fmtDate(e.expense_date)}</td>
                      <td className="max-w-xs">
                        <p className="truncate font-medium">{e.description || <span className="muted">No description</span>}</p>
                        {(e.tags || e.is_recurring || e.recurrence_source_id) && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {(e.is_recurring || e.recurrence_source_id) && <Badge tone="blue"><Repeat className="h-3 w-3" aria-hidden="true" />{e.is_recurring ? e.recurrence_type : 'auto'}</Badge>}
                            {e.tags?.split(',').map((t) => <Badge key={t}>#{t}</Badge>)}
                          </div>
                        )}
                      </td>
                      <td><span className="flex items-center gap-2"><CategoryDot color={colorOf(e.category)} />{e.category}</span></td>
                      <td>{PAYMENT_LABELS[e.payment_method] || e.payment_method}</td>
                      <td className="whitespace-nowrap text-right font-semibold">{inr(e.amount, { exact: true })}</td>
                      <td className="whitespace-nowrap text-right">
                        <button type="button" className="icon-btn" onClick={() => openExpense(e)} aria-label={`Edit expense ${e.description || e.category} on ${fmtDate(e.expense_date)}`}><Pencil className="h-4 w-4" /></button>
                        <button type="button" className="icon-btn hover:text-red-600" onClick={() => setToDelete(e)} aria-label={`Delete expense ${e.description || e.category} on ${fmtDate(e.expense_date)}`}><Trash2 className="h-4 w-4" /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* Cards on phones */}
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 md:hidden">
              {data.items.map((e) => (
                <li key={e.id} className="flex items-center gap-3 px-4 py-3">
                  <CategoryDot color={colorOf(e.category)} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{e.description || e.category}</p>
                    <p className="muted text-xs">{e.category} · {fmtDate(e.expense_date, 'd MMM')} · {PAYMENT_LABELS[e.payment_method]}{e.is_recurring ? ' · repeats' : ''}</p>
                  </div>
                  <span className="text-sm font-semibold">{inr(e.amount, { exact: true })}</span>
                  <button type="button" className="icon-btn h-8 w-8" onClick={() => openExpense(e)} aria-label={`Edit ${e.description || e.category}`}><Pencil className="h-4 w-4" /></button>
                  <button type="button" className="icon-btn h-8 w-8" onClick={() => setToDelete(e)} aria-label={`Delete ${e.description || e.category}`}><Trash2 className="h-4 w-4" /></button>
                </li>
              ))}
            </ul>
            <Pagination page={data.page} pages={data.pages} total={data.total} onChange={setPage} noun={data.total === 1 ? 'expense' : 'expenses'} />
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        onConfirm={() => remove.mutate(toDelete.id)}
        loading={remove.isPending}
        title="Delete this expense?"
        message={toDelete ? `${inr(toDelete.amount, { exact: true })} · ${toDelete.category} · ${fmtDate(toDelete.expense_date)}. This cannot be undone.` : ''}
      >
        {toDelete?.is_recurring && <p className="mt-2 text-sm text-amber-700 dark:text-amber-300">This is a recurring expense. Deleting it stops future copies; copies already created stay.</p>}
      </ConfirmDialog>
    </>
  );
}
