import { pieceWorksSql } from '../../common/utils/service-addons.util';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { requestChannelSql } from '../../entities/customer-order-request.entity';
import {
  companyDeclineReasons,
  declineReasonName,
} from '../../common/settings/lead-decline-reasons';
import { lapsedForStage } from '../ai-assistant/health/customer-health-rules';
import { loadCustomerHistories } from '../ai-assistant/health/customer-history.query';
import { windowDeadlineSql } from '../../common/utils/time-window.util';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, Brackets, In, IsNull, Repository } from 'typeorm';
import {
  CustomerCallLogType,
  CustomerFollowUpStatus,
  ExpenseCategory,
  ExpensePaidBy,
  ExpenseStatus,
  FollowUpKind,
  LedgerAccount,
  PaymentType,
  LedgerRefType,
  OrderActivityType,
  OrderFulfillmentMode,
  CLOSED_ORDER_STATUSES,
  OrderLifecycleStatus,
  PaymentStatus,
  UserRole,
  WorkLogRole,
  WorkLogStatus,
  ServiceUnitType,
  LossCaseStatus,
  LossCaseOutcome,
} from '../../common/enums';
import { TenantService } from '../../common/services/tenant.service';
import {
  buildPaginatedResult,
  resolvePagination,
} from '../../common/dto/pagination.dto';
import {
  previousDateRange,
  resolveDateRange,
  type DateRange,
} from '../../common/utils/date-range.util';
import { cashDifference } from '../../common/utils/cash-difference.query';
import {
  DateRangePeriod,
  DateRangeQueryDto,
} from '../../common/dto/date-range-query.dto';
import { ReportsQueryDto } from './dto/reports-query.dto';
import {
  FinanceReportQueryDto,
  WaiversQueryDto,
  IncomeQueryDto,
} from './dto/finance-report-query.dto';
import { FinancialAuditQueryDto } from './dto/financial-audit-query.dto';
import { Customer } from '../../entities/customer.entity';
import { CustomerCallLog } from '../../entities/customer-call-log.entity';
import { OrderActivityLog } from '../../entities/order-activity-log.entity';
import { OrderItem } from '../../entities/order-item.entity';
import { Order } from '../../entities/order.entity';
import { Payment } from '../../entities/payment.entity';
import { Expense } from '../../entities/expense.entity';
import { LedgerEntry } from '../../entities/ledger-entry.entity';
import { OrderItemWorkLog } from '../../entities/order-item-work-log.entity';
import { CustomerFollowUp } from '../../entities/customer-follow-up.entity';
import { User } from '../../entities/user.entity';
import { EmployeePayment } from '../../entities/employee-payment.entity';
import { Service } from '../../entities/service.entity';
import { OrderItemLossCase } from '../../entities/order-item-loss-case.entity';
import { PayrollService } from '../payroll/payroll.service';
import { LedgerService } from '../ledger/ledger.service';
import { FinancialAuditService } from '../../common/services/financial-audit.service';
import { EncashmentDto } from './dto/encashment.dto';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import {
  FIRST_ORDER_SQL,
  hasOrderSql,
} from '../../common/utils/customer-stage.util';

/** Biznes vaqt mintaqasi (UTC+5) bo'yicha kunlik guruhlash uchun SQL ifodasi. */
const BUSINESS_DAY = "to_char(%COL% + interval '5 hours', 'YYYY-MM-DD')";

/** Daromad kuni — kassa yopilishi bilan bir xil (tasdiq → yaratilgan). */
const PAYMENT_AT = 'COALESCE(p.confirmed_at, p.created_at)';

/** Sotuv qo'ng'irog'idan buyurtmaga aylangan (muvaffaqiyat). */
const SALES_CONVERTED_TYPES = [CustomerCallLogType.ORDER_CREATED];

/** Sotuv qo'ng'irog'i yakuni — buyurtmasiz (muvaffaqiyatsiz). */
const SALES_FAILED_TYPES = [
  CustomerCallLogType.DECLINED,
  CustomerCallLogType.FOLLOW_UP_NO_ORDER,
  CustomerCallLogType.FOLLOW_UP_DECLINED_AFTER_CALL,
  CustomerCallLogType.FOLLOW_UP_UNREACHABLE,
  CustomerCallLogType.FOLLOW_UP_CANCELLED,
];

/**
 * Ish jurnali davri: COUNTED — completed_at; RETURNED — returned_at
 * (qayta yuvish e'lon qilingan kun hisobotda ko'rinsin).
 */
const WORK_LOG_STATUS_PERIOD = `(
  (w.status = :wlCounted AND w.completed_at BETWEEN :from AND :to)
  OR (
    w.status = :wlReturned
    AND COALESCE(w.returned_at, w.completed_at) BETWEEN :from AND :to
  )
)`;

const WORK_LOG_RETURNED_PERIOD =
  'COALESCE(w.returned_at, w.completed_at) BETWEEN :from AND :to';

const WORK_LOG_STATUS_PERIOD_PARAMS = {
  wlCounted: WorkLogStatus.COUNTED,
  wlReturned: WorkLogStatus.RETURNED,
};

/** Yo'qotish sababi bor murojaat: voz kechdi, bekor qildi yoki yozishmada jim qoldi. */
const LOSS_REASON_SQL = `((r.status IN ('declined', 'cancelled') AND r.decline_reason IS NOT NULL)
  OR (r.status = 'unreachable' AND r.decline_reason = 'silent'))`;

/**
 * Bitta operator murojaatlari: `$1` korxona, `$2`–`$3` davr, `$4` xodim.
 * Rahbar ko'radigan sahifa va operatorning o'z sahifasi BITTA ta'rifdan.
 */
const LEAD_OPERATOR_SQL = {
  scope: `r.company_id = $1 AND r.created_at BETWEEN $2 AND $3
        AND r.status NOT IN ('fake', 'merged', 'not_order') AND NOT (r.status = 'cancelled' AND r.decline_reason IS NOT DISTINCT FROM 'mistake')`,
  mine: `(r.owner_id = $4 OR r.first_contact_by_id = $4)`,
  firstMin: `EXTRACT(EPOCH FROM (r.first_contact_at - r.created_at::timestamptz)) / 60`,
  incoming: `r.source NOT IN ('call', 'outreach')`,
  /** Kech javob: mijoz murojaatidan 30 daqiqadan keyin. */
  slow: `(r.source NOT IN ('call', 'outreach') AND r.first_contact_at IS NOT NULL
            AND r.first_contact_at - r.created_at::timestamptz > interval '30 minutes')`,
};

/**
 * O'tkazib yuborilgan qayta qo'ng'iroq (`r`, `$1` korxona, `$2..$3` davr):
 * kelishilgan vaqt davrda va 1 soatdan ko'p o'tgan, shundan keyin 1 soat
 * ichida natija yozilmagan va chatda odam javob bermagan. «Natijalar» va
 * operator sahifasi BITTA qoidadan.
 */
const MISSED_CALLBACK_SQL = `r.company_id = $1 AND r.status <> 'merged'
            AND r.callback_at BETWEEN $2 AND LEAST($3::timestamptz, now() - interval '1 hour')
            AND COALESCE(r.handled_at, '-infinity'::timestamptz) NOT BETWEEN r.callback_at - interval '1 minute'
                AND r.callback_at + interval '1 hour'
            AND NOT EXISTS (SELECT 1 FROM instagram_messages im
                             WHERE im.request_id = r.id AND im.direction = 'out' AND NOT im.by_ai
                               AND im.sent_at BETWEEN r.callback_at AND r.callback_at + interval '1 hour')
            AND NOT EXISTS (SELECT 1 FROM telegram_chat_messages tm
                             WHERE tm.request_id = r.id AND tm.direction = 'out' AND NOT tm.by_ai
                               AND tm.sent_at BETWEEN r.callback_at AND r.callback_at + interval '1 hour')`;

@Injectable()
export class ReportsService {
  constructor(
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(Customer)
    private readonly customerRepo: Repository<Customer>,
    @InjectRepository(Payment)
    private readonly paymentRepo: Repository<Payment>,
    @InjectRepository(OrderItem)
    private readonly itemRepo: Repository<OrderItem>,
    @InjectRepository(OrderActivityLog)
    private readonly activityRepo: Repository<OrderActivityLog>,
    @InjectRepository(Expense)
    private readonly expenseRepo: Repository<Expense>,
    @InjectRepository(OrderItemWorkLog)
    private readonly workLogRepo: Repository<OrderItemWorkLog>,
    @InjectRepository(CustomerFollowUp)
    private readonly followUpRepo: Repository<CustomerFollowUp>,
    @InjectRepository(CustomerCallLog)
    private readonly callLogRepo: Repository<CustomerCallLog>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(EmployeePayment)
    private readonly employeePaymentRepo: Repository<EmployeePayment>,
    @InjectRepository(Service)
    private readonly serviceRepo: Repository<Service>,
    @InjectRepository(OrderItemLossCase)
    private readonly lossCaseRepo: Repository<OrderItemLossCase>,
    private readonly tenantService: TenantService,
    private readonly payrollService: PayrollService,
    private readonly ledgerService: LedgerService,
    private readonly financialAudit: FinancialAuditService,
  ) {}

  /** Moliyaviy audit jurnali (qidiruv, filtr, sahifalash). */
  async getFinancialAudit(query: FinancialAuditQueryDto) {
    const result = await this.financialAudit.findPaginated(query);
    return {
      ...result,
      data: result.data.map((r) => ({
        id: r.id,
        entityType: r.entityType,
        entityId: r.entityId,
        action: r.action,
        actorId: r.actorId,
        actorName: r.actor?.fullName ?? null,
        actorRole: r.actorRole,
        note: r.note,
        snapshot: r.snapshot,
        createdAt: r.createdAt,
      })),
    };
  }

  // ─── Analitika: umumiy yordamchilar ───────────────────────────

  /** Davrni aniqlaydi (berilmasa default period) va oldingi teng davrni qaytaradi. */
  private resolveAnalyticsRange(
    query: DateRangeQueryDto,
    fallback: DateRangePeriod,
  ): { range: DateRange; prev: DateRange } {
    const range =
      resolveDateRange(query) ?? resolveDateRange({ period: fallback })!;
    return { range, prev: previousDateRange(range) };
  }

  /** Buyurtma QB ga fulfillmentMode filtrini qo‘llash. */
  private applyFulfillmentMode(
    qb: { andWhere: (sql: string, params?: object) => unknown },
    mode: OrderFulfillmentMode | undefined,
    alias = 'o',
  ) {
    if (mode) {
      qb.andWhere(`${alias}.fulfillment_mode = :fulfillmentMode`, {
        fulfillmentMode: mode,
      });
    }
  }

  /**
   * WIP: filtr bo‘lmasa faqat sex (workshop) — joyida `washing` sex navbatini buzmasin.
   * Filtr bo‘lsa shu rejim.
   */
  private applyWipFulfillmentScope(
    qb: { andWhere: (sql: string, params?: object) => unknown },
    mode: OrderFulfillmentMode | undefined,
    alias = 'o',
  ) {
    if (mode) {
      this.applyFulfillmentMode(qb, mode, alias);
    } else {
      qb.andWhere(`${alias}.fulfillment_mode = :wipWorkshopMode`, {
        wipWorkshopMode: OrderFulfillmentMode.WORKSHOP,
      });
    }
  }

  /** Sex vs Joyida: yaratilgan / yakunlangan / summa + to‘lov daromadi. */
  private async fulfillmentModeBreakdown(companyId: string, range: DateRange) {
    const [rows, paidByMode] = await Promise.all([
      this.orderRepo
        .createQueryBuilder('o')
        .select('o.fulfillment_mode', 'mode')
        .addSelect('COUNT(*)', 'created')
        .addSelect(`COUNT(*) FILTER (WHERE o.status = :completed)`, 'completed')
        .addSelect(
          `COALESCE(SUM(CAST(o.total_amount AS DECIMAL)) FILTER (WHERE o.status = :completed AND o.completed_at BETWEEN :from AND :to), 0)`,
          'completedRevenue',
        )
        .where('o.company_id = :companyId', { companyId })
        .andWhere('o.created_at BETWEEN :from AND :to', {
          from: range.from,
          to: range.to,
        })
        .setParameter('completed', OrderLifecycleStatus.COMPLETED)
        .groupBy('o.fulfillment_mode')
        .getRawMany<{
          mode: string;
          created: string;
          completed: string;
          completedRevenue: string;
        }>(),
      this.paymentRevenueByFulfillmentMode(companyId, range),
    ]);

    const empty = {
      created: 0,
      completed: 0,
      completedRevenue: '0.00',
      paidRevenue: '0.00',
    };
    const out = {
      workshop: { ...empty, paidRevenue: paidByMode.workshop },
      on_site: { ...empty, paidRevenue: paidByMode.on_site },
    };
    for (const r of rows) {
      const key =
        r.mode === OrderFulfillmentMode.ON_SITE ? 'on_site' : 'workshop';
      out[key] = {
        created: Number(r.created),
        completed: Number(r.completed),
        completedRevenue: Number(r.completedRevenue).toFixed(2),
        paidRevenue: paidByMode[key],
      };
    }
    return out;
  }

  /** O'sish foizi: (joriy − oldingi) / oldingi × 100. */
  private growth(current: number, previous: number): number | null {
    if (!Number.isFinite(current) || !Number.isFinite(previous)) return null;
    if (previous < 0) return null;
    // Oldingi davr 0 — solishtiradigan narsa YO'Q, foiz ko'rsatilmaydi.
    // Ilgari joriy > 0 bo'lsa «+100%» qaytarilardi: o'tgan oyda umuman
    // ishlamagan xodim kartochkasida «ikki baravar oshdi» deb o'qilardi.
    if (previous === 0) return null;
    return ((current - previous) / previous) * 100;
  }

  /**
   * Foizli KPI (bekor %, konversiya, rewash): 0% ham haqiqiy baza.
   * `hadSample` — oldingi davrda solishtirish uchun yetarli hodisa borligi.
   */
  private rateGrowth(
    current: number,
    previous: number,
    hadSample: boolean,
  ): number | null {
    if (!hadSample) return null;
    if (!Number.isFinite(current) || !Number.isFinite(previous)) return null;
    if (previous === 0) return current === 0 ? 0 : 100;
    return ((current - previous) / previous) * 100;
  }

  /**
   * Yangi mijozlar — BIRINCHI buyurtmasi davrda bo'lgan odamlar
   * («Tahlil» bilan bitta qoida, `customer-stage.util`). Bazaga yozilgan
   * sana emas: qo'ng'iroq qilib buyurtma bermagan odam ham saqlanadi.
   */
  private async countNewCustomers(companyId: string, r: DateRange) {
    const rows: { n: string }[] = await this.customerRepo.query(
      `SELECT COUNT(*) AS n FROM (${FIRST_ORDER_SQL}) f
        WHERE f.first_at BETWEEN $2 AND $3`,
      [companyId, r.from, r.to],
    );
    return Number(rows[0]?.n ?? 0) || 0;
  }

  /** Mijozlar soni — kamida bitta buyurtma bergan odamlar (qiziqqanlar emas). */
  private async countCustomersWithOrders(companyId: string) {
    return this.customerRepo
      .createQueryBuilder('c')
      .where('c.company_id = :companyId', { companyId })
      .andWhere(hasOrderSql('c'))
      .getCount();
  }

  private async sumPayments(
    companyId: string,
    range: DateRange,
    mode?: OrderFulfillmentMode,
  ): Promise<number> {
    const qb = this.paymentRepo
      .createQueryBuilder('p')
      .select('COALESCE(SUM(CAST(p.amount AS DECIMAL)), 0)', 'total')
      .where('p.company_id = :companyId', { companyId })
      .andWhere('p.status = :paymentStatus', {
        paymentStatus: PaymentStatus.COMPLETED,
      })
      .andWhere(`${PAYMENT_AT} BETWEEN :from AND :to`, {
        from: range.from,
        to: range.to,
      });
    if (mode) {
      qb.innerJoin('p.order', 'o');
      this.applyFulfillmentMode(qb, mode);
    }
    const row = await qb.getRawOne<{ total: string }>();
    return Number(row?.total ?? 0);
  }

  /**
   * To‘lov daromadi — Sex / Joyida bo‘yicha (kompaniya P&L taqqoslash uchun).
   * Buyurtmasiz to‘lovlar hisobga kirmaydi.
   */
  private async paymentRevenueByFulfillmentMode(
    companyId: string,
    range: DateRange,
  ): Promise<{ workshop: string; on_site: string }> {
    const rows = await this.paymentRepo
      .createQueryBuilder('p')
      .innerJoin('p.order', 'o')
      .select('o.fulfillment_mode', 'mode')
      .addSelect('COALESCE(SUM(CAST(p.amount AS DECIMAL)), 0)', 'total')
      .where('p.company_id = :companyId', { companyId })
      .andWhere('p.status = :paymentStatus', {
        paymentStatus: PaymentStatus.COMPLETED,
      })
      .andWhere(`${PAYMENT_AT} BETWEEN :from AND :to`, {
        from: range.from,
        to: range.to,
      })
      .groupBy('o.fulfillment_mode')
      .getRawMany<{ mode: string; total: string }>();

    const out = { workshop: '0.00', on_site: '0.00' };
    for (const r of rows) {
      const key =
        r.mode === OrderFulfillmentMode.ON_SITE ? 'on_site' : 'workshop';
      out[key] = Number(r.total).toFixed(2);
    }
    return out;
  }

  /**
   * To'lov summasini buyurtma qatorlari ulushiga qarab xizmatlarga taqsimlaydi.
   * P&L / overview "daromad" KPI bilan bir xil bazadan (COMPLETED + PAYMENT_AT).
   */
  private async sumPaymentRevenueByService(
    companyId: string,
    range: DateRange,
    limit = 8,
    opts?: { includeZero?: boolean; fulfillmentMode?: OrderFulfillmentMode },
  ): Promise<{ name: string; revenue: string }[]> {
    const paid = await this.paymentRevenueByServiceRows(
      companyId,
      range,
      opts?.fulfillmentMode,
    );
    if (!opts?.includeZero) {
      return paid.slice(0, limit).map((r) => ({
        name: r.name,
        revenue: r.revenue.toFixed(2),
      }));
    }

    const services = await this.serviceRepo.find({
      // Arxivdagisi faqat davrda harakati bo'lsa chiqadi (pastda qo'shiladi).
      where: { companyId, archivedAt: IsNull() },
      select: ['id', 'name'],
      order: { name: 'ASC' },
    });
    const revById = new Map(paid.map((r) => [r.serviceId, r]));
    const merged = services.map((s) => {
      const row = revById.get(s.id);
      revById.delete(s.id);
      return {
        name: s.name,
        revenue: (row?.revenue ?? 0).toFixed(2),
      };
    });
    // Katalogda yo‘q, lekin davrda to‘lov bo‘lgan xizmatlar (o‘chirilgan va hokazo).
    for (const row of revById.values()) {
      merged.push({ name: row.name, revenue: row.revenue.toFixed(2) });
    }
    merged.sort((a, b) => Number(b.revenue) - Number(a.revenue));
    return limit > 0 ? merged.slice(0, limit) : merged;
  }

  private async paymentRevenueByServiceRows(
    companyId: string,
    range: DateRange,
    mode?: OrderFulfillmentMode,
  ): Promise<
    { serviceId: string; name: string; unitType: string; revenue: number }[]
  > {
    const measureExpr =
      "CASE WHEN s.unit_type IN ('sq_meter','kg') THEN COALESCE(i.area,0) ELSE i.quantity END";
    const itemAmount = `(${measureExpr} * COALESCE(i.unit_price, 0) + ${pieceWorksSql()})`;
    const share = `CASE WHEN CAST(o.total_amount AS DECIMAL) > 0
      THEN ${itemAmount} / CAST(o.total_amount AS DECIMAL)
      ELSE 0 END`;

    const qb = this.paymentRepo
      .createQueryBuilder('p')
      .innerJoin('p.order', 'o')
      .innerJoin('o.items', 'i')
      .innerJoin('i.service', 's')
      .select('s.id', 'serviceId')
      .addSelect('s.name', 'name')
      .addSelect('s.unit_type', 'unitType')
      .addSelect(
        `COALESCE(SUM(CAST(p.amount AS DECIMAL) * (${share})), 0)`,
        'revenue',
      )
      .where('p.company_id = :companyId', { companyId })
      .andWhere('p.status = :paymentStatus', {
        paymentStatus: PaymentStatus.COMPLETED,
      })
      .andWhere(`${PAYMENT_AT} BETWEEN :from AND :to`, {
        from: range.from,
        to: range.to,
      });
    this.applyFulfillmentMode(qb, mode);
    const rows = await qb
      .groupBy('s.id')
      .addGroupBy('s.name')
      .addGroupBy('s.unit_type')
      .orderBy('revenue', 'DESC')
      .getRawMany<{
        serviceId: string;
        name: string;
        unitType: string;
        revenue: string;
      }>();

    return rows.map((r) => ({
      serviceId: r.serviceId,
      name: r.name,
      unitType: r.unitType,
      revenue: Number(r.revenue),
    }));
  }

  /** Yakunlangan buyurtmalarda undirilmagan qoldiq va undirish foizi. */
  private async completedCollectionStats(
    companyId: string,
    range: DateRange,
    mode?: OrderFulfillmentMode,
  ) {
    const unpaidExpr = `GREATEST(
      CAST(o.total_amount AS DECIMAL)
        - CAST(o.paid_amount AS DECIMAL)
        - CAST(COALESCE(o.waived_amount, 0) AS DECIMAL),
      0
    )`;
    const qb = this.orderRepo
      .createQueryBuilder('o')
      .select('COALESCE(SUM(CAST(o.total_amount AS DECIMAL)), 0)', 'orderTotal')
      .addSelect('COALESCE(SUM(CAST(o.paid_amount AS DECIMAL)), 0)', 'paid')
      .addSelect(`COALESCE(SUM(${unpaidExpr}), 0)`, 'unpaid')
      .where('o.company_id = :companyId', { companyId })
      .andWhere('o.status = :status', {
        status: OrderLifecycleStatus.COMPLETED,
      })
      .andWhere('o.completed_at BETWEEN :from AND :to', {
        from: range.from,
        to: range.to,
      });
    this.applyFulfillmentMode(qb, mode);
    const row = await qb.getRawOne<{
      orderTotal: string;
      paid: string;
      unpaid: string;
    }>();

    const orderTotal = Number(row?.orderTotal ?? 0);
    const paid = Number(row?.paid ?? 0);
    const unpaid = Number(row?.unpaid ?? 0);
    const billable = paid + unpaid;
    return {
      unpaid,
      paid,
      orderTotal,
      collectionRate:
        billable > 0
          ? ((paid / billable) * 100).toFixed(1)
          : (null as string | null),
    };
  }

  private async sumExpenses(
    companyId: string,
    range: DateRange,
  ): Promise<number> {
    const row = await this.expenseRepo
      .createQueryBuilder('e')
      .select('COALESCE(SUM(CAST(e.amount AS DECIMAL)), 0)', 'total')
      .where('e.company_id = :companyId', { companyId })
      .andWhere('e.status = :status', { status: ExpenseStatus.APPROVED })
      .andWhere('e.spent_at BETWEEN :from AND :to', {
        from: range.from,
        to: range.to,
      })
      .getRawOne<{ total: string }>();
    return Number(row?.total ?? 0);
  }

  async getDashboard() {
    const companyId = this.tenantService.requireCompanyId();

    const [orders, completedOrders, customers, revenueResult, washedItems] =
      await Promise.all([
        this.orderRepo.count({ where: { companyId } }),
        this.orderRepo.count({
          where: {
            companyId,
            status: OrderLifecycleStatus.COMPLETED,
          },
        }),
        this.countCustomersWithOrders(companyId),
        this.paymentRepo
          .createQueryBuilder('p')
          .select('COALESCE(SUM(CAST(p.amount AS DECIMAL)), 0)', 'total')
          .where('p.company_id = :companyId', { companyId })
          .andWhere('p.status = :paymentStatus', {
            paymentStatus: PaymentStatus.COMPLETED,
          })
          .getRawOne<{ total: string }>(),
        // KPI: faqat sex buyumlari — joyida washing sex KPI ni buzmasin
        this.itemRepo
          .createQueryBuilder('i')
          .innerJoin('i.order', 'o')
          .where('i.company_id = :companyId', { companyId })
          .andWhere('i.kpi_counted = true')
          .andWhere('o.fulfillment_mode = :workshop', {
            workshop: OrderFulfillmentMode.WORKSHOP,
          })
          .getCount(),
      ]);

    const revenue = Number(revenueResult?.total ?? 0);

    const debtResult = await this.customerRepo
      .createQueryBuilder('c')
      .select('COALESCE(SUM(c.debt_balance), 0)', 'total')
      .where('c.company_id = :companyId', { companyId })
      .getRawOne<{ total: string }>();

    // Jami kechib yuborilgan (write-off) summa
    const waivedResult = await this.orderRepo
      .createQueryBuilder('o')
      .select('COALESCE(SUM(CAST(o.waived_amount AS DECIMAL)), 0)', 'total')
      .where('o.company_id = :companyId', { companyId })
      .getRawOne<{ total: string }>();

    // «Buyurtmalar» ro'yxatidagi «ochiq» bilan BIR qoida: yopilmagan hammasi.
    // Qo'lda sanalgan ro'yxatda qadoqlash, qabul, ombor va yo'ldagilar yo'q edi.
    const closed = CLOSED_ORDER_STATUSES;

    const [pendingWorkshop, pendingOnSite] = await Promise.all([
      this.orderRepo
        .createQueryBuilder('o')
        .where('o.company_id = :companyId', { companyId })
        .andWhere('o.status NOT IN (:...closed)', { closed })
        .andWhere('o.fulfillment_mode = :mode', {
          mode: OrderFulfillmentMode.WORKSHOP,
        })
        .getCount(),
      this.orderRepo
        .createQueryBuilder('o')
        .where('o.company_id = :companyId', { companyId })
        .andWhere('o.status NOT IN (:...closed)', { closed })
        .andWhere('o.fulfillment_mode = :mode', {
          mode: OrderFulfillmentMode.ON_SITE,
        })
        .getCount(),
    ]);

    const pendingOrders = pendingWorkshop + pendingOnSite;

    // Bugungi ko'rsatkichlar (biznes vaqt mintaqasida) — dashboard "bugun" kartalari uchun.
    const today = resolveDateRange({ period: DateRangePeriod.TODAY })!;
    const DAY_MS = 86_400_000;
    // «Kecha SHU VAQTDA»: to'liq kecha bilan solishtirilsa har tong «kam» chiqardi.
    const before = {
      from: new Date(today.from.getTime() - DAY_MS),
      to: new Date(Date.now() - DAY_MS),
    };
    const [now, yesterday, todayNewCustomers] = await Promise.all([
      this.homeDay(companyId, today),
      this.homeDay(companyId, before),
      this.countNewCustomers(companyId, today),
    ]);

    return {
      totalOrders: orders,
      completedOrders,
      pendingOrders,
      pendingWorkshop,
      pendingOnSite,
      totalCustomers: customers,
      totalRevenue: revenue.toFixed(2),
      totalDebt: debtResult?.total ?? '0',
      totalWaived: Number(waivedResult?.total ?? 0).toFixed(2),
      washerKpiItems: washedItems,
      todayOrders: now.orders,
      todayCompleted: now.completed,
      todayNewCustomers,
      todayRevenue: now.todayRevenue,
      todayWashed: now.washed,
      yesterday,
    };
  }

