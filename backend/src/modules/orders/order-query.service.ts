import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  In,
  Repository,
  Brackets,
  SelectQueryBuilder,
} from 'typeorm';
import {
  UserRole,
  OrderLifecycleStatus,
  OrderType,
  OrderIntakeReason,
  PaymentStatus,
  PaymentMethod,
  PaymentType,
  WorkLogRole,
  WorkLogStatus,
  OrderLogisticsMode,
  OrderFulfillmentMode,
  ExpenseStatus,
} from '../../common/enums';
import { TenantContext } from '../../common/context/tenant.context';
import { getNextItemStatusForRole } from '../../common/utils/item-status.util';
import { AuthUser } from '../../common/interfaces/auth.interface';
import { OrderActivityLogService } from '../../common/services/order-activity-log.service';
import { TenantService } from '../../common/services/tenant.service';
import { CompanyPermissionsService } from '../../common/services/company-permissions.service';
import { CompanyTimingsService } from '../../common/services/company-timings.service';
import { OrderPromiseService } from '../../common/services/order-promise.service';
import { COMPANY_TIMINGS } from '../../common/settings/timing-rules';
import { COMPANY_ACTIONS } from '../../common/permissions/action-permissions';
import {
  buildPaginatedResult,
  resolvePagination,
} from '../../common/dto/pagination.dto';
import { applyListSort } from '../../common/utils/list-sort.util';
import { resolveDateRange } from '../../common/utils/date-range.util';
import { elapsedMinutesSince } from '../../common/utils/stage-timing.util';
import { DateRangePeriod } from '../../common/dto/date-range-query.dto';
import {
  OrdersListQueryDto,
  OperatorReadyQueryDto,
  WarehouseQueryDto,
  IntakeQueryDto,
} from './dto/orders-list-query.dto';
import { WorkQueueQueryDto } from './dto/work-queue-query.dto';
import { DriverTasksQueryDto } from './dto/driver-tasks-query.dto';
import { Customer } from '../../entities/customer.entity';
import { OrderItem } from '../../entities/order-item.entity';
import { OrderItemWasher } from '../../entities/order-item-washer.entity';
import { OrderItemPackager } from '../../entities/order-item-packager.entity';
import { OrderItemWorkLog } from '../../entities/order-item-work-log.entity';
import { Order } from '../../entities/order.entity';
import { Expense } from '../../entities/expense.entity';
import {
  PayrollAdjustment,
  PayrollAdjustmentType,
} from '../../entities/payroll-adjustment.entity';
import { Payment } from '../../entities/payment.entity';
import { Service } from '../../entities/service.entity';
import { User } from '../../entities/user.entity';
import {
  buildStageTiming,
  resolveDriverCompletedDuration,
  resolveDriverStageStart,
  resolveWorkItemCompletedDuration,
  resolveWorkItemStageStart,
  resolveItemProcessDuration,
  resolveDriverStageDurationKind,
} from '../../common/utils/stage-timing.util';
import {
  applyQueueRankOrder,
  queueRankSql,
} from '../../common/utils/order-queue-rank.util';
import { OrderSupportService } from './order-support.service';
import { OrderOnSiteService } from './order-on-site.service';

/**
 * Buyurtma bo'yicha O'QISH: ro'yxatlar, navbatlar, hisoblar, tafsilotlar.
 *
 * Yozuv oqimlaridan ATAYLAB ajratilgan. Bu yerdagi kod hech narsani
 * o'zgartirmaydi — u faqat so'rov quradi va sanaydi. Aralashib turganda
 * «bu metod yozadimi yoki yo'qmi» degan savol har safar faylni o'qishni
 * talab qilardi; endi javob fayl nomidan ko'rinadi.
 */
@Injectable()
export class OrderQueryService {
  constructor(
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(OrderItem)
    private readonly itemRepo: Repository<OrderItem>,
    @InjectRepository(OrderItemWasher)
    private readonly itemWasherRepo: Repository<OrderItemWasher>,
    @InjectRepository(OrderItemPackager)
    private readonly itemPackagerRepo: Repository<OrderItemPackager>,
    @InjectRepository(OrderItemWorkLog)
    private readonly workLogRepo: Repository<OrderItemWorkLog>,
    @InjectRepository(Customer)
    private readonly customerRepo: Repository<Customer>,
    @InjectRepository(Service)
    private readonly serviceRepo: Repository<Service>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly tenantService: TenantService,
    private readonly companyPermissions: CompanyPermissionsService,
    private readonly companyTimings: CompanyTimingsService,
    private readonly orderPromise: OrderPromiseService,
    private readonly activityLogService: OrderActivityLogService,
    private readonly dataSource: DataSource,
    private readonly support: OrderSupportService,
    // Haydovchi ro'yxatida `phase=on_site` shu servisga o'tadi.
    private readonly onSite: OrderOnSiteService,
  ) {}

  async loadWashCounts(
    companyId: string,
    itemIds: string[],
  ): Promise<Map<string, { washCount: number; rewashCount: number }>> {
    const map = new Map<string, { washCount: number; rewashCount: number }>();
    if (!itemIds.length) return map;
    // Bitta yuvishni bir nechta yuvuvchi bajarishi mumkin (har biriga alohida
    // yozuv). Shu bois yozuvlar sonini emas, ALOHIDA hodisalarni (yuvilgan/qaytgan
    // vaqt bo'yicha) sanaymiz — bir yuvish = bitta washCount, bir qaytish = bitta
    // rewashCount.
    const rows = await this.workLogRepo
      .createQueryBuilder('log')
      .select('log.orderItemId', 'itemId')
      .addSelect('COUNT(DISTINCT log.completed_at)', 'washCount')
      .addSelect('COUNT(DISTINCT log.returned_at)', 'rewashCount')
      .where('log.companyId = :companyId', { companyId })
      .andWhere('log.orderItemId IN (:...itemIds)', { itemIds })
      .andWhere('log.role IN (:...roles)', {
        roles: [WorkLogRole.WASHER, WorkLogRole.ON_SITE_WASHER],
      })
      .groupBy('log.orderItemId')
      .getRawMany<{ itemId: string; washCount: string; rewashCount: string }>();
    for (const r of rows) {
      map.set(r.itemId, {
        washCount: Number(r.washCount) || 0,
        rewashCount: Number(r.rewashCount) || 0,
      });
    }
    return map;
  }

  /** Birga yakunlangan ish jurnal yozuvlari (frontend seans kaliti bilan bir xil). */

  /** Birga yakunlangan ish jurnal yozuvlari (frontend seans kaliti bilan bir xil). */
  workLogSessionKey(log: {
    orderItemId: string;
    role: WorkLogRole;
    status: WorkLogStatus;
    completedAt: Date;
  }): string {
    const ms = log.completedAt.getTime();
    const minute = Number.isFinite(ms) ? Math.floor(ms / 60_000) : 0;
    return `${log.orderItemId}|${log.role}|${log.status}|${minute}`;
  }

  /**
   * Ish jurnalidagi bir seansdagi barcha ishchilar (ulush bilan).
   * "Bajarilgan" kartasida jamoa ko'rinishi uchun.
   */

  /**
   * Ish jurnalidagi bir seansdagi barcha ishchilar (ulush bilan).
   * "Bajarilgan" kartasida jamoa ko'rinishi uchun.
   */
  async loadWorkLogSessionTeams(
    companyId: string,
    logs: OrderItemWorkLog[],
    role: WorkLogRole,
  ): Promise<
    Map<
      string,
      {
        workerId: string;
        workerName: string;
        share: string;
        isLead: boolean;
      }[]
    >
  > {
    const map = new Map<
      string,
      {
        workerId: string;
        workerName: string;
        share: string;
        isLead: boolean;
      }[]
    >();
    const itemIds = [...new Set(logs.map((l) => l.orderItemId))];
    if (!itemIds.length) return map;

    const siblingRows = await this.workLogRepo.find({
      where: { companyId, orderItemId: In(itemIds), role },
      relations: ['worker'],
    });

    for (const row of siblingRows) {
      const key = this.workLogSessionKey(row);
      const list = map.get(key) ?? [];
      list.push({
        workerId: row.workerId,
        workerName: row.worker?.fullName ?? '',
        share: row.share,
        isLead: false,
      });
      map.set(key, list);
    }

    for (const members of map.values()) {
      members.sort((a, b) => Number(b.share) - Number(a.share));
      if (members[0]) members[0].isLead = true;
    }

    return map;
  }

  /**
   * Buyumning to'liq qayta yuvish tarixi — har bir qaytish uchun sabab, kim
   * qaytargani (rol + ism) va vaqti. Kartadagi "Qayta yuvish tarixi" modali uchun.
   * Bir qaytishda bir nechta ish yozuvi (yuvuvchi/qadoqlovchi) bo'lgani sabab
   * `returnedAt` bo'yicha yagona hodisaga birlashtiriladi.
   */

  /**
   * Buyumning to'liq qayta yuvish tarixi — har bir qaytish uchun sabab, kim
   * qaytargani (rol + ism) va vaqti. Kartadagi "Qayta yuvish tarixi" modali uchun.
   * Bir qaytishda bir nechta ish yozuvi (yuvuvchi/qadoqlovchi) bo'lgani sabab
   * `returnedAt` bo'yicha yagona hodisaga birlashtiriladi.
   */
  async getItemRewashHistory(itemId: string, _user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const rows = await this.workLogRepo.find({
      where: {
        orderItemId: itemId,
        companyId,
        role: In([WorkLogRole.WASHER, WorkLogRole.ON_SITE_WASHER]),
        status: WorkLogStatus.RETURNED,
      },
      relations: ['worker', 'returnedBy'],
      order: { returnedAt: 'DESC' },
    });

    // Bir qaytishda bir nechta yuvuvchi yozuvi bo'lishi mumkin — `returnedAt`
    // bo'yicha guruhlaymiz va o'sha urinishni yuvgan barcha yuvuvchilarni yig'amiz.
    type Event = {
      returnedAt: Date | null;
      washedAt: Date | null;
      rewashReason: string | null;
      rewashCategory: string | null;
      rewashExtraCategories: string[];
      returnedByRole: string | null;
      returnedByName: string | null;
      washers: string[];
    };
    const groups = new Map<string, Event>();
    for (const r of rows) {
      const key = r.returnedAt ? r.returnedAt.toISOString() : `id-${r.id}`;
      let g = groups.get(key);
      if (!g) {
        g = {
          returnedAt: r.returnedAt,
          washedAt: r.completedAt,
          rewashReason: r.rewashReason,
          rewashCategory: r.rewashCategory,
          rewashExtraCategories: r.rewashExtraCategories ?? [],
          returnedByRole: r.returnedByRole,
          returnedByName: r.returnedBy?.fullName ?? null,
          washers: [],
        };
        groups.set(key, g);
      }
      const name = r.worker?.fullName;
      if (name && !g.washers.includes(name)) g.washers.push(name);
    }
    return [...groups.values()];
  }

  /**
   * Buyumning to'liq ma'lumoti — barcha maydonlar, yuvuvchi/qadoqlovchilar,
   * yuvish/qadoqlash urinishlari (ish jurnali), qayta yuvish tarixi va buyum
   * amallar tarixi (timeline). Faqat admin ko'radi (controller cheklaydi).
   */

  /**
   * Buyumning to'liq ma'lumoti — barcha maydonlar, yuvuvchi/qadoqlovchilar,
   * yuvish/qadoqlash urinishlari (ish jurnali), qayta yuvish tarixi va buyum
   * amallar tarixi (timeline). Faqat admin ko'radi (controller cheklaydi).
   */

  /**
   * Yo'qolgan buyum bo'yicha MOLIYAVIY YECHIM.
   *
   * Ikki mustaqil qaror: mijozga tovon to'landimi va xodimga javobgarlik
   * yuklandimi. Ular ATAYLAB avtomatik emas — summa mijoz bilan kelishiladi,
   * aybdor esa darrov ma'lum bo'lmaydi. Shuning uchun tizim ularni
   * MAJBURLAMAYDI, faqat holatini ko'rsatib turadi.
   *
   * `netLoss` — korxonaning sof zarari: mijozga to'lagan minus xodimdan
   * undirgan. Aynan shu raqam hisobotda kerak.
   */
  private async loadLossResolution(companyId: string, itemId: string) {
    const [compensation, penalty] = await Promise.all([
      this.dataSource
        .createQueryBuilder(Expense, 'e')
        .select('COALESCE(SUM(CAST(e.amount AS DECIMAL)), 0)', 'total')
        .where('e.company_id = :companyId', { companyId })
        .andWhere('e.order_item_id = :itemId', { itemId })
        .andWhere('e.status != :rejected', {
          rejected: ExpenseStatus.REJECTED,
        })
        .getRawOne<{ total: string }>(),
      this.dataSource
        .createQueryBuilder(PayrollAdjustment, 'a')
        .select('COALESCE(SUM(CAST(a.amount AS DECIMAL)), 0)', 'total')
        .where('a.company_id = :companyId', { companyId })
        .andWhere('a.order_item_id = :itemId', { itemId })
        .andWhere('a.type = :penalty', {
          penalty: PayrollAdjustmentType.PENALTY,
        })
        .getRawOne<{ total: string }>(),
    ]);

    const compensated = Number(compensation?.total ?? 0);
    const charged = Number(penalty?.total ?? 0);
    return {
      compensatedAmount: compensated.toFixed(2),
      penaltyAmount: charged.toFixed(2),
      netLoss: (compensated - charged).toFixed(2),
      /** Ikkala qaror ham qabul qilinmagan — e'tibor talab qiladi. */
      unresolved: compensated === 0 && charged === 0,
    };
  }

