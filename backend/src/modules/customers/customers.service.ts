import { customerPerks } from '../bonus/customer-perks';
import { PROMO_SMS_CONSENT_CLEARED } from '../sms/promo-sms-rules';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, In, IsNull, Not, Repository } from 'typeorm';
import {
  buildPaginatedResult,
  resolvePagination,
} from '../../common/dto/pagination.dto';
import { CustomerSegment, CustomerSource } from '../../common/enums';
import { resolveCustomerActiveFilter } from '../../common/utils/customer-active-filter.util';
import { applyIlikeSearch } from '../../common/utils/list-search.util';
import { applyListSort } from '../../common/utils/list-sort.util';
import { resolveDateRange } from '../../common/utils/date-range.util';
import {
  asPinSource,
  pinMoved,
  staffPinSource,
} from '../../common/utils/pin-source.util';
import { CustomersListQueryDto } from './dto/customers-list-query.dto';
import { DebtorsQueryDto } from './dto/debtors-query.dto';
import { TenantService } from '../../common/services/tenant.service';
import { Customer } from '../../entities/customer.entity';
import { CustomerLocationUpdate, CustomerLocationSource } from '../../entities/customer-location-update.entity';
import { Order } from '../../entities/order.entity';
import { Company } from '../../entities/company.entity';
import { resolveAttendanceRules } from '../../common/settings/attendance-rules';
import {
  DomainAuditAction,
  DomainAuditEntityType,
  OrderLifecycleStatus,
  isTerminalItemStatus,
} from '../../common/enums';
import { DomainAuditService } from '../../common/services/domain-audit.service';
import { CreateCustomerDto, UpdateCustomerDto } from './dto/customer.dto';
import { PaymentsService } from '../payments/payments.service';

/** Ochiq buyurtma = yopilmagan va bekor qilinmagan (buyurtmalar ro'yxati bilan bir xil). */
const CLOSED_ORDER_STATUSES = [
  OrderLifecycleStatus.COMPLETED,
  OrderLifecycleStatus.CANCELLED,
];

/** Bitta so'rovda xaritaga beriladigan nuqtalar chegarasi (brauzer sekinlashmasin). */
const CUSTOMER_MAP_MAX_POINTS = 5000;

import {
  REGULAR_MIN_COMPLETED,
  completedCountSql,
  hasOrderSql,
  type CustomerStage,
} from '../../common/utils/customer-stage.util';
import { loadCustomerHistories } from '../ai-assistant/health/customer-history.query';
import { lapsedForStage } from '../ai-assistant/health/customer-health-rules';
import { mergedCampaignId } from '../marketing/marketing-attribution';

/**
 * `customers.id` ga ishora qiluvchi HAMMA ustunlar (birlashtirishda ko'chadi).
 * Yangi `customer_id` ustuni qo'shsang shu ro'yxatga yoz — guard
 * (`customer-merge.int.spec.ts`) bazadagi ro'yxat bilan solishtiradi.
 */
export const CUSTOMER_REF_TABLES = [
  'orders',
  'customer_order_requests',
  'telephony_calls',
  'customer_call_logs',
  'customer_follow_ups',
  'customer_location_updates',
  'customer_bot_ai_messages',
  'quality_complaints',
  'customer_app_messages',
  'customer_addresses',
  'customer_family_links',
  // Brauzerdagi Kabinet: sessiya raqam bo'yicha tekshiriladi — kartasi
  // birlashsa ham raqam mos bo'lsa ishlayveradi, aks holda o'zi o'ladi.
  'customer_app_sessions',
  'customer_app_codes',
  // E'lonlar: botga yetkazish izi va Kabinetda ko'rish.
  'announcement_deliveries',
  'announcement_views',
  // Maqolani o'qigani.
  'article_views',
  // Kabinetga Telegram orqali kirish chiptalari.
  'customer_app_tg_logins',
  // SMS xabarnoma yetkazish izi — chastota chegarasi (30 kunda 2 ta) shundan.
  'promo_sms_deliveries',
  // Aksiya qaysi mijozga ishlatilgani — «bitta mijozga N marta» limiti shundan.
  'order_promotions',
  // Bonus lotlari — mijozning puli kabi, birlashganda yo'qolmaydi.
  'bonus_lots',
  'bonus_redemptions',
  'customer_gifts',
] as const;

@Injectable()
export class CustomersService {
  constructor(
    @InjectRepository(Customer)
    private readonly customerRepo: Repository<Customer>,
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(CustomerLocationUpdate)
    private readonly locationAuditRepo: Repository<CustomerLocationUpdate>,
    private readonly tenantService: TenantService,
    private readonly domainAudit: DomainAuditService,
    @Inject(forwardRef(() => PaymentsService))
    private readonly paymentsService: PaymentsService,
  ) {}

  private customerSnapshot(customer: Customer): Record<string, unknown> {
    return {
      fullName: customer.fullName,
      phoneNumber: customer.phoneNumber,
      phoneNumber2: customer.phoneNumber2,
      address: customer.address,
      addressDetails: customer.addressDetails,
      segment: customer.segment,
      source: customer.source,
      sourceNote: customer.sourceNote,
      locationLat: customer.locationLat,
      locationLng: customer.locationLng,
      locationSource: customer.locationSource,
      debtDueAt: customer.debtDueAt?.toISOString?.() ?? customer.debtDueAt,
      debtBalance: customer.debtBalance,
      isActive: customer.isActive,
      isBlacklisted: customer.isBlacklisted,
      smsOptOut: customer.smsOptOut,
      promoSmsConsentAt:
        customer.promoSmsConsentAt?.toISOString?.() ?? customer.promoSmsConsentAt ?? null,
      promoSmsConsentSource: customer.promoSmsConsentSource ?? null,
    };
  }

  private applyActiveFilter(
    qb: ReturnType<Repository<Customer>['createQueryBuilder']>,
    isActive?: string,
  ) {
    switch (resolveCustomerActiveFilter(isActive)) {
      case 'inactive':
        qb.andWhere('customer.isActive = false');
        break;
      case 'all':
        break;
      default:
        qb.andWhere('customer.isActive = true');
    }
  }

  /** Qarzdorlar ro'yxati (qarz > 0), va'da sanasi va muddati o'tgan belgisi bilan. */
  async findDebtors(query: DebtorsQueryDto) {
    // Eski data: haydovchi yig'gan PENDING hali paidAmount da bo'lmasa — avval sinxron.
    await this.paymentsService.syncLegacyPendingCredits();

    const companyId = this.tenantService.requireCompanyId();
    const { page, limit, skip } = resolvePagination(query);

    const qb = this.customerRepo
      .createQueryBuilder('customer')
      .where('customer.companyId = :companyId', { companyId })
      .andWhere('CAST(customer.debtBalance AS DECIMAL) > 0');

    applyIlikeSearch(qb, query.search, [
      'customer.fullName',
      'customer.phoneNumber',
      'customer.phoneNumber2',
    ]);

    if (query.overdueOnly === 'true') {
      qb.andWhere('customer.debtDueAt IS NOT NULL').andWhere(
        'customer.debtDueAt < NOW()',
      );
    }

    applyListSort(
      qb,
      query.sortBy,
      query.sortOrder,
      {
        fullName: 'customer.fullName',
        debtBalance: 'customer.debtBalance',
        debtDueAt: 'customer.debtDueAt',
        createdAt: 'customer.createdAt',
      },
      { column: 'customer.debtBalance', direction: 'DESC' },
    );

    qb.skip(skip).take(limit);

    const [customers, total] = await qb.getManyAndCount();
    if (customers.length === 0) {
      return buildPaginatedResult([], total, page, limit);
    }

    // To'lanmagan buyurtmalar soni (alohida so'rov)
    const counts = await this.orderRepo
      .createQueryBuilder('o')
      .select('o.customer_id', 'customerId')
      .addSelect('COUNT(*)', 'cnt')
      .where('o.customer_id IN (:...ids)', {
        ids: customers.map((c) => c.id),
      })
      .andWhere('o.status = :status', {
        status: OrderLifecycleStatus.COMPLETED,
      })
      .andWhere(
        'CAST(o.total_amount AS DECIMAL) - CAST(o.paid_amount AS DECIMAL) - CAST(o.waived_amount AS DECIMAL) > 0.01',
      )
      .groupBy('o.customer_id')
      .getRawMany<{ customerId: string; cnt: string }>();
    const countMap = new Map(counts.map((r) => [r.customerId, Number(r.cnt)]));

    const now = Date.now();
    return buildPaginatedResult(
      customers.map((c) => ({
        id: c.id,
        fullName: c.fullName,
        phoneNumber: c.phoneNumber,
        phoneNumber2: c.phoneNumber2,
        debtBalance: c.debtBalance,
        debtDueAt: c.debtDueAt,
        overdue: !!c.debtDueAt && new Date(c.debtDueAt).getTime() < now,
        unpaidOrders: countMap.get(c.id) ?? 0,
      })),
      total,
      page,
      limit,
    );
  }

