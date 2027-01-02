import { useMemo } from 'react';
import { useAuthStore } from '@/stores/auth-store';
import {
  canAccessOperationsBoards,
  canAccessReadyOrders,
  canAccessDispatch,
  canAccessFollowUps,
  canAccessWarehouse,
  canAccessMyCash,
  canDoAction,
  canManageCashHandover,
  canReceiveCash,
  isFieldRole,
  isWorkshopWorker,
  type NavBadgeKey,
} from '@/lib/role-access';
import {
  useCompanyAllowedActions,
  useCompanyPermissions,
} from '@/modules/companies/hooks/useCompanyBranding';
import {
  useOpsQueueCounts,
  useOperatorReadyCounts,
  useTasksSummary,
} from '@/modules/orders/hooks/useOrders';
import { resolveOpenTasksCount } from '@/modules/orders/utils/nav-tasks-count';
import { useDriverRoute } from '@/modules/orders/hooks/useDriverRoute';
import { driverRemainingStops, driverTodayKeys } from '@/modules/orders/utils/driver-now';
import { useFollowUpCounts, useQualityStats } from '@/modules/follow-ups';
import {
  inStage,
  useMyPendingHandovers,
  usePendingHandovers,
  usePendingWaiverRequestsCount,
} from '@/modules/payments';
import { useExpensePendingCount } from '@/modules/expenses';
import { useMoneyIncomingCount } from '@/modules/money';
import { problemCount, useLogisticsOps, useWorkshopOverview } from '@/modules/operations';
import { useReadiness } from '@/modules/readiness';
import { useInboxCounts } from '@/modules/order-requests';
import { useQualityComplaintCounts } from '@/modules/quality-complaints';
import { useOrderRequestsEnabled } from '@/modules/companies/hooks/useCompanyBranding';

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
  // Sex xodimida son bo'lim bandining o'zida keladi (`workshopLines`).
  const workshopWorker = isWorkshopWorker(role);
  const tasksEnabled = Boolean(role && isFieldRole(role)) && !workshopWorker;
  const followUpsEnabled = canAccessFollowUps(role);
  const handoverEnabled = canManageCashHandover(role);
  const waiverRequestsEnabled = canManageCashHandover(role);
  // Chiqim badge'i — MENYU emas, AMAL huquqi bo'yicha: tasdiqlay olmaydigan
  // odamga «3 ta kutmoqda» deb ko'rsatish uni hech qayerga olib bormaydi.
  const expenseApproveEnabled = canDoAction(
    role,
    'expense_approve',
    perms,
    allowedActions,
  );
  const myCashEnabled = canAccessMyCash(role, allowedActions, perms);

  const ops = useOpsQueueCounts(opsEnabled);
  const access = useMemo(
    () => ({
      canIntake: canDoAction(role, 'intake_confirm', perms, allowedActions),
      canWarehouse: canAccessWarehouse(role, allowedActions, perms),
      canReady: canAccessReadyOrders(role),
      canDispatch: canAccessDispatch(role, perms, allowedActions),
    }),
    [role, perms, allowedActions],
  );
  const readyCounts = useOperatorReadyCounts(
    access.canDispatch || access.canReady,
  );
  const tasks = useTasksSummary(tasksEnabled);
  // Haydovchining «Hozir» soni — BUGUN qolgan manzillar (Bosh sahifadagi
  // «Qoldi» va «Hozir» ro'yxati bilan bir manba). Ilgari barcha ochiq ish
  // (ertangisi ham) sanalib, menyuda 5, sahifada 1 turardi.
  const driverRoute = useDriverRoute(role === 'driver');
  const workshop = useWorkshopOverview(canAccessOperationsBoards(role));
  const logistics = useLogisticsOps(canAccessOperationsBoards(role));
  const followUps = useFollowUpCounts(followUpsEnabled);
  // Murojaatlar — bayroq yoqilgan korxonada, qo'ng'iroq qiladiganlarga.
  const botOrdering = useOrderRequestsEnabled();
  // «Murojaatlar» belgisi — hamma kanalda javob kutayotganlar va vaqti
  // kelgan qayta qo'ng'iroqlar (sahifadagi ko'rinishlar bilan bir manba).
  const inbox = useInboxCounts(followUpsEnabled && botOrdering);
  const qualityStats = useQualityStats(followUpsEnabled);
  // Shikoyatni rahbar va menejer hal qiladi — operatorga bu son ish emas.
  const complaintsEnabled = role === 'company_admin' || role === 'manager';
  const complaints = useQualityComplaintCounts(complaintsEnabled);
  const handovers = usePendingHandovers(handoverEnabled);
  const myHandovers = useMyPendingHandovers(myCashEnabled);
  const waiverRequests = usePendingWaiverRequestsCount(waiverRequestsEnabled);
  const pendingExpenses = useExpensePendingCount(expenseApproveEnabled);
  // Kassalar sahifasini ko'ra oladiganlar (rahbar, kassir) — moliya menyusi.
  const moneyEnabled = role === 'company_admin' || role === 'cashier';
  const moneyIncoming = useMoneyIncomingCount(moneyEnabled);
  // Ishga tayyorlik — sozlamalar rahbarniki, ro'yxat ham faqat unga.
  const setupEnabled = role === 'company_admin';
  const readiness = useReadiness(setupEnabled);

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
      if (access.canIntake && ops.data.returned) {
        badges.returned = { count: ops.data.returned, overdue: false };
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
      // Yo'qotish ishi hech kimning navbatida turmaydi — buyum oqimdan
      // chiqib ketgan. Badge bo'lmasa ish oylab «ochiq» bo'lib yotardi.
      if (ops.data.losses) {
        badges.losses = {
          count: ops.data.losses,
          overdue: (ops.data.lossesOverdue ?? 0) > 0,
        };
      }
    }

    // «Haydovchilar» dagi «Hal qilish kerak» soni — sahifa bilan bir manba.
    // Ilgari faqat topilmagan mijozlar sanalib, menyuda 2, sahifada 18 turardi.
    const logisticsProblems = logistics.data ? problemCount(logistics.data) : 0;
    if (logisticsProblems) {
      badges.logisticsProblems = { count: logisticsProblems, overdue: true };
    }

    // «Umumiy» dagi «E'tibor kerak» qatorlari soni — sahifa bilan bir manba.
    const signals = workshop.data?.orders.filter((o) => o.signal).length ?? 0;
    if (signals) {
      badges.workshopSignals = { count: signals, overdue: true };
    }

    if (access.canDispatch && readyCounts.data?.dispatch != null) {
      const count = readyCounts.data.dispatch;
      if (count > 0) {
        badges.dispatch = { count, overdue: false };
      }
    }

    if (tasksEnabled && tasks.data) {
      const count =
        role === 'driver'
          ? driverRemainingStops(driverTodayKeys(driverRoute.data), Boolean(tasks.data.activeStop))
          : resolveOpenTasksCount(role, tasks.data);
      if (count > 0) {
        badges.tasks = { count, overdue: false };
      }
    }

    if (myCashEnabled && myHandovers.data) {
      const count = new Set(
        // Topshirilgan va bahsli pul endi bu odamning ishi emas.
        inStage(myHandovers.data, 'digital', 'hand', 'answer').map((p) => p.order.id),
      ).size;
      if (count > 0) {
        badges.myCash = { count, overdue: false };
      }
    }

    // Qizil «qabul qiling» — faqat qabul qila oladiganga (kassir, 0-qoida).
    if (handoverEnabled && canReceiveCash(role) && handovers.data) {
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

    if (expenseApproveEnabled && pendingExpenses.data) {
      // Sariq emas, qizil: kassadan chiqqan pul hisobga kirmay turibdi.
      badges.expenseApprove = { count: pendingExpenses.data, overdue: true };
    }

    if (moneyEnabled && moneyIncoming.data) {
      // Qizil: pul qo'ldan qo'lga o'tdi, lekin hali hech kim qabul qilmagan.
      badges.moneyIncoming = { count: moneyIncoming.data, overdue: true };
    }

    if (setupEnabled && readiness.data?.blockersLeft) {
      // Qizil: sozlanmaguncha tizim o'sha joyda ishni to'xtatadi.
      badges.setup = { count: readiness.data.blockersLeft, overdue: true };
    }

    if (followUpsEnabled && followUps.data) {
      const overdue = followUps.data.overdue ?? 0;
      const due = overdue + (followUps.data.today ?? 0);
      if (due > 0) {
        badges.callsScheduled = { count: due, overdue: overdue > 0 };
      }
    }

    if (followUpsEnabled) {
      const overdue = qualityStats.data?.queue.overdue ?? 0;
      const calls = overdue + (qualityStats.data?.queue.today ?? 0);
      // `enabled: false` keshni yashirmaydi: sahifadagi tab shu so'rovni yuklasa,
      // operatorning soniga ham shikoyatlar qo'shilib qolardi.
      const due = calls + (complaintsEnabled ? (complaints.data?.open ?? 0) : 0);
      if (due > 0) {
        badges.callsQuality = { count: due, overdue: overdue > 0 };
      }
    }

    // Mijoz javob kutyapti yoki qayta qo'ng'iroq vaqti keldi — qizil. Son
    // rolga qarab serverda: operatorga o'ziniki va mas'ulsiz kutayotganlar,
    // rahbar va menejerga butun korxona (`inboxCounts.badge`).
    const inboxDue = inbox.data?.badge ?? 0;
    if (inboxDue > 0) {
      badges.orderRequests = { count: inboxDue, overdue: true };
    }

    return badges;
  }, [
    opsEnabled,
    ops.data,
    workshop.data,
    logistics.data,
    tasksEnabled,
    tasks.data,
    driverRoute.data,
    myCashEnabled,
    myHandovers.data,
    followUpsEnabled,
    followUps.data,
    qualityStats.data,
    complaintsEnabled,
    complaints.data,
    inbox.data,
    handoverEnabled,
    handovers.data,
    waiverRequestsEnabled,
    waiverRequests.data,
    expenseApproveEnabled,
    pendingExpenses.data,
    moneyEnabled,
    moneyIncoming.data,
    setupEnabled,
    readiness.data,
    role,
    access,
    readyCounts.data,
  ]);
}
