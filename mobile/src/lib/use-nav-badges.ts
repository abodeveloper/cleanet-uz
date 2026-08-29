import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/api';
import { followUpsApi } from '@/modules/follow-ups/api/follow-ups.api';
import {
  resolveOpenTasksCount,
  useOpsQueueCounts,
  useTasksSummary,
} from '@/modules/orders';
import { usePendingHandovers } from '@/modules/payments';
import {
  useActionAccess,
} from '@/modules/companies/hooks/useCompanyBranding';
import {
  canAccessReadyOrders,
  type NavBadgeKey,
} from '~/lib/role-access';
import { isFieldRole } from '~/lib/role-access';
import { useCurrentRole } from '~/stores/auth-store';

export type NavBadge = { count: number; overdue: boolean };
export type NavBadges = Partial<Record<NavBadgeKey, NavBadge>>;

/** Sidebar / «Yana» menyusidagi son badge'lari (web `useNavBadges` bilan bir xil). */
export function useNavBadges(): NavBadges {
  const role = useCurrentRole();
  const { canIntake, canAccessWarehouse } = useActionAccess();

  const opsEnabled =
    role === 'company_admin' || role === 'operator' || role === 'packager';
  const tasksEnabled = Boolean(role && isFieldRole(role));

  const ops = useOpsQueueCounts(opsEnabled);
  const tasks = useTasksSummary(tasksEnabled);

  return useMemo(() => {
    const badges: NavBadges = {};

    if (opsEnabled && ops.data) {
      if (canIntake && ops.data.intake != null) {
        badges.intake = { count: ops.data.intake, overdue: false };
      }
      if (canAccessReadyOrders(role) && ops.data.ready != null) {
        badges.ready = {
          count: ops.data.ready + (ops.data.readyOverdue ?? 0),
          overdue: (ops.data.readyOverdue ?? 0) > 0,
        };
      }
      if (canAccessWarehouse && ops.data.warehouse != null) {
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
  }, [
    opsEnabled,
    ops.data,
    tasksEnabled,
    tasks.data,
    role,
    canIntake,
    canAccessWarehouse,
  ]);
}