  /**
   * Bosh sahifadagi kunlik sonlar. Pul maydoni ATAYLAB `todayRevenue`: menejerdan
   * yashiradigan ro'yxat (`company-money-visibility`) maydon NOMIGA qaraydi.
   */
  private async homeDay(companyId: string, range: { from: Date; to: Date }) {
    const [orders, completed, washed, revenue] = await Promise.all([
      this.orderRepo.count({
        where: { companyId, createdAt: Between(range.from, range.to) },
      }),
      this.orderRepo.count({
        where: {
          companyId,
          status: OrderLifecycleStatus.COMPLETED,
          completedAt: Between(range.from, range.to),
        },
      }),
      // Ish jurnalidan — «Tsex» sahifasidagi «bugun yuvildi» bilan bir sanoq
      // (`workshopDoneToday`); buyumdagi `washedAt` qayta yuvishda o'chadi.
      this.workLogRepo
        .createQueryBuilder('log')
        .select('COUNT(DISTINCT log.orderItemId)', 'n')
        .where('log.companyId = :companyId', { companyId })
        .andWhere('log.status = :counted', { counted: WorkLogStatus.COUNTED })
        .andWhere('log.role = :washer', { washer: WorkLogRole.WASHER })
        .andWhere('log.completedAt BETWEEN :from AND :to', range)
        .getRawOne<{ n: string }>(),
      this.revenueBetween(companyId, range),
    ]);
    return {
      orders,
      completed,
      washed: Number(washed?.n ?? 0),
      todayRevenue: Number(revenue?.total ?? 0).toFixed(2),
    };
  }

  /** Oraliqdagi tasdiqlangan to'lovlar yig'indisi (to'lov tushgan payt bo'yicha). */
  private revenueBetween(companyId: string, range: { from: Date; to: Date }) {
    return this.paymentRepo
      .createQueryBuilder('p')
      .select('COALESCE(SUM(CAST(p.amount AS DECIMAL)), 0)', 'total')
      .where('p.company_id = :companyId', { companyId })
      .andWhere('p.status = :paymentStatus', {
        paymentStatus: PaymentStatus.COMPLETED,
      })
      .andWhere(`${PAYMENT_AT} BETWEEN :from AND :to`, range)
      .getRawOne<{ total: string }>();
  }

  /**
   * Moliya sahifasi uchun jamlanma: kirim (to'lovlar), kechilgan summalar,
   * qarz va kechishlar soni.
   */
  async getFinanceSummary() {
    const companyId = this.tenantService.requireCompanyId();

    const [
      revenueRow,
      methodRows,
      waivedRow,
      debtRow,
      waiverCount,
      expenseRow,
    ] = await Promise.all([
      this.paymentRepo
        .createQueryBuilder('p')
        .select('COALESCE(SUM(CAST(p.amount AS DECIMAL)), 0)', 'total')
        .where('p.company_id = :companyId', { companyId })
        .andWhere('p.status = :paymentStatus', {
          paymentStatus: PaymentStatus.COMPLETED,
        })
        .getRawOne<{ total: string }>(),
      this.paymentRepo
        .createQueryBuilder('p')
        .select('p.payment_method', 'method')
        .addSelect('COALESCE(SUM(CAST(p.amount AS DECIMAL)), 0)', 'total')
        .where('p.company_id = :companyId', { companyId })
        .andWhere('p.status = :paymentStatus', {
          paymentStatus: PaymentStatus.COMPLETED,
        })
        .groupBy('p.payment_method')
        .getRawMany<{ method: string; total: string }>(),
      this.orderRepo
        .createQueryBuilder('o')
        .select('COALESCE(SUM(CAST(o.waived_amount AS DECIMAL)), 0)', 'total')
        .where('o.company_id = :companyId', { companyId })
        .getRawOne<{ total: string }>(),
      this.customerRepo
        .createQueryBuilder('c')
        .select('COALESCE(SUM(c.debt_balance), 0)', 'total')
        .where('c.company_id = :companyId', { companyId })
        .getRawOne<{ total: string }>(),
      this.activityRepo.count({
        where: { companyId, activityType: OrderActivityType.AMOUNT_WAIVED },
      }),
      this.expenseRepo
        .createQueryBuilder('e')
        .select('COALESCE(SUM(CAST(e.amount AS DECIMAL)), 0)', 'total')
        .where('e.company_id = :companyId', { companyId })
        .andWhere('e.status = :status', { status: ExpenseStatus.APPROVED })
        .getRawOne<{ total: string }>(),
    ]);

    const byMethod = { cash: '0.00', click: '0.00', rahmat: '0.00' };
    for (const row of methodRows) {
      if (row.method in byMethod) {
        byMethod[row.method as keyof typeof byMethod] = Number(
          row.total ?? 0,
        ).toFixed(2);
      }
    }

    const revenue = Number(revenueRow?.total ?? 0);
    const expenses = Number(expenseRow?.total ?? 0);

    return {
      totalRevenue: revenue.toFixed(2),
      totalWaived: Number(waivedRow?.total ?? 0).toFixed(2),
      totalDebt: Number(debtRow?.total ?? 0).toFixed(2),
      waiverCount,
      revenueByMethod: byMethod,
      totalExpenses: expenses.toFixed(2),
      netProfit: (revenue - expenses).toFixed(2),
    };
  }

  /**
   * Kirim — mijozlardan kelgan to'lovlar ro'yxati (buyurtma, mijoz, summa,
   * usul, holat, kim yiqqani va sana bilan).
   */
  /**
   * Kirim so'rovi — ro'yxat (`getIncome`) va yig'indi (`getIncomeTotals`)
   * BITTA filtrdan: AI yordamchi jami kirimni ro'yxatning birinchi
   * sahifasidan sanab xato aytmasin.
   */
  private incomeQb(query: IncomeQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const dateRange = resolveDateRange(query);
    const build = () => {
      const qb = this.paymentRepo
        .createQueryBuilder('p')
        .innerJoin('p.order', 'order')
        .leftJoin('order.customer', 'customer')
        .leftJoin('p.collectedBy', 'collectedBy')
        .leftJoin('p.recordedBy', 'recordedBy')
        .leftJoin('p.confirmedBy', 'confirmedBy')
        .where('p.company_id = :companyId', { companyId });
      if (query.recordedById) {
        qb.andWhere('p.recorded_by_id = :recordedById', {
          recordedById: query.recordedById,
        });
      }
      if (query.paymentMethod) {
        qb.andWhere('p.payment_method = :paymentMethod', {
          paymentMethod: query.paymentMethod,
        });
      }
      this.applyFulfillmentMode(qb, query.fulfillmentMode, 'order');
      if (dateRange) {
        qb.andWhere(`${PAYMENT_AT} BETWEEN :dateFrom AND :dateTo`, {
          dateFrom: dateRange.from,
          dateTo: dateRange.to,
        });
      }
      if (query.search?.trim()) {
        const pattern = `%${query.search.trim()}%`;
        qb.andWhere(
          new Brackets((sub) => {
            sub
              .where('customer.full_name ILIKE :pattern', { pattern })
              .orWhere('CAST(order.order_number AS TEXT) LIKE :pattern', {
                pattern,
              });
          }),
        );
      }
      return qb;
    };

    return build();
  }

