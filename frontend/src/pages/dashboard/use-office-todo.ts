import { useQuery } from '@tanstack/react-query';
import { useNow } from '@/hooks/useNow';
import { useFindingPageLabel } from '@/components/insights/insight-findings';
import { useTranslation } from '@/i18n';
import { formatDurationMinutes } from '@/lib/stage-duration';
import { useManagerAccess } from '@/lib/use-manager-access';
import { useAttendanceToday } from '@/modules/attendance/hooks/useAttendance';
import { useOrderRequestsEnabled } from '@/modules/companies/hooks/useCompanyBranding';
import { useDebtorsSummary } from '@/modules/customers';
import { useExpenseSummary } from '@/modules/expenses';
import { useQualityStats } from '@/modules/follow-ups';
import { useInsightFindings } from '@/modules/insights';
import { logisticsSummary, useLogisticsOps, useWorkshopOverview } from '@/modules/operations';
import { useInboxCounts, useInboxTeam } from '@/modules/order-requests';
import { useIntakeCount, useWarehouseCounts, type Order } from '@/modules/orders';
import { ordersApi } from '@/modules/orders/api/orders.api';
import { useOrderViewCounts } from '@/modules/orders/hooks/useOrders';
import { daysPast } from '@/modules/orders/utils/days-past';
import { ownerCashFacts, usePendingHandovers } from '@/modules/payments';
import { useDisputedPayReceipts, usePayday, useSelfPayouts } from '@/modules/payroll/hooks';
import { useQualityComplaintCounts } from '@/modules/quality-complaints';
import { officeTodo } from './office-todo';

/** Rahbar va menejer: bitta ro'yxat. Pul qatorlari faqat rahbarga (`owner`). */
export function useOfficeTodo(owner: boolean) {
  const { t } = useTranslation();
  const pageLabel = useFindingPageLabel();
  // Ro'yxat bilan bir xil son: bosilganda aynan shuncha buyurtma ochiladi.
  const viewsQ = useOrderViewCounts({ open: 'true' });
  const lateCount = viewsQ.data?.overdue;
  const oldestQ = useQuery({
    queryKey: ['orders', 'oldest-late'],
    queryFn: ordersApi.oldestLate,
    enabled: Boolean(lateCount),
  });
  const leadsOn = useOrderRequestsEnabled();
  const leadsQ = useInboxCounts(leadsOn);
  const leads = leadsQ.data?.badge;
  const team = useInboxTeam(leadsOn && Boolean(leads)).data;
  const tripsQ = useLogisticsOps();
  const { orders: canDispatch } = useManagerAccess();
  const warehouseQ = useWarehouseCounts();
  const qualityQ = useQualityStats();
  const attendanceQ = useAttendanceToday(undefined);
  const complaintsQ = useQualityComplaintCounts();
  const expensesQ = useExpenseSummary(owner);
  const debtorsQ = useDebtorsSummary(owner);
  const intakeQ = useIntakeCount(owner);
  const paydayQ = usePayday(undefined, owner);
  const selfPayoutsQ = useSelfPayouts(owner);
  const handoversQ = usePendingHandovers(owner);
  const receiptsQ = useDisputedPayReceipts(owner);
  const now = useNow();
  const workshopQ = useWorkshopOverview();
  const findingsQ = useInsightFindings('open');
  // Ro'yxat BIRDAN chiqadi: bo'lak-bo'lak kelganda tahlil gapi jonli sondan oldin
  // ko'rinib, keyin yo'qolardi. Xato bergan so'rov kutilmaydi — o'sha soha tushib qoladi.
  const loading = [
    viewsQ, oldestQ, leadsQ, tripsQ, warehouseQ, qualityQ, attendanceQ,
    complaintsQ, expensesQ, debtorsQ, intakeQ, paydayQ, selfPayoutsQ, handoversQ, receiptsQ, workshopQ, findingsQ,
  ].some((q) => q.isLoading);
  const oldest = oldestQ.data;
  const quality = qualityQ.data?.queue;
  const attendance = attendanceQ.data;
  const expenses = expensesQ.data;
  const debtors = debtorsQ.data;
  const payday = paydayQ.data;

  const since = [team?.unassigned, ...(team?.members ?? [])]
    .flatMap((l) => (l?.oldestWaitingSince ? [l.oldestWaitingSince] : []))
    .sort()[0];
  const dueAt = oldest ? lateSince(oldest) : null;
  const result = officeTodo(
    {
      selfPayouts: selfPayoutsQ.data && {
        count: selfPayoutsQ.data.length,
        total: String(selfPayoutsQ.data.reduce((sum, r) => sum + r.amount, 0)),
      },
      unpaid: receiptsQ.data?.filter((r) => r.state === 'not_received').length,
      ...(handoversQ.data ? ownerCashFacts(handoversQ.data, now) : {}),
      payday: payday && { count: payday.overdueCount, total: payday.overdueTotal },
      late:
        lateCount === undefined
          ? undefined
          : { count: lateCount, oldest: oldest && dueAt ? { orderNumber: oldest.orderNumber, days: Math.max(1, daysPast(dueAt)) } : null },
      leads:
        leads === undefined
          ? undefined
          : { count: leads, waited: since ? formatDurationMinutes(minutesFrom(since), t) : null },
      workshop: workshopQ.data?.lines.reduce((n, l) => n + l.signals, 0),
      logistics: tripsQ.data && { ...logisticsSummary(tripsQ.data), watching: !canDispatch },
      absent: attendance?.enabled
        ? {
            count: attendance.summary.absent,
            names: attendance.rows.filter((r) => r.state === 'absent').map((r) => r.fullName).slice(0, 3),
          }
        : undefined,
      complaints: complaintsQ.data?.open,
      expenses: expenses && { count: expenses.pendingCount, total: String(expenses.pendingAmount) },
      debtors: debtors && { count: debtors.overdueCount, total: String(debtors.overdueAmount) },
      intake: intakeQ.data?.count,
      warehouse: warehouseQ.data?.overdue,
      quality: quality && quality.overdue + quality.today,
      findings: findingsQ.data,
    },
    t,
    pageLabel,
  );
  return { ...(loading ? { rows: [], clear: null } : result), attendance, loading };
}

/** Serverdagi `effectiveDeadlineSql`: tayyor bo'lguncha ikki muddatning erta kelgani, keyin yetkazish. */
function lateSince(o: Order): string | null {
  const delivery = o.deliveryWindowEnd ?? o.deliveryScheduledAt ?? null;
  const dates = [o.readyAt ? null : o.promisedAt, delivery].filter((d): d is string => Boolean(d));
  return dates.sort((a, b) => Date.parse(a) - Date.parse(b))[0] ?? null;
}

const minutesFrom = (iso: string) => Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 60_000));