  async getItemDetail(itemId: string, _user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const item = await this.itemRepo.findOne({
      where: { id: itemId, companyId },
      relations: [
        'order',
        'order.customer',
        'service',
        'worker',
        'packager',
        'rewashRequestedBy',
      ],
    });
    if (!item) throw new NotFoundException('Buyum topilmadi');

    const [washerRows, packagerRows, workLogRows, counts, activityLogs] =
      await Promise.all([
        this.itemWasherRepo.find({
          where: { orderItemId: itemId, companyId, approved: true },
          relations: ['worker'],
        }),
        this.itemPackagerRepo.find({
          where: { orderItemId: itemId, companyId, approved: true },
          relations: ['worker'],
        }),
        this.workLogRepo.find({
          where: { orderItemId: itemId, companyId },
          relations: ['worker', 'returnedBy'],
          order: { completedAt: 'DESC' },
        }),
        this.loadWashCounts(companyId, [itemId]),
        this.activityLogService.findByItemId(itemId),
      ]);

    // Yo'qolgan buyum uchun MOLIYAVIY YECHIM holati: mijozga tovon
    // yozilganmi va xodimga jarima qo'yilganmi. Bularsiz yo'qotish
    // «belgilangan, lekin hal qilinmagan» bo'lib qolib ketardi va buni
    // hech kim kuzatmasdi.
    const resolution =
      item.itemStatus === OrderLifecycleStatus.LOST
        ? await this.loadLossResolution(companyId, itemId)
        : null;

    const mapShare = (rows: (OrderItemWasher | OrderItemPackager)[]) =>
      rows.map((r) => ({
        workerId: r.workerId,
        workerName: r.worker?.fullName ?? '',
        share: r.share,
        isLead: r.isLead,
      }));

    return {
      id: item.id,
      shortId: item.shortId,
      itemStatus: item.itemStatus,
      orderId: item.orderId,
      orderNumber: item.order?.orderNumber ?? null,
      orderStatus: item.order?.status ?? null,
      customerFullName: item.order?.customer?.fullName ?? '',
      customerPhone: item.order?.customer?.phoneNumber ?? null,
      serviceName: item.service?.name ?? '',
      unitType: item.service?.unitType ?? null,
      catalogUnitPrice: item.service?.pricePerUnit ?? null,
      servicePriceOverrides: item.order?.servicePriceOverrides ?? null,
      quantity: item.quantity,
      area: item.area,
      width: item.width,
      length: item.length,
      unitPrice: item.unitPrice,
      rackNumber: item.rackNumber,
      dryingLocation: item.dryingLocation,
      // Hozirgi jismoniy joy: qadoqlangan bo'lsa javon, keyin quritish, aks holda sexdagi joy.
      intakeLocation: item.order?.intakeLocation ?? null,
      isRewash: item.isRewash,
      rewashReason: item.rewashReason,
      rewashCategory: item.rewashCategory,
      rewashExtraCategories: item.rewashExtraCategories ?? [],
      rewashPhotos: item.rewashPhotos ?? [],
      rewashRequestedByName: item.rewashRequestedBy?.fullName ?? null,
      rewashRequestedByRole: item.rewashRequestedByRole ?? null,
      defectNote: item.defectNote,
      defectPhotos: item.defectPhotos ?? [],
      evidenceUrl: item.evidenceUrl,
      evidenceNote: item.evidenceNote,
      lostReason: item.lostReason,
      lostFromStatus: item.lostFromStatus,
      lostAt: item.lostAt,
      // `null` — buyum yo'qolmagan; aks holda tovon/jarima holati.
      lossResolution: resolution,
      washCount: counts.get(itemId)?.washCount ?? 0,
      rewashCount: counts.get(itemId)?.rewashCount ?? 0,
      queuedAt: item.queuedAt,
      washingStartedAt: item.washingStartedAt,
      washedAt: item.washedAt,
      packagingStartedAt: item.packagingStartedAt,
      packagedAt: item.packagedAt,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      workerName: item.worker?.fullName ?? null,
      packagerName: item.packager?.fullName ?? null,
      washers: mapShare(washerRows),
      packagers: mapShare(packagerRows),
      // Yuvish/qadoqlash urinishlari — har biri kim, holati (hisoblandi/qaytdi).
      workLog: workLogRows.map((l) => ({
        role: l.role,
        workerName: l.worker?.fullName ?? '',
        status: l.status,
        share: l.share,
        completedAt: l.completedAt,
        returnedAt: l.returnedAt,
        returnedByName: l.returnedBy?.fullName ?? null,
        returnedByRole: l.returnedByRole,
        rewashReason: l.rewashReason,
        rewashCategory: l.rewashCategory,
        rewashExtraCategories: l.rewashExtraCategories ?? [],
      })),
      activityLogs,
    };
  }

  async getFormData(user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();

    const services = await this.serviceRepo.find({
      where: { companyId, isActive: true },
      select: ['id', 'name', 'unitType', 'pricePerUnit'],
      order: { name: 'ASC' },
    });

    // Yuvuvchilar va qadoqlovchilar ro'yxati — yordamchi belgilash/tahrirlash UI uchun
    const [washers, packagers] = await Promise.all([
      this.userRepo.find({
        where: { companyId, role: UserRole.WASHER, isActive: true },
        select: ['id', 'fullName', 'phone'],
        order: { fullName: 'ASC' },
      }),
      this.userRepo.find({
        where: { companyId, role: UserRole.PACKAGER, isActive: true },
        select: ['id', 'fullName', 'phone'],
        order: { fullName: 'ASC' },
      }),
    ]);

    if (user.role === UserRole.DRIVER) {
      return {
        customers: [],
        services,
        drivers: [],
        washers: [],
        packagers: [],
        onSiteWashers: [],
      };
    }

    if (user.role === UserRole.WASHER || user.role === UserRole.PACKAGER) {
      return {
        customers: [],
        services,
        drivers: [],
        washers,
        packagers,
        onSiteWashers: [],
      };
    }

    if (user.role === UserRole.ON_SITE_WASHER) {
      const onSiteWashers = await this.userRepo.find({
        where: { companyId, role: UserRole.ON_SITE_WASHER, isActive: true },
        select: ['id', 'fullName', 'phone'],
        order: { fullName: 'ASC' },
      });
      return {
        customers: [],
        services,
        drivers: [],
        washers: [],
        packagers: [],
        onSiteWashers: onSiteWashers.filter((u) => u.id !== user.userId),
      };
    }

    if (
      user.role === UserRole.OPERATOR ||
      user.role === UserRole.COMPANY_ADMIN
    ) {
      const [customers, drivers, onSiteWashers] = await Promise.all([
        this.customerRepo.find({
          where: { companyId },
          select: ['id', 'fullName', 'phoneNumber', 'address'],
          order: { fullName: 'ASC' },
        }),
        this.userRepo.find({
          where: { companyId, role: UserRole.DRIVER, isActive: true },
          select: ['id', 'fullName', 'phone'],
          order: { fullName: 'ASC' },
        }),
        this.userRepo.find({
          where: { companyId, role: UserRole.ON_SITE_WASHER, isActive: true },
          select: ['id', 'fullName', 'phone'],
          order: { fullName: 'ASC' },
        }),
      ]);

      return {
        customers,
        services,
        drivers,
        washers,
        packagers,
        onSiteWashers,
        // Va'da qoidasi — qabul formasi turdan kelib chiqadigan sanani
        // KO'RSATA olishi uchun. Yakuniy qiymatni baribir server hisoblaydi
        // (`OrderPromiseService`), bu faqat operatorga ko'rinadigan taxmin.
        promiseRules: await this.orderPromise.rules(companyId),
      };
    }

    throw new ForbiddenException("Bu ma'lumot uchun ruxsat yo'q");
  }

  async findAll(query: OrdersListQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const { page, limit, skip } = resolvePagination(query);

    const qb = this.orderRepo
      .createQueryBuilder('order')
      .leftJoinAndSelect('order.customer', 'customer')
      .leftJoinAndSelect('order.driver', 'driver')
      .leftJoinAndSelect('order.deliveryDriver', 'deliveryDriver')
      .leftJoinAndSelect('order.onSiteWasher', 'onSiteWasher')
      .leftJoinAndSelect('order.operator', 'operator')
      .where('order.companyId = :companyId', { companyId });

    if (query.customerId) {
      qb.andWhere('order.customerId = :customerId', {
        customerId: query.customerId,
      });
    }

    if (query.status) {
      qb.andWhere('order.status = :status', { status: query.status });
    }

    if (query.orderType) {
      qb.andWhere('order.orderType = :orderType', {
        orderType: query.orderType,
      });
    }

    // «Shoshilinch» tez-filtri — sidebar badge'i shu yerga olib keladi.
    if (query.urgent) {
      qb.andWhere('order.isUrgent = true');
    }

    if (query.deadline) {
      this.applyUrgencyFilter(
        qb,
        query.deadline,
        this.effectiveDeadlineSql('order'),
      );
      // «Kechikkan» — hali yopilmagan ish: yopilganlardagi «kechikib
      // topshirildi» badge'i alohida (jadvalda ko'rinadi), filtr emas.
      if (query.deadline === 'overdue') {
        qb.andWhere('order.status NOT IN (:...deadlineClosed)', {
          deadlineClosed: [
            OrderLifecycleStatus.COMPLETED,
            OrderLifecycleStatus.CANCELLED,
          ],
        });
      }
    }

    // «Jarayonda» — yopilmagan buyurtmalar.
    if (query.open) {
      qb.andWhere('order.status NOT IN (:...openClosed)', {
        openClosed: [
          OrderLifecycleStatus.COMPLETED,
          OrderLifecycleStatus.CANCELLED,
        ],
      });
    }

    // Maydon rollari: faqat o‘z bajarish turi (query bilan chetlab bo‘lmaydi).
    const fulfillmentFilter = this.support.resolveOrdersFulfillmentFilter(
      query.fulfillmentMode,
    );
    if (fulfillmentFilter) {
      qb.andWhere('order.fulfillmentMode = :fulfillmentMode', {
        fulfillmentMode: fulfillmentFilter,
      });
    }

    const dateRange = resolveDateRange(query);
    if (dateRange) {
      qb.andWhere('order.createdAt BETWEEN :dateFrom AND :dateTo', {
        dateFrom: dateRange.from,
        dateTo: dateRange.to,
      });
    }

    if (query.search?.trim()) {
      const pattern = `%${query.search.trim()}%`;
      qb.andWhere(
        new Brackets((sub) => {
          sub
            .where('customer.fullName ILIKE :pattern', { pattern })
            .orWhere('CAST(order.orderNumber AS TEXT) LIKE :pattern', {
              pattern,
            });
        }),
      );
    }

    applyListSort(
      qb,
      query.sortBy,
      query.sortOrder,
      {
        orderNumber: 'order.orderNumber',
        customer: 'customer.fullName',
        status: 'order.status',
        totalAmount: 'CAST(order.totalAmount AS DECIMAL)',
        paidAmount: 'CAST(order.paidAmount AS DECIMAL)',
        createdAt: 'order.createdAt',
      },
      { column: 'order.createdAt', direction: 'DESC' },
    );

    qb.skip(skip).take(limit);

    const [orders, total] = await qb.getManyAndCount();

    if (orders.length === 0)
      return buildPaginatedResult([], total, page, limit);

    const orderIds = orders.map((o) => o.id);
    const [payments, items] = await Promise.all([
      this.dataSource.getRepository(Payment).find({
        where: { orderId: In(orderIds), companyId },
      }),
      this.itemRepo.find({
        where: { orderId: In(orderIds), companyId },
      }),
    ]);

    const paymentsByOrder = new Map<string, Payment[]>();
    for (const p of payments) {
      const list = paymentsByOrder.get(p.orderId) ?? [];
      list.push(p);
      paymentsByOrder.set(p.orderId, list);
    }

    const itemsByOrder = new Map<string, OrderItem[]>();
    for (const i of items) {
      const list = itemsByOrder.get(i.orderId) ?? [];
      list.push(i);
      itemsByOrder.set(i.orderId, list);
    }

    return buildPaginatedResult(
      orders.map((order) => {
        const orderItems = itemsByOrder.get(order.id) ?? [];
        const orderPayments = paymentsByOrder.get(order.id) ?? [];
        const count = (status: OrderLifecycleStatus) =>
          orderItems.filter((i) => i.itemStatus === status).length;
        const pendingPayments = orderPayments.filter(
          (p) => p.status === PaymentStatus.PENDING,
        );
        const pendingCashAmount = pendingPayments
          .filter((p) => p.paymentMethod === PaymentMethod.CASH)
          .reduce((sum, p) => sum + Number(p.amount), 0);
        const pendingClickAmount = pendingPayments
          .filter((p) => p.paymentMethod === PaymentMethod.CLICK)
          .reduce((sum, p) => sum + Number(p.amount), 0);
        const pendingTerminalAmount = pendingPayments
          .filter((p) => p.paymentMethod === PaymentMethod.TERMINAL)
          .reduce((sum, p) => sum + Number(p.amount), 0);
        return {
          ...order,
          hasPendingCash: pendingCashAmount > 0,
          pendingCashAmount: pendingCashAmount.toFixed(2),
          hasPendingConfirmation:
            pendingClickAmount > 0 || pendingTerminalAmount > 0,
          pendingClickAmount: pendingClickAmount.toFixed(2),
          pendingTerminalAmount: pendingTerminalAmount.toFixed(2),
          itemProgress: {
            total: orderItems.length,
            washing: count(OrderLifecycleStatus.WASHING),
            washed: count(OrderLifecycleStatus.WASHED),
            packaging: count(OrderLifecycleStatus.PACKAGING),
            packaged: count(OrderLifecycleStatus.PACKAGED),
          },
        };
      }),
      total,
      page,
      limit,
    );
  }

