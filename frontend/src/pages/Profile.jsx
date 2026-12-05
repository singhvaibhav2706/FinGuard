/** Profile settings, password change, theme and account deletion. */
import { useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { KeyRound, LogOut, Trash2, UserRound } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { fmtDate, USER_TYPE_LABELS } from '../lib/format';
import { collectErrors, validateNewPassword } from '../lib/validate';
import { useMeta } from '../hooks/useMeta';
import { useAuth } from '../store/auth';
import { useUI } from '../store/ui';
import { PageHeader } from '../components/ui/Display';
import { Button } from '../components/ui/Button';
import { Input, Select, Toggle } from '../components/ui/Field';
import { ConfirmDialog } from '../components/ui/Modal';

function timezones() {
  try {
    return Intl.supportedValuesOf('timeZone');
  } catch {
    return ['Asia/Kolkata', 'UTC'];
  }
}

function ProfileForm({ user }) {
  const { meta } = useMeta();
  const setUser = useAuth((s) => s.setUser);
  const [form, setForm] = useState({ name: user.name, user_type: user.user_type, timezone: user.timezone });
  const [error, setError] = useState('');
  const zones = useMemo(() => {
    const list = timezones();
    return list.includes(user.timezone) ? list : [user.timezone, ...list];
  }, [user.timezone]);
  const dirty = form.name !== user.name || form.user_type !== user.user_type || form.timezone !== user.timezone;
  const save = useMutation({
    mutationFn: (payload) => api.patch('/users/me', payload).then((r) => r.data),
    onSuccess: (u) => { setUser(u); toast.success('Profile saved'); },
    onError: (err) => toast.error(errorMessage(err)),
  });
  function submit(e) {
    e.preventDefault();
    if (!form.name.trim()) return setError('Name is required');
    setError('');
    save.mutate({ name: form.name.trim(), user_type: form.user_type, timezone: form.timezone });
  }
  const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return (
    <form onSubmit={submit} noValidate className="card card-pad space-y-4">
      <h2 className="section-title flex items-center gap-2"><UserRound className="h-4 w-4" aria-hidden="true" />Profile</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Name" maxLength={100} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} error={error} required />
        <Input label="Email" value={user.email} disabled help="Email cannot be changed." />
        <Select label="I am a" value={form.user_type} onChange={(e) => setForm({ ...form, user_type: e.target.value })}>
          {(meta?.user_types || [user.user_type]).map((t) => <option key={t} value={t}>{USER_TYPE_LABELS[t] || t}</option>)}
        </Select>
        <Select label="Time zone" value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })}
          help={browserZone && browserZone !== form.timezone ? `Your device uses ${browserZone}.` : 'Decides when "today" starts for your totals.'}>
          {zones.map((z) => <option key={z}>{z}</option>)}
        </Select>
      </div>
      <div className="flex items-center justify-between gap-2">
        <p className="muted text-xs">Member since {fmtDate(user.created_at)}</p>
        <Button type="submit" loading={save.isPending} disabled={!dirty}>Save profile</Button>
      </div>
    </form>
  );
}

function PasswordForm() {
  const applyTokens = useAuth((s) => s.applyTokens);
  const [form, setForm] = useState({ current: '', next: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const change = useMutation({
    mutationFn: (payload) => api.post('/auth/change-password', payload).then((r) => r.data),
    onSuccess: (data) => {
      applyTokens(data); // the old tokens are revoked; continue with the new ones
      setForm({ current: '', next: '', confirm: '' });
      toast.success('Password changed. Other devices have been signed out.');
    },
    onError: (err) => toast.error(errorMessage(err)),
  });
  function submit(e) {
    e.preventDefault();
    const errs = collectErrors({
      current: form.current ? null : 'Enter your current password',
      next: validateNewPassword(form.next) || (form.next === form.current ? 'Choose a different password' : null),
      confirm: form.confirm === form.next ? null : 'Passwords do not match',
    });
    setErrors(errs);
    if (Object.keys(errs).length) return;
    change.mutate({ current_password: form.current, new_password: form.next });
  }
  return (
    <form onSubmit={submit} noValidate className="card card-pad space-y-4">
      <h2 className="section-title flex items-center gap-2"><KeyRound className="h-4 w-4" aria-hidden="true" />Change password</h2>
      <div className="grid gap-4 sm:grid-cols-3">
        <Input label="Current password" type="password" autoComplete="current-password" value={form.current} onChange={(e) => setForm({ ...form, current: e.target.value })} error={errors.current} />
        <Input label="New password" type="password" autoComplete="new-password" value={form.next} onChange={(e) => setForm({ ...form, next: e.target.value })} error={errors.next} help="8+ characters, letters and numbers." />
        <Input label="Confirm new password" type="password" autoComplete="new-password" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} error={errors.confirm} />
      </div>
      <div className="flex justify-end"><Button type="submit" loading={change.isPending}>Change password</Button></div>
    </form>
  );
}

function DangerZone() {
  const logout = useAuth((s) => s.logout);
  const end = useAuth((s) => s._end);
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const remove = useMutation({
    mutationFn: () => api.delete('/users/me', { data: { password } }),
    onSuccess: () => {
      toast.success('Your account and all its data were deleted.');
      end();
      navigate('/login', { replace: true });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });
  return (
    <section className="card card-pad space-y-4">
      <h2 className="section-title">Session & account</h2>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div><p className="text-sm font-medium">Log out</p><p className="muted text-xs">Signs you out on every device.</p></div>
        <Button variant="secondary" onClick={logout}><LogOut className="h-4 w-4" />Log out</Button>
      </div>
      <div className="flex flex-col gap-3 border-t border-slate-200 pt-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
        <div><p className="text-sm font-medium text-red-600 dark:text-red-400">Delete account</p><p className="muted text-xs">Permanently deletes your account and every expense, income, budget, alert and chat.</p></div>
        <Button variant="danger" onClick={() => setOpen(true)}><Trash2 className="h-4 w-4" />Delete account</Button>
      </div>
      <ConfirmDialog open={open} onClose={() => { setOpen(false); setPassword(''); }} onConfirm={() => password && remove.mutate()} loading={remove.isPending}
        title="Delete your account permanently?" message="All your financial data is erased and cannot be recovered. Enter your password to confirm." confirmLabel="Delete everything">
        <Input className="mt-3" label="Password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </ConfirmDialog>
    </section>
  );
}

export default function Profile() {
  const user = useAuth((s) => s.user);
  const theme = useUI((s) => s.theme);
  const toggleTheme = useUI((s) => s.toggleTheme);
  return (
    <>
      <PageHeader title="Profile & settings" description="Your details, security and preferences." />
      <div className="max-w-3xl space-y-4">
        <ProfileForm key={user.id} user={user} />
        <section className="card card-pad">
          <h2 className="section-title mb-3">Appearance</h2>
          <Toggle label="Dark theme" help="Saved on this device." checked={theme === 'dark'} onChange={toggleTheme} />
        </section>
        <PasswordForm />
        <DangerZone />
      </div>
    </>
  );
}
