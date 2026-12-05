/**
 * Route guards decide which pages a visitor may see:
 *  - RequireAuth: logged-in users only; new users are sent to onboarding first.
 *  - GuestOnly:   login/register; logged-in users are sent to the dashboard.
 */
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../store/auth';
import { Logo } from './Logo';

export function FullPageLoader() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4" role="status">
      <Logo />
      <span className="h-6 w-6 animate-spin rounded-full border-2 border-slate-300 border-t-brand-600" aria-hidden="true" />
      <span className="sr-only">Loading FinGuard</span>
    </div>
  );
}

export function RequireAuth({ allowNotOnboarded = false }) {
  const { status, user } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <FullPageLoader />;
  if (status !== 'authed') return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (!allowNotOnboarded && !user.onboarded_at) return <Navigate to="/onboarding" replace />;
  return <Outlet />;
}

export function GuestOnly() {
  const { status, user } = useAuth();
  if (status === 'loading') return <FullPageLoader />;
  if (status === 'authed') return <Navigate to={user.onboarded_at ? '/dashboard' : '/onboarding'} replace />;
  return <Outlet />;
}