  async findMyDriverTasks(user: AuthUser, query: DriverTasksQueryDto) {
    if (query.phase === 'on_site') {
      return this.onSite.findMyOnSiteTasks(user, query);
    }

    if (user.role !== UserRole.DRIVER) {
      throw new ForbiddenException("Bu ro'yxat faqat haydovchilar uchun");
    }

    const companyId = this.tenantService.requireCompanyId();
    const { page, limit, skip } = resolvePagination(query);
    const normalized = this.normalizeDriverTaskQuery(query);
    const phase = normalized.phase;
    const stage = normalized.stage;

    const qb = this.orderRepo
      .createQueryBuilder('order')
      .leftJoinAndSelect('order.customer', 'customer')
      .leftJoinAndSelect('order.operator', 'operator')
      .leftJoinAndSelect('order.items', 'items')
      .leftJoinAndSelect('items.service', 'service')
      .leftJoinAndSelect('order.payments', 'payments')
      .where('order.companyId = :companyId', { companyId });

    this.applyDriverTasksPhaseFilter(qb, user.userId, phase, stage);

    if (query.search?.trim()) {
      const pattern = `%${query.search.trim()}%`;
      qb.andWhere(
        new Brackets((sub) => {
          sub
            .where('customer.fullName ILIKE :pattern', { pattern })
            .orWhere('CAST(order.orderNumber AS TEXT) LIKE :pattern', {
              pattern,
            });
        }),
      );
    }

    const pickupStage = this.normalizePickupStage(stage);
    const isPickupDone = phase === 'pickup' && pickupStage === 'picked_up';
    const isDeliveryDone =
      phase === 'delivery' &&
      this.normalizeDeliveryStage(stage) === 'delivered';
    const isDeliveryActive = phase === 'delivery' && !isDeliveryDone;
    // Olib kelish "Ochiq navbat"/"Menga biriktirilgan" — muddat (pickupScheduledAt) bo'yicha.
    const isPickupActive =
      phase === 'pickup' &&
      (pickupStage === 'pool' || pickupStage === 'assigned');

    // Faol navbat bosqichlarida muddat bo'yicha filtr.
    if (isDeliveryActive) {
      this.applyUrgencyFilter(qb, query.urgency, 'order.deliveryScheduledAt');
    } else if (isPickupActive) {
      this.applyUrgencyFilter(qb, query.urgency, 'order.pickupScheduledAt');
    }

    const doneDateRange =
      isPickupDone || isDeliveryDone ? resolveDateRange(query) : null;

    if (isPickupDone) {
      // Olib kelingan: sana bo'yicha filtr (ixtiyoriy) + oxirgi olib kelingan birinchi
      if (doneDateRange) {
        qb.andWhere('order.pickedUpAt BETWEEN :dateFrom AND :dateTo', {
          dateFrom: doneDateRange.from,
          dateTo: doneDateRange.to,
        });
      }
      qb.orderBy('order.pickedUpAt', 'DESC', 'NULLS LAST');
    } else if (isDeliveryDone) {
      // Yetkazilgan: sana bo'yicha filtr (ixtiyoriy) + oxirgi yetkazilgan birinchi
      if (doneDateRange) {
        qb.andWhere('order.deliveredAt BETWEEN :dateFrom AND :dateTo', {
          dateFrom: doneDateRange.from,
          dateTo: doneDateRange.to,
        });
      }
      qb.orderBy('order.deliveredAt', 'DESC', 'NULLS LAST');
    } else if (isDeliveryActive) {
      // Shoshilinch → tezkor → standart, keyin eng yaqin muddat.
      applyQueueRankOrder(qb)
        .addOrderBy('order.deliveryScheduledAt', 'ASC', 'NULLS LAST')
        .addOrderBy('order.createdAt', 'ASC');
    } else if (isPickupActive) {
      // Shoshilinch → tezkor → standart, keyin eng yaqin muddat.
      applyQueueRankOrder(qb)
        .addOrderBy('order.pickupScheduledAt', 'ASC', 'NULLS LAST')
        .addOrderBy('order.createdAt', 'ASC');
    } else {
      // Faol navbat: avval shoshilinch, keyin tezkor, so‘ng vaqt (eng eski birinchi)
      applyQueueRankOrder(qb).addOrderBy('order.createdAt', 'ASC');
    }

    qb.skip(skip).take(limit);

    const driverStage =
      phase === 'pickup'
        ? this.normalizePickupStage(stage)
        : this.normalizeDeliveryStage(stage);
    const isDone = isPickupDone || isDeliveryDone;

    return qb.getManyAndCount().then(([data, total]) =>
      buildPaginatedResult(
        data.map((order) => {
          const timing = isDone
            ? {
                stageStartedAt: null,
                stageElapsedMinutes: null,
                completedDurationMinutes: resolveDriverCompletedDuration(
                  order,
                  phase,
                ),
                stageDurationKind: resolveDriverStageDurationKind(phase),
              }
            : {
                ...buildStageTiming(
                  resolveDriverStageStart(order, phase, driverStage),
                ),
                stageDurationKind: null,
              };

          return {
            id: order.id,
            orderNumber: order.orderNumber,
            status: order.status,
            orderType: order.orderType,
            isUrgent: order.isUrgent,
            urgentReason: order.urgentReason,
            promisedAt: order.promisedAt,
            phase,
            notes: order.notes,
            driverId: order.driverId,
            deliveryDriverId: order.deliveryDriverId,
            operatorName: order.operator?.fullName ?? null,
            isAssignedToMe:
              phase === 'pickup'
                ? order.driverId === user.userId
                : phase === 'delivery'
                  ? order.deliveryDriverId === user.userId
                  : true,
            createdAt: order.createdAt,
            updatedAt: order.updatedAt,
            pickupScheduledAt: order.pickupScheduledAt,
            deliveryScheduledAt: order.deliveryScheduledAt,
            deliveryNotes: order.deliveryNotes,
            workshopReleasedAt: order.workshopReleasedAt,
            workshopDispatchStaffAt: order.workshopDispatchStaffAt,
            workshopDispatchDriverAt: order.workshopDispatchDriverAt,
            totalAmount: order.totalAmount,
            paidAmount: order.paidAmount,
            waivedAmount: order.waivedAmount,
            subtotalAmount: order.subtotalAmount,
            discountType: order.discountType,
            discountPercent: order.discountPercent,
            discountValue: order.discountValue,
            servicePriceOverrides: order.servicePriceOverrides ?? null,
            customer: order.customer
              ? {
                  id: order.customer.id,
                  fullName: order.customer.fullName,
                  phoneNumber: order.customer.phoneNumber,
                  address: order.customer.address,
                  locationLat: order.customer.locationLat,
                  locationLng: order.customer.locationLng,
                }
              : null,
            pickedUpAt: order.pickedUpAt,
            deliveredAt: order.deliveredAt,
            completedAt:
              order.deliveredAt ??
              (order.status === OrderLifecycleStatus.COMPLETED
                ? order.updatedAt
                : null),
            collectedPayment: (() => {
              const p = (order.payments ?? []).find((pay) => pay.collectedById);
              return p
                ? {
                    amount: p.amount,
                    paymentMethod: p.paymentMethod,
                    collectedAt: p.createdAt,
                    type: p.type,
                  }
                : null;
            })(),
            advanceCollectedAt: (() => {
              const adv = (order.payments ?? []).find(
                (pay) => pay.type === PaymentType.ADVANCE,
              );
              return adv?.createdAt ?? null;
            })(),
            // Haydovchi yig'ib, hali kassaga topshirmagan naqd (haydovchi majburiyati;
            // mijoz qarzi emas — paidAmount ga allaqachon kiritilgan)
            pendingCashAmount: (order.payments ?? [])
              .filter(
                (pay) =>
                  pay.status === PaymentStatus.PENDING &&
                  pay.paymentMethod === PaymentMethod.CASH &&
                  !!pay.collectedById,
              )
              .reduce((sum, pay) => sum + Number(pay.amount), 0)
              .toFixed(2),
            pendingClickAmount: (order.payments ?? [])
              .filter(
                (pay) =>
                  pay.status === PaymentStatus.PENDING &&
                  pay.paymentMethod === PaymentMethod.CLICK &&
                  !!pay.collectedById,
              )
              .reduce((sum, pay) => sum + Number(pay.amount), 0)
              .toFixed(2),
            pendingTerminalAmount: (order.payments ?? [])
              .filter(
                (pay) =>
                  pay.status === PaymentStatus.PENDING &&
                  pay.paymentMethod === PaymentMethod.TERMINAL &&
                  !!pay.collectedById,
              )
              .reduce((sum, pay) => sum + Number(pay.amount), 0)
              .toFixed(2),
            // Kassada tasdiq kutayotgan BARCHA yetkazish to'lovlari (naqd+click+
            // terminal) — banner/hisob uchun jami.
            pendingConfirmationTotal: (order.payments ?? [])
              .filter(
                (pay) =>
                  pay.status === PaymentStatus.PENDING &&
                  pay.type !== PaymentType.ADVANCE &&
                  !!pay.collectedById,
              )
              .reduce((sum, pay) => sum + Number(pay.amount), 0)
              .toFixed(2),
            // Kutilayotgan (tasdiqlanmagan) avans — haydovchi uni tahrirlashi yoki
            // bekor qilishi mumkin (bir buyurtmaga bittadan ortiq bo'lmaydi).
            pendingAdvance: (() => {
              const adv = (order.payments ?? []).find(
                (pay) =>
                  pay.type === PaymentType.ADVANCE &&
                  pay.status === PaymentStatus.PENDING &&
                  pay.collectedById === user.userId,
              );
              return adv
                ? {
                    id: adv.id,
                    amount: adv.amount,
                    paymentMethod: adv.paymentMethod,
                    receiptUrl: adv.receiptUrl ?? null,
                  }
                : null;
            })(),
            // Buyurtmaga umuman avans olinganmi (tasdiqlangan yoki kutilayotgan).
            // Yangi avans faqat shu false bo'lganda taklif qilinadi — bir buyurtmaga
            // bir marta avans.
            hasAdvance: (order.payments ?? []).some(
              (pay) => pay.type === PaymentType.ADVANCE,
            ),
            advanceTotal: (order.payments ?? [])
              .filter((pay) => pay.type === PaymentType.ADVANCE)
              .reduce((sum, pay) => sum + Number(pay.amount), 0)
              .toFixed(2),
            items: (order.items ?? []).map((item) => {
              const process = resolveItemProcessDuration(item);
              return {
                id: item.id,
                shortId: item.shortId,
                itemStatus: item.itemStatus,
                serviceId: item.serviceId,
                serviceName: item.service?.name ?? '',
                unitType: item.service?.unitType ?? null,
                servicePricePerUnit: item.service?.pricePerUnit ?? null,
                unitPrice: item.unitPrice,
                quantity: item.quantity,
                area: item.area,
                width: item.width,
                length: item.length,
                rackNumber: item.rackNumber,
                defectPhotos: item.defectPhotos ?? [],
                defectNote: item.defectNote,
                washedAt: item.washedAt?.toISOString() ?? null,
                packagedAt: item.packagedAt?.toISOString() ?? null,
                queuedAt: item.queuedAt?.toISOString() ?? null,
                washingStartedAt: item.washingStartedAt?.toISOString() ?? null,
                packagingStartedAt:
                  item.packagingStartedAt?.toISOString() ?? null,
                processDurationMinutes: process.minutes,
                processDurationKind: process.kind,
              };
            }),
            itemCount: order.items?.length ?? 0,
            ...timing,
          };
        }),
        total,
        page,
        limit,
      ),
    );
  }

  /**
   * Haydovchi yetkazish navbatida (pool/assigned/en_route) yetkazish muddati
   * bo'yicha sonlar — chip badge'lari uchun.
   */

  /**
   * Haydovchi yetkazish navbatida (pool/assigned/en_route) yetkazish muddati
   * bo'yicha sonlar — chip badge'lari uchun.
   */
  async getDriverDeliveryUrgencyCounts(
    user: AuthUser,
    query: DriverTasksQueryDto,
  ) {
    if (user.role !== UserRole.DRIVER) {
      throw new ForbiddenException("Bu ro'yxat faqat haydovchilar uchun");
    }
    const companyId = this.tenantService.requireCompanyId();
    const { phase, stage } = this.normalizeDriverTaskQuery(query);

    // Faqat "Ochiq navbat" va "Menga biriktirilgan" bosqichlari uchun —
    // yetkazishda deliveryScheduledAt, olib kelishda pickupScheduledAt bo'yicha.
    const activeStage =
      phase === 'pickup'
        ? this.normalizePickupStage(stage)
        : this.normalizeDeliveryStage(stage);
    if (activeStage !== 'pool' && activeStage !== 'assigned') {
      return { overdue: 0, today: 0, upcoming: 0, total: 0 };
    }
    const scheduleColumn =
      phase === 'pickup'
        ? 'order.pickupScheduledAt'
        : 'order.deliveryScheduledAt';

    return this.computeUrgencyCounts(() => {
      const qb = this.orderRepo
        .createQueryBuilder('order')
        .where('order.companyId = :companyId', { companyId });
      this.applyDriverTasksPhaseFilter(qb, user.userId, phase, stage);
      return qb;
    }, scheduleColumn);
  }

  /**
   * Quritish muddati sozlangan korxonada hali quriyotgan buyumni so'rovdan
   * chiqaradi. 0 bo'lsa (standart) hech narsa qo'shilmaydi.
   */

  /**
   * Quritish muddati sozlangan korxonada hali quriyotgan buyumni so'rovdan
   * chiqaradi. 0 bo'lsa (standart) hech narsa qo'shilmaydi.
   */
  async applyDryingFilter(
    qb: SelectQueryBuilder<OrderItem>,
    companyId: string,
  ): Promise<void> {
    const hours = await this.companyTimings.valueOf(
      companyId,
      COMPANY_TIMINGS.DRYING_HOURS,
    );
    if (hours <= 0) return;
    qb.andWhere(
      "(item.washedAt IS NULL OR item.washedAt <= NOW() - (:dryingHours * INTERVAL '1 hour'))",
      { dryingHours: hours },
    );
  }

  /** Hali quriyotgan buyumni qadoqlashga urinish — aniq sabab bilan rad etiladi. */

