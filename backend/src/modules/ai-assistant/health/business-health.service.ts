import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { UserRole } from '../../../common/enums';
import { TenantContext } from '../../../common/context/tenant.context';
import {
  resolveHealthRules,
  type HealthRules,
} from '../../../common/settings/health-rules';
import {
  type CompanyTimingRules,
  resolveAllTimings,
} from '../../../common/settings/timing-rules';
import { OrderQueryService } from '../../orders/order-query.service';
import { PayrollService } from '../../payroll/payroll.service';
import { AttendanceService } from '../../attendance/attendance.service';
import { plateText } from '../../driver-tracking/vehicle-notifier.service';
import {
  SERVICE_MIN_BASE,
  judgeLapsedCustomers,
  judgeServiceTrends,
  lapsedByRhythm,
} from './customer-health-rules';
import { inboxWaitingSql } from '../../order-requests/request-inbox';
import {
  LEAD_RESPONSE_WINDOW_DAYS,
  LEAD_WINDOW_DAYS,
  MISSED_CALLBACK_WINDOW_DAYS,
  judgeLeadConversion,
  judgeLeadResponse,
  judgeLossReason,
  judgeMissedCallbacks,
  type LossReasonMetrics,
} from './lead-health-rules';
import { loadCustomerHistories } from './customer-history.query';
import {
  DRIVER_LATE_GRACE_MINUTES,
  STAFF_WINDOW_DAYS,
  judgeAttendance,
  judgeDriverPunctuality,
  judgeProductivity,
  judgeVehicleViolations,
  type VehicleViolationRow,
} from './staff-health-rules';
import { businessDateKey } from '../../../common/utils/business-time.util';
import { businessDayEdge } from '../../../common/utils/date-range.util';
import { expenseCategoryLabelUz } from '../../notifications/notification-actor';
import { BusinessStatsService } from '../analytics/business-stats.service';
import {
  season,
  yearAgo,
  YEAR_SHIFT_DAYS,
  type Season,
} from '../analytics/seasonality';
import {
  judgeExpenseGrowth,
  judgeLaborShare,
  judgeNetResult,
  judgePayrollOverdue,
  moneyWindows,
  perPeriod,
  type MoneyPeriod,
  type MoneyWindow,
  type MoneyWindows,
} from './money-health-rules';
import {
  HEALTH_AREAS_BY_ROLE,
  HEALTH_WINDOW_DAYS,
  type HealthArea,
  type HealthFinding,
  judgeCancellations,
  judgeCashShortage,
  judgeCustomerQueues,
  judgeDebt,
  judgeLateCompletion,
  judgeLosses,
  judgeLowRatings,
  judgeOverdueOpen,
  judgePendingMoney,
  judgeReadyIdle,
  judgeRevenue,
  judgeRewash,
  judgeSalesTrend,
  judgeStaffCash,
  judgeStuckStages,
  sortFindings,
} from './business-health-rules';

export type BusinessHealthReport = {
  findings: HealthFinding[];
  checkedAreas: HealthArea[];
  /** Ishlamay qolgan tekshiruvlar — javobda «tekshirilmadi» deyilsin. */
  failedChecks: string[];
};

type Check = {
  id: string;
  area: HealthArea;
  run: () => Promise<HealthFinding | null>;
};

/**
 * Biznes salomatligi tekshiruvlari — faqat O‘QISH, joriy korxona doirasida.
 *
 * SQL bu yerda, HUKM `business-health-rules.ts` da. Har tekshiruv
 * mustaqil: bittasi yiqilsa qolgani ishlaydi va yiqilgani hisobotda
 * «tekshirilmadi» deb aytiladi (aks holda model uni «muammo yo‘q» deb
 * o‘qirdi).
 */
/** Murojaat hisobi doirasi — «Natijalar» bilan bir: reja, soxta, birlashtirilgan, «boshqa masala» yo'q. */
const LEAD_SCOPE = `r.company_id = $1 AND r.source <> 'outreach'
    AND r.status NOT IN ('fake', 'merged', 'not_order') AND NOT (r.status = 'cancelled' AND r.decline_reason IS NOT DISTINCT FROM 'mistake')`;

