import {
  companyMoneyHidden,
  withoutCompanyMoney,
} from '../../reports/company-money-visibility';
import { OrdersListQueryDto } from '../../orders/dto/orders-list-query.dto';
import { WorkshopBriefService } from '../health/workshop-brief.service';
import { placeLabelUz } from '../../ledger/money-transfer-notification';
import { summarizeLeadResults } from './assistant-lead-results';
import { AssistantReminderService } from '../actions/assistant-reminder.service';
import { AssistantWatchService } from '../actions/assistant-watch.service';
import { AssistantMetricWatchService } from '../actions/assistant-metric-watch.service';
import { tashkentWhen } from '../actions/assistant-actions';
import { REACH_UZ, REPEAT_UZ } from '../actions/reminder-rules';
import { METRIC_LABEL_UZ } from '../actions/metric-watch-rules';
import { resolveToolRange, type ToolRange } from './assistant-period';
import { formatWorkerStats } from './assistant-work-format';
import { formatVehicleDay } from './assistant-vehicle-day';
import {
  chartDataLine,
  expensesPieChart,
  statusPieChart,
  servicesChart,
  staffChart,
  trendChart,
  type AssistantChart,
} from './assistant-charts';
import { shortStamp } from './assistant-explore-tools.service';
import {
  AssistantMarketingToolsService,
  isMarketingTool,
} from './assistant-marketing-tools.service';
import { priceListText } from './assistant-price-list';
import {
  AssistantDeskToolsService,
  isDeskTool,
} from './assistant-desk-tools.service';
import {
  AssistantOwnToolsService,
  EXPENSE_STATUS_UZ,
  isOwnTool,
} from './assistant-own-tools.service';
import {
  AssistantTeamToolsService,
  isTeamTool,
} from './assistant-team-tools.service';
import {
  AssistantExploreToolsService,
  isExploreTool,
} from './assistant-explore-tools.service';
import { Injectable, Logger } from '@nestjs/common';
import {
  orderWindow,
  timeWindowLabel,
} from '../../../common/utils/time-window.util';
import { DateRangePeriod } from '../../../common/dto/date-range-query.dto';
import {
  ExpenseStatus,
  FollowUpKind,
  MoneyPlaceKind,
  OrderLifecycleStatus,
  PaymentStatus,
  UserRole,
} from '../../../common/enums';
import { TenantContext } from '../../../common/context/tenant.context';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import {
  vehicleMapState,
  vehicleSpeedKmh,
} from '../../../common/settings/vehicle-rules';
import { CustomersService } from '../../customers/customers.service';
import { ExpensesService } from '../../expenses/expenses.service';
import { OrdersService } from '../../orders/orders.service';
import { OrderQueryService } from '../../orders/order-query.service';
import { ReportsService } from '../../reports/reports.service';
import { VehicleTrackingService } from '../../driver-tracking/vehicle-tracking.service';
import { DriverTrackingService } from '../../driver-tracking/driver-tracking.service';
import { GeoPlaceService } from '../../driver-tracking/geo-place.service';
import { MoneyPlacesService } from '../../ledger/money-places.service';
import { OwnerMoneyService } from '../../ledger/owner-money.service';
import { AttendanceService } from '../../attendance/attendance.service';
import { FollowUpsService } from '../../follow-ups/follow-ups.service';
import { LossesService } from '../../losses/losses.service';
import { PayrollService } from '../../payroll/payroll.service';
import { PaymentsService } from '../../payments/payments.service';
import { WaiverRequestsService } from '../../payments/waiver-requests.service';
import { OrderRequestsService } from '../../order-requests/order-requests.service';
import { OperationsService } from '../../operations/operations.service';
import { ReadinessService } from '../../readiness/readiness.service';
import { SubscriptionsService } from '../../subscriptions/subscriptions.service';
import { ServicesService } from '../../services/services.service';
import { IncentivesService } from '../../incentives/incentives.service';
import {
  ASSISTANT_TOOL_DEFINITIONS,
  toolsForRole,
} from './assistant-tool.definitions';
import {
  maskPhone,
  extractPhoneQuery,
  sanitizePromptText,
} from './assistant-message.util';
import type {
  AssistantDataToolName,
  AssistantNavLink,
  AssistantToolCall,
  AssistantToolParams,
  AssistantToolResult,
} from './assistant-tool.types';
import {
  customerNavLink,
  orderNavLink,
  pagesForRole,
} from './assistant-nav-links';
import { BusinessHealthService } from '../health/business-health.service';
import {
  BusinessInsightsService,
  type InsightResult,
} from '../health/business-insights.service';
import { ROLE_LABELS } from './role-labels';
import { BusinessStatsService } from '../analytics/business-stats.service';
import { BusinessForecastService } from '../analytics/business-forecast.service';
import {
  enumerateDays,
  shiftDay,
  summarizePeriod,
} from '../analytics/business-stats-rules';
import {
  ANOMALY_METRICS,
  ANOMALY_WEEKS,
  detectAnomaly,
  type AnomalyMetric,
  type AnomalyResult,
} from '../analytics/anomaly-rules';
import {
  formatAnomalies,
  formatForecast,
  formatKpiTrend,
} from '../analytics/insight-texts';
import { HEALTH_AREAS_BY_ROLE } from '../health/business-health-rules';
import { resolveDateRange } from '../../../common/utils/date-range.util';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AssistantCustomerFinderService } from '../actions/assistant-customer-finder.service';
import { fixSpelling } from '../actions/name-spelling';
import { businessDateKey } from '../../../common/utils/business-time.util';
import { formatSom } from '../../../common/utils/money.util';
import { EXPENSE_CATEGORY_LABEL_UZ } from '../../notifications/notification-actor';
import { ORDER_STAGE_LABEL_UZ } from '../health/stage-labels';
import {
  drillDownsFor,
  formatHealthReport,
  hoursText,
} from '../health/business-health-rules';

type VehicleView = Awaited<ReturnType<VehicleTrackingService['list']>>[number];

/**
 * Bazadan kelgan xom summa («150000.00 so‘m», «-210000 so'm») → «150 000 so'm».
 * Ko'p tool xulosasi summani xom yozadi va model uni javobga shundayligicha
 * ko'chirardi («summa 0.00 so‘m»).
 */
/** Holat kodi → o'zbekcha nom (grafik yorlig'i). */
/** Kod emas, so'z: model «Rejim: full», «salary» ni javobga shundayligicha ko'chirardi. */
const ORDER_MODE_UZ: Record<string, string> = {
  workshop: 'olib ketib, tsexda yuvish',
  on_site: 'joyida yuvish',
};
const ORDER_TYPE_UZ: Record<string, string> = {
  standard: 'oddiy muddat',
  express: 'tezkor',
};
const SUBSCRIPTION_STATUS_UZ: Record<string, string> = {
  trial: 'sinov muddati',
  active: 'faol',
  suspended: 'to‘xtatilgan',
  cancelled: 'bekor qilingan',
};
const SUBSCRIPTION_MODE_UZ: Record<string, string> = {
  full: 'hamma imkoniyat ochiq',
  read_only: 'faqat ko‘rish mumkin, yozish yopiq',
  blocked: 'kirish yopiq',
};

/** Menejerga korxona puli aytilmaydi (`company-money-visibility`). */
const MONEY_CLOSED =
  '- Tushum, foyda va qarz jami bu lavozimga YOPIQ: raqam bermang, rahbar yoki kassirdan so‘rashini ayting';

const statusLabelUz = (status: string) =>
  ORDER_STAGE_LABEL_UZ[status] ?? status;

