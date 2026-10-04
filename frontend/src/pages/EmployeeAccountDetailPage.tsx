import { Navigate, useParams, useSearchParams } from 'react-router-dom';

/**
 * Eski «Xodim hisobi» manzili (`/payroll/accounts/:id`) — endi xodim
 * kartasining «Hisob» tabi. Qo'shimcha parametrlar (`?month=`,
 * `?reimburse=` — chiqimdan «Qaytarish») saqlanadi.
 */
export function EmployeeAccountDetailPage() {
  const { workerId } = useParams<{ workerId: string }>();
  const [params] = useSearchParams();
  const next = new URLSearchParams(params);
  next.set('tab', 'account');
  return <Navigate to={`/users/${workerId}?${next.toString()}`} replace />;
}
