import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { BarChart3, Bot, ShieldCheck } from 'lucide-react';
import { errorMessage } from '../lib/api';
import { collectErrors, validateEmail, validateNewPassword } from '../lib/validate';
import { useAuth } from '../store/auth';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Field';
import { Logo } from '../components/layout/Logo';
import { ThemeToggle } from '../components/layout/AppLayout';

function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-gradient-to-br from-brand-700 to-brand-900 p-10 text-white lg:flex">
        <span className="flex items-center gap-2 text-lg font-semibold">
          <ShieldCheck className="h-6 w-6" aria-hidden="true" /> FinGuard
        </span>
        <div className="max-w-md space-y-6">
          <h2 className="text-3xl font-semibold leading-tight">Know where your money goes, and keep more of it.</h2>
          <ul className="space-y-4 text-brand-50/90">
            <li className="flex gap-3"><BarChart3 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" /> Budgets, category limits and a projection of where the month will end.</li>
            <li className="flex gap-3"><ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" /> Alerts at 50%, 80% and 100% of your budget, before it is too late.</li>
            <li className="flex gap-3"><Bot className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" /> FinBot answers questions using your real numbers, never guesses.</li>
          </ul>
        </div>
        <p className="text-sm text-brand-100/70">Your data is private to your account.</p>
      </div>
      <div className="flex flex-col">
        <div className="flex items-center justify-between p-4">
          <span className="lg:invisible"><Logo /></span>
          <ThemeToggle />
        </div>
        <main className="flex flex-1 items-center justify-center px-4 pb-12">
          <div className="w-full max-w-sm">
            <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
            <p className="muted mt-1 text-sm">{subtitle}</p>
            <div className="mt-6">{children}</div>
            <p className="muted mt-6 text-center text-sm">{footer}</p>
          </div>
        </main>
      </div>
    </div>
  );
}

export function LoginPage() {
  const login = useAuth((s) => s.login);
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(e) {
    e.preventDefault();
    const errs = collectErrors({ email: validateEmail(form.email), password: form.password ? null : 'Password is required' });
    setErrors(errs);
    setServerError('');
    if (Object.keys(errs).length) return;
    setLoading(true);
    try {
      const user = await login(form.email.trim(), form.password);
      navigate(user.onboarded_at ? location.state?.from || '/dashboard' : '/onboarding', { replace: true });
    } catch (err) {
      setServerError(errorMessage(err));
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Log in to your FinGuard account."
      footer={<>New to FinGuard? <Link to="/register" className="font-medium text-brand-600 hover:underline dark:text-brand-400">Create an account</Link></>}
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        {serverError && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300" role="alert">{serverError}</p>}
        <Input label="Email" type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} error={errors.email} required />
        <Input label="Password" type="password" autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} error={errors.password} required />
        <Button type="submit" className="w-full" loading={loading}>Log in</Button>
      </form>
    </AuthShell>
  );
}

export function RegisterPage() {
  const register = useAuth((s) => s.register);
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    const errs = collectErrors({
      name: form.name.trim() ? null : 'Name is required',
      email: validateEmail(form.email),
      password: validateNewPassword(form.password),
      confirm: form.confirm === form.password ? null : 'Passwords do not match',
    });
    setErrors(errs);
    setServerError('');
    if (Object.keys(errs).length) return;
    setLoading(true);
    try {
      await register(form.name.trim(), form.email.trim(), form.password);
      navigate('/onboarding', { replace: true });
    } catch (err) {
      setServerError(errorMessage(err));
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title="Create your account"
      subtitle="It takes a minute. No card or bank details needed."
      footer={<>Already have an account? <Link to="/login" className="font-medium text-brand-600 hover:underline dark:text-brand-400">Log in</Link></>}
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        {serverError && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300" role="alert">{serverError}</p>}
        <Input label="Name" autoComplete="name" maxLength={100} value={form.name} onChange={set('name')} error={errors.name} required />
        <Input label="Email" type="email" autoComplete="email" value={form.email} onChange={set('email')} error={errors.email} required />
        <Input label="Password" type="password" autoComplete="new-password" value={form.password} onChange={set('password')} error={errors.password} help="At least 8 characters, with letters and numbers." required />
        <Input label="Confirm password" type="password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} error={errors.confirm} required />
        <Button type="submit" className="w-full" loading={loading}>Create account</Button>
      </form>
    </AuthShell>
  );
}