export function tidyMoney(text: string): string {
  return text.replace(
    // Allaqachon guruhlangan summa («2 815 000 so'm») tegilmaydi: ilgari
    // oxirgi «000» alohida son deb o'qilib «2 815 0 so'm» bo'lardi.
    /(?<![\d.,]|\d[ \u00a0\u202f])(-?\d+)(?:\.\d{1,2})?(\s*)(so[‘'’]m)/g,
    (_m, n: string, sp: string, word: string) =>
      `${String(Math.round(Number(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}${sp || ' '}${word}`,
  );
}

@Injectable()
export class AssistantDataToolsService {
  private readonly logger = new Logger(AssistantDataToolsService.name);

  constructor(
    private readonly reports: ReportsService,
    private readonly orders: OrdersService,
    // Ro'yxat/hisob so'rovlari — o'qish servisidan.
    private readonly orderQuery: OrderQueryService,
    private readonly customers: CustomersService,
    private readonly expenses: ExpensesService,
    private readonly health: BusinessHealthService,
    private readonly insights: BusinessInsightsService,
    private readonly vehicles: VehicleTrackingService,
    private readonly driverTracking: DriverTrackingService,
    private readonly geoPlaces: GeoPlaceService,
    private readonly moneyPlaces: MoneyPlacesService,
    private readonly ownerMoney: OwnerMoneyService,
    private readonly attendance: AttendanceService,
    private readonly followUps: FollowUpsService,
    private readonly losses: LossesService,
    private readonly payroll: PayrollService,
    private readonly payments: PaymentsService,
    private readonly waivers: WaiverRequestsService,
    private readonly orderRequests: OrderRequestsService,
    private readonly operations: OperationsService,
    private readonly readiness: ReadinessService,
    private readonly subscriptions: SubscriptionsService,
    private readonly servicesCatalog: ServicesService,
    private readonly incentives: IncentivesService,
    private readonly businessStats: BusinessStatsService,
    private readonly businessForecast: BusinessForecastService,
    private readonly explore: AssistantExploreToolsService,
    private readonly marketing: AssistantMarketingToolsService,
    private readonly own: AssistantOwnToolsService,
    private readonly team: AssistantTeamToolsService,
    private readonly reminders: AssistantReminderService,
    private readonly orderWatches: AssistantWatchService,
    private readonly metricWatches: AssistantMetricWatchService,
    private readonly workshopBrief: WorkshopBriefService,
    private readonly desk: AssistantDeskToolsService,
    private readonly finder: AssistantCustomerFinderService,
    @InjectDataSource() private readonly nameDb: DataSource,
  ) {}

  /** Foydalanuvchi roli va korxona kontekstida tool'larni bajaradi. */
  async executeAll(
    user: AuthUser,
    calls: AssistantToolCall[],
  ): Promise<AssistantToolResult[]> {
    if (!user.companyId) {
      return calls.slice(0, 1).map((c) => ({
        name: c.name,
        ok: false,
        summary: '',
        error:
          'Platforma super admini korxona kontekstisiz — faqat qo‘llanma savollariga javob beriladi.',
      }));
    }

    return this.executeEach(user, this.dedupeCalls(calls).slice(0, 3));
  }

  /**
   * Har chaqiruv uchun AYNAN bitta natija, o'sha tartibda (tool loop'i
   * natijani model chaqiruviga id bo'yicha bog'laydi — dublikatni olib
   * tashlash yoki kesish bu bog'lanishni buzardi; chegara loop'da).
   */
  async executeEach(
    user: AuthUser,
    calls: AssistantToolCall[],
  ): Promise<AssistantToolResult[]> {
    if (!user.companyId) {
      return calls.map((c) => ({
        name: c.name,
        ok: false,
        summary: '',
        error:
          'Platforma super admini korxona kontekstisiz — faqat qo‘llanma savollariga javob beriladi.',
      }));
    }
    const allowed = new Set(toolsForRole(user.role).map((t) => t.name));

    const results: AssistantToolResult[] = [];
    for (const call of calls) {
      if (!allowed.has(call.name)) {
        results.push({
          name: call.name,
          ok: false,
          summary: '',
          error: `«${call.name}» ushbu rol uchun ruxsat etilmagan.`,
        });
        continue;
      }

      try {
        const payload = await this.executeOne(
          user,
          await this.spelled(user.companyId, call),
        );
        results.push({
          name: call.name,
          ok: true,
          summary: payload.summary,
          links: payload.links,
          suggest: payload.suggest,
          chart: payload.chart,
          drivers: payload.drivers,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.warn(`Tool ${call.name} xato: ${msg}`);
        results.push({
          name: call.name,
          ok: false,
          summary: '',
          error: msg.slice(0, 200),
        });
      }
    }
    return results;
  }

  /** Ism qidiruvi bazadagi yozuvda: «Камола» — «Kamola», «Кодиров» — «Qodirov». */
  private async spelled(
    companyId: string,
    call: AssistantToolCall,
  ): Promise<AssistantToolCall> {
    const { customerSearch, staffSearch } = call.params ?? {};
    if (!customerSearch && !staffSearch) return call;
    const staff = staffSearch
      ? await this.nameDb.query<{ full_name: string }[]>(
          'SELECT full_name FROM users WHERE company_id = $1',
          [companyId],
        )
      : [];
    return {
      ...call,
      params: {
        ...call.params,
        ...(customerSearch
          ? {
              customerSearch: await this.finder.spelling(
                customerSearch,
                companyId,
              ),
            }
          : {}),
        ...(staffSearch
          ? {
              staffSearch: fixSpelling(
                staffSearch,
                staff.map((u) => u.full_name),
              ),
            }
          : {}),
      },
    };
  }

  formatResultsForPrompt(results: AssistantToolResult[]): string {
    if (results.length === 0) {
      return 'Ma’lumot olinmadi.';
    }
    return results
      .map((r) => {
        if (!r.ok) {
          return `### ${r.name}\nXato: ${r.error || 'noma’lum'}`;
        }
        // Model grafik borligini bilsin: aks holda «grafik chizilmaydi» derdi.
        const chart = r.chart
          ? `\n[Ekranda javob ostida «${r.chart.title}» grafigi BOR (${r.chart.points.length} ta nuqta). Bu qatorni matnga ko‘chirmang; «grafik chiqmaydi» demang.]\n${chartDataLine(r.chart)}`
          : '';
        return `### ${r.name}\n${tidyMoney(r.summary)}${chart}${
          r.links?.length
            ? `\nSahifalar: ${r.links.map((l) => l.label).join(', ')}`
            : ''
        }`;
      })
      .join('\n\n');
  }

  private dedupeCalls(calls: AssistantToolCall[]): AssistantToolCall[] {
    const seen = new Set<string>();
    const out: AssistantToolCall[] = [];
    for (const c of calls) {
      if (!this.isValidToolName(c.name) || seen.has(c.name)) continue;
      seen.add(c.name);
      out.push(c);
    }
    return out;
  }

  private isValidToolName(name: string): name is AssistantDataToolName {
    return ASSISTANT_TOOL_DEFINITIONS.some((t) => t.name === name);
  }

  /**
   * Holat qiymati LLM dan keladi — enum bo‘lmasa SQL so‘rovi xato beradi,
   * shuning uchun noto‘g‘ri qiymat filtrsiz (undefined) ga aylanadi.
   */
  private resolveExpenseStatus(value?: string): ExpenseStatus | undefined {
    const normalized = value?.trim().toLowerCase();
    if (!normalized) return undefined;
    return (Object.values(ExpenseStatus) as string[]).includes(normalized)
      ? (normalized as ExpenseStatus)
      : undefined;
  }

  /** Pul sohasi (tushum, chiqim) — faqat rahbarga, `business_health` bilan bir xil. */
  private seesMoney(user: AuthUser): boolean {
    return (HEALTH_AREAS_BY_ROLE[user.role] ?? []).includes('money');
  }

  /** Davr ko'rsatkichlari va oldingi teng davr — «Tahlil» sahifasi bilan bir manba. */
  private async kpiTrend(
    user: AuthUser,
    params?: AssistantToolParams,
  ): Promise<{ summary: string; chart?: AssistantChart }> {
    if (!user.companyId) throw new Error('Korxona konteksti yo‘q');
    const range = resolveDateRange(
      this.resolveRange('kpi_trend', params).query,
    );
    const today = businessDateKey(new Date());
    const to = range ? businessDateKey(range.to) : today;
    const from = range ? businessDateKey(range.from) : shiftDay(today, -29);
    const { days: cur, previous } = await this.businessStats.period(
      user.companyId,
      from,
      to,
    );
    return {
      summary: formatKpiTrend(
        summarizePeriod(cur),
        summarizePeriod(previous.compared),
        { from, to: to > today ? today : to },
        { from: previous.from, to: previous.to },
        this.seesMoney(user),
      ),
      chart: trendChart(cur, this.seesMoney(user)) ?? undefined,
    };
  }

  /** Oxirgi 7 tugagan kun — har biri haftaning o'sha kuni bilan. */
  private async recentAnomalies(user: AuthUser): Promise<string> {
    if (!user.companyId) throw new Error('Korxona konteksti yo‘q');
    const CHECK_DAYS = 7;
    const yesterday = shiftDay(businessDateKey(new Date()), -1);
    const days = await this.businessStats.range(
      user.companyId,
      shiftDay(yesterday, -(ANOMALY_WEEKS * 7 + CHECK_DAYS - 1)),
      yesterday,
    );
    const metrics = (Object.keys(ANOMALY_METRICS) as AnomalyMetric[]).filter(
      (m) => this.seesMoney(user) || ANOMALY_METRICS[m].area !== 'money',
    );
    const found: Array<{ day: string; result: AnomalyResult }> = [];
    for (let back = CHECK_DAYS - 1; back >= 0; back -= 1) {
      const slice = days.slice(0, days.length - back);
      const day = slice[slice.length - 1]?.day;
      if (!day) continue;
      for (const m of metrics) {
        const result = detectAnomaly(slice, m);
        if (result) found.push({ day, result });
      }
    }
    return formatAnomalies(found, CHECK_DAYS);
  }

  /** Davr yoki ixtiyoriy oraliq — so'rov va yorliq (`assistant-period.ts`). */
  private resolveRange(
    name: AssistantDataToolName,
    params?: AssistantToolParams,
  ): ToolRange {
    const def = ASSISTANT_TOOL_DEFINITIONS.find((t) => t.name === name);
    return resolveToolRange(
      params,
      def?.defaultPeriod ?? DateRangePeriod.LAST30,
    );
  }

  private async executeOne(
    user: AuthUser,
    call: AssistantToolCall,
  ): Promise<{
    summary: string;
    links?: AssistantNavLink[];
    suggest?: AssistantDataToolName[];
    drivers?: Array<{ id: string; name: string }>;
    chart?: AssistantChart;
  }> {
    if (isExploreTool(call.name)) return this.explore.run(user, call);
    if (isMarketingTool(call.name)) return this.marketing.run(user, call);
    if (isOwnTool(call.name)) return this.own.run(user, call);
    if (isTeamTool(call.name)) return this.team.run(user, call);
    if (isDeskTool(call.name)) return this.desk.run(user, call);
    switch (call.name) {
      case 'dashboard_summary':
        return {
          summary: this.summarizeDashboard(
            await this.reports.getDashboard(),
            user.role,
          ),
        };
      case 'finance_summary':
        return {
          summary: this.summarizeFinance(
            await this.reports.getFinanceSummary(),
          ),
        };
      case 'overview_stats': {
        const range = this.resolveRange(call.name, call.params);
        const overview = await this.reports.getOverview({ ...range.query });
        return {
          summary: this.summarizeOverview(
            // Xodim haqi — faqat rahbarga (`staff_performance` bilan bir xil).
            user.role === UserRole.COMPANY_ADMIN
              ? overview
              : { ...overview, topWorkers: [] },
            range.label,
            this.seesMoney(user),
          ),
        };
      }
      case 'orders_report': {
        const range = this.resolveRange(call.name, call.params);
        const report = await this.reports.getOrdersReport({ ...range.query });
        return {
          summary: this.summarizeOrdersReport(report, range.label),
          chart:
            statusPieChart(report.statusCounts ?? [], statusLabelUz) ??
            undefined,
        };
      }
      case 'my_work_stats': {
        const range = this.resolveRange(call.name, call.params);
        const workerId = user.userId || user.sub;
        return {
          summary: formatWorkerStats(
            await this.reports.getWorkforceDetail(workerId, { ...range.query }),
            range.label,
          ),
        };
      }
      case 'tasks_summary':
        return {
          summary: this.summarizeTasks(
            await this.orderQuery.getTasksSummary(user),
          ),
        };
      case 'order_lookup': {
        const ref = call.params?.orderRef?.trim();
        if (!ref) throw new Error('orderRef parametri kerak');
        const order = await this.orderQuery.findAssistantSummary(ref, user);
        const links: AssistantNavLink[] = [
          orderNavLink(order.id, order.orderNumber),
        ];
        if (order.customerId && order.customerName) {
          links.push(customerNavLink(order.customerId, order.customerName));
        }
        return { summary: this.summarizeOrder(order), links };
      }
      case 'debtors_summary':
        return {
          summary: this.summarizeDebtorsSummary(
            await this.customers.getDebtorsSummary(),
          ),
        };
      case 'debtors_top': {
        const result = await this.customers.findDebtors({
          page: 1,
          limit: Math.min(Math.max(call.params?.limit ?? 5, 1), 10),
          overdueOnly: call.params?.overdueOnly ? 'true' : undefined,
        });
        return {
          summary: this.summarizeDebtorsTop(
            result,
            call.params?.overdueOnly ?? false,
          ),
          links: this.customerLinksFromRows(result.data),
        };
      }
      case 'customer_debt_search': {
        const search = call.params?.customerSearch?.trim();
        if (!search || search.length < 2) {
          throw new Error('customerSearch kamida 2 belgi bo‘lishi kerak');
        }
        const result = await this.customers.findDebtors({
          page: 1,
          limit: 5,
          search,
        });
        // «Qarzi qancha» — yopilgan buyurtma qarzi yo'q bo'lsa ham ochiq
        // buyurtmada to'lanmagan pul bo'ladi: «mijoz topilmadi» deyilardi.
        if (!result.data?.length) {
          return this.unpaidOpenOrders(
            search,
            extractPhoneQuery(search) ? maskPhone(search) : search,
          );
        }
        return {
          summary: this.summarizeDebtorsTop(
            result,
            false,
            extractPhoneQuery(search) ? maskPhone(search) : search,
          ),
          links: this.customerLinksFromRows(result.data),
        };
      }
      case 'customer_lookup': {
        const search = call.params?.customerSearch?.trim();
        if (!search || search.length < 2) {
          throw new Error('customerSearch kamida 2 belgi bo‘lishi kerak');
        }
        const result = await this.customers.findAll({
          page: 1,
          limit: 5,
          search,
        });
        return {
          summary: this.summarizeCustomerLookup(
            result,
            extractPhoneQuery(search) ? maskPhone(search) : search,
          ),
          links: this.customerLinksFromRows(result.data),
        };
      }
      case 'finance_income_period': {
        const range = this.resolveRange(call.name, call.params);
        const method = call.params?.paymentMethod;
        const [result, totals] = await Promise.all([
          this.reports.getIncome({
            ...range.query,
            page: 1,
            limit: 8,
            ...(method ? { paymentMethod: method } : {}),
          }),
          this.reports.getIncomeTotals({
            ...range.query,
            ...(method ? { paymentMethod: method } : {}),
          }),
        ]);
        const links = (result.data ?? [])
          .filter((r: { orderId?: string; orderNumber?: number }) => r.orderId)
          .slice(0, 3)
          .map((r: { orderId: string; orderNumber: number }) =>
            orderNavLink(r.orderId, r.orderNumber),
          );
        return {
          summary: this.summarizeFinanceIncome(
            result,
            totals,
            method ? `${range.label}, usul: ${method}` : range.label,
          ),
          links,
        };
      }
      case 'expenses_summary':
        return {
          summary: this.summarizeExpensesSummary(
            await this.expenses.getSummary(),
          ),
        };
      case 'expenses_period': {
        const range = this.resolveRange(call.name, call.params);
        const status = this.resolveExpenseStatus(call.params?.expenseStatus);
        return {
          summary: this.summarizeExpensesPeriod(
            await this.expenses.list(
              { ...range.query, page: 1, limit: 8, status },
              user,
            ),
            range.label,
            status,
          ),
        };
      }
      case 'customers_report': {
        const range = this.resolveRange(call.name, call.params);
        const [report, everyone] = await Promise.all([
          this.reports.getCustomersReport({ ...range.query }),
          this.customers
            .findAll({ page: 1, limit: 1 })
            .then((r) => r.meta.total)
            .catch(() => null),
        ]);
        return {
          summary: [
            this.summarizeCustomersReport(report, range.label),
            everyone == null
              ? null
              : `- «Mijozlar» sahifasidagi jami yozuv: ${everyone}`,
          ]
            .filter(Boolean)
            .join('\n'),
        };
      }
      case 'lead_results': {
        const range = this.resolveRange(call.name, call.params);
        return {
          summary: summarizeLeadResults(
            companyMoneyHidden(user.role)
              ? withoutCompanyMoney(
                  await this.reports.getLeadResults({ ...range.query }),
                )
              : await this.reports.getLeadResults({ ...range.query }),
            range.label,
          ),
        };
      }
      case 'pending_orders': {
        const pending = await this.orderQuery.getPendingOrdersSummary();
        return {
          summary: this.summarizePendingOrders(
            pending,
            [
              UserRole.COMPANY_ADMIN,
              UserRole.CASHIER,
              UserRole.OPERATOR,
            ].includes(user.role),
          ),
          chart:
            statusPieChart(
              pending.byStatus ?? [],
              statusLabelUz,
              'Ochiq buyurtmalar holati bo‘yicha',
            ) ?? undefined,
        };
      }
      case 'business_health': {
        const report = await this.health.run(user.role);
        const pages = pagesForRole(user.role);
        const label = (href: string) =>
          pages.find((p) => p.href === href)?.label;
        const summary = formatHealthReport(
          report.findings,
          report.checkedAreas,
          label,
        );
        return {
          summary: report.failedChecks.length
            ? `${summary}\nTekshirib bo‘lmadi (ma'lumot olinmadi): ${report.failedChecks.join(', ')}.`
            : summary,
          suggest: drillDownsFor(report.findings).filter(
            (n): n is AssistantDataToolName => this.isValidToolName(n),
          ),
        };
      }
      case 'kpi_trend':
        return this.kpiTrend(user, call.params);
      case 'forecast': {
        if (!user.companyId) throw new Error('Korxona konteksti yo‘q');
        return {
          summary: formatForecast(
            await this.businessForecast.forecast(
              user.companyId,
              this.seesMoney(user)
                ? ['ordersCreated', 'revenue']
                : ['ordersCreated'],
            ),
          ),
        };
      }
      case 'anomalies':
        return { summary: await this.recentAnomalies(user) };
      case 'workshop_analysis':
        return { summary: await this.workshopBrief.facts(user) };
      case 'problem_orders':
        return this.insightPayload(await this.insights.problemOrders());
      case 'rewash_breakdown':
        return this.insightPayload(await this.insights.rewashBreakdown());
      case 'cash_close_history':
        return this.insightPayload(await this.insights.cashCloseHistory());
      case 'lapsed_customers':
        return this.insightPayload(await this.insights.lapsedCustomers());
      case 'staff_performance': {
        const range = this.resolveRange(call.name, call.params);
        const workforce = await this.reports.getWorkforce({ ...range.query });
        return {
          summary: this.summarizeStaff(
            workforce,
            range.label,
            // Ish haqi — faqat rahbarga (menejerda ish haqi sahifasi yo‘q).
            user.role === UserRole.COMPANY_ADMIN,
          ),
          chart: staffChart(workforce.rows) ?? undefined,
        };
      }
      case 'services_report': {
        const range = this.resolveRange(call.name, call.params);
        const services = await this.reports.getServicesReport({
          ...range.query,
        });
        return {
          summary: this.summarizeServices(
            services,
            range.label,
            this.seesMoney(user),
          ),
          chart: this.seesMoney(user)
            ? (servicesChart(services.rows) ?? undefined)
            : undefined,
        };
      }
      case 'pnl_report': {
        const range = this.resolveRange(call.name, call.params);
        const pnl = await this.reports.getPnl({ ...range.query });
        return {
          summary: this.summarizePnl(pnl, range.label),
          chart:
            expensesPieChart(
              (pnl.expensesByCategory ?? []).map((c) => ({
                label: EXPENSE_CATEGORY_LABEL_UZ[c.category] ?? c.category,
                total: c.total,
              })),
            ) ?? undefined,
        };
      }
      case 'vehicle_lookup': {
        const rows = await this.vehicles.list(false);
        const search = call.params?.plateSearch?.trim();
        const matched = search ? this.filterVehicles(rows, search) : rows;
        const slice = matched.slice(0, 12);
        const places = await this.resolveVehiclePlaces(slice);
        const links: AssistantNavLink[] = slice.slice(0, 3).map((v) => ({
          href: `/vehicles/${v.id}`,
          label: v.plateNumber
            ? `${this.safeText(v.name, 24)} · ${v.plateNumber}`
            : this.safeText(v.name, 40),
          kind: 'page' as const,
        }));
        return {
          summary: this.summarizeVehicles(
            slice,
            search,
            places,
            matched.length,
          ),
          links: links.length ? links : undefined,
        };
      }
      case 'my_alerts':
        return { summary: await this.myAlerts(user) };
      case 'vehicle_day': {
        const search = call.params?.plateSearch?.trim();
        if (!search) throw new Error('plateSearch parametri kerak');
        const matched = this.filterVehicles(
          await this.vehicles.list(false),
          search,
        );
        if (matched.length === 0) {
          return {
            summary: `«${this.safeText(search, 20)}» bo‘yicha mashina topilmadi.`,
          };
        }
        if (matched.length > 1) {
          return {
            summary: `«${this.safeText(search, 20)}» bo‘yicha ${matched.length} ta mashina: ${matched
              .slice(0, 6)
              .map(
                (v) =>
                  `${this.safeText(v.name, 24)}${v.plateNumber ? ` (${v.plateNumber})` : ''}`,
              )
              .join(', ')}. Qaysi biri ekanini aniqlashtiring.`,
          };
        }
        const v = matched[0];
        const date = call.params?.workDate ?? businessDateKey(new Date());
        const history = await this.vehicles.history(v.id, date);
        return {
          summary: formatVehicleDay(history as never, shortStamp),
          links: [
            {
              href: `/vehicles/${v.id}`,
              label: v.plateNumber
                ? `${this.safeText(v.name, 24)} · ${v.plateNumber}`
                : this.safeText(v.name, 40),
              kind: 'page',
            },
          ],
        };
      }
      case 'drivers_live': {
        const live = await this.driverTracking.live();
        return {
          summary: this.summarizeDriversLive(
            live,
            call.params?.onRoadOnly === true,
          ),
        };
      }
      case 'warehouse_counts': {
        const counts = await this.orderQuery.getWarehouseCounts({}, user);
        return { summary: this.summarizeWarehouse(counts) };
      }
      case 'cashboxes_summary': {
        const { places } = await this.moneyPlaces.list(user);
        return { summary: this.summarizeCashboxes(places) };
      }
      case 'attendance_today': {
        if (!user.companyId) throw new Error('Korxona konteksti yo‘q');
        const board = await this.attendance.today(
          user.companyId,
          call.params?.workDate,
        );
        return { summary: this.summarizeAttendance(board) };
      }
      case 'attendance_period': {
        if (!user.companyId) throw new Error('Korxona konteksti yo‘q');
        const range = this.resolveRange(call.name, call.params);
        const bounds = resolveDateRange(range.query);
        if (!bounds) throw new Error('Davr aniqlanmadi');
        // Tabel 62 kundan uzoq davrni rad etadi — oldindan aniq sabab aytamiz.
        const from = businessDateKey(bounds.from);
        const to = businessDateKey(bounds.to);
        const days =
          (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
            86_400_000 +
          1;
        if (days > 62) {
          throw new Error('Davomat davri 62 kundan oshmasin (tabel chegarasi)');
        }
        const sheet = await this.attendance.timesheet(user.companyId, from, to);
        return { summary: this.summarizeAttendancePeriod(sheet, range.label) };
      }
      case 'trips_summary': {
        if (!user.companyId) throw new Error('Korxona konteksti yo‘q');
        const date = call.params?.workDate ?? businessDateKey(new Date());
        const rows = await this.driverTracking.tripsOfDay(user.companyId, date);
        return { summary: this.summarizeTrips(rows, date) };
      }
      case 'follow_ups_queue': {
        // Sotuvga oid qayta qo'ng'iroqlar 2026-11-19 dan «Murojaatlar» da —
        // eski jadvaldan o'qilsa «rejada hech narsa yo'q» deb yolg'on aytardi.
        if (call.params?.followUpKind !== 'quality') {
          const [counts, list] = await Promise.all([
            this.orderRequests.counts(),
            this.orderRequests.list({ view: 'open', page: 1, limit: 5 }),
          ]);
          return { summary: this.summarizeOrderRequests(counts, list) };
        }
        const kind = FollowUpKind.QUALITY;
        const filter = call.params?.followUpFilter ?? 'today';
        const queue = await this.followUps.getQueue({
          kind,
          filter,
          page: 1,
          limit: 5,
        });
        return { summary: this.summarizeFollowUps(queue, kind, filter) };
      }
      case 'losses_open': {
        const counts = await this.losses.counts();
        return { summary: this.summarizeLosses(counts) };
      }
      case 'payroll_balances': {
        const accounts = await this.payroll.getAccounts(undefined, {
          withPeriod: false,
        });
        return { summary: this.summarizePayroll(accounts) };
      }
      case 'salary_paid':
      case 'cash_handovers': {
        const range = this.resolveRange(call.name, call.params);
        const bounds = resolveDateRange(range.query);
        if (!bounds) throw new Error('Davr aniqlanmadi');
        return call.name === 'salary_paid'
          ? this.insights.salaryPaid(bounds, range.label)
          : this.insights.cashHandovers(bounds, range.label);
      }
      case 'owner_money_summary': {
        const summary = await this.ownerMoney.summary(user);
        return { summary: this.summarizeOwnerMoney(summary) };
      }
      case 'staff_cash_pending': {
        const rows = await this.payments.findPendingHandovers();
        return { summary: this.summarizeStaffCashPending(rows) };
      }
      case 'ops_counts': {
        const [ops, workshop] = await Promise.all([
          this.orderQuery.getOpsQueueCounts(user),
          this.operations.getWorkshop(),
        ]);
        return { summary: this.summarizeOpsCounts(ops, workshop) };
      }
      case 'order_requests_queue': {
        const [counts, list] = await Promise.all([
          this.orderRequests.counts(),
          this.orderRequests.list({ view: 'open', page: 1, limit: 5 }),
        ]);
        return { summary: this.summarizeOrderRequests(counts, list) };
      }
      case 'nearest_free_drivers': {
        const ref = call.params?.orderRef?.trim();
        if (!ref) throw new Error('orderRef parametri kerak (#452)');
        const order = await this.orderQuery.findAssistantSummary(ref, user);
        let nearest: Awaited<ReturnType<DriverTrackingService['nearestFree']>>;
        try {
          nearest = await this.driverTracking.nearestFree(order.id);
        } catch {
          return {
            summary: `№ ${order.orderNumber} olib kelish navbatida emas yoki mijoz manzili yo‘q — eng yaqin haydovchini hisoblab bo‘lmadi.`,
            links: [orderNavLink(order.id, order.orderNumber)],
          };
        }
        const drivers = nearest.drivers.map((d) => ({
          id: d.id,
          name: d.fullName,
        }));
        return {
          summary: this.summarizeNearestDrivers(order.orderNumber, nearest),
          links: [orderNavLink(order.id, order.orderNumber)],
          drivers,
        };
      }
      case 'packaging_racks': {
        const racks = await this.orderQuery.getPackagingRacks();
        return { summary: this.summarizePackagingRacks(racks) };
      }
      case 'readiness_status': {
        const board = await this.readiness.get();
        return { summary: this.summarizeReadiness(board) };
      }
      case 'quality_stats': {
        const stats = await this.followUps.getQualityStats();
        return { summary: this.summarizeQualityStats(stats) };
      }
      case 'rewash_open': {
        const workshop = await this.operations.getWorkshop();
        return { summary: this.summarizeRewashOpen(workshop) };
      }
      case 'subscription_status': {
        const status = await this.subscriptions.getMyStatus();
        return { summary: this.summarizeSubscription(status) };
      }
      case 'services_catalog': {
        return { summary: priceListText(await this.servicesCatalog.catalog()) };
      }
      case 'incentives_progress': {
        const rows = await this.incentives.progress(user);
        return { summary: this.summarizeIncentives(rows) };
      }
      case 'my_staff_cash': {
        const [handovers, liabilities] = await Promise.all([
          this.payments.findMyPendingHandovers(user),
          this.waivers.summarizeMyLiabilities(user),
        ]);
        return {
          summary: this.summarizeMyStaffCash(handovers, liabilities),
        };
      }
      default: {
        // `call.name` bu yerda `never` — switch to‘liq qamrab olingan.
        const unknownName: string = call.name;
        throw new Error(`Noma’lum tool: ${unknownName}`);
      }
    }
  }

  private insightPayload(r: InsightResult): {
    summary: string;
    links?: AssistantNavLink[];
  } {
    const links = [
      ...(r.orders ?? [])
        .slice(0, 3)
        .map((o) => orderNavLink(o.id, o.orderNumber)),
      ...(r.customers ?? [])
        .slice(0, 3)
        .map((c) => customerNavLink(c.id, c.name)),
    ];
    return { summary: r.summary, links: links.length ? links : undefined };
  }

  private summarizeStaff(
    w: Awaited<ReturnType<ReportsService['getWorkforce']>>,
    period: string,
    showPay: boolean,
  ): string {
    const active = w.rows.filter(
      (r) =>
        Number(r.workCount) > 0 ||
        r.itemsCounted + r.itemsReturned > 0 ||
        r.pickupCount + r.deliveryCount > 0 ||
        r.orderCount > 0 ||
        r.paymentsRecorded > 0,
    );
    if (active.length === 0)
      return `Xodimlar ishi (davr: ${period}): faol xodim yo‘q.`;
    const lines = active.slice(0, 15).map((r) => {
      const parts = [
        r.itemsCounted + r.itemsReturned > 0
          ? `buyum ${r.itemsCounted}, qayta yuvish ${r.rewashRate}%`
          : '',
        r.pickupCount > 0 ? `olib kelgan ${r.pickupCount}` : '',
        r.deliveryCount > 0
          ? `yetkazgan ${r.deliveryCount}${r.onTimeRate !== null ? ` (o‘z vaqtida ${r.onTimeRate}%)` : ''}`
          : '',
        r.orderCount > 0
          ? `buyurtma ochgan ${r.orderCount}, bekor ${r.ordersCancelled}`
          : '',
        Number(r.cashCollected) > 0
          ? `yig‘gan pul ${formatSom(r.cashCollected)}`
          : '',
        r.paymentsRecorded > 0
          ? `to‘lov qabul qilgan ${r.paymentsRecorded} ta`
          : '',
        showPay && Number(r.earned) > 0
          ? `ish haqi ${formatSom(r.earned)}`
          : '',
      ].filter(Boolean);
      const role = ROLE_LABELS[r.role] ?? r.role;
      return `- ${this.safeText(r.workerName, 40)} (${role}): ${parts.join(', ')}`;
    });
    return [`Xodimlar ishi (davr: ${period}):`, ...lines].join('\n');
  }

  private summarizeServices(
    s: Awaited<ReturnType<ReportsService['getServicesReport']>>,
    period: string,
    seesMoney: boolean,
  ): string {
    const rows = s.rows.filter((r) => r.itemCount > 0 || Number(r.revenue) > 0);
    if (rows.length === 0) return `Xizmatlar (davr: ${period}): ma'lumot yo‘q.`;
    if (!seesMoney) {
      return [
        `Xizmatlar (davr: ${period}):`,
        MONEY_CLOSED,
        ...[...rows]
          .sort((a, b) => b.itemCount - a.itemCount)
          .slice(0, 12)
          .map(
            (r) =>
              `- ${this.safeText(r.name, 40)}: ${r.itemCount} ta buyum, qayta yuvish ${r.rewashRate}%`,
          ),
      ].join('\n');
    }
    return [
      `Xizmatlar (davr: ${period}), jami tushum ${formatSom(s.totalRevenue)}:`,
      ...rows
        .slice(0, 12)
        .map(
          (r) =>
            `- ${this.safeText(r.name, 40)}: tushum ${formatSom(r.revenue)} (${r.share}%), ` +
            `${r.itemCount} ta buyum, o‘rtacha narx ${formatSom(r.avgPrice)}, qayta yuvish ${r.rewashRate}%`,
        ),
    ].join('\n');
  }

  private summarizePnl(
    p: Awaited<ReturnType<ReportsService['getPnl']>>,
    period: string,
  ): string {
    const cats = (p.expensesByCategory ?? [])
      .slice(0, 6)
      .map(
        (c) =>
          `${EXPENSE_CATEGORY_LABEL_UZ[c.category] ?? c.category}: ${formatSom(c.total)}`,
      )
      .join(', ');
    return [
      `Foyda va zarar (davr: ${period}):`,
      `- Tushum: ${formatSom(p.revenue)}, chiqim: ${formatSom(p.totalExpenses)}`,
      `- Foyda: ${formatSom(p.profit)}, marja: ${p.margin}%`,
      cats ? `- Chiqim toifalari: ${cats}` : '',
      `- Chegirmalar: ${formatSom(p.discounts)}, kechishlar: ${formatSom(p.totalWaived)}, bekor qilish zarari: ${formatSom(p.cancelLoss)}`,
      `- Kassa kamomadi: ${formatSom(p.cashShortage)}, ortiqcha: ${formatSom(p.cashSurplus)}`,
      `- Mijozlar qarzi: ${formatSom(p.debt)}`,
    ]
      .filter(Boolean)
      .join('\n');
  }

  private customerLinksFromRows(
    rows: Array<{ id?: string; fullName?: string }> | undefined,
  ): AssistantNavLink[] {
    return (rows ?? [])
      .filter((r) => r.id)
      .slice(0, 4)
      .map((r) => customerNavLink(r.id as string, r.fullName ?? 'Mijoz'));
  }

  /** Xodimning ochiq eslatma va kuzatuvlari (AI orqali qo'yilgan). */
  private async myAlerts(user: AuthUser): Promise<string> {
    const [rem, watches, metrics] = await Promise.all([
      this.reminders.listOpen(user),
      this.orderWatches.listOpen(user),
      this.metricWatches.listOpen(user),
    ]);
    if (rem.length + watches.length + metrics.length === 0) {
      return 'Ochiq eslatma ham, kuzatuv ham yo‘q. Ular AI chatida qo‘yiladi («30 daqiqadan keyin … eslat», «№ 12 holati o‘zgarsa xabar ber»).';
    }
    const lines = ['Ochiq eslatma va kuzatuvlar (faqat shu xodimniki):'];
    for (const r of rem) {
      const whose = r.forName
        ? ` (${r.forName} ga qo‘yganman)`
        : r.fromName
          ? ` (menga ${r.fromName} qo‘ygan)`
          : '';
      lines.push(
        `- ${r.report ? 'O‘zi keladigan hisobot' : 'Eslatma'}: «${r.text}»${whose} — ${r.repeat ? `${REPEAT_UZ[r.repeat]}, keyingisi ` : ''}${tashkentWhen(r.dueAt)}`,
      );
    }
    for (const w of watches) {
      lines.push(
        w.kind === 'reaches' && w.target
          ? `- № ${w.orderNumber} ${REACH_UZ[w.target]} xabar (${tashkentWhen(w.dueAt)} gacha)`
          : w.kind === 'changes'
            ? `- № ${w.orderNumber} holati o‘zgarsa xabar (${tashkentWhen(w.dueAt)} gacha)`
            : `- № ${w.orderNumber} ${tashkentWhen(w.dueAt)} da hamon shu holatda bo‘lsa xabar`,
      );
    }
    for (const m of metrics) {
      lines.push(
        `- Ko‘rsatkich: ${METRIC_LABEL_UZ[m.metric]} ${m.direction === 'below' ? 'dan kam' : 'dan oshsa'} — chegara ${m.threshold}`,
      );
    }
    lines.push(
      'O‘chirish — chatda «eslatmani bekor qil» / «kuzatuvni to‘xtat» (tasdiq kartasi chiqadi) yoki «Eslatmalar» ro‘yxatida. Eslatma matni va vaqti ham o‘sha ro‘yxatda o‘zgartiriladi.',
    );
    return lines.join('\n');
  }

  /**
   * Pul qatorlari ekrandagidek: tushum va kechish — faqat rahbar va kassir
   * (`canAccessFinance`; menejer va operator bosh sahifasida yo'q), qarz —
   * qarzdorlar bilan ishlaydigan operatorga ham. Ilgari menejerga AI
   * bugungi va jami tushumni aytib yuborardi.
   */
  private summarizeDashboard(
    d: Awaited<ReturnType<ReportsService['getDashboard']>>,
    role: UserRole,
  ) {
    const money = role === UserRole.COMPANY_ADMIN || role === UserRole.CASHIER;
    const debt = money || role === UserRole.OPERATOR;
    return [
      'Bosh sahifa (joriy vaqt mintaqasida «bugun»):',
      `- Bugun yangi buyurtmalar: ${d.todayOrders}`,
      `- Bugun yopilgan: ${d.todayCompleted}`,
      `- Bugun yangi mijozlar: ${d.todayNewCustomers}`,
      money ? `- Bugungi kirim: ${formatSom(d.todayRevenue)}` : '',
      `- Ochiq buyurtmalar (jami): ${d.pendingOrders} (tsex: ${d.pendingWorkshop}, joyida: ${d.pendingOnSite})`,
      `- Jami buyurtmalar: ${d.totalOrders}, yopilgan: ${d.completedOrders}`,
      `- Mijozlar: ${d.totalCustomers}`,
      money ? `- Jami daromad (to‘langan): ${formatSom(d.totalRevenue)}` : '',
      debt ? `- Jami qarz: ${formatSom(d.totalDebt)}` : '',
      money ? `- Jami kechilgan: ${formatSom(d.totalWaived)}` : '',
      `- Tsex KPI buyumlari (yuvilgan): ${d.washerKpiItems}`,
      money
        ? ''
        : '- Pul ko‘rsatkichlari (tushum, daromad) bu lavozimga ko‘rsatilmaydi — so‘ralsa shuni ayting, raqam aytmang.',
    ]
      .filter(Boolean)
      .join('\n');
  }

  private summarizeFinance(
    f: Awaited<ReturnType<ReportsService['getFinanceSummary']>>,
  ) {
    return [
      'Moliya jamlanmasi (korxona bo‘yicha, barcha vaqt):',
      `- Jami kirim: ${f.totalRevenue} so‘m`,
      `- Tasdiqlangan chiqimlar: ${f.totalExpenses} so‘m`,
      `- Sof foyda (kirim − chiqim): ${f.netProfit} so‘m`,
      `- Mijoz qarzi: ${f.totalDebt} so‘m`,
      `- Kechilgan summalar: ${f.totalWaived} so‘m (${f.waiverCount} marta)`,
      `- Kirim usullari: naqd ${f.revenueByMethod.cash}, Click ${f.revenueByMethod.click} so‘m`,
    ].join('\n');
  }

  private summarizeOverview(
    o: Awaited<ReturnType<ReportsService['getOverview']>>,
    period: string,
    seesMoney: boolean,
  ) {
    const k = o.kpi;
    const topSvc = (o.topServices ?? [])
      .slice(0, 3)
      .map(
        (s: { name: string; revenue: string }) =>
          `${this.safeText(s.name, 40)}: ${s.revenue}`,
      )
      .join('; ');
    const topWrk = (o.topWorkers ?? [])
      .slice(0, 3)
      .map(
        (w: { name: string; earned: string }) =>
          `${this.safeText(w.name, 40)}: ${w.earned}`,
      )
      .join('; ');

    return [
      `Biznes sharhi (davr: ${period}):`,
      ...(seesMoney
        ? [
            `- Daromad: ${k.revenue} so‘m (o‘sish: ${k.revenueGrowth}%)`,
            `- Foyda: ${k.profit} so‘m, marja: ${k.margin}%`,
          ]
        : [MONEY_CLOSED]),
      `- Buyurtmalar: ${k.orders}, yopilgan: ${k.completed}`,
      seesMoney ? `- O‘rtacha chek: ${k.avgCheck} so‘m` : null,
      `- Yangi mijozlar: ${k.newCustomers}`,
      seesMoney
        ? `- Qarz: ${k.debt} so‘m, undirilmagan: ${k.unpaid} so‘m`
        : null,
      `- Jarayondagi ish: ${k.wipOpen}`,
      `- Tezkor ulushi: ${k.expressShare}%`,
      seesMoney && topSvc ? `- Top xizmatlar: ${topSvc}` : null,
      topWrk ? `- Top xodimlar (haq): ${topWrk}` : null,
    ]
      .filter(Boolean)
      .join('\n');
  }

  private summarizeOrdersReport(
    r: Awaited<ReturnType<ReportsService['getOrdersReport']>>,
    period: string,
  ) {
    const statusLine = (r.statusCounts ?? [])
      .slice(0, 8)
      .map(
        (s: { status: string; count: number }) =>
          `${statusLabelUz(s.status)}: ${s.count}`,
      )
      .join(', ');

    return [
      `Buyurtmalar tahlili (davr: ${period}):`,
      `- Yaratilgan: ${r.created}, yopilgan: ${r.completed}`,
      `- Bekor: ${r.cancelled.count} ta (${r.cancelled.value} so‘m)`,
      `- Rewash foizi: ${r.rewash.rate}% (${r.rewash.returned}/${r.rewash.counted + r.rewash.returned})`,
      `- Yetkazilgan: ${r.delivery.deliveredCount}, o‘z vaqtida: ${r.delivery.onTimeRate ?? '—'}%`,
      `- O‘rtacha yetkazish vaqti: ${r.delivery.avgLeadTimeHours} soat`,
      `- Jarayondagi ish: ${r.wipOpen}`,
      statusLine ? `- Holat bo‘yicha: ${statusLine}` : null,
      `- Bosqich vaqtlari (soat): qabul ${r.stages.pickupLag}, yuvish ${r.stages.wash}, qadoq ${r.stages.package}, yetkazish ${r.stages.delivery}`,
    ]
      .filter(Boolean)
      .join('\n');
  }

  private summarizeTasks(data: Record<string, unknown>) {
    const lines = ['Vazifalar xulosasi (hozirgi holat):'];
    // Manba `unknown` — to‘g‘ridan-to‘g‘ri qo‘shsak promptga «[object Object]»
    // tushib, AI raqam o‘rniga axlat ko‘radi.
    const n = (value: unknown): string => {
      const num = Number(value);
      return Number.isFinite(num) ? String(num) : '0';
    };

    if ('queueItems' in data) {
      lines.push(`- Navbatdagi buyumlar: ${n(data.queueItems)}`);
    }
    if ('queuedItems' in data) {
      lines.push(
        `- Navbatda: ${n(data.queuedItems)}, yuvilmoqda: ${n(data.washingItems)}`,
      );
    }
    if ('doneToday' in data) {
      lines.push(`- Bugun bajarilgan: ${n(data.doneToday)}`);
    }
    if ('pickupTasks' in data) {
      lines.push(
        `- Olib kelish vazifalari: ${n(data.pickupTasks)}, bajarilgan: ${n(data.pickupDoneTasks)}`,
      );
    }
    if ('deliveryTasks' in data) {
      lines.push(
        `- Yetkazish vazifalari: ${n(data.deliveryTasks)}, bugun yetkazilgan: ${n(data.deliveredToday)}`,
      );
    }
    if ('pendingCashCount' in data) {
      lines.push(
        `- Kassaga topshirilmagan naqd: ${n(data.pendingCashCount)} ta (${n(data.pendingCashAmount)} so‘m)`,
      );
    }
    if ('onSiteStages' in data && data.onSiteStages) {
      lines.push(`- Joyida bosqichlar: ${JSON.stringify(data.onSiteStages)}`);
    }

    return lines.join('\n');
  }

  private summarizeOrder(
    o: Awaited<ReturnType<OrderQueryService['findAssistantSummary']>>,
  ) {
    const lines = [
      `Buyurtma № ${o.orderNumber}:`,
      `- Holat: ${statusLabelUz(o.status)}`,
      // Joyida yuvishda tur yo'q — «turi: null» deb yozsak model uni
      // haqiqiy qiymatdek o'qib, javobda takrorlab yuborardi.
      `- Ish turi: ${ORDER_MODE_UZ[o.fulfillmentMode] ?? o.fulfillmentMode}${o.orderType ? `, ${ORDER_TYPE_UZ[o.orderType] ?? o.orderType}` : ''}${
        o.isUrgent ? ' (SHOSHILINCH)' : ''
      }`,
      `- Mijoz: ${this.safeText(o.customerName)}`,
      `- Summa: ${o.totalAmount} so‘m, to‘langan: ${o.paidAmount}${Number(o.waivedAmount) > 0 ? `, kechilgan: ${o.waivedAmount}` : ''}, qoldiq: ${o.remainingAmount}`,
      `- Buyumlar: ${o.itemCount} ta`,
    ];
    if (o.driverName) {
      lines.push(`- Olib keluvchi haydovchi: ${this.safeText(o.driverName)}`);
    }
    if (o.deliveryDriverName) {
      lines.push(
        `- Yetkazuvchi haydovchi: ${this.safeText(o.deliveryDriverName)}`,
      );
    }
    lines.push(`- Yaratilgan: ${this.fmtDate(o.createdAt)}`);
    if (o.pickedUpAt)
      lines.push(`- Olib ketilgan: ${this.fmtDate(o.pickedUpAt)}`);
    // Oraliq so'z bilan («Ertaga, kun davomida») — model «00:00» ni
    // kelishilgan soat deb aytmasin.
    const pickupWhen = timeWindowLabel(orderWindow(o, 'pickup'), 'uz', null);
    if (pickupWhen && o.status === OrderLifecycleStatus.PENDING) {
      lines.push(`- Olib ketish kelishilgan vaqt: ${pickupWhen}`);
    }
    const deliveryWhen = timeWindowLabel(
      orderWindow(o, 'delivery'),
      'uz',
      null,
    );
    if (deliveryWhen) lines.push(`- Yetkazish vaqti: ${deliveryWhen}`);
    if (o.onSiteScheduledAt && !o.completedAt) {
      lines.push(`- Tashrif vaqti: ${this.fmtDate(o.onSiteScheduledAt)}`);
    }
    // «Qachon tayyor bo'ladi?» — ilgari muddat berilmasdi va AI bazada turgan
    // sanani «ko'rsatilmagan» derdi (2026-12-25).
    if (!o.readyAt && !o.completedAt && !o.cancelledAt) {
      const late = o.promisedAt ? Date.now() - o.promisedAt.getTime() : 0;
      lines.push(
        o.promisedAt
          ? `- Tayyor bo‘lish muddati: ${this.fmtDate(o.promisedAt)}${late > 0 ? ` — O‘TIB KETGAN (${hoursText(late / 3_600_000)} oldin). Mijozga bu sanani va’da qilib aytmang: uzr so‘rab, yangi vaqtni tsex bilan aniqlang` : ''}`
          : '- Tayyor bo‘lish muddati belgilanmagan',
      );
    } else if (o.readyAt && !o.completedAt && !o.cancelledAt) {
      lines.push(`- Tayyor bo‘lgan: ${this.fmtDate(o.readyAt)}`);
    }
    if (o.deliveredAt)
      lines.push(`- Yetkazilgan: ${this.fmtDate(o.deliveredAt)}`);
    if (o.completedAt) lines.push(`- Yopilgan: ${this.fmtDate(o.completedAt)}`);
    if (o.cancelledAt) {
      lines.push(`- Bekor qilingan: ${this.fmtDate(o.cancelledAt)}`);
      if (o.cancelReason) {
        lines.push(`- Sabab: ${this.safeText(o.cancelReason, 120)}`);
      }
    }
    if (o.isDeliveryLate) {
      lines.push('- ⚠ Yetkazish vaqti o‘tgan');
    }
    if (o.stageElapsedMinutes != null && o.stageElapsedMinutes >= 60) {
      lines.push(
        // «171 soat» emas, «7 kun 3 soat» — model raqamni shundayligicha ko'chiradi.
        `- Joriy bosqichda: ~${hoursText(o.stageElapsedMinutes / 60)}`,
      );
    }
    if (o.delayHints?.length) {
      lines.push(
        '- Tahlil:',
        ...o.delayHints.map((h: string) => `  • ${this.safeText(h, 160)}`),
      );
    }
    return lines.join('\n');
  }

  private async unpaidOpenOrders(
    search: string,
    shown: string,
  ): Promise<{ summary: string; links?: AssistantNavLink[] }> {
    const list = await this.orderQuery.findAll(
      Object.assign(new OrdersListQueryDto(), {
        page: 1,
        limit: 5,
        search,
        open: true,
      }),
    );
    const rows = (
      list.data as Array<{
        id: string;
        orderNumber: number;
        status: string;
        totalAmount: string;
        paidAmount: string;
        waivedAmount: string;
        customer?: { fullName?: string } | null;
      }>
    ).map((o) => ({
      ...o,
      due:
        Number(o.totalAmount) - Number(o.paidAmount) - Number(o.waivedAmount),
    }));
    if (!rows.length) {
      return {
        summary: `Qarz qidiruv («${this.safeText(shown, 40)}»): yopilgan buyurtmalar qarzi ham, ochiq buyurtmasi ham topilmadi.`,
      };
    }
    return {
      summary: [
        `«${this.safeText(shown, 40)}» — yopilgan buyurtmalar bo‘yicha QARZI YO‘Q. Ochiq buyurtmalaridagi to‘lanmagan summa (bu hali qarz emas, buyurtma sahifasida qabul qilinadi):`,
        ...rows.map(
          (o) =>
            `- № ${o.orderNumber}, ${this.safeText(o.customer?.fullName, 30)}: ${o.due > 0 ? `${o.due.toFixed(2)} so‘m` : 'to‘langan'}, holat: ${statusLabelUz(o.status)}`,
        ),
      ].join('\n'),
      links: rows.slice(0, 3).map((o) => orderNavLink(o.id, o.orderNumber)),
    };
  }

  private summarizeDebtorsSummary(
    d: Awaited<ReturnType<CustomersService['getDebtorsSummary']>>,
  ) {
    return [
      'Qarzdorlar jamlanmasi:',
      `- Jami qarz: ${d.totalDebt} so‘m`,
      `- Qarzdorlar soni: ${d.debtorCount}`,
      `- Muddati o‘tgan: ${d.overdueCount} ta (${d.overdueAmount} so‘m)`,
    ].join('\n');
  }

  private summarizeDebtorsTop(
    result: Awaited<ReturnType<CustomersService['findDebtors']>>,
    overdueOnly: boolean,
    search?: string,
  ) {
    const title = search
      ? `Qarz qidiruv («${this.safeText(search, 40)}»):`
      : overdueOnly
        ? 'Eng katta qarzdorlar (muddati o‘tgan):'
        : 'Eng katta qarzdorlar:';
    const rows = (result.data ?? []).slice(0, 8);
    if (rows.length === 0) {
      return `${title}\nTopilmadi.`;
    }
    const lines = rows.map(
      (r: {
        fullName: string;
        debtBalance: string;
        overdue: boolean;
        unpaidOrders: number;
      }) =>
        `- ${this.safeText(r.fullName)}: ${String(r.debtBalance)} so‘m${r.overdue ? ' (muddati o‘tgan)' : ''}${r.unpaidOrders ? `, ${r.unpaidOrders} ta ochiq buyurtma` : ''}`,
    );
    return [
      title,
      ...lines,
      `(Jami ${result.meta?.total ?? rows.length} ta)`,
    ].join('\n');
  }

  private summarizeCustomerLookup(
    result: Awaited<ReturnType<CustomersService['findAll']>>,
    search: string,
  ) {
    const title = `Mijoz qidiruv («${this.safeText(search, 40)}»):`;
    const rows = (result.data ?? []).slice(0, 5);
    if (rows.length === 0) {
      return `${title}\nTopilmadi.`;
    }
    const lines = rows.map((c) => {
      const debt = Number(c.debtBalance ?? 0);
      const due = c.debtDueAt ? ` , va'da: ${this.fmtDate(c.debtDueAt)}` : '';
      return `- ${this.safeText(c.fullName)}: tel ${maskPhone(c.phoneNumber)}, qarz ${debt.toFixed(2)} so‘m${due}`;
    });
    return [
      title,
      ...lines,
      `(Jami ${result.meta?.total ?? rows.length} ta)`,
      'Eslatma: javobda telefonni to‘liq yozmang, faqat maska.',
    ].join('\n');
  }

  private summarizeFinanceIncome(
    result: Awaited<ReturnType<ReportsService['getIncome']>>,
    totals: Awaited<ReturnType<ReportsService['getIncomeTotals']>>,
    period: string,
  ) {
    const rows = result.data ?? [];
    // JAMI — butun davr bo'yicha (sahifadagi 8 ta emas): ilgari model
    // ro'yxatning birinchi sahifasi summasini «tushum» deb aytishi mumkin edi.
    const sum = (list: typeof totals) => list.reduce((s, r) => s + r.amount, 0);
    const count = (list: typeof totals) =>
      list.reduce((s, r) => s + r.count, 0);
    const confirmed = totals.filter(
      (r) => r.status === (PaymentStatus.COMPLETED as string),
    );
    const pending = totals.filter(
      (r) => r.status === (PaymentStatus.PENDING as string),
    );
    const byMethod = new Map<string, number>();
    for (const r of confirmed) {
      byMethod.set(
        r.paymentMethod,
        (byMethod.get(r.paymentMethod) ?? 0) + r.amount,
      );
    }
    const lines = [
      `Kirim (davr: ${period}):`,
      `- Jami tasdiqlangan: ${formatSom(sum(confirmed))} (${count(confirmed)} ta to‘lov)`,
      byMethod.size
        ? `- Usul bo‘yicha: ${[...byMethod].map(([m, a]) => `${m} ${formatSom(a)}`).join(', ')}`
        : '',
      count(pending)
        ? `- Kassaga topshirilishi/tasdiq kutilmoqda: ${formatSom(sum(pending))} (${count(pending)} ta)`
        : '',
      rows.length ? 'Oxirgi to‘lovlar:' : '',
    ].filter(Boolean);
    for (const r of rows.slice(0, 6)) {
      lines.push(
        `- № ${r.orderNumber} ${this.safeText(r.customerName)}: ${r.amount} (${r.paymentMethod}, ${r.status})`,
      );
    }
    return lines.join('\n');
  }

  private summarizeExpensesSummary(
    s: Awaited<ReturnType<ExpensesService['getSummary']>>,
  ) {
    const cats = (s.byCategory ?? [])
      .slice(0, 5)
      .map(
        (c) =>
          `${EXPENSE_CATEGORY_LABEL_UZ[c.category] ?? c.category}: ${c.total}`,
      )
      .join('; ');
    return [
      'Chiqimlar jamlanmasi:',
      `- Tasdiqlangan: ${s.totalApproved} so‘m`,
      `- Tasdiq kutayotgan: ${s.pendingCount} ta (${s.pendingAmount} so‘m)`,
      `- Qaytarilmagan (xodim to‘lagan): ${s.unreimbursedCount} ta (${s.unreimbursedAmount} so‘m)`,
      cats ? `- Kategoriya (tasdiqlangan): ${cats}` : null,
    ]
      .filter(Boolean)
      .join('\n');
  }

  private summarizeExpensesPeriod(
    result: Awaited<ReturnType<ExpensesService['list']>>,
    period: string,
    status?: string,
  ) {
    const rows = result.data ?? [];
    const totalAmt = rows.reduce(
      (s: number, r: { amount: number | string }) => s + Number(r.amount),
      0,
    );
    const lines = [
      `Chiqimlar (davr: ${period}${status ? `, holat: ${EXPENSE_STATUS_UZ[status] ?? status}` : ''}):`,
      `- Ko‘rsatilgan: ${rows.length} / jami ${result.meta?.total ?? rows.length} ta`,
      `- Ko‘rsatilganlar summasi: ${totalAmt.toFixed(2)} so‘m`,
    ];
    for (const r of rows.slice(0, 6)) {
      const row = r as {
        amount: number | string;
        category: string;
        status: string;
        note?: string | null;
      };
      const note = row.note ? ` — ${this.safeText(row.note, 40)}` : '';
      lines.push(
        `- ${row.amount} so‘m (${EXPENSE_CATEGORY_LABEL_UZ[row.category] ?? this.safeText(row.category, 40)}, ${EXPENSE_STATUS_UZ[row.status] ?? row.status})${note}`,
      );
    }
    return lines.join('\n');
  }

  private summarizeCustomersReport(
    r: Awaited<ReturnType<ReportsService['getCustomersReport']>>,
    period: string,
  ) {
    const top = (r.topCustomers ?? [])
      .slice(0, 3)
      .map(
        (c: { name: string; revenue: string; orders: number }) =>
          `${this.safeText(c.name)}: ${c.revenue} (${c.orders} buyurtma)`,
      )
      .join('; ');
    const debtors = (r.topDebtors ?? [])
      .slice(0, 3)
      .map(
        (d: { name: string; balance: string }) =>
          `${this.safeText(d.name)}: ${d.balance}`,
      )
      .join('; ');

    return [
      `Mijozlar hisoboti (davr: ${period}):`,
      `- Yangi mijozlar: ${r.newCustomers}, buyurtma bergan mijozlar jami: ${r.totalCustomers} (bazada yozilgan, lekin hali buyurtma bermaganlar kirmaydi)`,
      `- Takroriy buyurtma ulushi: ${r.repeatRate ?? '—'}%`,
      `- Qarz aging: joriy ${r.debtAging.current}, 7 kun ${r.debtAging.d7}, 30 kun ${r.debtAging.d30}, 30+ ${r.debtAging.d30plus} so‘m`,
      r.quality
        ? `- Sifat qo‘ng‘iroqlari: ${r.quality.total}, shikoyat: ${r.quality.complaints} (${r.quality.complaintRate ?? '—'}%)`
        : null,
      top ? `- Top mijozlar: ${top}` : null,
      debtors ? `- Top qarzdorlar: ${debtors}` : null,
    ]
      .filter(Boolean)
      .join('\n');
  }

  private summarizePendingOrders(
    p: Awaited<ReturnType<OrderQueryService['getPendingOrdersSummary']>>,
    /** Qarzni ko'radigan rollar (`customer_debt_search`). */
    seesDebt: boolean,
  ) {
    const statusLine = (p.byStatus ?? [])
      .map(
        (s: { status: string; count: number }) =>
          `${statusLabelUz(s.status)}: ${s.count}`,
      )
      .join(', ');
    return [
      'Ochiq buyurtmalar (yopilmagan):',
      `- Jami ochiq: ${p.totalOpen}`,
      `- Kechikkan yetkazish (vaqt o‘tgan): ${p.lateDelivery}`,
      `- Tayyor bo‘lish yoki tashrif muddati o‘tgan (KECHIKKAN buyurtma): ${p.overdue}`,
      `- Ochilganiga 7 kundan oshgan: ${p.staleOver7Days} (bu kechikkan degani EMAS)`,
      `- Tezkor ochiq: ${p.expressOpen}`,
      seesDebt
        ? `- Ochiq buyurtmalarda hali to‘lanmagan pul: ${p.unpaidAmount} so‘m (bu qarz emas)${p.unpriced ? `; ${p.unpriced} tasining summasi hali hisoblanmagan` : ''}`
        : null,
      statusLine ? `- Holat bo‘yicha: ${statusLine}` : null,
    ]
      .filter(Boolean)
      .join('\n');
  }

  private filterVehicles(rows: VehicleView[], search: string): VehicleView[] {
    const needle = search.replace(/\s+/g, '').toUpperCase();
    const nameNeedle = search.trim().toLowerCase();
    return rows.filter((v) => {
      const plate = (v.plateNumber ?? '').replace(/\s+/g, '').toUpperCase();
      const name = (v.name ?? '').toLowerCase();
      return (
        (plate && (plate.includes(needle) || needle.includes(plate))) ||
        (nameNeedle.length >= 2 && name.includes(nameNeedle))
      );
    });
  }

  /**
   * Oxirgi GPS nuqtalarining joy nomi (kesh). Keshda yo‘q bo‘lsa fon
   * so‘rovi ketadi — birinchi javobda koordinata beriladi.
   */
  private async resolveVehiclePlaces(rows: VehicleView[]): Promise<{
    byId: Map<string, string | null>;
    pending: boolean;
  }> {
    const withFix = rows.filter((v) => v.last);
    if (withFix.length === 0) {
      return { byId: new Map(), pending: false };
    }
    const { places, pending } = await this.geoPlaces.names(
      withFix.map((v) => ({ lat: v.last!.lat, lng: v.last!.lng })),
    );
    const byId = new Map<string, string | null>();
    withFix.forEach((v, i) => byId.set(v.id, places[i]?.name ?? null));
    return { byId, pending };
  }

  private vehicleStatusLine(
    v: VehicleView,
    now: number,
    placeName: string | null | undefined,
  ): string {
    const plate = v.plateNumber || 'raqamsiz';
    const title = `${this.safeText(v.name, 28)} (${plate})`;
    if (!v.tracker) {
      return `${title}: tracker yo‘q — xaritada ko‘rinmaydi`;
    }
    const state = vehicleMapState(v.last, now);
    const ago = v.last
      ? this.agoMinutesText(
          Math.max(
            0,
            Math.round((now - new Date(v.last.recordedAt).getTime()) / 60_000),
          ),
        )
      : '';
    const speed = v.last ? vehicleSpeedKmh(v.last.speed) : 0;
    const stateText =
      state === 'moving'
        ? `yuryapti · ${speed} km/soat`
        : state === 'parked'
          ? v.last?.ignition
            ? `to‘xtab turibdi (dvigatel yoniq) · ${ago}`
            : `to‘xtab turibdi · ${ago}`
          : state === 'lost'
            ? `signal uzildi (yurib turgan edi) · ${ago}`
            : state === 'offline'
              ? `signal yo‘q · ${ago || '24 soatdan ortiq'}`
              : 'hali signal kelmagan';
    const driver = v.driver
      ? `haydovchi: ${this.safeText(v.driver.fullName, 32)}`
      : 'haydovchi biriktirilmagan';
    let place = '';
    if (placeName) {
      place = `; joyi: ${this.safeText(placeName, 100)}`;
    } else if (v.last) {
      place = `; joyi (koordinata): ${v.last.lat.toFixed(5)}, ${v.last.lng.toFixed(5)}`;
    }
    return `${title}: ${stateText}; ${driver}${place}`;
  }

  private agoMinutesText(minutes: number): string {
    if (minutes < 1) return 'hozir';
    if (minutes < 60) return `${minutes} daqiqa oldin`;
    if (minutes < 48 * 60) return `${Math.floor(minutes / 60)} soat oldin`;
    return `${Math.floor(minutes / 1440)} kun oldin`;
  }

  private summarizeVehicles(
    rows: VehicleView[],
    search: string | undefined,
    places: { byId: Map<string, string | null>; pending: boolean },
    totalMatched: number,
  ): string {
    const now = Date.now();
    if (search && totalMatched === 0) {
      return `«${this.safeText(search, 24)}» bo‘yicha mashina topilmadi. Mashinalar sahifasidan tekshiring.`;
    }
    if (rows.length === 0) {
      return 'Korxonada faol mashina yo‘q.';
    }
    const head = search
      ? `Mashina qidiruvi («${this.safeText(search, 24)}»), ${totalMatched} ta:`
      : `Avtopark: ${totalMatched} ta mashina:`;
    const lines = rows.map(
      (v) => `- ${this.vehicleStatusLine(v, now, places.byId.get(v.id))}`,
    );
    const note = places.pending
      ? 'Eslatma: ba’zi joy nomlari hali tayyorlanmoqda — yuqorida koordinata bor; birozdan keyin mahalla/ko‘cha nomi ham chiqadi.'
      : null;
    return [head, ...lines, note].filter(Boolean).join('\n');
  }

  private summarizeDriversLive(
    live: Awaited<ReturnType<DriverTrackingService['live']>>,
    onRoadOnly: boolean,
  ): string {
    const drivers = onRoadOnly
      ? live.drivers.filter((d) => d.onRoad)
      : live.drivers;
    const onRoad = live.drivers.filter((d) => d.onRoad).length;
    const vehicleByDriver = new Map(
      live.vehicles
        .filter((v) => v.driver)
        .map((v) => [v.driver!.id, v] as const),
    );
    const lines = drivers.slice(0, 15).map((d) => {
      const v = vehicleByDriver.get(d.id);
      const vehicle = v
        ? `${this.safeText(v.name, 20)}${v.plateNumber ? ` · ${v.plateNumber}` : ''}`
        : 'mashinasiz';
      const orders = d.onRoad
        ? `${d.orders.length} ta buyurtma yo‘lda`
        : 'yo‘lda emas';
      const place = d.last
        ? `joy: ${this.agoMinutesText(
            Math.max(
              0,
              Math.round(
                (Date.now() - new Date(d.last.recordedAt).getTime()) / 60_000,
              ),
            ),
          )}`
        : 'joy yo‘q';
      return `- ${this.safeText(d.fullName, 32)}: ${orders}; ${vehicle}; ${place}`;
    });
    return [
      `Haydovchilar: ${live.drivers.length} ta, yo‘lda ${onRoad} ta; navbatda ${live.pool.length} ta buyurtma.`,
      ...(lines.length ? lines : ['- Ro‘yxat bo‘sh.']),
    ].join('\n');
  }

  private summarizeWarehouse(
    c: Awaited<ReturnType<OrderQueryService['getWarehouseCounts']>>,
  ): string {
    return [
      'Ombor:',
      `- Qo‘yish navbati: ${c.pendingStorage} ta`,
      `- Omborda (javonda): ${c.inStorage} ta`,
      `- Olib berish: kechikkan ${c.overdue}, bugun ${c.today}, kelgusi ${c.upcoming}`,
    ].join('\n');
  }

  private summarizeCashboxes(
    places: Awaited<ReturnType<MoneyPlacesService['list']>>['places'],
  ): string {
    const visible = places.filter((p) => p.balance != null);
    if (visible.length === 0) {
      return 'Kassalar: balans ko‘rinmaydi yoki kassa yo‘q.';
    }
    const total = visible.reduce((s, p) => s + Number(p.balance ?? 0), 0);
    const lines = visible.map((p) => {
      // Nom bazada bo'sh bo'lishi odatiy (asosiy kassa, rahbar kassasi —
      // nomi turidan): ilgari AI nomsiz «birinchi kassa» deb yozardi.
      const label = p.name?.trim()
        ? p.userName && p.kind === MoneyPlaceKind.OWNER_CASH
          ? `${this.safeText(p.name, 28)} — ${this.safeText(p.userName, 24)}`
          : this.safeText(p.name, 40)
        : placeLabelUz(
            p.kind,
            p.kind === MoneyPlaceKind.CARD ? null : (p.userName ?? null),
          );
      const pending =
        Number(p.pendingIn) > 0
          ? `; kelayotgan ${formatSom(p.pendingIn)}`
          : Number(p.pendingOut) > 0
            ? `; chiqayotgan ${formatSom(p.pendingOut)}`
            : '';
      return `- ${label}: ${formatSom(p.balance)}${pending}`;
    });
    return [
      `Kassalar (jami ko‘rinadigan: ${formatSom(total.toFixed(2))}):`,
      ...lines,
    ].join('\n');
  }

  private summarizeAttendance(
    board: Awaited<ReturnType<AttendanceService['today']>>,
  ): string {
    if (!board.enabled) {
      return 'Davomat moduli o‘chirilgan.';
    }
    const s = board.summary;
    const late = board.rows
      .filter((r) => r.late)
      .slice(0, 8)
      .map(
        (r) =>
          `${this.safeText(r.fullName, 28)} (${ROLE_LABELS[r.role] ?? r.role})`,
      );
    const absent = board.rows
      .filter((r) => r.state === 'absent' && !r.workedUnmarked)
      .slice(0, 8)
      .map((r) => this.safeText(r.fullName, 28));
    return [
      `Davomat (${board.workDate}): kutilgan ${s.expected}, kelgan ${s.arrived}, kechikkan ${s.late}, yo‘q ${s.absent}, hali kelmagan ${s.notYet}.`,
      late.length ? `- Kechikkanlar: ${late.join(', ')}` : null,
      absent.length ? `- Kelmaganlar: ${absent.join(', ')}` : null,
      s.workedUnmarked > 0
        ? `- Belgilamasdan ishlagan: ${s.workedUnmarked} ta`
        : null,
    ]
      .filter(Boolean)
      .join('\n');
  }

  /**
   * Davomat TABELI davr bo'yicha — «Davomat» sahifasi bilan bir manba
   * (`AttendanceService.timesheet`). Eng «yomon»lar (kechikish/kelmayotgan)
   * oldinda — rahbarga muammo birinchi ko'rinadi.
   */
  private summarizeAttendancePeriod(
    sheet: Awaited<ReturnType<AttendanceService['timesheet']>>,
    label: string,
  ): string {
    if (!sheet.enabled) {
      return 'Davomat moduli o‘chirilgan.';
    }
    const rows = [...sheet.rows].sort(
      (a, b) =>
        b.totals.lateCount +
        b.totals.absentDays -
        (a.totals.lateCount + a.totals.absentDays),
    );
    const lines = rows.slice(0, 10).map((r) => {
      const t = r.totals;
      const parts = [
        `ish kunlari ${t.workedDays}`,
        t.lateCount
          ? `kechikish ${t.lateCount} marta (${t.lateMinutes} daq)`
          : null,
        t.absentDays ? `kelmagan ${t.absentDays} kun` : null,
        t.unmarkedDays ? `belgilamasdan ishlagan ${t.unmarkedDays} kun` : null,
        t.earlyLeaveCount ? `erta ketgan ${t.earlyLeaveCount} marta` : null,
      ].filter(Boolean);
      return `- ${this.safeText(r.fullName, 28)} (${ROLE_LABELS[r.role] ?? r.role}): ${parts.join(', ')}`;
    });
    return [
      `Davomat tabeli (${label}): ${rows.length} ta xodim kuzatildi.`,
      ...(lines.length ? lines : ['- Davrda davomat yozuvi yo‘q.']),
      rows.length > 10
        ? `(yana ${rows.length - 10} ta xodim — ro‘yxatda ko‘rsatilmadi)`
        : '',
    ]
      .filter(Boolean)
      .join('\n');
  }

  /** Reyslar xulosasi — haydovchi bo'yicha (manba: `driver_trips`). */
  private summarizeTrips(
    rows: Array<{
      fullName: string;
      role: string;
      trips: number;
      minutes: number;
      open: number;
    }>,
    date: string,
  ): string {
    if (rows.length === 0) {
      return `${date}: safar yozuvi yo‘q — haydovchilar ilovada safar boshlamagan.`;
    }
    const totalTrips = rows.reduce((s, r) => s + r.trips, 0);
    const open = rows.reduce((s, r) => s + r.open, 0);
    const lines = rows.slice(0, 10).map((r) => {
      const h = Math.floor(r.minutes / 60);
      const m = Math.round(r.minutes % 60);
      const dur = h ? `${h} soat ${m} daq` : `${m} daq`;
      return `- ${this.safeText(r.fullName, 28)} (${ROLE_LABELS[r.role as UserRole] ?? r.role}): ${r.trips} ta safar, jami ${dur}${r.open ? `, shundan ochiq ${r.open}` : ''}`;
    });
    return [
      `Reyslar (${date}): jami ${totalTrips} ta safar, ${rows.length} ta haydovchi${open ? `, ochiq ${open} ta` : ''}.`,
      ...lines,
      rows.length > 10
        ? `(yana ${rows.length - 10} ta haydovchi — ro‘yxatda ko‘rsatilmadi)`
        : '',
    ]
      .filter(Boolean)
      .join('\n');
  }

  private summarizeFollowUps(
    queue: Awaited<ReturnType<FollowUpsService['getQueue']>>,
    kind: FollowUpKind,
    filter: string,
  ): string {
    const kindLabel = kind === FollowUpKind.QUALITY ? 'sifat' : 'sotuv';
    const c = queue.counts;
    const rows = (queue.data ?? []).slice(0, 5).map((item) => {
      const name = this.safeText(item.customer?.fullName, 28);
      return `- ${name}${item.urgency === 'overdue' ? ' (kechikkan)' : ''}`;
    });
    return [
      `Qo‘ng‘iroqlar (${kindLabel}, filtr: ${filter}): jami ${c.total}, bugun ${c.today}, kechikkan ${c.overdue}, kelgusi ${c.upcoming}.`,
      ...(rows.length ? rows : ['- Navbatda yozuv yo‘q.']),
    ].join('\n');
  }

  private summarizeLosses(
    c: Awaited<ReturnType<LossesService['counts']>>,
  ): string {
    return `Topilmagan buyum ishlari: ochiq ${c.open} ta (muddati o‘tgan ${c.overdue}), yopilgan ${c.closed}.`;
  }

  private summarizePayroll(
    accounts: Awaited<ReturnType<PayrollService['getAccounts']>>,
  ): string {
    const owed = accounts.rows
      .filter((r) => Number(r.balance) > 0.009)
      .slice(0, 10);
    const lines = owed.map(
      (r) => `- ${this.safeText(r.workerName, 28)}: ${formatSom(r.balance)}`,
    );
    return [
      `Xodim hisoblari: jami to‘lanishi kerak ${formatSom(accounts.totalOwedToWorkers)}.`,
      ...(lines.length ? lines : ['- Musbat qoldiq yo‘q.']),
    ].join('\n');
  }

  private summarizeOwnerMoney(
    s: Awaited<ReturnType<OwnerMoneyService['summary']>>,
  ): string {
    return [
      'Rahbar hisobi:',
      `- Qo‘ldagi pul: ${formatSom(s.money)}`,
      `- Xodimlarga to‘lanishi kerak: ${formatSom(s.owedToStaff)}`,
      `- Tasdiqlanmagan chiqim: ${formatSom(s.pendingExpenses)}`,
      `- Zaxira: ${formatSom(s.reserve)}`,
      `- Olish mumkin: ${formatSom(s.available)}`,
      Number(s.shortfall) > 0
        ? `- Kamomad (majburiyat ortiq): ${formatSom(s.shortfall)}`
        : null,
      Number(s.click) > 0 ? `- Click hisobi: ${formatSom(s.click)}` : null,
    ]
      .filter(Boolean)
      .join('\n');
  }

  private summarizeStaffCashPending(
    rows: Awaited<ReturnType<PaymentsService['findPendingHandovers']>>,
  ): string {
    if (rows.length === 0) {
      return 'Xodim qo‘lida kassaga topshirilmagan pul yo‘q.';
    }
    const byStaff = new Map<
      string,
      { name: string; total: number; count: number }
    >();
    let grand = 0;
    for (const p of rows) {
      const id = p.collectedById ?? 'unknown';
      const name = p.collectedBy?.fullName ?? 'Noma’lum xodim';
      const cur = byStaff.get(id) ?? { name, total: 0, count: 0 };
      const amt = Number(p.amount);
      cur.total += amt;
      cur.count += 1;
      grand += amt;
      byStaff.set(id, cur);
    }
    const lines = [...byStaff.values()]
      .sort((a, b) => b.total - a.total)
      .slice(0, 12)
      .map(
        (s) =>
          `- ${this.safeText(s.name, 28)}: ${formatSom(s.total.toFixed(2))} (${s.count} ta to‘lov)`,
      );
    return [
      `Xodim qo‘lidagi pul (kassaga hali tushmagan): jami ${formatSom(grand.toFixed(2))}, ${rows.length} ta to‘lov, ${byStaff.size} kishi.`,
      ...lines,
    ].join('\n');
  }

  private summarizeOpsCounts(
    ops: Awaited<ReturnType<OrderQueryService['getOpsQueueCounts']>>,
    workshop: Awaited<ReturnType<OperationsService['getWorkshop']>>,
  ): string {
    const s = workshop.summary;
    return [
      'Tsex / ish doskasi:',
      `- Yuvish navbati: ${s.washQueued}, yuvilyapti: ${s.washing} (yuvuvchi: ${s.washersWorking}/${s.washersTotal})`,
      `- Qo‘shimcha ishda (masalan, dazmol): ${workshop.steps.before_work + workshop.steps.after_work}, quriyapti: ${workshop.steps.drying}`,
      `- Qadoqlash navbati: ${workshop.steps.pack_queue}, qadoqlanyapti: ${s.packaging} (qadoqlovchi: ${s.packagersWorking}/${s.packagersTotal})`,
      `- Qayta yuvish (ochiq): ${s.rewashCount}, qotgan: ${s.stuckCount}`,
      s.busiestWasherName
        ? `- Eng band yuvuvchi: ${this.safeText(s.busiestWasherName, 28)} (${s.busiestWasherItems} ta)`
        : null,
      s.busiestPackagerName
        ? `- Eng band qadoqlovchi: ${this.safeText(s.busiestPackagerName, 28)} (${s.busiestPackagerItems} ta)`
        : null,
      'Buyurtmalar badge:',
      `- Shoshilinch: ${ops.urgent}, ochiq: ${ops.open}, tezkor: ${ops.express}, kechikkan: ${ops.overdue}`,
      ops.intake != null ? `- Tsexga qabul: ${ops.intake}` : null,
      ops.ready != null
        ? `- Tayyor: ${ops.ready}${ops.readyOverdue != null ? ` (kechikkan ${ops.readyOverdue})` : ''}`
        : null,
      ops.warehouse != null
        ? `- Ombor: ${ops.warehouse}${ops.warehouseOverdue != null ? ` (kechikkan ${ops.warehouseOverdue})` : ''}`
        : null,
      ops.losses != null
        ? `- Topilmagan buyumlar: ${ops.losses}${ops.lossesOverdue != null ? ` (muddati o‘tgan ${ops.lossesOverdue})` : ''}`
        : null,
    ]
      .filter(Boolean)
      .join('\n');
  }

  private summarizeOrderRequests(
    counts: Awaited<ReturnType<OrderRequestsService['counts']>>,
    list: Awaited<ReturnType<OrderRequestsService['list']>>,
  ): string {
    const rows = (list.data ?? []).slice(0, 5).map((r) => {
      const name = this.safeText(r.customer?.fullName, 28);
      const when = r.callbackAt
        ? `qayta: ${this.fmtDate(r.callbackAt)}`
        : `kelgan: ${this.fmtDate(r.createdAt)}`;
      const missed = r.missedCalls
        ? ` · ${r.missedCalls} ta javobsiz qo‘ng‘iroq`
        : '';
      return `- ${name} · ${when}${missed}`;
    });
    return [
      `Murojaatlar: ochiq ${counts.open} (hozir qilinadigan ${counts.due}), yopilgan ${counts.closed}.`,
      ...(rows.length ? rows : ['- Ochiq so‘rov yo‘q.']),
    ].join('\n');
  }

  private summarizeNearestDrivers(
    orderNumber: number,
    nearest: Awaited<ReturnType<DriverTrackingService['nearestFree']>>,
  ): string {
    if (nearest.drivers.length === 0) {
      return `№ ${orderNumber}: bo‘sh haydovchi (joyi ma’lum) topilmadi — hammasi yo‘lda yoki GPS yo‘q.`;
    }
    const lines = nearest.drivers.map((d, i) => {
      const v = d.vehicle
        ? `${this.safeText(d.vehicle.name, 20)}${d.vehicle.plateNumber ? ` · ${d.vehicle.plateNumber}` : ''}`
        : 'mashinasiz';
      return `- ${i + 1}. ${this.safeText(d.fullName, 28)}: ~${d.eta.minutes} daq / ${d.eta.km} km; ${v}`;
    });
    return [`№ ${orderNumber} — eng yaqin bo‘sh haydovchilar:`, ...lines].join(
      '\n',
    );
  }

  private summarizePackagingRacks(
    racks: Awaited<ReturnType<OrderQueryService['getPackagingRacks']>>,
  ): string {
    if (!racks.slots?.length && !(racks.outside?.length > 0)) {
      return 'Qadoqlash javoni sxemasi sozlanmagan yoki bo‘sh.';
    }
    const occupied = [...(racks.slots ?? [])]
      .filter((s) => s.itemCount > 0)
      .sort((a, b) => b.itemCount - a.itemCount);
    const outside = racks.outside ?? [];
    const total = occupied.reduce((n, s) => n + s.itemCount, 0);
    const lines = occupied
      .slice(0, 15)
      .map((s) => `- ${s.code}: ${s.itemCount} ta`);
    return [
      `Qadoqlash javoni (${racks.mode ?? 'grid'}): javonda ${total} ta buyum, ${occupied.length} ta joy band.`,
      ...(lines.length ? lines : ['- Hamma joy bo‘sh.']),
      outside.length
        ? `- Sxemadan tashqarida: ${outside.map((o) => `${o.code} (${o.itemCount})`).join(', ')}`
        : null,
    ]
      .filter(Boolean)
      .join('\n');
  }

  private summarizeReadiness(
    board: Awaited<ReturnType<ReadinessService['get']>>,
  ): string {
    const open = board.items.filter((i) => !i.done);
    const blockers = open.filter((i) => i.level === 'blocker');
    const review = open.filter((i) => i.level === 'review');
    const line = (i: (typeof open)[number]) => {
      const miss = i.missing.slice(0, 5).map((m) => this.safeText(m, 24));
      return `- ${i.key}${i.level === 'blocker' ? ' (to‘siq)' : ''}: ${i.count}${miss.length ? ` — ${miss.join(', ')}` : ''}`;
    };
    return [
      `Ishga tayyorlik: ${board.done}/${board.total} tayyor, to‘siq qolgan: ${board.blockersLeft}.`,
      ...(blockers.length
        ? ['To‘siqlar:', ...blockers.map(line)]
        : ['- To‘siq yo‘q.']),
      ...(review.length ? ['Ko‘rib chiqish:', ...review.map(line)] : []),
    ].join('\n');
  }

  private summarizeQualityStats(
    s: Awaited<ReturnType<FollowUpsService['getQualityStats']>>,
  ): string {
    const q = s.queue;
    return [
      `Sifat qo‘ng‘iroqlari: navbatda jami ${q.total}, bugun ${q.today}, kechikkan ${q.overdue}.`,
      `Yakunlangan baholar: mamnun ${s.satisfied}, neytral ${s.neutral}, norozi ${s.dissatisfied}, javobsiz ${s.unreachable}.`,
      s.satisfactionRate != null
        ? `Mamnunlik: ${s.satisfactionRate}% (${s.rated} ta baholangan).`
        : 'Hali baholangan qo‘ng‘iroq yo‘q.',
    ].join('\n');
  }

  private summarizeRewashOpen(
    workshop: Awaited<ReturnType<OperationsService['getWorkshop']>>,
  ): string {
    type Card = {
      isRewash?: boolean;
      orderNumber?: number;
      itemId?: string;
      serviceName?: string;
    };
    const all: Card[] = [
      ...(workshop.queues?.wash ?? []),
      ...(workshop.queues?.pack ?? []),
      ...(workshop.queues?.extra ?? []),
      ...(workshop.unheld?.wash ?? []),
      ...(workshop.unheld?.pack ?? []),
      ...((workshop.washers ?? []).flatMap(
        (w: { items?: Card[] }) => w.items ?? [],
      ) as Card[]),
      ...((workshop.packagers ?? []).flatMap(
        (p: { items?: Card[] }) => p.items ?? [],
      ) as Card[]),
    ];
    const byItem = new Map<string, Card>();
    for (const c of all) {
      if (c.isRewash && c.itemId && !byItem.has(c.itemId)) {
        byItem.set(c.itemId, c);
      }
    }
    const rows = [...byItem.values()].slice(0, 10);
    const lines = rows.map(
      (c) =>
        `- № ${c.orderNumber ?? '?'} · ${this.safeText(c.serviceName, 32)}`,
    );
    return [
      `Ochiq qayta yuvish: ${byItem.size} ta buyum (tsex doskasidan).`,
      ...(lines.length ? lines : ['- Hozir ochiq qayta yuvish yo‘q.']),
    ].join('\n');
  }

  private summarizeSubscription(
    s: Awaited<ReturnType<SubscriptionsService['getMyStatus']>>,
  ): string {
    const days =
      s.daysLeft == null
        ? 'cheksiz'
        : s.daysLeft < 0
          ? `${Math.abs(s.daysLeft)} kun o‘tgan`
          : `${s.daysLeft} kun qoldi`;
    return [
      `Obuna: ${SUBSCRIPTION_STATUS_UZ[s.status] ?? s.status}; ${SUBSCRIPTION_MODE_UZ[s.mode] ?? s.mode}.`,
      `- Tugash: ${s.expiresAt ? this.fmtDate(s.expiresAt) : '—'} (${days})`,
      s.message ? `- Izoh: ${this.safeText(s.message, 200)}` : null,
      s.monthlyFee ? `- Oylik to‘lov: ${formatSom(s.monthlyFee)}` : null,
    ]
      .filter(Boolean)
      .join('\n');
  }

  private summarizeIncentives(
    rows: Awaited<ReturnType<IncentivesService['progress']>>,
  ): string {
    if (!rows.length) return 'Hozir faol rag‘bat qoidasi yo‘q.';
    const lines = rows.slice(0, 8).map((r) => {
      const next =
        r.next != null
          ? `keyingi pog‘ona ${r.next.threshold} (qolgan ${r.remaining})`
          : 'yuqori pog‘ona';
      return `- ${this.safeText(r.name, 40)}: o‘lchov ${r.self}${r.scope === 'team' ? ` / jamoa ${r.teamTotal}` : ''}; ${next}; taxmin ${formatSom(String(r.selfEstimate ?? 0))}`;
    });
    return ['Rag‘bat progressi:', ...lines].join('\n');
  }

  private summarizeMyStaffCash(
    handovers: Awaited<ReturnType<PaymentsService['findMyPendingHandovers']>>,
    liabilities: Awaited<
      ReturnType<WaiverRequestsService['summarizeMyLiabilities']>
    >,
  ): string {
    const total = handovers.reduce((s, p) => s + Number(p.amount), 0);
    return [
      `Mening qo‘limdagi pul: ${formatSom(total.toFixed(2))} (${handovers.length} ta tasdiqlanmagan to‘lov).`,
      liabilities.openCount > 0
        ? `- Ochiq javobgarlik/jarima: ${liabilities.openCount} ta, ${formatSom(String(liabilities.openTotal))}`
        : '- Ochiq jarima yo‘q.',
    ].join('\n');
  }

  /**
   * Bazadan kelgan erkin matn (mijoz ismi, izoh) promptga tushadi. Undagi
   * markdown sarlavha/backtick yoki yangi qator modelga «ko‘rsatma» bo‘lib
   * ko‘rinishi mumkin — shuning uchun struktura belgilaridan tozalanadi.
   */
  private safeText(value: unknown, max = 60): string {
    return sanitizePromptText(value, max) || '—';
  }

  private fmtDate(value: unknown): string {
    if (!value) return '—';
    const raw =
      value instanceof Date
        ? value.toISOString()
        : typeof value === 'string' || typeof value === 'number'
          ? String(value)
          : '';
    if (!raw) return '—';
    try {
      return new Date(raw).toLocaleString('uz-UZ', {
        timeZone: 'Asia/Tashkent',
        dateStyle: 'short',
        timeStyle: 'short',
      });
    } catch {
      return raw;
    }
  }

  /** Tenant konteksti bor-yo‘qligini tekshirish (super admin). */
  hasTenantContext(): boolean {
    return Boolean(TenantContext.getCompanyId());
  }
}
