/** Alert centre: budget thresholds, unusual expenses and reminders, created by the backend rules. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { AlertOctagon, AlertTriangle, BellOff, CheckCheck, Info, RefreshCw, X } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { fmtDateTime } from '../lib/format';
import { Badge, PageHeader } from '../components/ui/Display';
import { CardSkeleton, EmptyState, ErrorState } from '../components/ui/States';
import { Button } from '../components/ui/Button';

const STYLE = {
  DANGER: { icon: AlertOctagon, cls: 'text-red-600 bg-red-50 dark:bg-red-950/40 dark:text-red-400', label: 'Urgent' },
  WARNING: { icon: AlertTriangle, cls: 'text-amber-600 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-400', label: 'Warning' },
  INFO: { icon: Info, cls: 'text-sky-600 bg-sky-50 dark:bg-sky-950/40 dark:text-sky-400', label: 'Info' },
};
const SOURCE = { rule: 'Budget rule', anomaly: 'Unusual expense', ai: 'AI' };

export default function Alerts() {
  const qc = useQueryClient();
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ['alerts', 'list'], queryFn: () => api.get('/alerts').then((r) => r.data) });
  const refresh = () => qc.invalidateQueries({ queryKey: ['alerts'] }).then(() => qc.invalidateQueries({ queryKey: ['dashboard'] }));
  const onError = (err) => toast.error(errorMessage(err));

  const markRead = useMutation({ mutationFn: (id) => api.post(`/alerts/${id}/read`), onSuccess: refresh, onError });
  const dismiss = useMutation({ mutationFn: (id) => api.delete(`/alerts/${id}`), onSuccess: () => { toast.success('Alert dismissed'); refresh(); }, onError });
  const readAll = useMutation({ mutationFn: () => api.post('/alerts/read-all'), onSuccess: () => { toast.success('All alerts marked as read'); refresh(); }, onError });
  const check = useMutation({
    mutationFn: () => api.post('/alerts/check').then((r) => r.data),
    onSuccess: (d) => { toast.success(d.created ? `${d.created} new alert${d.created === 1 ? '' : 's'}` : 'All clear, no new alerts'); refresh(); },
    onError,
  });

  const unread = (data || []).filter((a) => !a.is_read).length;

  return (
    <>
      <PageHeader
        title="Alerts"
        description="FinGuard checks your budget after every expense and once a day. Each alert is sent once."
        actions={
          <>
            <Button variant="secondary" onClick={() => check.mutate()} loading={check.isPending}><RefreshCw className="h-4 w-4" />Check now</Button>
            <Button variant="secondary" onClick={() => readAll.mutate()} loading={readAll.isPending} disabled={!unread}><CheckCheck className="h-4 w-4" />Mark all read</Button>
          </>
        }
      />
      {isLoading ? <CardSkeleton lines={6} /> : isError ? <div className="card"><ErrorState error={error} onRetry={refetch} /></div> : !data.length ? (
        <div className="card"><EmptyState icon={BellOff} title="No alerts" message="You will see alerts here when you approach your budget or a category limit, or log an unusually large expense." /></div>
      ) : (
        <ul className="space-y-2" aria-label={`${data.length} alerts, ${unread} unread`}>
          {data.map((a) => {
            const s = STYLE[a.type] || STYLE.INFO;
            const Icon = s.icon;
            return (
              <li key={a.id} className={`card flex gap-3 p-4 ${a.is_read ? 'opacity-75' : ''}`}>
                <span className={`h-fit rounded-lg p-2 ${s.cls}`}><Icon className="h-4 w-4" aria-hidden="true" /></span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium">{a.title}</p>
                    {!a.is_read && <Badge tone="green">New</Badge>}
                    <span className="sr-only">{s.label}</span>
                  </div>
                  <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">{a.message}</p>
                  <p className="muted mt-1 text-xs">{SOURCE[a.source] || a.source} · {fmtDateTime(a.created_at)}</p>
                </div>
                <div className="flex shrink-0 flex-col gap-1 sm:flex-row sm:items-start">
                  {!a.is_read && (
                    <button type="button" className="icon-btn" onClick={() => markRead.mutate(a.id)} aria-label={`Mark "${a.title}" as read`} title="Mark as read"><CheckCheck className="h-4 w-4" /></button>
                  )}
                  <button type="button" className="icon-btn" onClick={() => dismiss.mutate(a.id)} aria-label={`Dismiss "${a.title}"`} title="Dismiss"><X className="h-4 w-4" /></button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
