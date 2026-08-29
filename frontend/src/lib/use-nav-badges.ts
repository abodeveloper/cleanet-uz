import { useMemo } from 'react';
import { useAuthStore } from '@/stores/auth-store';
import {
  canAccessReadyOrders,
  canAccessWarehouse,
  canDoAction,
  isFieldRole,
  type NavBadgeKey,
} from '@/lib/role-access';
import {
  useCompanyAllowedActions,
  useCompanyPermissions,
} from '@/modules/companies/hooks/useCompanyBranding';
import { useOpsQueueCounts, useTasksSummary } from '@/modules/orders/hooks/useOrders';
import { resolveOpenTasksCount } from '@/modules/orders/utils/nav-tasks-count';

export type NavBadge = { count: number; overdue: boolean };
export type NavBadges = Partial<Record<NavBadgeKey, NavBadge>>;

/**
 * Sidebar / «Yana» menyusidagi son badge'lari.
 * Ops navbatlari + maydon xodimining «Mening vazifalarim» soni.
 */
export function useNavBadges(): NavBadges {
  const role = useAuthStore((s) => s.user?.role);
  const allowedActions = useCompanyAllowedActions();
  const perms = useCompanyPermissions();

  const opsEnabled =
    role === 'company_admin' || role === 'operator' || role === 'packager';
  const tasksEnabled = Boolean(role && isFieldRole(role));

  const ops = useOpsQueueCounts(opsEnabled);
  const tasks = useTasksSummary(tasksEnabled);

  const access = useMemo(
    () => ({
      canIntake: canDoAction(role, 'intake_confirm', perms, allowedActions),
      canWarehouse: canAccessWarehouse(role, allowedActions, perms),
      canReady: canAccessReadyOrders(role),
    }),
    [role, perms, allowedActions],
  );

  return useMemo(() => {
    const badges: NavBadges = {};

    if (opsEnabled && ops.data) {
      if (access.canIntake && ops.data.intake != null) {
        badges.intake = { count: ops.data.intake, overdue: false };
      }
      if (access.canReady && ops.data.ready != null) {
        badges.ready = {
          count: ops.data.ready + (ops.data.readyOverdue ?? 0),
          overdue: (ops.data.readyOverdue ?? 0) > 0,
        };
      }
      if (access.canWarehouse && ops.data.warehouse != null) {
        badges.warehouse = {
          count: ops.data.warehouse + (ops.data.warehouseOverdue ?? 0),
          overdue: (ops.data.warehouseOverdue ?? 0) > 0,
        };
      }
    }

    if (tasksEnabled && tasks.data) {
      const count = resolveOpenTasksCount(role, tasks.data);
      if (count > 0) {
        badges.tasks = { count, overdue: false };
      }
    }

    return badges;
  }, [opsEnabled, ops.data, tasksEnabled, tasks.data, role, access]);
}