  async findWorkQueue(user: AuthUser, query: WorkQueueQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const { page, limit, skip } = resolvePagination(query);

    // "Bajarilgan" bosqichi — bajarilgan ish jurnalidan (har urinish alohida,
    // qaytganlar ham ko'rinadi). Yuvuvchi va qadoqlovchi uchun.
    if (
      query.stage === 'done' &&
      (user.role === UserRole.WASHER || user.role === UserRole.PACKAGER)
    ) {
      return this.findWorkHistory(user, query);
    }

    const qb = this.itemRepo
      .createQueryBuilder('item')
      .innerJoinAndSelect('item.order', 'order')
      .innerJoinAndSelect('order.customer', 'customer')
      .innerJoinAndSelect('item.service', 'service')
      .leftJoinAndSelect('item.worker', 'worker')
      .leftJoinAndSelect('item.packager', 'packager')
      .leftJoinAndSelect('item.rewashRequestedBy', 'rewashRequestedBy')
      .where('item.companyId = :companyId', { companyId })
      .andWhere('order.fulfillmentMode = :workshopMode', {
        workshopMode: OrderFulfillmentMode.WORKSHOP,
      });

    let historyStage = false;

    if (user.role === UserRole.WASHER) {
      const stage = query.stage ?? 'queued';
      // Men qandaydir a'zo bo'lgan buyum (faol yoki kutilayotgan) — «bajarilgan» uchun
      const isMyAnyWash =
        'EXISTS (SELECT 1 FROM order_item_washers oiw WHERE oiw.order_item_id = item.id AND oiw.worker_id = :workerId)';
      if (stage === 'queued') {
        // Faqat hali boshlanmagan — qo‘shilish «Yuvilmoqda»da
        qb.andWhere('item.itemStatus = :queuedStatus', {
          queuedStatus: OrderLifecycleStatus.QUEUED,
        });
      } else if (stage === 'washing') {
        // Barcha yuvilayotganlar: mening ishim + qo‘shilish mumkin
        qb.andWhere('item.itemStatus = :status', {
          status: OrderLifecycleStatus.WASHING,
        });
      } else if (stage === 'done') {
        historyStage = true;
        qb.andWhere(isMyAnyWash)
          .andWhere('item.itemStatus NOT IN (:...excludeStatuses)', {
            excludeStatuses: [
              OrderLifecycleStatus.QUEUED,
              OrderLifecycleStatus.WASHING,
            ],
          })
          .setParameter('workerId', user.userId);
      } else {
        throw new BadRequestException("Yuvuvchi uchun noto'g'ri bosqich");
      }
    } else if (user.role === UserRole.PACKAGER) {
      const stage = query.stage ?? 'queue';
      const isMyAnyPack =
        'EXISTS (SELECT 1 FROM order_item_packagers oip WHERE oip.order_item_id = item.id AND oip.worker_id = :workerId)';
      if (stage === 'queue') {
        // Faqat yuvilgan (boshlash uchun) — qo‘shilish «Qadoqlanmoqda»da
        qb.andWhere('item.itemStatus = :washedStatus', {
          washedStatus: OrderLifecycleStatus.WASHED,
        });
        // Quritish muddati sozlangan bo'lsa, hali quriyotgan buyum navbatda
        // TURMAYDI: aks holda qadoqlovchi ho'l gilamni qadoqlab yuborardi.
        await this.applyDryingFilter(qb, companyId);
      } else if (stage === 'packaging') {
        qb.andWhere('item.itemStatus = :status', {
          status: OrderLifecycleStatus.PACKAGING,
        });
      } else if (stage === 'done') {
        historyStage = true;
        qb.andWhere(isMyAnyPack)
          .andWhere('item.itemStatus NOT IN (:...excludeStatuses)', {
            excludeStatuses: [
              OrderLifecycleStatus.QUEUED,
              OrderLifecycleStatus.WASHING,
              OrderLifecycleStatus.WASHED,
              OrderLifecycleStatus.PACKAGING,
            ],
          })
          .setParameter('workerId', user.userId);
      } else {
        throw new BadRequestException("Qadoqlovchi uchun noto'g'ri bosqich");
      }
    } else {
      throw new ForbiddenException(
        'Bu navbat faqat yuvuvchi yoki qadoqlovchi uchun',
      );
    }

    if (query.search?.trim()) {
      const pattern = `%${query.search.trim()}%`;
      qb.andWhere(
        new Brackets((sub) => {
          sub
            .where('item.shortId ILIKE :pattern', { pattern })
            .orWhere('customer.fullName ILIKE :pattern', { pattern })
            .orWhere('CAST(order.orderNumber AS TEXT) LIKE :pattern', {
              pattern,
            });
        }),
      );
    }

    if (historyStage) {
      // Bajarilgan: tugatilgan sana bo'yicha filtr (ixtiyoriy) + oxirgi tugatilgan birinchi
      const doneColumn =
        user.role === UserRole.WASHER ? 'item.washedAt' : 'item.packagedAt';
      const dateRange = resolveDateRange(query);
      if (dateRange) {
        qb.andWhere(`${doneColumn} BETWEEN :dateFrom AND :dateTo`, {
          dateFrom: dateRange.from,
          dateTo: dateRange.to,
        });
      }
      qb.orderBy(doneColumn, 'DESC', 'NULLS LAST');
    } else {
      // Faol navbat: shoshilinch, tezkor, qayta yuvish, vaqt (eng eski birinchi).
      // «Mening / qo‘shilish» ajratish UI da (TypeORM raw CASE orderBy ni alias deb o‘qiydi).
      applyQueueRankOrder(qb)
        .addOrderBy('item.isRewash', 'DESC')
        .addOrderBy('item.createdAt', 'ASC');
    }

    qb.skip(skip).take(limit);

    const [data, total] = await qb.getManyAndCount();

    const workStage =
      user.role === UserRole.WASHER
        ? (query.stage ?? 'queued')
        : (query.stage ?? 'queue');

    // Yuvuvchilarni alohida yuklash (pagination inflatsiyasiga yo'l qo'ymaslik uchun).
    // Faol (approved) va kutilayotgan (pending) so'rovlarni ajratamiz.
    type WasherEntry = {
      workerId: string;
      workerName: string;
      share: string;
      isLead: boolean;
    };
    const activeByItem = new Map<string, WasherEntry[]>();
    const pendingByItem = new Map<string, WasherEntry[]>();
    const activePackByItem = new Map<string, WasherEntry[]>();
    const pendingPackByItem = new Map<string, WasherEntry[]>();
    let washCounts = new Map<
      string,
      { washCount: number; rewashCount: number }
    >();
    if (data.length > 0) {
      const itemIds = data.map((i) => i.id);
      const [washerRows, packagerRows, counts] = await Promise.all([
        this.itemWasherRepo.find({
          where: { orderItemId: In(itemIds), companyId },
          relations: ['worker'],
        }),
        this.itemPackagerRepo.find({
          where: { orderItemId: In(itemIds), companyId },
          relations: ['worker'],
        }),
        this.loadWashCounts(companyId, itemIds),
      ]);
      washCounts = counts;
      for (const row of washerRows) {
        const target = row.approved ? activeByItem : pendingByItem;
        const list = target.get(row.orderItemId) ?? [];
        list.push({
          workerId: row.workerId,
          workerName: row.worker?.fullName ?? '',
          share: row.share,
          isLead: row.isLead,
        });
        target.set(row.orderItemId, list);
      }
      for (const row of packagerRows) {
        const target = row.approved ? activePackByItem : pendingPackByItem;
        const list = target.get(row.orderItemId) ?? [];
        list.push({
          workerId: row.workerId,
          workerName: row.worker?.fullName ?? '',
          share: row.share,
          isLead: row.isLead,
        });
        target.set(row.orderItemId, list);
      }
    }

    return buildPaginatedResult(
      data.map((item) => {
        const washers = activeByItem.get(item.id) ?? [];
        const pendingWashers = pendingByItem.get(item.id) ?? [];
        const lead = washers.find((w) => w.isLead);
        const packagers = activePackByItem.get(item.id) ?? [];
        const pendingPackagers = pendingPackByItem.get(item.id) ?? [];
        const packLead = packagers.find((w) => w.isLead);
        const timing = historyStage
          ? {
              stageStartedAt: null,
              stageElapsedMinutes: null,
              completedDurationMinutes: resolveWorkItemCompletedDuration(
                item,
                user.role === UserRole.WASHER ? 'washer' : 'packager',
              ),
              stageDurationKind:
                user.role === UserRole.WASHER ? 'wash' : 'pack',
            }
          : {
              ...buildStageTiming(resolveWorkItemStageStart(item, workStage)),
              stageDurationKind: null,
            };
        return {
          id: item.id,
          shortId: item.shortId,
          itemStatus: item.itemStatus,
          orderNumber: item.order.orderNumber,
          orderId: item.orderId,
          orderType: item.order.orderType,
          orderIsUrgent: item.order.isUrgent,
          orderUrgentReason: item.order.urgentReason ?? null,
          orderPromisedAt: item.order.promisedAt
            ? item.order.promisedAt.toISOString()
            : null,
          orderNotes: item.order.notes,
          customerFullName: item.order.customer?.fullName ?? '',
          customerPhone: item.order.customer?.phoneNumber ?? null,
          customerAddress: item.order.customer?.address ?? null,
          serviceName: item.service?.name ?? '',
          serviceId: item.serviceId,
          unitType: item.service?.unitType ?? null,
          quantity: item.quantity,
          area: item.area,
          width: item.width,
          length: item.length,
          rackNumber: item.rackNumber,
          dryingLocation: item.dryingLocation,
          // Hozirgi jismoniy joy — javon, keyin quritish, aks holda sexdagi joy.
          intakeLocation: item.order?.intakeLocation ?? null,
          workerName: item.worker?.fullName ?? null,
          washers,
          pendingWashers,
          leadWasherId: lead?.workerId ?? null,
          isMyWash: washers.some((w) => w.workerId === user.userId),
          isMyPending: pendingWashers.some((w) => w.workerId === user.userId),
          isLead: lead?.workerId === user.userId,
          packagerName: item.packager?.fullName ?? null,
          packagers,
          pendingPackagers,
          leadPackagerId: packLead?.workerId ?? null,
          isMyPackaging: packagers.some((w) => w.workerId === user.userId),
          isMyPendingPackaging: pendingPackagers.some(
            (w) => w.workerId === user.userId,
          ),
          isPackLead: packLead?.workerId === user.userId,
          unitPrice: item.unitPrice,
          catalogUnitPrice: item.service?.pricePerUnit ?? null,
          servicePriceOverrides: item.order?.servicePriceOverrides ?? null,
          isRewash: item.isRewash,
          washCount: washCounts.get(item.id)?.washCount ?? 0,
          rewashCount: washCounts.get(item.id)?.rewashCount ?? 0,
          rewashRequestedByName: item.rewashRequestedBy?.fullName ?? null,
          rewashRequestedByRole: item.rewashRequestedByRole ?? null,
          rewashReason: item.rewashReason ?? null,
          rewashCategory: item.rewashCategory ?? null,
          rewashExtraCategories: item.rewashExtraCategories ?? [],
          rewashPhotos: item.rewashPhotos ?? [],
          defectPhotos: item.defectPhotos ?? [],
          defectNote: item.defectNote,
          createdAt: item.createdAt,
          updatedAt: item.updatedAt,
          ...timing,
        };
      }),
      total,
      page,
      limit,
    );
  }

  /**
   * "Bajarilgan" tarixi — bajarilgan ish jurnalidan (order_item_work_logs).
   * Har bir yakunlangan urinish alohida qator; qayta yuvishga qaytgan urinishlar
   * ham `workLogStatus: 'returned'` bilan ko'rinadi (KPI'ga hisoblanmaydi).
   */

  /**
   * "Bajarilgan" tarixi — bajarilgan ish jurnalidan (order_item_work_logs).
   * Har bir yakunlangan urinish alohida qator; qayta yuvishga qaytgan urinishlar
   * ham `workLogStatus: 'returned'` bilan ko'rinadi (KPI'ga hisoblanmaydi).
   */
  async findWorkHistory(user: AuthUser, query: WorkQueueQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const { page, limit, skip } = resolvePagination(query);
    const role =
      user.role === UserRole.WASHER ? WorkLogRole.WASHER : WorkLogRole.PACKAGER;

    const qb = this.workLogRepo
      .createQueryBuilder('log')
      .innerJoinAndSelect('log.orderItem', 'item')
      .innerJoinAndSelect('log.worker', 'worker')
      .innerJoinAndSelect('item.order', 'order')
      .innerJoinAndSelect('order.customer', 'customer')
      .innerJoinAndSelect('item.service', 'service')
      .where('log.companyId = :companyId', { companyId })
      .andWhere('log.workerId = :workerId', { workerId: user.userId })
      .andWhere('log.role = :role', { role });

    if (query.search?.trim()) {
      const pattern = `%${query.search.trim()}%`;
      qb.andWhere(
        new Brackets((sub) => {
          sub
            .where('item.shortId ILIKE :pattern', { pattern })
            .orWhere('customer.fullName ILIKE :pattern', { pattern })
            .orWhere('CAST(order.orderNumber AS TEXT) LIKE :pattern', {
              pattern,
            });
        }),
      );
    }

    const dateRange = resolveDateRange(query);
    if (dateRange) {
      qb.andWhere('log.completedAt BETWEEN :dateFrom AND :dateTo', {
        dateFrom: dateRange.from,
        dateTo: dateRange.to,
      });
    }

    qb.orderBy('log.completedAt', 'DESC').skip(skip).take(limit);

    const [rows, total] = await qb.getManyAndCount();
    const [washCounts, sessionTeams] = await Promise.all([
      this.loadWashCounts(
        companyId,
        rows.map((r) => r.orderItemId),
      ),
      this.loadWorkLogSessionTeams(companyId, rows, role),
    ]);

    return buildPaginatedResult(
      rows.map((log) => {
        const item = log.orderItem;
        const sessionKey = this.workLogSessionKey(log);
        const team =
          sessionTeams.get(sessionKey) ??
          (log.worker
            ? [
                {
                  workerId: log.workerId,
                  workerName: log.worker.fullName ?? '',
                  share: log.share,
                  isLead: true,
                },
              ]
            : []);
        const washers = role === WorkLogRole.WASHER ? team : [];
        const packagers = role === WorkLogRole.PACKAGER ? team : [];
        const lead = team.find((m) => m.isLead);
        return {
          id: log.id,
          orderItemId: item.id,
          shortId: item.shortId,
          itemStatus: item.itemStatus,
          orderNumber: item.order.orderNumber,
          orderId: item.orderId,
          orderType: item.order.orderType,
          orderIsUrgent: item.order.isUrgent,
          orderUrgentReason: item.order.urgentReason ?? null,
          orderPromisedAt: item.order.promisedAt
            ? item.order.promisedAt.toISOString()
            : null,
          orderNotes: item.order.notes,
          customerFullName: item.order.customer?.fullName ?? '',
          customerPhone: item.order.customer?.phoneNumber ?? null,
          customerAddress: item.order.customer?.address ?? null,
          serviceName: item.service?.name ?? '',
          serviceId: item.serviceId,
          unitType: item.service?.unitType ?? null,
          quantity: item.quantity,
          area: item.area,
          width: item.width,
          length: item.length,
          rackNumber: item.rackNumber,
          dryingLocation: item.dryingLocation,
          // Hozirgi jismoniy joy — javon, keyin quritish, aks holda sexdagi joy.
          intakeLocation: item.order?.intakeLocation ?? null,
          workerName:
            role === WorkLogRole.WASHER ? (log.worker?.fullName ?? null) : null,
          washers,
          pendingWashers: [],
          packagerName:
            role === WorkLogRole.PACKAGER
              ? (log.worker?.fullName ?? null)
              : null,
          packagers,
          pendingPackagers: [],
          leadWasherId:
            role === WorkLogRole.WASHER ? (lead?.workerId ?? null) : null,
          leadPackagerId:
            role === WorkLogRole.PACKAGER ? (lead?.workerId ?? null) : null,
          unitPrice: item.unitPrice,
          catalogUnitPrice: item.service?.pricePerUnit ?? null,
          servicePriceOverrides: item.order?.servicePriceOverrides ?? null,
          isRewash: item.isRewash,
          washCount: washCounts.get(item.id)?.washCount ?? 0,
          rewashCount: washCounts.get(item.id)?.rewashCount ?? 0,
          // Bajarilgan ish jurnali maydonlari (frontend "Bajarilgan" belgisi uchun):
          workLogStatus: log.status,
          workLogRole: log.role,
          workLogShare: log.share,
          completedAt: log.completedAt,
          rewashReason: log.rewashReason ?? item.rewashReason ?? null,
          rewashCategory: log.rewashCategory ?? item.rewashCategory ?? null,
          rewashExtraCategories:
            log.rewashExtraCategories ?? item.rewashExtraCategories ?? [],
          rewashPhotos: item.rewashPhotos ?? [],
          createdAt: item.createdAt,
          updatedAt: item.updatedAt,
          completedDurationMinutes: resolveWorkItemCompletedDuration(
            item,
            role === WorkLogRole.WASHER ? 'washer' : 'packager',
          ),
          stageDurationKind: role === WorkLogRole.WASHER ? 'wash' : 'pack',
        };
      }),
      total,
      page,
      limit,
    );
  }

