import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { api, errorMessage } from '../../lib/api';
import { collectErrors, validateAmount } from '../../lib/validate';
import { useMeta } from '../../hooks/useMeta';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input, Select, Textarea } from '../ui/Field';

const FREQUENCIES = [
  ['monthly', 'Monthly'],
  ['quarterly', 'Quarterly'],
  ['yearly', 'Yearly'],
  ['one-time', 'One-time'],
];

export function InvestmentDialog({ investment, onClose }) {
  const { meta } = useMeta();
  const qc = useQueryClient();
  const isEdit = Boolean(investment);
  const [form, setForm] = useState({
    name: investment?.name || '',
    type: investment?.type || 'SIP',
    amount: investment ? String(investment.amount) : '',
    frequency: investment?.frequency || 'monthly',
    start_date: investment?.start_date || '',
    notes: investment?.notes || '',
  });
  const [errors, setErrors] = useState({});
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const mutation = useMutation({
    mutationFn: (payload) => (isEdit ? api.patch(`/investments/${investment.id}`, payload) : api.post('/investments', payload)),
    onSuccess: () => {
      toast.success(isEdit ? 'Investment updated' : 'Investment added');
      qc.invalidateQueries({ queryKey: ['investments'] });
      onClose();
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  function submit(e) {
    e.preventDefault();
    const errs = collectErrors({
      name: form.name.trim() ? null : 'Give it a name',
      amount: validateAmount(form.amount),
    });
    setErrors(errs);
    if (Object.keys(errs).length) return;
    mutation.mutate({
      name: form.name.trim(),
      type: form.type,
      amount: form.amount.trim(),
      frequency: form.frequency,
      start_date: form.start_date || null,
      notes: form.notes.trim() || null,
    });
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={isEdit ? 'Edit investment' : 'Add investment'}
      description="A plan you track, e.g. a monthly SIP. To count money actually moved this month, also log an expense in the Investment category."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" form="investment-form" loading={mutation.isPending}>
            {isEdit ? 'Save changes' : 'Add investment'}
          </Button>
        </>
      }
    >
      <form id="investment-form" onSubmit={submit} noValidate className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input className="sm:col-span-2" label="Name" placeholder="e.g. Nifty 50 index SIP" maxLength={100} value={form.name} onChange={set('name')} error={errors.name} required />
        <Select label="Type" value={form.type} onChange={set('type')}>
          {(meta?.investment_types || ['SIP']).map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </Select>
        <Input label="Amount" prefix="₹" inputMode="decimal" value={form.amount} onChange={set('amount')} error={errors.amount} required />
        <Select label="Frequency" value={form.frequency} onChange={set('frequency')}>
          {FREQUENCIES.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </Select>
        <Input label="Start date" type="date" value={form.start_date} onChange={set('start_date')} />
        <Textarea className="sm:col-span-2" label="Notes" maxLength={1000} rows={2} value={form.notes} onChange={set('notes')} />
      </form>
    </Modal>
  );
}
