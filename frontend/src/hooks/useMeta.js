/**
 * Categories, payment methods, income sources... come from GET /api/meta, so the backend
 * is the single source of truth and the lists can never drift apart.
 */
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';

export function useMeta() {
  const query = useQuery({
    queryKey: ['meta'],
    queryFn: () => api.get('/meta').then((r) => r.data),
    staleTime: Infinity,
  });
  const meta = query.data;
  const colorOf = (name) => meta?.expense_categories.find((c) => c.name === name)?.color || '#94a3b8';
  return { ...query, meta, colorOf };
}