  /** Qarzdorlar bo'yicha umumiy ko'rsatkichlar. */
  async getDebtorsSummary() {
    await this.paymentsService.syncLegacyPendingCredits();

    const companyId = this.tenantService.requireCompanyId();
    const row = await this.customerRepo
      .createQueryBuilder('customer')
      .select(
        'COALESCE(SUM(CAST(customer.debtBalance AS DECIMAL)), 0)',
        'totalDebt',
      )
      .addSelect('COUNT(*)', 'debtorCount')
      .addSelect(
        'COUNT(*) FILTER (WHERE customer.debtDueAt IS NOT NULL AND customer.debtDueAt < NOW())',
        'overdueCount',
      )
      .addSelect(
        'COALESCE(SUM(CAST(customer.debtBalance AS DECIMAL)) FILTER (WHERE customer.debtDueAt IS NOT NULL AND customer.debtDueAt < NOW()), 0)',
        'overdueAmount',
      )
      .where('customer.companyId = :companyId', { companyId })
      .andWhere('CAST(customer.debtBalance AS DECIMAL) > 0')
      .getRawOne<{
        totalDebt: string;
        debtorCount: string;
        overdueCount: string;
        overdueAmount: string;
      }>();

    return {
      totalDebt: Number(row?.totalDebt ?? 0).toFixed(2),
      debtorCount: Number(row?.debtorCount ?? 0),
      overdueCount: Number(row?.overdueCount ?? 0),
      overdueAmount: Number(row?.overdueAmount ?? 0).toFixed(2),
    };
  }

  private sameDebtDue(
    a: Date | string | null | undefined,
    b: Date | string | null | undefined,
  ): boolean {
    const toMs = (v: Date | string | null | undefined): number | null => {
      if (v == null || v === '') return null;
      const d = v instanceof Date ? v : new Date(v);
      return Number.isNaN(d.getTime()) ? null : d.getTime();
    };
    return toMs(a) === toMs(b);
  }

  /** Qarz qaytarish va'da sanasini belgilash yoki tozalash. */
  async updateDebtDue(id: string, debtDueAt: string | null | undefined) {
    const companyId = this.tenantService.requireCompanyId();
    const customer = await this.customerRepo.findOne({
      where: { id, companyId },
    });
    if (!customer) throw new NotFoundException('Mijoz topilmadi');
    const nextDue = debtDueAt ? new Date(debtDueAt) : null;
    if (this.sameDebtDue(customer.debtDueAt, nextDue)) {
      return customer;
    }
    const before = this.customerSnapshot(customer);
    customer.debtDueAt = nextDue;
    const saved = await this.customerRepo.save(customer);
    await this.domainAudit.record({
      entityType: DomainAuditEntityType.CUSTOMER,
      entityId: saved.id,
      action: DomainAuditAction.UPDATE,
      note: 'debt_due',
      snapshot: {
        before,
        after: this.customerSnapshot(saved),
        source: 'manual',
      },
    });
    return saved;
  }

  /** Qaytarish sanasi o‘zgarishlari (kim / qachon / oldin→keyin). */
  async getDebtDueHistory(id: string) {
    const companyId = this.tenantService.requireCompanyId();
    const exists = await this.customerRepo.exists({
      where: { id, companyId },
    });
    if (!exists) throw new NotFoundException('Mijoz topilmadi');

    const logs = await this.domainAudit.findByEntityNote(
      DomainAuditEntityType.CUSTOMER,
      id,
      'debt_due',
      50,
    );

    return logs.map((log) => {
      const snap = (log.snapshot ?? {}) as Record<string, unknown>;
      const before = (snap.before ?? {}) as Record<string, unknown>;
      const after = (snap.after ?? {}) as Record<string, unknown>;
      return {
        id: log.id,
        createdAt: log.createdAt,
        source:
          typeof snap.source === 'string' ? snap.source : null,
        orderId:
          typeof snap.orderId === 'string' ? snap.orderId : null,
        beforeDueAt:
          before.debtDueAt == null ? null : String(before.debtDueAt),
        afterDueAt:
          after.debtDueAt == null ? null : String(after.debtDueAt),
        actorId: log.actorId,
        actorName: log.actor?.fullName ?? null,
        actorRole: log.actorRole,
      };
    });
  }

  /**
   * Ro'yxat va xarita BIR XIL filtrlar bilan ishlaydi — aks holda tab
   * almashtirilganda mijozlar soni o'zgarib, foydalanuvchini aldardi.
   */
  private applyListFilters(
    qb: ReturnType<Repository<Customer>['createQueryBuilder']>,
    query: CustomersListQueryDto,
    lapsedIds: string[] = [],
  ) {
    this.applyActiveFilter(qb, query.isActive);
    if (query.stage) this.applyStage(qb, query.stage, lapsedIds);

    applyIlikeSearch(qb, query.search, [
      'customer.fullName',
      'customer.phoneNumber',
      'customer.phoneNumber2',
      'customer.address',
      'customer.sourceNote',
    ]);

    if (query.hasDebt === 'true') {
      qb.andWhere('CAST(customer.debtBalance AS DECIMAL) > 0');
    }

    if (query.hasOpenOrder === 'true') {
      qb.andWhere(
        `EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = customer.id
           AND o.company_id = customer.company_id
           AND o.status NOT IN (:...closedOrderStatuses))`,
        { closedOrderStatuses: CLOSED_ORDER_STATUSES },
      );
    }

    if (query.hasLocation === 'true') {
      qb.andWhere(
        'customer.locationLat IS NOT NULL AND customer.locationLng IS NOT NULL',
      );
    } else if (query.hasLocation === 'false') {
      qb.andWhere(
        '(customer.locationLat IS NULL OR customer.locationLng IS NULL)',
      );
    }

    // Rozi = xabarnoma unga borishi mumkin (`promoSmsRecipientSql` ning
    // rozilik qismi); SMS'dan voz kechgan rozi hisoblanmaydi.
    if (query.promoSms === 'yes') {
      qb.andWhere(
        'customer.promoSmsConsentAt IS NOT NULL AND customer.smsOptOut = false',
      );
    } else if (query.promoSms === 'no') {
      qb.andWhere(
        '(customer.promoSmsConsentAt IS NULL OR customer.smsOptOut = true)',
      );
    }

    if (query.segment) {
      qb.andWhere('customer.segment = :segment', { segment: query.segment });
    }

    if (query.source) {
      qb.andWhere('customer.source = :source', { source: query.source });
    }

    const dateRange = resolveDateRange(query);
    if (dateRange) {
      qb.andWhere('customer.createdAt BETWEEN :dateFrom AND :dateTo', {
        dateFrom: dateRange.from,
        dateTo: dateRange.to,
      });
    }
  }

