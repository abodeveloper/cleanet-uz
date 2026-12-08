import { Navigate } from 'react-router-dom';
import { useAuthStore } from '@/stores/auth-store';
import { canAccessRoute } from '@/lib/role-access';
import {
  useCompanyBranding,
  useCompanyPermissions,
  useCompanyAllowedActions,
} from '@/modules/companies';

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

  const { isPending } = useCompanyBranding();

  if (!canAccessRoute(user?.role, pathname, perms, allowedActions, user?.workshopExtraJobs)) {
    // Huquqlar hali kelmagan: sahifa yangilanganda ruxsatli odam bosh
    // sahifaga otilib ketmasin.
    if (isPending) return null;
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}
