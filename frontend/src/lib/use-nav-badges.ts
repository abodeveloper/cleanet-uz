import { useMemo } from 'react';
import { useAuthStore } from '@/stores/auth-store';
import {
  canAccessReadyOrders,
  canAccessFollowUps,
  canAccessWarehouse,
  canDoAction,
  canManageCashHandover,
  isFieldRole,
  type NavBadgeKey,
} from '@/lib/role-access';
import {
  useCompanyAllowedActions,
  useCompanyPermissions,
} from '@/modules/companies/hooks/useCompanyBranding';
import { useOpsQueueCounts, useTasksSummary } from '@/modules/orders/hooks/useOrders';
import { resolveOpenTasksCount } from '@/modules/orders/utils/nav-tasks-count';
import { useFollowUpCounts, useQualityStats } from '@/modules/follow-ups';
import { usePendingHandovers, usePendingWaiverRequestsCount } from '@/modules/payments';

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

  // Shoshilinch sonini HAMMA rol ko'radi («Buyurtmalar» bandi hamma menyusida),
  // qolgan navbat sonlari serverda ruxsat bo'yicha filtrlanadi.
  const opsEnabled = Boolean(role) && role !== 'super_admin';
  const tasksEnabled = Boolean(role && isFieldRole(role));
  const followUpsEnabled = canAccessFollowUps(role);
  const handoverEnabled = canManageCashHandover(role);
  const waiverRequestsEnabled = canManageCashHandover(role);

  const ops = useOpsQueueCounts(opsEnabled);
  const tasks = useTasksSummary(tasksEnabled);
  const followUps = useFollowUpCounts(followUpsEnabled);
  const qualityStats = useQualityStats(followUpsEnabled);
  const handovers = usePendingHandovers(handoverEnabled);
  const waiverRequests = usePendingWaiverRequestsCount(waiverRequestsEnabled);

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
      // Shoshilinch — qizil (overdue) ohangda: e'tibor darhol kerak.
      if (ops.data.urgent) {
        badges.urgent = { count: ops.data.urgent, overdue: true };
      }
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
      const pendingCash = tasks.data.pendingCashCount ?? 0;
      if (
        (role === 'driver' || role === 'on_site_washer') &&
        pendingCash > 0
      ) {
        badges.myCash = { count: pendingCash, overdue: false };
      }
    }

    if (handoverEnabled && handovers.data) {
      const count = new Set(handovers.data.map((p) => p.order.id)).size;
      if (count > 0) {
        badges.cashHandover = { count, overdue: true };
      }
    }

    if (waiverRequestsEnabled && waiverRequests.data != null) {
      const count = waiverRequests.data;
      if (count > 0) {
        badges.waiverRequests = { count, overdue: true };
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
    waiverRequestsEnabled,
    waiverRequests.data,
    role,
    access,
  ]);
}