  /**
   * Bosqich (`customer-stage.util`) — buyurtmalardan, ustunsiz. Bosqichlar
   * bir-birini kesmaydi: yo'qotilgan doimiy mijoz «Doimiy» da sanalmaydi.
   */
  private applyStage(
    qb: ReturnType<Repository<Customer>['createQueryBuilder']>,
    stage: CustomerStage,
    lapsedIds: string[],
  ) {
    const completed = completedCountSql('customer');
    const notLapsed = lapsedIds.length
      ? 'customer.id NOT IN (:...lapsedIds)'
      : 'TRUE';
    switch (stage) {
      case 'lead':
        qb.andWhere(`NOT ${hasOrderSql('customer')}`);
        return;
      case 'customer':
        qb.andWhere(hasOrderSql('customer')).andWhere(
          `${completed} < :regularMin`,
          { regularMin: REGULAR_MIN_COMPLETED },
        );
        return;
      case 'regular':
        qb.andWhere(`${completed} >= :regularMin`, {
          regularMin: REGULAR_MIN_COMPLETED,
        }).andWhere(notLapsed, { lapsedIds });
        return;
      case 'lapsed':
        if (!lapsedIds.length) qb.andWhere('FALSE');
        else qb.andWhere('customer.id IN (:...lapsedIds)', { lapsedIds });
        return;
    }
  }

  /**
   * O'z ritmida qaytmagan doimiy mijozlar — «Tahlil» va AI bilan BITTA
   * qoida (`lapsedByRhythm`). 1,5 yildan ortiq jim turgan doimiy mijoz
   * tahlil uchun «allaqachon yo'qotilgan», bosqichda ham yo'qotilgan.
   */
  private async lapsedCustomerIds(companyId: string): Promise<string[]> {
    const histories = await loadCustomerHistories(
      this.customerRepo.manager.connection,
      companyId,
    );
    return lapsedForStage(histories, new Date()).map((c) => c.id);
  }

  private needsLapsed(stage?: CustomerStage) {
    return stage === 'regular' || stage === 'lapsed';
  }

  /** Har bosqich soni — ro'yxat bilan BIR XIL filtrlar (bosqichdan tashqari). */
  async stageCounts(query: CustomersListQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const lapsedIds = await this.lapsedCustomerIds(companyId);
    const count = (stage?: CustomerStage) => {
      const qb = this.customerRepo
        .createQueryBuilder('customer')
        .where('customer.companyId = :companyId', { companyId });
      this.applyListFilters(qb, { ...query, stage }, lapsedIds);
      return qb.getCount();
    };
    const [all, lead, customer, regular, lapsed] = await Promise.all([
      count(),
      count('lead'),
      count('customer'),
      count('regular'),
      count('lapsed'),
    ]);
    return { all, lead, customer, regular, lapsed };
  }

  /** Sahifadagi har odamning bosqichi (badge uchun). */
  private async stagesFor(
    companyId: string,
    ids: string[],
    lapsedIds: string[] | null,
  ): Promise<Map<string, CustomerStage>> {
    const map = new Map<string, CustomerStage>();
    if (!ids.length) return map;
    const rows: { id: string; has_order: boolean; completed: string }[] =
      await this.customerRepo.query(
        `SELECT c.id,
                ${hasOrderSql('c')} AS has_order,
                ${completedCountSql('c')} AS completed
           FROM customers c
          WHERE c.company_id = $1 AND c.id = ANY($2)`,
        [companyId, ids],
      );
    // «Yo'qotilgan» faqat doimiy mijozda bo'ladi — sahifada doimiy yo'q
    // bo'lsa butun korxona tarixini yuklash shart emas.
    const anyRegular = rows.some(
      (r) => (Number(r.completed) || 0) >= REGULAR_MIN_COMPLETED,
    );
    const lapsed = new Set(
      lapsedIds ??
        (anyRegular ? await this.lapsedCustomerIds(companyId) : []),
    );
    for (const r of rows) {
      const completed = Number(r.completed) || 0;
      map.set(
        r.id,
        !r.has_order
          ? 'lead'
          : lapsed.has(r.id)
            ? 'lapsed'
            : completed >= REGULAR_MIN_COMPLETED
              ? 'regular'
              : 'customer',
      );
    }
    return map;
  }

  async findAll(query: CustomersListQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const { page, limit, skip } = resolvePagination(query);
    const lapsedIds = this.needsLapsed(query.stage)
      ? await this.lapsedCustomerIds(companyId)
      : null;

    const qb = this.customerRepo
      .createQueryBuilder('customer')
      .where('customer.companyId = :companyId', { companyId });

    this.applyListFilters(qb, query, lapsedIds ?? []);

    applyListSort(
      qb,
      query.sortBy,
      query.sortOrder,
      {
        fullName: 'customer.fullName',
        phoneNumber: 'customer.phoneNumber',
        address: 'customer.address',
        segment: 'customer.segment',
        source: 'customer.source',
        debtBalance: 'customer.debtBalance',
        createdAt: 'customer.createdAt',
      },
      { column: 'customer.createdAt', direction: 'DESC' },
    );

    qb.skip(skip).take(limit);

    const [data, total] = await qb.getManyAndCount();
    const stages = await this.stagesFor(
      companyId,
      data.map((c) => c.id),
      lapsedIds,
    );
    return buildPaginatedResult(
      data.map((c) => ({ ...c, stage: stages.get(c.id) ?? 'lead' })),
      total,
      page,
      limit,
    );
  }

