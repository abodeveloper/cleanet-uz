import { Navigate } from 'react-router-dom';
import { useAuthStore } from '@/stores/auth-store';
import { canAccessRoute } from '@/lib/role-access';

export function RoleRoute({
  children,
  pathname,
}: {
  children: React.ReactNode;
  pathname: string;
}) {
  const user = useAuthStore((s) => s.user);

  if (!canAccessRoute(user?.role, pathname)) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}
