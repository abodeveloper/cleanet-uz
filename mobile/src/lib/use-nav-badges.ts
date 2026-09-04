import { useMemo } from 'react';
import {
  resolveOpenTasksCount,
  useOpsQueueCounts,
  useTasksSummary,
} from '@/modules/orders';
import {
  useActionAccess,
} from '@/modules/companies/hooks/useCompanyBranding';
import {
  canAccessReadyOrders,
  canAccessFollowUps,
  canManageCashHandover,
  type NavBadgeKey,
} from '~/lib/role-access';
import { isFieldRole } from '~/lib/role-access';
import { useCurrentRole } from '~/stores/auth-store';
import { useFollowUpCounts, useQualityStats } from '@/modules/follow-ups';
import { usePendingHandovers } from '@/modules/payments';

export type NavBadge = { count: number; overdue: boolean };
export type NavBadges = Partial<Record<NavBadgeKey, NavBadge>>;

/** Sidebar / «Yana» menyusidagi son badge'lari (web `useNavBadges` bilan bir xil). */
export function useNavBadges(): NavBadges {
  const role = useCurrentRole();
  const { canIntake, canAccessWarehouse } = useActionAccess();

  const opsEnabled =
    role === 'company_admin' || role === 'operator' || role === 'packager';
  const tasksEnabled = Boolean(role && isFieldRole(role));
  const followUpsEnabled = canAccessFollowUps(role);
  const handoverEnabled = canManageCashHandover(role);

  const ops = useOpsQueueCounts(opsEnabled);
  const tasks = useTasksSummary(tasksEnabled);
  const followUps = useFollowUpCounts(followUpsEnabled);
  const qualityStats = useQualityStats(followUpsEnabled);
  const handovers = usePendingHandovers(handoverEnabled);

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
      const pendingCash = tasks.data.pendingCashCount ?? 0;
      if (
        (role === 'driver' || role === 'on_site_washer') &&
        pendingCash > 0
      ) {
        badges.myCash = { count: pendingCash, overdue: false };
      }
    }

    if (handoverEnabled && handovers.data) {
      const count = handovers.data.length;
      if (count > 0) {
        badges.cashHandover = { count, overdue: true };
      }
    }

    if (followUpsEnabled && followUps.data) {
      const overdue = followUps.data.overdue ?? 0;
      const due = overdue + (followUps.data.today ?? 0);
      if (due > 0) {
        badges.callsScheduled = { count: due, overdue: overdue > 0 };
      }
    }

    if (followUpsEnabled && qualityStats.data) {
      const overdue = qualityStats.data.queue.overdue ?? 0;
      const due = overdue + (qualityStats.data.queue.today ?? 0);
      if (due > 0) {
        badges.callsQuality = { count: due, overdue: overdue > 0 };
      }
    }

    return badges;
  }, [
    opsEnabled,
    ops.data,
    tasksEnabled,
    tasks.data,
    followUpsEnabled,
    followUps.data,
    qualityStats.data,
    handoverEnabled,
    handovers.data,
    role,
    canIntake,
    canAccessWarehouse,
  ]);
}
