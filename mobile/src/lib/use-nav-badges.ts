import { useMemo } from 'react';
import {
  resolveOpenTasksCount,
  useOpsQueueCounts,
  useTasksSummary,
} from '@/modules/orders';
import {
  useActionAccess,
  useCompanyAllowedActions,
  useCompanyPermissions,
} from '@/modules/companies/hooks/useCompanyBranding';
import {
  canAccessFollowUps,
  canAccessMyCash,
  canDoAction,
  canManageCashHandover,
  canReceiveCash,
  type NavBadgeKey,
} from '~/lib/role-access';
import { isFieldRole } from '~/lib/role-access';
import { useCurrentRole } from '~/stores/auth-store';
import { useFollowUpCounts, useQualityStats } from '@/modules/follow-ups';
import { useMyPendingHandovers, usePendingHandovers } from '@/modules/payments';
import { useExpensePendingCount } from '@/modules/expenses';
import { useMoneyIncomingCount } from '@/modules/money';
import { useReadiness } from '@/modules/readiness';

export type NavBadge = { count: number; overdue: boolean };
export type NavBadges = Partial<Record<NavBadgeKey, NavBadge>>;

/** Sidebar / «Yana» menyusidagi son badge'lari (web `useNavBadges` bilan bir xil). */
export function useNavBadges(): NavBadges {
  const role = useCurrentRole();
  const allowedActions = useCompanyAllowedActions();
  const perms = useCompanyPermissions();
  const { canIntake, canAccessWarehouse, canReady } = useActionAccess();

  const opsEnabled =
    role === 'company_admin' ||
    role === 'manager' ||
    role === 'operator' ||
    role === 'packager' ||
    canReady ||
    canIntake ||
    canAccessWarehouse;
  const tasksEnabled = Boolean(
    role && (isFieldRole(role) || role === 'manager' || role === 'company_admin'),
  );
  const followUpsEnabled = canAccessFollowUps(role);
  const handoverEnabled = canManageCashHandover(role);
  const myCashEnabled = canAccessMyCash(role, allowedActions, perms);
  // Tasdiq kutayotgan chiqim — faqat tasdiqlay oladiganga (web bilan bir xil).
  const expenseApproveEnabled = canDoAction(
    role,
    'expense_approve',
    perms,
    allowedActions,
  );

  const ops = useOpsQueueCounts(opsEnabled);
  const tasks = useTasksSummary(tasksEnabled);
  const followUps = useFollowUpCounts(followUpsEnabled);
  const qualityStats = useQualityStats(followUpsEnabled);
  const handovers = usePendingHandovers(handoverEnabled);
  const myHandovers = useMyPendingHandovers(myCashEnabled);
  const pendingExpenses = useExpensePendingCount(expenseApproveEnabled);
  // «Kassalar» — web bilan bir xil: rahbar va kassirga.
  const moneyEnabled = role === 'company_admin' || role === 'cashier';
  const moneyIncoming = useMoneyIncomingCount(moneyEnabled);
  // Ishga tayyorlik — «Sozlamalar» bandida, faqat rahbarga (web bilan bir xil).
  const setupEnabled = role === 'company_admin';
  const readiness = useReadiness(setupEnabled);

  return useMemo(() => {
    const badges: NavBadges = {};

    if (opsEnabled && ops.data) {
      if (canIntake && ops.data.intake != null) {
        badges.intake = { count: ops.data.intake, overdue: false };
      }
      if (canReady && ops.data.ready != null) {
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

    if (myCashEnabled && myHandovers.data) {
      const count = new Set(myHandovers.data.map((p) => p.order.id)).size;
      if (count > 0) {
        badges.myCash = { count, overdue: false };
      }
    }

    // Qizil «qabul qiling» — faqat qabul qila oladiganga (kassir, 0-qoida).
    if (handoverEnabled && canReceiveCash(role) && handovers.data) {
      const count = handovers.data.length;
      if (count > 0) {
        badges.cashHandover = { count, overdue: true };
      }
    }

    if (expenseApproveEnabled && pendingExpenses.data) {
      badges.expenseApprove = { count: pendingExpenses.data, overdue: true };
    }
    if (moneyEnabled && moneyIncoming.data) {
      badges.moneyIncoming = { count: moneyIncoming.data, overdue: true };
    }

    if (setupEnabled && readiness.data?.blockersLeft) {
      badges.setup = { count: readiness.data.blockersLeft, overdue: true };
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
    myCashEnabled,
    myHandovers.data,
    followUpsEnabled,
    followUps.data,
    qualityStats.data,
    handoverEnabled,
    handovers.data,
    expenseApproveEnabled,
    pendingExpenses.data,
    moneyEnabled,
    moneyIncoming.data,
    setupEnabled,
    readiness.data,
    role,
    canIntake,
    canAccessWarehouse,
    canReady,
  ]);
}
