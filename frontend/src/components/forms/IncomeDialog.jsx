import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { api, errorMessage } from '../../lib/api';
import { invalidateFinanceData } from '../../lib/queryClient';
import { isoDate } from '../../lib/format';
import { collectErrors, maxEntryDate, validateAmount, validateEntryDate } from '../../lib/validate';
import { useMeta } from '../../hooks/useMeta';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input, Select, Toggle } from '../ui/Field';

export function IncomeDialog({ income, onClose }) {
  const { meta } = useMeta();
  const isEdit = Boolean(income);
  const isGeneratedCopy = Boolean(income?.recurrence_source_id);
  const [form, setForm] = useState({
    amount: income ? String(income.amount) : '',
    source: income?.source || 'Salary',
    income_date: income?.income_date || isoDate(),
    description: income?.description || '',
    is_recurring: income?.is_recurring || false,
    recurrence_type: income?.recurrence_type || 'monthly',
  });
  const [errors, setErrors] = useState({});
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e?.target ? e.target.value : e }));

  const mutation = useMutation({
    mutationFn: (payload) => (isEdit ? api.patch(`/incomes/${income.id}`, payload) : api.post('/incomes', payload)),
    onSuccess: () => {
      toast.success(isEdit ? 'Income updated' : 'Income added');
      invalidateFinanceData();
      onClose();
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  function submit(e) {
    e.preventDefault();
    const errs = collectErrors({
      amount: validateAmount(form.amount),
      income_date: validateEntryDate(form.income_date, income?.income_date),
    });
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const payload = {
      amount: form.amount.trim(),
      source: form.source,
      income_date: form.income_date,
      description: form.description.trim() || null,
    };
    if (!isGeneratedCopy) {
      payload.is_recurring = form.is_recurring;
      payload.recurrence_type = form.is_recurring ? form.recurrence_type : null;
    }
    mutation.mutate(payload);
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={isEdit ? 'Edit income' : 'Add income'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" form="income-form" loading={mutation.isPending}>
            {isEdit ? 'Save changes' : 'Add income'}
          </Button>
        </>
      }
    >
      <form id="income-form" onSubmit={submit} noValidate className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input label="Amount" prefix="₹" inputMode="decimal" placeholder="0.00" value={form.amount} onChange={set('amount')} error={errors.amount} required />
        <Input label="Date received" type="date" value={form.income_date} max={maxEntryDate(income?.income_date)} onChange={set('income_date')} error={errors.income_date} required />
        <Select className="sm:col-span-2" label="Source" value={form.source} onChange={set('source')}>
          {(meta?.income_sources || ['Salary']).map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </Select>
        <Input className="sm:col-span-2" label="Description" placeholder="e.g. November salary" maxLength={200} value={form.description} onChange={set('description')} />
        {isGeneratedCopy ? (
          <p className="help sm:col-span-2">Created automatically from a recurring income. Edit the original to change future entries.</p>
        ) : (
          <div className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800 sm:col-span-2">
            <Toggle label="Repeats automatically" help="For a salary, choose monthly." checked={form.is_recurring} onChange={set('is_recurring')} />
            {form.is_recurring && (
              <Select label="Repeats" value={form.recurrence_type} onChange={set('recurrence_type')}>
                {(meta?.recurrence_types || ['monthly']).map((r) => (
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