@Injectable()
export class BusinessHealthService {
  private readonly logger = new Logger(BusinessHealthService.name);

  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly orderQuery: OrderQueryService,
    private readonly payroll: PayrollService,
    private readonly stats: BusinessStatsService,
    private readonly attendance: AttendanceService,
  ) {}

  /**
   * Pul davrlari (ish haqi, chiqim, sof natija) — uchala tekshiruv BITTA
   * hisobni ulashadi. Davrlar TUGAGAN kunlardan, ya'ni kun ichida
   * o'zgarmaydi: hisoblangan ish haqi og'ir (`computeEmployeePay`), soatlik
   * tahlilda har safar qayta hisoblash keraksiz yuk bo'lardi.
   */
  private readonly moneyCache = new Map<
    string,
    { at: number; value: Promise<MoneyData> }
  >();

  async run(role: UserRole): Promise<BusinessHealthReport> {
    const companyId = TenantContext.getCompanyId();
    if (!companyId) throw new Error('Korxona konteksti yo‘q');
    const areas = HEALTH_AREAS_BY_ROLE[role] ?? [];
    const rules = await this.rules(companyId);
    const checks = this.checks(companyId, rules).filter((c) =>
      areas.includes(c.area),
    );

    const settled = await Promise.allSettled(checks.map((c) => c.run()));
    const findings: HealthFinding[] = [];
    const failedChecks: string[] = [];
    settled.forEach((r, i) => {
      if (r.status === 'fulfilled') {
        if (r.value) findings.push(r.value);
      } else {
        failedChecks.push(checks[i].id);
        this.logger.warn(
          `Salomatlik tekshiruvi «${checks[i].id}» xato: ${String(r.reason)}`,
        );
      }
    });
    return {
      findings: sortFindings(findings),
      checkedAreas: areas,
      failedChecks,
    };
  }

  private checks(c: string, rules: HealthRules): Check[] {
    const money = () => this.moneyData(c);
    return [
      { id: 'stuck_stage', area: 'workshop', run: () => this.stuckStages(c) },
      { id: 'overdue_open', area: 'workshop', run: () => this.overdueOpen(c) },
      {
        id: 'late_completion',
        area: 'workshop',
        run: () => this.lateCompletion(c, rules),
      },
      { id: 'ready_idle', area: 'workshop', run: () => this.readyIdle(c) },
      { id: 'rewash', area: 'quality', run: () => this.rewash(c, rules) },
      { id: 'low_ratings', area: 'quality', run: () => this.lowRatings(c) },
      {
        id: 'sales_trend',
        area: 'sales',
        run: () => this.salesTrend(c, rules),
      },
      {
        id: 'cancellations',
        area: 'sales',
        run: () => this.cancellations(c, rules),
      },
      { id: 'revenue_trend', area: 'money', run: () => this.revenue(c, rules) },
      { id: 'cash_shortage', area: 'money', run: () => this.cashShortage(c) },
      { id: 'staff_cash', area: 'money', run: () => this.staffCash(c) },
      { id: 'debt', area: 'money', run: () => this.debt(c, rules) },
      { id: 'pending_money', area: 'money', run: () => this.pendingMoney(c) },
      {
        id: 'payroll_overdue',
        area: 'money',
        run: () => this.payrollOverdue(),
      },
      {
        id: 'labor_share',
        area: 'money',
        run: async () => {
          const m = await money();
          return judgeLaborShare(
            m.cur,
            m.base,
            m.windows,
            rules.laborShareRisePp,
          );
        },
      },
      {
        id: 'expense_growth',
        area: 'money',
        run: async () => {
          const m = await money();
          return judgeExpenseGrowth(
            m.cur,
            m.base,
            m.windows,
            expenseCategoryLabelUz,
            rules.expenseGrowthPct,
          );
        },
      },
      {
        id: 'net_result',
        area: 'money',
        run: async () => {
          const m = await money();
          return judgeNetResult(
            m.cur,
            m.base,
            m.windows,
            m.season,
            rules.netResultDropPct,
          );
        },
      },
      { id: 'losses', area: 'losses', run: () => this.losses(c) },
      {
        id: 'lapsed_customers',
        area: 'customers',
        run: () => this.lapsedCustomers(c),
      },
      { id: 'service_trends', area: 'sales', run: () => this.serviceTrends(c) },
      { id: 'attendance', area: 'staff', run: () => this.attendanceCheck(c) },
      { id: 'productivity', area: 'staff', run: () => this.productivity(c) },
      {
        id: 'driver_punctuality',
        area: 'staff',
        run: () => this.driverPunctuality(c, rules),
      },
      {
        id: 'vehicle_violations',
        area: 'staff',
        run: () => this.vehicleViolations(c),
      },
      {
        id: 'customer_queues',
        area: 'customers',
        run: () => this.customerQueues(c),
      },
      {
        id: 'lead_conversion',
        area: 'customers',
        run: () => this.leadConversion(c),
      },
      {
        id: 'lead_response',
        area: 'customers',
        run: () => this.leadResponse(c),
      },
      {
        id: 'missed_callbacks',
        area: 'customers',
        run: () => this.missedCallbacks(c),
      },
      { id: 'loss_reason', area: 'customers', run: () => this.lossReason(c) },
    ];
  }

  /** Korxona sozlagan chegaralar (`companies.health_rules`); yo'q — default. */
  private async rules(companyId: string): Promise<HealthRules> {
    const row = await this.one<{ health_rules: unknown } | undefined>(
      `SELECT health_rules FROM companies WHERE id = $1`,
      [companyId],
    );
    return resolveHealthRules(row?.health_rules);
  }

  private async one<T>(sql: string, params: unknown[]): Promise<T> {
    const rows: T[] = await this.db.query(sql, params);
    return rows[0];
  }

  private bool(v: unknown): boolean {
    return v === true || v === 't' || v === 'true';
  }

  private n(v: unknown): number {
    const x = Number(v);
    return Number.isFinite(x) ? x : 0;
  }

  // Joriy oyna: [now − W, now), oldingisi: [now − 2W, now − W).
  private readonly W = `make_interval(days => ${HEALTH_WINDOW_DAYS})`;

  // ─── Sex ──────────────────────────────────────────────────────────────────

  private async stuckStages(c: string) {
    const company = await this.one<{ timing_rules: CompanyTimingRules | null }>(
      `SELECT timing_rules FROM companies WHERE id = $1`,
      [c],
    );
    const dryingHours = resolveAllTimings(
      company?.timing_rules ?? null,
    ).drying_hours;

    // Bosqichga kirgan payt va me'yor (soat). Quritish vaqti «yuvilgan»
    // bosqichiga qo'shiladi — quriyotgan buyum tiqilgan emas.
    const rows: Array<{ stage: string; count: string; oldest: string }> =
      await this.db.query(
        `SELECT stage, COUNT(*) AS count,
              MAX(EXTRACT(EPOCH FROM (now() - since)) / 3600) AS oldest
         FROM (
           SELECT i.item_status::text AS stage,
                  CASE i.item_status
                    WHEN 'pending_intake' THEN COALESCE(o.return_handed_at, o.picked_up_at)
                    WHEN 'queued' THEN i.queued_at
                    WHEN 'washing' THEN i.washing_started_at
                    WHEN 'washed' THEN COALESCE(i.dry_ready_at, i.washed_at + make_interval(hours => $2::int))
                    WHEN 'packaging' THEN i.packaging_started_at
                    WHEN 'pending_storage' THEN i.packaged_at
                  END AS since,
                  CASE i.item_status
                    WHEN 'pending_intake' THEN 6
                    WHEN 'washing' THEN 12
                    WHEN 'packaging' THEN 12
                    ELSE 24
                  END AS limit_h
             FROM order_items i
             JOIN orders o ON o.id = i.order_id
            WHERE i.company_id = $1
              AND o.fulfillment_mode = 'workshop'
              AND o.status <> 'cancelled'
              AND i.item_status IN ('pending_intake','queued','washing','washed','packaging','pending_storage')
         ) s
        WHERE since IS NOT NULL AND since < now() - make_interval(hours => limit_h)
        GROUP BY stage`,
        [c, dryingHours],
      );
    return judgeStuckStages(
      rows.map((r) => ({
        stage: r.stage,
        count: this.n(r.count),
        oldestHours: this.n(r.oldest),
      })),
    );
  }

  private async overdueOpen(c: string) {
    // «Kechikkan» ta'rifi ro'yxat va sonlar bilan BIR XIL (`effectiveDeadlineSql`).
    const deadline = this.orderQuery.effectiveDeadlineSql('o');
    const r = await this.one<Record<string, string>>(
      `SELECT COUNT(*) FILTER (WHERE d < now()) AS overdue,
              COUNT(*) AS total,
              MAX(EXTRACT(EPOCH FROM (now() - d)) / 3600) FILTER (WHERE d < now()) AS oldest
         FROM (SELECT ${deadline} AS d FROM orders o
                WHERE o.company_id = $1 AND o.status NOT IN ('completed','cancelled')) x
        WHERE d IS NOT NULL`,
      [c],
    );
    return judgeOverdueOpen({
      overdue: this.n(r?.overdue),
      openWithPromise: this.n(r?.total),
      oldestHours: this.n(r?.oldest),
    });
  }

  private async lateCompletion(c: string, rules: HealthRules) {
    const r = await this.one<Record<string, string>>(
      `SELECT COUNT(*) FILTER (WHERE completed_at >= now() - ${this.W}) AS completed,
              COUNT(*) FILTER (WHERE completed_at >= now() - ${this.W} AND COALESCE(ready_at, completed_at) > promised_at) AS late,
              COUNT(*) FILTER (WHERE completed_at < now() - ${this.W}) AS prev_completed,
              COUNT(*) FILTER (WHERE completed_at < now() - ${this.W} AND COALESCE(ready_at, completed_at) > promised_at) AS prev_late
         FROM orders
        WHERE company_id = $1 AND status = 'completed' AND fulfillment_mode = 'workshop'
          AND promised_at IS NOT NULL AND completed_at >= now() - 2 * ${this.W}`,
      [c],
    );
    return judgeLateCompletion(
      {
        completed: this.n(r?.completed),
        late: this.n(r?.late),
        prevCompleted: this.n(r?.prev_completed),
        prevLate: this.n(r?.prev_late),
      },
      rules.latePct,
    );
  }

  private async readyIdle(c: string) {
    const r = await this.one<Record<string, string>>(
      `SELECT COUNT(*) AS count, MAX(EXTRACT(EPOCH FROM (now() - ready)) / 3600) AS oldest
         FROM (SELECT o.id, MAX(i.packaged_at) AS ready
                 FROM orders o JOIN order_items i ON i.order_id = o.id
                WHERE o.company_id = $1 AND o.status = 'packaged'
                  AND o.delivery_scheduled_at IS NULL AND o.stored_at IS NULL
                GROUP BY o.id) x
        WHERE ready < now() - interval '3 days'`,
      [c],
    );
    return judgeReadyIdle({
      count: this.n(r?.count),
      oldestHours: this.n(r?.oldest),
    });
  }

  // ─── Sifat ────────────────────────────────────────────────────────────────

  private async rewash(c: string, rules: HealthRules) {
    const r = await this.one<Record<string, string>>(
      `SELECT COUNT(*) FILTER (WHERE washed_at >= now() - ${this.W}) AS washed,
              COUNT(*) FILTER (WHERE washed_at >= now() - ${this.W} AND is_rewash) AS rewash,
              COUNT(*) FILTER (WHERE washed_at < now() - ${this.W}) AS prev_washed,
              COUNT(*) FILTER (WHERE washed_at < now() - ${this.W} AND is_rewash) AS prev_rewash
         FROM order_items
        WHERE company_id = $1 AND washed_at >= now() - 2 * ${this.W}
          AND item_status NOT IN ('cancelled','lost')`,
      [c],
    );
    const workers: Array<Record<string, string>> = await this.db.query(
      `SELECT u.full_name AS name, COUNT(*) AS washed, COUNT(*) FILTER (WHERE i.is_rewash) AS rewash
         FROM order_items i JOIN users u ON u.id = i.worker_id
        WHERE i.company_id = $1 AND i.washed_at >= now() - ${this.W}
          AND i.item_status NOT IN ('cancelled','lost')
        GROUP BY u.id, u.full_name`,
      [c],
    );
    return judgeRewash(
      {
        washed: this.n(r?.washed),
        rewash: this.n(r?.rewash),
        prevWashed: this.n(r?.prev_washed),
        prevRewash: this.n(r?.prev_rewash),
        workers: workers.map((w) => ({
          name: w.name,
          washed: this.n(w.washed),
          rewash: this.n(w.rewash),
        })),
      },
      rules.rewashPct,
    );
  }

  private async lowRatings(c: string) {
    const r = await this.one<Record<string, string>>(
      `SELECT
         (SELECT COUNT(*) FROM orders WHERE company_id = $1 AND customer_rating IS NOT NULL
             AND completed_at >= now() - ${this.W}) AS rated,
         (SELECT COUNT(*) FROM orders WHERE company_id = $1 AND customer_rating <= 3
             AND completed_at >= now() - ${this.W}) AS low,
         (SELECT COUNT(*) FROM orders WHERE company_id = $1 AND customer_rating <= 3
             AND completed_at >= now() - 2 * ${this.W} AND completed_at < now() - ${this.W}) AS prev_low,
         (SELECT COUNT(*) FROM customer_follow_ups WHERE company_id = $1 AND has_complaint
             AND completed_at >= now() - ${this.W}) AS complaints`,
      [c],
    );
    return judgeLowRatings({
      rated: this.n(r?.rated),
      low: this.n(r?.low),
      prevLow: this.n(r?.prev_low),
      complaints: this.n(r?.complaints),
    });
  }

  // ─── Savdo ────────────────────────────────────────────────────────────────

  private async salesTrend(c: string, rules: HealthRules) {
    // O'tgan yilning SHU ikki davri (364 kun oldin) — mavsum
    // (`analytics/seasonality.ts`). `first_at` — korxona o'shanda ishlaganmi.
    const Y = `make_interval(days => ${YEAR_SHIFT_DAYS})`;
    const r = await this.one<Record<string, string>>(
      `SELECT COUNT(*) FILTER (WHERE created_at >= now() - ${this.W}) AS cur,
              COUNT(*) FILTER (WHERE created_at >= now() - 2 * ${this.W}
                                 AND created_at < now() - ${this.W}) AS prev,
              COUNT(*) FILTER (WHERE created_at >= now() - ${Y} - ${this.W}
                                 AND created_at < now() - ${Y}) AS ly_cur,
              COUNT(*) FILTER (WHERE created_at >= now() - ${Y} - 2 * ${this.W}
                                 AND created_at < now() - ${Y} - ${this.W}) AS ly_prev,
              MIN(created_at) <= now() - ${Y} - 2 * ${this.W} AS has_year
         FROM orders WHERE company_id = $1`,
      [c],
    );
    const m = { orders: this.n(r?.cur), prevOrders: this.n(r?.prev) };
    return judgeSalesTrend(
      m,
      rules.salesDropPct,
      season({
        cur: m.orders,
        prev: m.prevOrders,
        lyCur: this.n(r?.ly_cur),
        lyPrev: this.n(r?.ly_prev),
        hasYear: this.bool(r?.has_year),
      }),
    );
  }

  private async cancellations(c: string, rules: HealthRules) {
    const r = await this.one<Record<string, string>>(
      `SELECT
         COUNT(*) FILTER (WHERE created_at >= now() - ${this.W}) AS created,
         COUNT(*) FILTER (WHERE created_at < now() - ${this.W}) AS prev_created,
         COUNT(*) FILTER (WHERE created_at >= now() - ${this.W} AND status = 'cancelled') AS cancelled,
         COUNT(*) FILTER (WHERE created_at < now() - ${this.W} AND status = 'cancelled') AS prev_cancelled,
         MODE() WITHIN GROUP (ORDER BY cancel_reason_category::text)
           FILTER (WHERE created_at >= now() - ${this.W} AND status = 'cancelled') AS top_reason
         FROM orders WHERE company_id = $1 AND created_at >= now() - 2 * ${this.W}`,
      [c],
    );
    return judgeCancellations(
      {
        created: this.n(r?.created),
        prevCreated: this.n(r?.prev_created),
        cancelled: this.n(r?.cancelled),
        prevCancelled: this.n(r?.prev_cancelled),
        topReason: r?.top_reason ?? null,
      },
      rules.cancelPct,
    );
  }

  // ─── Pul ──────────────────────────────────────────────────────────────────

  private async revenue(c: string, rules: HealthRules) {
    const Y = `make_interval(days => ${YEAR_SHIFT_DAYS})`;
    const r = await this.one<Record<string, string>>(
      `SELECT COALESCE(SUM(amount) FILTER (WHERE created_at >= now() - ${this.W}), 0) AS cur,
              COALESCE(SUM(amount) FILTER (WHERE created_at >= now() - 2 * ${this.W}
                                             AND created_at < now() - ${this.W}), 0) AS prev,
              COALESCE(SUM(amount) FILTER (WHERE created_at >= now() - ${Y} - ${this.W}
                                             AND created_at < now() - ${Y}), 0) AS ly_cur,
              COALESCE(SUM(amount) FILTER (WHERE created_at >= now() - ${Y} - 2 * ${this.W}
                                             AND created_at < now() - ${Y} - ${this.W}), 0) AS ly_prev,
              MIN(created_at) <= now() - ${Y} - 2 * ${this.W} AS has_year
         FROM payments WHERE company_id = $1 AND status = 'completed'`,
      [c],
    );
    const m = { revenue: this.n(r?.cur), prevRevenue: this.n(r?.prev) };
    return judgeRevenue(
      m,
      rules.revenueDropPct,
      // Pulda «kichik namuna» chegarasi yo'q — o'tgan yil tushum bo'lsa yetadi.
      season(
        {
          cur: m.revenue,
          prev: m.prevRevenue,
          lyCur: this.n(r?.ly_cur),
          lyPrev: this.n(r?.ly_prev),
          hasYear: this.bool(r?.has_year),
        },
        1,
      ),
    );
  }

  private async cashShortage(c: string) {
    const rows: Array<Record<string, string>> = await this.db.query(
      `SELECT COALESCE(u.full_name, '—') AS name, COUNT(*) AS days, SUM(-r.difference) AS amount
         FROM cash_close_records r LEFT JOIN users u ON u.id = r.closed_by_id
        WHERE r.company_id = $1 AND r.closed_at IS NOT NULL AND r.difference < 0
          AND r.business_date >= (now() AT TIME ZONE 'Asia/Tashkent')::date - ${HEALTH_WINDOW_DAYS}
        GROUP BY u.id, u.full_name
        ORDER BY days DESC, amount DESC`,
      [c],
    );
    const byPerson = rows.map((r) => ({
      name: r.name,
      days: this.n(r.days),
      amount: this.n(r.amount),
    }));
    return judgeCashShortage({
      days: byPerson.reduce((s, p) => s + p.days, 0),
      amount: byPerson.reduce((s, p) => s + p.amount, 0),
      byPerson,
    });
  }

  private async staffCash(c: string) {
    // Xodim yig'gan, kassir hali tasdiqlamagan pul (`status = pending`).
    const rows: Array<Record<string, string>> = await this.db.query(
      `SELECT u.full_name AS name, COUNT(*) AS count, SUM(p.amount) AS amount,
              MAX(EXTRACT(EPOCH FROM (now() - p.created_at)) / 3600) AS oldest
         FROM payments p JOIN users u ON u.id = p.collected_by_id
        WHERE p.company_id = $1 AND p.status = 'pending'
          AND p.created_at < now() - interval '24 hours'
        GROUP BY u.id, u.full_name
        ORDER BY amount DESC`,
      [c],
    );
    const byPerson = rows.map((r) => ({
      name: r.name,
      amount: this.n(r.amount),
      oldestHours: this.n(r.oldest),
    }));
    return judgeStaffCash({
      count: rows.reduce((s, r) => s + this.n(r.count), 0),
      amount: byPerson.reduce((s, p) => s + p.amount, 0),
      byPerson,
    });
  }

  private async debt(c: string, rules: HealthRules) {
    const r = await this.one<Record<string, string>>(
      `SELECT COALESCE(SUM(rest), 0) AS total,
              COALESCE(SUM(rest) FILTER (WHERE completed_at < now() - ${this.W}), 0) AS overdue,
              COUNT(DISTINCT customer_id) AS debtors
         FROM (SELECT customer_id, completed_at,
                      total_amount - paid_amount - waived_amount AS rest
                 FROM orders WHERE company_id = $1 AND status = 'completed') x
        WHERE rest > 0`,
      [c],
    );
    return judgeDebt(
      {
        total: this.n(r?.total),
        overdue: this.n(r?.overdue),
        debtors: this.n(r?.debtors),
      },
      rules.oldDebtPct,
    );
  }

  private async pendingMoney(c: string) {
    const q = (table: string) =>
      this.one<Record<string, string>>(
        `SELECT COUNT(*) AS count, COALESCE(SUM(amount), 0) AS amount,
                MAX(EXTRACT(EPOCH FROM (now() - created_at)) / 3600) AS oldest
           FROM ${table}
          WHERE company_id = $1 AND status = 'pending' AND created_at < now() - interval '1 day'`,
        [c],
      );
    const [expenses, waivers, transfers] = await Promise.all([
      q('expenses'),
      q('waiver_requests'),
      q('money_transfers'),
    ]);
    const toMetrics = (r?: Record<string, string>) => ({
      count: this.n(r?.count),
      amount: this.n(r?.amount),
      oldestHours: this.n(r?.oldest),
    });
    // Uch navbat bitta topilma bo'lib ketmaydi — eng og'iri qaytariladi,
    // qolganlari uning dalillariga qo'shiladi.
    const found = [
      judgePendingMoney('expenses', toMetrics(expenses)),
      judgePendingMoney('waivers', toMetrics(waivers)),
      judgePendingMoney('transfers', toMetrics(transfers)),
    ].filter((f): f is HealthFinding => !!f);
    if (found.length === 0) return null;
    const [first, ...rest] = sortFindings(found);
    return {
      ...first,
      id: 'pending_money',
      title: [first.title, ...rest.map((f) => f.title)].join('; '),
      facts: [...first.facts, ...rest.flatMap((f) => f.facts)],
      action: [first.action, ...rest.map((f) => f.action)].join(' '),
    };
  }

  // ─── Yo‘qotishlar va mijozlar ─────────────────────────────────────────────

  private async losses(c: string) {
    const r = await this.one<Record<string, string>>(
      `SELECT COUNT(*) AS open,
              COUNT(*) FILTER (WHERE due_at IS NOT NULL AND due_at < now()) AS overdue,
              MAX(EXTRACT(EPOCH FROM (now() - opened_at)) / 3600) AS oldest
         FROM order_item_loss_cases WHERE company_id = $1 AND status = 'open'`,
      [c],
    );
    return judgeLosses({
      open: this.n(r?.open),
      overdue: this.n(r?.overdue),
      oldestHours: this.n(r?.oldest),
    });
  }

  // ─── Murojaatlar (lead) ───────────────────────────────────────────
  // Ta'riflar «Natijalar» (`ReportsService.getLeadResults`) bilan bir xil:
  // reja, soxta va birlashtirilgan murojaat sanalmaydi.

  private async leadConversion(c: string) {
    const r = await this.one<Record<string, string>>(
      `SELECT
         COUNT(*) FILTER (WHERE r.created_at >= now() - make_interval(days => $2)) AS closed,
         COUNT(*) FILTER (WHERE r.created_at >= now() - make_interval(days => $2)
                            AND r.status = 'converted') AS converted,
         COUNT(*) FILTER (WHERE r.created_at < now() - make_interval(days => $2)) AS prev_closed,
         COUNT(*) FILTER (WHERE r.created_at < now() - make_interval(days => $2)
                            AND r.status = 'converted') AS prev_converted
         FROM customer_order_requests r
        WHERE ${LEAD_SCOPE} AND r.status <> 'pending'
          AND r.created_at >= now() - make_interval(days => $2 * 2)`,
      [c, LEAD_WINDOW_DAYS],
    );
    return judgeLeadConversion({
      closed: this.n(r?.closed),
      converted: this.n(r?.converted),
      prevClosed: this.n(r?.prev_closed),
      prevConverted: this.n(r?.prev_converted),
    });
  }

  private async leadResponse(c: string) {
    const r = await this.one<Record<string, string | null>>(
      `SELECT
         COUNT(*) FILTER (WHERE r.created_at >= now() - make_interval(days => $2)) AS samples,
         percentile_cont(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM (r.first_contact_at - r.created_at::timestamptz)) / 60)
           FILTER (WHERE r.created_at >= now() - make_interval(days => $2)) AS median,
         COUNT(*) FILTER (WHERE r.created_at < now() - make_interval(days => $2)) AS prev_samples,
         percentile_cont(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM (r.first_contact_at - r.created_at::timestamptz)) / 60)
           FILTER (WHERE r.created_at < now() - make_interval(days => $2)) AS prev_median
         FROM customer_order_requests r
        WHERE ${LEAD_SCOPE} AND r.source <> 'call'
          AND r.first_contact_at IS NOT NULL
          AND r.created_at >= now() - make_interval(days => $2 * 2)`,
      [c, LEAD_RESPONSE_WINDOW_DAYS],
    );
    return judgeLeadResponse({
      samples: this.n(r?.samples),
      medianMin: r?.median == null ? null : Number(r.median),
      prevSamples: this.n(r?.prev_samples),
      prevMedianMin: r?.prev_median == null ? null : Number(r.prev_median),
    });
  }

  /** «Natijalar» dagi «O'tkazib yuborilgan qo'ng'iroq» bilan bir ta'rif. */
  private async missedCallbacks(c: string) {
    const rows: { name: string | null; n: string }[] = await this.db.query(
      `SELECT u.full_name AS name, COUNT(*) AS n
         FROM customer_order_requests r
         LEFT JOIN users u ON u.id = COALESCE(r.owner_id, r.handled_by_id)
        WHERE r.company_id = $1 AND r.status <> 'merged'
          AND r.callback_at BETWEEN now() - make_interval(days => $2) AND now() - interval '1 hour'
          AND COALESCE(r.handled_at, '-infinity'::timestamptz) NOT BETWEEN r.callback_at - interval '1 minute'
              AND r.callback_at + interval '1 hour'
          AND NOT EXISTS (SELECT 1 FROM instagram_messages im
                           WHERE im.request_id = r.id AND im.direction = 'out' AND NOT im.by_ai
                             AND im.sent_at BETWEEN r.callback_at AND r.callback_at + interval '1 hour')
          AND NOT EXISTS (SELECT 1 FROM telegram_chat_messages tm
                           WHERE tm.request_id = r.id AND tm.direction = 'out' AND NOT tm.by_ai
                             AND tm.sent_at BETWEEN r.callback_at AND r.callback_at + interval '1 hour')
        GROUP BY u.full_name
        ORDER BY n DESC`,
      [c, MISSED_CALLBACK_WINDOW_DAYS],
    );
    return judgeMissedCallbacks({
      total: rows.reduce((a, x) => a + this.n(x.n), 0),
      byPerson: rows
        .filter((x) => x.name)
        .map((x) => ({ name: x.name!.trim(), count: this.n(x.n) })),
    });
  }

  private async lossReason(c: string) {
    const rows: { reason: string; cur: string; prev: string }[] = await this.db.query(
      `SELECT r.decline_reason AS reason,
              COUNT(*) FILTER (WHERE r.created_at >= now() - make_interval(days => $2)) AS cur,
              COUNT(*) FILTER (WHERE r.created_at < now() - make_interval(days => $2)) AS prev
         FROM customer_order_requests r
        WHERE ${LEAD_SCOPE} AND r.status IN ('declined', 'cancelled') AND r.decline_reason IS NOT NULL
          AND r.created_at >= now() - make_interval(days => $2 * 2)
        GROUP BY r.decline_reason`,
      [c, LEAD_WINDOW_DAYS],
    );
    const lost = rows.reduce((a, x) => a + this.n(x.cur), 0);
    const top = [...rows].sort((a, b) => this.n(b.cur) - this.n(a.cur))[0];
    return judgeLossReason(
      top
        ? {
            reason: top.reason as LossReasonMetrics['reason'],
            count: this.n(top.cur),
            prevCount: this.n(top.prev),
            lost,
          }
        : null,
    );
  }

  private async customerQueues(c: string) {
    // Faqat HAQIQATAN javob kutayotgan murojaatlar — «Murojaatlar → Javob
    // kutmoqda» bilan BIR qoida (`inboxWaitingSql`): AI gaplashayotgani,
    // operator ishlayotgani va kelajakdagi qayta qo'ng'iroq sanalmaydi
    // (2026-11-21; ilgari 2 soatdan eski HAR ochiq murojaat «botdan kelgan
    // so'rovga qo'ng'iroq qilinmagan» deb sanalardi).
    const r = await this.one<Record<string, string>>(
      `SELECT
         (SELECT COUNT(*) FROM customer_order_requests r
           WHERE r.company_id = $1
             AND ${inboxWaitingSql('r')} < now() - interval '2 hours') AS requests,
         (SELECT MAX(EXTRACT(EPOCH FROM (now() - ${inboxWaitingSql('r')})) / 3600)
            FROM customer_order_requests r
           WHERE r.company_id = $1 AND r.status = 'pending') AS oldest,
         (SELECT COUNT(*) FROM customer_follow_ups
           WHERE company_id = $1 AND kind = 'quality' AND status = 'pending'
             AND scheduled_at < now() - interval '1 day') AS quality`,
      [c],
    );
    return judgeCustomerQueues({
      requests: this.n(r?.requests),
      requestsOldestHours: this.n(r?.oldest),
      qualityCalls: this.n(r?.quality),
    });
  }

  // ─── Pul: maosh ritmida ────────────────────────────────────────────────

  /** «Maosh berish» sahifasidagi «kechikkan» bilan AYNAN bir manba. */
  private async payrollOverdue() {
    const day = await this.payroll.getPayday();
    return judgePayrollOverdue(
      day.rows
        .filter((r) => r.overdue)
        .map((r) => ({
          name: r.workerName,
          payable: this.n(r.payable),
          missedDay: r.missedDay ?? null,
          missedCount: r.missedCount ?? 0,
        })),
      day.date,
    );
  }

  private moneyData(companyId: string): Promise<MoneyData> {
    const key = `${companyId}:${businessDateKey(new Date())}`;
    const hit = this.moneyCache.get(key);
    if (hit && Date.now() - hit.at < MONEY_CACHE_MS) return hit.value;
    // Kechagi kalitlar — keraksiz (kesh kun bo'yicha).
    for (const [k, v] of this.moneyCache) {
      if (Date.now() - v.at >= MONEY_CACHE_MS) this.moneyCache.delete(k);
    }
    const value = this.loadMoney(companyId);
    // Xato keshda qolmasin — keyingi tahlil qayta urinsin.
    value.catch(() => this.moneyCache.delete(key));
    this.moneyCache.set(key, { at: Date.now(), value });
    return value;
  }

  private async loadMoney(companyId: string): Promise<MoneyData> {
    const settings = await this.payroll.getSettings();
    const windows = moneyWindows(
      settings.workPayoutRhythm,
      businessDateKey(new Date()),
    );
    const [cur, base, ly] = await Promise.all([
      this.moneyPeriod(companyId, windows.current),
      this.moneyPeriod(companyId, windows.previous),
      this.lastYearRevenue(companyId, windows),
    ]);
    const basePer = perPeriod(base, windows.previousSpan);
    return {
      windows,
      cur,
      base: basePer,
      season: season(
        {
          cur: cur.revenue,
          prev: basePer.revenue,
          lyCur: ly.cur,
          lyPrev: ly.prev / windows.previousSpan,
          hasYear: ly.hasYear,
        },
        1,
      ),
    };
  }

  /**
   * O'tgan yilning SHU davrlari tushumi (364 kun oldin) — kunlik jadvalsiz:
   * u 400 kungacha to'ldiriladi, bu yerga ~425 kun kerak. Ta'rif
   * `business_day_stats` bilan bir xil (yakunlangan, `COALESCE(confirmed_at,
   * created_at)`).
   */
  private async lastYearRevenue(companyId: string, w: MoneyWindows) {
    const edge = (day: string, e: 'start' | 'end') => {
      const d = businessDayEdge(yearAgo(day), e);
      if (!d) throw new Error('Davr noto‘g‘ri');
      return d;
    };
    const r = await this.one<Record<string, unknown> | undefined>(
      `SELECT
         COALESCE(SUM(amount) FILTER (WHERE COALESCE(confirmed_at, created_at) BETWEEN $2 AND $3), 0) AS cur,
         COALESCE(SUM(amount) FILTER (WHERE COALESCE(confirmed_at, created_at) BETWEEN $4 AND $5), 0) AS prev,
         MIN(created_at) <= $4 AS has_year
         FROM payments WHERE company_id = $1 AND status = 'completed'`,
      [
        companyId,
        edge(w.current.from, 'start'),
        edge(w.current.to, 'end'),
        edge(w.previous.from, 'start'),
        edge(w.previous.to, 'end'),
      ],
    );
    return {
      cur: this.n(r?.cur),
      prev: this.n(r?.prev),
      hasYear: this.bool(r?.has_year),
    };
  }

  /**
   * Bitta davrning pul tarkibi. Tushum — «Tahlil» bilan bir manba
   * (`business_day_stats`), ish haqi — hisoblangan (`earned`), chiqim —
   * tasdiqlangan, `SALARY` siz (u muhrlashda yoziladigan o'sha ish haqi —
   * ikki marta sanalardi).
   */
  private async moneyPeriod(
    companyId: string,
    w: MoneyWindow,
  ): Promise<MoneyPeriod> {
    const from = businessDayEdge(w.from, 'start');
    const to = businessDayEdge(w.to, 'end');
    if (!from || !to) throw new Error('Davr noto‘g‘ri');
    const [days, valuation, expenseRows, cash] = await Promise.all([
      this.stats.range(companyId, w.from, w.to),
      this.payroll.getWorkforceValuation(w.from, w.to),
      this.db.query(
        `SELECT category, COALESCE(SUM(amount), 0) AS total
           FROM expenses
          WHERE company_id = $1 AND status = 'approved'
            AND category <> 'salary'
            AND spent_at BETWEEN $2 AND $3
          GROUP BY category`,
        [companyId, from, to],
      ) as Promise<{ category: string; total: string }[]>,
      this.one<{ net: string } | undefined>(
        `SELECT COALESCE(SUM(debit), 0) - COALESCE(SUM(credit), 0) AS net
           FROM ledger_entries
          WHERE company_id = $1 AND account = 'cash_over_short'
            AND occurred_at BETWEEN $2 AND $3`,
        [companyId, from, to],
      ),
    ]);
    const byCategory: Record<string, number> = {};
    for (const r of expenseRows) byCategory[r.category] = this.n(r.total);
    return {
      revenue: days.reduce((s, d) => s + this.n(d.revenue), 0),
      labor: valuation.reduce((s, v) => s + this.n(v.earned), 0),
      expenses: Object.values(byCategory).reduce((s, v) => s + v, 0),
      cashShortage: Math.max(0, this.n(cash?.net)),
      byCategory,
    };
  }

  // ─── Mijozlar va xizmatlar ─────────────────────────────────────────────

  /** Mijozning O'Z ritmi bo'yicha (`customer-health-rules.ts`). */
  private async lapsedCustomers(c: string) {
    const histories = await loadCustomerHistories(this.db, c);
    return judgeLapsedCustomers(
      lapsedByRhythm(histories, new Date()),
      histories.length,
    );
  }

  /** Xizmatlar bo'yicha buyumlar soni — 30 ↔ 30 kun, o'tgan yil bilan. */
  private async serviceTrends(c: string) {
    const Y = `make_interval(days => ${YEAR_SHIFT_DAYS})`;
    const [rows, first] = await Promise.all([
      this.db.query(
        `SELECT s.name,
                COUNT(*) FILTER (WHERE o.created_at >= now() - ${this.W}) AS cur,
                COUNT(*) FILTER (WHERE o.created_at >= now() - 2 * ${this.W}
                                   AND o.created_at < now() - ${this.W}) AS prev,
                COUNT(*) FILTER (WHERE o.created_at >= now() - ${Y} - ${this.W}
                                   AND o.created_at < now() - ${Y}) AS ly_cur,
                COUNT(*) FILTER (WHERE o.created_at >= now() - ${Y} - 2 * ${this.W}
                                   AND o.created_at < now() - ${Y} - ${this.W}) AS ly_prev
           FROM order_items i
           JOIN orders o ON o.id = i.order_id
           JOIN services s ON s.id = i.service_id
          WHERE o.company_id = $1 AND o.status <> 'cancelled'
            AND o.created_at >= now() - ${Y} - 2 * ${this.W}
          GROUP BY s.id, s.name`,
        [c],
      ) as Promise<Record<string, string>[]>,
      this.one<{ has_year: unknown } | undefined>(
        `SELECT MIN(created_at) <= now() - make_interval(days => ${YEAR_SHIFT_DAYS}) - 2 * ${this.W} AS has_year
           FROM orders WHERE company_id = $1`,
        [c],
      ),
    ]);
    const hasYear = this.bool(first?.has_year);
    return judgeServiceTrends(
      rows.map((r) => {
        const cur = this.n(r.cur);
        const prev = this.n(r.prev);
        return {
          name: r.name,
          cur,
          prev,
          season: season(
            {
              cur,
              prev,
              lyCur: this.n(r.ly_cur),
              lyPrev: this.n(r.ly_prev),
              hasYear,
            },
            SERVICE_MIN_BASE,
          ),
        };
      }),
    );
  }

  // ─── Xodimlar va transport ─────────────────────────────────────────────

  /**
   * Davomat — «Oy bo'yicha» bilan BIR manba (`timesheet`). Kelmagan kun
   * shu kunda buyurtma jurnalida amali bo'lsa SANALMAYDI: odam
   * belgilamasdan ishlagan («Bugun»dagi «Belgilamasdan ishlagan» qoidasi).
   */
  private async attendanceCheck(c: string) {
    const today = businessDateKey(new Date());
    const curTo = shiftKey(today, -1);
    const curFrom = shiftKey(curTo, -(STAFF_WINDOW_DAYS - 1));
    const prevTo = shiftKey(curFrom, -1);
    const prevFrom = shiftKey(prevTo, -(STAFF_WINDOW_DAYS - 1));
    const cur = await this.attendance.timesheet(c, curFrom, curTo);
    if (!cur.enabled || cur.rows.length === 0) return null;
    const prev = await this.attendance.timesheet(c, prevFrom, prevTo);

    const worked: { uid: string; day: string }[] = await this.db.query(
      `SELECT DISTINCT performed_by_id AS uid,
              to_char(created_at + interval '5 hours', 'YYYY-MM-DD') AS day
         FROM order_activity_logs
        WHERE company_id = $1 AND performed_by_id IS NOT NULL
          AND created_at >= $2 AND created_at <= $3`,
      [c, businessDayEdge(curFrom, 'start'), businessDayEdge(curTo, 'end')],
    );
    const workedSet = new Set(worked.map((w) => `${w.uid}:${w.day}`));

    return judgeAttendance({
      people: cur.rows.map((r) => ({
        name: r.fullName,
        lateCount: r.totals.lateCount,
        lateMinutes: r.totals.lateMinutes,
        absentDays: r.days.filter(
          (d) =>
            d.state === 'absent' && !workedSet.has(`${r.userId}:${d.workDate}`),
        ).length,
      })),
      lateTotal: cur.rows.reduce((s, r) => s + r.totals.lateCount, 0),
      prevLateTotal: prev.rows.reduce((s, r) => s + r.totals.lateCount, 0),
    });
  }

  /** Yuvuvchi va qadoqlovchining kunlik ishi — o'z lavozimi ichida. */
  private async productivity(c: string) {
    const rows: Record<string, string>[] = await this.db.query(
      `SELECT u.full_name AS name, w.role::text AS role,
              SUM(w.share) AS items,
              COUNT(DISTINCT to_char(w.completed_at + interval '5 hours', 'YYYY-MM-DD')) AS days
         FROM order_item_work_logs w
         JOIN users u ON u.id = w.worker_id
        WHERE w.company_id = $1 AND w.status = 'counted'
          AND w.role IN ('washer', 'packager') AND u.is_active
          AND w.completed_at >= now() - make_interval(days => ${STAFF_WINDOW_DAYS})
        GROUP BY u.id, u.full_name, w.role`,
      [c],
    );
    const label: Record<string, string> = {
      washer: 'Yuvuvchi',
      packager: 'Qadoqlovchi',
    };
    return judgeProductivity(
      rows.map((r) => ({
        name: r.name,
        role: r.role,
        roleLabel: label[r.role] ?? r.role,
        items: this.n(r.items),
        days: this.n(r.days),
      })),
    );
  }

  /**
   * Haydovchi mijozga KELISHILGAN vaqtda bordimi: olib ketishda «Mashinaga
   * oldim», yetkazishda «Yetkazildi» payti. Solishtirish oraliq OXIRI bilan
   * (`time-window.util.ts`): «14:00–17:00» ga 16:30 da borgan kechikmagan.
   * Aniq vaqtda oxir = boshi. Turi yo'q, soati 00:00 eski reja — faqat sana
   * kelishilgan, solishtirilmaydi.
   */
  private async driverPunctuality(c: string, rules: HealthRules) {
    const rows: Record<string, string>[] = await this.db.query(
      `WITH v AS (
         SELECT driver_id AS d, pickup_scheduled_at AS s,
                COALESCE(pickup_window_end, pickup_scheduled_at) AS e,
                pickup_window_kind AS k, pickup_in_van_at AS a
           FROM orders
          WHERE company_id = $1 AND driver_id IS NOT NULL
            AND pickup_in_van_at IS NOT NULL
            AND pickup_scheduled_at >= now() - make_interval(days => ${STAFF_WINDOW_DAYS})
         UNION ALL
         SELECT delivery_driver_id, delivery_scheduled_at,
                COALESCE(delivery_window_end, delivery_scheduled_at),
                delivery_window_kind, delivered_at
           FROM orders
          WHERE company_id = $1 AND delivery_driver_id IS NOT NULL
            AND delivered_at IS NOT NULL
            AND delivery_scheduled_at >= now() - make_interval(days => ${STAFF_WINDOW_DAYS})
       )
       SELECT u.full_name AS name, COUNT(*) AS scheduled,
              COUNT(*) FILTER (
                WHERE v.a > v.e + make_interval(mins => ${DRIVER_LATE_GRACE_MINUTES})
              ) AS late,
              COALESCE(AVG(EXTRACT(EPOCH FROM v.a - v.e) / 60) FILTER (
                WHERE v.a > v.e + make_interval(mins => ${DRIVER_LATE_GRACE_MINUTES})
              ), 0) AS avg_late
         FROM v JOIN users u ON u.id = v.d
        WHERE v.k IS NOT NULL
           OR to_char(v.s AT TIME ZONE 'Asia/Tashkent', 'HH24:MI') <> '00:00'
        GROUP BY u.id, u.full_name`,
      [c],
    );
    return judgeDriverPunctuality(
      rows.map((r) => ({
        name: r.name,
        scheduled: this.n(r.scheduled),
        late: this.n(r.late),
        avgLateMinutes: this.n(r.avg_late),
      })),
      rules.driverLatePct,
    );
  }

  /**
   * Mashina hodisalari jurnalidan (`vehicle_events`) — 30 kunlik yig'indi.
   * Har hodisaga o'sha PAYTDA mashinani haydagan odam (`vehicle_assignments`)
   * biriktiriladi; tezlik m/s, chegara — hodisaga muzlatilgan km/soat.
   */
  private async vehicleViolations(c: string) {
    const events: Record<string, unknown>[] = await this.db.query(
      `SELECT e.vehicle_id, v.name, v.plate_number AS plate, e.kind,
              e.occurred_at, e.speed, e.detail, u.full_name AS driver
         FROM vehicle_events e
         JOIN vehicles v ON v.id = e.vehicle_id
         LEFT JOIN vehicle_assignments a
           ON a.vehicle_id = e.vehicle_id AND a.started_at <= e.occurred_at
          AND (a.ended_at IS NULL OR a.ended_at > e.occurred_at)
         LEFT JOIN users u ON u.id = a.driver_id
        WHERE e.company_id = $1
          AND e.occurred_at >= now() - make_interval(days => ${STAFF_WINDOW_DAYS})
          AND e.kind IN ('overspeed', 'afterHours', 'powerCut')
        ORDER BY e.occurred_at`,
      [c],
    );
    const byVehicle = new Map<string, VehicleViolationRow>();
    const driverCounts = new Map<string, Map<string, number>>();
    for (const e of events) {
      const id = String(e.vehicle_id);
      let row = byVehicle.get(id);
      if (!row) {
        const plate = e.plate ? String(e.plate) : '';
        row = {
          title: plate
            ? `${String(e.name)} · ${plateText(plate)}`
            : String(e.name),
          overspeed: 0,
          maxSpeedKmh: null,
          limitKmh: null,
          afterHours: 0,
          lastAfterHours: null,
          powerCut: 0,
          lastPowerCut: null,
          drivers: [],
          unassigned: 0,
        };
        byVehicle.set(id, row);
        driverCounts.set(id, new Map());
      }
      const at = new Date(e.occurred_at as string | Date).toISOString();
      if (e.kind === 'overspeed') {
        row.overspeed += 1;
        const kmh = e.speed == null ? null : this.n(e.speed) * 3.6;
        if (kmh != null) row.maxSpeedKmh = Math.max(row.maxSpeedKmh ?? 0, kmh);
        const limit = Number(e.detail);
        if (Number.isFinite(limit) && limit > 0) row.limitKmh = limit;
      } else if (e.kind === 'afterHours') {
        row.afterHours += 1;
        row.lastAfterHours = at;
      } else {
        row.powerCut += 1;
        row.lastPowerCut = at;
      }
      if (e.driver) {
        const m = driverCounts.get(id)!;
        const name = String(e.driver);
        m.set(name, (m.get(name) ?? 0) + 1);
      } else {
        row.unassigned += 1;
      }
    }
    for (const [id, row] of byVehicle) {
      row.drivers = [...(driverCounts.get(id) ?? new Map<string, number>())]
        .map(([name, count]) => ({ name, count }))
        .sort((x, y) => y.count - x.count);
    }
    return judgeVehicleViolations([...byVehicle.values()]);
  }
}

/** Kun kalitini suradi (`YYYY-MM-DD`). */
function shiftKey(day: string, delta: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

type MoneyData = {
  windows: MoneyWindows;
  cur: MoneyPeriod;
  base: MoneyPeriod;
  season: Season;
};

/** Pul davrlari keshi — tugagan kunlardan, kun ichida o'zgarmaydi. */
const MONEY_CACHE_MS = 6 * 60 * 60 * 1000;