  /** Davr kirimi: to'lov usuli × holat bo'yicha (sahifa bilan bir filtr). */
  async getIncomeTotals(query: IncomeQueryDto) {
    const rows = await this.incomeQb(query)
      .select('p.payment_method', 'paymentMethod')
      .addSelect('p.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .addSelect('COALESCE(SUM(p.amount), 0)', 'amount')
      .groupBy('p.payment_method')
      .addGroupBy('p.status')
      .getRawMany<{
        paymentMethod: string;
        status: string;
        count: string;
        amount: string;
      }>();
    return rows.map((r) => ({
      paymentMethod: r.paymentMethod,
      status: r.status,
      count: Number(r.count),
      amount: Number(r.amount),
    }));
  }

  async getIncome(query: IncomeQueryDto) {
    const { page, limit, skip } = resolvePagination(query);
    const baseQb = () => this.incomeQb(query);

    const total = await baseQb().getCount();

    const rows = await baseQb()
      .select([
        'p.id AS id',
        'p.amount AS amount',
        'p.payment_method AS "paymentMethod"',
        'p.status AS status',
        'p.created_at AS "createdAt"',
        'order.id AS "orderId"',
        'order.order_number AS "orderNumber"',
        'order.fulfillment_mode AS "fulfillmentMode"',
        'customer.full_name AS "customerName"',
        'collectedBy.full_name AS "collectedByName"',
        'recordedBy.full_name AS "recordedByName"',
        'confirmedBy.full_name AS "confirmedByName"',
        'p.confirmed_at AS "confirmedAt"',
      ])
      .orderBy('p.created_at', 'DESC')
      .limit(limit)
      .offset(skip)
      .getRawMany<{
        id: string;
        amount: string;
        paymentMethod: string;
        status: string;
        createdAt: Date;
        orderId: string;
        orderNumber: number;
        fulfillmentMode: string;
        customerName: string | null;
        collectedByName: string | null;
        recordedByName: string | null;
        confirmedByName: string | null;
        confirmedAt: Date | null;
      }>();

    const data = rows.map((r) => ({
      id: r.id,
      orderId: r.orderId,
      orderNumber: r.orderNumber,
      fulfillmentMode: r.fulfillmentMode === 'on_site' ? 'on_site' : 'workshop',
      customerName: r.customerName,
      amount: Number(r.amount).toFixed(2),
      paymentMethod: r.paymentMethod,
      status: r.status,
      collectedByName: r.collectedByName,
      recordedByName: r.recordedByName,
      confirmedByName: r.confirmedByName,
      confirmedAt: r.confirmedAt,
      createdAt: r.createdAt,
    }));

    return buildPaginatedResult(data, total, page, limit);
  }

  /** Kirimni kiritgan noyob xodimlar ro'yxati (Kirim filtri uchun). */
  async getIncomeRecorders() {
    const companyId = this.tenantService.requireCompanyId();
    return this.paymentRepo
      .createQueryBuilder('p')
      .innerJoin('p.recordedBy', 'u')
      .where('p.company_id = :companyId', { companyId })
      .select(['u.id AS id', 'u.full_name AS "fullName"', 'u.role AS role'])
      .distinct(true)
      .orderBy('u.full_name', 'ASC')
      .getRawMany<{ id: string; fullName: string; role: string }>();
  }

  /** Kechishni bajargan noyob xodimlar (Kechilganlar filtri uchun). */
  async getWaiverPerformers() {
    const companyId = this.tenantService.requireCompanyId();
    return this.activityRepo
      .createQueryBuilder('log')
      .innerJoin('log.performedBy', 'u')
      .where('log.company_id = :companyId', { companyId })
      .andWhere('log.activity_type = :type', {
        type: OrderActivityType.AMOUNT_WAIVED,
      })
      .select(['u.id AS id', 'u.full_name AS "fullName"', 'u.role AS role'])
      .distinct(true)
      .orderBy('u.full_name', 'ASC')
      .getRawMany<{ id: string; fullName: string; role: string }>();
  }

  /**
   * Kechilgan (write-off) summalar ro'yxati — har bir kechish hodisasi
   * buyurtma, mijoz, summa, izoh va kim kechgani bilan.
   */
  /**
   * Kechish loglari uchun umumiy filtr (ro‘yxat + grafik).
   * Eski «Kichik summa…» tursiz yozuvlar threshold deb hisoblanadi.
   */
  private buildWaiversBaseQb(query: WaiversQueryDto, companyId: string) {
    const dateRange = resolveDateRange(query);
    const qb = this.activityRepo
      .createQueryBuilder('log')
      .innerJoin('log.order', 'order')
      .leftJoin('order.customer', 'customer')
      .leftJoin('log.performedBy', 'performedBy')
      .where('log.company_id = :companyId', { companyId })
      .andWhere('log.activity_type = :type', {
        type: OrderActivityType.AMOUNT_WAIVED,
      });
    if (dateRange) {
      qb.andWhere('log.created_at BETWEEN :dateFrom AND :dateTo', {
        dateFrom: dateRange.from,
        dateTo: dateRange.to,
      });
    }
    this.applyFulfillmentMode(qb, query.fulfillmentMode, 'order');
    if (query.performedById) {
      qb.andWhere('log.performed_by_id = :performedById', {
        performedById: query.performedById,
      });
    }
    if (query.waiveType === 'none') {
      qb.andWhere(
        "(log.metadata->>'waiveType' IS NULL OR log.metadata->>'waiveType' = '')",
      ).andWhere(
        "(log.metadata->>'reason' IS NULL OR log.metadata->>'reason' NOT ILIKE :smallSum)",
        { smallSum: 'Kichik summa%' },
      );
    } else if (query.waiveType === 'threshold') {
      qb.andWhere(
        new Brackets((sub) => {
          sub
            .where("log.metadata->>'waiveType' = :waiveType", {
              waiveType: 'threshold',
            })
            .orWhere(
              "(COALESCE(log.metadata->>'waiveType', '') = '' AND log.metadata->>'reason' ILIKE :smallSum)",
              { smallSum: 'Kichik summa%' },
            );
        }),
      );
    } else if (query.waiveType) {
      qb.andWhere("log.metadata->>'waiveType' = :waiveType", {
        waiveType: query.waiveType,
      });
    }
    if (query.search?.trim()) {
      const pattern = `%${query.search.trim()}%`;
      qb.andWhere(
        new Brackets((sub) => {
          sub
            .where('customer.full_name ILIKE :pattern', { pattern })
            .orWhere('CAST(order.order_number AS TEXT) LIKE :pattern', {
              pattern,
            });
        }),
      );
    }
    return { qb, dateRange };
  }

  /** Normalizatsiya: metadata turi yoki eski «Kichik summa» → threshold / none. */
  private static readonly WAIVER_TYPE_SQL = `
    CASE
      WHEN COALESCE(log.metadata->>'waiveType', '') <> '' THEN log.metadata->>'waiveType'
      WHEN log.metadata->>'reason' ILIKE 'Kichik summa%' THEN 'threshold'
      ELSE 'none'
    END
  `;

  async getWaivers(query: WaiversQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const { page, limit, skip } = resolvePagination(query);
    const { qb: base } = this.buildWaiversBaseQb(query, companyId);

    const total = await base.clone().getCount();

    const rows = await base
      .clone()
      .select([
        'log.id AS id',
        'log.created_at AS "createdAt"',
        'log.metadata AS metadata',
        'log.performed_by_role AS "performedByRole"',
        'order.id AS "orderId"',
        'order.order_number AS "orderNumber"',
        'order.fulfillment_mode AS "fulfillmentMode"',
        'customer.full_name AS "customerName"',
        'performedBy.full_name AS "performedByName"',
      ])
      .orderBy('log.created_at', 'DESC')
      .limit(limit)
      .offset(skip)
      .getRawMany<{
        id: string;
        createdAt: Date;
        metadata: {
          amount?: string;
          reason?: string;
          waiveType?: string;
        } | null;
        performedByRole: string | null;
        orderId: string;
        orderNumber: number;
        fulfillmentMode: string;
        customerName: string | null;
        performedByName: string | null;
      }>();

    const data = rows.map((r) => {
      const rawType = r.metadata?.waiveType ?? null;
      const reason = r.metadata?.reason ?? null;
      const waiveType =
        rawType ?? (reason?.startsWith('Kichik summa') ? 'threshold' : null);
      return {
        id: r.id,
        orderId: r.orderId,
        orderNumber: r.orderNumber,
        fulfillmentMode:
          r.fulfillmentMode === 'on_site' ? 'on_site' : 'workshop',
        customerName: r.customerName,
        amount: Number(r.metadata?.amount ?? 0).toFixed(2),
        reason,
        waiveType,
        performedByName: r.performedByName,
        performedByRole: r.performedByRole,
        createdAt: r.createdAt,
      };
    });

    return buildPaginatedResult(data, total, page, limit);
  }

  /** Tur + oy bo‘yicha kechish jami (filtrlar ro‘yxat bilan bir xil). */
  async getWaiverCharts(query: WaiversQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const { qb, dateRange } = this.buildWaiversBaseQb(query, companyId);
    const typeExpr = ReportsService.WAIVER_TYPE_SQL;
    const amountExpr = `CAST(COALESCE(log.metadata->>'amount', '0') AS DECIMAL)`;
    // Biznes kuni UTC+5
    const monthExpr = `to_char(log.created_at + interval '5 hours', 'YYYY-MM')`;

    const [byTypeRows, byMonthRows] = await Promise.all([
      qb
        .clone()
        .select(typeExpr, 'type')
        .addSelect(`COALESCE(SUM(${amountExpr}), 0)`, 'total')
        .addSelect('COUNT(*)', 'count')
        .groupBy(typeExpr)
        .orderBy('total', 'DESC')
        .getRawMany<{ type: string; total: string; count: string }>(),
      qb
        .clone()
        .select(monthExpr, 'month')
        .addSelect(`COALESCE(SUM(${amountExpr}), 0)`, 'total')
        .addSelect('COUNT(*)', 'count')
        .groupBy(monthExpr)
        .orderBy('month', 'ASC')
        .getRawMany<{ month: string; total: string; count: string }>(),
    ]);

    const byType = byTypeRows.map((r) => ({
      type: r.type || 'none',
      total: Number(r.total ?? 0).toFixed(2),
      count: Number(r.count ?? 0),
    }));

    const monthMap = new Map(
      byMonthRows.map((r) => [
        r.month,
        {
          month: r.month,
          total: Number(r.total ?? 0).toFixed(2),
          count: Number(r.count ?? 0),
        },
      ]),
    );

    let byMonth: { month: string; total: string; count: number }[];
    if (dateRange) {
      byMonth = this.enumerateMonths(dateRange).map(
        (month) => monthMap.get(month) ?? { month, total: '0.00', count: 0 },
      );
    } else {
      byMonth = [...monthMap.values()];
    }

    return { byType, byMonth };
  }

  /** DateRange ichidagi oylar (YYYY-MM), UTC+5 biznes kalendari. */
  private enumerateMonths(range: DateRange): string[] {
    const OFFSET = 5 * 3_600_000;
    const months: string[] = [];
    const start = new Date(range.from.getTime() + OFFSET);
    const end = new Date(range.to.getTime() + OFFSET);
    let y = start.getUTCFullYear();
    let m = start.getUTCMonth();
    const endY = end.getUTCFullYear();
    const endM = end.getUTCMonth();
    let guard = 0;
    while ((y < endY || (y === endY && m <= endM)) && guard < 120) {
      months.push(`${y}-${String(m + 1).padStart(2, '0')}`);
      m += 1;
      if (m > 11) {
        m = 0;
        y += 1;
      }
      guard += 1;
    }
    return months;
  }

  // ═══ ANALITIKA (Hisobotlar) ═══════════════════════════════════

  private enumerateBusinessDays(range: DateRange): string[] {
    const DAY = 86_400_000;
    const OFFSET = 5 * 3_600_000; // UTC+5
    const days: string[] = [];
    let t = range.from.getTime();
    const end = range.to.getTime();
    let guard = 0;
    while (t <= end && guard < 800) {
      days.push(new Date(t + OFFSET).toISOString().slice(0, 10));
      t += DAY;
      guard += 1;
    }
    return days;
  }

  /**
   * Biznes sharhi: davr KPI'lari (daromad, foyda, buyurtma, o'rtacha chek, yangi
   * mijoz, qarz) + oldingi davrga nisbatan o'sish % + kunlik trend.
   */
  /**
   * Umumiy hisobot — kompaniya darajasi (Sex/Joyida filtr yo‘q).
   * Kanal taqqoslash: byFulfillmentMode. WIP: faqat sex navbati.
   */
  async getOverview(query: ReportsQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const { range, prev } = this.resolveAnalyticsRange(
      query,
      DateRangePeriod.LAST30,
    );

    const countOrders = (r: DateRange) => {
      return this.orderRepo
        .createQueryBuilder('o')
        .where('o.company_id = :companyId', { companyId })
        .andWhere('o.created_at BETWEEN :from AND :to', {
          from: r.from,
          to: r.to,
        })
        .getCount();
    };
    const countCustomers = (r: DateRange) =>
      this.countNewCustomers(companyId, r);

    const completedStats = (r: DateRange) => {
      return this.orderRepo
        .createQueryBuilder('o')
        .select('COUNT(*)', 'count')
        .addSelect('COALESCE(SUM(CAST(o.total_amount AS DECIMAL)), 0)', 'total')
        .where('o.company_id = :companyId', { companyId })
        .andWhere('o.status = :status', {
          status: OrderLifecycleStatus.COMPLETED,
        })
        .andWhere('o.completed_at BETWEEN :from AND :to', {
          from: r.from,
          to: r.to,
        })
        .getRawOne<{ count: string; total: string }>();
    };

    const [
      revenue,
      prevRevenue,
      expenses,
      prevExpenses,
      orders,
      prevOrders,
      newCustomers,
      prevNewCustomers,
      completedRow,
      prevCompletedRow,
      debtRow,
      cashNet,
      prevCashNet,
    ] = await Promise.all([
      this.sumPayments(companyId, range),
      this.sumPayments(companyId, prev),
      this.sumExpenses(companyId, range),
      this.sumExpenses(companyId, prev),
      countOrders(range),
      countOrders(prev),
      countCustomers(range),
      countCustomers(prev),
      completedStats(range),
      completedStats(prev),
      this.customerRepo
        .createQueryBuilder('c')
        .select('COALESCE(SUM(c.debt_balance), 0)', 'total')
        .where('c.company_id = :companyId', { companyId })
        .getRawOne<{ total: string }>(),
      cashDifference(this.expenseRepo.manager, companyId, range),
      cashDifference(this.expenseRepo.manager, companyId, prev),
    ]);

    // «Foyda va zarar» bilan bir foyda: kassa kamomadi ham ayriladi.
    const profit = revenue - expenses - cashNet;
    const prevProfit = prevRevenue - prevExpenses - prevCashNet;
    const completed = Number(completedRow?.count ?? 0);
    const prevCompleted = Number(prevCompletedRow?.count ?? 0);
    const completedTotal = Number(completedRow?.total ?? 0);
    const prevCompletedTotal = Number(prevCompletedRow?.total ?? 0);
    const avgCheck = completed > 0 ? completedTotal / completed : 0;
    const prevAvgCheck =
      prevCompleted > 0 ? prevCompletedTotal / prevCompleted : 0;
    const margin = revenue > 0 ? (profit / revenue) * 100 : 0;

    // Kunlik trend (daromad + buyurtma soni) — kompaniya darajasi.
    const ordByDayQb = this.orderRepo
      .createQueryBuilder('o')
      .select(BUSINESS_DAY.replace('%COL%', 'o.created_at'), 'day')
      .addSelect('COUNT(*)', 'count')
      .where('o.company_id = :companyId', { companyId })
      .andWhere('o.created_at BETWEEN :from AND :to', {
        from: range.from,
        to: range.to,
      });

    const [revByDay, ordByDay] = await Promise.all([
      this.paymentRepo
        .createQueryBuilder('p')
        .select(BUSINESS_DAY.replace('%COL%', PAYMENT_AT), 'day')
        .addSelect('COALESCE(SUM(CAST(p.amount AS DECIMAL)), 0)', 'total')
        .where('p.company_id = :companyId', { companyId })
        .andWhere('p.status = :paymentStatus', {
          paymentStatus: PaymentStatus.COMPLETED,
        })
        .andWhere(`${PAYMENT_AT} BETWEEN :from AND :to`, {
          from: range.from,
          to: range.to,
        })
        .groupBy('day')
        .getRawMany<{ day: string; total: string }>(),
      ordByDayQb.groupBy('day').getRawMany<{ day: string; count: string }>(),
    ]);

    const revMap = new Map(revByDay.map((r) => [r.day, Number(r.total)]));
    const ordMap = new Map(ordByDay.map((r) => [r.day, Number(r.count)]));
    const trend = this.enumerateBusinessDays(range).map((day) => ({
      day,
      revenue: (revMap.get(day) ?? 0).toFixed(2),
      orders: ordMap.get(day) ?? 0,
    }));

    // Qo'shimcha: jami buyum, express ulushi, takroriylik, top xizmat/xodim, undirish, WIP.
    const itemsQb = this.itemRepo
      .createQueryBuilder('i')
      .innerJoin('i.order', 'o')
      .select('COUNT(i.id)', 'count')
      .where('i.company_id = :companyId', { companyId })
      .andWhere('o.created_at BETWEEN :from AND :to', {
        from: range.from,
        to: range.to,
      })
      .andWhere('o.status != :cancelled', {
        cancelled: OrderLifecycleStatus.CANCELLED,
      });

    const expressQb = this.orderRepo
      .createQueryBuilder('o')
      .select('COUNT(*)', 'total')
      .addSelect("COUNT(*) FILTER (WHERE o.order_type = 'express')", 'express')
      .where('o.company_id = :companyId', { companyId })
      .andWhere('o.created_at BETWEEN :from AND :to', {
        from: range.from,
        to: range.to,
      })
      .andWhere('o.status != :cancelled', {
        cancelled: OrderLifecycleStatus.CANCELLED,
      });

    const repeatQb = this.orderRepo
      .createQueryBuilder('o')
      .select('COUNT(*)', 'total')
      .addSelect(
        `COUNT(*) FILTER (WHERE EXISTS (
              SELECT 1 FROM orders prev
              WHERE prev.customer_id = o.customer_id
                AND prev.company_id = o.company_id
                AND prev.id <> o.id
                AND prev.status != 'cancelled'
                AND prev.created_at < o.created_at
            ))`,
        'returning',
      )
      .where('o.company_id = :companyId', { companyId })
      .andWhere('o.created_at BETWEEN :from AND :to', {
        from: range.from,
        to: range.to,
      })
      .andWhere('o.status != :cancelled', {
        cancelled: OrderLifecycleStatus.CANCELLED,
      });

    // Overview WIP — faqat sex (joyida washing sex KPI ni buzmasin).
    const wipQb = this.orderRepo
      .createQueryBuilder('o')
      .select('o.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .where('o.company_id = :companyId', { companyId })
      .andWhere('o.status NOT IN (:...done)', {
        done: [OrderLifecycleStatus.COMPLETED, OrderLifecycleStatus.CANCELLED],
      });
    this.applyWipFulfillmentScope(wipQb, undefined);

    const [
      itemsRow,
      expressRow,
      repeatRow,
      topServices,
      valuation,
      collection,
      wipRows,
      byFulfillmentMode,
    ] = await Promise.all([
      itemsQb.getRawOne<{ count: string }>(),
      expressQb.getRawOne<{ total: string; express: string }>(),
      repeatQb.getRawOne<{ total: string; returning: string }>(),
      this.sumPaymentRevenueByService(companyId, range, 0, {
        includeZero: true,
      }),
      this.payrollService.getWorkforceValuation(
        range.from.toISOString(),
        range.to.toISOString(),
      ),
      this.completedCollectionStats(companyId, range),
      wipQb.groupBy('o.status').getRawMany<{ status: string; count: string }>(),
      this.fulfillmentModeBreakdown(companyId, range),
    ]);

    const totalItems = Number(itemsRow?.count ?? 0);
    const expressTotal = Number(expressRow?.total ?? 0);
    const expressCount = Number(expressRow?.express ?? 0);
    const repeatTotal = Number(repeatRow?.total ?? 0);
    const repeatReturning = Number(repeatRow?.returning ?? 0);
    const wipByStatus = wipRows.map((r) => ({
      status: r.status,
      count: Number(r.count),
    }));
    const wipOpen = wipByStatus.reduce((s, r) => s + r.count, 0);

    // Top xodimlar (rollarni jamlagan holda).
    const byWorker = new Map<string, { name: string; earned: number }>();
    for (const v of valuation) {
      const agg = byWorker.get(v.workerId) ?? { name: v.workerName, earned: 0 };
      agg.earned += v.earned;
      byWorker.set(v.workerId, agg);
    }
    const topWorkers = [...byWorker.values()]
      .sort((a, b) => b.earned - a.earned)
      .slice(0, 5)
      .map((w) => ({ name: w.name, earned: w.earned.toFixed(2) }));

    return {
      from: range.from,
      to: range.to,
      kpi: {
        revenue: revenue.toFixed(2),
        revenueGrowth: this.growth(revenue, prevRevenue),
        profit: profit.toFixed(2),
        profitGrowth: this.growth(profit, prevProfit),
        margin: margin.toFixed(1),
        expenses: expenses.toFixed(2),
        orders,
        ordersGrowth: this.growth(orders, prevOrders),
        completed,
        completedGrowth: this.growth(completed, prevCompleted),
        avgCheck: avgCheck.toFixed(2),
        avgCheckGrowth: this.growth(avgCheck, prevAvgCheck),
        newCustomers,
        newCustomersGrowth: this.growth(newCustomers, prevNewCustomers),
        debt: Number(debtRow?.total ?? 0).toFixed(2),
        totalItems,
        expressShare:
          expressTotal > 0
            ? ((expressCount / expressTotal) * 100).toFixed(1)
            : '0.0',
        repeatRate:
          repeatTotal > 0
            ? ((repeatReturning / repeatTotal) * 100).toFixed(1)
            : null,
        unpaid: collection.unpaid.toFixed(2),
        collectionRate: collection.collectionRate,
        wipOpen,
      },
      trend,
      topServices,
      topWorkers,
      wipByStatus,
      byFulfillmentMode,
      fulfillmentMode: null,
    };
  }

  /**
   * Buyurtmalar tahlili: holat taqsimoti, bekor qilinganlar (soni, qiymati,
   * sabablari), rewash foizi, yetkazish samaradorligi.
   */
  async getOrdersReport(query: ReportsQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const { range } = this.resolveAnalyticsRange(query, DateRangePeriod.LAST30);
    const mode = query.fulfillmentMode;

    const statusQb = this.orderRepo
      .createQueryBuilder('o')
      .select('o.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .where('o.company_id = :companyId', { companyId })
      .andWhere('o.created_at BETWEEN :from AND :to', {
        from: range.from,
        to: range.to,
      });
    this.applyFulfillmentMode(statusQb, mode);
    const statusRows = await statusQb
      .groupBy('o.status')
      .getRawMany<{ status: string; count: string }>();
    const statusCounts = statusRows.map((r) => ({
      status: r.status,
      count: Number(r.count),
    }));

    const createdQb = this.orderRepo
      .createQueryBuilder('o')
      .where('o.company_id = :companyId', { companyId })
      .andWhere('o.created_at BETWEEN :from AND :to', {
        from: range.from,
        to: range.to,
      });
    this.applyFulfillmentMode(createdQb, mode);

    const completedQb = this.orderRepo
      .createQueryBuilder('o')
      .select('COUNT(*)', 'count')
      .where('o.company_id = :companyId', { companyId })
      .andWhere('o.status = :status', {
        status: OrderLifecycleStatus.COMPLETED,
      })
      .andWhere('o.completed_at BETWEEN :from AND :to', {
        from: range.from,
        to: range.to,
      });
    this.applyFulfillmentMode(completedQb, mode);

    const cancelledQb = this.orderRepo
      .createQueryBuilder('o')
      .select('COUNT(*)', 'count')
      .addSelect('COALESCE(SUM(CAST(o.total_amount AS DECIMAL)), 0)', 'value')
      .where('o.company_id = :companyId', { companyId })
      .andWhere('o.cancelled_at BETWEEN :from AND :to', {
        from: range.from,
        to: range.to,
      });
    this.applyFulfillmentMode(cancelledQb, mode);

    const cancelReasonQb = this.orderRepo
      .createQueryBuilder('o')
      // Yagona buyumi topilmagan buyurtmani tizim o'zi bekor qiladi — turi
      // bo'sh, lekin u «eski yozuv» emas, sababi ma'lum.
      .select(
        `COALESCE(o.cancel_reason_category::text,
           CASE WHEN EXISTS (SELECT 1 FROM order_items li
                              WHERE li.order_id = o.id AND li.item_status = 'lost')
                THEN 'item_missing' ELSE :none END)`,
        'category',
      )
      .addSelect('COUNT(*)', 'count')
      .where('o.company_id = :companyId', { companyId })
      .andWhere('o.cancelled_at BETWEEN :from AND :to', {
        from: range.from,
        to: range.to,
      })
      .setParameter('none', '—');
    this.applyFulfillmentMode(cancelReasonQb, mode);

    const cancelFromQb = this.orderRepo
      .createQueryBuilder('o')
      .select('COALESCE(o.cancelled_from_status, :none)', 'status')
      .addSelect('COUNT(*)', 'count')
      .where('o.company_id = :companyId', { companyId })
      .andWhere('o.cancelled_at BETWEEN :from AND :to', {
        from: range.from,
        to: range.to,
      })
      .setParameter('none', '—');
    this.applyFulfillmentMode(cancelFromQb, mode);

    const [
      createdCount,
      completedRow,
      cancelledRow,
      cancelReasonRows,
      cancelFromStatusRows,
    ] = await Promise.all([
      createdQb.getCount(),
      completedQb.getRawOne<{ count: string }>(),
      cancelledQb.getRawOne<{ count: string; value: string }>(),
      cancelReasonQb
        .groupBy('category')
        .orderBy('count', 'DESC')
        .limit(10)
        .getRawMany<{ category: string; count: string }>(),
      cancelFromQb
        .groupBy('o.cancelled_from_status')
        .orderBy('count', 'DESC')
        .limit(12)
        .getRawMany<{ status: string; count: string }>(),
    ]);

    // Rewash foizi: COUNTED — completed_at; RETURNED — returned_at (qayta yuvish
    // e'lon qilingan davrda ko'rinsin).
    const rewashQb = this.workLogRepo
      .createQueryBuilder('w')
      .select('w.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .where('w.company_id = :companyId', { companyId })
      .andWhere(WORK_LOG_STATUS_PERIOD, {
        ...WORK_LOG_STATUS_PERIOD_PARAMS,
        from: range.from,
        to: range.to,
      });
    if (mode) {
      rewashQb
        .innerJoin(OrderItem, 'i_rw', 'i_rw.id = w.order_item_id')
        .innerJoin('i_rw.order', 'o_rw');
      this.applyFulfillmentMode(rewashQb, mode, 'o_rw');
    }
    const rewashRows = await rewashQb
      .groupBy('w.status')
      .getRawMany<{ status: string; count: string }>();
    let counted = 0;
    let returned = 0;
    for (const r of rewashRows) {
      if ((r.status as WorkLogStatus) === WorkLogStatus.COUNTED)
        counted = Number(r.count);
      if ((r.status as WorkLogStatus) === WorkLogStatus.RETURNED)
        returned = Number(r.count);
    }
    const rewashRate =
      counted + returned > 0 ? (returned / (counted + returned)) * 100 : 0;

    const hoursDiff = (a: string, b: string) =>
      `EXTRACT(EPOCH FROM (${a} - ${b})) / 3600`;
    const avgHours = (a: string, b: string) => `AVG(${hoursDiff(a, b)})`;

    const [
      deliveryRow,
      pickupLagRow,
      stageRow,
      orderTypeRows,
      reasonRows,
      bySourceRows,
      onTimeRow,
    ] = await Promise.all([
      // Yetkazish samaradorligi.
      (() => {
        const qb = this.orderRepo
          .createQueryBuilder('o')
          .select('COUNT(*)', 'count')
          .addSelect(
            `COALESCE(${avgHours('o.delivered_at', 'o.created_at')}, 0)`,
            'avgHours',
          )
          .where('o.company_id = :companyId', { companyId })
          .andWhere('o.delivered_at BETWEEN :from AND :to', {
            from: range.from,
            to: range.to,
          });
        this.applyFulfillmentMode(qb, mode);
        return qb.getRawOne<{ count: string; avgHours: string }>();
      })(),
      // Qabul (pickup) kechikishi.
      (() => {
        const qb = this.orderRepo
          .createQueryBuilder('o')
          .select(
            `COALESCE(${avgHours('o.picked_up_at', 'o.created_at')}, 0)`,
            'lag',
          )
          .where('o.company_id = :companyId', { companyId })
          .andWhere('o.picked_up_at BETWEEN :from AND :to', {
            from: range.from,
            to: range.to,
          });
        this.applyFulfillmentMode(qb, mode);
        return qb.getRawOne<{ lag: string }>();
      })(),
      // Ishlab chiqarish bosqichlari — har bosqich o'z voqeasi vaqti bo'yicha.
      (() => {
        const qb = this.itemRepo
          .createQueryBuilder('i')
          .innerJoin('i.order', 'o')
          .select(
            `COALESCE(AVG(${hoursDiff('i.washed_at', 'o.picked_up_at')}) FILTER (WHERE i.washed_at IS NOT NULL AND o.picked_up_at IS NOT NULL AND i.washed_at BETWEEN :from AND :to), 0)`,
            'wash',
          )
          .addSelect(
            `COALESCE(AVG(${hoursDiff('i.packaged_at', 'i.washed_at')}) FILTER (WHERE i.packaged_at IS NOT NULL AND i.washed_at IS NOT NULL AND i.packaged_at BETWEEN :from AND :to), 0)`,
            'pack',
          )
          .addSelect(
            `COALESCE(AVG(${hoursDiff('o.delivered_at', 'i.packaged_at')}) FILTER (WHERE o.delivered_at IS NOT NULL AND i.packaged_at IS NOT NULL AND o.delivered_at BETWEEN :from AND :to), 0)`,
            'deliver',
          )
          .where('i.company_id = :companyId', { companyId })
          .setParameter('from', range.from)
          .setParameter('to', range.to);
        this.applyFulfillmentMode(qb, mode);
        return qb.getRawOne<{ wash: string; pack: string; deliver: string }>();
      })(),
      // Tur bo'yicha (standart/tezkor) — bekor qilinganlar chiqariladi.
      // Shoshilinch bu yerda emas: u tur emas, dispetcherlik bayrog'i va
      // har ikkala turda ham uchraydi (alohida `urgentCount` bilan sanaladi).
      (() => {
        const qb = this.orderRepo
          .createQueryBuilder('o')
          .select('o.order_type', 'orderType')
          .addSelect('COUNT(*) FILTER (WHERE o.is_urgent)', 'urgentCount')
          .addSelect('COUNT(*)', 'count')
          .addSelect(
            'COALESCE(SUM(CAST(o.total_amount AS DECIMAL)), 0)',
            'revenue',
          )
          .addSelect(
            `COALESCE(${avgHours('o.delivered_at', 'o.created_at')}, 0)`,
            'avgLead',
          )
          .where('o.company_id = :companyId', { companyId })
          .andWhere('o.created_at BETWEEN :from AND :to', {
            from: range.from,
            to: range.to,
          })
          .andWhere('o.status != :cancelled', {
            cancelled: OrderLifecycleStatus.CANCELLED,
          });
        this.applyFulfillmentMode(qb, mode);
        return qb.groupBy('o.order_type').getRawMany<{
          orderType: string;
          urgentCount: string;
          count: string;
          revenue: string;
          avgLead: string;
        }>();
      })(),
      // Rewash sabablari (asosiy kategoriya).
      (() => {
        const qb = this.workLogRepo
          .createQueryBuilder('w')
          .select(
            'COALESCE(NULLIF(w.rewash_category, :empty), :none)',
            'reason',
          )
          .addSelect('COUNT(*)', 'count')
          .where('w.company_id = :companyId', { companyId })
          .andWhere('w.status = :st', { st: WorkLogStatus.RETURNED })
          .andWhere(WORK_LOG_RETURNED_PERIOD, {
            from: range.from,
            to: range.to,
          })
          .setParameter('empty', '')
          .setParameter('none', '—');
        if (mode) {
          qb.innerJoin(
            OrderItem,
            'i_rr',
            'i_rr.id = w.order_item_id',
          ).innerJoin('i_rr.order', 'o_rr');
          this.applyFulfillmentMode(qb, mode, 'o_rr');
        }
        return qb
          .groupBy('w.rewash_category')
          .orderBy('count', 'DESC')
          .limit(8)
          .getRawMany<{ reason: string; count: string }>();
      })(),
      // Qayerdan qaytgan: yetkazish / sex / joyida.
      (() => {
        const qb = this.workLogRepo
          .createQueryBuilder('w')
          .innerJoin('w.orderItem', 'oi')
          .innerJoin('oi.order', 'o')
          .select(
            `CASE
            WHEN oi.rewash_requested_by_role = 'driver' THEN 'delivery'
            WHEN o.fulfillment_mode = 'on_site' THEN 'on_site'
            WHEN oi.rewash_requested_by_role IN ('packager', 'company_admin') THEN 'workshop'
            ELSE 'other'
          END`,
            'source',
          )
          .addSelect('COUNT(*)', 'count')
          .where('w.company_id = :companyId', { companyId })
          .andWhere('w.status = :st', { st: WorkLogStatus.RETURNED })
          .andWhere(WORK_LOG_RETURNED_PERIOD, {
            from: range.from,
            to: range.to,
          });
        this.applyFulfillmentMode(qb, mode);
        return qb
          .groupBy(
            `CASE
            WHEN oi.rewash_requested_by_role = 'driver' THEN 'delivery'
            WHEN o.fulfillment_mode = 'on_site' THEN 'on_site'
            WHEN oi.rewash_requested_by_role IN ('packager', 'company_admin') THEN 'workshop'
            ELSE 'other'
          END`,
          )
          .getRawMany<{ source: string; count: string }>();
      })(),
      // O'z vaqtida yetkazish.
      (() => {
        const qb = this.orderRepo
          .createQueryBuilder('o')
          .select('COUNT(*)', 'total')
          .addSelect(
            `COUNT(*) FILTER (WHERE o.delivered_at <= ${windowDeadlineSql('o.delivery_scheduled_at', 'o.delivery_window_end')})`,
            'onTime',
          )
          .where('o.company_id = :companyId', { companyId })
          .andWhere('o.delivered_at BETWEEN :from AND :to', {
            from: range.from,
            to: range.to,
          })
          .andWhere('o.delivery_scheduled_at IS NOT NULL');
        this.applyFulfillmentMode(qb, mode);
        return qb.getRawOne<{ total: string; onTime: string }>();
      })(),
    ]);

    const onTimeTotal = Number(onTimeRow?.total ?? 0);
    const onTime = Number(onTimeRow?.onTime ?? 0);

    const [collection, wipRows, byFulfillmentMode] = await Promise.all([
      this.completedCollectionStats(companyId, range, mode),
      (() => {
        const wipQb = this.orderRepo
          .createQueryBuilder('o')
          .select('o.status', 'status')
          .addSelect('COUNT(*)', 'count')
          .where('o.company_id = :companyId', { companyId })
          .andWhere('o.status NOT IN (:...done)', {
            done: [
              OrderLifecycleStatus.COMPLETED,
              OrderLifecycleStatus.CANCELLED,
            ],
          });
        this.applyWipFulfillmentScope(wipQb, mode);
        return wipQb
          .groupBy('o.status')
          .orderBy('count', 'DESC')
          .getRawMany<{ status: string; count: string }>();
      })(),
      this.fulfillmentModeBreakdown(companyId, range),
    ]);

    const wipByStatus = wipRows.map((r) => ({
      status: r.status,
      count: Number(r.count),
    }));

    return {
      from: range.from,
      to: range.to,
      statusCounts,
      created: createdCount,
      completed: Number(completedRow?.count ?? 0),
      cancelled: {
        count: Number(cancelledRow?.count ?? 0),
        value: Number(cancelledRow?.value ?? 0).toFixed(2),
        reasons: cancelReasonRows.map((r) => ({
          reason: r.category,
          count: Number(r.count),
        })),
        fromStatuses: cancelFromStatusRows.map((r) => ({
          status: r.status,
          count: Number(r.count),
        })),
      },
      rewash: {
        counted,
        returned,
        rate: rewashRate.toFixed(1),
        reasons: reasonRows.map((r) => ({
          reason: r.reason,
          count: Number(r.count),
        })),
        bySource: bySourceRows.map((r) => ({
          source: r.source,
          count: Number(r.count),
        })),
      },
      stages: {
        pickupLag: Number(pickupLagRow?.lag ?? 0).toFixed(1),
        wash: Number(stageRow?.wash ?? 0).toFixed(1),
        package: Number(stageRow?.pack ?? 0).toFixed(1),
        delivery: Number(stageRow?.deliver ?? 0).toFixed(1),
      },
      byOrderType: orderTypeRows.map((r) => ({
        orderType: r.orderType,
        count: Number(r.count),
        urgentCount: Number(r.urgentCount),
        revenue: Number(r.revenue).toFixed(2),
        avgLeadTimeHours: Number(r.avgLead).toFixed(1),
      })),
      delivery: {
        deliveredCount: Number(deliveryRow?.count ?? 0),
        avgLeadTimeHours: Number(deliveryRow?.avgHours ?? 0).toFixed(1),
        onTime,
        late: onTimeTotal - onTime,
        scheduledCount: onTimeTotal,
        onTimeRate:
          onTimeTotal > 0 ? ((onTime / onTimeTotal) * 100).toFixed(1) : null,
      },
      unpaid: collection.unpaid.toFixed(2),
      collectionRate: collection.collectionRate,
      wipOpen: wipByStatus.reduce((s, r) => s + r.count, 0),
      wipByStatus,
      byFulfillmentMode,
      fulfillmentMode: mode ?? null,
    };
  }

  /** Xodimlar bo'yicha: ish + sifat + haq + rolga xos KPI (leaderboard). */
  async getWorkforce(query: ReportsQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const { range } = this.resolveAnalyticsRange(
      query,
      DateRangePeriod.THIS_MONTH,
    );
    const mode = query.fulfillmentMode;
    const fromIso = range.from.toISOString();
    const toIso = range.to.toISOString();
    const between = { from: range.from, to: range.to };

    const valuation = await this.payrollService.getWorkforceValuation(
      fromIso,
      toIso,
    );

    const countQb = this.workLogRepo
      .createQueryBuilder('w')
      .select('w.worker_id', 'workerId')
      .addSelect('w.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .where('w.company_id = :companyId', { companyId })
      .andWhere(WORK_LOG_STATUS_PERIOD, {
        ...WORK_LOG_STATUS_PERIOD_PARAMS,
        ...between,
      });
    if (mode) {
      countQb
        .innerJoin(OrderItem, 'i_f', 'i_f.id = w.order_item_id')
        .innerJoin('i_f.order', 'o_f');
      this.applyFulfillmentMode(countQb, mode, 'o_f');
    }

    const measureQb = this.workLogRepo
      .createQueryBuilder('w')
      .innerJoin(OrderItem, 'i', 'i.id = w.order_item_id')
      .innerJoin('i.service', 's')
      .select('w.worker_id', 'workerId')
      .addSelect('s.unit_type', 'unitType')
      .addSelect(
        `COALESCE(SUM(
            CASE
              WHEN s.unit_type IN ('sq_meter','kg') THEN COALESCE(i.area,0)
              ELSE i.quantity
            END * COALESCE(w.share,1)
          ), 0)`,
        'measure',
      )
      .where('w.company_id = :companyId', { companyId })
      .andWhere('w.status = :st', { st: WorkLogStatus.COUNTED })
      .andWhere('w.completed_at BETWEEN :from AND :to', between);
    if (mode) {
      measureQb.innerJoin('i.order', 'o');
      this.applyFulfillmentMode(measureQb, mode);
    }

    const [
      countRows,
      measureRows,
      pickupRows,
      deliveryRows,
      cashRows,
      operatorRows,
      cashierRows,
      storedRows,
    ] = await Promise.all([
      countQb
        .groupBy('w.worker_id')
        .addGroupBy('w.status')
        .getRawMany<{
          workerId: string;
          status: string;
          count: string;
        }>(),
      measureQb
        .groupBy('w.worker_id')
        .addGroupBy('s.unit_type')
        .getRawMany<{
          workerId: string;
          unitType: string;
          measure: string;
        }>(),
      (() => {
        const qb = this.orderRepo
          .createQueryBuilder('o')
          .select('COALESCE(o.pickup_collector_id, o.driver_id)', 'workerId')
          .addSelect('COUNT(*)', 'count')
          .addSelect(
            'COUNT(*) FILTER (WHERE o.pickup_scheduled_at IS NOT NULL)',
            'scheduled',
          )
          .addSelect(
            `COUNT(*) FILTER (WHERE o.pickup_scheduled_at IS NOT NULL AND o.picked_up_at <= ${windowDeadlineSql('o.pickup_scheduled_at', 'o.pickup_window_end')})`,
            'onTime',
          )
          .where('o.company_id = :companyId', { companyId })
          .andWhere('o.driver_id IS NOT NULL')
          .andWhere('o.picked_up_at BETWEEN :from AND :to', between);
        this.applyFulfillmentMode(qb, mode);
        return qb.groupBy('COALESCE(o.pickup_collector_id, o.driver_id)').getRawMany<{
          workerId: string;
          count: string;
          scheduled: string;
          onTime: string;
        }>();
      })(),
      (() => {
        const qb = this.orderRepo
          .createQueryBuilder('o')
          .select('o.delivery_driver_id', 'workerId')
          .addSelect('COUNT(*)', 'count')
          .addSelect(
            'COALESCE(SUM(CAST(o.total_amount AS DECIMAL)), 0)',
            'revenue',
          )
          .addSelect(
            'COUNT(*) FILTER (WHERE o.delivery_scheduled_at IS NOT NULL)',
            'scheduled',
          )
          .addSelect(
            `COUNT(*) FILTER (WHERE o.delivery_scheduled_at IS NOT NULL AND o.delivered_at <= ${windowDeadlineSql('o.delivery_scheduled_at', 'o.delivery_window_end')})`,
            'onTime',
          )
          .where('o.company_id = :companyId', { companyId })
          .andWhere('o.delivery_driver_id IS NOT NULL')
          .andWhere('o.delivered_at BETWEEN :from AND :to', between);
        this.applyFulfillmentMode(qb, mode);
        return qb.groupBy('o.delivery_driver_id').getRawMany<{
          workerId: string;
          count: string;
          revenue: string;
          scheduled: string;
          onTime: string;
        }>();
      })(),
      (() => {
        const qb = this.paymentRepo
          .createQueryBuilder('p')
          .select('p.collected_by_id', 'workerId')
          .addSelect('COUNT(*)', 'count')
          .addSelect('COALESCE(SUM(CAST(p.amount AS DECIMAL)), 0)', 'amount')
          .where('p.company_id = :companyId', { companyId })
          .andWhere('p.collected_by_id IS NOT NULL')
          .andWhere('p.status = :paymentStatus', {
            paymentStatus: PaymentStatus.COMPLETED,
          })
          .andWhere(`${PAYMENT_AT} BETWEEN :from AND :to`, between);
        if (mode) {
          qb.innerJoin('p.order', 'o');
          this.applyFulfillmentMode(qb, mode);
        }
        return qb
          .groupBy('p.collected_by_id')
          .getRawMany<{ workerId: string; count: string; amount: string }>();
      })(),
      (() => {
        const qb = this.orderRepo
          .createQueryBuilder('o')
          .select('o.operator_id', 'workerId')
          .addSelect('COUNT(*)', 'created')
          .addSelect(
            "COUNT(*) FILTER (WHERE o.status = 'cancelled')",
            'cancelled',
          )
          .addSelect(
            "COALESCE(SUM(CAST(o.total_amount AS DECIMAL)) FILTER (WHERE o.status != 'cancelled'), 0)",
            'revenue',
          )
          .where('o.company_id = :companyId', { companyId })
          .andWhere('o.operator_id IS NOT NULL')
          .andWhere('o.created_at BETWEEN :from AND :to', between);
        this.applyFulfillmentMode(qb, mode);
        return qb.groupBy('o.operator_id').getRawMany<{
          workerId: string;
          created: string;
          cancelled: string;
          revenue: string;
        }>();
      })(),
      (() => {
        const qb = this.paymentRepo
          .createQueryBuilder('p')
          .select('p.recorded_by_id', 'workerId')
          .addSelect('COUNT(*)', 'count')
          .addSelect('COALESCE(SUM(CAST(p.amount AS DECIMAL)), 0)', 'amount')
          .where('p.company_id = :companyId', { companyId })
          .andWhere('p.recorded_by_id IS NOT NULL')
          .andWhere('p.status = :paymentStatus', {
            paymentStatus: PaymentStatus.COMPLETED,
          })
          .andWhere(`${PAYMENT_AT} BETWEEN :from AND :to`, between);
        if (mode) {
          qb.innerJoin('p.order', 'o');
          this.applyFulfillmentMode(qb, mode);
        }
        return qb
          .groupBy('p.recorded_by_id')
          .getRawMany<{ workerId: string; count: string; amount: string }>();
      })(),
      (() => {
        const qb = this.orderRepo
          .createQueryBuilder('o')
          .select('o.stored_by_id', 'workerId')
          .addSelect('COUNT(*)', 'count')
          .where('o.company_id = :companyId', { companyId })
          .andWhere('o.stored_by_id IS NOT NULL')
          .andWhere('o.stored_at BETWEEN :from AND :to', between);
        this.applyFulfillmentMode(qb, mode);
        return qb
          .groupBy('o.stored_by_id')
          .getRawMany<{ workerId: string; count: string }>();
      })(),
    ]);

    // Ish jurnalining roli lavozimdan farq qilishi mumkin (`roleScorecard`) —
    // xodim bo'yicha yig'iladi.
    const rewashMap = new Map<string, { counted: number; returned: number }>();
    for (const r of countRows) {
      const key = r.workerId;
      const agg = rewashMap.get(key) ?? { counted: 0, returned: 0 };
      if ((r.status as WorkLogStatus) === WorkLogStatus.COUNTED)
        agg.counted += Number(r.count);
      if ((r.status as WorkLogStatus) === WorkLogStatus.RETURNED)
        agg.returned += Number(r.count);
      rewashMap.set(key, agg);
    }

    const measureMap = new Map<string, { sqm: number; kg: number }>();
    for (const r of measureRows) {
      const key = r.workerId;
      const agg = measureMap.get(key) ?? { sqm: 0, kg: 0 };
      const m = Number(r.measure);
      if (r.unitType === 'sq_meter') agg.sqm += m;
      else if (r.unitType === 'kg') agg.kg += m;
      measureMap.set(key, agg);
    }

    const pickupMap = new Map(
      pickupRows.map((r) => [
        r.workerId,
        {
          count: Number(r.count),
          scheduled: Number(r.scheduled),
          onTime: Number(r.onTime),
        },
      ]),
    );
    const deliveryMap = new Map(
      deliveryRows.map((r) => [
        r.workerId,
        {
          count: Number(r.count),
          revenue: Number(r.revenue),
          scheduled: Number(r.scheduled),
          onTime: Number(r.onTime),
        },
      ]),
    );
    const cashMap = new Map(
      cashRows.map((r) => [
        r.workerId,
        { count: Number(r.count), amount: Number(r.amount) },
      ]),
    );
    const operatorMap = new Map(
      operatorRows.map((r) => [
        r.workerId,
        {
          created: Number(r.created),
          cancelled: Number(r.cancelled),
          revenue: Number(r.revenue),
        },
      ]),
    );
    const cashierMap = new Map(
      cashierRows.map((r) => [
        r.workerId,
        { count: Number(r.count), amount: Number(r.amount) },
      ]),
    );
    const storedMap = new Map(
      storedRows.map((r) => [r.workerId, Number(r.count)]),
    );

    // Barcha faol xodimlar — faqat ish haqi > 0 bo‘lganlar emas (solishtirish uchun).
    const staffRoles =
      mode === OrderFulfillmentMode.ON_SITE
        ? [UserRole.ON_SITE_WASHER]
        : mode === OrderFulfillmentMode.WORKSHOP
          ? [
              UserRole.WASHER,
              UserRole.PACKAGER,
              UserRole.DRIVER,
              UserRole.OPERATOR,
            ]
          : [
              UserRole.WASHER,
              UserRole.PACKAGER,
              UserRole.DRIVER,
              UserRole.ON_SITE_WASHER,
              UserRole.OPERATOR,
              UserRole.CASHIER,
              // Menejer sexda ishlamaydi, lekin maoshi bor — jami ish haqiga kirsin.
              UserRole.MANAGER,
              // Korxona rahbari YO'Q — u xodim emas, egasi: ish haqi
              // hisoblanmaydi (`isPayrollStaff`), solishtirishda «0 so'm»
              // bilan birinchi o'rinda turardi (foydalanuvchi ko'rsatgan).
            ];
    const staff = await this.userRepo.find({
      where: { companyId, isActive: true, role: In(staffRoles) },
      select: ['id', 'fullName', 'avatarUrl', 'role'],
      order: { fullName: 'ASC' },
    });

    const valuationMap = new Map(valuation.map((v) => [v.workerId, v]));

    const rows = staff.map((u) => {
      const v = valuationMap.get(u.id);
      const rw = rewashMap.get(u.id) ?? {
        counted: 0,
        returned: 0,
      };
      const denom = rw.counted + rw.returned;
      const pickup = pickupMap.get(u.id);
      const delivery = deliveryMap.get(u.id);
      const cash = cashMap.get(u.id);
      const op = operatorMap.get(u.id);
      const cashReg = cashierMap.get(u.id);
      const pickupCount = pickup?.count ?? (mode ? 0 : (v?.pickupCount ?? 0));
      const deliveryCount =
        delivery?.count ?? (mode ? 0 : (v?.deliveryCount ?? 0));
      const deliveryScheduled = delivery?.scheduled ?? 0;
      const deliveryOnTime = delivery?.onTime ?? 0;
      const pickupScheduled = pickup?.scheduled ?? 0;
      const pickupOnTime = pickup?.onTime ?? 0;
      const measure = measureMap.get(u.id) ?? { sqm: 0, kg: 0 };
      // Filtrda workCount — filtered COUNTED; filtrsiz — valuation ulushi.
      const workCountFromLogs = mode ? rw.counted : (v?.workCount ?? 0);
      return {
        workerId: u.id,
        workerName: u.fullName,
        avatarUrl: u.avatarUrl,
        role: u.role,
        workCount: workCountFromLogs.toFixed(2),
        totalMeasure: mode
          ? (measure.sqm + measure.kg).toFixed(2)
          : (v?.totalMeasure ?? 0).toFixed(2),
        measureSqm: measure.sqm.toFixed(2),
        measureKg: measure.kg.toFixed(2),
        baseAmount: (v?.baseAmount ?? 0).toFixed(2),
        variableAmount: (v?.variableAmount ?? 0).toFixed(2),
        earned: (v?.earned ?? 0).toFixed(2),
        rewashRate:
          denom > 0 ? ((rw.returned / denom) * 100).toFixed(1) : '0.0',
        itemsCounted: rw.counted,
        itemsReturned: rw.returned,
        pickupCount,
        deliveryCount,
        deliveryScheduled,
        deliveryOnTime,
        orderCount: op?.created ?? (mode ? 0 : (v?.orderCount ?? 0)),
        ordersCancelled: op?.cancelled ?? 0,
        revenueGenerated: (op?.revenue ?? 0).toFixed(2),
        revenueDelivered: (delivery?.revenue ?? 0).toFixed(2),
        onTimeRate:
          deliveryScheduled > 0
            ? ((deliveryOnTime / deliveryScheduled) * 100).toFixed(1)
            : null,
        pickupOnTimeRate:
          pickupScheduled > 0
            ? ((pickupOnTime / pickupScheduled) * 100).toFixed(1)
            : null,
        cashCollected: (cash?.amount ?? 0).toFixed(2),
        paymentsRecorded: cashReg?.count ?? 0,
        paymentsAmount: (cashReg?.amount ?? 0).toFixed(2),
        ordersStored: storedMap.get(u.id) ?? 0,
      };
    });

    // Faol ishi yoki haqi borlar oldinda.
    rows.sort((a, b) => {
      const ea = Number(a.earned);
      const eb = Number(b.earned);
      if (eb !== ea) return eb - ea;
      const wa =
        a.itemsCounted + a.pickupCount + a.deliveryCount + a.orderCount;
      const wb =
        b.itemsCounted + b.pickupCount + b.deliveryCount + b.orderCount;
      if (wb !== wa) return wb - wa;
      return a.workerName.localeCompare(b.workerName, 'uz');
    });

    const roleSummaries = this.buildRoleSummaries(rows);

    const activeWorkerIds = new Set(
      rows
        .filter(
          (r) =>
            Number(r.earned) > 0 ||
            Number(r.workCount) > 0 ||
            r.pickupCount > 0 ||
            r.deliveryCount > 0 ||
            r.orderCount > 0 ||
            r.paymentsRecorded > 0 ||
            r.ordersStored > 0 ||
            Number(r.cashCollected) > 0,
        )
        .map((r) => r.workerId),
    );

    const scopedPay = rows.reduce((s, r) => s + Number(r.earned), 0);
    const jobRows = await this.workforceJobRows(companyId, between, mode);

    return {
      from: range.from,
      to: range.to,
      totalPay: scopedPay.toFixed(2),
      workerCount: activeWorkerIds.size || rows.length,
      payCompanyWide: false,
      rows,
      roleSummaries,
      jobRows,
    };
  }

  /**
   * «Ish turi bo'yicha» (egasi 2026-12-21, maket «Tsex sozlamalari →
   * Natijalar»): kim qaysi ISHNI qilgani — ish yozuvining o'z turi
   * (`w.role`, qo'shimcha ishda `w.work_id`), xodimning lavozimi EMAS.
   * Kichik tsexda bitta odam yuvadi ham, qadoqlaydi ham; lavozim bo'yicha
   * guruhlash uni bitta ustunga yozib, ikkinchi ishini yashirardi. Shu
   * sabab qatorlar `staff` ro'yxatidan emas, yozuvlardan quriladi — kassir
   * yoki menejer yuvgan bo'lsa ham ko'rinadi.
   *
   * Pul yo'q: haq lavozim/hisob-kitob bo'yicha («Lavozim bo'yicha» bo'limida,
   * `staffPay` bilan). Davr va sanash qoidalari `getWorkforce` bilan bir xil
   * (`WORK_LOG_STATUS_PERIOD`, m² — ulush bilan), shuning uchun bir xodimning
   * barcha ish turlari yig'indisi uning `itemsCounted` / `itemsReturned` iga
   * teng (int spec tekshiradi).
   */
  private async workforceJobRows(
    companyId: string,
    between: { from: Date; to: Date },
    mode: OrderFulfillmentMode | undefined,
  ) {
    const day = BUSINESS_DAY.replace('%COL%', 'w.completed_at');
    const qb = this.workLogRepo
      .createQueryBuilder('w')
      .innerJoin(User, 'u', 'u.id = w.worker_id')
      .innerJoin(OrderItem, 'i', 'i.id = w.order_item_id')
      .leftJoin(Service, 's', 's.id = i.service_id')
      .select('w.worker_id', 'workerId')
      .addSelect('u.full_name', 'workerName')
      .addSelect('u.avatar_url', 'avatarUrl')
      .addSelect('w.role', 'job')
      .addSelect('w.work_id', 'workId')
      .addSelect('MAX(w.work_name)', 'workName')
      .addSelect('COUNT(*) FILTER (WHERE w.status = :wlCounted)', 'counted')
      .addSelect('COUNT(*) FILTER (WHERE w.status = :wlReturned)', 'returned')
      .addSelect(
        `COALESCE(SUM(COALESCE(i.area, 0) * COALESCE(w.share, 1))
          FILTER (WHERE w.status = :wlCounted AND s.unit_type = 'sq_meter'), 0)`,
        'sqm',
      )
      .addSelect(
        `COUNT(DISTINCT ${day}) FILTER (WHERE w.status = :wlCounted)`,
        'days',
      )
      .where('w.company_id = :companyId', { companyId })
      .andWhere(WORK_LOG_STATUS_PERIOD, {
        ...WORK_LOG_STATUS_PERIOD_PARAMS,
        ...between,
      });
    if (mode) {
      qb.innerJoin('i.order', 'o');
      this.applyFulfillmentMode(qb, mode);
    }
    const raw = await qb
      .groupBy('w.worker_id')
      .addGroupBy('u.full_name')
      .addGroupBy('u.avatar_url')
      .addGroupBy('w.role')
      .addGroupBy('w.work_id')
      .getRawMany<{
        workerId: string;
        workerName: string;
        avatarUrl: string | null;
        job: WorkLogRole;
        workId: string | null;
        workName: string | null;
        counted: string;
        returned: string;
        sqm: string;
        days: string;
      }>();
    return raw
      .map((r) => {
        const counted = Number(r.counted);
        const returned = Number(r.returned);
        const days = Number(r.days);
        return {
          workerId: r.workerId,
          workerName: r.workerName,
          avatarUrl: r.avatarUrl,
          job: r.job,
          workId: r.job === WorkLogRole.EXTRA ? r.workId : null,
          workName: r.job === WorkLogRole.EXTRA ? r.workName : null,
          itemsCounted: counted,
          itemsReturned: returned,
          measureSqm: Number(r.sqm).toFixed(2),
          activeDays: days,
          perDay: days > 0 ? (counted / days).toFixed(1) : null,
          rewashRate:
            counted + returned > 0
              ? ((returned / (counted + returned)) * 100).toFixed(1)
              : null,
        };
      })
      .sort(
        (a, b) =>
          b.itemsCounted - a.itemsCounted ||
          a.workerName.localeCompare(b.workerName, 'uz'),
      );
  }

  /** Rol bo'yicha jami KPI — biznes egasi uchun qisqa ko'rinish. */
  private buildRoleSummaries(
    rows: Array<{
      role: string;
      earned: string;
      workCount: string;
      measureSqm: string;
      measureKg: string;
      itemsCounted: number;
      itemsReturned: number;
      pickupCount: number;
      deliveryCount: number;
      deliveryScheduled: number;
      deliveryOnTime: number;
      orderCount: number;
      ordersCancelled: number;
      revenueGenerated: string;
      revenueDelivered: string;
      cashCollected: string;
      paymentsRecorded: number;
      paymentsAmount: string;
      ordersStored: number;
    }>,
  ) {
    const byRole = <T>(role: string, fn: (rs: typeof rows) => T): T =>
      fn(rows.filter((r) => r.role === role));

    const avgRewash = (rs: typeof rows) => {
      const counted = rs.reduce((s, r) => s + r.itemsCounted, 0);
      const returned = rs.reduce((s, r) => s + r.itemsReturned, 0);
      const denom = counted + returned;
      return denom > 0 ? ((returned / denom) * 100).toFixed(1) : '0.0';
    };

    const sumPay = (rs: typeof rows) =>
      rs.reduce((s, r) => s + Number(r.earned), 0).toFixed(2);

    const sumMeasure = (rs: typeof rows) => ({
      measureSqm: rs.reduce((s, r) => s + Number(r.measureSqm), 0).toFixed(2),
      measureKg: rs.reduce((s, r) => s + Number(r.measureKg), 0).toFixed(2),
    });

    return {
      washer: byRole('washer', (rs) => ({
        workerCount: rs.length,
        totalPay: sumPay(rs),
        /** Ulush yig‘indisi ≈ jami yakunlangan buyum (birgalikda 0.5+0.5=1). */
        workShare: rs.reduce((s, r) => s + Number(r.workCount), 0).toFixed(2),
        /** Har bir xodim ishtirok etgan buyumlar (butun son; birgalikda ham 1). */
        itemsParticipated: rs.reduce((s, r) => s + r.itemsCounted, 0),
        ...sumMeasure(rs),
        avgRewashRate: avgRewash(rs),
      })),
      on_site_washer: byRole('on_site_washer', (rs) => ({
        workerCount: rs.length,
        totalPay: sumPay(rs),
        workShare: rs.reduce((s, r) => s + Number(r.workCount), 0).toFixed(2),
        itemsParticipated: rs.reduce((s, r) => s + r.itemsCounted, 0),
        ...sumMeasure(rs),
        avgRewashRate: avgRewash(rs),
      })),
      packager: byRole('packager', (rs) => ({
        workerCount: rs.length,
        totalPay: sumPay(rs),
        workShare: rs.reduce((s, r) => s + Number(r.workCount), 0).toFixed(2),
        itemsParticipated: rs.reduce((s, r) => s + r.itemsCounted, 0),
        ...sumMeasure(rs),
        avgRewashRate: avgRewash(rs),
        ordersStored: rs.reduce((s, r) => s + r.ordersStored, 0),
      })),
      driver: byRole('driver', (rs) => {
        const scheduled = rs.reduce((s, r) => s + r.deliveryScheduled, 0);
        const onTime = rs.reduce((s, r) => s + r.deliveryOnTime, 0);
        return {
          workerCount: rs.length,
          totalPay: sumPay(rs),
          pickups: rs.reduce((s, r) => s + r.pickupCount, 0),
          deliveries: rs.reduce((s, r) => s + r.deliveryCount, 0),
          onTimeRate:
            scheduled > 0 ? ((onTime / scheduled) * 100).toFixed(1) : null,
          cashCollected: rs
            .reduce((s, r) => s + Number(r.cashCollected), 0)
            .toFixed(2),
          revenueDelivered: rs
            .reduce((s, r) => s + Number(r.revenueDelivered), 0)
            .toFixed(2),
        };
      }),
      operator: byRole('operator', (rs) => {
        const created = rs.reduce((s, r) => s + r.orderCount, 0);
        const cancelled = rs.reduce((s, r) => s + r.ordersCancelled, 0);
        return {
          workerCount: rs.length,
          totalPay: sumPay(rs),
          ordersCreated: created,
          ordersCancelled: cancelled,
          cancelRate:
            created > 0 ? ((cancelled / created) * 100).toFixed(1) : '0.0',
          revenue: rs
            .reduce((s, r) => s + Number(r.revenueGenerated), 0)
            .toFixed(2),
        };
      }),
      cashier: byRole('cashier', (rs) => ({
        workerCount: rs.length,
        totalPay: sumPay(rs),
        paymentsRecorded: rs.reduce((s, r) => s + r.paymentsRecorded, 0),
        amount: rs.reduce((s, r) => s + Number(r.paymentsAmount), 0).toFixed(2),
      })),
    };
  }

  /** Bitta xodim tafsiloti: ish, hajm, rewash, haq, faol kunlar. */
  /**
   * Oldingi teng uzunlikdagi davr ko'rsatkichlari — o'sish/kamayish foizi uchun.
   * Faqat taqqoslashga kerak bo'lgan yig'ma raqamlar olinadi (kesimlar emas).
   */
  private async workforcePrevSnapshot(
    workerId: string,
    companyId: string,
    prev: DateRange,
  ) {
    const [valuation, countRows, activeDaysRow] = await Promise.all([
      this.payrollService
        .getWorkforceValuation(prev.from.toISOString(), prev.to.toISOString())
        .then((rows) => rows.filter((v) => v.workerId === workerId)),
      this.workLogRepo
        .createQueryBuilder('w')
        .select('w.status', 'status')
        .addSelect('COUNT(*)', 'count')
        .where('w.company_id = :companyId', { companyId })
        .andWhere('w.worker_id = :workerId', { workerId })
        .andWhere(WORK_LOG_STATUS_PERIOD, {
          ...WORK_LOG_STATUS_PERIOD_PARAMS,
          from: prev.from,
          to: prev.to,
        })
        .groupBy('w.status')
        .getRawMany<{ status: string; count: string }>(),
      this.workLogRepo
        .createQueryBuilder('w')
        .select(
          `COUNT(DISTINCT ${BUSINESS_DAY.replace('%COL%', 'w.completed_at')})`,
          'days',
        )
        .where('w.company_id = :companyId', { companyId })
        .andWhere('w.worker_id = :workerId', { workerId })
        .andWhere('w.status = :st', { st: WorkLogStatus.COUNTED })
        .andWhere('w.completed_at BETWEEN :from AND :to', {
          from: prev.from,
          to: prev.to,
        })
        .getRawOne<{ days: string }>(),
    ]);

    let counted = 0;
    let returned = 0;
    for (const r of countRows) {
      if ((r.status as WorkLogStatus) === WorkLogStatus.COUNTED)
        counted = Number(r.count);
      if ((r.status as WorkLogStatus) === WorkLogStatus.RETURNED)
        returned = Number(r.count);
    }
    const denom = counted + returned;
    const workCount = valuation.reduce((s, v) => s + v.workCount, 0);
    const activeDays = Number(activeDaysRow?.days ?? 0);

    return {
      earned: valuation.reduce((s, v) => s + v.earned, 0),
      workCount,
      totalMeasure: valuation.reduce((s, v) => s + v.totalMeasure, 0),
      pickupCount: valuation.reduce((s, v) => s + v.pickupCount, 0),
      deliveryCount: valuation.reduce((s, v) => s + v.deliveryCount, 0),
      activeDays,
      avgPerDay: activeDays > 0 ? workCount / activeDays : 0,
      rewashRate: denom > 0 ? (returned / denom) * 100 : 0,
    };
  }

  /**
   * Kun yoki xizmat qatoriga bosganda — buyurtma/hajm/haq tafsiloti (modal).
   */
  async getWorkforceWorkLines(
    workerId: string,
    query: {
      period?: DateRangePeriod;
      dateFrom?: string;
      dateTo?: string;
      day?: string;
      serviceId?: string;
      orderId?: string;
      rewash?: boolean;
    },
  ) {
    const { range } = this.resolveAnalyticsRange(
      query,
      DateRangePeriod.THIS_MONTH,
    );
    return this.payrollService.getWorkerWorkLines(
      workerId,
      range.from.toISOString(),
      range.to.toISOString(),
      {
        day: query.day,
        serviceId: query.serviceId,
        orderId: query.orderId,
        rewash: query.rewash,
      },
    );
  }

  /**
   * Operator — kunlik jadval drill-down:
   * - yetkazilgan (COMPLETED) — haq shu yerda;
   * - ochilgan — shu kuni yaratilganlar (kontekst).
   */
  async getOperatorDayOrders(
    workerId: string,
    query: {
      period?: DateRangePeriod;
      dateFrom?: string;
      dateTo?: string;
      day: string;
    },
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const { range } = this.resolveAnalyticsRange(
      query,
      DateRangePeriod.THIS_MONTH,
    );
    const dayCreated = BUSINESS_DAY.replace('%COL%', 'o.created_at');
    const dayCompleted = BUSINESS_DAY.replace('%COL%', 'o.completed_at');

    const selectOrderCols = (
      qb: ReturnType<typeof this.orderRepo.createQueryBuilder>,
    ) =>
      qb
        .leftJoin('o.customer', 'c')
        .select('o.id', 'orderId')
        .addSelect('o.order_number', 'orderNumber')
        .addSelect('o.status', 'status')
        .addSelect('o.total_amount', 'totalAmount')
        .addSelect('c.full_name', 'customerName')
        .addSelect('c.phone_number', 'customerPhone');

    type RawOrder = {
      orderId: string;
      orderNumber: string;
      date: Date;
      status: string;
      totalAmount: string;
      customerName: string | null;
      customerPhone: string | null;
    };

    const [openedRows, deliveredRows, breakdown] = await Promise.all([
      selectOrderCols(this.orderRepo.createQueryBuilder('o'))
        .addSelect('o.created_at', 'date')
        .where('o.company_id = :companyId', { companyId })
        .andWhere('o.operator_id = :workerId', { workerId })
        .andWhere('o.created_at BETWEEN :from AND :to', {
          from: range.from,
          to: range.to,
        })
        .andWhere(`${dayCreated} = :day`, { day: query.day })
        .orderBy('o.created_at', 'DESC')
        .getRawMany<RawOrder>(),
      selectOrderCols(this.orderRepo.createQueryBuilder('o'))
        .addSelect('o.completed_at', 'date')
        .where('o.company_id = :companyId', { companyId })
        .andWhere('o.operator_id = :workerId', { workerId })
        .andWhere('o.status = :completed', {
          completed: OrderLifecycleStatus.COMPLETED,
        })
        .andWhere('o.completed_at BETWEEN :from AND :to', {
          from: range.from,
          to: range.to,
        })
        .andWhere(`${dayCompleted} = :day`, { day: query.day })
        .orderBy('o.completed_at', 'DESC')
        .getRawMany<RawOrder>(),
      this.payrollService.getWorkerOrderBreakdown(
        workerId,
        'operator',
        range.from.toISOString(),
        range.to.toISOString(),
      ),
    ]);

    const earnedByOrder = new Map(
      breakdown.orders.map((o) => [o.orderId, o] as const),
    );

    const mapRow = (r: RawOrder) => {
      const pay = earnedByOrder.get(r.orderId);
      return {
        orderId: r.orderId,
        orderNumber: Number(r.orderNumber),
        date: r.date,
        status: r.status,
        totalAmount: Number(r.totalAmount || 0).toFixed(2),
        earned: pay?.earned ?? '0.00',
        percent: pay?.percent ?? null,
        perOrder: pay?.perOrder ?? null,
        customerName: r.customerName,
        customerPhone: r.customerPhone,
      };
    };

    const opened = openedRows.map(mapRow);
    const delivered = deliveredRows.map(mapRow);

    // Asosiy `orders` — yetkazilganlar (haq); bo‘sh bo‘lsa ochilganlar (kontekst).
    const orders = delivered.length ? delivered : opened;
    const totalAmount = delivered.reduce(
      (s, o) => s + Number(o.totalAmount),
      0,
    );
    const totalEarned = delivered.reduce((s, o) => s + Number(o.earned), 0);
    const openedAmount = opened
      .filter((o) => o.status !== OrderLifecycleStatus.CANCELLED)
      .reduce((s, o) => s + Number(o.totalAmount), 0);

    return {
      day: query.day,
      count: orders.length,
      openedCount: opened.length,
      deliveredCount: delivered.length,
      totalAmount: totalAmount.toFixed(2),
      openedAmount: openedAmount.toFixed(2),
      totalEarned: totalEarned.toFixed(2),
      orders,
      opened,
      delivered,
    };
  }

  /**
   * Haydovchi — kunlik jadvaldan reyslar (olib kelish / yetkazish).
   */
  async getDriverDayTrips(
    workerId: string,
    query: {
      period?: DateRangePeriod;
      dateFrom?: string;
      dateTo?: string;
      day: string;
    },
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const { range } = this.resolveAnalyticsRange(
      query,
      DateRangePeriod.THIS_MONTH,
    );
    const dayPickup = BUSINESS_DAY.replace('%COL%', 'o.picked_up_at');
    const dayDelivery = BUSINESS_DAY.replace('%COL%', 'o.delivered_at');

    const [pickupRows, deliveryRows, breakdown] = await Promise.all([
      this.orderRepo
        .createQueryBuilder('o')
        .leftJoin('o.customer', 'c')
        .select('o.id', 'orderId')
        .addSelect('o.order_number', 'orderNumber')
        .addSelect('o.picked_up_at', 'date')
        .addSelect('o.status', 'status')
        .addSelect('o.total_amount', 'totalAmount')
        .addSelect('c.full_name', 'customerName')
        .addSelect('c.phone_number', 'customerPhone')
        .where('o.company_id = :companyId', { companyId })
        .andWhere('COALESCE(o.pickup_collector_id, o.driver_id) = :workerId', { workerId })
        .andWhere('o.picked_up_at BETWEEN :from AND :to', {
          from: range.from,
          to: range.to,
        })
        .andWhere(`${dayPickup} = :day`, { day: query.day })
        .orderBy('o.picked_up_at', 'DESC')
        .getRawMany<{
          orderId: string;
          orderNumber: string;
          date: Date;
          status: string;
          totalAmount: string;
          customerName: string | null;
          customerPhone: string | null;
        }>(),
      this.orderRepo
        .createQueryBuilder('o')
        .leftJoin('o.customer', 'c')
        .select('o.id', 'orderId')
        .addSelect('o.order_number', 'orderNumber')
        .addSelect('o.delivered_at', 'date')
        .addSelect('o.status', 'status')
        .addSelect('o.total_amount', 'totalAmount')
        .addSelect('c.full_name', 'customerName')
        .addSelect('c.phone_number', 'customerPhone')
        .where('o.company_id = :companyId', { companyId })
        .andWhere('o.delivery_driver_id = :workerId', { workerId })
        .andWhere('o.delivered_at BETWEEN :from AND :to', {
          from: range.from,
          to: range.to,
        })
        .andWhere(`${dayDelivery} = :day`, { day: query.day })
        .orderBy('o.delivered_at', 'DESC')
        .getRawMany<{
          orderId: string;
          orderNumber: string;
          date: Date;
          status: string;
          totalAmount: string;
          customerName: string | null;
          customerPhone: string | null;
        }>(),
      this.payrollService.getWorkerOrderBreakdown(
        workerId,
        'driver',
        range.from.toISOString(),
        range.to.toISOString(),
      ),
    ]);

    const earnedByOrderKind = new Map(
      breakdown.orders.map((o) => [`${o.kind}:${o.orderId}`, o] as const),
    );

    const trips = [
      ...pickupRows.map((r) => {
        const pay = earnedByOrderKind.get(`pickup:${r.orderId}`);
        return {
          orderId: r.orderId,
          orderNumber: Number(r.orderNumber),
          date: r.date,
          status: r.status,
          kind: 'pickup' as const,
          totalAmount: Number(r.totalAmount || 0).toFixed(2),
          earned: pay?.earned ?? '0.00',
          percent: pay?.percent ?? null,
          customerName: r.customerName,
          customerPhone: r.customerPhone,
        };
      }),
      ...deliveryRows.map((r) => {
        const pay = earnedByOrderKind.get(`delivery:${r.orderId}`);
        return {
          orderId: r.orderId,
          orderNumber: Number(r.orderNumber),
          date: r.date,
          status: r.status,
          kind: 'delivery' as const,
          totalAmount: Number(r.totalAmount || 0).toFixed(2),
          earned: pay?.earned ?? '0.00',
          percent: pay?.percent ?? null,
          customerName: r.customerName,
          customerPhone: r.customerPhone,
        };
      }),
    ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    const totalEarned = trips.reduce((s, t) => s + Number(t.earned), 0);

    return {
      day: query.day,
      count: trips.length,
      pickups: pickupRows.length,
      deliveries: deliveryRows.length,
      totalEarned: totalEarned.toFixed(2),
      trips,
    };
  }

  async getWorkforceDetail(workerId: string, query: DateRangeQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const { range, prev } = this.resolveAnalyticsRange(
      query,
      DateRangePeriod.THIS_MONTH,
    );

    const valuation = (
      await this.payrollService.getWorkforceValuation(
        range.from.toISOString(),
        range.to.toISOString(),
      )
    ).filter((v) => v.workerId === workerId);

    const [
      countRows,
      activeDaysRow,
      trendRows,
      measureByServiceRows,
      reasonRows,
      serviceBreakdown,
      dailyVariableRows,
    ] = await Promise.all([
      this.workLogRepo
        .createQueryBuilder('w')
        .select('w.status', 'status')
        .addSelect('COUNT(*)', 'count')
        .where('w.company_id = :companyId', { companyId })
        .andWhere('w.worker_id = :workerId', { workerId })
        .andWhere(WORK_LOG_STATUS_PERIOD, {
          ...WORK_LOG_STATUS_PERIOD_PARAMS,
          from: range.from,
          to: range.to,
        })
        .groupBy('w.status')
        .getRawMany<{ status: string; count: string }>(),
      this.workLogRepo
        .createQueryBuilder('w')
        .select(
          `COUNT(DISTINCT ${BUSINESS_DAY.replace('%COL%', 'w.completed_at')})`,
          'days',
        )
        .where('w.company_id = :companyId', { companyId })
        .andWhere('w.worker_id = :workerId', { workerId })
        .andWhere('w.status = :st', { st: WorkLogStatus.COUNTED })
        .andWhere('w.completed_at BETWEEN :from AND :to', {
          from: range.from,
          to: range.to,
        })
        .getRawOne<{ days: string }>(),
      // Kunlik unumdorlik: dona + m² + kg.
      this.workLogRepo
        .createQueryBuilder('w')
        .leftJoin(OrderItem, 'i', 'i.id = w.order_item_id')
        .leftJoin('i.service', 's')
        .select(BUSINESS_DAY.replace('%COL%', 'w.completed_at'), 'day')
        .addSelect('COUNT(*)', 'count')
        .addSelect(
          `COALESCE(SUM(COALESCE(i.area,0) * COALESCE(w.share,1)) FILTER (
              WHERE s.unit_type = 'sq_meter'
            ), 0)`,
          'measureSqm',
        )
        .addSelect(
          `COALESCE(SUM(COALESCE(i.area,0) * COALESCE(w.share,1)) FILTER (
              WHERE s.unit_type = 'kg'
            ), 0)`,
          'measureKg',
        )
        .addSelect(
          `COALESCE(SUM(
              GREATEST(COALESCE(i.quantity, 1), 1) * COALESCE(w.share, 1)
            ) FILTER (
              WHERE s.unit_type = 'piece'
            ), 0)`,
          'measurePiece',
        )
        .where('w.company_id = :companyId', { companyId })
        .andWhere('w.worker_id = :workerId', { workerId })
        .andWhere('w.status = :st', { st: WorkLogStatus.COUNTED })
        .andWhere('w.completed_at BETWEEN :from AND :to', {
          from: range.from,
          to: range.to,
        })
        .groupBy('day')
        .getRawMany<{
          day: string;
          count: string;
          measureSqm: string;
          measureKg: string;
          measurePiece: string;
        }>(),
      // Kunlik hajm — xizmat × birlik (m² / kg / dona multi-line).
      this.workLogRepo
        .createQueryBuilder('w')
        .innerJoin(OrderItem, 'i', 'i.id = w.order_item_id')
        .innerJoin('i.service', 's')
        .select(BUSINESS_DAY.replace('%COL%', 'w.completed_at'), 'day')
        .addSelect('s.id', 'serviceId')
        .addSelect('s.name', 'serviceName')
        .addSelect('s.unit_type', 'unitType')
        .addSelect(
          `COALESCE(SUM(
              CASE
                WHEN s.unit_type = 'piece'
                  THEN GREATEST(COALESCE(i.quantity, 1), 1) * COALESCE(w.share, 1)
                ELSE COALESCE(i.area, 0) * COALESCE(w.share, 1)
              END
            ), 0)`,
          'measure',
        )
        .where('w.company_id = :companyId', { companyId })
        .andWhere('w.worker_id = :workerId', { workerId })
        .andWhere('w.status = :st', { st: WorkLogStatus.COUNTED })
        .andWhere('w.completed_at BETWEEN :from AND :to', {
          from: range.from,
          to: range.to,
        })
        .andWhere('s.unit_type IN (:...units)', {
          units: [
            ServiceUnitType.SQ_METER,
            ServiceUnitType.KG,
            ServiceUnitType.PIECE,
          ],
        })
        .groupBy('day')
        .addGroupBy('s.id')
        .addGroupBy('s.name')
        .addGroupBy('s.unit_type')
        .getRawMany<{
          day: string;
          serviceId: string;
          serviceName: string;
          unitType: string;
          measure: string;
        }>(),
      // Rewash sabablari (asosiy kategoriya, RETURNED yozuvlar).
      this.workLogRepo
        .createQueryBuilder('w')
        .select('COALESCE(NULLIF(w.rewash_category, :empty), :none)', 'reason')
        .addSelect('COUNT(*)', 'count')
        .where('w.company_id = :companyId', { companyId })
        .andWhere('w.worker_id = :workerId', { workerId })
        .andWhere('w.status = :st', { st: WorkLogStatus.RETURNED })
        .andWhere(WORK_LOG_RETURNED_PERIOD, {
          from: range.from,
          to: range.to,
        })
        .setParameter('empty', '')
        .setParameter('none', '—')
        .groupBy('w.rewash_category')
        .orderBy('count', 'DESC')
        .limit(8)
        .getRawMany<{ reason: string; count: string }>(),
      // Xizmat kesimi (haq bilan — PayrollService'dan).
      this.payrollService.getWorkerServiceBreakdown(
        workerId,
        range.from.toISOString(),
        range.to.toISOString(),
      ),
      this.payrollService.getWorkerDailyVariable(
        workerId,
        range.from.toISOString(),
        range.to.toISOString(),
      ),
    ]);

    let counted = 0;
    let returned = 0;
    for (const r of countRows) {
      if ((r.status as WorkLogStatus) === WorkLogStatus.COUNTED)
        counted = Number(r.count);
      if ((r.status as WorkLogStatus) === WorkLogStatus.RETURNED)
        returned = Number(r.count);
    }
    const denom = counted + returned;
    const activeDays = Number(activeDaysRow?.days ?? 0);
    let totalWork = valuation.reduce((s, v) => s + v.workCount, 0);

    const rawNum = (row: Record<string, unknown>, ...keys: string[]) => {
      for (const k of keys) {
        const v = row[k];
        if (v !== undefined && v !== null && v !== '') return Number(v);
      }
      return 0;
    };
    const trendMap = new Map(
      trendRows.map((r) => {
        const row = r as Record<string, unknown>;
        return [
          String(r.day),
          {
            count: rawNum(row, 'count'),
            measureSqm: rawNum(row, 'measureSqm', 'measuresqm'),
            measureKg: rawNum(row, 'measureKg', 'measurekg'),
            measurePiece: rawNum(row, 'measurePiece', 'measurepiece'),
          },
        ] as const;
      }),
    );
    const earnedByDay = new Map(
      dailyVariableRows.map((r) => [r.day, r.earned] as const),
    );
    const dailyTrend = this.enumerateBusinessDays(range).map((day) => {
      const row = trendMap.get(day);
      return {
        day,
        count: row?.count ?? 0,
        measureSqm: Number((row?.measureSqm ?? 0).toFixed(2)),
        measureKg: Number((row?.measureKg ?? 0).toFixed(2)),
        measurePiece: Number((row?.measurePiece ?? 0).toFixed(2)),
        earned: Number((earnedByDay.get(day) ?? 0).toFixed(2)),
      };
    });

    const catalogServices = await this.serviceRepo.find({
      where: { companyId, isActive: true },
      select: ['id', 'name', 'unitType'],
      order: { name: 'ASC' },
    });

    const normalizeUnit = (r: Record<string, unknown>) => ({
      day: String(r.day ?? ''),
      serviceId: String(r.serviceId ?? r.serviceid ?? ''),
      serviceName: String(r.serviceName ?? r.servicename ?? ''),
      unitType: String(r.unitType ?? r.unit_type ?? r.unittype ?? ''),
      measure: String(r.measure ?? '0'),
    });
    const measureRows = measureByServiceRows.map((r) =>
      normalizeUnit(r as Record<string, unknown>),
    );

    const dailyMeasureByService = {
      sq_meter: this.buildDailyMeasureByService(
        range,
        measureRows.filter((r) => r.unitType === ServiceUnitType.SQ_METER),
        catalogServices.filter((s) => s.unitType === ServiceUnitType.SQ_METER),
      ),
      kg: this.buildDailyMeasureByService(
        range,
        measureRows.filter((r) => r.unitType === ServiceUnitType.KG),
        catalogServices.filter((s) => s.unitType === ServiceUnitType.KG),
      ),
      piece: this.buildDailyMeasureByService(
        range,
        measureRows.filter((r) => r.unitType === ServiceUnitType.PIECE),
        catalogServices.filter((s) => s.unitType === ServiceUnitType.PIECE),
      ),
    };
    /** Orqaga mos: eski frontend kaliti. */
    const dailySqmByService = dailyMeasureByService.sq_meter;

    const worker = await this.userRepo.findOne({
      where: { id: workerId, companyId },
      select: ['id', 'fullName', 'role', 'monthlySalary'],
    });
    const role = worker?.role ?? valuation[0]?.role ?? '';
    const [scorecard, sourceOrders, payBreakdown, before] = await Promise.all([
      this.roleScorecard(workerId, role, range),
      this.payrollService.getWorkerOrderBreakdown(
        workerId,
        role,
        range.from.toISOString(),
        range.to.toISOString(),
      ),
      this.payrollService.getWorkerPayBreakdown(
        workerId,
        range.from.toISOString(),
        range.to.toISOString(),
      ),
      this.workforcePrevSnapshot(workerId, companyId, prev),
    ]);

    const earned = valuation.reduce((s, v) => s + v.earned, 0);
    const totalMeasure = valuation.reduce((s, v) => s + v.totalMeasure, 0);
    let pickupCount = valuation.reduce((s, v) => s + v.pickupCount, 0);
    let deliveryCount = valuation.reduce((s, v) => s + v.deliveryCount, 0);
    let pickupCountGrowth: number | null = null;
    let deliveryCountGrowth: number | null = null;
    let workCountGrowthOverride: number | null | undefined;
    const rewashRate = denom > 0 ? (returned / denom) * 100 : 0;
    let avgPerDay = activeDays > 0 ? totalWork / activeDays : 0;
    let finalActiveDays = activeDays;
    let finalDailyTrend = dailyTrend;
    let ordersCreatedGrowth: number | null = null;
    let revenueGrowth: number | null = null;
    let conversionRateGrowth: number | null = null;
    let cancelRateGrowth: number | null = null;
    let operatorActiveDaysGrowth: number | null = null;
    let operatorAvgPerDayGrowth: number | null = null;
    let cashCollectedGrowth: number | null = null;
    let onTimeRateGrowth: number | null = null;
    let tripsGrowth: number | null = null;

    if (role === 'operator' && scorecard.kind === 'operator') {
      finalActiveDays = scorecard.activeDays;
      avgPerDay = Number(scorecard.avgPerDay);

      const [orderDailyRows, completedDailyRows] = await Promise.all([
        this.orderRepo
          .createQueryBuilder('o')
          .select(BUSINESS_DAY.replace('%COL%', 'o.created_at'), 'day')
          .addSelect('COUNT(*)', 'count')
          .addSelect(
            "COALESCE(SUM(CAST(o.total_amount AS DECIMAL)) FILTER (WHERE o.status != 'cancelled'), 0)",
            'revenue',
          )
          .where('o.company_id = :companyId', { companyId })
          .andWhere('o.operator_id = :workerId', { workerId })
          .andWhere('o.created_at BETWEEN :from AND :to', {
            from: range.from,
            to: range.to,
          })
          .groupBy('day')
          .getRawMany<{ day: string; count: string; revenue: string }>(),
        // Haq / summa — yetkazilgan (COMPLETED) kuniga.
        this.orderRepo
          .createQueryBuilder('o')
          .select(BUSINESS_DAY.replace('%COL%', 'o.completed_at'), 'day')
          .addSelect('COUNT(*)', 'count')
          .addSelect(
            'COALESCE(SUM(CAST(o.total_amount AS DECIMAL)), 0)',
            'revenue',
          )
          .where('o.company_id = :companyId', { companyId })
          .andWhere('o.operator_id = :workerId', { workerId })
          .andWhere('o.status = :completed', {
            completed: OrderLifecycleStatus.COMPLETED,
          })
          .andWhere('o.completed_at BETWEEN :from AND :to', {
            from: range.from,
            to: range.to,
          })
          .groupBy('day')
          .getRawMany<{ day: string; count: string; revenue: string }>(),
      ]);

      const orderDayMap = new Map(
        orderDailyRows.map((r) => [
          String(r.day),
          {
            count: Number(r.count),
            revenue: Number(r.revenue),
          },
        ]),
      );
      const completedDayMap = new Map(
        completedDailyRows.map((r) => [
          String(r.day),
          {
            count: Number(r.count),
            revenue: Number(r.revenue),
          },
        ]),
      );

      finalDailyTrend = this.enumerateBusinessDays(range).map((day) => {
        const opened = orderDayMap.get(day);
        const completed = completedDayMap.get(day);
        return {
          day,
          count: opened?.count ?? 0,
          measureSqm: 0,
          measureKg: 0,
          measurePiece: 0,
          // Grafiklar: ochilgan kun summasi.
          revenue: Number((opened?.revenue ?? 0).toFixed(2)),
          // Jadval: yetkazilgan kun summasi (haq bilan bir xil sana).
          completedCount: completed?.count ?? 0,
          completedRevenue: Number((completed?.revenue ?? 0).toFixed(2)),
          earned: Number((earnedByDay.get(day) ?? 0).toFixed(2)),
        };
      });

      const prevScorecard = await this.roleScorecard(workerId, role, prev);
      if (prevScorecard.kind === 'operator') {
        ordersCreatedGrowth = this.growth(
          scorecard.ordersCreated,
          prevScorecard.ordersCreated,
        );
        revenueGrowth = this.growth(
          Number(scorecard.revenue),
          Number(prevScorecard.revenue),
        );
        const conv =
          scorecard.conversionRate != null
            ? Number(scorecard.conversionRate)
            : null;
        const prevConv =
          prevScorecard.conversionRate != null
            ? Number(prevScorecard.conversionRate)
            : null;
        conversionRateGrowth =
          conv != null && prevConv != null
            ? this.rateGrowth(conv, prevConv, prevScorecard.followUps > 0)
            : null;
        cancelRateGrowth = this.rateGrowth(
          Number(scorecard.cancelRate),
          Number(prevScorecard.cancelRate),
          prevScorecard.ordersCreated > 0,
        );
        operatorActiveDaysGrowth = this.growth(
          scorecard.activeDays,
          prevScorecard.activeDays,
        );
        operatorAvgPerDayGrowth = this.growth(
          Number(scorecard.avgPerDay),
          Number(prevScorecard.avgPerDay),
        );
      }
    }

    if (role === 'driver' && scorecard.kind === 'driver') {
      finalActiveDays = scorecard.activeDays;
      avgPerDay = Number(scorecard.avgPerDay);

      const dayPickup = BUSINESS_DAY.replace('%COL%', 'o.picked_up_at');
      const dayDelivery = BUSINESS_DAY.replace('%COL%', 'o.delivered_at');
      const [pickupDailyRows, deliveryDailyRows] = await Promise.all([
        this.orderRepo
          .createQueryBuilder('o')
          .select(dayPickup, 'day')
          .addSelect('COUNT(*)', 'count')
          .where('o.company_id = :companyId', { companyId })
          .andWhere('COALESCE(o.pickup_collector_id, o.driver_id) = :workerId', { workerId })
          .andWhere('o.picked_up_at BETWEEN :from AND :to', {
            from: range.from,
            to: range.to,
          })
          .groupBy('day')
          .getRawMany<{ day: string; count: string }>(),
        this.orderRepo
          .createQueryBuilder('o')
          .select(dayDelivery, 'day')
          .addSelect('COUNT(*)', 'count')
          .where('o.company_id = :companyId', { companyId })
          .andWhere('o.delivery_driver_id = :workerId', { workerId })
          .andWhere('o.delivered_at BETWEEN :from AND :to', {
            from: range.from,
            to: range.to,
          })
          .groupBy('day')
          .getRawMany<{ day: string; count: string }>(),
      ]);

      const pickupMap = new Map(
        pickupDailyRows.map((r) => [String(r.day), Number(r.count)] as const),
      );
      const deliveryMap = new Map(
        deliveryDailyRows.map((r) => [String(r.day), Number(r.count)] as const),
      );

      finalDailyTrend = this.enumerateBusinessDays(range).map((day) => {
        const pickups = pickupMap.get(day) ?? 0;
        const deliveries = deliveryMap.get(day) ?? 0;
        return {
          day,
          count: pickups + deliveries,
          pickups,
          deliveries,
          measureSqm: 0,
          measureKg: 0,
          measurePiece: 0,
          earned: Number((earnedByDay.get(day) ?? 0).toFixed(2)),
        };
      });

      const prevScorecard = await this.roleScorecard(workerId, role, prev);
      // Haydovchi sonlari — SAFAR SANASI bo'yicha (olib kelgan / yetkazgan
      // payt), kartochka va grafik bilan bir manba. Ilgari umumiy son va
      // foizlar ish haqi hisobidan (buyurtma YOPILGAN kun, faqat foizi bor
      // haydovchi) olinardi: kartochkada «Olib kelgan: 12» turib, ostidagi
      // foiz boshqa sonlardan hisoblanardi.
      pickupCount = scorecard.pickups;
      deliveryCount = scorecard.deliveries;
      totalWork = scorecard.pickups + scorecard.deliveries;
      if (prevScorecard.kind === 'driver') {
        const trips = scorecard.pickups + scorecard.deliveries;
        const prevTrips = prevScorecard.pickups + prevScorecard.deliveries;
        tripsGrowth = this.growth(trips, prevTrips);
        workCountGrowthOverride = tripsGrowth;
        pickupCountGrowth = this.growth(scorecard.pickups, prevScorecard.pickups);
        deliveryCountGrowth = this.growth(
          scorecard.deliveries,
          prevScorecard.deliveries,
        );
        cashCollectedGrowth = this.growth(
          Number(scorecard.cashCollected),
          Number(prevScorecard.cashCollected),
        );
        const onTime =
          scorecard.onTimeRate != null ? Number(scorecard.onTimeRate) : null;
        const prevOnTime =
          prevScorecard.onTimeRate != null
            ? Number(prevScorecard.onTimeRate)
            : null;
        onTimeRateGrowth =
          onTime != null && prevOnTime != null
            ? this.rateGrowth(onTime, prevOnTime, prevScorecard.deliveries > 0)
            : null;
        operatorActiveDaysGrowth = this.growth(
          scorecard.activeDays,
          prevScorecard.activeDays,
        );
        operatorAvgPerDayGrowth = this.growth(
          Number(scorecard.avgPerDay),
          Number(prevScorecard.avgPerDay),
        );
      }
    }

    return {
      from: range.from,
      to: range.to,
      workerId,
      workerName: worker?.fullName ?? valuation[0]?.workerName ?? null,
      role,
      monthlySalary: Number(worker?.monthlySalary ?? 0).toFixed(2),
      earned: earned.toFixed(2),
      baseAmount: valuation.reduce((s, v) => s + v.baseAmount, 0).toFixed(2),
      variableAmount: valuation
        .reduce((s, v) => s + v.variableAmount, 0)
        .toFixed(2),
      bonusAmount: valuation.reduce((s, v) => s + v.bonusAmount, 0).toFixed(2),
      penaltyAmount: valuation
        .reduce((s, v) => s + v.penaltyAmount, 0)
        .toFixed(2),
      workCount: totalWork.toFixed(2),
      totalMeasure: totalMeasure.toFixed(2),
      rewashRate: rewashRate.toFixed(1),
      returnedCount: returned,
      pickupCount,
      deliveryCount,
      activeDays: finalActiveDays,
      avgPerDay: avgPerDay.toFixed(1),
      prevFrom: prev.from,
      prevTo: prev.to,
      earnedGrowth: this.growth(earned, before.earned),
      workCountGrowth:
        workCountGrowthOverride !== undefined
          ? workCountGrowthOverride
          : this.growth(totalWork, before.workCount),
      totalMeasureGrowth: this.growth(totalMeasure, before.totalMeasure),
      activeDaysGrowth:
        operatorActiveDaysGrowth ??
        this.growth(finalActiveDays, before.activeDays),
      avgPerDayGrowth:
        operatorAvgPerDayGrowth ?? this.growth(avgPerDay, before.avgPerDay),
      rewashRateGrowth: this.rateGrowth(
        rewashRate,
        before.rewashRate,
        before.workCount > 0 || before.activeDays > 0,
      ),
      pickupCountGrowth:
        role === 'driver'
          ? pickupCountGrowth
          : this.growth(pickupCount, before.pickupCount),
      deliveryCountGrowth:
        role === 'driver'
          ? deliveryCountGrowth
          : this.growth(deliveryCount, before.deliveryCount),
      ordersCreatedGrowth,
      revenueGrowth,
      conversionRateGrowth,
      cancelRateGrowth,
      cashCollectedGrowth,
      onTimeRateGrowth,
      tripsGrowth,
      serviceBreakdown,
      dailyTrend: finalDailyTrend,
      dailyMeasureByService,
      dailySqmByService,
      rewashReasons: reasonRows.map((r) => ({
        reason: r.reason,
        count: Number(r.count),
      })),
      scorecard,
      sourceOrders,
      payBreakdown,
    };
  }

  /**
   * Kunlik hajm — xizmat kesimi (multi-line chart).
   * Katalogdagi aktiv xizmatlar 0 bo‘lsa ham legendda chiqadi.
   * 12 dan oshsa: eng ko‘p 11 + «other».
   */
  private buildDailyMeasureByService(
    range: DateRange,
    rows: {
      day: string;
      serviceId: string;
      serviceName: string;
      measure: string;
    }[],
    catalog: { id: string; name: string }[] = [],
  ): {
    series: { key: string; name: string }[];
    points: { day: string; [key: string]: string | number }[];
  } {
    const totals = new Map<string, { name: string; total: number }>();

    for (const s of catalog) {
      totals.set(s.id, { name: s.name, total: 0 });
    }
    for (const r of rows) {
      const m = Number(r.measure) || 0;
      const prev = totals.get(r.serviceId);
      if (prev) {
        prev.total += m;
        if (!prev.name && r.serviceName) prev.name = r.serviceName;
      } else {
        totals.set(r.serviceId, {
          name: r.serviceName || '—',
          total: m,
        });
      }
    }

    const ranked = [...totals.entries()]
      .map(([id, v]) => ({ id, name: v.name, total: v.total }))
      .sort((a, b) => {
        if (b.total !== a.total) return b.total - a.total;
        return a.name.localeCompare(b.name, 'uz');
      });

    const MAX = 12;
    const top = ranked.length > MAX ? ranked.slice(0, MAX - 1) : ranked;
    const rest = ranked.length > MAX ? ranked.slice(MAX - 1) : [];
    const topIds = new Set(top.map((s) => s.id));
    const otherKey = '_other';

    const series: { key: string; name: string }[] = top.map((s) => ({
      key: s.id,
      name: s.name,
    }));
    if (rest.length) {
      series.push({ key: otherKey, name: 'other' });
    }

    type DayVals = Record<string, number>;
    const byDay = new Map<string, DayVals>();
    for (const r of rows) {
      const m = Number(r.measure) || 0;
      if (m <= 0) continue;
      const key = topIds.has(r.serviceId)
        ? r.serviceId
        : rest.length
          ? otherKey
          : null;
      if (!key) continue;
      let dayMap = byDay.get(r.day);
      if (!dayMap) {
        dayMap = {};
        byDay.set(r.day, dayMap);
      }
      dayMap[key] = (dayMap[key] ?? 0) + m;
    }

    const points = this.enumerateBusinessDays(range).map((day) => {
      const vals = byDay.get(day) ?? {};
      const point: { day: string; [key: string]: string | number } = { day };
      for (const s of series) {
        // 0 ham aniq yoziladi — legend va chiziq ko‘rinsin.
        point[s.key] = Number((vals[s.key] ?? 0).toFixed(2));
      }
      return point;
    });

    return { series, points };
  }

  /** Rolga xos KPI. Frontend rol bo'yicha ko'rsatadi. */
  private async roleScorecard(
    workerId: string,
    role: string,
    range: DateRange,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const between = { from: range.from, to: range.to };

    // Rol filtri YO'Q: yuvuvchi qadoqlashi va dazmollashi, qadoqlovchi faqat
    // dazmollashi mumkin — jurnalda bu boshqa rol bilan yoziladi. Filtr bilan
    // haqi bor, «bajarilgan ishlari» esa 0 chiqardi (egasi, 2026-12-20).
    const workshopRole =
      role === 'washer' || role === 'packager' || role === 'on_site_washer';
    if (workshopRole || role === 'manager') {
      const [
        workRow,
        daysRow,
        storedRow,
        returnsRow,
        topRewashRow,
        topWorkRow,
      ] = await Promise.all([
        this.workLogRepo
          .createQueryBuilder('w')
          .leftJoin(OrderItem, 'i', 'i.id = w.order_item_id')
          .leftJoin('i.service', 's')
          .select(
            `COUNT(*) FILTER (WHERE w.status = '${WorkLogStatus.COUNTED}')`,
            'counted',
          )
          .addSelect(
            `COUNT(*) FILTER (WHERE w.status = '${WorkLogStatus.RETURNED}')`,
            'returned',
          )
          .addSelect(
            `COALESCE(SUM(COALESCE(w.share,1)) FILTER (
              WHERE w.status = '${WorkLogStatus.COUNTED}'
            ), 0)`,
            'workShare',
          )
          .addSelect(
            `COALESCE(AVG(COALESCE(w.share,1)) FILTER (
              WHERE w.status = '${WorkLogStatus.COUNTED}'
            ), 0)`,
            'avgShare',
          )
          .addSelect(
            `COUNT(*) FILTER (
              WHERE w.status = '${WorkLogStatus.COUNTED}'
                AND COALESCE(w.share, 1) < 0.999
            )`,
            'teamCount',
          )
          .addSelect(
            `COALESCE(SUM(COALESCE(i.area,0) * COALESCE(w.share,1)) FILTER (
              WHERE w.status = '${WorkLogStatus.COUNTED}' AND s.unit_type = 'sq_meter'
            ), 0)`,
            'measureSqm',
          )
          .addSelect(
            `COALESCE(SUM(COALESCE(i.area,0) * COALESCE(w.share,1)) FILTER (
              WHERE w.status = '${WorkLogStatus.COUNTED}' AND s.unit_type = 'kg'
            ), 0)`,
            'measureKg',
          )
          .addSelect(
            `COALESCE(SUM(
              GREATEST(COALESCE(i.quantity, 1), 1) * COALESCE(w.share, 1)
            ) FILTER (
              WHERE w.status = '${WorkLogStatus.COUNTED}' AND s.unit_type = 'piece'
            ), 0)`,
            'measurePiece',
          )
          .where('w.company_id = :companyId', { companyId })
          .andWhere('w.worker_id = :workerId', { workerId })
          .andWhere(WORK_LOG_STATUS_PERIOD, {
            ...WORK_LOG_STATUS_PERIOD_PARAMS,
            ...between,
          })
          .getRawOne<{
            counted: string;
            returned: string;
            workShare: string;
            avgShare: string;
            teamCount: string;
            measureSqm: string;
            measureKg: string;
            measurePiece: string;
          }>(),
        this.workLogRepo
          .createQueryBuilder('w')
          .select(
            `COUNT(DISTINCT ${BUSINESS_DAY.replace('%COL%', 'w.completed_at')})`,
            'days',
          )
          .where('w.company_id = :companyId', { companyId })
          .andWhere('w.worker_id = :workerId', { workerId })
          .andWhere('w.status = :st', { st: WorkLogStatus.COUNTED })
          .andWhere('w.completed_at BETWEEN :from AND :to', between)
          .getRawOne<{ days: string }>(),
        role === 'packager'
          ? this.orderRepo
              .createQueryBuilder('o')
              .select('COUNT(*)', 'count')
              .where('o.company_id = :companyId', { companyId })
              .andWhere('o.stored_by_id = :workerId', { workerId })
              .andWhere('o.stored_at BETWEEN :from AND :to', between)
              .getRawOne<{ count: string }>()
          : Promise.resolve(null),
        role === 'packager'
          ? this.workLogRepo
              .createQueryBuilder('w')
              .select('COUNT(*)', 'count')
              .where('w.company_id = :companyId', { companyId })
              .andWhere('w.returned_by_id = :workerId', { workerId })
              .andWhere('w.status = :st', { st: WorkLogStatus.RETURNED })
              .andWhere('w.returned_at BETWEEN :from AND :to', between)
              .getRawOne<{ count: string }>()
          : Promise.resolve(null),
        this.workLogRepo
          .createQueryBuilder('w')
          .innerJoin(OrderItem, 'i', 'i.id = w.order_item_id')
          .innerJoin('i.service', 's')
          .select('s.id', 'serviceId')
          .addSelect('s.name', 'serviceName')
          .addSelect('COUNT(*)', 'count')
          .where('w.company_id = :companyId', { companyId })
          .andWhere('w.worker_id = :workerId', { workerId })
          .andWhere('w.status = :st', { st: WorkLogStatus.RETURNED })
          .andWhere(WORK_LOG_RETURNED_PERIOD, between)
          .groupBy('s.id')
          .addGroupBy('s.name')
          .orderBy('count', 'DESC')
          .limit(1)
          .getRawOne<{
            serviceId: string;
            serviceName: string;
            count: string;
          }>(),
        this.workLogRepo
          .createQueryBuilder('w')
          .innerJoin(OrderItem, 'i', 'i.id = w.order_item_id')
          .innerJoin('i.service', 's')
          .select('s.id', 'serviceId')
          .addSelect('s.name', 'serviceName')
          .addSelect('COUNT(*)', 'count')
          .where('w.company_id = :companyId', { companyId })
          .andWhere('w.worker_id = :workerId', { workerId })
          .andWhere('w.status = :st', { st: WorkLogStatus.COUNTED })
          .andWhere('w.completed_at BETWEEN :from AND :to', between)
          .groupBy('s.id')
          .addGroupBy('s.name')
          .orderBy('count', 'DESC')
          .limit(1)
          .getRawOne<{
            serviceId: string;
            serviceName: string;
            count: string;
          }>(),
      ]);
      const counted = Number(workRow?.counted ?? 0);
      const returned = Number(workRow?.returned ?? 0);
      const denom = counted + returned;
      const activeDays = Number(daysRow?.days ?? 0);
      const teamCount = Number(workRow?.teamCount ?? 0);
      const measureSqm = Number(workRow?.measureSqm ?? 0);
      const measureKg = Number(workRow?.measureKg ?? 0);
      const measurePiece = Number(workRow?.measurePiece ?? 0);
      const pickTopService = (
        row:
          | {
              serviceId?: string;
              serviceid?: string;
              serviceName?: string;
              servicename?: string;
              count: string;
            }
          | null
          | undefined,
      ) =>
        row && Number(row.count) > 0
          ? {
              serviceId: String(row.serviceId ?? row.serviceid ?? ''),
              serviceName: String(row.serviceName ?? row.servicename ?? '—'),
              count: Number(row.count),
            }
          : null;
      const topRewash = pickTopService(topRewashRow);
      const topWork = pickTopService(topWorkRow);
      const base = {
        itemsCounted: counted,
        itemsReturned: returned,
        rewashRate: denom > 0 ? ((returned / denom) * 100).toFixed(1) : '0.0',
        workShare: Number(workRow?.workShare ?? 0).toFixed(2),
        avgShare: Number(workRow?.avgShare ?? 0).toFixed(2),
        teamWorkPct:
          counted > 0 ? ((teamCount / counted) * 100).toFixed(1) : '0.0',
        measureSqm: measureSqm.toFixed(2),
        measureKg: measureKg.toFixed(2),
        measurePiece: measurePiece.toFixed(2),
        avgSqmPerDay:
          activeDays > 0 ? (measureSqm / activeDays).toFixed(1) : '0.0',
        avgKgPerDay:
          activeDays > 0 ? (measureKg / activeDays).toFixed(1) : '0.0',
        avgPiecePerDay:
          activeDays > 0 ? (measurePiece / activeDays).toFixed(1) : '0.0',
        activeDays,
        avgPerDay: activeDays > 0 ? (counted / activeDays).toFixed(1) : '0.0',
        topRewashService: topRewash,
        topWorkService: topWork,
      };
      if (role === 'packager') {
        return {
          kind: 'packager' as const,
          ...base,
          ordersStored: Number(storedRow?.count ?? 0),
          returnsInitiated: Number(returnsRow?.count ?? 0),
        };
      }
      // Joyida yuvuvchi — sex yuvuvchi bilan bir xil KPI kartasi.
      return { kind: 'washer' as const, ...base };
    }

    if (role === 'operator') {
      const [ordersRow, followUpRow, daysRow, callOutcomeRows] =
        await Promise.all([
          this.orderRepo
            .createQueryBuilder('o')
            .select('COUNT(*)', 'created')
            .addSelect(
              "COUNT(*) FILTER (WHERE o.status != 'cancelled')",
              'active',
            )
            .addSelect(
              "COUNT(*) FILTER (WHERE o.status = 'cancelled')",
              'cancelled',
            )
            .addSelect(
              "COALESCE(SUM(CAST(o.total_amount AS DECIMAL)) FILTER (WHERE o.status != 'cancelled'), 0)",
              'revenue',
            )
            .where('o.company_id = :companyId', { companyId })
            .andWhere('o.operator_id = :workerId', { workerId })
            .andWhere('o.created_at BETWEEN :from AND :to', between)
            .getRawOne<{
              created: string;
              active: string;
              cancelled: string;
              revenue: string;
            }>(),
          this.callLogRepo
            .createQueryBuilder('l')
            .select(
              `COUNT(*) FILTER (WHERE l.type = '${CustomerCallLogType.ORDER_CREATED}')`,
              'converted',
            )
            .addSelect(
              `COUNT(*) FILTER (
              WHERE l.type = '${CustomerCallLogType.ORDER_CREATED}'
                 OR l.type IN (${SALES_FAILED_TYPES.map((t) => `'${t}'`).join(',')})
            )`,
              'total',
            )
            .where('l.company_id = :companyId', { companyId })
            .andWhere('l.operator_id = :workerId', { workerId })
            .andWhere('l.created_at BETWEEN :from AND :to', between)
            .andWhere(
              `l.type IN (${[...SALES_CONVERTED_TYPES, ...SALES_FAILED_TYPES].map((t) => `'${t}'`).join(',')})`,
            )
            .getRawOne<{ total: string; converted: string }>(),
          this.orderRepo
            .createQueryBuilder('o')
            .select(
              `COUNT(DISTINCT ${BUSINESS_DAY.replace('%COL%', 'o.created_at')})`,
              'days',
            )
            .where('o.company_id = :companyId', { companyId })
            .andWhere('o.operator_id = :workerId', { workerId })
            .andWhere('o.created_at BETWEEN :from AND :to', between)
            .getRawOne<{ days: string }>(),
          this.callLogRepo
            .createQueryBuilder('l')
            .select('l.type', 'type')
            .addSelect('COUNT(*)', 'count')
            .where('l.company_id = :companyId', { companyId })
            .andWhere('l.operator_id = :workerId', { workerId })
            .andWhere('l.created_at BETWEEN :from AND :to', between)
            .groupBy('l.type')
            .orderBy('count', 'DESC')
            .getRawMany<{ type: string; count: string }>(),
        ]);
      const created = Number(ordersRow?.created ?? 0);
      const active = Number(ordersRow?.active ?? 0);
      const cancelled = Number(ordersRow?.cancelled ?? 0);
      const revenue = Number(ordersRow?.revenue ?? 0);
      const fuTotal = Number(followUpRow?.total ?? 0);
      const converted = Number(followUpRow?.converted ?? 0);
      const activeDays = Number(daysRow?.days ?? 0);
      const callOutcomes = callOutcomeRows.map((r) => ({
        type: r.type,
        count: Number(r.count),
      }));
      const callsTotal = callOutcomes.reduce((s, x) => s + x.count, 0);
      return {
        kind: 'operator' as const,
        ordersCreated: created,
        ordersCancelled: cancelled,
        cancelRate:
          created > 0 ? ((cancelled / created) * 100).toFixed(1) : '0.0',
        revenue: revenue.toFixed(2),
        avgCheck: active > 0 ? (revenue / active).toFixed(2) : '0.00',
        followUps: fuTotal,
        conversions: converted,
        conversionRate:
          fuTotal > 0 ? ((converted / fuTotal) * 100).toFixed(1) : null,
        activeDays,
        avgPerDay: activeDays > 0 ? (created / activeDays).toFixed(1) : '0.0',
        callsTotal,
        callOutcomes,
      };
    }

    if (role === 'cashier') {
      const [row, methodRows] = await Promise.all([
        this.paymentRepo
          .createQueryBuilder('p')
          .select(
            'COUNT(*) FILTER (WHERE p.recorded_by_id = :workerId)',
            'recorded',
          )
          .addSelect(
            'COALESCE(SUM(CAST(p.amount AS DECIMAL)) FILTER (WHERE p.recorded_by_id = :workerId), 0)',
            'recordedAmount',
          )
          .addSelect(
            'COUNT(*) FILTER (WHERE p.confirmed_by_id = :workerId)',
            'confirmed',
          )
          .addSelect(
            'COALESCE(SUM(CAST(p.amount AS DECIMAL)) FILTER (WHERE p.confirmed_by_id = :workerId), 0)',
            'confirmedAmount',
          )
          .where('p.company_id = :companyId', { companyId })
          .andWhere('p.status = :paymentStatus', {
            paymentStatus: PaymentStatus.COMPLETED,
          })
          .andWhere(
            '(p.recorded_by_id = :workerId OR p.confirmed_by_id = :workerId)',
          )
          .andWhere(`${PAYMENT_AT} BETWEEN :from AND :to`, between)
          .setParameter('workerId', workerId)
          .getRawOne<{
            recorded: string;
            recordedAmount: string;
            confirmed: string;
            confirmedAmount: string;
          }>(),
        this.paymentRepo
          .createQueryBuilder('p')
          .select('p.payment_method', 'method')
          .addSelect('COUNT(*)', 'count')
          .addSelect('COALESCE(SUM(CAST(p.amount AS DECIMAL)), 0)', 'amount')
          .where('p.company_id = :companyId', { companyId })
          .andWhere('p.status = :paymentStatus', {
            paymentStatus: PaymentStatus.COMPLETED,
          })
          .andWhere('p.recorded_by_id = :workerId', { workerId })
          .andWhere(`${PAYMENT_AT} BETWEEN :from AND :to`, between)
          .groupBy('p.payment_method')
          .getRawMany<{ method: string; count: string; amount: string }>(),
      ]);
      const byMethod = { cash: '0.00', click: '0.00', rahmat: '0.00' };
      for (const m of methodRows) {
        if (m.method in byMethod) {
          byMethod[m.method as keyof typeof byMethod] = Number(
            m.amount,
          ).toFixed(2);
        }
      }
      return {
        kind: 'cashier' as const,
        paymentsRecorded: Number(row?.recorded ?? 0),
        amount: Number(row?.recordedAmount ?? 0).toFixed(2),
        confirmed: Number(row?.confirmed ?? 0),
        confirmedAmount: Number(row?.confirmedAmount ?? 0).toFixed(2),
        byMethod,
      };
    }

    if (role === 'driver') {
      const dayPickup = BUSINESS_DAY.replace('%COL%', 'o.picked_up_at');
      const dayDelivery = BUSINESS_DAY.replace('%COL%', 'o.delivered_at');
      const [pickupRow, deliveryRow, cashRow, pickupDayRows, deliveryDayRows] =
        await Promise.all([
          this.orderRepo
            .createQueryBuilder('o')
            .select('COUNT(*)', 'count')
            .addSelect(
              'COUNT(*) FILTER (WHERE o.pickup_scheduled_at IS NOT NULL)',
              'scheduled',
            )
            .addSelect(
              `COUNT(*) FILTER (WHERE o.pickup_scheduled_at IS NOT NULL AND o.picked_up_at <= ${windowDeadlineSql('o.pickup_scheduled_at', 'o.pickup_window_end')})`,
              'onTime',
            )
            .where('o.company_id = :companyId', { companyId })
            .andWhere('COALESCE(o.pickup_collector_id, o.driver_id) = :workerId', { workerId })
            .andWhere('o.picked_up_at BETWEEN :from AND :to', between)
            .getRawOne<{ count: string; scheduled: string; onTime: string }>(),
          this.orderRepo
            .createQueryBuilder('o')
            .select('COUNT(*)', 'count')
            .addSelect(
              'COUNT(*) FILTER (WHERE o.delivery_scheduled_at IS NOT NULL)',
              'scheduled',
            )
            .addSelect(
              `COUNT(*) FILTER (WHERE o.delivery_scheduled_at IS NOT NULL AND o.delivered_at <= ${windowDeadlineSql('o.delivery_scheduled_at', 'o.delivery_window_end')})`,
              'onTime',
            )
            .addSelect(
              'COALESCE(SUM(CAST(o.total_amount AS DECIMAL)), 0)',
              'revenue',
            )
            .where('o.company_id = :companyId', { companyId })
            .andWhere('o.delivery_driver_id = :workerId', { workerId })
            .andWhere('o.delivered_at BETWEEN :from AND :to', between)
            .getRawOne<{
              count: string;
              scheduled: string;
              onTime: string;
              revenue: string;
            }>(),
          this.paymentRepo
            .createQueryBuilder('p')
            .select('COUNT(*)', 'count')
            .addSelect('COALESCE(SUM(CAST(p.amount AS DECIMAL)), 0)', 'amount')
            .where('p.company_id = :companyId', { companyId })
            .andWhere('p.collected_by_id = :workerId', { workerId })
            .andWhere('p.status = :paymentStatus', {
              paymentStatus: PaymentStatus.COMPLETED,
            })
            .andWhere(`${PAYMENT_AT} BETWEEN :from AND :to`, between)
            .getRawOne<{ count: string; amount: string }>(),
          this.orderRepo
            .createQueryBuilder('o')
            .select(dayPickup, 'day')
            .where('o.company_id = :companyId', { companyId })
            .andWhere('COALESCE(o.pickup_collector_id, o.driver_id) = :workerId', { workerId })
            .andWhere('o.picked_up_at BETWEEN :from AND :to', between)
            .groupBy('day')
            .getRawMany<{ day: string }>(),
          this.orderRepo
            .createQueryBuilder('o')
            .select(dayDelivery, 'day')
            .where('o.company_id = :companyId', { companyId })
            .andWhere('o.delivery_driver_id = :workerId', { workerId })
            .andWhere('o.delivered_at BETWEEN :from AND :to', between)
            .groupBy('day')
            .getRawMany<{ day: string }>(),
        ]);
      const pickups = Number(pickupRow?.count ?? 0);
      const pickupScheduled = Number(pickupRow?.scheduled ?? 0);
      const pickupOnTime = Number(pickupRow?.onTime ?? 0);
      const deliveries = Number(deliveryRow?.count ?? 0);
      const deliveryScheduled = Number(deliveryRow?.scheduled ?? 0);
      const deliveryOnTime = Number(deliveryRow?.onTime ?? 0);
      const activeDays = new Set([
        ...pickupDayRows.map((r) => String(r.day)),
        ...deliveryDayRows.map((r) => String(r.day)),
      ]).size;
      const trips = pickups + deliveries;
      return {
        kind: 'driver' as const,
        pickups,
        deliveries,
        onTime: deliveryOnTime,
        onTimeRate:
          deliveryScheduled > 0
            ? ((deliveryOnTime / deliveryScheduled) * 100).toFixed(1)
            : null,
        pickupOnTimeRate:
          pickupScheduled > 0
            ? ((pickupOnTime / pickupScheduled) * 100).toFixed(1)
            : null,
        revenueDelivered: Number(deliveryRow?.revenue ?? 0).toFixed(2),
        cashCollected: Number(cashRow?.amount ?? 0).toFixed(2),
        cashPayments: Number(cashRow?.count ?? 0),
        activeDays,
        avgPerDay: activeDays > 0 ? (trips / activeDays).toFixed(1) : '0.0',
      };
    }

    return { kind: 'worker' as const };
  }

  /** Xizmatlar tahlili: hajm/sifat (yakunlangan) + to'lov daromadi (kassa bilan bir xil). */
  async getServicesReport(query: ReportsQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const { range } = this.resolveAnalyticsRange(query, DateRangePeriod.LAST30);
    const mode = query.fulfillmentMode;

    const measureExpr =
      "CASE WHEN s.unit_type IN ('sq_meter','kg') THEN COALESCE(i.area,0) ELSE i.quantity END";

    const accrualQb = this.itemRepo
      .createQueryBuilder('i')
      .innerJoin('i.service', 's')
      .innerJoin('i.order', 'o')
      .select('s.id', 'serviceId')
      .addSelect('s.name', 'name')
      .addSelect('s.unit_type', 'unitType')
      .addSelect('COUNT(i.id)', 'itemCount')
      .addSelect(`COALESCE(SUM(${measureExpr}), 0)`, 'volume')
      .addSelect(
        `COALESCE(SUM(${measureExpr} * COALESCE(i.unit_price,0) + ${pieceWorksSql()}), 0)`,
        'orderAmount',
      )
      .where('i.company_id = :companyId', { companyId })
      .andWhere('o.completed_at BETWEEN :from AND :to', {
        from: range.from,
        to: range.to,
      })
      .andWhere('o.status = :completed', {
        completed: OrderLifecycleStatus.COMPLETED,
      });
    this.applyFulfillmentMode(accrualQb, mode);

    const rewashQb = this.workLogRepo
      .createQueryBuilder('w')
      .innerJoin(OrderItem, 'i', 'i.id = w.order_item_id')
      .innerJoin('i.order', 'o')
      .select('i.service_id', 'serviceId')
      .addSelect('w.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .where('w.company_id = :companyId', { companyId })
      .andWhere(WORK_LOG_STATUS_PERIOD, {
        ...WORK_LOG_STATUS_PERIOD_PARAMS,
        from: range.from,
        to: range.to,
      });
    this.applyFulfillmentMode(rewashQb, mode);

    const [accrualRows, rewashRows, paidRows] = await Promise.all([
      accrualQb
        .groupBy('s.id')
        .addGroupBy('s.name')
        .addGroupBy('s.unit_type')
        .getRawMany<{
          serviceId: string;
          name: string;
          unitType: string;
          itemCount: string;
          volume: string;
          orderAmount: string;
        }>(),
      rewashQb
        .groupBy('i.service_id')
        .addGroupBy('w.status')
        .getRawMany<{ serviceId: string; status: string; count: string }>(),
      this.paymentRevenueByServiceRows(companyId, range, mode),
    ]);

    const rewashByService = new Map<
      string,
      { counted: number; returned: number }
    >();
    for (const r of rewashRows) {
      const agg = rewashByService.get(r.serviceId) ?? {
        counted: 0,
        returned: 0,
      };
      if ((r.status as WorkLogStatus) === WorkLogStatus.COUNTED)
        agg.counted += Number(r.count);
      if ((r.status as WorkLogStatus) === WorkLogStatus.RETURNED)
        agg.returned += Number(r.count);
      rewashByService.set(r.serviceId, agg);
    }

    const paidMap = new Map(paidRows.map((r) => [r.serviceId, r]));
    const accrualMap = new Map(accrualRows.map((r) => [r.serviceId, r]));

    const catalog = await this.serviceRepo.find({
      // Arxivdagisi faqat davrda harakati bo'lsa chiqadi (pastda qo'shiladi).
      where: { companyId, archivedAt: IsNull() },
      select: ['id', 'name', 'unitType'],
      order: { name: 'ASC' },
    });
    const serviceIds = new Set([
      ...catalog.map((s) => s.id),
      ...accrualMap.keys(),
      ...paidMap.keys(),
    ]);
    const catalogById = new Map(catalog.map((s) => [s.id, s]));

    const totalPaid = paidRows.reduce((s, r) => s + r.revenue, 0);
    const totalOrderAmount = accrualRows.reduce(
      (s, r) => s + Number(r.orderAmount),
      0,
    );

    const services = [...serviceIds]
      .map((serviceId) => {
        const accrual = accrualMap.get(serviceId);
        const paid = paidMap.get(serviceId);
        const cat = catalogById.get(serviceId);
        const revenue = paid?.revenue ?? 0;
        const orderAmount = Number(accrual?.orderAmount ?? 0);
        const volume = Number(accrual?.volume ?? 0);
        const rw = rewashByService.get(serviceId) ?? {
          counted: 0,
          returned: 0,
        };
        const denom = rw.counted + rw.returned;
        return {
          serviceId,
          name: paid?.name ?? accrual?.name ?? cat?.name ?? '—',
          unitType:
            paid?.unitType ?? accrual?.unitType ?? cat?.unitType ?? 'piece',
          itemCount: Number(accrual?.itemCount ?? 0),
          volume: volume.toFixed(2),
          orderAmount: orderAmount.toFixed(2),
          revenue: revenue.toFixed(2),
          avgPrice: volume > 0 ? (orderAmount / volume).toFixed(2) : '0.00',
          share:
            totalPaid > 0 ? ((revenue / totalPaid) * 100).toFixed(1) : '0.0',
          rewashRate:
            denom > 0 ? ((rw.returned / denom) * 100).toFixed(1) : '0.0',
        };
      })
      .sort((a, b) => Number(b.revenue) - Number(a.revenue));

    return {
      from: range.from,
      to: range.to,
      totalRevenue: totalPaid.toFixed(2),
      totalOrderAmount: totalOrderAmount.toFixed(2),
      serviceCount: services.length,
      rows: services,
    };
  }

  /**
   * Murojaatlar voronkasi — davrda KELGAN murojaatlar manba bo'yicha: nechta
   * keldi, nechtasi bilan gaplashildi, nechtasi buyurtma bo'ldi, nechtasi
   * yo'qotildi (voz kechdi / bog'lanib bo'lmadi) va sababi; birinchi javob
   * tezligi (mediana, daqiqa). «Soxta» sanalmaydi.
   *
   * - Operator o'zi yozgan qo'ng'iroq (`call`) va reja (`outreach`) javob
   *   tezligiga KIRMAYDI: ularda bog'lanish = yozilgan payt (0 daqiqa) va
   *   mediana yolg'on pasayardi.
   * - Yangi va qaytgan odam ALOHIDA: doimiy mijozning murojaati deyarli
   *   doim buyurtma bo'ladi va konversiyani 100% ga tortardi.
   */
  async getLeadFunnel(query: ReportsQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const { range } = this.resolveAnalyticsRange(query, DateRangePeriod.LAST30);
    return this.leadFunnelFor(companyId, range);
  }

  private async leadFunnelFor(companyId: string, range: DateRange) {
    const params = [companyId, range.from, range.to];
    // «Boshqa masala» (`not_order` — mavjud buyurtma, savol, shikoyat) savdo
    // murojaati EMAS: voronka, konversiya va tezlikka kirmaydi (2026-11-21).
    const scope = `r.company_id = $1 AND r.created_at BETWEEN $2 AND $3
        AND r.status NOT IN ('fake', 'merged', 'not_order') AND NOT (r.status = 'cancelled' AND r.decline_reason IS NOT DISTINCT FROM 'mistake')`;
    const returning = `EXISTS (SELECT 1 FROM orders po
          WHERE po.customer_id = r.customer_id AND po.company_id = r.company_id
            AND po.status <> 'cancelled' AND po.created_at < r.created_at
            AND (r.order_id IS NULL OR po.id <> r.order_id))`;
    const q = (sql: string) => this.customerRepo.query(sql, params);
    const reasonNames = await companyDeclineReasons(this.customerRepo, companyId);
    const [bySource, reasons, operators, split, overall] = await Promise.all([
      q(`SELECT ${requestChannelSql('r')} AS source,
                COUNT(*) AS total,
                COUNT(*) FILTER (WHERE r.first_contact_at IS NOT NULL) AS contacted,
                COUNT(*) FILTER (WHERE r.status = 'converted') AS converted,
                COUNT(*) FILTER (WHERE r.status IN ('declined', 'unreachable', 'cancelled')) AS lost,
                COUNT(*) FILTER (WHERE r.status = 'not_order') AS not_order,
                COUNT(*) FILTER (WHERE r.status = 'pending') AS open,
                percentile_cont(0.5) WITHIN GROUP (
                  ORDER BY EXTRACT(EPOCH FROM (r.first_contact_at - r.created_at::timestamptz)) / 60
                ) FILTER (WHERE r.first_contact_at IS NOT NULL
                            AND r.source NOT IN ('call', 'outreach')) AS median_min
           FROM customer_order_requests r
          WHERE ${scope}
          GROUP BY 1`),
      q(`SELECT r.decline_reason AS reason, COUNT(*) AS n
           FROM customer_order_requests r
          WHERE ${scope} AND ${LOSS_REASON_SQL}
          GROUP BY r.decline_reason
          ORDER BY n DESC`),
      q(`SELECT u.id, u.full_name AS name,
                COUNT(*) AS contacted,
                COUNT(*) FILTER (WHERE r.status = 'converted') AS converted,
                percentile_cont(0.5) WITHIN GROUP (
                  ORDER BY EXTRACT(EPOCH FROM (r.first_contact_at - r.created_at::timestamptz)) / 60
                ) FILTER (WHERE r.source NOT IN ('call', 'outreach')) AS median_min
           FROM customer_order_requests r
           JOIN users u ON u.id = r.first_contact_by_id
          WHERE ${scope}
          GROUP BY u.id, u.full_name
          ORDER BY contacted DESC
          LIMIT 20`),
      q(`SELECT ${returning} AS returning,
                COUNT(*) AS total,
                COUNT(*) FILTER (WHERE r.status = 'converted') AS converted
           FROM customer_order_requests r
          WHERE ${scope} AND r.source <> 'outreach'
          GROUP BY 1`),
      // Umumiy birinchi javob (mediana) — manbalar medianalaridan o'rtacha
      // emas, bitta hisob.
      q(`SELECT percentile_cont(0.5) WITHIN GROUP (
                  ORDER BY EXTRACT(EPOCH FROM (r.first_contact_at - r.created_at::timestamptz)) / 60
                ) FILTER (WHERE r.first_contact_at IS NOT NULL
                            AND r.source NOT IN ('call', 'outreach')) AS median_min
           FROM customer_order_requests r
          WHERE ${scope}`),
    ]);
    const n = (v: unknown) => Number(v ?? 0) || 0;
    const min = (v: unknown) =>
      v == null ? null : Math.round(Number(v) * 10) / 10;
    const part = (ret: boolean) => {
      const row = (split as { returning: boolean; total: string; converted: string }[])
        .find((r) => r.returning === ret);
      return { total: n(row?.total), converted: n(row?.converted) };
    };
    return {
      from: range.from,
      to: range.to,
      sources: (bySource as Record<string, unknown>[]).map((r) => ({
        source: String(r.source),
        total: n(r.total),
        contacted: n(r.contacted),
        converted: n(r.converted),
        lost: n(r.lost),
        notOrder: n(r.not_order),
        open: n(r.open),
        medianFirstContactMin: min(r.median_min),
      })),
      declineReasons: (reasons as { reason: string; n: string }[]).map((r) => ({
        reason: r.reason,
        // AI matni uchun; ekran nomni o'z tilida o'zi topadi.
        name: declineReasonName(r.reason, reasonNames),
        count: n(r.n),
      })),
      operators: (operators as Record<string, unknown>[]).map((r) => ({
        id: String(r.id),
        name: String(r.name ?? ''),
        contacted: n(r.contacted),
        converted: n(r.converted),
        medianFirstContactMin: min(r.median_min),
      })),
      newPeople: part(false),
      returningPeople: part(true),
      medianFirstContactMin: min(
        (overall as { median_min: unknown }[])[0]?.median_min,
      ),
    };
  }

  /**
   * «Mijozlar → Natijalar» (2026-11-21): rahbarning olti savoli — davr
   * qanday o'tdi (o'tgan teng davr bilan), voronka, kanallar (tushum bilan),
   * yo'qotish sabablari, javob tezligi natijaga ta'siri, operatorlar
   * (o'tkazib yuborilgan qayta qo'ng'iroq bilan), qaytmagan doimiy
   * mijozlar va baholar. Voronka `leadFunnelFor` bilan BIR hisob.
   */
  async getLeadResults(query: ReportsQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const { range, prev } = this.resolveAnalyticsRange(
      query,
      DateRangePeriod.LAST30,
    );
    const params = [companyId, range.from, range.to];
    // «Boshqa masala» (`not_order` — mavjud buyurtma, savol, shikoyat) savdo
    // murojaati EMAS: voronka, konversiya va tezlikka kirmaydi (2026-11-21).
    const scope = `r.company_id = $1 AND r.created_at BETWEEN $2 AND $3
        AND r.status NOT IN ('fake', 'merged', 'not_order') AND NOT (r.status = 'cancelled' AND r.decline_reason IS NOT DISTINCT FROM 'mistake')`;
    const q = (sql: string) => this.customerRepo.query(sql, params);
    const n = (v: unknown) => Number(v ?? 0) || 0;
    const [
      cur,
      before,
      newCustomers,
      prevNewCustomers,
      revenue,
      speed,
      owners,
      missed,
      ratings,
      lowRating,
      otherMatters,
      ratingReasons,
      lapsed,
    ] = await Promise.all([
      this.leadFunnelFor(companyId, range),
      this.leadFunnelFor(companyId, prev),
      this.countNewCustomers(companyId, range),
      this.countNewCustomers(companyId, prev),
      // Kanal tushumi — shu davr murojaatlaridan ochilgan buyurtmalar summasi.
      q(`SELECT ${requestChannelSql('r')} AS source,
                COALESCE(SUM(o.total_amount), 0) AS revenue
           FROM customer_order_requests r
           JOIN orders o ON o.id = r.order_id AND o.status <> 'cancelled'
          WHERE ${scope} AND r.status = 'converted'
          GROUP BY 1`),
      // Javob tezligi → buyurtma: kiruvchi murojaatlar (operator yozgan
      // qo'ng'iroq va rejada bog'lanish = yozilgan payt, kirmaydi).
      q(`SELECT CASE
                  WHEN r.first_contact_at - r.created_at::timestamptz <= interval '5 minutes' THEN 'fast'
                  WHEN r.first_contact_at - r.created_at::timestamptz <= interval '30 minutes' THEN 'mid'
                  ELSE 'slow' END AS bucket,
                COUNT(*) AS total,
                COUNT(*) FILTER (WHERE r.status = 'converted') AS converted
           FROM customer_order_requests r
          WHERE ${scope} AND r.first_contact_at IS NOT NULL
            AND r.source NOT IN ('call', 'outreach')
          GROUP BY 1`),
      // Mas'ul bo'lgan murojaatlar (kim olgan).
      q(`SELECT r.owner_id AS id, COUNT(*) AS took
           FROM customer_order_requests r
          WHERE ${scope} AND r.owner_id IS NOT NULL
          GROUP BY r.owner_id`),
      // O'tkazib yuborilgan qayta qo'ng'iroq: kelishilgan vaqt davrda va
      // 1 soatdan ko'p o'tgan, shu vaqtdan keyin 1 soat ichida natija
      // yozilmagan va chatda odam javob bermagan.
      q(`SELECT COALESCE(r.owner_id, r.handled_by_id) AS id, COUNT(*) AS missed
           FROM customer_order_requests r
          WHERE ${MISSED_CALLBACK_SQL}
            AND COALESCE(r.owner_id, r.handled_by_id) IS NOT NULL
          GROUP BY 1`),
      // Mijoz bahosi (bot) — davrda qo'yilgan.
      q(`SELECT o.customer_rating AS rating, COUNT(*) AS n
           FROM orders o
          WHERE o.company_id = $1 AND o.customer_rated_at BETWEEN $2 AND $3
            AND o.customer_rating IS NOT NULL
          GROUP BY 1`),
      q(`SELECT o.id, o.order_number AS number, o.customer_rating AS rating,
                o.customer_rating_comment AS comment, o.customer_rating_reason AS reason,
                o.customer_rated_at AS at
           FROM orders o
          WHERE o.company_id = $1 AND o.customer_rated_at BETWEEN $2 AND $3
            AND o.customer_rating <= 3
          ORDER BY o.customer_rated_at DESC
          LIMIT 3`),
      q(`SELECT COUNT(*) AS n FROM customer_order_requests r
          WHERE r.company_id = $1 AND r.created_at BETWEEN $2 AND $3
            AND r.status = 'not_order'`),
      // Past baho sabablari (botdagi tugma) — «nega norozi?».
      q(`SELECT o.customer_rating_reason AS reason, COUNT(*) AS n
           FROM orders o
          WHERE o.company_id = $1 AND o.customer_rated_at BETWEEN $2 AND $3
            AND o.customer_rating <= 3 AND o.customer_rating_reason IS NOT NULL
          GROUP BY 1 ORDER BY n DESC`),
      loadCustomerHistories(this.customerRepo.manager.connection, companyId).then(
        (h) => lapsedForStage(h, new Date()),
      ),
    ]);
    const [daily, weekly, cohorts, winback, prevRevenue] = await Promise.all([
      // Kunlik — 4 asosiy raqamning kichik grafigi (Toshkent kuni).
      q(`SELECT to_char((r.created_at + interval '5 hours')::date, 'YYYY-MM-DD') AS day,
                COUNT(*) FILTER (WHERE r.source <> 'outreach') AS requests,
                COUNT(*) FILTER (WHERE r.status = 'converted' AND r.source <> 'outreach') AS converted,
                COALESCE(SUM(o.total_amount) FILTER (WHERE r.status = 'converted'), 0) AS revenue,
                percentile_cont(0.5) WITHIN GROUP (ORDER BY
                  EXTRACT(EPOCH FROM (r.first_contact_at - r.created_at::timestamptz)) / 60)
                  FILTER (WHERE r.first_contact_at IS NOT NULL AND r.source NOT IN ('call', 'outreach')) AS first_min
           FROM customer_order_requests r
           LEFT JOIN orders o ON o.id = r.order_id AND o.status <> 'cancelled'
          WHERE ${scope}
          GROUP BY 1 ORDER BY 1`),
      // Haftalik — oxirgi 12 hafta (davrdan mustaqil: o'zgarish ko'rinsin).
      this.customerRepo.query(
        `SELECT to_char(date_trunc('week', r.created_at + interval '5 hours'), 'YYYY-MM-DD') AS week,
                COUNT(*) AS requests,
                COUNT(*) FILTER (WHERE r.status = 'converted') AS converted
           FROM customer_order_requests r
          WHERE r.company_id = $1
            AND r.status NOT IN ('fake', 'merged', 'not_order') AND NOT (r.status = 'cancelled' AND r.decline_reason IS NOT DISTINCT FROM 'mistake') AND r.source <> 'outreach'
            AND r.created_at >= date_trunc('week', now() + interval '5 hours') - interval '11 weeks' - interval '5 hours'
          GROUP BY 1 ORDER BY 1`,
        [companyId],
      ),
      // Yangi mijozlar qaytyaptimi — oxirgi 6 to'liq oyning birinchi buyurtmasi.
      this.customerRepo.query(
        `WITH f AS (
           SELECT o.customer_id, MIN(o.created_at) AS first_at
             FROM orders o
            WHERE o.company_id = $1 AND o.status <> 'cancelled' AND o.customer_id IS NOT NULL
            GROUP BY 1),
         s AS (
           SELECT f.first_at,
                  (SELECT MIN(o.created_at) FROM orders o
                    WHERE o.company_id = $1 AND o.customer_id = f.customer_id
                      AND o.status <> 'cancelled' AND o.created_at > f.first_at + interval '1 day') AS second_at
             FROM f
            WHERE f.first_at >= date_trunc('month', now() + interval '5 hours') - interval '6 months' - interval '5 hours'
              AND f.first_at < date_trunc('month', now() + interval '5 hours') - interval '5 hours')
         SELECT to_char(date_trunc('month', first_at + interval '5 hours'), 'YYYY-MM') AS month,
                COUNT(*) AS n,
                COUNT(*) FILTER (WHERE second_at <= first_at + interval '30 days') AS r30,
                COUNT(*) FILTER (WHERE second_at <= first_at + interval '90 days') AS r90,
                COUNT(*) FILTER (WHERE second_at <= first_at + interval '180 days') AS r180
           FROM s GROUP BY 1 ORDER BY 1`,
        [companyId],
      ),
      // Qaytarish ishi — davrda rejalashtirilgan qaytarish qo'ng'iroqlari.
      q(`SELECT COUNT(*) AS planned,
                COUNT(*) FILTER (WHERE r.first_contact_at IS NOT NULL OR r.status <> 'pending') AS talked,
                COUNT(*) FILTER (WHERE r.status = 'converted') AS returned,
                COALESCE(SUM(o.total_amount) FILTER (WHERE r.status = 'converted'), 0) AS revenue
           FROM customer_order_requests r
           LEFT JOIN orders o ON o.id = r.order_id AND o.status <> 'cancelled'
          WHERE r.company_id = $1 AND r.created_at BETWEEN $2 AND $3
            AND r.winback AND r.status NOT IN ('merged', 'fake')`),
      this.customerRepo.query(
        `SELECT COALESCE(SUM(o.total_amount), 0) AS revenue
           FROM customer_order_requests r
           JOIN orders o ON o.id = r.order_id AND o.status <> 'cancelled'
          WHERE r.company_id = $1 AND r.created_at BETWEEN $2 AND $3
            AND r.status = 'converted'`,
        [companyId, prev.from, prev.to],
      ),
    ]);

    // Operatorlar: kim olgan, gaplashgan, buyurtma, mediana, o'tkazib yuborgan.
    const ids = new Set<string>([
      ...cur.operators.map((o) => o.id),
      ...(owners as { id: string }[]).map((o) => String(o.id)),
      ...(missed as { id: string }[]).map((o) => String(o.id)),
    ]);
    const people = ids.size
      ? await this.userRepo.find({
          where: { id: In([...ids]), companyId },
          select: ['id', 'fullName', 'role', 'avatarUrl'],
        })
      : [];
    const operators = [...ids]
      .map((id) => {
        const u = people.find((p) => p.id === id);
        const f = cur.operators.find((o) => o.id === id);
        return {
          id,
          name: u?.fullName ?? f?.name ?? '',
          role: u?.role ?? null,
          avatarUrl: u?.avatarUrl ?? null,
          took: n((owners as { id: string; took: string }[]).find((o) => String(o.id) === id)?.took),
          contacted: f?.contacted ?? 0,
          converted: f?.converted ?? 0,
          medianFirstContactMin: f?.medianFirstContactMin ?? null,
          missedCallbacks: n(
            (missed as { id: string; missed: string }[]).find((o) => String(o.id) === id)?.missed,
          ),
        };
      })
      .filter((o) => o.name)
      .sort((a, b) => b.took + b.contacted - (a.took + a.contacted));

    const nowMs = Date.now();
    const DAY_MS = 86_400_000;
    const wb = (winback as Record<string, string>[])[0] ?? {};
    const revenueTotal = (revenue as { revenue: string }[]).reduce((a, r) => a + n(r.revenue), 0);

    // Reja (`outreach`) — biz o'zimiz qo'ng'iroq qilganmiz, «keldi» emas.
    const totals = (f: typeof cur) =>
      f.sources.filter((s) => s.source !== 'outreach').reduce(
        (a, s) => ({
          requests: a.requests + s.total,
          contacted: a.contacted + s.contacted,
          converted: a.converted + s.converted,
          lost: a.lost + s.lost,
        }),
        { requests: 0, contacted: 0, converted: 0, lost: 0 },
      );
    const ratingRows = ratings as { rating: number; n: string }[];
    const ratingCount = ratingRows.reduce((a, r) => a + n(r.n), 0);
    const ratingSum = ratingRows.reduce((a, r) => a + n(r.rating) * n(r.n), 0);
    return {
      from: range.from,
      to: range.to,
      prevFrom: prev.from,
      prevTo: prev.to,
      summary: {
        ...totals(cur),
        newCustomers,
        medianFirstContactMin: cur.medianFirstContactMin,
      },
      previous: {
        ...totals(before),
        newCustomers: prevNewCustomers,
        medianFirstContactMin: before.medianFirstContactMin,
      },
      newPeople: cur.newPeople,
      returningPeople: cur.returningPeople,
      /** «Boshqa masala» bilan yopilganlar — hisobga kirmaydi, alohida aytiladi. */
      otherMatters: n((otherMatters as { n: string }[])[0]?.n),
      sources: cur.sources.map((s) => ({
        ...s,
        revenue: n(
          (revenue as { source: string; revenue: string }[]).find((r) => r.source === s.source)
            ?.revenue,
        ),
      })),
      declineReasons: cur.declineReasons,
      speed: (['fast', 'mid', 'slow'] as const).map((bucket) => {
        const row = (speed as { bucket: string; total: string; converted: string }[]).find(
          (r) => r.bucket === bucket,
        );
        return { bucket, total: n(row?.total), converted: n(row?.converted) };
      }),
      operators,
      revenue: { current: revenueTotal, previous: n((prevRevenue as { revenue: string }[])[0]?.revenue) },
      daily: (daily as Record<string, unknown>[]).map((d) => ({
        day: String(d.day),
        requests: n(d.requests),
        converted: n(d.converted),
        revenue: n(d.revenue),
        firstContactMin: d.first_min == null ? null : Math.round(n(d.first_min)),
      })),
      weekly: (weekly as Record<string, unknown>[]).map((w) => ({
        week: String(w.week),
        requests: n(w.requests),
        converted: n(w.converted),
      })),
      // Oy tugaganidan keyin N kun o'tmagan bo'lsa — o'sha ustun hali «—».
      cohorts: (cohorts as Record<string, unknown>[]).map((c) => {
        const [y, m] = String(c.month).split('-').map(Number);
        const monthEnd = Date.UTC(y, m, 1) - 5 * 3_600_000;
        const ready = (days: number) => nowMs - monthEnd >= days * DAY_MS;
        return {
          month: String(c.month),
          customers: n(c.n),
          d30: ready(30) ? n(c.r30) : null,
          d90: ready(90) ? n(c.r90) : null,
          d180: ready(180) ? n(c.r180) : null,
        };
      }),
      lapsed: {
        total: lapsed.length,
        planned: n(wb.planned),
        talked: n(wb.talked),
        returned: n(wb.returned),
        revenue: n(wb.revenue),
      },
      ratings: {
        count: ratingCount,
        average: ratingCount ? Math.round((ratingSum / ratingCount) * 10) / 10 : null,
        distribution: [5, 4, 3, 2, 1].map((star) => ({
          star,
          count: n(ratingRows.find((r) => n(r.rating) === star)?.n),
        })),
        reasons: (ratingReasons as { reason: string; n: string }[]).map((r) => ({
          reason: r.reason,
          count: n(r.n),
        })),
        low: (lowRating as Record<string, unknown>[]).map((r) => ({
          orderId: String(r.id),
          orderNumber: n(r.number),
          rating: n(r.rating),
          comment: (r.comment as string | null) ?? null,
          reason: (r.reason as string | null) ?? null,
          at: r.at as Date,
        })),
      },
    };
  }

  /**
   * «Natijalar → Operatorlar → <xodim>»: bitta operatorning davri jamoa
   * o'rtachasi bilan, haftalik javob tezligi, yo'qotish sabablari va diqqat
   * talab qiladigan murojaatlar (kech javob, o'tkazib yuborilgan qayta
   * qo'ng'iroq). Raqamlar «Natijalar» bilan BIR qoidada.
   */
  async getLeadOperatorResults(userId: string, query: ReportsQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const person = await this.userRepo.findOne({
      where: { id: userId, companyId },
      select: ['id', 'fullName', 'role', 'avatarUrl'],
    });
    if (!person) throw new NotFoundException('Xodim topilmadi');
    const { range } = this.resolveAnalyticsRange(query, DateRangePeriod.LAST30);
    const params = [companyId, range.from, range.to, userId];
    const { scope, mine, firstMin, incoming, slow } = LEAD_OPERATOR_SQL;
    const q = (sql: string) => this.customerRepo.query(sql, params);
    const n = (v: unknown) => Number(v ?? 0) || 0;
    const min = (v: unknown) => (v == null ? null : Math.round(Number(v)));
    const reasonNames = await companyDeclineReasons(this.customerRepo, companyId);
    const [kpi, team, weekly, reasons, attention, missed] = await Promise.all([
      this.leadOperatorKpi(companyId, userId, range),
      q(`SELECT COUNT(*) FILTER (WHERE r.first_contact_at IS NOT NULL) AS contacted,
                COUNT(*) FILTER (WHERE r.first_contact_at IS NOT NULL AND r.status = 'converted') AS converted,
                percentile_cont(0.5) WITHIN GROUP (ORDER BY ${firstMin})
                  FILTER (WHERE r.first_contact_at IS NOT NULL AND ${incoming}) AS median_min,
                COUNT(DISTINCT r.first_contact_by_id) AS people
           FROM customer_order_requests r
          WHERE ${scope} AND $4::uuid IS NOT NULL`),
      // Haftalik javob tezligi — oxirgi 12 hafta, operator va jamoa.
      this.customerRepo.query(
        `SELECT to_char(date_trunc('week', r.created_at + interval '5 hours'), 'YYYY-MM-DD') AS week,
                percentile_cont(0.5) WITHIN GROUP (ORDER BY ${firstMin})
                  FILTER (WHERE r.first_contact_by_id = $2) AS mine,
                percentile_cont(0.5) WITHIN GROUP (ORDER BY ${firstMin}) AS team,
                COUNT(*) FILTER (WHERE r.first_contact_by_id = $2) AS mine_n
           FROM customer_order_requests r
          WHERE r.company_id = $1 AND r.first_contact_at IS NOT NULL AND ${incoming}
            AND r.status NOT IN ('fake', 'merged', 'not_order') AND NOT (r.status = 'cancelled' AND r.decline_reason IS NOT DISTINCT FROM 'mistake')
            AND r.created_at >= date_trunc('week', now() + interval '5 hours') - interval '11 weeks' - interval '5 hours'
          GROUP BY 1 ORDER BY 1`,
        [companyId, userId],
      ),
      q(`SELECT r.decline_reason AS reason, COUNT(*) AS n
           FROM customer_order_requests r
          WHERE ${scope} AND ${mine} AND ${LOSS_REASON_SQL}
          GROUP BY 1 ORDER BY n DESC`),
      // Kech javob (30 daqiqadan ko'p) — kiruvchi murojaatlar.
      q(`SELECT r.id, COALESCE(r.customer_name, r.instagram_username, r.customer_phone) AS name,
                ${requestChannelSql('r')} AS channel, r.created_at, r.status, r.decline_reason,
                ${firstMin} AS first_min, r.callback_at
           FROM customer_order_requests r
          WHERE ${scope} AND ${mine} AND ${slow}
          ORDER BY r.first_contact_at - r.created_at::timestamptz DESC
          LIMIT 30`),
      q(`SELECT r.id, COALESCE(r.customer_name, r.instagram_username, r.customer_phone) AS name,
                ${requestChannelSql('r')} AS channel, r.created_at, r.status, r.decline_reason,
                NULL AS first_min, r.callback_at
           FROM customer_order_requests r
          WHERE ${MISSED_CALLBACK_SQL}
            AND COALESCE(r.owner_id, r.handled_by_id) = $4
          ORDER BY r.callback_at DESC
          LIMIT 30`),
    ]);
    const tm = (team as Record<string, unknown>[])[0] ?? {};
    const row = (r: Record<string, unknown>, kind: 'slow' | 'missed') => ({
      id: String(r.id),
      kind,
      name: (r.name as string | null) ?? null,
      channel: String(r.channel),
      createdAt: r.created_at as Date,
      status: String(r.status),
      declineReason: (r.decline_reason as string | null) ?? null,
      firstContactMin: r.first_min == null ? null : Math.round(Number(r.first_min)),
      callbackAt: (r.callback_at as Date | null) ?? null,
    });
    return {
      from: range.from,
      to: range.to,
      person: {
        id: person.id,
        name: person.fullName,
        role: person.role,
        avatarUrl: person.avatarUrl ?? null,
      },
      kpi,
      team: {
        contacted: n(tm.contacted),
        converted: n(tm.converted),
        medianFirstContactMin: min(tm.median_min),
        people: n(tm.people),
      },
      weekly: (weekly as Record<string, unknown>[]).map((w) => ({
        week: String(w.week),
        mine: n(w.mine_n) > 0 ? min(w.mine) : null,
        team: min(w.team),
      })),
      declineReasons: (reasons as { reason: string; n: string }[]).map((r) => ({
        reason: r.reason,
        // AI matni uchun; ekran nomni o'z tilida o'zi topadi.
        name: declineReasonName(r.reason, reasonNames),
        count: n(r.n),
      })),
      attention: [
        ...(missed as Record<string, unknown>[]).map((r) => row(r, 'missed')),
        ...(attention as Record<string, unknown>[]).map((r) => row(r, 'slow')),
      ],
    };
  }

  /** Bir operatorning bitta davrdagi raqamlari — o'zining sahifasi oldingi davrni ham so'raydi. */
  private async leadOperatorKpi(
    companyId: string,
    userId: string,
    range: DateRange,
  ) {
    const { scope, mine, firstMin, incoming, slow } = LEAD_OPERATOR_SQL;
    const q = (sql: string): Promise<Record<string, unknown>[]> =>
      this.customerRepo.query(sql, [companyId, range.from, range.to, userId]);
    const n = (v: unknown) => Number(v ?? 0) || 0;
    const [[k = {}], [missed]] = await Promise.all([
      // «Natijalar» jadvali bilan BIR ta'rif: mas'ul bo'lgani — `owner_id`,
      // gaplashgani, buyurtmasi va tushumi — birinchi bo'lib o'zi gaplashgani.
      q(`SELECT COUNT(*) FILTER (WHERE r.owner_id = $4) AS took,
                COUNT(*) FILTER (WHERE r.first_contact_by_id = $4) AS contacted,
                COUNT(*) FILTER (WHERE r.first_contact_by_id = $4 AND r.status = 'converted') AS converted,
                percentile_cont(0.5) WITHIN GROUP (ORDER BY ${firstMin})
                  FILTER (WHERE r.first_contact_by_id = $4 AND ${incoming}) AS median_min,
                COALESCE(SUM(o.total_amount) FILTER (WHERE r.first_contact_by_id = $4 AND r.status = 'converted'), 0) AS revenue,
                COUNT(DISTINCT o.id) FILTER (WHERE r.first_contact_by_id = $4 AND r.status = 'converted') AS orders,
                COUNT(DISTINCT r.id) FILTER (WHERE ${slow}) AS slow,
                COUNT(DISTINCT r.id) FILTER (WHERE ${slow} AND r.status = 'converted') AS slow_converted
           FROM customer_order_requests r
           LEFT JOIN orders o ON o.id = r.order_id AND o.status <> 'cancelled'
          WHERE ${scope} AND ${mine}`),
      q(`SELECT COUNT(*) AS n
           FROM customer_order_requests r
          WHERE ${MISSED_CALLBACK_SQL}
            AND COALESCE(r.owner_id, r.handled_by_id) = $4`),
    ]);
    return {
      took: n(k.took),
      contacted: n(k.contacted),
      converted: n(k.converted),
      medianFirstContactMin:
        k.median_min == null ? null : Math.round(Number(k.median_min)),
      revenue: n(k.revenue),
      orders: n(k.orders),
      missedCallbacks: n(missed?.n),
      slowReplies: n(k.slow),
      slowConverted: n(k.slow_converted),
    };
  }

  /**
   * «Natijalarim» — operatorning O'ZI uchun (egasi, 2026-12-23): rahbar
   * ko'radigan raqamlarning o'zi, oldingi davr bilan. Ilgari o'z sahifasida
   * aylanish qo'ng'iroq jurnalidan olinib, 52 ta murojaatli odamda «—» turardi.
   *
   * Jamoa — faqat o'rtachasi, hamkasb ismi berilmaydi; yolg'iz operatorda
   * jamoa yo'q (`null`), aks holda o'zi bilan solishtirilardi.
   */
  async getMyLeadResults(userId: string, query: DateRangeQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const { range, prev } = this.resolveAnalyticsRange(
      query,
      DateRangePeriod.LAST30,
    );
    const [{ kpi, team, weekly, declineReasons }, previous] = await Promise.all([
      this.getLeadOperatorResults(userId, query),
      this.leadOperatorKpi(companyId, userId, prev),
    ]);
    const alone = team.people < 2;
    return {
      from: range.from,
      to: range.to,
      prevFrom: prev.from,
      prevTo: prev.to,
      kpi,
      previous,
      team: alone ? null : team,
      weekly: alone ? weekly.map((w) => ({ ...w, team: null })) : weekly,
      declineReasons,
    };
  }

  /** Mijozlar va sifat: akvizitsiya, segment/manba, top mijoz, qarz aging, qoniqish. */
  async getCustomersReport(query: ReportsQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const { range } = this.resolveAnalyticsRange(query, DateRangePeriod.LAST30);
    const mode = query.fulfillmentMode;

    const [
      newCustomers,
      totalCustomers,
      segmentRows,
      sourceRows,
      topRows,
      newVsReturning,
      agingRow,
      qualityRows,
      complaintRow,
      salesConvRow,
      topDebtorRows,
    ] = await Promise.all([
      this.countNewCustomers(companyId, range),
      this.countCustomersWithOrders(companyId),
      this.customerRepo
        .createQueryBuilder('c')
        .select('c.segment', 'segment')
        .addSelect('COUNT(*)', 'count')
        .where('c.company_id = :companyId', { companyId })
        // Faqat MIJOZLAR (buyurtma bergan) — jami bilan bir qoida.
        .andWhere(hasOrderSql('c'))
        .groupBy('c.segment')
        .getRawMany<{ segment: string; count: string }>(),
      this.customerRepo
        .createQueryBuilder('c')
        .select('c.source', 'source')
        .addSelect('COUNT(*)', 'count')
        // Ishonchli = manba haqiqatan so'ralgan yoki reklamadan aniqlangan.
        // Qolgani eski «Instagram» standarti bilan yozilgan bo'lishi mumkin.
        .addSelect(
          'COUNT(*) FILTER (WHERE c.source_asked_at IS NOT NULL OR c.campaign_id IS NOT NULL)',
          'reliable',
        )
        .where('c.company_id = :companyId', { companyId })
        // Faqat MIJOZLAR (buyurtma bergan) — jami bilan bir qoida.
        .andWhere(hasOrderSql('c'))
        .groupBy('c.source')
        .getRawMany<{ source: string; count: string; reliable: string }>(),
      // Top mijozlar (davrdagi buyurtma summasi bo'yicha).
      (() => {
        const qb = this.orderRepo
          .createQueryBuilder('o')
          .innerJoin('o.customer', 'c')
          .select('c.id', 'customerId')
          .addSelect('c.full_name', 'name')
          .addSelect('COUNT(o.id)', 'orders')
          .addSelect(
            'COALESCE(SUM(CAST(o.total_amount AS DECIMAL)), 0)',
            'revenue',
          )
          .where('o.company_id = :companyId', { companyId })
          .andWhere('o.created_at BETWEEN :from AND :to', {
            from: range.from,
            to: range.to,
          })
          .andWhere('o.status != :cancelled', {
            cancelled: OrderLifecycleStatus.CANCELLED,
          });
        this.applyFulfillmentMode(qb, mode);
        return qb
          .groupBy('c.id')
          .addGroupBy('c.full_name')
          .orderBy('revenue', 'DESC')
          .limit(8)
          .getRawMany<{
            customerId: string;
            name: string;
            orders: string;
            revenue: string;
          }>();
      })(),
      // Davrdagi buyurtmalar: birinchi marta vs oldin ham buyurtma bergan mijoz.
      (() => {
        const qb = this.orderRepo
          .createQueryBuilder('o')
          .select(
            `COUNT(*) FILTER (WHERE NOT EXISTS (
            SELECT 1 FROM orders prev
            WHERE prev.customer_id = o.customer_id
              AND prev.company_id = o.company_id
              AND prev.id <> o.id
              AND prev.status != 'cancelled'
              AND prev.created_at < o.created_at
          ))`,
            'newOrders',
          )
          .addSelect(
            `COUNT(*) FILTER (WHERE EXISTS (
            SELECT 1 FROM orders prev
            WHERE prev.customer_id = o.customer_id
              AND prev.company_id = o.company_id
              AND prev.id <> o.id
              AND prev.status != 'cancelled'
              AND prev.created_at < o.created_at
          ))`,
            'returningOrders',
          )
          .where('o.company_id = :companyId', { companyId })
          .andWhere('o.created_at BETWEEN :from AND :to', {
            from: range.from,
            to: range.to,
          })
          .andWhere('o.status != :cancelled', {
            cancelled: OrderLifecycleStatus.CANCELLED,
          });
        this.applyFulfillmentMode(qb, mode);
        return qb.getRawOne<{ newOrders: string; returningOrders: string }>();
      })(),
      // Qarz aging (snapshot).
      this.customerRepo
        .createQueryBuilder('c')
        .select(
          'COALESCE(SUM(c.debt_balance) FILTER (WHERE c.debt_due_at IS NULL OR c.debt_due_at >= now()), 0)',
          'current',
        )
        .addSelect(
          "COALESCE(SUM(c.debt_balance) FILTER (WHERE c.debt_due_at < now() AND c.debt_due_at >= now() - interval '7 days'), 0)",
          'd7',
        )
        .addSelect(
          "COALESCE(SUM(c.debt_balance) FILTER (WHERE c.debt_due_at < now() - interval '7 days' AND c.debt_due_at >= now() - interval '30 days'), 0)",
          'd30',
        )
        .addSelect(
          "COALESCE(SUM(c.debt_balance) FILTER (WHERE c.debt_due_at < now() - interval '30 days'), 0)",
          'd30plus',
        )
        .where('c.company_id = :companyId', { companyId })
        .andWhere('c.debt_balance > 0')
        .getRawOne<{
          current: string;
          d7: string;
          d30: string;
          d30plus: string;
        }>(),
      // Sifat qo'ng'irog'i natijalari (davrdagi yakunlangan).
      this.followUpRepo
        .createQueryBuilder('f')
        .select('f.satisfaction', 'satisfaction')
        .addSelect('COUNT(*)', 'count')
        .where('f.company_id = :companyId', { companyId })
        .andWhere('f.kind = :kind', { kind: FollowUpKind.QUALITY })
        .andWhere('f.status = :st', { st: CustomerFollowUpStatus.COMPLETED })
        .andWhere('f.completed_at BETWEEN :from AND :to', {
          from: range.from,
          to: range.to,
        })
        .groupBy('f.satisfaction')
        .getRawMany<{ satisfaction: string | null; count: string }>(),
      this.followUpRepo
        .createQueryBuilder('f')
        .select('COUNT(*)', 'total')
        .addSelect('COUNT(*) FILTER (WHERE f.has_complaint)', 'complaints')
        .where('f.company_id = :companyId', { companyId })
        .andWhere('f.kind = :kind', { kind: FollowUpKind.QUALITY })
        .andWhere('f.status = :st', { st: CustomerFollowUpStatus.COMPLETED })
        .andWhere('f.completed_at BETWEEN :from AND :to', {
          from: range.from,
          to: range.to,
        })
        .getRawOne<{ total: string; complaints: string }>(),
      // Sotuv konversiyasi — operator qo'ng'iroq jurnalidan (haqiqiy natijalar).
      this.callLogRepo
        .createQueryBuilder('l')
        .select(
          `COUNT(*) FILTER (WHERE l.type = '${CustomerCallLogType.ORDER_CREATED}')`,
          'converted',
        )
        .addSelect(
          `COUNT(*) FILTER (WHERE l.type IN (${SALES_FAILED_TYPES.map((t) => `'${t}'`).join(',')}))`,
          'failed',
        )
        .where('l.company_id = :companyId', { companyId })
        .andWhere('l.created_at BETWEEN :from AND :to', {
          from: range.from,
          to: range.to,
        })
        .andWhere(
          `l.type IN (${[...SALES_CONVERTED_TYPES, ...SALES_FAILED_TYPES].map((t) => `'${t}'`).join(',')})`,
        )
        .getRawOne<{ converted: string; failed: string }>(),
      // Top qarzdorlar (joriy holat).
      this.customerRepo
        .createQueryBuilder('c')
        .select('c.id', 'customerId')
        .addSelect('c.full_name', 'name')
        .addSelect('c.phone_number', 'phone')
        .addSelect('c.debt_balance', 'balance')
        .addSelect('c.debt_due_at', 'dueAt')
        .where('c.company_id = :companyId', { companyId })
        .andWhere('c.debt_balance > 0')
        .orderBy('c.debt_balance', 'DESC')
        .limit(8)
        .getRawMany<{
          customerId: string;
          name: string;
          phone: string | null;
          balance: string;
          dueAt: Date | null;
        }>(),
    ]);

    const newOrders = Number(newVsReturning?.newOrders ?? 0);
    const returningOrders = Number(newVsReturning?.returningOrders ?? 0);
    const ordersTotal = newOrders + returningOrders;

    const qualityDist = { satisfied: 0, neutral: 0, dissatisfied: 0 };
    let ratedTotal = 0;
    for (const r of qualityRows) {
      const key = r.satisfaction as keyof typeof qualityDist;
      if (key in qualityDist) {
        qualityDist[key] = Number(r.count);
        ratedTotal += Number(r.count);
      }
    }
    const qualityCallsTotal = Number(complaintRow?.total ?? 0);

    const converted = Number(salesConvRow?.converted ?? 0);
    const failed = Number(salesConvRow?.failed ?? 0);
    const salesTotal = converted + failed;

    return {
      from: range.from,
      to: range.to,
      newCustomers,
      totalCustomers,
      repeatRate:
        ordersTotal > 0
          ? ((returningOrders / ordersTotal) * 100).toFixed(1)
          : null,
      newOrders,
      returningOrders,
      segments: segmentRows.map((r) => ({
        segment: r.segment,
        count: Number(r.count),
      })),
      sources: sourceRows.map((r) => ({
        source: r.source,
        count: Number(r.count),
        reliable: Number(r.reliable) || 0,
      })),
      topCustomers: topRows.map((r) => ({
        customerId: r.customerId,
        name: r.name,
        orders: Number(r.orders),
        revenue: Number(r.revenue).toFixed(2),
      })),
      debtAging: {
        current: Number(agingRow?.current ?? 0).toFixed(2),
        d7: Number(agingRow?.d7 ?? 0).toFixed(2),
        d30: Number(agingRow?.d30 ?? 0).toFixed(2),
        d30plus: Number(agingRow?.d30plus ?? 0).toFixed(2),
      },
      topDebtors: topDebtorRows.map((r) => {
        const due = r.dueAt ? new Date(r.dueAt) : null;
        const now = Date.now();
        let bucket: 'current' | 'd7' | 'd30' | 'd30plus' = 'current';
        if (due) {
          const ms = now - due.getTime();
          if (ms > 30 * 24 * 3600 * 1000) bucket = 'd30plus';
          else if (ms > 7 * 24 * 3600 * 1000) bucket = 'd30';
          else if (ms > 0) bucket = 'd7';
        }
        return {
          customerId: r.customerId,
          name: r.name,
          phone: r.phone,
          balance: Number(r.balance).toFixed(2),
          dueAt: due?.toISOString() ?? null,
          bucket,
        };
      }),
      quality: {
        total: qualityCallsTotal,
        satisfied: qualityDist.satisfied,
        neutral: qualityDist.neutral,
        dissatisfied: qualityDist.dissatisfied,
        complaints: Number(complaintRow?.complaints ?? 0),
        complaintRate:
          qualityCallsTotal > 0
            ? (
                (Number(complaintRow?.complaints ?? 0) / qualityCallsTotal) *
                100
              ).toFixed(1)
            : null,
        satisfactionRate:
          ratedTotal > 0
            ? ((qualityDist.satisfied / ratedTotal) * 100).toFixed(1)
            : null,
      },
      salesConversion: {
        converted,
        total: salesTotal,
        rate:
          salesTotal > 0 ? ((converted / salesTotal) * 100).toFixed(1) : null,
      },
    };
  }

  /**
   * Sof naqd-oqim (cash-flow) — defterdan, TOZA cash-basis. Pul hisoblari
   * (naqd/Click/bank) bo'yicha boshlang'ich qoldiq + kirim − chiqim =
   * yakuniy qoldiq. P&L (aralash bazis, accrual xarajat) dan farqli — bu faqat
   * haqiqiy pul harakati.
   */
  async getCashFlow(query: DateRangeQueryDto) {
    const { range } = this.resolveAnalyticsRange(
      query,
      DateRangePeriod.THIS_MONTH,
    );
    const flow = await this.ledgerService.getCashFlow(range.from, range.to);
    const categories = await this.cashFlowCategories(range.from, range.to);
    return { from: range.from, to: range.to, ...flow, ...categories };
  }

  /**
   * Pul harakati TOIFALAR bo'yicha (ДДС): pul qayerdan keldi va nimaga
   * ketdi. Rahbar asosan shu savolni beradi; hisob bo'yicha (naqd / bank)
   * kesim bunga javob bermaydi.
   *
   * Korxona darajasida ichki harakat KIRMAYDI: kassadan kassaga, Click'dan
   * bankka o'tkazma — pul korxonadan chiqmagan (ikki tomoni pul hisobi,
   * sof nol bo'ladi). Boshlang'ich qoldiq ham kirim emas. Har manba sof
   * hisoblanadi — tuzatish (teskari yozuv + yangisi) bitta summa.
   */
  private async cashFlowCategories(from: Date, to: Date) {
    const companyId = this.tenantService.requireCompanyId();
    const rows = await this.paymentRepo.manager
      .createQueryBuilder(LedgerEntry, 'l')
      .select('l.ref_type', 'refType')
      .addSelect('l.ref_id', 'refId')
      .addSelect('(ARRAY_AGG(l.entry_type ORDER BY l.created_at ASC))[1]', 'entryType')
      .addSelect('SUM(CAST(l.debit AS DECIMAL) - CAST(l.credit AS DECIMAL))', 'net')
      .where('l.company_id = :companyId', { companyId })
      .andWhere('l.account IN (:...accounts)', {
        accounts: [LedgerAccount.CASH, LedgerAccount.CLICK, LedgerAccount.RAHMAT, LedgerAccount.BANK, LedgerAccount.CARD],
      })
      .andWhere('l.occurred_at BETWEEN :from AND :to', { from, to })
      .andWhere('(l.ref_type IS NULL OR l.ref_type != :opening)', {
        opening: LedgerRefType.MONEY_PLACE,
      })
      .groupBy('l.ref_type')
      .addGroupBy('l.ref_id')
      .getRawMany<{ refType: LedgerRefType | null; refId: string | null; entryType: string; net: string }>();
    const moves = rows
      .map((r) => ({ ...r, net: Number(r.net) }))
      .filter((r) => Math.abs(r.net) >= 0.005);
    const ids = (t: LedgerRefType) =>
      moves.filter((m) => m.refType === t && m.refId).map((m) => m.refId as string);
    const [payments, expenses] = await Promise.all([
      ids(LedgerRefType.PAYMENT).length
        ? this.paymentRepo.find({
            where: { id: In(ids(LedgerRefType.PAYMENT)) },
            select: { id: true, type: true },
            withDeleted: true,
          })
        : [],
      ids(LedgerRefType.EXPENSE).length
        ? this.expenseRepo.find({
            where: { id: In(ids(LedgerRefType.EXPENSE)) },
            select: { id: true, category: true },
          })
        : [],
    ]);
    const payType = new Map(payments.map((p) => [p.id, p.type]));
    const expCat = new Map(expenses.map((e) => [e.id, e.category]));
    const inflows = new Map<string, number>();
    const outflows = new Map<string, number>();
    for (const m of moves) {
      let key = 'other';
      switch (m.refType) {
        case LedgerRefType.PAYMENT:
          key =
            m.net < 0
              ? 'refund'
              : payType.get(m.refId ?? '') === PaymentType.ADVANCE
                ? 'payment_advance'
                : payType.get(m.refId ?? '') === PaymentType.DEBT_REPAYMENT
                  ? 'payment_debt'
                  : 'payment_order';
          break;
        case LedgerRefType.EXPENSE:
          key = `expense:${expCat.get(m.refId ?? '') ?? 'other'}`;
          break;
        case LedgerRefType.EMPLOYEE_PAYMENT:
          key = 'salary';
          break;
        case LedgerRefType.OWNER_MOVEMENT:
          key = m.net > 0 ? 'owner_contribution' : 'owner_draw';
          break;
        case LedgerRefType.CASH_CLOSE:
          key = 'cash_difference';
          break;
      }
      const bucket = m.net > 0 ? inflows : outflows;
      bucket.set(key, (bucket.get(key) ?? 0) + Math.abs(m.net));
    }
    const list = (m: Map<string, number>) =>
      [...m.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([key, amount]) => ({ key, amount: amount.toFixed(2) }));
    return { inflows: list(inflows), outflows: list(outflows) };
  }

  /**
   * Foyda-zarar (P&L) — faqat kompaniya darajasi.
   * Sex/Joyida filtr qo‘llanmaydi (xarajat/qarz umumiy; filtrlangan «foyda» yolg‘on).
   * Kanal taqqoslash: revenueByFulfillmentMode (to‘lov daromadi).
   */
  async getPnl(query: ReportsQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const { range } = this.resolveAnalyticsRange(
      query,
      DateRangePeriod.THIS_MONTH,
    );

    const [
      revenue,
      expenseRows,
      methodRows,
      debtRow,
      cancelRow,
      waivedRow,
      typeRows,
      discountRow,
      revenueByService,
      completedRow,
      valuation,
      revenueByFulfillmentMode,
    ] = await Promise.all([
      this.sumPayments(companyId, range),
      this.expenseRepo
        .createQueryBuilder('e')
        .select('e.category', 'category')
        .addSelect('COALESCE(SUM(CAST(e.amount AS DECIMAL)), 0)', 'total')
        .where('e.company_id = :companyId', { companyId })
        .andWhere('e.status = :status', { status: ExpenseStatus.APPROVED })
        .andWhere('e.spent_at BETWEEN :from AND :to', {
          from: range.from,
          to: range.to,
        })
        .groupBy('e.category')
        .getRawMany<{ category: string; total: string }>(),
      this.paymentRepo
        .createQueryBuilder('p')
        .select('p.payment_method', 'method')
        .addSelect('COALESCE(SUM(CAST(p.amount AS DECIMAL)), 0)', 'total')
        .where('p.company_id = :companyId', { companyId })
        .andWhere('p.status = :paymentStatus', {
          paymentStatus: PaymentStatus.COMPLETED,
        })
        .andWhere(`${PAYMENT_AT} BETWEEN :from AND :to`, {
          from: range.from,
          to: range.to,
        })
        .groupBy('p.payment_method')
        .getRawMany<{ method: string; total: string }>(),
      this.customerRepo
        .createQueryBuilder('c')
        .select('COALESCE(SUM(c.debt_balance), 0)', 'total')
        .where('c.company_id = :companyId', { companyId })
        .getRawOne<{ total: string }>(),
      this.orderRepo
        .createQueryBuilder('o')
        .select('COALESCE(SUM(CAST(o.total_amount AS DECIMAL)), 0)', 'total')
        .where('o.company_id = :companyId', { companyId })
        .andWhere('o.cancelled_at BETWEEN :from AND :to', {
          from: range.from,
          to: range.to,
        })
        .getRawOne<{ total: string }>(),
      // Kechilgan summa — kechish sodir bo‘lgan sana bo‘yicha (activity log)
      this.activityRepo
        .createQueryBuilder('log')
        .innerJoin('log.order', 'order')
        .select(
          `COALESCE(SUM(CAST(COALESCE(log.metadata->>'amount', '0') AS DECIMAL)), 0)`,
          'total',
        )
        .where('log.company_id = :companyId', { companyId })
        .andWhere('log.activity_type = :amountWaived', {
          amountWaived: OrderActivityType.AMOUNT_WAIVED,
        })
        .andWhere('log.created_at BETWEEN :from AND :to', {
          from: range.from,
          to: range.to,
        })
        .getRawOne<{ total: string }>(),
      // Kirim turi bo'yicha (order/advance/debt).
      this.paymentRepo
        .createQueryBuilder('p')
        .select('p.type', 'type')
        .addSelect('COALESCE(SUM(CAST(p.amount AS DECIMAL)), 0)', 'total')
        .where('p.company_id = :companyId', { companyId })
        .andWhere('p.status = :paymentStatus', {
          paymentStatus: PaymentStatus.COMPLETED,
        })
        .andWhere(`${PAYMENT_AT} BETWEEN :from AND :to`, {
          from: range.from,
          to: range.to,
        })
        .groupBy('p.type')
        .getRawMany<{ type: string; total: string }>(),
      // Berilgan chegirmalar (bekor qilinganlar chiqariladi).
      this.orderRepo
        .createQueryBuilder('o')
        .select('COALESCE(SUM(CAST(o.discount_value AS DECIMAL)), 0)', 'total')
        .where('o.company_id = :companyId', { companyId })
        .andWhere('o.created_at BETWEEN :from AND :to', {
          from: range.from,
          to: range.to,
        })
        .andWhere('o.status != :cancelled', {
          cancelled: OrderLifecycleStatus.CANCELLED,
        })
        .getRawOne<{ total: string }>(),
      this.sumPaymentRevenueByService(companyId, range, 0, {
        includeZero: true,
      }),
      this.orderRepo
        .createQueryBuilder('o')
        .select('COUNT(*)', 'count')
        .addSelect('COALESCE(SUM(CAST(o.total_amount AS DECIMAL)), 0)', 'total')
        .where('o.company_id = :companyId', { companyId })
        .andWhere('o.status = :status', {
          status: OrderLifecycleStatus.COMPLETED,
        })
        .andWhere('o.completed_at BETWEEN :from AND :to', {
          from: range.from,
          to: range.to,
        })
        .getRawOne<{ count: string; total: string }>(),
      this.payrollService.getWorkforceValuation(
        range.from.toISOString(),
        range.to.toISOString(),
      ),
      this.paymentRevenueByFulfillmentMode(companyId, range),
    ]);

    const incomeByType = typeRows.map((r) => ({
      type: r.type,
      total: Number(r.total).toFixed(2),
    }));

    const totalExpenses = expenseRows.reduce((s, r) => s + Number(r.total), 0);
    /** Jarayon xarajati — oylik yopish (SALARY) emas, ovqat/kimyo va h.k. */
    const operating = expenseRows
      .filter((r) => r.category !== ExpenseCategory.SALARY)
      .reduce((s, r) => s + Number(r.total), 0);

    const completedCount = Number(completedRow?.count ?? 0);
    const completedAmount = Number(completedRow?.total ?? 0);

    const roleTotals: Record<string, number> = {
      driver: 0,
      washer: 0,
      packager: 0,
      operator: 0,
      on_site_washer: 0,
    };
    for (const v of valuation) {
      if (v.role in roleTotals) {
        roleTotals[v.role] += Number(v.variableAmount) || 0;
      }
    }
    const labor =
      roleTotals.driver +
      roleTotals.washer +
      roleTotals.packager +
      roleTotals.operator +
      roleTotals.on_site_washer;
    const remaining = completedAmount - labor - operating;

    /** Foizlar yetkazilgan buyurtmalar summasiga nisbatan (jarayon). */
    const pctOfBase = (amount: number) =>
      completedAmount > 0
        ? ((amount / completedAmount) * 100).toFixed(1)
        : '0.0';

    const expensesByCategory = expenseRows.map((r) => {
      const total = Number(r.total);
      return {
        category: r.category,
        total: total.toFixed(2),
        percentOfRevenue:
          revenue > 0 ? ((total / revenue) * 100).toFixed(1) : '0.0',
      };
    });

    const byMethod = { cash: '0.00', click: '0.00', rahmat: '0.00' };
    for (const r of methodRows) {
      if (r.method in byMethod) {
        byMethod[r.method as keyof typeof byMethod] = Number(r.total).toFixed(
          2,
        );
      }
    }

    // Kassa farqi (kun yopishdagi kamomad / ortiqcha) — daftarda alohida
    // hisob (`CASH_OVER_SHORT`). Ilgari hisobot uni o'qimasdi: yo'qolgan
    // pul foydani kamaytirmas va hech qayerda ko'rinmasdi.
    const cashNet = await cashDifference(
      this.expenseRepo.manager,
      companyId,
      range,
    );
    const cashShortage = Math.max(0, cashNet);
    const cashSurplus = Math.max(0, -cashNet);

    const profit = revenue - totalExpenses - cashNet;
    const margin = revenue > 0 ? ((profit / revenue) * 100).toFixed(1) : '0.0';

    const roleRow = (role: keyof typeof roleTotals) => ({
      amount: roleTotals[role].toFixed(2),
      percent: pctOfBase(roleTotals[role]),
    });

    return {
      from: range.from,
      to: range.to,
      revenue: revenue.toFixed(2),
      totalExpenses: totalExpenses.toFixed(2),
      cashShortage: cashShortage.toFixed(2),
      cashSurplus: cashSurplus.toFixed(2),
      profit: profit.toFixed(2),
      margin,
      expensesByCategory,
      incomeByMethod: byMethod,
      incomeByType,
      revenueByService,
      revenueByFulfillmentMode,
      discounts: Number(discountRow?.total ?? 0).toFixed(2),
      debt: Number(debtRow?.total ?? 0).toFixed(2),
      cancelLoss: Number(cancelRow?.total ?? 0).toFixed(2),
      totalWaived: Number(waivedRow?.total ?? 0).toFixed(2),
      completed: {
        count: completedCount,
        amount: completedAmount.toFixed(2),
      },
      /**
       * Ish jarayoni: yetkazilgan summa = 100%.
       * Tarif bo‘yicha xodim ulushi + operatsion chiqim (ovqat va h.k.) + qolgan.
       * Oylik yopish / naqd to‘lov emas — jarayonda topilgan/yo‘qotilgan.
       */
      structure: {
        base: completedAmount.toFixed(2),
        byRole: {
          driver: roleRow('driver'),
          washer: roleRow('washer'),
          packager: roleRow('packager'),
          operator: roleRow('operator'),
          on_site_washer: roleRow('on_site_washer'),
        },
        labor: labor.toFixed(2),
        laborPercent: pctOfBase(labor),
        operating: operating.toFixed(2),
        operatingPercent: pctOfBase(operating),
        remaining: remaining.toFixed(2),
        remainingPercent: pctOfBase(remaining),
      },
    };
  }

  /**
   * Inkassatsiya — kassadan naqdni bank/seyfga o'tkazish (kassa qoldig'ini
   * kamaytiradi). Defterga Dr BANK, Cr CASH yoziladi. Kunlik kassa yopish
   * hisobidan chiqim sifatida ko'rinadi.
   */
  async recordEncashment(dto: EncashmentDto, user: AuthUser) {
    await this.ledgerService.recordEncashment({
      amount: dto.amount,
      note: dto.note?.trim() || null,
      createdById: user.userId,
    });
  }

  /**
   * YO'QOTISHLAR hisoboti — YO'QOTISH ISHLARI ustida.
   *
   * Ilgari hisobot `order_items.item_status = 'lost'` ustida ishlardi va
   * shu sababdan ikki narsani ayta olmasdi:
   *
   * 1. **Topilgan buyum hisobotdan YO'QOLARDI** — «Topildi» bosilishi bilan
   *    holat qaytarilar va yo'qotish umuman bo'lmagandek ko'rinardi. Ya'ni
   *    «nechta yo'qoldi va nechtasi topildi?» degan savolga javob yo'q edi.
   * 2. **«Hal qilingan» PULDAN hisoblanardi** — tovon ham, jarima ham 0
   *    bo'lsa «hal qilinmagan». «Tekshirildi, hech kim aybdor emas,
   *    zararga yozildi» degan TO'LIQ qaror «hali hech kim qaramagan» dan
   *    farq qilmasdi.
   *
   * Endi qator — ISH, va u natijasi bilan tarixda qoladi. Pul o'z joyida
   * (`expenses`, `payroll_adjustments`), shunchaki ishga bog'langan.
   */
  async getLosses(query: DateRangeQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const range = resolveDateRange(query);

    const qb = this.lossCaseRepo
      .createQueryBuilder('lc')
      .innerJoin('lc.orderItem', 'i')
      .innerJoin('lc.order', 'o')
      .leftJoin('o.customer', 'c')
      .leftJoin('i.service', 's')
      .leftJoin('lc.openedBy', 'ob')
      .leftJoin('lc.closedBy', 'cb')
      .select([
        'lc.id AS case_id',
        'lc.kind AS kind',
        'lc.status AS status',
        'lc.outcome AS outcome',
        'lc.reason AS reason',
        'lc.conclusion AS conclusion',
        'lc.from_status AS from_status',
        'lc.opened_at AS opened_at',
        'lc.due_at AS due_at',
        'lc.closed_at AS closed_at',
        'i.id AS item_id',
        'i.short_id AS short_id',
        'i.item_status AS item_status',
        'o.id AS order_id',
        'o.order_number AS order_number',
        'c.full_name AS customer_name',
        's.name AS service_name',
        'ob.full_name AS marked_by',
        'cb.full_name AS closed_by_name',
      ])
      // Pul ISHGA bog'lanadi. Rad etilgan chiqim hisobga kirmaydi.
      .addSelect(
        `(SELECT COALESCE(SUM(CAST(e.amount AS DECIMAL)), 0) FROM expenses e
          WHERE e.loss_case_id = lc.id AND e.status != 'rejected')`,
        'compensated',
      )
      .addSelect(
        `(SELECT COALESCE(SUM(CAST(a.amount AS DECIMAL)), 0)
          FROM payroll_adjustments a
          WHERE a.loss_case_id = lc.id AND a.type = 'penalty'
            AND a.cancelled_at IS NULL)`,
        'penalty',
      )
      .where('lc.company_id = :companyId', { companyId });

    // Davr ISH OCHILGAN vaqt bo'yicha: yopilish sanasi bo'yicha filtrlansa
    // hali ochiq ishlar hisobotdan butunlay chiqib ketardi — aynan
    // e'tibor kerak bo'lgan qatorlar.
    if (range) {
      qb.andWhere('lc.opened_at BETWEEN :from AND :to', {
        from: range.from,
        to: range.to,
      });
    }

    interface LossCaseRow {
      case_id: string;
      kind: string;
      status: LossCaseStatus;
      outcome: LossCaseOutcome | null;
      reason: string | null;
      conclusion: string | null;
      from_status: string | null;
      opened_at: Date;
      due_at: Date | null;
      closed_at: Date | null;
      item_id: string;
      short_id: string;
      item_status: string;
      order_id: string;
      order_number: number;
      customer_name: string | null;
      service_name: string | null;
      marked_by: string | null;
      closed_by_name: string | null;
      compensated: string;
      penalty: string;
    }

    const rows = await qb
      .orderBy('lc.opened_at', 'DESC')
      .getRawMany<LossCaseRow>();

    const now = Date.now();
    const items = rows.map((r) => {
      const compensated = Number(r.compensated);
      const penalty = Number(r.penalty);
      const open = r.status !== LossCaseStatus.RESOLVED;
      const openedMs = new Date(r.opened_at).getTime();
      const endMs = r.closed_at ? new Date(r.closed_at).getTime() : now;
      return {
        caseId: r.case_id,
        kind: r.kind,
        status: r.status,
        outcome: r.outcome,
        itemId: r.item_id,
        shortId: r.short_id,
        itemStatus: r.item_status,
        orderId: r.order_id,
        orderNumber: r.order_number,
        customerName: r.customer_name ?? '',
        serviceName: r.service_name,
        // Nomlar ATAYLAB o'zgarmagan (`lostAt`, `lostReason`): hisobot
        // ekranida ular «qachon yo'qoldi / nega» degan ustunlar.
        lostAt: r.opened_at,
        lostReason: r.reason,
        lostFromStatus: r.from_status,
        markedBy: r.marked_by,
        conclusion: r.conclusion,
        closedAt: r.closed_at,
        closedByName: r.closed_by_name,
        dueAt: r.due_at,
        overdue: open && !!r.due_at && new Date(r.due_at).getTime() < now,
        /** Ochiq ishda — hozirgacha, yopilganida — hal qilishga ketgan kun. */
        daysOpen: Math.max(0, Math.round((endMs - openedMs) / 86_400_000)),
        compensatedAmount: compensated.toFixed(2),
        penaltyAmount: penalty.toFixed(2),
        // Sof zarar: mijozga to'langan minus xodimdan undirilgan.
        netLoss: (compensated - penalty).toFixed(2),
        /**
         * «Hal qilinmagan» endi QAROR yo'qligini bildiradi, pul yo'qligini
         * emas: zararga yozish ham to'liq qaror.
         */
        unresolved: open,
      };
    });

    type LossCaseItem = (typeof items)[number];
    const sum = (pick: (i: LossCaseItem) => string) =>
      items.reduce((acc, i) => acc + Number(pick(i)), 0).toFixed(2);

    const found = items.filter((i) => i.outcome === LossCaseOutcome.FOUND);
    const closed = items.filter((i) => !i.unresolved);
    const avgDays = closed.length
      ? Math.round(
          (closed.reduce((acc, i) => acc + i.daysOpen, 0) / closed.length) * 10,
        ) / 10
      : 0;

    return {
      items,
      totals: {
        count: items.length,
        unresolvedCount: items.filter((i) => i.unresolved).length,
        overdueCount: items.filter((i) => i.overdue).length,
        foundCount: found.length,
        /**
         * TOPILISH ULUSHI — «yo'qolganning nechta foizi qaytdi». Ilgari bu
         * raqamni hisoblab bo'lmasdi: topilgan buyum hisobotga umuman
         * tushmasdi.
         */
        foundRate: items.length
          ? Math.round((found.length / items.length) * 1000) / 10
          : 0,
        /** Yopilgan ishlarning o'rtacha hal qilish muddati (kun). */
        avgResolutionDays: avgDays,
        compensatedAmount: sum((i) => i.compensatedAmount),
        penaltyAmount: sum((i) => i.penaltyAmount),
        netLoss: sum((i) => i.netLoss),
      },
    };
  }
}