  async getTasksSummary(user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    // Bugungi throughput uchun kun boshi (biznes vaqt mintaqasi).
    const todayStart = resolveDateRange({
      period: DateRangePeriod.TODAY,
    })!.from;

    if (user.role === UserRole.DRIVER) {
      return Promise.all([
        this.orderRepo
          .createQueryBuilder('order')
          .where('order.companyId = :companyId', { companyId })
          .andWhere('order.status IN (:...statuses)', {
            statuses: [
              OrderLifecycleStatus.PENDING,
              OrderLifecycleStatus.IN_TRANSIT,
            ],
          })
          .andWhere(
            new Brackets((sub) => {
              sub
                .where('order.driverId = :driverId', { driverId: user.userId })
                .orWhere('order.driverId IS NULL');
            }),
          )
          .getCount(),
        this.orderRepo
          .createQueryBuilder('order')
          .where('order.companyId = :companyId', { companyId })
          .andWhere('order.driverId = :driverId', { driverId: user.userId })
          .andWhere('order.status NOT IN (:...excludeStatuses)', {
            excludeStatuses: [
              OrderLifecycleStatus.PENDING,
              OrderLifecycleStatus.IN_TRANSIT,
              OrderLifecycleStatus.COMPLETED,
            ],
          })
          .getCount(),
        this.orderRepo
          .createQueryBuilder('order')
          .where('order.companyId = :companyId', { companyId })
          .andWhere('order.status IN (:...statuses)', {
            statuses: [
              OrderLifecycleStatus.READY_FOR_DELIVERY,
              OrderLifecycleStatus.OUT_FOR_DELIVERY,
            ],
          })
          .andWhere(
            new Brackets((sub) => {
              sub
                .where('order.deliveryDriverId = :driverId', {
                  driverId: user.userId,
                })
                .orWhere('order.deliveryDriverId IS NULL');
            }),
          )
          .getCount(),
        this.countDriverTasks(user.userId, 'pickup', 'pool'),
        this.countDriverTasks(user.userId, 'pickup', 'assigned'),
        this.countDriverTasks(user.userId, 'pickup', 'en_route'),
        this.countDriverTasks(user.userId, 'pickup', 'in_van'),
        this.countDriverTasks(user.userId, 'pickup', 'picked_up'),
        this.countDriverTasks(user.userId, 'delivery', 'pool'),
        this.countDriverTasks(user.userId, 'delivery', 'assigned'),
        this.countDriverTasks(user.userId, 'delivery', 'en_route'),
        this.countDriverTasks(user.userId, 'delivery', 'delivered'),
        this.orderRepo
          .createQueryBuilder('order')
          .where('order.companyId = :companyId', { companyId })
          .andWhere('order.deliveryDriverId = :driverId', {
            driverId: user.userId,
          })
          .andWhere('order.status = :status', {
            status: OrderLifecycleStatus.COMPLETED,
          })
          .andWhere('order.completedAt >= :todayStart', { todayStart })
          .getCount(),
        this.dataSource
          .getRepository(Payment)
          .createQueryBuilder('payment')
          .select('COUNT(DISTINCT payment.orderId)', 'cnt')
          .addSelect('COALESCE(SUM(payment.amount), 0)', 'amt')
          .where('payment.companyId = :companyId', { companyId })
          .andWhere('payment.status = :status', {
            status: PaymentStatus.PENDING,
          })
          .andWhere('payment.collectedById = :driverId', {
            driverId: user.userId,
          })
          .getRawOne<{ cnt: string; amt: string }>(),
      ]).then(
        ([
          pickupTasks,
          _pickupDoneTasks,
          deliveryTasks,
          pickupPool,
          pickupAssigned,
          pickupEnRoute,
          pickupInVan,
          pickedUp,
          deliveryPool,
          deliveryAssigned,
          deliveryEnRoute,
          delivered,
          deliveredToday,
          pendingHandover,
        ]) => ({
          pickupTasks,
          pickupDoneTasks: pickedUp,
          deliveryTasks,
          deliveredToday,
          queueItems: 0,
          pendingCashCount: Number(pendingHandover?.cnt ?? 0),
          pendingCashAmount: Number(pendingHandover?.amt ?? 0).toFixed(2),
          driverStages: {
            pickup: {
              pool: pickupPool,
              assigned: pickupAssigned,
              en_route: pickupEnRoute,
              in_van: pickupInVan,
              picked_up: pickedUp,
            },
            delivery: {
              pool: deliveryPool,
              assigned: deliveryAssigned,
              en_route: deliveryEnRoute,
              delivered,
            },
          },
        }),
      );
    }

    if (user.role === UserRole.WASHER) {
      return Promise.all([
        this.itemRepo
          .createQueryBuilder('item')
          .innerJoin('item.order', 'order')
          .where('item.companyId = :companyId', { companyId })
          .andWhere('item.itemStatus = :status', {
            status: OrderLifecycleStatus.QUEUED,
          })
          .andWhere('order.fulfillmentMode = :mode', {
            mode: OrderFulfillmentMode.WORKSHOP,
          })
          .getCount(),
        this.itemRepo
          .createQueryBuilder('item')
          .innerJoin('item.order', 'order')
          .where('item.companyId = :companyId', { companyId })
          .andWhere('item.itemStatus = :status', {
            status: OrderLifecycleStatus.WASHING,
          })
          .andWhere('order.fulfillmentMode = :mode', {
            mode: OrderFulfillmentMode.WORKSHOP,
          })
          .getCount(),
        this.workLogRepo
          .createQueryBuilder('log')
          .where('log.companyId = :companyId', { companyId })
          .andWhere('log.workerId = :workerId', { workerId: user.userId })
          .andWhere('log.role = :role', { role: WorkLogRole.WASHER })
          .getCount(),
        this.workLogRepo
          .createQueryBuilder('log')
          .where('log.companyId = :companyId', { companyId })
          .andWhere('log.workerId = :workerId', { workerId: user.userId })
          .andWhere('log.role = :role', { role: WorkLogRole.WASHER })
          .andWhere('log.completedAt >= :todayStart', { todayStart })
          .getCount(),
      ]).then(([queuedItems, washingItems, doneItems, doneToday]) => ({
        pickupTasks: 0,
        pickupDoneTasks: 0,
        deliveryTasks: 0,
        queueItems: queuedItems + washingItems,
        queuedItems,
        washingItems,
        doneItems,
        doneToday,
      }));
    }

    if (user.role === UserRole.ON_SITE_WASHER) {
      return Promise.all([
        this.countOnSiteTasks(user.userId, 'pool'),
        this.countOnSiteTasks(user.userId, 'assigned'),
        this.countOnSiteTasks(user.userId, 'en_route'),
        this.countOnSiteTasks(user.userId, 'working'),
        this.countOnSiteTasks(user.userId, 'done'),
        this.dataSource
          .getRepository(Payment)
          .createQueryBuilder('payment')
          .select('COUNT(DISTINCT payment.orderId)', 'cnt')
          .addSelect('COALESCE(SUM(payment.amount), 0)', 'amt')
          .where('payment.companyId = :companyId', { companyId })
          .andWhere('payment.status = :status', {
            status: PaymentStatus.PENDING,
          })
          .andWhere('payment.collectedById = :workerId', {
            workerId: user.userId,
          })
          .getRawOne<{ cnt: string; amt: string }>(),
      ]).then(([pool, assigned, enRoute, working, done, pendingHandover]) => ({
        pickupTasks: 0,
        pickupDoneTasks: 0,
        deliveryTasks: 0,
        queueItems: pool + assigned + enRoute + working,
        onSiteTasks: pool + assigned + enRoute + working,
        pendingCashCount: Number(pendingHandover?.cnt ?? 0),
        pendingCashAmount: Number(pendingHandover?.amt ?? 0).toFixed(2),
        onSiteStages: {
          pool,
          assigned,
          en_route: enRoute,
          working,
          done,
        },
      }));
    }

    if (user.role === UserRole.PACKAGER) {
      const queueQb = this.itemRepo
        .createQueryBuilder('item')
        .innerJoin('item.order', 'order')
        .where('item.companyId = :companyId', { companyId })
        .andWhere('item.itemStatus = :status', {
          status: OrderLifecycleStatus.WASHED,
        })
        .andWhere('order.fulfillmentMode = :mode', {
          mode: OrderFulfillmentMode.WORKSHOP,
        });
      await this.applyDryingFilter(queueQb, companyId);
      return Promise.all([
        queueQb.getCount(),
        this.itemRepo
          .createQueryBuilder('item')
          .innerJoin('item.order', 'order')
          .where('item.companyId = :companyId', { companyId })
          .andWhere('item.itemStatus = :status', {
            status: OrderLifecycleStatus.PACKAGING,
          })
          .andWhere('order.fulfillmentMode = :mode', {
            mode: OrderFulfillmentMode.WORKSHOP,
          })
          .getCount(),
        this.workLogRepo
          .createQueryBuilder('log')
          .where('log.companyId = :companyId', { companyId })
          .andWhere('log.workerId = :workerId', { workerId: user.userId })
          .andWhere('log.role = :role', { role: WorkLogRole.PACKAGER })
          .getCount(),
        this.workLogRepo
          .createQueryBuilder('log')
          .where('log.companyId = :companyId', { companyId })
          .andWhere('log.workerId = :workerId', { workerId: user.userId })
          .andWhere('log.role = :role', { role: WorkLogRole.PACKAGER })
          .andWhere('log.completedAt >= :todayStart', { todayStart })
          .getCount(),
      ]).then(([queueItems, packagingItems, doneItems, doneToday]) => ({
        pickupTasks: 0,
        pickupDoneTasks: 0,
        deliveryTasks: 0,
        queueItems,
        packagingItems,
        doneItems,
        doneToday,
      }));
    }

    return Promise.resolve({
      pickupTasks: 0,
      pickupDoneTasks: 0,
      deliveryTasks: 0,
      queueItems: 0,
    });
  }

  async findAssistantSummary(ref: string, user: AuthUser) {
    void user;
    const companyId = this.tenantService.requireCompanyId();
    const normalized = ref.trim().replace(/^#/, '');

    const relations = [
      'customer',
      'driver',
      'deliveryDriver',
      'items',
    ] as const;
    let order: Order | null = null;

    if (
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        normalized,
      )
    ) {
      order = await this.orderRepo.findOne({
        where: { id: normalized, companyId },
        relations: [...relations],
      });
    } else {
      const num = parseInt(normalized, 10);
      if (!Number.isFinite(num) || num <= 0) {
        throw new BadRequestException('Buyurtma raqami noto‘g‘ri');
      }
      order = await this.orderRepo.findOne({
        where: { companyId, orderNumber: num },
        relations: [...relations],
      });
    }

    if (!order) {
      throw new NotFoundException('Buyurtma topilmadi');
    }
    this.support.assertOrderFulfillmentVisible(order);

    const remaining = Math.max(
      0,
      Number(order.totalAmount) - Number(order.paidAmount),
    );

    const delay = this.buildAssistantDelayContext(order);

    return {
      id: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      fulfillmentMode: order.fulfillmentMode,
      orderType: order.orderType,
      isUrgent: order.isUrgent,
      customerName: order.customer?.fullName ?? null,
      customerId: order.customer?.id ?? null,
      totalAmount: Number(order.totalAmount).toFixed(2),
      paidAmount: Number(order.paidAmount).toFixed(2),
      remainingAmount: remaining.toFixed(2),
      itemCount: order.items?.length ?? 0,
      driverName: order.driver?.fullName ?? null,
      deliveryDriverName: order.deliveryDriver?.fullName ?? null,
      createdAt: order.createdAt?.toISOString?.() ?? order.createdAt,
      pickedUpAt: order.pickedUpAt?.toISOString?.() ?? order.pickedUpAt,
      deliveredAt: order.deliveredAt?.toISOString?.() ?? order.deliveredAt,
      completedAt: order.completedAt?.toISOString?.() ?? order.completedAt,
      deliveryScheduledAt:
        order.deliveryScheduledAt?.toISOString?.() ?? order.deliveryScheduledAt,
      cancelledAt: order.cancelledAt?.toISOString?.() ?? order.cancelledAt,
      cancelReason: order.cancelReason,
      ...delay,
    };
  }

  /** Ochiq (yopilmagan) buyurtmalar xulosasi — AI yordamchi uchun. */

  /** Ochiq (yopilmagan) buyurtmalar xulosasi — AI yordamchi uchun. */
  async getPendingOrdersSummary() {
    const companyId = this.tenantService.requireCompanyId();
    const openStatuses = [
      OrderLifecycleStatus.PENDING,
      OrderLifecycleStatus.IN_TRANSIT,
      OrderLifecycleStatus.QUEUED,
      OrderLifecycleStatus.WASHING,
      OrderLifecycleStatus.PACKAGED,
      OrderLifecycleStatus.READY_FOR_DELIVERY,
      OrderLifecycleStatus.OUT_FOR_DELIVERY,
    ];
    const deliveryOpen = [
      OrderLifecycleStatus.READY_FOR_DELIVERY,
      OrderLifecycleStatus.OUT_FOR_DELIVERY,
    ];

    const [statusRows, totalOpen, lateDelivery, staleOver7Days, expressOpen] =
      await Promise.all([
        this.orderRepo
          .createQueryBuilder('o')
          .select('o.status', 'status')
          .addSelect('COUNT(*)', 'count')
          .where('o.company_id = :companyId', { companyId })
          .andWhere('o.status IN (:...openStatuses)', { openStatuses })
          .groupBy('o.status')
          .getRawMany<{ status: string; count: string }>(),
        this.orderRepo
          .createQueryBuilder('o')
          .where('o.company_id = :companyId', { companyId })
          .andWhere('o.status IN (:...openStatuses)', { openStatuses })
          .getCount(),
        this.orderRepo
          .createQueryBuilder('o')
          .where('o.company_id = :companyId', { companyId })
          .andWhere('o.status IN (:...deliveryOpen)', { deliveryOpen })
          .andWhere('o.delivery_scheduled_at IS NOT NULL')
          .andWhere('o.delivery_scheduled_at < NOW()')
          .getCount(),
        this.orderRepo
          .createQueryBuilder('o')
          .where('o.company_id = :companyId', { companyId })
          .andWhere('o.status IN (:...openStatuses)', { openStatuses })
          .andWhere("o.created_at < NOW() - INTERVAL '7 days'")
          .getCount(),
        this.orderRepo
          .createQueryBuilder('o')
          .where('o.company_id = :companyId', { companyId })
          .andWhere('o.status IN (:...openStatuses)', { openStatuses })
          .andWhere("o.is_urgent OR o.order_type = 'express'")
          .getCount(),
      ]);

    return {
      totalOpen,
      byStatus: statusRows.map((r) => ({
        status: r.status,
        count: Number(r.count),
      })),
      lateDelivery,
      staleOver7Days,
      expressOpen,
    };
  }

  /** Buyurtma kechikish konteksti (AI tahlil uchun). */

  /** Buyurtma kechikish konteksti (AI tahlil uchun). */
  buildAssistantDelayContext(order: Order) {
    const hints: string[] = [];
    let stageStart: Date | null = null;
    const status = order.status;

    switch (status) {
      case OrderLifecycleStatus.PENDING:
        stageStart = order.createdAt;
        hints.push('Olib ketish kutilmoqda — haydovchi qabul vazifasi kerak.');
        break;
      case OrderLifecycleStatus.IN_TRANSIT:
        stageStart =
          order.pickupEnRouteAt ??
          order.pickupDriverAssignedAt ??
          order.createdAt;
        hints.push('Haydovchi yo‘lda — olib ketish jarayonida.');
        if (!order.driverId) hints.push('Haydovchi hali biriktirilmagan.');
        break;
      case OrderLifecycleStatus.QUEUED:
        stageStart = order.pickedUpAt ?? order.storedAt ?? order.createdAt;
        hints.push('Sex navbatida — yuvishni kutmoqda.');
        break;
      case OrderLifecycleStatus.WASHING:
        stageStart = order.pickedUpAt ?? order.createdAt;
        hints.push('Yuvilmoqda.');
        break;
      case OrderLifecycleStatus.PACKAGED:
      case OrderLifecycleStatus.READY_FOR_DELIVERY:
        stageStart = order.pickedUpAt ?? order.createdAt;
        hints.push('Tayyor / yetkazishga tayyor.');
        break;
      case OrderLifecycleStatus.OUT_FOR_DELIVERY:
        stageStart =
          order.deliveryEnRouteAt ??
          order.deliveryDriverAssignedAt ??
          order.pickedUpAt;
        hints.push('Yetkazish yo‘lida.');
        if (!order.deliveryDriverId)
          hints.push('Yetkazuvchi haydovchi biriktirilmagan.');
        break;
      default:
        break;
    }

    const now = Date.now();
    const isDeliveryLate = Boolean(
      order.deliveryScheduledAt &&
      !order.deliveredAt &&
      new Date(order.deliveryScheduledAt).getTime() < now &&
      [
        OrderLifecycleStatus.READY_FOR_DELIVERY,
        OrderLifecycleStatus.OUT_FOR_DELIVERY,
      ].includes(status),
    );
    if (isDeliveryLate) {
      hints.push('Rejalashtirilgan yetkazish vaqti o‘tib ketgan.');
    }

    const stageElapsedMinutes = stageStart
      ? elapsedMinutesSince(stageStart)
      : null;
    if (stageElapsedMinutes != null && stageElapsedMinutes >= 360) {
      hints.push(
        `Joriy bosqichda taxminan ${Math.round(stageElapsedMinutes / 60)} soat o‘tgan.`,
      );
    }

    if (status !== OrderLifecycleStatus.COMPLETED) {
      if (order.isUrgent) {
        hints.push('Shoshilinch buyurtma — birinchi navbatda tugatish kerak.');
      }
      if (order.orderType === OrderType.EXPRESS) {
        hints.push('Tezkor buyurtma — muddati qisqa.');
      }
    }

    const queuedItems =
      order.items?.filter((i) => i.itemStatus === OrderLifecycleStatus.QUEUED)
        .length ?? 0;
    if (queuedItems > 0 && status !== OrderLifecycleStatus.PENDING) {
      hints.push(`Navbatda turgan buyumlar: ${queuedItems} ta.`);
    }

    return {
      delayHints: hints,
      stageElapsedMinutes,
      isDeliveryLate,
    };
  }

