import { useEffect } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bell, LogOut, Menu, Moon, Plus, Sun, X } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../store/auth';
import { useUI } from '../../store/ui';
import { NAV, NAV_SECONDARY } from './nav';
import { ExpenseDialog } from '../forms/ExpenseDialog';
import { Logo } from './Logo';

function NavItems({ onNavigate, unread }) {
  const linkClass = ({ isActive }) =>
    `flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
      isActive
        ? 'bg-brand-50 text-brand-700 dark:bg-brand-900/30 dark:text-brand-300'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white'
    }`;
  return (
    <nav aria-label="Main" className="flex flex-1 flex-col gap-6">
      <ul className="space-y-1">
        {NAV.map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <NavLink to={to} className={linkClass} onClick={onNavigate}>
              <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
              <span className="flex-1">{label}</span>
              {to === '/alerts' && unread > 0 && (
                <span className="rounded-full bg-red-500 px-1.5 text-[11px] font-semibold text-white" aria-label={`${unread} unread`}>
                  {unread > 99 ? '99+' : unread}
                </span>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
      <ul className="mt-auto space-y-1">
        {NAV_SECONDARY.map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <NavLink to={to} className={linkClass} onClick={onNavigate}>
              <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function ThemeToggle() {
  const theme = useUI((s) => s.theme);
  const toggle = useUI((s) => s.toggleTheme);
  const dark = theme === 'dark';
  return (
    <button type="button" className="icon-btn" onClick={toggle} aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'} title={dark ? 'Light theme' : 'Dark theme'}>
      {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
    </button>
  );
}

export function AppLayout() {
  const user = useAuth((s) => s.user);
  const logout = useAuth((s) => s.logout);
  const openExpense = useUI((s) => s.openExpenseDialog);
  const mobileOpen = useUI((s) => s.mobileNavOpen);
  const setMobile = useUI((s) => s.setMobileNav);
  const location = useLocation();

  // The bell count refreshes every minute and whenever finance data is invalidated.
  const { data: unread } = useQuery({
    queryKey: ['alerts', 'unread-count'],
    queryFn: () => api.get('/alerts/unread-count').then((r) => r.data.count),
    refetchInterval: 60_000,
  });

  // On every page change: close the mobile menu and start at the top of the new page.
  useEffect(() => {
    setMobile(false);
    window.scrollTo(0, 0);
  }, [location.pathname, setMobile]);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const onKey = (e) => e.key === 'Escape' && setMobile(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [mobileOpen, setMobile]);

  return (
    <div className="min-h-screen">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:shadow">
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-slate-200 bg-white px-3 py-4 dark:border-slate-800 dark:bg-slate-900 lg:flex">
        <div className="mb-6 px-2">
          <Logo />
        </div>
        <NavItems unread={unread} />
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/50" onClick={() => setMobile(false)} aria-hidden="true" />
          <aside className="relative flex h-full w-72 max-w-[85%] animate-fade-in flex-col bg-white px-3 py-4 dark:bg-slate-900" aria-label="Navigation">
            <div className="mb-6 flex items-center justify-between px-2">
              <Logo />
              <button type="button" className="icon-btn" onClick={() => setMobile(false)} aria-label="Close menu">
                <X className="h-5 w-5" />
              </button>
            </div>
            <NavItems unread={unread} onNavigate={() => setMobile(false)} />
          </aside>
        </div>
      )}

      <div className="print-full lg:pl-60">
        <header className="no-print sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-slate-200 bg-white/85 px-3 backdrop-blur dark:border-slate-800 dark:bg-slate-950/85 sm:px-5">
          <button type="button" className="icon-btn lg:hidden" onClick={() => setMobile(true)} aria-label="Open menu">
            <Menu className="h-5 w-5" />
          </button>
          <div className="lg:hidden">
            <Logo compact />
          </div>
          <div className="flex-1" />
          <button type="button" className="btn-primary btn-sm sm:px-4 sm:py-2 sm:text-sm" onClick={() => openExpense()}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Add expense</span>
            <span className="sm:hidden">Add</span>
          </button>
          <NavLink to="/alerts" className="icon-btn relative" aria-label={`Alerts${unread ? `, ${unread} unread` : ''}`}>
            <Bell className="h-5 w-5" />
            {unread > 0 && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-red-500" aria-hidden="true" />}
          </NavLink>
          <ThemeToggle />
          <div className="ml-1 hidden items-center gap-2 border-l border-slate-200 pl-3 dark:border-slate-800 sm:flex">
            <NavLink to="/profile" className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-700 dark:bg-brand-900/50 dark:text-brand-300" title="Profile" aria-label="Profile">
              {user?.name?.[0]?.toUpperCase() || '?'}
            </NavLink>
            <button type="button" className="icon-btn" onClick={logout} aria-label="Log out" title="Log out">
              <LogOut className="h-5 w-5" />
            </button>
          </div>
        </header>

        <main id="main" className="mx-auto w-full max-w-7xl px-3 py-5 sm:px-5 sm:py-6 lg:px-8">
          <Outlet />
        </main>
      </div>

      <ExpenseDialog />
    </div>
  );
}
