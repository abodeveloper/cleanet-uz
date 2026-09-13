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
import { useActionAccess } from '@/modules/companies/hooks/useCompanyBranding';
import { isFieldRole } from '~/lib/role-access';
import type { TabName } from '~/lib/nav';
import { useCurrentRole } from '~/stores/auth-store';

export type TabBadge = {
  count: number;
  /** Muddati o'tgan / shoshilinch — qizil badge. */
  overdue?: boolean;
};

/**
 * Pastki panel badge'lari — web sidebar `useNavBadges` ning mobil jufti.
 */
export function useTabBadges(): Partial<Record<TabName, TabBadge>> {
  const role = useCurrentRole();
  const { canIntake, canAccessWarehouse, canReady } = useActionAccess();

  const opsEnabled =
    role === 'company_admin' ||
    role === 'manager' ||
    role === 'operator' ||
    role === 'packager' ||
    canReady ||
    canIntake ||
    canAccessWarehouse;
  const followEnabled = role === 'company_admin' || role === 'manager' || role === 'operator';
  const handoverEnabled = role === 'company_admin' || role === 'cashier';
  const tasksEnabled = Boolean(
    role && (isFieldRole(role) || role === 'manager' || role === 'company_admin'),
  );

  const ops = useOpsQueueCounts(opsEnabled);
  const followUps = useQuery({
    queryKey: queryKeys.followUps.counts,
    queryFn: () => followUpsApi.getQueue({ page: 1, limit: 1 }),
    select: (response) => response.counts,
    enabled: followEnabled,
  });
  const handovers = usePendingHandovers(handoverEnabled);
  const tasks = useTasksSummary(tasksEnabled);

  return useMemo(() => {
    const badges: Partial<Record<TabName, TabBadge>> = {};

    if (opsEnabled && ops.data) {
      const intake =
        canIntake && ops.data.intake != null ? ops.data.intake : 0;
      const ready = canReady
        ? (ops.data.ready ?? 0) + (ops.data.readyOverdue ?? 0)
        : 0;
      const warehouse =
        canAccessWarehouse && ops.data.warehouse != null
          ? (ops.data.warehouse ?? 0) + (ops.data.warehouseOverdue ?? 0)
          : 0;
      const total = intake + ready + warehouse;
      if (total > 0) {
        badges.operations = {
          count: total,
          overdue:
            (ops.data.readyOverdue ?? 0) > 0 ||
            (ops.data.warehouseOverdue ?? 0) > 0,
        };
      }
    }

    if (followEnabled && followUps.data) {
      const due =
        (followUps.data.overdue ?? 0) + (followUps.data.today ?? 0);
      if (due > 0) {
        badges['follow-ups'] = {
          count: due,
          overdue: (followUps.data.overdue ?? 0) > 0,
        };
      }
    }

    if (handoverEnabled && handovers.data) {
      const count = handovers.data.length;
      if (count > 0) {
        badges['cash-handover'] = { count, overdue: true };
      }
    }

    if (tasksEnabled && tasks.data) {
      const count = resolveOpenTasksCount(role, tasks.data);
      if (count > 0) {
        badges.tasks = { count };
      }
      const pendingCash = tasks.data.pendingCashCount ?? 0;
      if (
        (role === 'driver' || role === 'on_site_washer') &&
        pendingCash > 0
      ) {
        badges['my-cash'] = { count: pendingCash };
      }
    }

    return badges;
  }, [
    opsEnabled,
    ops.data,
    followEnabled,
    followUps.data,
    handoverEnabled,
    handovers.data,
    tasksEnabled,
    tasks.data,
    role,
    canIntake,
    canAccessWarehouse,
    canReady,
  ]);
}