  /**
   * Buyurtma tafsiloti. Hisob-kitob yadroda (`support`) — bu yerda faqat
   * kirish nuqtasi, chunki controller va boshqa servislar shu nomni biladi.
   */
  findOne(id: string) {
    return this.support.findOne(id);
  }

  resolveWarehouseStatuses(query: WarehouseQueryDto) {
    const storageStatuses = [
      OrderLifecycleStatus.PENDING_STORAGE,
      OrderLifecycleStatus.IN_STORAGE,
    ];
    return query.status && storageStatuses.includes(query.status)
      ? [query.status]
      : storageStatuses;
  }

  /**
   * Muddat (deadline) ustuni bo'yicha urgency filtri — overdue/today/upcoming.
   * `column` — masalan 'order.expectedRetrievalAt' yoki
   * `COALESCE(order.delivery_scheduled_at, order.promised_at)`.
   */

  /**
   * Muddat (deadline) ustuni bo'yicha urgency filtri — overdue/today/upcoming.
   * `column` — masalan 'order.expectedRetrievalAt' yoki
   * `COALESCE(order.delivery_scheduled_at, order.promised_at)`.
   */
  applyUrgencyFilter(
    qb: SelectQueryBuilder<Order>,
    urgency: 'overdue' | 'today' | 'upcoming' | undefined,
    column: string,
  ) {
    if (!urgency) return;
    const today = resolveDateRange({ period: DateRangePeriod.TODAY });
    if (!today) return;
    if (urgency === 'overdue') {
      qb.andWhere(`${column} < :todayStart`, { todayStart: today.from });
    } else if (urgency === 'today') {
      qb.andWhere(`${column} BETWEEN :todayStart AND :todayEnd`, {
        todayStart: today.from,
        todayEnd: today.to,
      });
    } else if (urgency === 'upcoming') {
      qb.andWhere(`${column} > :todayEnd`, { todayEnd: today.to });
    }
  }

  /** Yetkazish rejasi yoki va’da — urgency filtri/sort uchun. */

  /** Yetkazish rejasi yoki va’da — urgency filtri/sort uchun. */
  effectiveDeadlineSql(alias = 'order'): string {
    // Joyida yuvishda `promised_at` — TASHRIF vaqti, topshirish muddati emas.
    // Yuvuvchi yetib kelgach (`picked_up_at`) u o'z-o'zidan o'tmishda qoladi,
    // shuning uchun bunday buyurtma «kechikkan» deb sanalmasligi kerak: aks
    // holda ish davom etayotgan har bir joyida-yuvish buyurtmasi kechikkanlar
    // ro'yxatini to'ldirib turardi. Muddat signali faqat TASHRIFGACHA.
    return `CASE
      WHEN ${alias}.fulfillment_mode = 'on_site'
        THEN CASE WHEN ${alias}.picked_up_at IS NULL
                  THEN ${alias}.promised_at END
      ELSE COALESCE(${alias}.delivery_scheduled_at, ${alias}.promised_at)
    END`;
  }

  /**
   * Ideal tartib: shoshilinch → kechikkan → bugun → tezkor → standart,
   * so‘ng eng yaqin muddat. `common/utils/order-queue-rank.util.ts` dagi
   * tartib bilan bir xil (TS va SQL bitta manbadan).
   *
   * TypeORM + join + skip/take da orderBy ichidagi CASE/COALESCE ni alias deb
   * o‘qiydi (`"CASE WHEN order" alias was not found`). Shuning uchun barcha
   * murakkab ifodalar addSelect aliasiga chiqariladi, orderBy faqat oddiy nom.
   */

  /**
   * Ideal tartib: shoshilinch → kechikkan → bugun → tezkor → standart,
   * so‘ng eng yaqin muddat. `common/utils/order-queue-rank.util.ts` dagi
   * tartib bilan bir xil (TS va SQL bitta manbadan).
   *
   * TypeORM + join + skip/take da orderBy ichidagi CASE/COALESCE ni alias deb
   * o‘qiydi (`"CASE WHEN order" alias was not found`). Shuning uchun barcha
   * murakkab ifodalar addSelect aliasiga chiqariladi, orderBy faqat oddiy nom.
   */
  applyQueueDeadlineOrder(
    qb: SelectQueryBuilder<Order>,
    deadlineColumn: string,
  ) {
    const today = resolveDateRange({ period: DateRangePeriod.TODAY });
    qb.addSelect(deadlineColumn, 'deadline_sort').addSelect(
      queueRankSql('order'),
      'queue_rank',
    );
    if (!today) {
      qb.orderBy('queue_rank', 'ASC').addOrderBy(
        'deadline_sort',
        'ASC',
        'NULLS LAST',
      );
      return;
    }
    qb.addSelect(
      `CASE
        WHEN ${deadlineColumn} IS NULL THEN 3
        WHEN ${deadlineColumn} < :dlTodayStart THEN 0
        WHEN ${deadlineColumn} <= :dlTodayEnd THEN 1
        ELSE 2
      END`,
      'deadline_rank',
    )
      .setParameter('dlTodayStart', today.from)
      .setParameter('dlTodayEnd', today.to)
      // Shoshilinch muddatdan ham oldinda — «hozir shu bilan shug'ullaning».
      .orderBy('order.isUrgent', 'DESC')
      .addOrderBy('deadline_rank', 'ASC')
      .addOrderBy('queue_rank', 'ASC')
      .addOrderBy('deadline_sort', 'ASC', 'NULLS LAST');
  }

  /** Muddat ustuni bo'yicha overdue/today/upcoming/total sonlarini hisoblaydi. */

  /** Muddat ustuni bo'yicha overdue/today/upcoming/total sonlarini hisoblaydi. */
  async computeUrgencyCounts(
    baseFactory: () => SelectQueryBuilder<Order>,
    column: string,
  ) {
    const today = resolveDateRange({ period: DateRangePeriod.TODAY });
    const [overdue, todayCount, upcoming, total] = await Promise.all([
      today
        ? baseFactory()
            .andWhere(`${column} < :todayStart`, { todayStart: today.from })
            .getCount()
        : Promise.resolve(0),
      today
        ? baseFactory()
            .andWhere(`${column} BETWEEN :todayStart AND :todayEnd`, {
              todayStart: today.from,
              todayEnd: today.to,
            })
            .getCount()
        : Promise.resolve(0),
      today
        ? baseFactory()
            .andWhere(`${column} > :todayEnd`, { todayEnd: today.to })
            .getCount()
        : Promise.resolve(0),
      baseFactory().getCount(),
    ]);
    return { overdue, today: todayCount, upcoming, total };
  }

  /** Olib berish muddati bo'yicha filtr (expected_retrieval_at). */

  /** Olib berish muddati bo'yicha filtr (expected_retrieval_at). */
  applyWarehouseUrgency(
    qb: SelectQueryBuilder<Order>,
    urgency: WarehouseQueryDto['urgency'],
  ) {
    this.applyUrgencyFilter(qb, urgency, 'order.expectedRetrievalAt');
  }

  /**
   * «Ish jarayoni» menyusidagi navbat badge'lari.
   * Faqat qo'l tegishi kutilayotgan ishlar sanaladi — kuzatuv doskalari (sex,
   * logistika) uchun badge chiqarilmaydi.
   */

  /**
   * «Ish jarayoni» menyusidagi navbat badge'lari.
   * Faqat qo'l tegishi kutilayotgan ishlar sanaladi — kuzatuv doskalari (sex,
   * logistika) uchun badge chiqarilmaydi.
   */
  async getOpsQueueCounts(user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();

    const countByStatus = (status: OrderLifecycleStatus) =>
      this.orderRepo
        .createQueryBuilder('order')
        .where('order.companyId = :companyId', { companyId })
        .andWhere('order.status = :status', { status })
        .getCount();

    const urgencyByStatus = (status: OrderLifecycleStatus, column: string) =>
      this.computeUrgencyCounts(
        () =>
          this.orderRepo
            .createQueryBuilder('order')
            .where('order.companyId = :companyId', { companyId })
            .andWhere('order.status = :status', { status }),
        column,
      );

    // Har kim faqat o'zi ochadigan sahifalarning sonini oladi.
    const canIntake = await this.companyPermissions.can(
      companyId,
      user.userId,
      user.role,
      COMPANY_ACTIONS.INTAKE_CONFIRM,
    );
    const canWarehouse =
      user.role === UserRole.COMPANY_ADMIN ||
      user.role === UserRole.OPERATOR ||
      (await this.companyPermissions.can(
        companyId,
        user.userId,
        user.role,
        COMPANY_ACTIONS.WAREHOUSE_PLACE,
      ));
    const canQueues = [
      UserRole.COMPANY_ADMIN,
      UserRole.OPERATOR,
      UserRole.PACKAGER,
    ].includes(user.role);

    const closedStatuses = [
      OrderLifecycleStatus.COMPLETED,
      OrderLifecycleStatus.CANCELLED,
    ];

    const [
      urgent,
      open,
      express,
      overdueCounts,
      intake,
      ready,
      warehouse,
      readyUrgency,
      warehouseUrgency,
    ] = await Promise.all([
      // Shoshilinch — ruxsatga bog'liq emas: buyurtmalar ro'yxati hamma
      // rolga ochiq, sidebar badge'i shu songa tayanadi.
      this.orderRepo
        .createQueryBuilder('order')
        .where('order.companyId = :companyId', { companyId })
        .andWhere('order.isUrgent = true')
        .andWhere('order.status NOT IN (:...closed)', {
          closed: closedStatuses,
        })
        .getCount(),
      // Jarayonda — yopilmaganlar. Tez-filtr chipi shu songa tayanadi.
      this.orderRepo
        .createQueryBuilder('order')
        .where('order.companyId = :companyId', { companyId })
        .andWhere('order.status NOT IN (:...openClosed)', {
          openClosed: closedStatuses,
        })
        .getCount(),
      // Tezkor — hali yopilmagan express.
      this.orderRepo
        .createQueryBuilder('order')
        .where('order.companyId = :companyId', { companyId })
        .andWhere('order.orderType = :expressType', {
          expressType: OrderType.EXPRESS,
        })
        .andWhere('order.status NOT IN (:...expressClosed)', {
          expressClosed: closedStatuses,
        })
        .getCount(),
      // Kechikkan — yopilmagan + muddati o'tgan (filtr bilan bir xil).
      this.computeUrgencyCounts(
        () =>
          this.orderRepo
            .createQueryBuilder('order')
            .where('order.companyId = :companyId', { companyId })
            .andWhere('order.status NOT IN (:...overdueClosed)', {
              overdueClosed: closedStatuses,
            }),
        this.effectiveDeadlineSql('order'),
      ),
      canIntake
        ? this.orderRepo
            .createQueryBuilder('order')
            .where('order.companyId = :companyId', { companyId })
            .andWhere(
              `(order.status = :pendingIntake OR (order.status = :customerPending AND order.pickupMode = :customerPickup AND order.fulfillmentMode = :workshopMode))`,
              {
                pendingIntake: OrderLifecycleStatus.PENDING_INTAKE,
                customerPending: OrderLifecycleStatus.PENDING,
                customerPickup: OrderLogisticsMode.CUSTOMER,
                workshopMode: OrderFulfillmentMode.WORKSHOP,
              },
            )
            .getCount()
        : undefined,
      canQueues ? countByStatus(OrderLifecycleStatus.PACKAGED) : undefined,
      canWarehouse
        ? countByStatus(OrderLifecycleStatus.PENDING_STORAGE)
        : undefined,
      canQueues
        ? urgencyByStatus(
            OrderLifecycleStatus.READY_FOR_DELIVERY,
            'order.deliveryScheduledAt',
          )
        : undefined,
      canWarehouse
        ? urgencyByStatus(
            OrderLifecycleStatus.IN_STORAGE,
            'order.expectedRetrievalAt',
          )
        : undefined,
    ]);

    return {
      urgent,
      open,
      express,
      overdue: overdueCounts.overdue,
      intake,
      ready,
      readyOverdue: readyUrgency?.overdue,
      warehouse,
      warehouseOverdue: warehouseUrgency?.overdue,
    };
  }

  /** Ombor sahifasi: operator/admin doim, qolganlari sozlamadan. */

  /** Ombor sahifasi: operator/admin doim, qolganlari sozlamadan. */
  async assertWarehouseAccess(user: AuthUser): Promise<void> {
    if (
      user.role === UserRole.COMPANY_ADMIN ||
      user.role === UserRole.OPERATOR
    ) {
      return;
    }
    const allowed = await this.companyPermissions.can(
      this.tenantService.requireCompanyId(),
      user.userId,
      user.role,
      COMPANY_ACTIONS.WAREHOUSE_PLACE,
    );
    if (!allowed) {
      throw new ForbiddenException("Ombor sahifasiga ruxsat yo'q");
    }
  }

  /** Ombordagi olib berish muddati bo'yicha sonlar (chip badge'lari uchun). */

  /** Ombordagi olib berish muddati bo'yicha sonlar (chip badge'lari uchun). */
  async getWarehouseCounts(query: WarehouseQueryDto, user: AuthUser) {
    await this.assertWarehouseAccess(user);
    const companyId = this.tenantService.requireCompanyId();
    const statuses = this.resolveWarehouseStatuses(query);
    return this.computeUrgencyCounts(
      () =>
        this.orderRepo
          .createQueryBuilder('order')
          .where('order.companyId = :companyId', { companyId })
          .andWhere('order.status IN (:...statuses)', { statuses }),
      'order.expectedRetrievalAt',
    );
  }

  /** Ombor navbati — PENDING_STORAGE va IN_STORAGE buyurtmalar. */

