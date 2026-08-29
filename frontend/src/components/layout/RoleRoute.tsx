import { Navigate } from 'react-router-dom';
import { useAuthStore } from '@/stores/auth-store';
import { canAccessRoute } from '@/lib/role-access';
import { useCompanyPermissions, useCompanyAllowedActions } from '@/modules/companies';

export function RoleRoute({
  children,
  pathname,
}: {
  children: React.ReactNode;
  pathname: string;
}) {
  const user = useAuthStore((s) => s.user);
  const perms = useCompanyPermissions();
  const allowedActions = useCompanyAllowedActions();

  if (!canAccessRoute(user?.role, pathname, perms, allowedActions)) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}
