/**
 * Shows the cached AI explanation of the month or week. The numbers on the page come from the
 * database; this card is clearly labelled as an AI interpretation of those numbers.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw, Sparkles } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, errorMessage } from '../../lib/api';
import { fmtDateTime } from '../../lib/format';
import { Badge } from '../ui/Display';
import { Skeleton } from '../ui/States';

const MESSAGES = {
  no_data: 'Add a few expenses or income entries and FinGuard will explain your numbers here.',
  unavailable: 'The AI service is not available right now. All figures on this page are still exact.',
  not_generated: 'No summary yet.',
};

export function InsightCard({ kind = 'monthly' }) {
  const qc = useQueryClient();
  const key = ['insights', kind];
  const { data, isLoading, isError, error } = useQuery({
    queryKey: key,
    queryFn: () => api.get(`/insights/${kind}`).then((r) => r.data),
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });
  const refresh = useMutation({
    mutationFn: () => api.get(`/insights/${kind}`, { params: { refresh: true } }).then((r) => r.data),
    onSuccess: (d) => qc.setQueryData(key, d),
    onError: (err) => toast.error(errorMessage(err)),
  });

  return (
    <section className="card card-pad" aria-labelledby={`insight-${kind}`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <h2 id={`insight-${kind}`} className="section-title flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-violet-500" aria-hidden="true" />
          {kind === 'monthly' ? 'This month in plain words' : 'This week in plain words'}
        </h2>
        <div className="flex items-center gap-1">
          <Badge tone="violet">AI interpretation</Badge>
          <button type="button" className="icon-btn h-8 w-8" onClick={() => refresh.mutate()} disabled={refresh.isPending || isLoading} aria-label="Refresh AI summary" title="Refresh">
            <RefreshCw className={`h-4 w-4 ${refresh.isPending ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>
      {isLoading ? (
        <div className="space-y-2" role="status" aria-label="Loading AI summary">
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-11/12" />
          <Skeleton className="h-3 w-2/3" />
        </div>
      ) : isError ? (
        <p className="muted text-sm">{errorMessage(error)}</p>
      ) : data?.content ? (
        <>
          <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700 dark:text-slate-300">{data.content}</p>
          <p className="muted mt-3 text-xs">
            {data.status === 'stale' ? 'Your numbers changed since this was written. Refresh for an update. ' : ''}
            Generated {fmtDateTime(data.generated_at)} · AI can make mistakes; the figures above are exact.
          </p>
        </>
      ) : (
        <p className="muted text-sm">{MESSAGES[data?.status] || MESSAGES.not_generated}</p>
      )}
    </section>
  );
}
