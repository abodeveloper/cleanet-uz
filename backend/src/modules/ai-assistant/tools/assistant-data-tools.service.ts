import { Injectable, Logger } from '@nestjs/common';
import { DateRangePeriod } from '../../../common/dto/date-range-query.dto';
import { ExpenseStatus } from '../../../common/enums';
import { TenantContext } from '../../../common/context/tenant.context';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { CustomersService } from '../../customers/customers.service';
import { ExpensesService } from '../../expenses/expenses.service';
import { OrdersService } from '../../orders/orders.service';
import { OrderQueryService } from '../../orders/order-query.service';
import { ReportsService } from '../../reports/reports.service';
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
import { formatSom } from '../../../common/utils/money.util';
import { EXPENSE_CATEGORY_LABEL_UZ } from '../../notifications/notification-actor';
import { UserRole } from '../../../common/enums';
import {
  drillDownsFor,
  formatHealthReport,
  hoursText,
} from '../health/business-health-rules';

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

    const allowed = new Set(toolsForRole(user.role).map((t) => t.name));
    const unique = this.dedupeCalls(calls).slice(0, 3);

    const results: AssistantToolResult[] = [];
    for (const call of unique) {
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
        const payload = await this.executeOne(user, call);
        results.push({
          name: call.name,
          ok: true,
          summary: payload.summary,
          links: payload.links,
          suggest: payload.suggest,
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

  formatResultsForPrompt(results: AssistantToolResult[]): string {
    if (results.length === 0) {
      return 'Ma’lumot olinmadi.';
    }
    return results
      .map((r) => {
        if (!r.ok) {
          return `### ${r.name}\nXato: ${r.error || 'noma’lum'}`;
        }
        return `### ${r.name}\n${r.summary}${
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

  private resolvePeriod(
    name: AssistantDataToolName,
    params?: AssistantToolParams,
  ): DateRangePeriod {
    const def = ASSISTANT_TOOL_DEFINITIONS.find((t) => t.name === name);
    const p = params?.period;
    if (p && Object.values(DateRangePeriod).includes(p)) return p;
    return def?.defaultPeriod ?? DateRangePeriod.LAST30;
  }

  private async executeOne(
    user: AuthUser,
    call: AssistantToolCall,
  ): Promise<{
    summary: string;
    links?: AssistantNavLink[];
    suggest?: AssistantDataToolName[];
  }> {
    switch (call.name) {
      case 'dashboard_summary':
        return {
          summary: this.summarizeDashboard(await this.reports.getDashboard()),
        };
      case 'finance_summary':
        return {
          summary: this.summarizeFinance(
            await this.reports.getFinanceSummary(),
          ),
        };
      case 'overview_stats': {
        const period = this.resolvePeriod(call.name, call.params);
        return {
          summary: this.summarizeOverview(
            await this.reports.getOverview({ period }),
            period,
          ),
        };
      }
      case 'orders_report': {
        const period = this.resolvePeriod(call.name, call.params);
        return {
          summary: this.summarizeOrdersReport(
            await this.reports.getOrdersReport({ period }),
            period,
          ),
        };
      }
      case 'my_work_stats': {
        const period = this.resolvePeriod(call.name, call.params);
        const workerId = user.userId || user.sub;
        return {
          summary: this.summarizeMyWork(
            await this.reports.getWorkforceDetail(workerId, { period }),
            period,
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
        const period = this.resolvePeriod(call.name, call.params);
        const result = await this.reports.getIncome({
          period,
          page: 1,
          limit: 8,
        });
        const links = (result.data ?? [])
          .filter((r: { orderId?: string; orderNumber?: number }) => r.orderId)
          .slice(0, 3)
          .map((r: { orderId: string; orderNumber: number }) =>
            orderNavLink(r.orderId, r.orderNumber),
          );
        return {
          summary: this.summarizeFinanceIncome(result, period),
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
        const period = this.resolvePeriod(call.name, call.params);
        const status = this.resolveExpenseStatus(call.params?.expenseStatus);
        return {
          summary: this.summarizeExpensesPeriod(
            await this.expenses.list(
              { period, page: 1, limit: 8, status },
              user,
            ),
            period,
            status,
          ),
        };
      }
      case 'customers_report': {
        const period = this.resolvePeriod(call.name, call.params);
        return {
          summary: this.summarizeCustomersReport(
            await this.reports.getCustomersReport({ period }),
            period,
          ),
        };
      }
      case 'pending_orders':
        return {
          summary: this.summarizePendingOrders(
            await this.orderQuery.getPendingOrdersSummary(),
          ),
        };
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
      case 'problem_orders':
        return this.insightPayload(await this.insights.problemOrders());
      case 'rewash_breakdown':
        return this.insightPayload(await this.insights.rewashBreakdown());
      case 'cash_close_history':
        return this.insightPayload(await this.insights.cashCloseHistory());
      case 'lapsed_customers':
        return this.insightPayload(await this.insights.lapsedCustomers());
      case 'staff_performance': {
        const period = this.resolvePeriod(call.name, call.params);
        return {
          summary: this.summarizeStaff(
            await this.reports.getWorkforce({ period }),
            period,
            // Ish haqi — faqat rahbarga (menejerda ish haqi sahifasi yo‘q).
            user.role === UserRole.COMPANY_ADMIN,
          ),
        };
      }
      case 'services_report': {
        const period = this.resolvePeriod(call.name, call.params);
        return {
          summary: this.summarizeServices(
            await this.reports.getServicesReport({ period }),
            period,
          ),
        };
      }
      case 'pnl_report': {
        const period = this.resolvePeriod(call.name, call.params);
        return {
          summary: this.summarizePnl(
            await this.reports.getPnl({ period }),
            period,
          ),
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
    period: DateRangePeriod,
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
    period: DateRangePeriod,
  ): string {
    const rows = s.rows.filter((r) => r.itemCount > 0 || Number(r.revenue) > 0);
    if (rows.length === 0) return `Xizmatlar (davr: ${period}): ma'lumot yo‘q.`;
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
    period: DateRangePeriod,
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

  private summarizeDashboard(
    d: Awaited<ReturnType<ReportsService['getDashboard']>>,
  ) {
    return [
      'Bosh sahifa (joriy vaqt mintaqasida «bugun»):',
      `- Bugun yangi buyurtmalar: ${d.todayOrders}`,
      `- Bugun yopilgan: ${d.todayCompleted}`,
      `- Bugun yangi mijozlar: ${d.todayNewCustomers}`,
      `- Bugungi kirim: ${d.todayRevenue} so‘m`,
      `- Ochiq buyurtmalar (jami): ${d.pendingOrders} (sex: ${d.pendingWorkshop}, joyida: ${d.pendingOnSite})`,
      `- Jami buyurtmalar: ${d.totalOrders}, yopilgan: ${d.completedOrders}`,
      `- Mijozlar: ${d.totalCustomers}`,
      `- Jami daromad (to‘langan): ${d.totalRevenue} so‘m`,
      `- Jami qarz: ${d.totalDebt} so‘m`,
      `- Jami kechilgan (write-off): ${d.totalWaived} so‘m`,
      `- Sex KPI buyumlari (yuvilgan): ${d.washerKpiItems}`,
    ].join('\n');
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
    period: DateRangePeriod,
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
      `- Daromad: ${k.revenue} so‘m (o‘sish: ${k.revenueGrowth}%)`,
      `- Foyda: ${k.profit} so‘m, marja: ${k.margin}%`,
      `- Buyurtmalar: ${k.orders}, yopilgan: ${k.completed}`,
      `- O‘rtacha chek: ${k.avgCheck} so‘m`,
      `- Yangi mijozlar: ${k.newCustomers}`,
      `- Qarz: ${k.debt} so‘m, undirilmagan: ${k.unpaid} so‘m`,
      `- Ochiq WIP: ${k.wipOpen}`,
      `- Express ulushi: ${k.expressShare}%`,
      topSvc ? `- Top xizmatlar: ${topSvc}` : null,
      topWrk ? `- Top xodimlar (haq): ${topWrk}` : null,
    ]
      .filter(Boolean)
      .join('\n');
  }

  private summarizeOrdersReport(
    r: Awaited<ReturnType<ReportsService['getOrdersReport']>>,
    period: DateRangePeriod,
  ) {
    const statusLine = (r.statusCounts ?? [])
      .slice(0, 8)
      .map((s: { status: string; count: number }) => `${s.status}: ${s.count}`)
      .join(', ');

    return [
      `Buyurtmalar tahlili (davr: ${period}):`,
      `- Yaratilgan: ${r.created}, yopilgan: ${r.completed}`,
      `- Bekor: ${r.cancelled.count} ta (${r.cancelled.value} so‘m)`,
      `- Rewash foizi: ${r.rewash.rate}% (${r.rewash.returned}/${r.rewash.counted + r.rewash.returned})`,
      `- Yetkazilgan: ${r.delivery.deliveredCount}, o‘z vaqtida: ${r.delivery.onTimeRate ?? '—'}%`,
      `- O‘rtacha yetkazish vaqti: ${r.delivery.avgLeadTimeHours} soat`,
      `- Ochiq WIP: ${r.wipOpen}`,
      statusLine ? `- Holat bo‘yicha: ${statusLine}` : null,
      `- Bosqich vaqtlari (soat): qabul ${r.stages.pickupLag}, yuvish ${r.stages.wash}, qadoq ${r.stages.package}, yetkazish ${r.stages.delivery}`,
    ]
      .filter(Boolean)
      .join('\n');
  }

  private summarizeMyWork(
    w: Awaited<ReturnType<ReportsService['getWorkforceDetail']>>,
    period: DateRangePeriod,
  ) {
    const lines = [
      `Mening ish statistikam (davr: ${period}):`,
      `- Bajarilgan ish (KPI): ${w.workCount}`,
      `- Faol kunlar: ${w.activeDays}`,
      `- Kuniga o‘rtacha: ${w.avgPerDay}`,
      `- Hisoblangan haq: ${w.earned} so‘m`,
      `- Rewash foizi: ${w.rewashRate}% (${w.returnedCount} qaytarilgan)`,
    ];

    if (w.pickupCount > 0 || w.deliveryCount > 0) {
      lines.push(
        `- Reyslar: olib kelish ${w.pickupCount}, yetkazish ${w.deliveryCount}`,
      );
    }

    const score = w.scorecard as { onTimeRate?: string | null } | undefined;
    if (score?.onTimeRate != null) {
      lines.push(`- O‘z vaqtida yetkazish: ${score.onTimeRate}%`);
    }

    return lines.join('\n');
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
      `Buyurtma #${o.orderNumber}:`,
      `- Holat: ${o.status}`,
      // Joyida yuvishda tur yo'q — «turi: null» deb yozsak model uni
      // haqiqiy qiymatdek o'qib, javobda takrorlab yuborardi.
      `- Rejim: ${o.fulfillmentMode}${o.orderType ? `, turi: ${o.orderType}` : ''}${
        o.isUrgent ? ' (SHOSHILINCH)' : ''
      }`,
      `- Mijoz: ${this.safeText(o.customerName)}`,
      `- Summa: ${o.totalAmount} so‘m, to‘langan: ${o.paidAmount}, qoldiq: ${o.remainingAmount}`,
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
    if (o.deliveryScheduledAt) {
      lines.push(`- Yetkazish vaqti: ${this.fmtDate(o.deliveryScheduledAt)}`);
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
    period: DateRangePeriod,
  ) {
    const rows = result.data ?? [];
    const totalAmount = rows.reduce(
      (s: number, r: { amount: string }) => s + Number(r.amount),
      0,
    );
    const lines = [
      `Kirim (davr: ${period}):`,
      `- Ko‘rsatilgan yozuvlar: ${rows.length} / jami ${result.meta?.total ?? rows.length} ta`,
      `- Ko‘rsatilganlar summasi: ${totalAmount.toFixed(2)} so‘m`,
    ];
    for (const r of rows.slice(0, 6)) {
      lines.push(
        `- #${r.orderNumber} ${this.safeText(r.customerName)}: ${r.amount} (${r.paymentMethod}, ${r.status})`,
      );
    }
    return lines.join('\n');
  }

  private summarizeExpensesSummary(
    s: Awaited<ReturnType<ExpensesService['getSummary']>>,
  ) {
    const cats = (s.byCategory ?? [])
      .slice(0, 5)
      .map((c) => `${c.category}: ${c.total}`)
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
    period: DateRangePeriod,
    status?: string,
  ) {
    const rows = result.data ?? [];
    const totalAmt = rows.reduce(
      (s: number, r: { amount: number | string }) => s + Number(r.amount),
      0,
    );
    const lines = [
      `Chiqimlar (davr: ${period}${status ? `, holat: ${status}` : ''}):`,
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
        `- ${row.amount} so‘m (${this.safeText(row.category, 40)}, ${row.status})${note}`,
      );
    }
    return lines.join('\n');
  }

  private summarizeCustomersReport(
    r: Awaited<ReturnType<ReportsService['getCustomersReport']>>,
    period: DateRangePeriod,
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
      `- Yangi mijozlar: ${r.newCustomers}, jami bazada: ${r.totalCustomers}`,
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
  ) {
    const statusLine = (p.byStatus ?? [])
      .map((s: { status: string; count: number }) => `${s.status}: ${s.count}`)
      .join(', ');
    return [
      'Ochiq buyurtmalar (yopilmagan):',
      `- Jami ochiq: ${p.totalOpen}`,
      `- Kechikkan yetkazish (vaqt o‘tgan): ${p.lateDelivery}`,
      `- 7+ kun ochiq: ${p.staleOver7Days}`,
      `- Express ochiq: ${p.expressOpen}`,
      statusLine ? `- Holat bo‘yicha: ${statusLine}` : null,
    ]
      .filter(Boolean)
      .join('\n');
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