  /** Ombor navbati — PENDING_STORAGE va IN_STORAGE buyurtmalar. */
  async findWarehouseQueue(query: WarehouseQueryDto, user: AuthUser) {
    await this.assertWarehouseAccess(user);
    const companyId = this.tenantService.requireCompanyId();
    const { page, limit, skip } = resolvePagination(query);

    const statuses = this.resolveWarehouseStatuses(query);

    const qb = this.orderRepo
      .createQueryBuilder('order')
      .leftJoinAndSelect('order.customer', 'customer')
      .leftJoinAndSelect('order.storedBy', 'storedBy')
      .leftJoinAndSelect('order.items', 'items')
      .leftJoinAndSelect('items.service', 'service')
      .where('order.companyId = :companyId', { companyId })
      .andWhere('order.status IN (:...statuses)', { statuses });

    this.applyWarehouseUrgency(qb, query.urgency);

    if (query.search?.trim()) {
      const pattern = `%${query.search.trim()}%`;
      qb.andWhere(
        new Brackets((sub) => {
          sub
            .where('customer.fullName ILIKE :pattern', { pattern })
            .orWhere('order.warehouseLocation ILIKE :pattern', { pattern })
            .orWhere('CAST(order.orderNumber AS TEXT) LIKE :pattern', {
              pattern,
            });
        }),
      );
    }

    qb.orderBy('order.expectedRetrievalAt', 'ASC', 'NULLS LAST')
      .addOrderBy('order.storedAt', 'ASC', 'NULLS LAST')
      .addOrderBy('order.createdAt', 'ASC')
      .skip(skip)
      .take(limit);

    return qb.getManyAndCount().then(([data, total]) =>
      buildPaginatedResult(
        data.map((order) => ({
          id: order.id,
          orderNumber: order.orderNumber,
          status: order.status,
          orderType: order.orderType,
          isUrgent: order.isUrgent,
          urgentReason: order.urgentReason,
          promisedAt: order.promisedAt,
          totalAmount: order.totalAmount,
          servicePriceOverrides: order.servicePriceOverrides ?? null,
          customer: order.customer
            ? {
                id: order.customer.id,
                fullName: order.customer.fullName,
                phoneNumber: order.customer.phoneNumber,
                address: order.customer.address,
              }
            : null,
          items: (order.items ?? []).map((item) => ({
            id: item.id,
            shortId: item.shortId,
            serviceId: item.serviceId,
            itemStatus: item.itemStatus,
            serviceName: item.service?.name ?? '',
            unitType: item.service?.unitType ?? null,
            servicePricePerUnit: item.service?.pricePerUnit ?? null,
            unitPrice: item.unitPrice,
            quantity: item.quantity,
            area: item.area,
            width: item.width,
            length: item.length,
            rackNumber: item.rackNumber,
            dryingLocation: item.dryingLocation,
            intakeLocation: order.intakeLocation,
          })),
          itemCount: order.items?.length ?? 0,
          warehouseLocation: order.warehouseLocation,
          storageReason: order.storageReason,
          storedAt: order.storedAt,
          expectedRetrievalAt: order.expectedRetrievalAt,
          storedByName: order.storedBy?.fullName ?? null,
          notes: order.notes,
        })),
        total,
        page,
        limit,
      ),
    );
  }

  /** Sexga qabul qilish navbati sonlari (badge + tab). */

  /** Sexga qabul qilish navbati sonlari (badge + tab). */
  async getIntakeCount() {
    const companyId = this.tenantService.requireCompanyId();
    const baseQb = () =>
      this.orderRepo
        .createQueryBuilder('order')
        .where('order.companyId = :companyId', { companyId })
        .andWhere('order.status = :status', {
          status: OrderLifecycleStatus.PENDING_INTAKE,
        });

    const countByIntent = async (intent: 'pickup' | 'rework' | 'returned') => {
      const qb = baseQb();
      this.applyIntakeIntentFilter(qb, intent);
      return qb.getCount();
    };

    const customerWaitingQb = () => {
      const qb = this.orderRepo
        .createQueryBuilder('order')
        .where('order.companyId = :companyId', { companyId });
      this.applyCustomerWaitingIntakeFilter(qb);
      return qb;
    };

    const [pickup, rework, returned, customer] = await Promise.all([
      countByIntent('pickup'),
      countByIntent('rework'),
      countByIntent('returned'),
      customerWaitingQb().getCount(),
    ]);

    return {
      count: pickup + rework + returned + customer,
      pickup,
      rework,
      returned,
      customer,
    };
  }

  /** Mijoz o‘zi olib kelishi kutilayotgan sex buyurtmalari. */

  /** Mijoz o‘zi olib kelishi kutilayotgan sex buyurtmalari. */
  applyCustomerWaitingIntakeFilter(qb: SelectQueryBuilder<Order>) {
    qb.andWhere('order.status = :customerPending', {
      customerPending: OrderLifecycleStatus.PENDING,
    })
      .andWhere('order.pickupMode = :customerPickup', {
        customerPickup: OrderLogisticsMode.CUSTOMER,
      })
      .andWhere('order.fulfillmentMode = :workshopMode', {
        workshopMode: OrderFulfillmentMode.WORKSHOP,
      });
  }

  /** Qabul niyati bo'yicha filtr (tab va eski granular filtrlar). */

  /** Qabul niyati bo'yicha filtr (tab va eski granular filtrlar). */
  applyIntakeIntentFilter(qb: SelectQueryBuilder<Order>, intent: string) {
    if (intent === 'customer') {
      this.applyCustomerWaitingIntakeFilter(qb);
      return;
    }
    if (intent === 'pickup') {
      qb.andWhere('order.intakeReason = :r', { r: OrderIntakeReason.PICKUP });
    } else if (intent === 'rework') {
      qb.andWhere(
        new Brackets((sub) => {
          sub
            .where('order.intakeReason = :rework', {
              rework: OrderIntakeReason.REWORK,
            })
            .orWhere(
              "order.intakeReason = :na AND order.intakeDisposition = 'rewash'",
              { na: OrderIntakeReason.NOT_ACCEPTED },
            );
        }),
      );
    } else if (intent === 'returned') {
      qb.andWhere(
        new Brackets((sub) => {
          sub
            .where(
              "order.intakeReason = :na AND order.intakeDisposition = 'storage'",
              { na: OrderIntakeReason.NOT_ACCEPTED },
            )
            .orWhere(
              "order.intakeReason = :na AND order.intakeDisposition = 'reschedule'",
              { na: OrderIntakeReason.NOT_ACCEPTED },
            )
            .orWhere(
              'order.intakeReason = :na AND order.intakeDisposition IS NULL',
              { na: OrderIntakeReason.NOT_ACCEPTED },
            );
        }),
      );
    } else if (intent === 'storage') {
      qb.andWhere(
        "order.intakeReason = :na AND order.intakeDisposition = 'storage'",
        { na: OrderIntakeReason.NOT_ACCEPTED },
      );
    } else if (intent === 'reschedule') {
      qb.andWhere(
        "order.intakeReason = :na AND order.intakeDisposition = 'reschedule'",
        { na: OrderIntakeReason.NOT_ACCEPTED },
      );
    } else if (intent === 'unknown') {
      qb.andWhere(
        'order.intakeReason = :na AND order.intakeDisposition IS NULL',
        { na: OrderIntakeReason.NOT_ACCEPTED },
      );
    }
  }

  /** Sexga qabul navbati — PENDING_INTAKE + mijoz o‘zi olib kelishi kutilayotganlar. */

  /** Sexga qabul navbati — PENDING_INTAKE + mijoz o‘zi olib kelishi kutilayotganlar. */
  async findIntakeQueue(query: IntakeQueryDto, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const { page, limit, skip } = resolvePagination(query);

    const qb = this.orderRepo
      .createQueryBuilder('order')
      .leftJoinAndSelect('order.customer', 'customer')
      .leftJoinAndSelect('order.driver', 'driver')
      .leftJoinAndSelect('order.items', 'items')
      .leftJoinAndSelect('items.service', 'service')
      .leftJoinAndSelect('order.payments', 'payments')
      .where('order.companyId = :companyId', { companyId });

    if (query.intent === 'customer') {
      this.applyCustomerWaitingIntakeFilter(qb);
    } else if (query.intent) {
      qb.andWhere('order.status = :status', {
        status: OrderLifecycleStatus.PENDING_INTAKE,
      });
      this.applyIntakeIntentFilter(qb, query.intent);
    } else {
      // Barchasi: haydovchi keltirganlar + mijoz kutilayotganlar.
      qb.andWhere(
        `(order.status = :pendingIntake OR (order.status = :customerPending AND order.pickupMode = :customerPickup AND order.fulfillmentMode = :workshopMode))`,
        {
          pendingIntake: OrderLifecycleStatus.PENDING_INTAKE,
          customerPending: OrderLifecycleStatus.PENDING,
          customerPickup: OrderLogisticsMode.CUSTOMER,
          workshopMode: OrderFulfillmentMode.WORKSHOP,
        },
      );
    }

    if (query.search?.trim()) {
      const pattern = `%${query.search.trim()}%`;
      qb.andWhere(
        new Brackets((sub) => {
          sub
            .where('customer.fullName ILIKE :pattern', { pattern })
            .orWhere('CAST(order.orderNumber AS TEXT) LIKE :pattern', {
              pattern,
            });
        }),
      );
    }

    applyQueueRankOrder(qb)
      .addOrderBy('order.updatedAt', 'ASC')
      .skip(skip)
      .take(limit);

    return qb.getManyAndCount().then(([data, total]) =>
      buildPaginatedResult(
        data.map((order) => this.mapIntakeOrder(order, user.userId)),
        total,
        page,
        limit,
      ),
    );
  }

  mapIntakeOrder(order: Order, userId?: string) {
    const payments = order.payments ?? [];
    const pendingAdvancePay = payments.find(
      (pay) =>
        pay.type === PaymentType.ADVANCE &&
        pay.status === PaymentStatus.PENDING &&
        (!userId || pay.collectedById === userId),
    );
    return {
      id: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      orderType: order.orderType,
      isUrgent: order.isUrgent,
      urgentReason: order.urgentReason,
      promisedAt: order.promisedAt,
      pickupMode: order.pickupMode,
      intakeReason: order.intakeReason,
      intakeDisposition: order.intakeDisposition,
      customer: order.customer
        ? {
            id: order.customer.id,
            fullName: order.customer.fullName,
            phoneNumber: order.customer.phoneNumber,
            address: order.customer.address,
          }
        : null,
      driverName: order.driver?.fullName ?? null,
      servicePriceOverrides: order.servicePriceOverrides ?? null,
      totalAmount: order.totalAmount,
      paidAmount: order.paidAmount,
      waivedAmount: order.waivedAmount,
      discountType: order.discountType,
      discountPercent: order.discountPercent,
      discountValue: order.discountValue,
      hasAdvance: payments.some((pay) => pay.type === PaymentType.ADVANCE),
      advanceTotal: payments
        .filter((pay) => pay.type === PaymentType.ADVANCE)
        .reduce((sum, pay) => sum + Number(pay.amount), 0)
        .toFixed(2),
      pendingAdvance: pendingAdvancePay
        ? {
            id: pendingAdvancePay.id,
            amount: pendingAdvancePay.amount,
            paymentMethod: pendingAdvancePay.paymentMethod,
            receiptUrl: pendingAdvancePay.receiptUrl ?? null,
          }
        : null,
      items: (order.items ?? []).map((item) => ({
        id: item.id,
        shortId: item.shortId,
        serviceId: item.serviceId,
        itemStatus: item.itemStatus,
        serviceName: item.service?.name ?? '',
        unitType: item.service?.unitType ?? null,
        servicePricePerUnit: item.service?.pricePerUnit ?? null,
        unitPrice: item.unitPrice,
        quantity: item.quantity,
        area: item.area,
        width: item.width,
        length: item.length,
        isRewash: item.isRewash,
        defectNote: item.defectNote,
        defectPhotos: item.defectPhotos ?? [],
        rewashReason: item.rewashReason,
        rewashCategory: item.rewashCategory,
        rewashExtraCategories: item.rewashExtraCategories ?? [],
        rewashPhotos: item.rewashPhotos ?? [],
      })),
      itemCount: order.items?.length ?? 0,
      storageReason: order.storageReason,
      expectedRetrievalAt: order.expectedRetrievalAt,
      notes: order.notes,
      createdAt: order.createdAt,
    };
  }

  /**
   * Sexga qabul qilishni tasdiqlaydi (admin/qadoqlovchi). Buyum qaysi sababdan
   * kelganiga (intakeReason) qarab keyingi bosqichga marshrutlanadi:
   * - pickup  → QUEUED (yuvish navbati), yuvuvchilarga xabar.
   * - rework  → QUEUED (rewash), o'sha yuvuvchilarga «Qayta yuvish kerak».
   * - not_accepted → dto.disposition: storage | rewash | reschedule.
   */

  /**
   * Reja tablar — ofis; sexdan berish / counts — dispatch_confirm yoki ofis.
   */
  async assertOperatorReadyAccess(
    user: AuthUser,
    scheduled: OperatorReadyQueryDto['scheduled'] | 'counts',
  ): Promise<void> {
    const isOffice =
      user.role === UserRole.COMPANY_ADMIN || user.role === UserRole.OPERATOR;
    if (scheduled === 'dispatch' || scheduled === 'counts') {
      if (isOffice) return;
      const allowed = await this.companyPermissions.can(
        this.tenantService.requireCompanyId(),
        user.userId,
        user.role,
        COMPANY_ACTIONS.DISPATCH_CONFIRM,
      );
      if (!allowed) {
        throw new ForbiddenException("Sexdan berish sahifasiga ruxsat yo'q");
      }
      return;
    }
    if (!isOffice) {
      throw new ForbiddenException(
        'Yetkazishni rejalashtirish faqat operator/rahbar uchun',
      );
    }
  }

  resolveOperatorReadyStatuses(
    scheduled: OperatorReadyQueryDto['scheduled'],
  ): OrderLifecycleStatus[] {
    if (scheduled === 'unscheduled') return [OrderLifecycleStatus.PACKAGED];
    if (scheduled === 'scheduled') {
      return [OrderLifecycleStatus.READY_FOR_DELIVERY];
    }
    if (scheduled === 'dispatch') {
      return [
        OrderLifecycleStatus.PACKAGED,
        OrderLifecycleStatus.READY_FOR_DELIVERY,
      ];
    }
    return [
      OrderLifecycleStatus.PACKAGED,
      OrderLifecycleStatus.READY_FOR_DELIVERY,
    ];
  }

  /**
   * Tayyor buyurtmalar sonlari: rejalashtirilmagan / rejalashtirilgan /
   * sexdan berish kutilmoqda + muddat chiplari.
   */

