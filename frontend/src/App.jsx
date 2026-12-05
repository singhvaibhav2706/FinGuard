/**
 * The page map. Pages are loaded lazily (each becomes its own small JS file), so the first
 * screen loads fast and the chart library is only downloaded when a page needs it.
 */
import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './store/auth';
import { AppLayout } from './components/layout/AppLayout';
import { FullPageLoader, GuestOnly, RequireAuth } from './components/layout/Guards';
import { LoginPage, RegisterPage } from './pages/AuthPages';
import { Spinner } from './components/ui/States';

const Onboarding = lazy(() => import('./pages/Onboarding'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Transactions = lazy(() => import('./pages/Transactions'));
const Income = lazy(() => import('./pages/Income'));
const Budget = lazy(() => import('./pages/Budget'));
const Reports = lazy(() => import('./pages/Reports'));
const Alerts = lazy(() => import('./pages/Alerts'));
const FinBot = lazy(() => import('./pages/FinBot'));
const Profile = lazy(() => import('./pages/Profile'));
const FAQ = lazy(() => import('./pages/Misc').then((m) => ({ default: m.FAQ })));
const NotFound = lazy(() => import('./pages/Misc').then((m) => ({ default: m.NotFound })));

export default function App() {
  const bootstrap = useAuth((s) => s.bootstrap);
  useEffect(() => {
    bootstrap(); // restore the session from the refresh cookie (replaces the old 2.5 s splash)
  }, [bootstrap]);

  return (
    <Suspense fallback={<FullPageLoader />}>
      <Routes>
        <Route element={<GuestOnly />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
        </Route>
        <Route element={<RequireAuth allowNotOnboarded />}>
          <Route path="/onboarding" element={<Onboarding />} />
        </Route>
        <Route element={<RequireAuth />}>
          <Route element={<AppLayout />}>
            <Route path="/dashboard" element={<Page><Dashboard /></Page>} />
            <Route path="/transactions" element={<Page><Transactions /></Page>} />
            <Route path="/income" element={<Page><Income /></Page>} />
            <Route path="/budget" element={<Page><Budget /></Page>} />
            <Route path="/reports" element={<Page><Reports /></Page>} />
            <Route path="/alerts" element={<Page><Alerts /></Page>} />
            <Route path="/finbot" element={<Page><FinBot /></Page>} />
            <Route path="/profile" element={<Page><Profile /></Page>} />
            <Route path="/faq" element={<Page><FAQ /></Page>} />
          </Route>
        </Route>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}

/** Inside the layout, a page that is still downloading shows a spinner instead of blanking the whole app. */
function Page({ children }) {
  return <Suspense fallback={<Spinner label="Loading page" />}>{children}</Suspense>;
}