  /**
   * Xarita uchun nuqtalar — ro'yxat filtrlari bilan. Joyi kiritilmagan
   * mijozlar xaritada chiqmaydi, lekin ularning SONI qaytadi: aks holda
   * xarita «mijozlarimiz shu xolos» degan yolg'on taassurot berardi.
   */
  async findMapPoints(query: CustomersListQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const lapsedIds = this.needsLapsed(query.stage)
      ? await this.lapsedCustomerIds(companyId)
      : [];

    const base = () => {
      const qb = this.customerRepo
        .createQueryBuilder('customer')
        .where('customer.companyId = :companyId', { companyId });
      this.applyListFilters(qb, query, lapsedIds);
      return qb;
    };

    const pointsQb = base()
      .andWhere('customer.locationLat IS NOT NULL')
      .andWhere('customer.locationLng IS NOT NULL')
      .select([
        'customer.id AS id',
        'customer.fullName AS "fullName"',
        'customer.phoneNumber AS "phoneNumber"',
        'customer.address AS address',
        'customer.segment AS segment',
        'customer.debtBalance AS "debtBalance"',
        'customer.locationLat AS lat',
        'customer.locationLng AS lng',
      ])
      .addSelect(
        `(SELECT COUNT(*) FROM orders o WHERE o.customer_id = customer.id
           AND o.company_id = customer.company_id
           AND o.status NOT IN (:...closedOrderStatuses))`,
        'openOrders',
      )
      .setParameter('closedOrderStatuses', CLOSED_ORDER_STATUSES)
      .orderBy('customer.createdAt', 'DESC')
      .limit(CUSTOMER_MAP_MAX_POINTS + 1);

    const [rows, missingLocation, company] = await Promise.all([
      pointsQb.getRawMany<{
        id: string;
        fullName: string;
        phoneNumber: string;
        address: string | null;
        segment: CustomerSegment | null;
        debtBalance: string;
        lat: string;
        lng: string;
        openOrders: string;
      }>(),
      base()
        .andWhere(
          '(customer.locationLat IS NULL OR customer.locationLng IS NULL)',
        )
        .getCount(),
      this.customerRepo.manager.findOne(Company, {
        where: { id: companyId },
        select: ['id', 'name', 'address', 'attendanceRules'],
      }),
    ]);

    // Korxona nuqtasi — mijoz botidagi «Aloqa» xaritasi bilan BITTA manba
    // (davomat sozlamasidagi sex joyi).
    const workshop = company
      ? resolveAttendanceRules(company.attendanceRules).location
      : null;

    return {
      company: {
        name: company?.name ?? '',
        address: company?.address ?? null,
        location: workshop ? { lat: workshop.lat, lng: workshop.lng } : null,
      },
      points: rows.slice(0, CUSTOMER_MAP_MAX_POINTS).map((r) => ({
        id: r.id,
        fullName: r.fullName,
        phoneNumber: r.phoneNumber,
        address: r.address,
        segment: r.segment,
        debtBalance: Number(r.debtBalance) || 0,
        lat: Number(r.lat),
        lng: Number(r.lng),
        openOrders: Number(r.openOrders) || 0,
      })),
      missingLocation,
      truncated: rows.length > CUSTOMER_MAP_MAX_POINTS,
    };
  }

  async findOne(id: string) {
    const companyId = this.tenantService.requireCompanyId();
    const customer = await this.customerRepo.findOne({
      where: { id, companyId },
    });
    if (!customer) {
      throw new NotFoundException('Mijoz topilmadi');
    }
    const lastLoc = await this.locationAuditRepo.findOne({
      where: { customerId: customer.id, companyId },
      order: { createdAt: 'DESC' },
    });
    return {
      ...customer,
      lastLocationSource: lastLoc?.source ?? null,
      lastLocationAt: lastLoc?.createdAt?.toISOString() ?? null,
      ratings: await this.ratingSummary(customer.id, companyId),
    };
  }

  /**
   * Karta javobi — bosqich bilan. `findOne` ichki yo'llarda (qo'ng'iroq,
   * rejalashtirish) ko'p chaqiriladi, bosqich esa faqat ekranga kerak.
   */
  async findOneForCard(id: string) {
    const customer = await this.findOne(id);
    const stages = await this.stagesFor(customer.companyId, [customer.id], null);
    // Sahifa tepasidagi raqamlar: nechta buyurtma va hozir ochiq turgani.
    const orders: { id: string; orderNumber: number; status: string }[] =
      await this.orderRepo.query(
        `SELECT id, order_number AS "orderNumber", status::text AS status
           FROM orders
          WHERE company_id = $1 AND customer_id = $2 AND status::text <> 'cancelled'
          ORDER BY created_at DESC`,
        [customer.companyId, customer.id],
      );
    return {
      ...customer,
      stage: stages.get(customer.id) ?? 'lead',
      ordersCount: orders.length,
      openOrders: orders.filter(
        (o) => !['completed', 'lost'].includes(o.status),
      ),
    };
  }

  /**
   * Mijozning botdagi baholari: o'rtacha, soni va oxirgilari (izoh bilan).
   * Ilgari baho faqat bazaga yozilar, hech qayerda ko'rinmasdi.
   */
  private async ratingSummary(customerId: string, companyId: string) {
    const rated = await this.orderRepo
      .createQueryBuilder('o')
      .select([
        'o.id',
        'o.orderNumber',
        'o.customerRating',
        'o.customerRatingComment',
        'o.customerRatedAt',
      ])
      .where('o.companyId = :companyId', { companyId })
      .andWhere('o.customerId = :customerId', { customerId })
      .andWhere('o.customerRating IS NOT NULL')
      .orderBy('o.customerRatedAt', 'DESC', 'NULLS LAST')
      .getMany();
    if (rated.length === 0) return null;
    const sum = rated.reduce((acc, o) => acc + (o.customerRating ?? 0), 0);
    return {
      average: Math.round((sum / rated.length) * 10) / 10,
      count: rated.length,
      recent: rated.slice(0, 5).map((o) => ({
        orderId: o.id,
        orderNumber: o.orderNumber,
        rating: o.customerRating,
        comment: o.customerRatingComment,
        ratedAt: o.customerRatedAt?.toISOString() ?? null,
      })),
    };
  }

