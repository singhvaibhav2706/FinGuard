/**
 * TanStack Query caches server data in memory (dashboard, lists...) and refetches it when
 * it becomes stale or when we "invalidate" it after a change.
 */
import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: true,
      retry: (count, error) => {
        const s = error?.response?.status;
        if (s && s >= 400 && s < 500) return false; // a 404/422 will not fix itself
        return count < 2;
      },
    },
    mutations: { retry: false },
  },
});

/**
 * After any change to money data, everything derived from it (dashboard, budgets, reports,
 * alerts) may be outdated. Refetch all of it except static metadata and AI text: AI summaries
 * cost an API call, so they are refreshed only on request or after 5 minutes.
 */
export function invalidateFinanceData() {
  return queryClient.invalidateQueries({ predicate: (q) => !['meta', 'faq', 'chat-status', 'insights', 'chat'].includes(q.queryKey[0]) });
}
