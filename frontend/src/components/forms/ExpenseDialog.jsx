/**
 * Add / edit expense dialog. It is mounted once in the layout and opened from anywhere via
 * useUI().openExpenseDialog(expense?). Saving refreshes every screen that depends on expenses.
 */
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { api, errorMessage } from '../../lib/api';
import { invalidateFinanceData } from '../../lib/queryClient';
import { isoDate, PAYMENT_LABELS } from '../../lib/format';
import { collectErrors, maxEntryDate, validateAmount, validateEntryDate } from '../../lib/validate';
import { useMeta } from '../../hooks/useMeta';
import { useUI } from '../../store/ui';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input, Select, Textarea, Toggle } from '../ui/Field';

function initialState(expense) {
  return {
    amount: expense ? String(expense.amount) : '',
    category: expense?.category || '',
    expense_date: expense?.expense_date || isoDate(),
    payment_method: expense?.payment_method || 'upi',
    description: expense?.description || '',
    notes: expense?.notes || '',
    tags: expense?.tags || '',
    is_recurring: expense?.is_recurring || false,
    recurrence_type: expense?.recurrence_type || 'monthly',
  };
}

export function ExpenseDialog() {
  const { open, expense } = useUI((s) => s.expenseDialog);
  const close = useUI((s) => s.closeExpenseDialog);
  // `key` resets the form every time the dialog opens for a different expense.
  return open ? <ExpenseForm key={expense?.id ?? 'new'} expense={expense} onClose={close} /> : null;
}

export function ExpenseForm({ expense, onClose }) {
  const { meta } = useMeta();
  const [form, setForm] = useState(() => initialState(expense));
  const [errors, setErrors] = useState({});
  const isEdit = Boolean(expense);
  const isGeneratedCopy = Boolean(expense?.recurrence_source_id);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e?.target ? e.target.value : e }));

  const mutation = useMutation({
    mutationFn: (payload) => (isEdit ? api.patch(`/expenses/${expense.id}`, payload) : api.post('/expenses', payload)),
    onSuccess: () => {
      toast.success(isEdit ? 'Expense updated' : 'Expense added');
      invalidateFinanceData();
      onClose();
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  function submit(e) {
    e.preventDefault();
    const errs = collectErrors({
      amount: validateAmount(form.amount),
      category: form.category ? null : 'Choose a category',
      expense_date: validateEntryDate(form.expense_date, expense?.expense_date),
    });
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const payload = {
      amount: form.amount.trim(),
      category: form.category,
      expense_date: form.expense_date,
      payment_method: form.payment_method,
      description: form.description.trim() || null,
      notes: form.notes.trim() || null,
      tags: form.tags.trim() || null,
    };
    if (!isGeneratedCopy) {
      payload.is_recurring = form.is_recurring;
      payload.recurrence_type = form.is_recurring ? form.recurrence_type : null;
    }
    mutation.mutate(payload);
  }

  const categories = meta?.expense_categories || [];
  const selected = categories.find((c) => c.name === form.category);

  return (
    <Modal
      open
      onClose={onClose}
      title={isEdit ? 'Edit expense' : 'Add expense'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" form="expense-form" loading={mutation.isPending}>
            {isEdit ? 'Save changes' : 'Add expense'}
          </Button>
        </>
      }
    >
      <form id="expense-form" onSubmit={submit} noValidate className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input label="Amount" prefix="₹" inputMode="decimal" placeholder="0.00" value={form.amount} onChange={set('amount')} error={errors.amount} required />
        <Input label="Date" type="date" value={form.expense_date} max={maxEntryDate(expense?.expense_date)} onChange={set('expense_date')} error={errors.expense_date} required />
        <Select
          label="Category"
          value={form.category}
          onChange={set('category')}
          error={errors.category}
          required
          help={selected?.is_transfer ? 'Investments count as savings, not spending.' : undefined}
        >
          <option value="">Choose…</option>
          {categories.map((c) => (
            <option key={c.name} value={c.name}>
              {c.name}
            </option>
          ))}
        </Select>
        <Select label="Paid with" value={form.payment_method} onChange={set('payment_method')}>
          {(meta?.payment_methods || Object.keys(PAYMENT_LABELS)).map((m) => (
            <option key={m} value={m}>
              {PAYMENT_LABELS[m] || m}
            </option>
          ))}
        </Select>
        <Input className="sm:col-span-2" label="Description" placeholder="e.g. Lunch with team" maxLength={200} value={form.description} onChange={set('description')} />
        <Input className="sm:col-span-2" label="Tags" placeholder="work, trip-goa" help="Comma-separated. Used by search." maxLength={200} value={form.tags} onChange={set('tags')} />
        <Textarea className="sm:col-span-2" label="Notes" maxLength={1000} rows={2} value={form.notes} onChange={set('notes')} />
        {isGeneratedCopy ? (
          <p className="help sm:col-span-2">This entry was created automatically from a recurring expense. To change future entries, edit the original.</p>
        ) : (
          <div className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800 sm:col-span-2">
            <Toggle label="Repeats automatically" help="FinGuard adds the next one on its due date." checked={form.is_recurring} onChange={set('is_recurring')} />
            {form.is_recurring && (
              <Select label="Repeats" value={form.recurrence_type} onChange={set('recurrence_type')}>
                {(meta?.recurrence_types || ['daily', 'weekly', 'monthly']).map((r) => (
                  <option key={r} value={r}>
                    {r[0].toUpperCase() + r.slice(1)}
                  </option>
                ))}
              </Select>
            )}
          </div>
        )}
      </form>
    </Modal>
  );
}