  async getLocationHistory(id: string, limit = 50) {
    const companyId = this.tenantService.requireCompanyId();
    const customer = await this.customerRepo.findOne({
      where: { id, companyId },
      select: ['id'],
    });
    if (!customer) {
      throw new NotFoundException('Mijoz topilmadi');
    }

    const rows = await this.locationAuditRepo.find({
      where: { customerId: id, companyId },
      relations: ['actorUser'],
      order: { createdAt: 'DESC' },
      take: Math.min(100, Math.max(1, limit)),
    });

    return rows.map((row) => ({
      id: row.id,
      locationLat: row.locationLat,
      locationLng: row.locationLng,
      source: row.source,
      actorUserId: row.actorUserId,
      actorName: row.actorUser?.fullName ?? null,
      actorRole: row.actorUser?.role ?? null,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  /**
   * Ismi noma'lum odamga (javobsiz qo'ng'iroqdan saqlangan) ism beradi —
   * operator gaplashib bildi. Tanish mijozga TEGMAYDI: bu yo'l faqat
   * belgisi bor odam uchun, aks holda qo'ng'iroq formasi mijoz kartasini
   * jimgina qayta nomlab yuborardi.
   */
  async nameUnknownPerson(id: string, fullName: string) {
    const companyId = this.tenantService.requireCompanyId();
    const name = fullName.trim().slice(0, 255);
    if (!name) return false;
    const res = await this.customerRepo.update(
      { id, companyId, nameUnknown: true },
      { fullName: name, nameUnknown: false },
    );
    return (res.affected ?? 0) > 0;
  }

  /**
   * Shu odamning TAKROR kartasi bo'lishi mumkin bo'lganlar (2026-11-20,
   * 3-bosqich): raqamlardan biri boshqa kartaning raqamiga (asosiy yoki
   * ikkinchi) mos keladi yoki ikkala kartaga bitta Instagram akkaunt
   * bog'langan. Taxmin emas — faqat aniq mos kelish.
   */
  async duplicates(id: string) {
    const companyId = this.tenantService.requireCompanyId();
    const me = await this.customerRepo.findOne({ where: { id, companyId } });
    if (!me) throw new NotFoundException('Mijoz topilmadi');
    const key = (col: string) =>
      `NULLIF(RIGHT(regexp_replace(COALESCE(${col}, ''), '\\D', '', 'g'), 9), '')`;
    const rows: {
      id: string;
      full_name: string;
      phone_number: string;
      name_unknown: boolean;
      orders: string;
      reason: 'phone' | 'instagram';
    }[] = await this.customerRepo.query(
      `SELECT c.id, c.full_name, c.phone_number, c.name_unknown,
              (SELECT COUNT(*) FROM orders o WHERE o.customer_id = c.id AND o.status <> 'cancelled') AS orders,
              CASE WHEN ${key('c.phone_number')} IN (${key('m.phone_number')}, ${key('m.phone_number2')})
                     OR ${key('c.phone_number2')} IN (${key('m.phone_number')}, ${key('m.phone_number2')})
                   THEN 'phone' ELSE 'instagram' END AS reason
         FROM customers c, customers m
        WHERE m.id = $1 AND c.company_id = $2 AND c.id <> m.id
          AND (${key('c.phone_number')} IN (${key('m.phone_number')}, ${key('m.phone_number2')})
            OR ${key('c.phone_number2')} IN (${key('m.phone_number')}, ${key('m.phone_number2')})
            OR EXISTS (
              SELECT 1 FROM customer_order_requests a
                JOIN customer_order_requests b
                  ON b.instagram_sender_id = a.instagram_sender_id
                 AND b.company_id = a.company_id
               WHERE a.customer_id = m.id AND b.customer_id = c.id
                 AND a.instagram_sender_id IS NOT NULL))
        LIMIT 5`,
      [id, companyId],
    );
    return rows.map((r) => ({
      id: r.id,
      fullName: r.name_unknown ? null : r.full_name,
      phoneNumber: r.phone_number,
      ordersCount: Number(r.orders) || 0,
      reason: r.reason,
    }));
  }

  /**
   * Ikki kartani BITTA qiladi (2026-11-20, faqat rahbar): `sourceId` ning
   * buyurtmalari, murojaatlari, qo'ng'iroqlari va boshqa izlari `targetId`
   * ga ko'chadi, bo'sh maydonlari (ikkinchi raqam, manzil, nuqta, Telegram,
   * reklama) to'ldiriladi, so'ng `sourceId` o'chiriladi. Qarz buyurtmalardan
   * qayta hisoblanadi. Ikki xil Telegram bog'langan bo'lsa — rad (qaysi chat
   * qolishini tizim tanlamaydi). Hammasi bitta tranzaksiyada, iz nazorat
   * jurnalida (`note: 'merge'`, o'chgan kartaning to'liq nusxasi bilan).
   */
  async merge(targetId: string, sourceId: string, userId: string) {
    const companyId = this.tenantService.requireCompanyId();
    if (targetId === sourceId) {
      throw new BadRequestException('Bitta kartani o‘zi bilan birlashtirib bo‘lmaydi');
    }
    const merged = await this.customerRepo.manager.transaction(async (m) => {
      const repo = m.getRepository(Customer);
      const [target, source] = await Promise.all(
        [targetId, sourceId].map((cid) =>
          repo.findOne({
            where: { id: cid, companyId },
            lock: { mode: 'pessimistic_write' },
          }),
        ),
      );
      if (!target || !source) throw new NotFoundException('Mijoz topilmadi');
      if (
        target.telegramChatId &&
        source.telegramChatId &&
        target.telegramChatId !== source.telegramChatId
      ) {
        throw new BadRequestException(
          'Ikkala kartaga boshqa-boshqa Telegram bog‘langan — avval bittasini uzing',
        );
      }
      const before = { target: this.customerSnapshot(target), source: this.customerSnapshot(source) };
      const firstOrderAt = async (cid: string): Promise<number | null> => {
        const [row]: { at: Date | null }[] = await m.query(
          `SELECT MIN(created_at) AS at FROM orders
            WHERE customer_id = $1 AND status <> 'cancelled'`,
          [cid],
        );
        return row?.at ? new Date(row.at).getTime() : null;
      };
      const campaignId = mergedCampaignId(
        { campaignId: target.campaignId, firstOrderAt: await firstOrderAt(target.id) },
        { campaignId: source.campaignId, firstOrderAt: await firstOrderAt(source.id) },
      );
      // Oila a'zolari: ikkala kartada bir xil kuzatuvchi bo'lsa — bittasi
      // qoladi (faol bog'lanish kartada raqam bo'yicha yagona).
      await m.query(
        `UPDATE customer_family_links SET removed_at = now(), removed_by_kind = 'staff'
          WHERE customer_id = $2 AND removed_at IS NULL
            AND member_phone IN (SELECT member_phone FROM customer_family_links
                                  WHERE customer_id = $1 AND removed_at IS NULL)`,
        [target.id, source.id],
      );
      // Ikkala karta bitta e'lonni ko'rgan bo'lsa — biri qoladi (bir odamga bitta qator).
      await m.query(
        `DELETE FROM announcement_views WHERE customer_id = $2
            AND announcement_id IN (SELECT announcement_id FROM announcement_views WHERE customer_id = $1)`,
        [target.id, source.id],
      );
      await m.query(
        `DELETE FROM article_views WHERE customer_id = $2
            AND article_id IN (SELECT article_id FROM article_views WHERE customer_id = $1)`,
        [target.id, source.id],
      );
      // Ikkala kartaga bitta xabarnoma ketgan bo'lsa — unikal kalit
      // (tarqatma × mijoz) to'qnashmasin: ikkinchi kartaning nusxasi tashlanadi.
      await m.query(
        `DELETE FROM promo_sms_deliveries d WHERE d.customer_id = $2
           AND EXISTS (SELECT 1 FROM promo_sms_deliveries t
                        WHERE t.customer_id = $1 AND t.campaign_id = d.campaign_id)`,
        [target.id, source.id],
      );
      // Bir martalik sovg'a ikkala kartada bo'lsa — ikkalasi ham qoladi
      // (mijoz uni olgan), faqat ikkinchisining kaliti bo'shatiladi: aks
      // holda unikal kalit (mijoz × kalit) to'qnashadi.
      await m.query(
        `UPDATE bonus_lots b SET dedupe_key = NULL WHERE b.customer_id = $2
           AND EXISTS (SELECT 1 FROM bonus_lots t
                        WHERE t.customer_id = $1 AND t.dedupe_key = b.dedupe_key)`,
        [target.id, source.id],
      );
      for (const table of CUSTOMER_REF_TABLES) {
        await m.query(
          `UPDATE ${table} SET customer_id = $1 WHERE customer_id = $2`,
          [target.id, source.id],
        );
      }
      // «Do'st tavsiyasi» — ustunlari boshqa nomda, umumiy ro'yxatga tushmaydi:
      // kutayotgan mukofot o'chgan kartada qolib ketardi. O'zini o'zi taklif
      // qilgan bo'lib qolgan (ikkala karta bir odam) ochiq taklif o'chiriladi.
      await m.query(
        `UPDATE referrals SET referrer_id = $1 WHERE referrer_id = $2`,
        [target.id, source.id],
      );
      await m.query(
        `UPDATE referrals SET friend_customer_id = $1 WHERE friend_customer_id = $2`,
        [target.id, source.id],
      );
      await m.query(
        `DELETE FROM referrals WHERE referrer_id = $1 AND friend_customer_id = $1
            AND status <> 'rewarded'`,
        [target.id],
      );
      // Bo'sh maydonlar — o'chadigan kartadan.
      const sameKey = (a: string | null, b: string | null) =>
        !!a && !!b && a.replace(/\D/g, '').slice(-9) === b.replace(/\D/g, '').slice(-9);
      if (!target.phoneNumber2) {
        const extra = [source.phoneNumber, source.phoneNumber2].find(
          (p) => p && !sameKey(p, target.phoneNumber),
        );
        if (extra) target.phoneNumber2 = extra;
      }
      if (target.nameUnknown && !source.nameUnknown) {
        target.fullName = source.fullName;
        target.nameUnknown = false;
      }
      if (!target.address && source.address) {
        target.address = source.address;
        target.addressDetails = target.addressDetails ?? source.addressDetails;
      }
      if (target.locationLat == null && source.locationLat != null) {
        target.locationLat = source.locationLat;
        target.locationLng = source.locationLng;
        target.locationSource = source.locationSource;
      }
      target.campaignId = campaignId;
      if (!target.sourceAskedAt && source.sourceAskedAt) {
        target.source = source.source;
        target.sourceNote = source.sourceNote;
        target.sourceAskedAt = source.sourceAskedAt;
      }
      const chat = target.telegramChatId ? null : source.telegramChatId;
      await repo.delete({ id: source.id, companyId });
      // Do'stlariga tarqatgan havolasi ishlayversin (kod korxonada yagona —
      // shuning uchun eski karta o'chgandan keyin).
      target.referralCode = target.referralCode ?? source.referralCode;
      if (chat) {
        target.telegramChatId = chat;
        target.telegramUsername = source.telegramUsername;
        target.telegramLinkedPhone = source.telegramLinkedPhone;
      }
      target.isBlacklisted = target.isBlacklisted || source.isBlacklisted;
      // Qarz qaytarish muddati — ikkalasidan ERTAROG'I (qarz qayta
      // hisoblanadi, muddat esa qo'lda kelishilgan — yo'qolmasin).
      if (source.debtDueAt && (!target.debtDueAt || source.debtDueAt < target.debtDueAt)) {
        target.debtDueAt = source.debtDueAt;
      }
      const saved = await repo.save(target);
      return { saved, before };
    });
    await this.paymentsService.syncCustomerDebt(targetId);
    await this.domainAudit.record({
      entityType: DomainAuditEntityType.CUSTOMER,
      entityId: targetId,
      action: DomainAuditAction.UPDATE,
      note: 'merge',
      snapshot: {
        before: merged.before,
        after: this.customerSnapshot(merged.saved),
        mergedFromId: sourceId,
        by: userId,
      },
    });
    return this.findOneForCard(targetId);
  }

  /**
   * Mijoz ismsiz (faqat raqam bilan) ochildi: ekranlar «Ismi noma'lum» deydi,
   * keyingi suhbatda ism so'raladi. Tanish ismli mijozga tegmaydi.
   */
  async markNameUnknown(phoneNumber: string) {
    const companyId = this.tenantService.requireCompanyId();
    await this.customerRepo.update(
      { companyId, phoneNumber, fullName: phoneNumber },
      { nameUnknown: true },
    );
  }

  /** «Qayerdan bildi» haqiqatan so'raldi — hisobot bu manbaga ishonadi. */
  async markSourceAsked(id: string) {
    const companyId = this.tenantService.requireCompanyId();
    await this.customerRepo.update(
      { id, companyId },
      { sourceAskedAt: new Date() },
    );
  }

  async checkPhoneAvailability(phoneNumber: string, excludeId?: string) {
    const companyId = this.tenantService.requireCompanyId();
    const existing = await this.customerRepo.findOne({
      where: { companyId, phoneNumber },
      select: [
        'id',
        'fullName',
        'phoneNumber',
        'phoneNumber2',
        'address',
        'addressDetails',
        'locationLat',
        'locationLng',
        'locationSource',
        'segment',
        'source',
        'sourceNote',
        'isActive',
        'isBlacklisted',
        'nameUnknown',
        'smsOptOut',
        'promoSmsConsentAt',
      ],
    });

    if (!existing || (excludeId && existing.id === excludeId)) {
      return { available: true as const };
    }

    return {
      available: false as const,
      inactive: !existing.isActive,
      customer: {
        id: existing.id,
        fullName: existing.fullName,
        phoneNumber: existing.phoneNumber,
        phoneNumber2: existing.phoneNumber2,
        address: existing.address,
        addressDetails: existing.addressDetails,
        locationLat: existing.locationLat,
        locationLng: existing.locationLng,
        locationSource: existing.locationSource,
        segment: existing.segment,
        source: existing.source,
        sourceNote: existing.sourceNote,
        isActive: existing.isActive,
        isBlacklisted: existing.isBlacklisted,
        nameUnknown: existing.nameUnknown,
        // Buyurtma formasi: rozi yoki voz kechgan mijozdan aksiya SMS'i so'ralmaydi.
        smsOptOut: existing.smsOptOut,
        promoSmsConsentAt: existing.promoSmsConsentAt,
      },
      openOrders: await this.openOrdersOf(existing.id, companyId),
      perks: await customerPerks(
        this.customerRepo.manager,
        companyId,
        existing.id,
      ),
    };
  }

  /**
   * Ikkinchi buyurtma bexosdan ochilmasin: qo'ng'iroq qilgan mijozning hali
   * qaytarib berilmagan buyurtmalari (yangisi birinchi).
   */
  private async openOrdersOf(customerId: string, companyId: string) {
    const orders = await this.orderRepo.find({
      where: {
        companyId,
        customerId,
        status: Not(In(CLOSED_ORDER_STATUSES)),
        deliveredAt: IsNull(),
      },
      relations: ['items'],
      select: {
        id: true,
        orderNumber: true,
        status: true,
        expectedItems: true,
        // `take` + `relations` da saralash ustuni tanlanmasa so'rov yiqiladi.
        createdAt: true,
        items: { id: true, itemStatus: true },
      },
      order: { createdAt: 'DESC' },
      take: 3,
    });
    return orders.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      status: o.status,
      itemCount: o.items.filter((i) => !isTerminalItemStatus(i.itemStatus))
        .length,
      expectedItems: o.expectedItems,
    }));
  }

  async create(dto: CreateCustomerDto, actorUserId?: string | null) {
    const companyId = this.tenantService.requireCompanyId();
    this.assertSourceNote(dto.source, dto.sourceNote);

    const exists = await this.customerRepo.findOne({
      where: { companyId, phoneNumber: dto.phoneNumber },
    });
    if (exists) {
      if (!exists.isActive) {
        throw new ConflictException(
          'Bu telefon raqam nofaol mijozda saqlangan — avval uni faollashtiring',
        );
      }
      throw new ConflictException('Bu telefon raqamli mijoz mavjud');
    }

    const customer = this.customerRepo.create({
      fullName: dto.fullName,
      phoneNumber: dto.phoneNumber,
      phoneNumber2: this.normalizeOptionalPhone(dto.phoneNumber2),
      address: dto.address ?? null,
      addressDetails: dto.addressDetails?.trim() || null,
      segment: dto.segment ?? null,
      source: dto.source,
      sourceNote: this.normalizeSourceNote(dto.source, dto.sourceNote),
      isBlacklisted: dto.isBlacklisted ?? false,
      companyId,
      locationLat: dto.locationLat?.toString() ?? null,
      locationLng: dto.locationLng?.toString() ?? null,
      locationSource:
        dto.locationLat != null && dto.locationLng != null
          ? asPinSource(dto.locationSource)
          : null,
    });
    const saved = await this.customerRepo.save(customer);
    await this.recordLocationIfPresent(
      saved,
      CustomerLocationSource.ERP,
      actorUserId ?? null,
    );
    await this.domainAudit.record({
      entityType: DomainAuditEntityType.CUSTOMER,
      entityId: saved.id,
      action: DomainAuditAction.CREATE,
      snapshot: { after: this.customerSnapshot(saved) },
    });
    return saved;
  }

  async update(
    id: string,
    dto: UpdateCustomerDto,
    actorUserId?: string | null,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const customer = await this.customerRepo.findOne({
      where: { id, companyId },
    });
    if (!customer) {
      throw new NotFoundException('Mijoz topilmadi');
    }

    if (dto.phoneNumber && dto.phoneNumber !== customer.phoneNumber) {
      const exists = await this.customerRepo.findOne({
        where: { companyId, phoneNumber: dto.phoneNumber },
      });
      if (exists && exists.id !== id) {
        throw new ConflictException('Bu telefon raqamli mijoz mavjud');
      }
    }

    const nextSource = dto.source ?? customer.source;
    const rawSourceNote =
      dto.sourceNote !== undefined ? dto.sourceNote : customer.sourceNote;
    this.assertSourceNote(nextSource, rawSourceNote ?? undefined);

    const before = this.customerSnapshot(customer);
    const prevLat = customer.locationLat;
    const prevLng = customer.locationLng;
    const prevSource = customer.locationSource;

    if (dto.fullName !== undefined) {
      // Ism O'ZGARDI — «ismi noma'lum» belgisi tushadi. Forma boshqa maydon
      // uchun saqlanganda ism (raqam) qayta yuboriladi — u belgini olmaydi.
      if (dto.fullName.trim() !== customer.fullName.trim()) {
        customer.nameUnknown = false;
      }
      customer.fullName = dto.fullName;
    }
    if (dto.phoneNumber !== undefined) {
      // Reklama roziligi RAQAMGA tegishli — asosiy raqam almashsa tushadi.
      if (
        dto.phoneNumber.replace(/\D/g, '').slice(-9) !==
        (customer.phoneNumber ?? '').replace(/\D/g, '').slice(-9)
      ) {
        Object.assign(customer, PROMO_SMS_CONSENT_CLEARED);
      }
      customer.phoneNumber = dto.phoneNumber;
    }
    if (dto.phoneNumber2 !== undefined) {
      customer.phoneNumber2 = this.normalizeOptionalPhone(
        dto.phoneNumber2 ?? undefined,
      );
    }
    if (dto.address !== undefined) customer.address = dto.address;
    if (dto.addressDetails !== undefined) {
      customer.addressDetails = dto.addressDetails?.trim() || null;
    }
    if (dto.segment !== undefined) customer.segment = dto.segment;
    if (dto.source !== undefined) customer.source = dto.source;
    if (dto.source !== undefined || dto.sourceNote !== undefined) {
      customer.sourceNote = this.normalizeSourceNote(nextSource, rawSourceNote);
    }
    if (dto.locationLat !== undefined) {
      customer.locationLat = dto.locationLat?.toString() ?? null;
    }
    if (dto.locationLng !== undefined) {
      customer.locationLng = dto.locationLng?.toString() ?? null;
    }
    // Kartani ofis xodimi saqladi. Nuqta KO'CHGAN bo'lsa — ofis taxmini
    // (qidiruv / xarita), uni kim belgilagani ham tozalanadi; joyida qolgan
    // bo'lsa — haydovchi yoki mijoz qo'ygan aniq joy o'zgarmaydi.
    if (dto.locationLat !== undefined || dto.locationLng !== undefined) {
      const pin = { prevLat, prevLng, lat: customer.locationLat, lng: customer.locationLng };
      if (pinMoved(pin)) customer.locationUnverifiedById = null;
      customer.locationSource = staffPinSource({
        prevLat,
        prevLng,
        prevSource,
        lat: customer.locationLat,
        lng: customer.locationLng,
        requested: dto.locationSource,
      });
    }

    const saved = await this.customerRepo.save(customer);
    await this.recordLocationIfChanged(
      saved,
      prevLat,
      prevLng,
      CustomerLocationSource.ERP,
      actorUserId ?? null,
    );
    await this.domainAudit.record({
      entityType: DomainAuditEntityType.CUSTOMER,
      entityId: saved.id,
      action: DomainAuditAction.UPDATE,
      snapshot: { before, after: this.customerSnapshot(saved) },
    });
    return saved;
  }

  /**
   * Haydovchi mijoz kartasidagi nuqtani faqat O'ZIGA tayinlangan ochiq
   * buyurtmasi bo'lgan mijozda o'zgartiradi (eshik oldida nuqta yo'q
   * bo'lganda). Ilgari istalgan haydovchi istalgan mijoz nuqtasini
   * ko'chira olardi — tashrif tekshiruvi aynan shu nuqta bilan ishlaydi.
   */
  async assertDriverCanPin(customerId: string, driverId: string) {
    const companyId = this.tenantService.requireCompanyId();
    const open = await this.orderRepo
      .createQueryBuilder('o')
      .where('o.companyId = :companyId', { companyId })
      .andWhere('o.customerId = :customerId', { customerId })
      .andWhere('o.status NOT IN (:...closed)', {
        closed: [OrderLifecycleStatus.COMPLETED, OrderLifecycleStatus.CANCELLED],
      })
      .andWhere(
        new Brackets((b) =>
          b
            .where('o.driverId = :driverId', { driverId })
            .orWhere('o.deliveryDriverId = :driverId', { driverId }),
        ),
      )
      .getExists();
    if (!open) {
      throw new ForbiddenException(
        'Bu mijozda sizga tayinlangan ochiq buyurtma yo‘q',
      );
    }
    // Aniq joyni mijoz eshigidagi haydovchi biladi — u har qanday nuqtani
    // (operator taxminini ham) tuzata oladi. Faqat o'ziga tayinlangan OCHIQ
    // buyurtma bo'lsa; eski nuqta jurnalda qoladi.
  }

  async updateLocation(
    id: string,
    dto: {
      address?: string;
      addressDetails?: string;
      locationLat?: number;
      locationLng?: number;
      locationSource?: string | null;
    },
    actorUserId?: string | null,
    /** Maydon xodimi qo'ydi — nuqta TASDIQLANMAGAN (tashrifda dalil emas). */
    opts: { unverified?: boolean } = {},
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const customer = await this.customerRepo.findOne({
      where: { id, companyId },
    });
    if (!customer) throw new NotFoundException('Mijoz topilmadi');

    const before = this.customerSnapshot(customer);
    const prevLat = customer.locationLat;
    const prevLng = customer.locationLng;
    const prevSource = customer.locationSource;

    if (dto.address !== undefined) customer.address = dto.address || null;
    if (dto.addressDetails !== undefined) {
      customer.addressDetails = dto.addressDetails?.trim() || null;
    }
    if (dto.locationLat !== undefined)
      customer.locationLat = dto.locationLat?.toString() ?? null;
    if (dto.locationLng !== undefined)
      customer.locationLng = dto.locationLng?.toString() ?? null;
    if (dto.locationLat !== undefined || dto.locationLng !== undefined) {
      const moved = pinMoved({
        prevLat,
        prevLng,
        lat: customer.locationLat,
        lng: customer.locationLng,
      });
      // Haydovchi belgiladi — kim ekani yoziladi (shu buyurtmada isbot emas).
      // Ofis ko'chirsa — tozalanadi; joyida qoldirsa — tegilmaydi.
      if (opts.unverified) customer.locationUnverifiedById = actorUserId ?? null;
      else if (moved) customer.locationUnverifiedById = null;
      const pin = {
        prevLat,
        prevLng,
        prevSource,
        lat: customer.locationLat,
        lng: customer.locationLng,
        requested: dto.locationSource,
      };
      customer.locationSource =
        customer.locationLat == null || customer.locationLng == null
          ? null
          : opts.unverified
            ? 'field'
            : staffPinSource(pin);
    }
    const saved = await this.customerRepo.save(customer);

    await this.recordLocationIfChanged(
      saved,
      prevLat,
      prevLng,
      CustomerLocationSource.ERP,
      actorUserId ?? null,
    );
    await this.domainAudit.record({
      entityType: DomainAuditEntityType.CUSTOMER,
      entityId: saved.id,
      action: DomainAuditAction.UPDATE,
      note: 'location',
      snapshot: { before, after: this.customerSnapshot(saved) },
    });
    return saved;
  }

  /** Lokatsiya bor bo‘lsa — tarixga yozadi (create). */
  private async recordLocationIfPresent(
    customer: Customer,
    source: CustomerLocationSource,
    actorUserId: string | null,
  ): Promise<void> {
    if (!customer.locationLat || !customer.locationLng) return;
    await this.locationAuditRepo.save(
      this.locationAuditRepo.create({
        companyId: customer.companyId,
        customerId: customer.id,
        locationLat: customer.locationLat,
        locationLng: customer.locationLng,
        source,
        actorUserId,
      }),
    );
  }

  /** Koordinata o‘zgarganda (va ikkalasi ham bo‘lsa) tarixga yozadi. */
  private async recordLocationIfChanged(
    customer: Customer,
    prevLat: string | null,
    prevLng: string | null,
    source: CustomerLocationSource,
    actorUserId: string | null,
  ): Promise<void> {
    if (!customer.locationLat || !customer.locationLng) return;
    if (
      customer.locationLat === prevLat &&
      customer.locationLng === prevLng
    ) {
      return;
    }
    await this.locationAuditRepo.save(
      this.locationAuditRepo.create({
        companyId: customer.companyId,
        customerId: customer.id,
        locationLat: customer.locationLat,
        locationLng: customer.locationLng,
        source,
        actorUserId,
      }),
    );
  }

  async setActive(id: string, isActive: boolean, actorUserId?: string | null) {
    const companyId = this.tenantService.requireCompanyId();
    const customer = await this.customerRepo.findOne({
      where: { id, companyId },
    });
    if (!customer) {
      throw new NotFoundException('Mijoz topilmadi');
    }
    if (customer.isActive === isActive) {
      return customer;
    }

    const before = this.customerSnapshot(customer);
    customer.isActive = isActive;
    const saved = await this.customerRepo.save(customer);
    await this.domainAudit.record({
      entityType: DomainAuditEntityType.CUSTOMER,
      entityId: saved.id,
      action: DomainAuditAction.UPDATE,
      note: isActive ? 'customer_activated' : 'customer_deactivated',
      snapshot: {
        before,
        after: this.customerSnapshot(saved),
      },
    });
    return saved;
  }

  async setBlacklisted(
    id: string,
    isBlacklisted: boolean,
    actorUserId?: string | null,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const customer = await this.customerRepo.findOne({
      where: { id, companyId },
    });
    if (!customer) {
      throw new NotFoundException('Mijoz topilmadi');
    }
    if (customer.isBlacklisted === isBlacklisted) {
      return customer;
    }

    const before = this.customerSnapshot(customer);
    customer.isBlacklisted = isBlacklisted;
    const saved = await this.customerRepo.save(customer);
    await this.domainAudit.record({
      entityType: DomainAuditEntityType.CUSTOMER,
      entityId: saved.id,
      action: DomainAuditAction.UPDATE,
      note: isBlacklisted ? 'customer_blacklisted' : 'customer_unblacklisted',
      snapshot: {
        before,
        after: this.customerSnapshot(saved),
      },
    });
    return saved;
  }

  /** Eskiz shartnomasi 2.6: voz kechgan mijozga SMS to'xtaydi; iz jurnalda. */
  async setSmsOptOut(id: string, smsOptOut: boolean) {
    const companyId = this.tenantService.requireCompanyId();
    const customer = await this.customerRepo.findOne({
      where: { id, companyId },
    });
    if (!customer) {
      throw new NotFoundException('Mijoz topilmadi');
    }
    if (customer.smsOptOut === smsOptOut) return customer;
    const before = this.customerSnapshot(customer);
    customer.smsOptOut = smsOptOut;
    // Voz kechish reklama roziligini ham oladi; qaytarish rozilikni tiklamaydi.
    if (smsOptOut) Object.assign(customer, PROMO_SMS_CONSENT_CLEARED);
    const saved = await this.customerRepo.save(customer);
    await this.domainAudit.record({
      entityType: DomainAuditEntityType.CUSTOMER,
      entityId: saved.id,
      action: DomainAuditAction.UPDATE,
      note: smsOptOut ? 'customer_sms_opt_out' : 'customer_sms_opt_in',
      snapshot: { before, after: this.customerSnapshot(saved) },
    });
    return saved;
  }

  /**
   * Aksiya SMS'iga rozilik — xodim mijoz AYTGANINI yozadi (kim yozgani
   * saqlanadi). Ommaviy belgilash YO'Q — faqat bitta karta. Voz kechgan
   * mijozga rozilik qo'yilmaydi: avval «SMS yuborishni qaytarish».
   */
  async setPromoSmsConsent(id: string, consent: boolean, userId: string) {
    const companyId = this.tenantService.requireCompanyId();
    const customer = await this.customerRepo.findOne({
      where: { id, companyId },
    });
    if (!customer) {
      throw new NotFoundException('Mijoz topilmadi');
    }
    if (consent && customer.smsOptOut) {
      throw new BadRequestException(
        'Mijoz SMS olishdan voz kechgan — avval «SMS yuborishni qaytarish»',
      );
    }
    if (Boolean(customer.promoSmsConsentAt) === consent) return customer;
    const before = this.customerSnapshot(customer);
    if (consent) {
      customer.promoSmsConsentAt = new Date();
      customer.promoSmsConsentSource = 'staff';
      customer.promoSmsConsentById = userId;
    } else {
      Object.assign(customer, PROMO_SMS_CONSENT_CLEARED);
    }
    const saved = await this.customerRepo.save(customer);
    await this.domainAudit.record({
      entityType: DomainAuditEntityType.CUSTOMER,
      entityId: saved.id,
      action: DomainAuditAction.UPDATE,
      note: consent ? 'customer_promo_sms_consent' : 'customer_promo_sms_revoked',
      snapshot: { before, after: this.customerSnapshot(saved) },
    });
    return saved;
  }

  async remove(id: string) {
    const companyId = this.tenantService.requireCompanyId();
    const customer = await this.customerRepo.findOne({
      where: { id, companyId },
    });
    if (!customer) {
      throw new NotFoundException('Mijoz topilmadi');
    }
    const orderCount = await this.customerRepo.manager.count(Order, {
      where: { customerId: id, companyId: customer.companyId },
    });
    if (orderCount > 0) {
      throw new BadRequestException(
        "Buyurtmalari bor mijozni o'chirib bo'lmaydi",
      );
    }
    if (Number(customer.debtBalance) > 0) {
      throw new BadRequestException(
        "Qarzi qolgan mijozni o'chirib bo'lmaydi",
      );
    }
    const snapshot = this.customerSnapshot(customer);
    await this.customerRepo.remove(customer);
    await this.domainAudit.record({
      entityType: DomainAuditEntityType.CUSTOMER,
      entityId: id,
      action: DomainAuditAction.DELETE,
      snapshot: { before: snapshot },
    });
    return { success: true };
  }

  private normalizeOptionalPhone(value?: string | null): string | null {
    const trimmed = value?.trim();
    return trimmed ? trimmed : null;
  }

  private normalizeSourceNote(
    source: CustomerSource,
    sourceNote?: string | null,
  ): string | null {
    const trimmed = sourceNote?.trim();
    if (source === CustomerSource.MANUAL) {
      return trimmed ?? null;
    }
    return trimmed ? trimmed : null;
  }

  private assertSourceNote(source: CustomerSource, sourceNote?: string | null) {
    if (source === CustomerSource.MANUAL && !sourceNote?.trim()) {
      throw new BadRequestException(
        "Qo'lda manba tanlanganda izoh kiritilishi shart",
      );
    }
  }
}
