import { Navigate, useParams, useSearchParams } from 'react-router-dom';

/**
 * Eski «Xodim statistikasi» manzili (`/reports/workforce/:id`) — endi xodim
 * kartasining «Natijalar» tabi. Davr (`?from=&to=`) saqlanadi.
 */
export function ReportsWorkerDetailPage() {
  const { workerId } = useParams<{ workerId: string }>();
  const [params] = useSearchParams();
  const next = new URLSearchParams(params);
  next.set('tab', 'results');
  return <Navigate to={`/users/${workerId}?${next.toString()}`} replace />;
}
