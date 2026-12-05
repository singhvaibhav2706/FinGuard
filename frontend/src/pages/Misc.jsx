import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, Compass } from 'lucide-react';
import { api } from '../lib/api';
import { PageHeader } from '../components/ui/Display';
import { CardSkeleton, EmptyState, ErrorState } from '../components/ui/States';
import { useAuth } from '../store/auth';

export function FAQ() {
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ['faq'], queryFn: () => api.get('/faq').then((r) => r.data), staleTime: Infinity });
  return (
    <>
      <PageHeader title="Help & FAQ" description="How FinGuard calculates things, and what happens to your data." />
      {isLoading ? <CardSkeleton lines={6} /> : isError ? <div className="card"><ErrorState error={error} onRetry={refetch} /></div> : (
        <div className="max-w-3xl space-y-6">
          {data.map((group) => (
            <section key={group.category}>
              <h2 className="section-title mb-2">{group.category}</h2>
              <div className="card divide-y divide-slate-100 dark:divide-slate-800">
                {group.items.map((item) => (
                  <details key={item.q} className="group px-4 py-3 sm:px-5">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-medium [&::-webkit-details-marker]:hidden">
                      {item.q}
                      <ChevronDown className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-open:rotate-180" aria-hidden="true" />
                    </summary>
                    <p className="muted mt-2 text-sm leading-relaxed">{item.a}</p>
                  </details>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}

export function NotFound() {
  const authed = useAuth((s) => s.status === 'authed');
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <EmptyState icon={Compass} title="Page not found" message="The page you are looking for does not exist or was moved."
        action={<Link to={authed ? '/dashboard' : '/login'} className="btn-primary">{authed ? 'Go to dashboard' : 'Go to login'}</Link>} />
    </div>
  );
}