  /**
   * Tayyor buyurtmalar sonlari: rejalashtirilmagan / rejalashtirilgan /
   * sexdan berish kutilmoqda + muddat chiplari.
   */
  async getOperatorReadyCounts(user: AuthUser) {
    await this.assertOperatorReadyAccess(user, 'counts');
    const companyId = this.tenantService.requireCompanyId();

    const base = () =>
      this.orderRepo
        .createQueryBuilder('order')
        .where('order.companyId = :companyId', { companyId })
        .andWhere('order.fulfillmentMode = :workshopMode', {
          workshopMode: OrderFulfillmentMode.WORKSHOP,
        });

    const [unscheduled, scheduled, dispatchDriver, dispatchCustomer, urgency] =
      await Promise.all([
        // Haydovchi yetkazadi, hali reja yo‘q; mijoz olib ketadigani — dispatchda.
        base()
          .andWhere('order.status = :packaged', {
            packaged: OrderLifecycleStatus.PACKAGED,
          })
          .andWhere(
            '(order.deliveryMode IS NULL OR order.deliveryMode = :driverMode)',
            { driverMode: OrderLogisticsMode.DRIVER },
          )
          .getCount(),
        // Rejalashtirilgan va sexdan ALLAQACHON berilgan.
        base()
          .andWhere('order.status = :ready', {
            ready: OrderLifecycleStatus.READY_FOR_DELIVERY,
          })
          .andWhere('order.workshopReleasedAt IS NOT NULL')
          .getCount(),
        // Sexdan berish — haydovchiga (dual).
        base()
          .andWhere('order.workshopReleasedAt IS NULL')
          .andWhere('order.status = :ready', {
            ready: OrderLifecycleStatus.READY_FOR_DELIVERY,
          })
          .andWhere(
            '(order.deliveryMode IS NULL OR order.deliveryMode = :driverMode)',
            { driverMode: OrderLogisticsMode.DRIVER },
          )
          .getCount(),
        // Sexdan berish — mijoz o‘zi olib ketadi.
        base()
          .andWhere('order.workshopReleasedAt IS NULL')
          .andWhere('order.deliveryMode = :customerMode', {
            customerMode: OrderLogisticsMode.CUSTOMER,
          })
          .andWhere('order.status IN (:...custStatuses)', {
            custStatuses: [
              OrderLifecycleStatus.PACKAGED,
              OrderLifecycleStatus.READY_FOR_DELIVERY,
            ],
          })
          .getCount(),
        this.computeUrgencyCounts(
          () =>
            base()
              .andWhere('order.status = :status', {
                status: OrderLifecycleStatus.READY_FOR_DELIVERY,
              })
              .andWhere('order.workshopReleasedAt IS NOT NULL'),
          this.effectiveDeadlineSql('order'),
        ),
      ]);

    return {
      unscheduled,
      scheduled,
      dispatch: dispatchDriver + dispatchCustomer,
      dispatchDriver,
      dispatchCustomer,
      urgency,
    };
  }

  async findOperatorReadyQueue(query: OperatorReadyQueryDto, user: AuthUser) {
    await this.assertOperatorReadyAccess(user, query.scheduled);
    const companyId = this.tenantService.requireCompanyId();
    const { page, limit, skip } = resolvePagination(query);

    const tab = query.scheduled ?? 'unscheduled';
    const isScheduled = tab === 'scheduled';
    const isDispatch = tab === 'dispatch';
    const statuses = this.resolveOperatorReadyStatuses(tab);
    const deadlineCol = this.effectiveDeadlineSql('order');

    const qb = this.orderRepo
      .createQueryBuilder('order')
      .leftJoinAndSelect('order.customer', 'customer')
      .leftJoinAndSelect('order.deliveryDriver', 'deliveryDriver')
      .leftJoinAndSelect('order.items', 'items')
      .leftJoinAndSelect('items.service', 'service')
      .leftJoinAndSelect('order.payments', 'payments')
      .where('order.companyId = :companyId', { companyId })
      .andWhere('order.fulfillmentMode = :workshopMode', {
        workshopMode: OrderFulfillmentMode.WORKSHOP,
      })
      .andWhere('order.status IN (:...statuses)', { statuses });

    if (tab === 'unscheduled') {
      qb.andWhere(
        '(order.deliveryMode IS NULL OR order.deliveryMode = :driverMode)',
        { driverMode: OrderLogisticsMode.DRIVER },
      );
    } else if (isScheduled) {
      qb.andWhere('order.workshopReleasedAt IS NOT NULL');
    } else if (isDispatch) {
      qb.andWhere('order.workshopReleasedAt IS NULL');
      if (query.deliveryMode === 'customer') {
        qb.andWhere('order.deliveryMode = :customerMode', {
          customerMode: OrderLogisticsMode.CUSTOMER,
        });
        qb.andWhere('order.status IN (:...custStatuses)', {
          custStatuses: [
            OrderLifecycleStatus.PACKAGED,
            OrderLifecycleStatus.READY_FOR_DELIVERY,
          ],
        });
      } else if (query.deliveryMode === 'driver') {
        qb.andWhere('order.status = :ready', {
          ready: OrderLifecycleStatus.READY_FOR_DELIVERY,
        });
        qb.andWhere(
          '(order.deliveryMode IS NULL OR order.deliveryMode = :driverMode)',
          { driverMode: OrderLogisticsMode.DRIVER },
        );
      } else {
        qb.andWhere(
          new Brackets((sub) => {
            sub
              .where(
                'order.status = :ready AND (order.deliveryMode IS NULL OR order.deliveryMode = :driverMode)',
                {
                  ready: OrderLifecycleStatus.READY_FOR_DELIVERY,
                  driverMode: OrderLogisticsMode.DRIVER,
                },
              )
              .orWhere(
                'order.status IN (:...custStatuses) AND order.deliveryMode = :customerMode',
                {
                  custStatuses: [
                    OrderLifecycleStatus.PACKAGED,
                    OrderLifecycleStatus.READY_FOR_DELIVERY,
                  ],
                  customerMode: OrderLogisticsMode.CUSTOMER,
                },
              );
          }),
        );
      }
    }

    if (query.orderType) {
      qb.andWhere('order.orderType = :orderType', {
        orderType: query.orderType,
      });
    }
    if (query.urgent) {
      qb.andWhere('order.isUrgent = true');
    }

    // Muddat — yetkazish rejasi yoki va’da.
    this.applyUrgencyFilter(qb, query.urgency, deadlineCol);

    // Yaratilgan sana filtri faqat rejalashtirilmagan tab uchun ishlatiladi.
    if (!isScheduled && !isDispatch) {
      const dateRange = resolveDateRange(query);
      if (dateRange) {
        qb.andWhere('order.createdAt BETWEEN :dateFrom AND :dateTo', {
          dateFrom: dateRange.from,
          dateTo: dateRange.to,
        });
      }
    }

    if (query.search?.trim()) {
      const pattern = `%${query.search.trim()}%`;
      qb.andWhere(
        new Brackets((sub) => {
          sub
            .where('customer.fullName ILIKE :pattern', { pattern })
            .orWhere('CAST(order.orderNumber AS TEXT) LIKE :pattern', {
              pattern,
            });
        }),
      );
    }

    this.applyQueueDeadlineOrder(qb, deadlineCol);
    qb.addOrderBy('order.createdAt', 'ASC');
    qb.skip(skip).take(limit);

    return qb.getManyAndCount().then(([data, total]) =>
      buildPaginatedResult(
        data.map((order) => ({
          id: order.id,
          orderNumber: order.orderNumber,
          status: order.status,
          orderType: order.orderType,
          isUrgent: order.isUrgent,
          urgentReason: order.urgentReason,
          promisedAt: order.promisedAt,
          totalAmount: order.totalAmount,
          subtotalAmount: order.subtotalAmount,
          discountType: order.discountType,
          discountPercent: order.discountPercent,
          discountValue: order.discountValue,
          paidAmount: order.paidAmount,
          waivedAmount: order.waivedAmount,
          hasAdvance: (order.payments ?? []).some(
            (pay) => pay.type === PaymentType.ADVANCE,
          ),
          advanceTotal: (order.payments ?? [])
            .filter((pay) => pay.type === PaymentType.ADVANCE)
            .reduce((sum, pay) => sum + Number(pay.amount), 0)
            .toFixed(2),
          servicePriceOverrides: order.servicePriceOverrides ?? null,
          workshopReleasedAt: order.workshopReleasedAt,
          workshopDispatchStaffAt: order.workshopDispatchStaffAt,
          workshopDispatchDriverAt: order.workshopDispatchDriverAt,
          customer: order.customer
            ? {
                id: order.customer.id,
                fullName: order.customer.fullName,
                phoneNumber: order.customer.phoneNumber,
                address: order.customer.address,
                locationLat: order.customer.locationLat,
                locationLng: order.customer.locationLng,
              }
            : null,
          items: (order.items ?? []).map((item) => ({
            id: item.id,
            shortId: item.shortId,
            serviceId: item.serviceId,
            itemStatus: item.itemStatus,
            serviceName: item.service?.name ?? '',
            unitType: item.service?.unitType ?? null,
            servicePricePerUnit: item.service?.pricePerUnit ?? null,
            unitPrice: item.unitPrice,
            quantity: item.quantity,
            area: item.area,
            width: item.width,
            length: item.length,
            rackNumber: item.rackNumber,
            dryingLocation: item.dryingLocation,
            intakeLocation: order.intakeLocation,
          })),
          itemCount: order.items?.length ?? 0,
          deliveryMode: order.deliveryMode,
          deliveryDriverId: order.deliveryDriverId,
          deliveryDriverName: order.deliveryDriver?.fullName ?? null,
          deliveryScheduledAt: order.deliveryScheduledAt,
          deliveryNotes: order.deliveryNotes,
          notes: order.notes,
          driverNote: order.driverNote,
        })),
        total,
        page,
        limit,
      ),
    );
  }

  countOnSiteTasks(
    userId: string,
    stage: 'pool' | 'assigned' | 'en_route' | 'working' | 'done',
  ): Promise<number> {
    const companyId = this.tenantService.requireCompanyId();
    const qb = this.orderRepo
      .createQueryBuilder('order')
      .where('order.companyId = :companyId', { companyId });
    this.support.applyOnSiteTasksStageFilter(qb, userId, stage);
    return qb.getCount();
  }

  async lookupByShortId(shortId: string) {
    const companyId = this.tenantService.requireCompanyId();
    const item = await this.itemRepo.findOne({
      where: { companyId, shortId },
      relations: ['order', 'order.customer', 'service'],
    });
    if (!item) {
      throw new NotFoundException('Buyum topilmadi');
    }

    return {
      shortId: item.shortId,
      itemId: item.id,
      orderId: item.order.id,
      itemStatus: item.itemStatus,
      customerFullName: item.order.customer.fullName,
      orderNumber: item.order.orderNumber,
      serviceName: item.service.name,
      rackNumber: item.rackNumber,
      nextStatus: getNextItemStatusForRole(
        TenantContext.getRole() as UserRole,
        item.itemStatus,
      ),
    };
  }

  normalizeDriverTaskQuery(query: DriverTasksQueryDto): {
    phase: 'pickup' | 'delivery';
    stage?: string;
  } {
    let phase: 'pickup' | 'delivery' = 'pickup';
    if (query.phase === 'delivery') phase = 'delivery';
    let stage = query.stage;

    if (query.phase === 'pickup-done') {
      phase = 'pickup';
      stage = 'picked_up';
    }

    return { phase, stage };
  }

  normalizePickupStage(
    stage?: string,
  ): 'pool' | 'assigned' | 'en_route' | 'in_van' | 'picked_up' {
    if (
      stage === 'assigned' ||
      stage === 'en_route' ||
      stage === 'in_van' ||
      stage === 'picked_up'
    ) {
      return stage;
    }
    if (stage === 'pending') return 'pool';
    return 'pool';
  }

  normalizeDeliveryStage(
    stage?: string,
  ): 'pool' | 'assigned' | 'en_route' | 'delivered' {
    if (stage === 'delivering' || stage === 'en_route') return 'en_route';
    if (stage === 'assigned') return 'assigned';
    if (stage === 'delivered') return 'delivered';
    if (stage === 'scheduled') return 'pool';
    return 'pool';
  }

  applyDriverTasksPhaseFilter(
    qb: SelectQueryBuilder<Order>,
    userId: string,
    phase: 'pickup' | 'delivery',
    stage?: string,
  ): void {
    qb.andWhere('order.fulfillmentMode = :workshopMode', {
      workshopMode: OrderFulfillmentMode.WORKSHOP,
    });
    if (phase === 'pickup') {
      const pickupStage = this.normalizePickupStage(stage);
      qb.andWhere('order.pickupMode = :pickupMode', {
        pickupMode: OrderLogisticsMode.DRIVER,
      });
      if (pickupStage === 'picked_up') {
        qb.andWhere('order.driverId = :driverId', {
          driverId: userId,
        }).andWhere('order.status NOT IN (:...excludeStatuses)', {
          excludeStatuses: [
            OrderLifecycleStatus.PENDING,
            OrderLifecycleStatus.IN_TRANSIT,
            OrderLifecycleStatus.COMPLETED,
          ],
        });
        return;
      }

      if (pickupStage === 'en_route' || pickupStage === 'in_van') {
        qb.andWhere('order.status = :status', {
          status: OrderLifecycleStatus.IN_TRANSIT,
        });
        qb.andWhere('order.driverId = :driverId', { driverId: userId });
        // Mashinada = haydovchi «Mashinaga oldim» bosgan. Saqlangan buyum
        // hali Yo‘lda qoladi (tahrir/avans mijoz eshigida).
        if (pickupStage === 'in_van') {
          qb.andWhere('order.pickupInVanAt IS NOT NULL');
        } else {
          qb.andWhere('order.pickupInVanAt IS NULL');
        }
        return;
      }

      qb.andWhere('order.status = :status', {
        status: OrderLifecycleStatus.PENDING,
      });
      if (pickupStage === 'pool') {
        qb.andWhere('order.driverId IS NULL');
      } else {
        qb.andWhere('order.driverId = :driverId', { driverId: userId });
      }
      return;
    }

    const deliveryStage = this.normalizeDeliveryStage(stage);
    qb.andWhere('order.deliveryMode = :deliveryMode', {
      deliveryMode: OrderLogisticsMode.DRIVER,
    });

    if (deliveryStage === 'delivered') {
      qb.andWhere('order.deliveryDriverId = :driverId', { driverId: userId })
        .andWhere('order.status IN (:...deliveredStatuses)', {
          deliveredStatuses: [
            OrderLifecycleStatus.OUT_FOR_DELIVERY,
            OrderLifecycleStatus.COMPLETED,
          ],
        })
        .andWhere(
          `NOT EXISTS (
          SELECT 1 FROM order_items di
          WHERE di.order_id = "order"."id"
            AND di.company_id = "order"."company_id"
            AND di.item_status != :completedItemStatus
        )`,
          { completedItemStatus: OrderLifecycleStatus.COMPLETED },
        );
      return;
    }

    if (deliveryStage === 'en_route') {
      qb.andWhere('order.deliveryDriverId = :driverId', { driverId: userId })
        .andWhere('order.status = :status', {
          status: OrderLifecycleStatus.OUT_FOR_DELIVERY,
        })
        .andWhere(
          `EXISTS (
          SELECT 1 FROM order_items di
          WHERE di.order_id = "order"."id"
            AND di.company_id = "order"."company_id"
            AND di.item_status = :deliveringItemStatus
        )`,
          { deliveringItemStatus: OrderLifecycleStatus.OUT_FOR_DELIVERY },
        );
      return;
    }

    qb.andWhere('order.status = :status', {
      status: OrderLifecycleStatus.READY_FOR_DELIVERY,
    });
    if (deliveryStage === 'pool') {
      qb.andWhere('order.deliveryDriverId IS NULL');
    } else {
      qb.andWhere('order.deliveryDriverId = :driverId', { driverId: userId });
    }
  }

  countDriverTasks(
    userId: string,
    phase: 'pickup' | 'delivery',
    stage?: string,
  ): Promise<number> {
    const companyId = this.tenantService.requireCompanyId();
    const qb = this.orderRepo
      .createQueryBuilder('order')
      .where('order.companyId = :companyId', { companyId });
    this.applyDriverTasksPhaseFilter(qb, userId, phase, stage);
    return qb.getCount();
  }
}
