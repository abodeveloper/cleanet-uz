import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  EntityManager,
  In,
  IsNull,
  Repository,
  Brackets,
  SelectQueryBuilder,
} from 'typeorm';
import {
  UserRole,
  OrderLifecycleStatus,
  ServiceUnitType,
  ORDER_STATUS_FLOW,
  OrderActivityType,
  OrderType,
  OrderDiscountType,
  OrderIntakeReason,
  PaymentStatus,
  PaymentMethod,
  PaymentType,
  WorkLogRole,
  WorkLogStatus,
  OrderLogisticsMode,
  OrderFulfillmentMode,
  RewashCategory,
} from '../../common/enums';
import {
  applyOrderDiscountFromOrder,
  computeItemLineTotal,
  resolveAgreedUnitPrice,
  resolveItemUnitPrice,
} from '../../common/utils/order-pricing.util';
import { TenantContext } from '../../common/context/tenant.context';
import { getNextItemStatusForRole } from '../../common/utils/item-status.util';
import { AuthUser } from '../../common/interfaces/auth.interface';
import { OrderLifecycleService } from '../../common/services/order-lifecycle.service';
import { OrderActivityLogService } from '../../common/services/order-activity-log.service';
import { OrderNumberService } from '../../common/services/order-number.service';
import { TenantService } from '../../common/services/tenant.service';
import { diffFields, hasChanges } from '../../common/utils/field-diff.util';
import { clearItemStageLocations } from '../../common/utils/item-stage-locations.util';
import { CompanyPermissionsService } from '../../common/services/company-permissions.service';
import { CompanyFieldRulesService } from '../../common/services/company-field-rules.service';
import { CompanyTimingsService } from '../../common/services/company-timings.service';
import { OrderPromiseService } from '../../common/services/order-promise.service';
import { COMPANY_TIMINGS } from '../../common/settings/timing-rules';
import { businessDateTimeLabel } from '../../common/utils/business-time.util';
import { COMPANY_FIELDS } from '../../common/settings/field-rules';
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
import { OrderActivityLog } from '../../entities/order-activity-log.entity';
import { Payment } from '../../entities/payment.entity';
import { PaymentsService } from '../payments/payments.service';
import { PayrollService } from '../payroll/payroll.service';
import { Service } from '../../entities/service.entity';
import { User } from '../../entities/user.entity';
import {
  applyItemStageTimestamps,
  buildStageTiming,
  resolveDriverCompletedDuration,
  resolveDriverStageStart,
  resolveWorkItemCompletedDuration,
  resolveWorkItemStageStart,
  resolveItemProcessDuration,
  resolveDriverStageDurationKind,
} from '../../common/utils/stage-timing.util';
import { queueRankSql } from '../../common/utils/order-queue-rank.util';
import { CompensationPlan } from '../../entities/compensation-plan.entity';
import { PayrollSettings } from '../../entities/payroll-settings.entity';
import {
  AssignDriverDto,
  AssignOnSiteWasherDto,
  SetOrderUrgentDto,
  AssignDeliveryDriverDto,
  CorrectOrderItemDto,
  CreateOrderDto,
  MeasureAndWashDto,
  PackageItemDto,
  CompleteWashDto,
  PickupItemEvidenceDto,
  StartPackagingDto,
  RecordPickupItemsDto,
  StartOnSiteWorkDto,
  RewashItemDto,
  SplitOrderDto,
  UpdateItemStatusDto,
  UpdateOrderAdminDto,
  UpdateLogisticsModeDto,
  UpdateOrderStatusDto,
  RequestStorageDto,
  ReturnToStorageDto,
  ReturnItemsForRewashDto,
  ConfirmIntakeDto,
  CancelOrderDto,
  ConfirmStorageDto,
  UpdateIntakeLocationDto,
  UpdateStorageDto,
} from './dto/order.dto';

@Injectable()
export class OrdersService implements OnModuleInit {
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
    private readonly companyFieldRules: CompanyFieldRulesService,
    private readonly companyTimings: CompanyTimingsService,
    private readonly orderPromise: OrderPromiseService,
    private readonly orderNumberService: OrderNumberService,
    private readonly lifecycleService: OrderLifecycleService,
    private readonly activityLogService: OrderActivityLogService,
    private readonly paymentsService: PaymentsService,
    private readonly payrollService: PayrollService,
    private readonly dataSource: DataSource,
  ) {}

  async onModuleInit() {
    // Fix orders stuck at OUT_FOR_DELIVERY when all items are already COMPLETED
    const stuck = await this.orderRepo
      .createQueryBuilder('order')
      .leftJoinAndSelect('order.items', 'items')
      .where('order.status = :status', {
        status: OrderLifecycleStatus.OUT_FOR_DELIVERY,
      })
      .getMany();

    const toFix = stuck.filter(
      (o) =>
        o.items.length > 0 &&
        o.items.every((i) => i.itemStatus === OrderLifecycleStatus.COMPLETED),
    );

    if (toFix.length > 0) {
      const completedAt = new Date();
      await this.orderRepo.update(
        { id: In(toFix.map((o) => o.id)) },
        {
          status: OrderLifecycleStatus.COMPLETED,
          completedAt,
          deliveredAt: completedAt,
        },
      );
    }

    // Backfill: yopilgan buyurtmalarda delivered_at null qolganlar (to‘lov bilan
    // yetkazish oqimi avval bu maydonni yozmas edi).
    await this.dataSource.query(`
      UPDATE orders o
      SET delivered_at = COALESCE(
        o.completed_at,
        (
          SELECT MAX(a.created_at)
          FROM order_activity_logs a
          WHERE a.order_id = o.id
            AND a.activity_type IN (
              'payment_collected_by_driver',
              'order_closed',
              'delivery_completed'
            )
        ),
        o.updated_at
      )
      WHERE o.status = 'completed'
        AND o.delivered_at IS NULL
    `);
    await this.dataSource.query(`
      UPDATE orders
      SET completed_at = COALESCE(completed_at, delivered_at, updated_at)
      WHERE status = 'completed'
        AND completed_at IS NULL
    `);

    // Backfill: eski `workerId` bor buyumlar uchun asosiy yuvuvchi qatorini yaratish
    await this.dataSource.query(`
      INSERT INTO order_item_washers (company_id, order_item_id, worker_id, share, is_lead, approved)
      SELECT i.company_id, i.id, i.worker_id, 1, true, true
      FROM order_items i
      WHERE i.worker_id IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM order_item_washers w
          WHERE w.order_item_id = i.id AND w.worker_id = i.worker_id
        )
    `);

    // Backfill: eski `packagerId` bor buyumlar uchun asosiy qadoqlovchi qatori
    await this.dataSource.query(`
      INSERT INTO order_item_packagers (company_id, order_item_id, worker_id, share, is_lead, approved)
      SELECT i.company_id, i.id, i.packager_id, 1, true, true
      FROM order_items i
      WHERE i.packager_id IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM order_item_packagers p
          WHERE p.order_item_id = i.id AND p.worker_id = i.packager_id
        )
    `);

    // Backfill: bajarilgan ish jurnali — allaqachon yuvilgan/qadoqlangan buyumlar
    // uchun COUNTED yozuvlar (yangi feature'dan oldingi ishlar "Bajarilgan"da qolsin).
    // NOT EXISTS bilan idempotent — qayta ishga tushishda takrorlamaydi.
    // unit_rate — joriy xizmat tarifi (tarix yo'q; yangi yozuvlar yakunlashda muzlaydi).
    await this.dataSource.query(`
      INSERT INTO order_item_work_logs
        (company_id, order_item_id, order_id, worker_id, role, share, status,
         completed_at, unit_rate)
      SELECT w.company_id, w.order_item_id, i.order_id, w.worker_id, 'washer',
             w.share, 'counted', COALESCE(i.washed_at, i.updated_at),
             s.washer_rate
      FROM order_item_washers w
      JOIN order_items i ON i.id = w.order_item_id
      JOIN services s ON s.id = i.service_id
      WHERE w.approved = true
        AND i.washed_at IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM order_item_work_logs l
          WHERE l.order_item_id = w.order_item_id
            AND l.worker_id = w.worker_id
            AND l.role = 'washer'
        )
    `);
    await this.dataSource.query(`
      INSERT INTO order_item_work_logs
        (company_id, order_item_id, order_id, worker_id, role, share, status,
         completed_at, unit_rate)
      SELECT p.company_id, p.order_item_id, i.order_id, p.worker_id, 'packager',
             p.share, 'counted', COALESCE(i.packaged_at, i.updated_at),
             s.packager_rate
      FROM order_item_packagers p
      JOIN order_items i ON i.id = p.order_item_id
      JOIN services s ON s.id = i.service_id
      WHERE p.approved = true
        AND i.packaged_at IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM order_item_work_logs l
          WHERE l.order_item_id = p.order_item_id
            AND l.worker_id = p.worker_id
            AND l.role = 'packager'
        )
    `);
  }

  /**
   * KPI ulushini qayta hisoblaydi: faqat FAOL (approved) yuvuvchilar orasida
   * 1 / N. Tasdiqlanmagan so'rovlar ulush olmaydi (share = 0).
   */
  /**
   * Faol yuvuvchilar KPI ulushini teng bo‘lib beradi (1 / n).
   * Jamoa o‘zgaganda chaqiriladi — qo‘lda foizlar qayta tenglashtiriladi.
   */
  private async recomputeWasherShares(
    orderItemId: string,
    manager: EntityManager,
  ): Promise<void> {
    const activeCount = await manager.count(OrderItemWasher, {
      where: { orderItemId, approved: true },
    });
    await manager.update(
      OrderItemWasher,
      { orderItemId, approved: false },
      { share: '0' },
    );
    if (activeCount === 0) return;
    const share = (1 / activeCount).toFixed(4);
    await manager.update(
      OrderItemWasher,
      { orderItemId, approved: true },
      { share },
    );
  }

  /**
   * Qo‘lda foizlar (0–100). Yig‘indi 100% bo‘lishi shart.
   */
  private async applyWasherShares(
    orderItemId: string,
    shares: { workerId: string; percent: number }[],
    manager: EntityManager,
  ): Promise<void> {
    const active = await manager.find(OrderItemWasher, {
      where: { orderItemId, approved: true },
    });
    const activeIds = new Set(active.map((a) => a.workerId));
    if (shares.length !== active.length) {
      throw new BadRequestException(
        'Ulushlar faqat barcha faol yuvuvchilar uchun berilishi kerak',
      );
    }
    for (const s of shares) {
      if (!activeIds.has(s.workerId)) {
        throw new BadRequestException('Noto‘g‘ri yuvuvchi ulushi');
      }
    }
    const sum = shares.reduce((acc, s) => acc + Number(s.percent), 0);
    if (Math.abs(sum - 100) > 0.05) {
      throw new BadRequestException(
        `Ulushlar yig‘indisi 100% bo‘lishi kerak (hozir: ${sum.toFixed(1)}%)`,
      );
    }
    await manager.update(
      OrderItemWasher,
      { orderItemId, approved: false },
      { share: '0' },
    );
    for (const s of shares) {
      await manager.update(
        OrderItemWasher,
        { orderItemId, workerId: s.workerId, approved: true },
        { share: (Number(s.percent) / 100).toFixed(4) },
      );
    }
  }

  /**
   * Qadoqlovchilar KPI ulushini teng bo‘lib beradi.
   */
  private async recomputePackagerShares(
    orderItemId: string,
    manager: EntityManager,
  ): Promise<void> {
    const activeCount = await manager.count(OrderItemPackager, {
      where: { orderItemId, approved: true },
    });
    await manager.update(
      OrderItemPackager,
      { orderItemId, approved: false },
      { share: '0' },
    );
    if (activeCount === 0) return;
    const share = (1 / activeCount).toFixed(4);
    await manager.update(
      OrderItemPackager,
      { orderItemId, approved: true },
      { share },
    );
  }

  private async applyPackagerShares(
    orderItemId: string,
    shares: { workerId: string; percent: number }[],
    manager: EntityManager,
  ): Promise<void> {
    const active = await manager.find(OrderItemPackager, {
      where: { orderItemId, approved: true },
    });
    const activeIds = new Set(active.map((a) => a.workerId));
    if (shares.length !== active.length) {
      throw new BadRequestException(
        'Ulushlar faqat barcha faol qadoqlovchilar uchun berilishi kerak',
      );
    }
    for (const s of shares) {
      if (!activeIds.has(s.workerId)) {
        throw new BadRequestException('Noto‘g‘ri qadoqlovchi ulushi');
      }
    }
    const sum = shares.reduce((acc, s) => acc + Number(s.percent), 0);
    if (Math.abs(sum - 100) > 0.05) {
      throw new BadRequestException(
        `Ulushlar yig‘indisi 100% bo‘lishi kerak (hozir: ${sum.toFixed(1)}%)`,
      );
    }
    await manager.update(
      OrderItemPackager,
      { orderItemId, approved: false },
      { share: '0' },
    );
    for (const s of shares) {
      await manager.update(
        OrderItemPackager,
        { orderItemId, workerId: s.workerId, approved: true },
        { share: (Number(s.percent) / 100).toFixed(4) },
      );
    }
  }

  /**
   * Buyum yuvib/qadoqlab bo'linganda — har bir FAOL (approved) ishchi uchun
   * "Bajarilgan ish jurnali"ga COUNTED yozuv qo'shadi. Bu yozuv qayta yuvishda
   * o'chirilmaydi (RETURNED ga o'tadi), shu bois "Bajarilgan" tarixi va KPI
   * doimiy saqlanadi. Tarif/foiz shu paytda muzlatiladi.
   */
  private async recordWorkCompletions(
    manager: EntityManager,
    item: OrderItem,
    role: WorkLogRole,
  ): Promise<void> {
    const companyId = item.companyId;
    const rows =
      role === WorkLogRole.WASHER || role === WorkLogRole.ON_SITE_WASHER
        ? await manager.find(OrderItemWasher, {
            where: { orderItemId: item.id, companyId, approved: true },
            select: ['workerId', 'share'],
          })
        : await manager.find(OrderItemPackager, {
            where: { orderItemId: item.id, companyId, approved: true },
            select: ['workerId', 'share'],
          });
    if (!rows.length) return;

    const service =
      item.service ??
      (await manager.findOne(Service, {
        where: { id: item.serviceId, companyId },
      }));
    if (!service) return;

    const settings =
      (await manager.findOne(PayrollSettings, { where: { companyId } })) ??
      (await this.payrollService.getSettings());

    const workerIds = [...new Set(rows.map((r) => r.workerId))];
    const workers = await manager.find(User, {
      where: { id: In(workerIds), companyId },
    });
    const workerById = new Map(workers.map((w) => [w.id, w]));
    const plans = await manager.find(CompensationPlan, {
      where: { companyId, workerId: In(workerIds) },
    });
    const planByWorker = new Map(plans.map((p) => [p.workerId, p]));

    const completedAt = new Date();
    await manager.save(
      rows.map((row) => {
        const worker = workerById.get(row.workerId);
        const snap = worker
          ? this.payrollService.snapshotWorkCompletionRates(
              worker,
              settings,
              planByWorker.get(row.workerId) ?? null,
              service,
              role,
            )
          : { unitRate: null, percent: null };
        return manager.create(OrderItemWorkLog, {
          companyId,
          orderItemId: item.id,
          orderId: item.orderId,
          workerId: row.workerId,
          role,
          share: row.share,
          unitRate: snap.unitRate,
          percent: snap.percent,
          status: WorkLogStatus.COUNTED,
          completedAt,
        });
      }),
    );
  }

  /**
   * Buyum qayta yuvishga qaytarilganda — shu buyumning barcha COUNTED ish
   * yozuvlarini RETURNED ga o'tkazadi (o'chirmaydi). Ishchilarda ish "Bajarilgan"da
   * qoladi, biroq KPI'ga hisoblanmaydi.
   */
  private async markWorkCompletionsReturned(
    manager: EntityManager,
    itemId: string,
    companyId: string,
    returnedByRole: string | null,
    returnedById: string | null,
    rewashReason: string | null,
    rewashCategory: string | null = null,
    rewashExtraCategories: string[] = [],
  ): Promise<void> {
    await manager.update(
      OrderItemWorkLog,
      { orderItemId: itemId, companyId, status: WorkLogStatus.COUNTED },
      {
        status: WorkLogStatus.RETURNED,
        returnedAt: new Date(),
        returnedByRole,
        returnedById,
        rewashReason,
        rewashCategory,
        rewashExtraCategories,
      },
    );
  }

  /** Asosiy + qo‘shimcha kategoriyani normallashtiradi; "Boshqa"da izoh majburiy. */
  private resolveRewashCategories(
    category: RewashCategory,
    extra: RewashCategory[] | undefined,
    note: string | null | undefined,
  ): { category: RewashCategory; extras: RewashCategory[]; note: string | null } {
    const trimmed = note?.trim() || null;
    if (category === RewashCategory.OTHER && !trimmed) {
      throw new BadRequestException(
        '«Boshqa» kategoriyasi uchun izoh majburiy',
      );
    }
    const extras = [...new Set(extra ?? [])]
      .filter((c) => c !== category)
      .slice(0, 2);
    return { category, extras, note: trimmed };
  }

  /**
   * Buyumlar bo'yicha yuvish statistikasi (ish jurnalidan):
   * - washCount — buyum necha marta yuvib bo'lingan (yuvuvchi yozuvlari soni).
   * - rewashCount — buyum necha marta qayta yuvishga qaytgan (RETURNED yozuvlar).
   * Karta qayta yuvish holatini aniq ko'rsatishi uchun.
   */
  private async loadWashCounts(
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
  private workLogSessionKey(log: {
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
  private async loadWorkLogSessionTeams(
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
    }

    // Maydon rollari: faqat o‘z bajarish turi (query bilan chetlab bo‘lmaydi).
    const fulfillmentFilter = this.resolveOrdersFulfillmentFilter(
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
      return this.findMyOnSiteTasks(user, query);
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
      // Yetkazish navbati: eng yaqin muddat birinchi, keyin tezkorlik.
      qb.orderBy('order.deliveryScheduledAt', 'ASC', 'NULLS LAST')
        .addOrderBy('order.isUrgent', 'DESC')
        .addOrderBy('order.orderType', 'DESC')
        .addOrderBy('order.createdAt', 'ASC');
    } else if (isPickupActive) {
      // Olib kelish navbati: eng yaqin muddat birinchi, keyin tezkorlik.
      qb.orderBy('order.pickupScheduledAt', 'ASC', 'NULLS LAST')
        .addOrderBy('order.isUrgent', 'DESC')
        .addOrderBy('order.orderType', 'DESC')
        .addOrderBy('order.createdAt', 'ASC');
    } else {
      // Faol navbat: avval shoshilinch, keyin tezkor, so‘ng vaqt (eng eski birinchi)
      qb.orderBy('order.isUrgent', 'DESC')
        .addOrderBy('order.orderType', 'DESC')
        .addOrderBy('order.createdAt', 'ASC');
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
                }
              : null;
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
            packagingStartedAt: item.packagingStartedAt?.toISOString() ?? null,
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
  private async applyDryingFilter(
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
  private async ensureDried(item: OrderItem, companyId: string): Promise<void> {
    const hours = await this.companyTimings.valueOf(
      companyId,
      COMPANY_TIMINGS.DRYING_HOURS,
    );
    if (hours <= 0 || !item.washedAt) return;
    const readyAt = new Date(item.washedAt.getTime() + hours * 3_600_000);
    if (readyAt.getTime() <= Date.now()) return;
    throw new BadRequestException(
      `Buyum hali quriyapti — ${businessDateTimeLabel(readyAt)} da qadoqlash mumkin`,
    );
  }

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
      qb.orderBy('order.isUrgent', 'DESC')
        .addOrderBy('order.orderType', 'DESC')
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
  private async findWorkHistory(user: AuthUser, query: WorkQueueQueryDto) {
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
        const washers =
          role === WorkLogRole.WASHER ? team : [];
        const packagers =
          role === WorkLogRole.PACKAGER ? team : [];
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
            role === WorkLogRole.WASHER
              ? (log.worker?.fullName ?? null)
              : null,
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
          rewashCategory:
            log.rewashCategory ?? item.rewashCategory ?? null,
          rewashExtraCategories:
            log.rewashExtraCategories ?? item.rewashExtraCategories ?? [],
          rewashPhotos: item.rewashPhotos ?? [],
          createdAt: item.createdAt,
          updatedAt: item.updatedAt,
          completedDurationMinutes: resolveWorkItemCompletedDuration(
            item,
            role === WorkLogRole.WASHER ? 'washer' : 'packager',
          ),
          stageDurationKind:
            role === WorkLogRole.WASHER ? 'wash' : 'pack',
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

  async findOne(id: string) {
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.orderRepo.findOne({
      where: { id, companyId },
      relations: [
        'customer',
        'driver',
        'deliveryDriver',
        'onSiteWasher',
        'operator',
        'items',
        'items.service',
        'items.worker',
        'items.washers',
        'items.washers.worker',
        'items.packager',
        'items.packagers',
        'items.packagers.worker',
        'payments',
        'payments.collectedBy',
        'payments.confirmedBy',
        'subOrders',
      ],
    });
    if (!order) {
      throw new NotFoundException('Buyurtma topilmadi');
    }

    this.assertOrderFulfillmentVisible(order);

    const activityLogs = await this.activityLogService.findByOrderId(id);

    if (order.servicePriceOverrides?.length) {
      const overrideServiceIds = order.servicePriceOverrides.map(
        (o) => o.serviceId,
      );
      const overrideServices = await this.serviceRepo.find({
        where: { id: In(overrideServiceIds), companyId },
        select: ['id', 'name'],
      });
      const nameById = new Map(overrideServices.map((s) => [s.id, s.name]));
      order.servicePriceOverrides = order.servicePriceOverrides.map((o) => ({
        ...o,
        serviceName: nameById.get(o.serviceId) ?? null,
      }));
    }

    return Object.assign(order, { activityLogs });
  }

  /**
   * AI yordamchi uchun qisqa buyurtma ma'lumoti (raqam yoki UUID).
   * To‘liq findOne o‘rniga minimal maydonlar — tezroq va arzonroq.
   */
  async findAssistantSummary(ref: string, user: AuthUser) {
    void user;
    const companyId = this.tenantService.requireCompanyId();
    const normalized = ref.trim().replace(/^#/, '');

    const relations = ['customer', 'driver', 'deliveryDriver', 'items'] as const;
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
    this.assertOrderFulfillmentVisible(order);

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
        order.deliveryScheduledAt?.toISOString?.() ??
        order.deliveryScheduledAt,
      cancelledAt: order.cancelledAt?.toISOString?.() ?? order.cancelledAt,
      cancelReason: order.cancelReason,
      ...delay,
    };
  }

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
  private buildAssistantDelayContext(order: Order) {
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
        if (!order.deliveryDriverId) hints.push('Yetkazuvchi haydovchi biriktirilmagan.');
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

  async remove(id: string) {
    const order = await this.findOne(id);
    if (order.status !== OrderLifecycleStatus.PENDING) {
      throw new BadRequestException(
        "Faqat kutilayotgan buyurtmani o'chirish mumkin",
      );
    }
    if (Number(order.paidAmount) > 0) {
      throw new BadRequestException(
        "To'lov qilingan buyurtmani o'chirib bo'lmaydi",
      );
    }
    const companyId = this.tenantService.requireCompanyId();
    await this.orderRepo.delete({ id, companyId });
    return { success: true };
  }

  /**
   * Buyurtmani bekor qiladi (operator/admin). Sabab majburiy. Buyurtma va buyumlar
   * CANCELLED (terminal) holatga o'tadi — bazadan o'chmaydi. Barcha faol navbatlardan
   * chiqib ketadi (buyum holatlari bo'yicha filtr).
   */
  async cancelOrder(id: string, dto: CancelOrderDto, user: AuthUser) {
    await this.assertCanCorrectOrder(user); // operator yoki admin
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.loadOrderWithItems(id);

    if (order.status === OrderLifecycleStatus.COMPLETED) {
      throw new BadRequestException(
        "Yakunlangan buyurtmani bekor qilib bo'lmaydi",
      );
    }
    if (order.status === OrderLifecycleStatus.CANCELLED) {
      throw new BadRequestException('Buyurtma allaqachon bekor qilingan');
    }

    const note = dto.reason?.trim() ?? '';
    if (!note) {
      throw new BadRequestException('Bekor qilish izohi majburiy');
    }

    // Yig'ilgan pul (avans va h.k.) bo'lsa — bekor qilishdan oldin qaytarilishi
    // shart, aks holda pul "osilib" qoladi (kassa/defter nomuvofiq bo'ladi).
    if (Number(order.paidAmount) > 0.001) {
      throw new BadRequestException(
        "Bu buyurtmada qabul qilingan to'lov bor. Avval to'lovni qaytaring (refund), so'ng bekor qiling",
      );
    }

    const fromStatus = order.status;
    order.cancelReasonCategory = dto.category;
    order.cancelReason = note || null;
    order.cancelledFromStatus = fromStatus;
    order.status = OrderLifecycleStatus.CANCELLED;
    order.cancelledAt = new Date();
    order.cancelledById = user.userId;

    await this.dataSource.transaction(async (manager) => {
      await manager.save(order);
      await manager.update(
        OrderItem,
        { orderId: order.id, companyId },
        { itemStatus: OrderLifecycleStatus.CANCELLED },
      );
    });

    await this.activityLogService.log({
      orderId: order.id,
      activityType: OrderActivityType.ORDER_CANCELLED,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        category: dto.category,
        reason: note || null,
        fromStatus,
      },
    });

    return this.findOne(order.id);
  }

  async create(dto: CreateOrderDto, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    // Shoshilinch — sozlanadigan amal: menyuni yashirish himoya emas.
    if (dto.isUrgent) {
      await this.assertCanMarkUrgent(companyId, user);
    }
    const orderNumber =
      await this.orderNumberService.getNextOrderNumber(companyId);

    const savedOrder = await this.dataSource.transaction(async (manager) => {
      const customer = await manager.findOne(Customer, {
        where: { id: dto.customerId, companyId },
      });
      if (!customer) {
        throw new NotFoundException('Mijoz topilmadi');
      }
      if (!customer.isActive) {
        throw new BadRequestException(
          'Nofaol mijoz uchun yangi buyurtma ochib bo‘lmaydi',
        );
      }

      const itemsDto = dto.items ?? [];
      let totalAmount = 0;
      const items: OrderItem[] = [];

      for (let i = 0; i < itemsDto.length; i++) {
        const itemDto = itemsDto[i];
        const service = await manager.findOne(Service, {
          where: { id: itemDto.serviceId, companyId, isActive: true },
        });
        if (!service) {
          throw new NotFoundException('Xizmat topilmadi');
        }

        const area =
          itemDto.area ??
          (itemDto.width && itemDto.length
            ? itemDto.width * itemDto.length
            : undefined);

        const quantity = Math.max(1, Math.floor(itemDto.quantity ?? 1));

        let lineTotal = 0;
        const unitPrice =
          itemDto.unitPrice != null
            ? itemDto.unitPrice
            : Number(service.pricePerUnit);
        if (service.unitType === ServiceUnitType.SQ_METER) {
          if (!area) {
            throw new BadRequestException(
              "Maydon yoki o'lcham kiritilishi shart",
            );
          }
          lineTotal = area * unitPrice;
        } else if (service.unitType === ServiceUnitType.KG) {
          // Vazn keyinroq (yuvishda) o'lchanadi — kiritilmasa narx kutiladi.
          lineTotal = area ? area * unitPrice : 0;
        } else {
          lineTotal = unitPrice * quantity;
        }

        totalAmount += lineTotal;

        items.push(
          manager.create(OrderItem, {
            companyId,
            serviceId: service.id,
            shortId: this.orderNumberService.buildShortId(orderNumber, i + 1),
            width: itemDto.width?.toString() ?? null,
            length: itemDto.length?.toString() ?? null,
            area: area?.toString() ?? null,
            quantity:
              service.unitType === ServiceUnitType.SQ_METER ? 1 : quantity,
            unitPrice:
              itemDto.unitPrice != null ? itemDto.unitPrice.toFixed(2) : null,
            itemStatus: OrderLifecycleStatus.PENDING,
          }),
        );
      }

      const discountPercent = (dto.discountPercent ?? 0).toFixed(2);
      const discountValue = (dto.discountValue ?? 0).toFixed(2);
      const servicePriceOverrides =
        dto.servicePriceOverrides?.map((entry) => ({
          serviceId: entry.serviceId,
          unitPrice: entry.unitPrice.toFixed(2),
        })) ?? null;

      const fulfillmentMode =
        dto.fulfillmentMode ?? OrderFulfillmentMode.WORKSHOP;
      const isOnSite = fulfillmentMode === OrderFulfillmentMode.ON_SITE;

      const pickupMode = isOnSite
        ? OrderLogisticsMode.DRIVER
        : (dto.pickupMode ?? OrderLogisticsMode.DRIVER);
      const deliveryMode = isOnSite
        ? OrderLogisticsMode.DRIVER
        : (dto.deliveryMode ?? OrderLogisticsMode.DRIVER);
      const driverId = isOnSite
        ? null
        : pickupMode === OrderLogisticsMode.CUSTOMER
          ? null
          : (dto.driverId ?? null);
      const deliveryDriverId = isOnSite
        ? null
        : deliveryMode === OrderLogisticsMode.CUSTOMER
          ? null
          : (dto.deliveryDriverId ?? null);

      let onSiteWasherId: string | null = null;
      if (isOnSite && dto.onSiteWasherId) {
        const washer = await manager.findOne(User, {
          where: {
            id: dto.onSiteWasherId,
            companyId,
            role: UserRole.ON_SITE_WASHER,
            isActive: true,
          },
        });
        if (!washer) {
          throw new BadRequestException('Joyida yuvuvchi topilmadi');
        }
        onSiteWasherId = washer.id;
      }

      const operatorRates =
        await this.payrollService.getResolvedRatesForWorker(user.userId);

      const order = manager.create(Order, {
        companyId,
        orderNumber,
        customerId: dto.customerId,
        operatorId: user.userId,
        driverId,
        deliveryDriverId,
        fulfillmentMode,
        onSiteWasherId,
        pickupMode,
        deliveryMode,
        pickupScheduledAt:
          !isOnSite &&
          pickupMode === OrderLogisticsMode.DRIVER &&
          dto.pickupScheduledAt
            ? new Date(dto.pickupScheduledAt)
            : null,
        onSiteScheduledAt:
          isOnSite && (dto.onSiteScheduledAt || dto.pickupScheduledAt)
            ? new Date(dto.onSiteScheduledAt ?? dto.pickupScheduledAt!)
            : null,
        status: OrderLifecycleStatus.PENDING,
        orderType: dto.orderType ?? OrderType.STANDARD,
        isUrgent: Boolean(dto.isUrgent),
        urgentReason: dto.isUrgent ? dto.urgentReason?.trim() || null : null,
        urgentMarkedAt: dto.isUrgent ? new Date() : null,
        urgentMarkedById: dto.isUrgent ? user.userId : null,
        // Operator qo'lda sana kiritsa — o'sha qoladi, avtomatik hisoblash
        // uni bosmaydi (`promiseManual`).
        promisedAt: dto.promisedAt ? new Date(dto.promisedAt) : null,
        promiseManual: Boolean(dto.promisedAt),
        subtotalAmount: totalAmount.toFixed(2),
        totalAmount: applyOrderDiscountFromOrder(totalAmount, {
          discountType: OrderDiscountType.NONE,
          discountPercent,
          discountValue,
        }).toFixed(2),
        paidAmount: '0.00',
        discountType: OrderDiscountType.NONE,
        discountPercent,
        discountValue,
        servicePriceOverrides,
        notes: dto.notes ?? null,
        driverNote: !isOnSite
          ? pickupMode === OrderLogisticsMode.DRIVER
            ? dto.driverNote?.trim() || null
            : null
          : null,
        onSiteNote: isOnSite
          ? (dto.onSiteNote ?? dto.driverNote)?.trim() || null
          : null,
        operatorCommissionPercent: operatorRates
          ? operatorRates.operatorCommissionPercent.toFixed(3)
          : '0.000',
        operatorPerOrder: operatorRates
          ? operatorRates.operatorPerOrder.toFixed(2)
          : '0.00',
        operatorMinOrderAmount: operatorRates
          ? operatorRates.operatorMinOrderAmount.toFixed(2)
          : '0.00',
      });

      this.assertUrgentReason(order.isUrgent, order.urgentReason);

      // Va'da muddati ATAYLAB bo'sh qoladi: sanoq buyum QO'LGA TEKKAN kundan
      // ketadi, yaratilgan kundan emas. Haydovchi ertagami yoki uch kundan
      // keyin boradi — buni oldindan bilib bo'lmaydi, shuning uchun bu yerda
      // sana qo'yish soxta va'da bo'lardi (va yetib bormagan buyurtma
      // «kechikkan» bo'lib ko'rinardi). Muddat `picked_up_at` yozilganda
      // hisoblanadi — `refreshPromiseAfterIntake`.
      //
      // Yagona istisno — operator mijoz bilan aniq sanaga kelishgani
      // (`promiseManual`): u yuqorida dto dan olingan.

      const persistedOrder = await manager.save(order);
      if (items.length) {
        for (const item of items) {
          item.orderId = persistedOrder.id;
        }
        await manager.save(items);
      }

      return persistedOrder;
    });

    // Yetkazish haydovchisi yaratishda oldindan saqlanishi mumkin (keyinroq
    // rejalashtirish uchun), lekin DELIVERY_DRIVER_ASSIGNED yuborilmaydi —
    // buyurtma hali tayyor emas; bildirishnoma operator yetkazishni
    // rejalashtirganda (assignDeliveryDriver) chiqadi.
    const deliveryDriver = savedOrder.deliveryDriverId
      ? await this.findUserSummary(savedOrder.deliveryDriverId)
      : null;

    await this.activityLogService.log({
      orderId: savedOrder.id,
      activityType: OrderActivityType.ORDER_CREATED,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        itemCount: (dto.items ?? []).length,
        orderNumber: savedOrder.orderNumber,
        orderType: savedOrder.orderType,
        isUrgent: savedOrder.isUrgent,
        fulfillmentMode: savedOrder.fulfillmentMode,
        deliveryDriverId: savedOrder.deliveryDriverId,
        deliveryDriverName: deliveryDriver?.fullName ?? null,
      },
    });

    if (savedOrder.driverId) {
      const driver = await this.findUserSummary(savedOrder.driverId);
      await this.activityLogService.log({
        orderId: savedOrder.id,
        activityType: OrderActivityType.PICKUP_DRIVER_ASSIGNED,
        performedById: user.userId,
        performedByRole: user.role,
        metadata: {
          driverId: savedOrder.driverId,
          driverName: driver?.fullName ?? null,
        },
      });
    }

    if (savedOrder.onSiteWasherId) {
      const washer = await this.findUserSummary(savedOrder.onSiteWasherId);
      await this.activityLogService.log({
        orderId: savedOrder.id,
        activityType: OrderActivityType.ON_SITE_WASHER_ASSIGNED,
        performedById: user.userId,
        performedByRole: user.role,
        metadata: {
          onSiteWasherId: savedOrder.onSiteWasherId,
          onSiteWasherName: washer?.fullName ?? null,
          previousOnSiteWasherId: null,
          previousOnSiteWasherName: null,
          fulfillmentMode: OrderFulfillmentMode.ON_SITE,
        },
      });
    }

    return this.findOne(savedOrder.id);
  }

  async updateStatus(id: string, dto: UpdateOrderStatusDto, user: AuthUser) {
    const order = await this.findOne(id);
    this.lifecycleService.assertTransition(order.status, dto.status);
    this.lifecycleService.assertRoleCanTransition(user.role, dto.status);
    order.status = dto.status;
    await this.orderRepo.save(order);
    return order;
  }

  async assignDriver(id: string, dto: AssignDriverDto, user?: AuthUser) {
    const order = await this.findOne(id);
    if (order.pickupMode === OrderLogisticsMode.CUSTOMER) {
      throw new BadRequestException(
        'Bu buyurtmada olib kelishni mijozning o‘zi qiladi — haydovchi tayinlanmaydi',
      );
    }
    const canReassignPickup =
      order.status === OrderLifecycleStatus.PENDING ||
      (order.status === OrderLifecycleStatus.IN_TRANSIT &&
        order.items.length === 0);

    if (!canReassignPickup) {
      throw new BadRequestException(
        "Olib kelish haydovchini faqat buyumlar qabul qilinishidan oldin o'zgartirish mumkin",
      );
    }

    const previousDriverId = order.driverId;
    const previousDriver = previousDriverId
      ? await this.findUserSummary(previousDriverId)
      : null;

    order.driverId = dto.driverId ?? null;
    if (dto.driverId && dto.driverId !== previousDriverId) {
      order.pickupDriverAssignedAt = new Date();
    } else if (!dto.driverId) {
      order.pickupDriverAssignedAt = null;
    }
    // Relation null qilinsa TypeORM FK ustunni bekor qiladi — relation kalitini olib tashlaymiz.
    delete (order as { driver?: unknown }).driver;
    if (!dto.driverId && order.status === OrderLifecycleStatus.IN_TRANSIT) {
      order.status = OrderLifecycleStatus.PENDING;
    }
    await this.orderRepo.save(order);

    const driver = dto.driverId
      ? await this.findUserSummary(dto.driverId)
      : null;
    await this.activityLogService.log({
      orderId: id,
      activityType: OrderActivityType.PICKUP_DRIVER_ASSIGNED,
      performedById: user?.userId ?? null,
      performedByRole: user?.role ?? null,
      metadata: {
        driverId: dto.driverId ?? null,
        driverName: driver?.fullName ?? null,
        previousDriverId,
        previousDriverName: previousDriver?.fullName ?? null,
      },
    });

    return this.findOne(id);
  }

  async assignOnSiteWasher(
    id: string,
    dto: AssignOnSiteWasherDto,
    user?: AuthUser,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.orderRepo.findOne({
      where: { id, companyId },
      relations: ['items'],
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');

    if (order.fulfillmentMode !== OrderFulfillmentMode.ON_SITE) {
      throw new BadRequestException(
        'Joyida yuvuvchini faqat joyida yuvish buyurtmasiga tayinlash mumkin',
      );
    }

    const canReassign =
      order.status === OrderLifecycleStatus.PENDING ||
      (order.status === OrderLifecycleStatus.IN_TRANSIT &&
        (order.items?.length ?? 0) === 0);

    if (!canReassign) {
      throw new BadRequestException(
        "Joyida yuvuvchini faqat ish boshlanishidan oldin o'zgartirish mumkin",
      );
    }

    if (dto.onSiteWasherId) {
      const washer = await this.userRepo.findOne({
        where: {
          id: dto.onSiteWasherId,
          companyId,
          role: UserRole.ON_SITE_WASHER,
          isActive: true,
        },
      });
      if (!washer) {
        throw new BadRequestException('Joyida yuvuvchi topilmadi');
      }
    }

    const previousId = order.onSiteWasherId;
    const previous = previousId
      ? await this.findUserSummary(previousId)
      : null;

    order.onSiteWasherId = dto.onSiteWasherId ?? null;
    delete (order as { onSiteWasher?: unknown }).onSiteWasher;
    if (
      !dto.onSiteWasherId &&
      order.status === OrderLifecycleStatus.IN_TRANSIT
    ) {
      order.status = OrderLifecycleStatus.PENDING;
    }
    await this.orderRepo.save(order);

    const washer = dto.onSiteWasherId
      ? await this.findUserSummary(dto.onSiteWasherId)
      : null;
    await this.activityLogService.log({
      orderId: id,
      activityType: OrderActivityType.ON_SITE_WASHER_ASSIGNED,
      performedById: user?.userId ?? null,
      performedByRole: user?.role ?? null,
      metadata: {
        onSiteWasherId: dto.onSiteWasherId ?? null,
        onSiteWasherName: washer?.fullName ?? null,
        previousOnSiteWasherId: previousId,
        previousOnSiteWasherName: previous?.fullName ?? null,
        fulfillmentMode: OrderFulfillmentMode.ON_SITE,
      },
    });

    return this.findOne(id);
  }

  async assignDeliveryDriver(
    id: string,
    dto: AssignDeliveryDriverDto,
    user?: AuthUser,
  ) {
    const order = await this.findOne(id);
    if (order.deliveryMode === OrderLogisticsMode.CUSTOMER) {
      throw new BadRequestException(
        'Bu buyurtmada yetkazishni mijozning o‘zi qiladi — haydovchi tayinlanmaydi',
      );
    }

    // Qadoqlangan yoki skladdagi (hold) buyumlar yetkazishga tayyor hisoblanadi.
    const READY_OR_BEYOND = new Set<OrderLifecycleStatus>([
      OrderLifecycleStatus.PACKAGED,
      OrderLifecycleStatus.PENDING_STORAGE,
      OrderLifecycleStatus.IN_STORAGE,
      OrderLifecycleStatus.READY_FOR_DELIVERY,
      OrderLifecycleStatus.OUT_FOR_DELIVERY,
      OrderLifecycleStatus.COMPLETED,
    ]);
    const hasUnpackaged = order.items.some(
      (item) => !READY_OR_BEYOND.has(item.itemStatus),
    );

    if (hasUnpackaged) {
      throw new BadRequestException(
        "Yetkazish haydovchini tayinlash uchun barcha buyumlar qadoqlangan bo'lishi kerak",
      );
    }

    // Skladdan olib yetkazishga chiqarilyaptimi (Case 4)?
    const wasStored =
      order.status === OrderLifecycleStatus.IN_STORAGE ||
      order.status === OrderLifecycleStatus.PENDING_STORAGE;

    const hasStartedDelivery = order.items.some(
      (item) =>
        item.itemStatus === OrderLifecycleStatus.OUT_FOR_DELIVERY ||
        item.itemStatus === OrderLifecycleStatus.COMPLETED,
    );

    if (
      order.status === OrderLifecycleStatus.OUT_FOR_DELIVERY ||
      order.status === OrderLifecycleStatus.COMPLETED ||
      hasStartedDelivery
    ) {
      throw new BadRequestException(
        "Yetkazish boshlanganidan keyin ma'lumotlarni tahrirlab bo'lmaydi",
      );
    }

    const previousStatus = order.status;
    const previousDriverId = order.deliveryDriverId;
    const previousDriver = previousDriverId
      ? await this.findUserSummary(previousDriverId)
      : null;
    const previousScheduledAt = order.deliveryScheduledAt;
    // Birinchi marta yetkazishga chiqarilayotganmi (yaratishdagi oldindan
    // tanlov emas — operator rejalashtirishi). Shu paytda haydovchiga xabar ketadi.
    // (OUT_FOR_DELIVERY/COMPLETED yuqorida rad etilgan — TS tip toraytiradi.)
    const isInitialSchedule =
      previousStatus !== OrderLifecycleStatus.READY_FOR_DELIVERY;

    // PATCH semantikasi: faqat yuborilgan maydonlar o'zgaradi. deliveryDriverId
    // yuborilmasa (undefined) — mavjud haydovchi saqlanadi (vaqtni tahrirlaganда yo'qolib ketmaydi).
    if (dto.deliveryDriverId !== undefined) {
      order.deliveryDriverId = dto.deliveryDriverId ?? null;
      if (dto.deliveryDriverId && dto.deliveryDriverId !== previousDriverId) {
        order.deliveryDriverAssignedAt = new Date();
      } else if (!dto.deliveryDriverId) {
        order.deliveryDriverAssignedAt = null;
      }
      // MUHIM: relation obyektini null qilmaymiz — aks holda TypeORM save() da relation
      // (null) FK ustunni bekor qilib, yangi id berilgan bo'lsa ham haydovchini tozalab qo'yadi.
      // Relation kalitini olib tashlaymiz, shunda deliveryDriverId (FK) obro'li bo'ladi.
      delete (order as { deliveryDriver?: unknown }).deliveryDriver;
    }
    if (dto.deliveryScheduledAt !== undefined) {
      order.deliveryScheduledAt = dto.deliveryScheduledAt
        ? new Date(dto.deliveryScheduledAt)
        : null;
    }
    if (dto.deliveryNotes !== undefined) {
      order.deliveryNotes = dto.deliveryNotes ?? null;
    }

    // Skladdan chiqarilsa — ombor maydonlari tozalanadi.
    if (wasStored) {
      order.warehouseLocation = null;
      order.storedAt = null;
      order.storageReason = null;
      order.expectedRetrievalAt = null;
      order.storedById = null;
    }

    const RETRIEVABLE = new Set<OrderLifecycleStatus>([
      OrderLifecycleStatus.PACKAGED,
      OrderLifecycleStatus.PENDING_STORAGE,
      OrderLifecycleStatus.IN_STORAGE,
    ]);
    for (const item of order.items) {
      if (RETRIEVABLE.has(item.itemStatus)) {
        const fromStatus = item.itemStatus;
        item.itemStatus = OrderLifecycleStatus.READY_FOR_DELIVERY;
        await this.itemRepo.save(item);
        await this.activityLogService.log({
          orderId: order.id,
          activityType: OrderActivityType.ITEM_STATUS_CHANGED,
          orderItemId: item.id,
          shortId: item.shortId,
          fromStatus,
          toStatus: OrderLifecycleStatus.READY_FOR_DELIVERY,
          performedById: user?.userId ?? null,
          performedByRole: user?.role ?? UserRole.OPERATOR,
        });
      }
    }

    await this.orderRepo.save(order);
    await this.syncOrderStatus(order.id, user);

    if (wasStored) {
      await this.activityLogService.log({
        orderId: order.id,
        activityType: OrderActivityType.RETRIEVED_FROM_STORAGE,
        performedById: user?.userId ?? null,
        performedByRole: user?.role ?? UserRole.OPERATOR,
        metadata: {
          warehouseLocation: order.warehouseLocation,
          storageReason: order.storageReason,
          itemCount: order.items.length,
        },
      });
    }

    const resolvedDriverId =
      dto.deliveryDriverId !== undefined
        ? dto.deliveryDriverId
        : order.deliveryDriverId;
    const driver = resolvedDriverId
      ? await this.findUserSummary(resolvedDriverId)
      : null;
    await this.activityLogService.log({
      orderId: order.id,
      activityType: OrderActivityType.DELIVERY_DRIVER_ASSIGNED,
      performedById: user?.userId ?? null,
      performedByRole: user?.role ?? null,
      metadata: {
        driverId: resolvedDriverId ?? null,
        driverName: driver?.fullName ?? null,
        previousDriverId,
        previousDriverName: previousDriver?.fullName ?? null,
        previousScheduledAt: previousScheduledAt
          ? previousScheduledAt.toISOString()
          : null,
        previousStatus,
        isInitialSchedule,
        deliveryScheduledAt:
          dto.deliveryScheduledAt !== undefined
            ? dto.deliveryScheduledAt
            : order.deliveryScheduledAt
              ? order.deliveryScheduledAt.toISOString()
              : null,
        deliveryNotes:
          dto.deliveryNotes !== undefined
            ? dto.deliveryNotes
            : order.deliveryNotes,
      },
    });

    return this.findOne(order.id);
  }

  private async loadOrderWithItems(id: string): Promise<Order> {
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.orderRepo.findOne({
      where: { id, companyId },
      relations: ['items'],
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');
    return order;
  }

  /** Buyum holatlarini ko'chirish + har biriga tarix yozuvi. */
  private async moveOrderItems(
    order: Order,
    fromStatuses: OrderLifecycleStatus[],
    toStatus: OrderLifecycleStatus,
    user: AuthUser,
  ) {
    const fromSet = new Set(fromStatuses);
    for (const item of order.items) {
      if (!fromSet.has(item.itemStatus)) continue;
      const fromStatus = item.itemStatus;
      applyItemStageTimestamps(item, toStatus);
      item.itemStatus = toStatus;
      await this.itemRepo.save(item);
      await this.activityLogService.log({
        orderId: order.id,
        activityType: OrderActivityType.ITEM_STATUS_CHANGED,
        orderItemId: item.id,
        shortId: item.shortId,
        fromStatus,
        toStatus,
        performedById: user.userId,
        performedByRole: user.role,
      });
    }
  }

  /**
   * Case 1 & 2 — Operator buyurtmani omborga qo'yishni boshlaydi.
   * Manba: PACKAGED (rejalashtirilmagan) yoki READY_FOR_DELIVERY (rejalashtirilgan).
   * Buyumlar PENDING_STORAGE ga o'tadi; jismonan skladga qo'yishni qadoqlovchi tasdiqlaydi.
   */
  async requestStorage(id: string, dto: RequestStorageDto, user: AuthUser) {
    const order = await this.loadOrderWithItems(id);

    const source = new Set<OrderLifecycleStatus>([
      OrderLifecycleStatus.PACKAGED,
      OrderLifecycleStatus.READY_FOR_DELIVERY,
    ]);
    if (!source.has(order.status)) {
      throw new BadRequestException(
        "Faqat qadoqlangan yoki yetkazishga tayyor buyurtmani omborga qo'yish mumkin",
      );
    }
    const hasStartedDelivery = order.items.some(
      (i) =>
        i.itemStatus === OrderLifecycleStatus.OUT_FOR_DELIVERY ||
        i.itemStatus === OrderLifecycleStatus.COMPLETED,
    );
    if (hasStartedDelivery) {
      throw new BadRequestException(
        "Yetkazish boshlangan buyurtmani bu yerdan omborga qo'yib bo'lmaydi",
      );
    }

    // Rejalashtirilgan yetkazish tozalanadi.
    order.deliveryDriverId = null;
    order.deliveryDriver = null;
    order.deliveryScheduledAt = null;
    order.storageReason = dto.storageReason?.trim() || null;
    order.expectedRetrievalAt = dto.expectedRetrievalAt
      ? new Date(dto.expectedRetrievalAt)
      : null;
    order.status = OrderLifecycleStatus.PENDING_STORAGE;

    await this.moveOrderItems(
      order,
      [OrderLifecycleStatus.PACKAGED, OrderLifecycleStatus.READY_FOR_DELIVERY],
      OrderLifecycleStatus.PENDING_STORAGE,
      user,
    );
    await this.orderRepo.save(order);

    await this.activityLogService.log({
      orderId: order.id,
      activityType: OrderActivityType.STORAGE_REQUESTED,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        storageReason: order.storageReason,
        expectedRetrievalAt: dto.expectedRetrievalAt ?? null,
      },
    });

    return this.findOne(order.id);
  }

  /**
   * Case 3 — Haydovchi mijozda: mijoz qabul qilmadi, buyum omborga qaytadi.
   * Manba: OUT_FOR_DELIVERY. Buyumlar sexga qaytadi va PENDING_INTAKE ga o'tadi —
   * admin/qadoqlovchi qabul qilib, taqdirini (ombor/qayta yuvish/qayta rejalashtirish)
   * belgilaydi (confirmIntake).
   */
  async returnToStorage(id: string, dto: ReturnToStorageDto, user: AuthUser) {
    const order = await this.loadOrderWithItems(id);

    if (order.deliveryDriverId && order.deliveryDriverId !== user.userId) {
      throw new ForbiddenException('Bu yetkazish vazifasi sizga tayinlanmagan');
    }
    if (order.status !== OrderLifecycleStatus.OUT_FOR_DELIVERY) {
      throw new BadRequestException(
        'Faqat yetkazishdagi buyurtmani qaytarish mumkin',
      );
    }

    order.storageReason = dto.note?.trim() || 'Mijoz qabul qilmadi';
    order.expectedRetrievalAt = dto.expectedRetrievalAt
      ? new Date(dto.expectedRetrievalAt)
      : null;
    order.deliveryScheduledAt = null;
    order.deliveryDriverId = null;
    order.deliveryDriver = null;
    order.deliveryEnRouteAt = null;
    order.intakeReason = OrderIntakeReason.NOT_ACCEPTED;
    // Haydovchi taqdirni tanladi (bilmasa null — admin hal qiladi).
    order.intakeDisposition = dto.disposition ?? null;
    order.status = OrderLifecycleStatus.PENDING_INTAKE;

    await this.moveOrderItems(
      order,
      [OrderLifecycleStatus.OUT_FOR_DELIVERY],
      OrderLifecycleStatus.PENDING_INTAKE,
      user,
    );
    await this.orderRepo.save(order);

    // Yetkazishdan qaytish — alohida hodisa turi (ilgari INTAKE_PENDING edi va
    // tarixda mijoz qabul qilmagani ko'rinmasdi).
    await this.activityLogService.log({
      orderId: order.id,
      activityType: OrderActivityType.RETURNED_FROM_DELIVERY,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        reason: OrderIntakeReason.NOT_ACCEPTED,
        note: order.storageReason,
        disposition: order.intakeDisposition,
        itemCount: order.items.length,
        expectedRetrievalAt: dto.expectedRetrievalAt ?? null,
      },
    });

    return this.findOne(order.id);
  }

  /**
   * Case — Haydovchi mijozda: mijoz ba'zi buyumlarni oldi, ba'zilarini
   * qayta yuvishga qaytardi (sifatsiz/iflos). Qaytarilgan buyumlar QUEUED (rewash)
   * ga tushib, yuvish navbatiga qaytadi.
   * - Ba'zi buyum qaytarilsa: ular yangi sub-buyurtmaga ajratiladi; qabul qilinganlari
   *   asosiy buyurtmada qolib, haydovchi to'lovni oladi.
   * - Hamma buyum qaytarilsa: split yo'q — butun buyurtma qayta yuvishga qaytadi,
   *   yetkazish tayinlovi tozalanadi (operator qayta rejalashtiradi).
   */
  async returnItemsForRewash(
    id: string,
    dto: ReturnItemsForRewashDto,
    user: AuthUser,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.getOrderForDriverAction(id, user, 'delivery');
    if (order.status !== OrderLifecycleStatus.OUT_FOR_DELIVERY) {
      throw new BadRequestException(
        'Faqat yetkazishdagi buyurtma buyumlarini qayta yuvishga qaytarish mumkin',
      );
    }

    // Split hisob-kitobi uchun buyumlarni xizmatlari bilan yuklaymiz.
    const fullOrder = await this.orderRepo.findOne({
      where: { id: order.id, companyId },
      relations: ['items', 'items.service'],
    });
    if (!fullOrder) throw new NotFoundException('Buyurtma topilmadi');

    const idSet = new Set(dto.itemIds);
    const reworkItems = fullOrder.items.filter((i) => idSet.has(i.id));
    if (reworkItems.length !== dto.itemIds.length) {
      throw new BadRequestException(
        "Ba'zi buyumlar bu buyurtmaga tegishli emas",
      );
    }
    if (
      reworkItems.some(
        (i) => i.itemStatus !== OrderLifecycleStatus.OUT_FOR_DELIVERY,
      )
    ) {
      throw new BadRequestException(
        'Faqat yetkazishdagi buyumlarni qayta yuvishga qaytarish mumkin',
      );
    }

    const { category, extras, note } = this.resolveRewashCategories(
      dto.category,
      dto.extraCategories,
      dto.note,
    );
    const photos = dto.photos ?? [];
    const allReturned = reworkItems.length === fullOrder.items.length;

    // Ba'zi buyum qaytarilsa — ularni sub-buyurtmaga ajratamiz. Aks holda
    // buyumlar shu buyurtmada qoladi.
    let targetOrderId = fullOrder.id;
    if (!allReturned) {
      const subOrder = await this.splitItemsIntoSubOrder(
        fullOrder,
        reworkItems,
      );
      targetOrderId = subOrder.id;
    }

    // Rework buyumlarini SEXGA QABUL (PENDING_INTAKE) holatiga o'tkazamiz — QUEUED ga
    // emas: avval admin/qadoqlovchi qabul qiladi (confirmIntake), keyin yuvish navbatiga
    // tushadi. Yuvuvchilarni tozalash va ularga xabar QABULDA bajariladi (shунда washerIds
    // hali mavjud bo'ladi). splitItemsIntoSubOrder buyum orderId sini o'zgartirgani uchun
    // uni ham qayta o'rnatamiz.
    await this.dataSource.transaction(async (manager) => {
      for (const item of reworkItems) {
        item.orderId = targetOrderId;
        item.itemStatus = OrderLifecycleStatus.PENDING_INTAKE;
        item.isRewash = true;
        item.rewashRequestedById = user.userId;
        item.rewashRequestedByRole = user.role;
        // Qayta yuvish sababi — intake NUQSON (defectNote/defectPhotos) dan alohida.
        item.rewashReason = note;
        item.rewashCategory = category;
        item.rewashExtraCategories = extras;
        item.rewashPhotos = photos;
        clearItemStageLocations(item);
        await manager.save(item);
      }
    });

    // Qabul kutilayotgan (rework buyumlar bo'lgan) buyurtmaga intakeReason qo'yiladi:
    // to'liq qaytishda — asosiy buyurtma; qisman qaytishda — faqat sub-buyurtma
    // (asosiy buyurtma qabul qilingan buyumlar bilan yetkazishda qoladi).
    if (allReturned) {
      fullOrder.deliveryDriverId = null;
      fullOrder.deliveryDriver = null;
      fullOrder.deliveryScheduledAt = null;
      fullOrder.deliveryEnRouteAt = null;
      fullOrder.intakeReason = OrderIntakeReason.REWORK;
    }
    await this.orderRepo.save(fullOrder);
    if (targetOrderId !== fullOrder.id) {
      await this.orderRepo.update(
        { id: targetOrderId, companyId },
        { intakeReason: OrderIntakeReason.REWORK },
      );
    }

    // Summalar va statuslarni buyum holatlariga moslaymiz.
    await this.recalculateOrderTotal(fullOrder.id);
    await this.syncOrderStatus(fullOrder.id, user);
    if (targetOrderId !== fullOrder.id) {
      await this.recalculateOrderTotal(targetOrderId);
      await this.syncOrderStatus(targetOrderId, user);
    }

    // Buyum sexga keldi — admin/qadoqlovchiga «qabul qiling» bildirishnomasi.
    // Mijoz qabul qilmagan buyum — alohida hodisa turi. Ilgari bu oddiy
    // INTAKE_PENDING deb yozilardi va tarixda «Sexga keldi» bo'lib ko'rinardi,
    // ya'ni mijoz rad etgani bilinmasdi.
    await this.activityLogService.log({
      orderId: targetOrderId,
      activityType: OrderActivityType.RETURNED_FOR_REWASH,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        reason: OrderIntakeReason.REWORK,
        itemCount: reworkItems.length,
        items: reworkItems.map((i) => i.shortId),
        category,
        extraCategories: extras,
        photoCount: photos.length,
        partial: !allReturned,
        note,
      },
    });

    return this.findOne(fullOrder.id);
  }

  /**
   * Qadoqlovchi buyurtmani jismonan skladga joylashtiradi va joyni kiritadi.
   * Manba: PENDING_STORAGE → IN_STORAGE. Eslatma (follow-up) yaratiladi.
   */
  async confirmStorage(id: string, dto: ConfirmStorageDto, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const canPlace = await this.companyPermissions.can(
      companyId,
      user.userId,
      user.role,
      COMPANY_ACTIONS.WAREHOUSE_PLACE,
    );
    if (!canPlace) {
      throw new ForbiddenException("Omborga joylashtirishga ruxsat yo'q");
    }

    const order = await this.loadOrderWithItems(id);

    if (order.status !== OrderLifecycleStatus.PENDING_STORAGE) {
      throw new BadRequestException(
        "Faqat omborga qo'yish kutilayotgan buyurtmani tasdiqlash mumkin",
      );
    }

    order.warehouseLocation = await this.companyFieldRules.normalize(
      order.companyId,
      COMPANY_FIELDS.WAREHOUSE_LOCATION,
      dto.warehouseLocation,
      'Ombordagi joyni kiriting',
    );
    order.storedAt = new Date();
    order.storedById = user.userId;
    if (dto.expectedRetrievalAt) {
      order.expectedRetrievalAt = new Date(dto.expectedRetrievalAt);
    }
    order.status = OrderLifecycleStatus.IN_STORAGE;

    await this.moveOrderItems(
      order,
      [OrderLifecycleStatus.PENDING_STORAGE],
      OrderLifecycleStatus.IN_STORAGE,
      user,
    );
    await this.orderRepo.save(order);

    await this.activityLogService.log({
      orderId: order.id,
      activityType: OrderActivityType.STORAGE_CONFIRMED,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        warehouseLocation: order.warehouseLocation,
        expectedRetrievalAt: order.expectedRetrievalAt,
      },
    });

    return this.findOne(order.id);
  }

  /**
   * Case 5 — Ombordagi buyurtma ma'lumotini yangilash (mijoz yana kechiktirdi,
   * joy o'zgardi va h.k.). Eslatma sanasi ham yangilanadi.
   */
  async updateStorage(id: string, dto: UpdateStorageDto, user: AuthUser) {
    const order = await this.loadOrderWithItems(id);
    const storageBefore = {
      warehouseLocation: order.warehouseLocation,
      storageReason: order.storageReason,
      expectedRetrievalAt: order.expectedRetrievalAt,
    };

    if (
      order.status !== OrderLifecycleStatus.IN_STORAGE &&
      order.status !== OrderLifecycleStatus.PENDING_STORAGE
    ) {
      throw new BadRequestException(
        "Faqat ombordagi buyurtma ma'lumotini yangilash mumkin",
      );
    }

    if (dto.warehouseLocation !== undefined) {
      order.warehouseLocation = dto.warehouseLocation.trim() || null;
    }
    if (dto.storageReason !== undefined) {
      order.storageReason = dto.storageReason?.trim() || null;
    }
    if (dto.expectedRetrievalAt !== undefined) {
      order.expectedRetrievalAt = dto.expectedRetrievalAt
        ? new Date(dto.expectedRetrievalAt)
        : null;
    }
    await this.orderRepo.save(order);

    await this.activityLogService.log({
      orderId: order.id,
      activityType: OrderActivityType.STORAGE_UPDATED,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        changes: diffFields(storageBefore, {
          warehouseLocation: order.warehouseLocation,
          storageReason: order.storageReason,
          expectedRetrievalAt: order.expectedRetrievalAt,
        }),
      },
    });

    return this.findOne(order.id);
  }

  /**
   * Sexdagi joyni keyin o'zgartirish — buyumlar bir joydan boshqasiga ko'chsa.
   * Ruxsat qabul huquqi bilan bir xil: kim joyni yozadi, o'sha tuzatadi.
   */
  async updateIntakeLocation(
    id: string,
    dto: UpdateIntakeLocationDto,
    user: AuthUser,
  ) {
    const order = await this.loadOrderWithItems(id);

    const mode = await this.companyFieldRules.modeFor(
      order.companyId,
      COMPANY_FIELDS.INTAKE_LOCATION,
    );
    if (mode === 'off') {
      throw new BadRequestException(
        "Sexdagi joy sozlamada o'chirilgan — avval uni yoqing",
      );
    }

    const previous = order.intakeLocation;
    order.intakeLocation = await this.companyFieldRules.normalize(
      order.companyId,
      COMPANY_FIELDS.INTAKE_LOCATION,
      dto.intakeLocation,
      "Buyum sexning qaysi joyiga qo'yilganini kiriting",
    );
    await this.orderRepo.save(order);

    await this.activityLogService.log({
      orderId: order.id,
      activityType: OrderActivityType.ORDER_UPDATED,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        changes: diffFields(
          { intakeLocation: previous },
          { intakeLocation: order.intakeLocation },
        ),
      },
    });

    return this.findOne(order.id);
  }

  private resolveWarehouseStatuses(query: WarehouseQueryDto) {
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
  private applyUrgencyFilter(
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
  private effectiveDeadlineSql(alias = 'order'): string {
    return `COALESCE(${alias}.delivery_scheduled_at, ${alias}.promised_at)`;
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
  private applyQueueDeadlineOrder(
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
  private async computeUrgencyCounts(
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
  private applyWarehouseUrgency(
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

    const [urgent, intake, ready, warehouse, readyUrgency, warehouseUrgency] =
      await Promise.all([
        // Shoshilinch — ruxsatga bog'liq emas: buyurtmalar ro'yxati hamma
        // rolga ochiq, sidebar badge'i shu songa tayanadi.
        this.orderRepo
          .createQueryBuilder('order')
          .where('order.companyId = :companyId', { companyId })
          .andWhere('order.isUrgent = true')
          .andWhere('order.status NOT IN (:...closed)', {
            closed: [
              OrderLifecycleStatus.COMPLETED,
              OrderLifecycleStatus.CANCELLED,
            ],
          })
          .getCount(),
        canIntake
          ? countByStatus(OrderLifecycleStatus.PENDING_INTAKE)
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
      intake,
      ready,
      readyOverdue: readyUrgency?.overdue,
      warehouse,
      warehouseOverdue: warehouseUrgency?.overdue,
    };
  }

  /** Ombor sahifasi: operator/admin doim, qolganlari sozlamadan. */
  private async assertWarehouseAccess(user: AuthUser): Promise<void> {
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
  async getIntakeCount() {
    const companyId = this.tenantService.requireCompanyId();
    const baseQb = () =>
      this.orderRepo
        .createQueryBuilder('order')
        .where('order.companyId = :companyId', { companyId })
        .andWhere('order.status = :status', {
          status: OrderLifecycleStatus.PENDING_INTAKE,
        });

    const countByIntent = async (
      intent: 'pickup' | 'rework' | 'returned',
    ) => {
      const qb = baseQb();
      this.applyIntakeIntentFilter(qb, intent);
      return qb.getCount();
    };

    const [count, pickup, rework, returned] = await Promise.all([
      baseQb().getCount(),
      countByIntent('pickup'),
      countByIntent('rework'),
      countByIntent('returned'),
    ]);

    return { count, pickup, rework, returned };
  }

  /** Qabul niyati bo'yicha filtr (tab va eski granular filtrlar). */
  private applyIntakeIntentFilter(
    qb: SelectQueryBuilder<Order>,
    intent: string,
  ) {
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

  /** Sexga qabul qilish navbati — PENDING_INTAKE buyurtmalar (admin/qadoqlovchi). */
  async findIntakeQueue(query: IntakeQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const { page, limit, skip } = resolvePagination(query);

    const qb = this.orderRepo
      .createQueryBuilder('order')
      .leftJoinAndSelect('order.customer', 'customer')
      .leftJoinAndSelect('order.driver', 'driver')
      .leftJoinAndSelect('order.items', 'items')
      .leftJoinAndSelect('items.service', 'service')
      .where('order.companyId = :companyId', { companyId })
      .andWhere('order.status = :status', {
        status: OrderLifecycleStatus.PENDING_INTAKE,
      });

    if (query.intent) {
      this.applyIntakeIntentFilter(qb, query.intent);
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

    qb.orderBy('order.isUrgent', 'DESC')
      .addOrderBy('order.orderType', 'DESC')
      .addOrderBy('order.updatedAt', 'ASC')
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
        })),
        total,
        page,
        limit,
      ),
    );
  }

  /**
   * Sexga qabul qilishni tasdiqlaydi (admin/qadoqlovchi). Buyum qaysi sababdan
   * kelganiga (intakeReason) qarab keyingi bosqichga marshrutlanadi:
   * - pickup  → QUEUED (yuvish navbati), yuvuvchilarga xabar.
   * - rework  → QUEUED (rewash), o'sha yuvuvchilarga «Qayta yuvish kerak».
   * - not_accepted → dto.disposition: storage | rewash | reschedule.
   */
  async confirmIntake(orderId: string, dto: ConfirmIntakeDto, user: AuthUser) {
    // Rollar korxona sozlamasidan (endpoint guardi bilan bir manba) — bu yerda
    // qo'shimcha himoya: servis boshqa joydan chaqirilsa ham qoida bir xil.
    const canConfirm = await this.companyPermissions.can(
      this.tenantService.requireCompanyId(),
      user.userId,
      user.role,
      COMPANY_ACTIONS.INTAKE_CONFIRM,
    );
    if (!canConfirm) {
      throw new ForbiddenException("Sexga qabul qilishga ruxsat yo'q");
    }

    const order = await this.loadOrderWithItems(orderId);
    if (order.status !== OrderLifecycleStatus.PENDING_INTAKE) {
      throw new BadRequestException(
        'Faqat qabul kutilayotgan buyurtmani tasdiqlash mumkin',
      );
    }

    // Sexdagi joy — rejimi korxona sozlamasidan (o'chirilgan/ixtiyoriy/majburiy).
    const intakeLocation = await this.companyFieldRules.normalize(
      order.companyId,
      COMPANY_FIELDS.INTAKE_LOCATION,
      dto.intakeLocation,
      'Buyum sexning qaysi joyiga qo\'yilganini kiriting',
    );
    if (intakeLocation !== null) {
      order.intakeLocation = intakeLocation;
    }

    const reason = order.intakeReason;
    const intakeItems = order.items.filter(
      (i) => i.itemStatus === OrderLifecycleStatus.PENDING_INTAKE,
    );

    if (reason === OrderIntakeReason.PICKUP) {
      await this.moveOrderItems(
        order,
        [OrderLifecycleStatus.PENDING_INTAKE],
        OrderLifecycleStatus.QUEUED,
        user,
      );
      // Yuvuvchilarga «yangi buyumlar navbatda» xabari.
      await this.activityLogService.log({
        orderId: order.id,
        activityType: OrderActivityType.PICKUP_ITEMS_RECORDED,
        performedById: user.userId,
        performedByRole: user.role,
        metadata: { itemCount: intakeItems.length },
      });
    } else if (reason === OrderIntakeReason.REWORK) {
      await this.queueItemsForRewash(intakeItems, user, {
        note: dto.note ?? null,
      });
    } else if (reason === OrderIntakeReason.NOT_ACCEPTED) {
      // Yakuniy taqdir: admin tanlovi > haydovchi tanlovi > standart (ombor).
      const disposition =
        dto.disposition ?? order.intakeDisposition ?? 'storage';
      if (disposition === 'rewash') {
        if (!dto.category) {
          throw new BadRequestException(
            'Qayta yuvish uchun kategoriya tanlang',
          );
        }
        await this.queueItemsForRewash(intakeItems, user, {
          category: dto.category,
          extraCategories: dto.extraCategories,
          note: dto.note ?? null,
        });
      } else if (disposition === 'reschedule') {
        // Qayta yetkazish — qadoqlangan holatga, operator-ready navbatiga.
        await this.moveOrderItems(
          order,
          [OrderLifecycleStatus.PENDING_INTAKE],
          OrderLifecycleStatus.PACKAGED,
          user,
        );
      } else {
        // Ombor — qadoqlovchi keyin joyni kiritadi (mavjud oqim).
        order.storageReason =
          dto.note?.trim() || order.storageReason || 'Mijoz qabul qilmadi';
        if (dto.expectedRetrievalAt) {
          order.expectedRetrievalAt = new Date(dto.expectedRetrievalAt);
        }
        await this.moveOrderItems(
          order,
          [OrderLifecycleStatus.PENDING_INTAKE],
          OrderLifecycleStatus.PENDING_STORAGE,
          user,
        );
        // Qadoqlovchiga «omborga joylashtiring» xabari.
        await this.activityLogService.log({
          orderId: order.id,
          activityType: OrderActivityType.STORAGE_REQUESTED,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: { storageReason: order.storageReason },
        });
      }
    } else {
      throw new BadRequestException('Qabul sababi aniqlanmadi');
    }

    const finalDisposition =
      reason === OrderIntakeReason.NOT_ACCEPTED
        ? (dto.disposition ?? order.intakeDisposition ?? 'storage')
        : null;
    order.intakeReason = null;
    order.intakeDisposition = null;
    await this.orderRepo.save(order);
    await this.syncOrderStatus(order.id, user);

    await this.activityLogService.log({
      orderId: order.id,
      activityType: OrderActivityType.INTAKE_CONFIRMED,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        reason,
        disposition: finalDisposition,
        itemCount: intakeItems.length,
        intakeLocation: order.intakeLocation,
      },
    });

    return this.findOne(order.id);
  }

  /**
   * PENDING_INTAKE (yoki boshqa hold) buyumlarni QUEUED (rewash) ga o'tkazadi:
   * yuvuvchi/qadoqlovchilarni tozalaydi va o'sha yuvuvchilarga «Qayta yuvish kerak»
   * bildirishnomasini yuboradi (ITEM_STATUS_CHANGED→QUEUED, isRewash, washerIds).
   */
  private async queueItemsForRewash(
    items: OrderItem[],
    user: AuthUser,
    opts: {
      note?: string | null;
      category?: RewashCategory;
      extraCategories?: RewashCategory[];
    } = {},
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const washerIdsByItem = new Map<string, string[]>();

    await this.dataSource.transaction(async (manager) => {
      for (const item of items) {
        const activeWashers = await manager.find(OrderItemWasher, {
          where: { orderItemId: item.id, companyId, approved: true },
          select: ['workerId'],
        });
        washerIdsByItem.set(
          item.id,
          activeWashers.map((w) => w.workerId),
        );

        applyItemStageTimestamps(item, OrderLifecycleStatus.QUEUED);
        item.itemStatus = OrderLifecycleStatus.QUEUED;
        item.isRewash = true;
        item.kpiCounted = false;
        item.workerId = null;
        item.packagerId = null;
        item.washingStartedAt = null;
        item.washedAt = null;
        item.packagingStartedAt = null;
        item.packagedAt = null;
        clearItemStageLocations(item);

        let category = (item.rewashCategory as RewashCategory | null) ?? null;
        let extras = (item.rewashExtraCategories ?? []) as RewashCategory[];
        let note = item.rewashReason;

        if (opts.category) {
          const resolved = this.resolveRewashCategories(
            opts.category,
            opts.extraCategories,
            opts.note ?? note,
          );
          category = resolved.category;
          extras = resolved.extras;
          note = resolved.note;
        } else if (opts.note?.trim()) {
          note = opts.note.trim();
        }

        if (!category) {
          const resolved = this.resolveRewashCategories(
            RewashCategory.OTHER,
            [],
            note,
          );
          category = resolved.category;
          extras = resolved.extras;
          note = resolved.note;
        }

        item.rewashCategory = category;
        item.rewashExtraCategories = extras;
        item.rewashReason = note;
        await manager.save(item);
        // Bajarilgan ish yozuvlarini RETURNED ga o'tkazamiz (o'chirmasdan) —
        // ish "Bajarilgan"da qoladi, KPI'ga hisoblanmaydi.
        await this.markWorkCompletionsReturned(
          manager,
          item.id,
          companyId,
          user.role,
          user.userId,
          note,
          category,
          extras,
        );
        // Qayta yuvishda eski yuvuvchi/qadoqlovchilar KPI kreditini yo'qotadi.
        await manager.delete(OrderItemWasher, { orderItemId: item.id });
        await manager.delete(OrderItemPackager, { orderItemId: item.id });
      }
    });

    for (const item of items) {
      await this.activityLogService.log({
        orderId: item.orderId,
        activityType: OrderActivityType.ITEM_STATUS_CHANGED,
        orderItemId: item.id,
        shortId: item.shortId,
        fromStatus: OrderLifecycleStatus.PENDING_INTAKE,
        toStatus: OrderLifecycleStatus.QUEUED,
        performedById: user.userId,
        performedByRole: user.role,
        metadata: {
          isRewash: true,
          note: item.rewashReason,
          category: item.rewashCategory,
          washerIds: washerIdsByItem.get(item.id) ?? [],
        },
      });
    }
  }

  private resolveOperatorReadyStatuses(
    scheduled: OperatorReadyQueryDto['scheduled'],
  ): OrderLifecycleStatus[] {
    if (scheduled === 'unscheduled') return [OrderLifecycleStatus.PACKAGED];
    if (scheduled === 'scheduled') {
      return [OrderLifecycleStatus.READY_FOR_DELIVERY];
    }
    return [
      OrderLifecycleStatus.PACKAGED,
      OrderLifecycleStatus.READY_FOR_DELIVERY,
    ];
  }

  /**
   * Tayyor buyurtmalar sonlari: sub-tab badge'lari (unscheduled/scheduled) va
   * rejalashtirilgan muddat chiplari (deliveryScheduledAt bo'yicha).
   */
  async getOperatorReadyCounts() {
    const companyId = this.tenantService.requireCompanyId();

    const countByStatus = (status: OrderLifecycleStatus) =>
      this.orderRepo
        .createQueryBuilder('order')
        .where('order.companyId = :companyId', { companyId })
        .andWhere('order.status = :status', { status })
        .getCount();

    const [unscheduled, scheduled, urgency] = await Promise.all([
      countByStatus(OrderLifecycleStatus.PACKAGED),
      countByStatus(OrderLifecycleStatus.READY_FOR_DELIVERY),
      this.computeUrgencyCounts(
        () =>
          this.orderRepo
            .createQueryBuilder('order')
            .where('order.companyId = :companyId', { companyId })
            .andWhere('order.status = :status', {
              status: OrderLifecycleStatus.READY_FOR_DELIVERY,
            }),
        this.effectiveDeadlineSql('order'),
      ),
    ]);

    return { unscheduled, scheduled, urgency };
  }

  async findOperatorReadyQueue(query: OperatorReadyQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const { page, limit, skip } = resolvePagination(query);

    const isScheduled = query.scheduled === 'scheduled';
    const statuses = this.resolveOperatorReadyStatuses(query.scheduled);
    const deadlineCol = this.effectiveDeadlineSql('order');

    const qb = this.orderRepo
      .createQueryBuilder('order')
      .leftJoinAndSelect('order.customer', 'customer')
      .leftJoinAndSelect('order.deliveryDriver', 'deliveryDriver')
      .leftJoinAndSelect('order.items', 'items')
      .leftJoinAndSelect('items.service', 'service')
      .where('order.companyId = :companyId', { companyId })
      .andWhere('order.fulfillmentMode = :workshopMode', {
        workshopMode: OrderFulfillmentMode.WORKSHOP,
      })
      .andWhere('order.status IN (:...statuses)', { statuses });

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
    if (!isScheduled) {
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

  async claimPickup(orderId: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');
    if (order.fulfillmentMode === OrderFulfillmentMode.ON_SITE) {
      throw new BadRequestException(
        'Bu buyurtma joyida yuvish — haydovchi olib kelishi yo‘q',
      );
    }
    if (order.pickupMode === OrderLogisticsMode.CUSTOMER) {
      throw new BadRequestException(
        'Bu buyurtmada olib kelishni mijozning o‘zi qiladi',
      );
    }
    if (order.status !== OrderLifecycleStatus.PENDING) {
      throw new BadRequestException(
        'Faqat kutilayotgan buyurtmani olish mumkin',
      );
    }
    if (order.driverId && order.driverId !== user.userId) {
      throw new ForbiddenException('Buyurtma boshqa haydovchiga tayinlangan');
    }
    // Allaqachon shu haydovchiga tayinlangan — idempotent, qayta yozmaymiz.
    if (order.driverId === user.userId) return this.findOne(orderId);

    // Atomar egallash: faqat hali egallanmagan (driver_id IS NULL) va PENDING
    // buyurtma yangilanadi. Ikki haydovchi bir vaqtda claim qilsa, DB darajasida
    // faqat bittasi yutadi (affected === 1), qolgani uchun affected === 0 bo'ladi.
    const result = await this.orderRepo.update(
      {
        id: orderId,
        companyId,
        status: OrderLifecycleStatus.PENDING,
        driverId: IsNull(),
      },
      { driverId: user.userId, pickupDriverAssignedAt: new Date() },
    );

    if (!result.affected) {
      // Poyga: shu oraliqda boshqa haydovchi egalladi yoki holat o'zgardi.
      const fresh = await this.orderRepo.findOne({
        where: { id: orderId, companyId },
      });
      if (fresh?.driverId && fresh.driverId !== user.userId) {
        throw new ForbiddenException('Buyurtma boshqa haydovchiga tayinlangan');
      }
      if (fresh?.driverId === user.userId) return this.findOne(orderId);
      throw new BadRequestException(
        'Faqat kutilayotgan buyurtmani olish mumkin',
      );
    }

    await this.activityLogService.log({
      orderId,
      activityType: OrderActivityType.ORDER_CLAIMED,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: { phase: 'pickup' },
    });

    return this.findOne(orderId);
  }

  async confirmEnRoute(orderId: string, user: AuthUser) {
    const order = await this.getOrderForDriverAction(orderId, user, 'pickup');
    if (order.status !== OrderLifecycleStatus.PENDING) {
      throw new BadRequestException(
        "Buyurtma allaqachon yo'lda yoki keyingi bosqichda",
      );
    }
    if (!order.driverId) {
      order.driverId = user.userId;
    }

    order.status = OrderLifecycleStatus.IN_TRANSIT;
    order.pickupEnRouteAt = new Date();
    await this.orderRepo.save(order);

    await this.activityLogService.log({
      orderId,
      activityType: OrderActivityType.EN_ROUTE_CONFIRMED,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        phase: 'pickup',
        enRouteAt: order.pickupEnRouteAt,
        scheduledAt: order.pickupScheduledAt,
      },
    });

    return this.findOne(orderId);
  }

  /** Haydovchi xato egallagan buyurtmani qaytaradi (hali yo‘lda emas). */
  async releaseClaim(orderId: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');
    if (order.driverId !== user.userId) {
      throw new ForbiddenException('Bu buyurtmani siz egallamagan');
    }
    if (order.status !== OrderLifecycleStatus.PENDING) {
      throw new BadRequestException(
        'Faqat hali yo‘lda bo‘lmagan egallashni bekor qilish mumkin',
      );
    }
    // Avvalgi mas'ulni yozib qo'yamiz: bildirishnoma ham, tarix ham «kim voz
    // kechdi» degan savolga javob bera olsin (joyida yuvishda ham shunday).
    const previous = await this.findUserSummary(user.userId);
    order.driverId = null;
    order.pickupDriverAssignedAt = null;
    await this.orderRepo.save(order);
    await this.activityLogService.log({
      orderId,
      activityType: OrderActivityType.PICKUP_DRIVER_ASSIGNED,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        phase: 'pickup',
        released: true,
        driverId: null,
        previousDriverId: user.userId,
        previousDriverName: previous?.fullName ?? null,
      },
    });
    return this.findOne(orderId);
  }

  /** «Yo‘lda»ni bekor — buyumlar hali yozilmagan bo‘lsa. */
  async undoEnRoute(orderId: string, user: AuthUser) {
    const order = await this.getOrderForDriverAction(orderId, user, 'pickup');
    if (order.status !== OrderLifecycleStatus.IN_TRANSIT) {
      throw new BadRequestException('Buyurtma yo‘lda emas');
    }
    const companyId = this.tenantService.requireCompanyId();
    const itemCount = await this.itemRepo.count({
      where: { orderId, companyId },
    });
    if (itemCount > 0) {
      throw new BadRequestException(
        'Buyumlar allaqachon yozilgan — «yo‘lda»ni bekor qilib bo‘lmaydi',
      );
    }
    order.status = OrderLifecycleStatus.PENDING;
    order.pickupEnRouteAt = null;
    await this.orderRepo.save(order);
    await this.activityLogService.log({
      orderId,
      activityType: OrderActivityType.ORDER_STATUS_CHANGED,
      fromStatus: OrderLifecycleStatus.IN_TRANSIT,
      toStatus: OrderLifecycleStatus.PENDING,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: { undo: true, undoKind: 'en_route' },
    });
    return this.findOne(orderId);
  }

  /**
   * Mijozdan olingan gilamlarni mashinaga solish. Status yo‘lda qoladi —
   * sexga topshirish `completePickup`.
   */
  async confirmPickupInVan(orderId: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.getOrderForDriverAction(orderId, user, 'pickup');
    if (order.status !== OrderLifecycleStatus.IN_TRANSIT) {
      throw new BadRequestException("Avval yo'lga chiqishni tasdiqlang");
    }
    if (order.pickupInVanAt) {
      return this.findOne(orderId);
    }
    const draftCount = await this.itemRepo.count({
      where: {
        orderId,
        companyId,
        itemStatus: OrderLifecycleStatus.IN_TRANSIT,
      },
    });
    if (draftCount === 0) {
      throw new BadRequestException('Avval buyumlarni kiriting');
    }

    order.pickupInVanAt = new Date();
    await this.orderRepo.save(order);
    await this.activityLogService.log({
      orderId,
      activityType: OrderActivityType.ORDER_STATUS_CHANGED,
      fromStatus: OrderLifecycleStatus.IN_TRANSIT,
      toStatus: OrderLifecycleStatus.IN_TRANSIT,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        inVan: true,
        fulfillmentMode: OrderFulfillmentMode.WORKSHOP,
      },
    });
    return this.findOne(orderId);
  }

  /** «Mashinaga oldim»ni bekor — yana Yo‘lda (tahrir/avans). */
  async undoPickupInVan(orderId: string, user: AuthUser) {
    const order = await this.getOrderForDriverAction(orderId, user, 'pickup');
    if (order.status !== OrderLifecycleStatus.IN_TRANSIT) {
      throw new BadRequestException('Buyurtma yo‘lda emas');
    }
    if (!order.pickupInVanAt) {
      throw new BadRequestException('Buyurtma mashinada emas');
    }
    order.pickupInVanAt = null;
    await this.orderRepo.save(order);
    await this.activityLogService.log({
      orderId,
      activityType: OrderActivityType.ORDER_STATUS_CHANGED,
      fromStatus: OrderLifecycleStatus.IN_TRANSIT,
      toStatus: OrderLifecycleStatus.IN_TRANSIT,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        undo: true,
        undoKind: 'pickup_in_van',
        fulfillmentMode: OrderFulfillmentMode.WORKSHOP,
      },
    });
    return this.findOne(orderId);
  }

  /**
   * 1-qadam: mijozdan olingan buyumlarni SAQLAYDI. Buyumlar `IN_TRANSIT`
   * holatida yaratiladi (yuvuvchi navbatida hali ko'rinmaydi) va buyurtma
   * Yo'lda (IN_TRANSIT) qoladi. Haydovchi buyumlarga nuqson isbotini biriktirib,
   * so'ng `completePickup` bilan yakunlaydi. Qayta chaqirilsa — hali navbatga
   * tushmagan (IN_TRANSIT) buyumlar almashtiriladi (tahrirlash).
   */
  async recordPickupItems(
    orderId: string,
    dto: RecordPickupItemsDto,
    user: AuthUser,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.getOrderForDriverAction(orderId, user, 'pickup');

    if (order.status !== OrderLifecycleStatus.IN_TRANSIT) {
      throw new BadRequestException("Avval yo'lga chiqishni tasdiqlang");
    }
    if (order.pickupInVanAt) {
      throw new BadRequestException(
        'Gilamlar mashinada — tahrir uchun avval mashinadan qaytaring',
      );
    }
    if (!dto.lines?.length) {
      throw new BadRequestException('Kamida bitta xizmat qatorini kiriting');
    }

    const existing = await this.itemRepo.find({
      where: { orderId, companyId },
    });
    // Faqat hali navbatga tushmagan (IN_TRANSIT) qoralama buyumlarni almashtirish
    // mumkin. Boshqa holat bo'lsa — olib kelish allaqachon yakunlangan.
    if (
      existing.some((i) => i.itemStatus !== OrderLifecycleStatus.IN_TRANSIT)
    ) {
      throw new BadRequestException('Buyurtma buyumlari allaqachon kiritilgan');
    }
    if (existing.length) {
      await this.itemRepo.remove(existing);
    }

    const fullOrder = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
    });
    if (!fullOrder) throw new NotFoundException('Buyurtma topilmadi');

    const newItems = await this.createItemsFromPickupLines(
      fullOrder,
      dto.lines,
      0,
      OrderLifecycleStatus.IN_TRANSIT,
    );

    await this.itemRepo.save(newItems);
    await this.recalculateOrderTotal(orderId);
    // Buyurtma Yo'lda qoladi; yuvuvchiga xabar yo'q — bu faqat qoralama saqlash.

    return this.findOne(orderId);
  }

  /**
   * Buyumga nuqson isbotini biriktiradi: rasm + izoh.
   * Haydovchi — olib kelish (IN_TRANSIT). Joyida yuvuvchi — tashrif yoki ish (IN_TRANSIT / WASHING).
   */
  async setPickupItemEvidence(
    itemId: string,
    dto: PickupItemEvidenceDto,
    user: AuthUser,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const item = await this.itemRepo.findOne({
      where: { id: itemId, companyId },
      relations: ['order'],
    });
    if (!item) throw new NotFoundException('Buyum topilmadi');
    if (!item.order) throw new NotFoundException('Buyurtma topilmadi');

    if (item.order.fulfillmentMode === OrderFulfillmentMode.ON_SITE) {
      await this.getOrderForOnSiteParticipantAction(item.orderId, user);
      if (
        item.order.status !== OrderLifecycleStatus.IN_TRANSIT &&
        item.order.status !== OrderLifecycleStatus.WASHING
      ) {
        throw new BadRequestException(
          'Nuqsonni faqat ish yakunlanmasidan oldin biriktirish mumkin',
        );
      }
    } else {
      await this.getOrderForDriverAction(item.orderId, user, 'pickup');
      if (item.order.status !== OrderLifecycleStatus.IN_TRANSIT) {
        throw new BadRequestException(
          'Nuqsonni faqat olib kelish yakunlanmasidan oldin biriktirish mumkin',
        );
      }
      if (item.order.pickupInVanAt) {
        throw new BadRequestException(
          'Gilamlar mashinada — nuqson uchun avval mashinadan qaytaring',
        );
      }
    }

    item.defectPhotos = (dto.photos ?? []).filter((u) => !!u);
    item.defectNote = dto.note?.trim() || null;
    await this.itemRepo.save(item);

    return this.findOne(item.orderId);
  }

  /**
   * 2-qadam: olib kelishni YAKUNLAYDI — haydovchi buyumlarni sexga topshiradi.
   * Buyumlar QUEUED ga EMAS, PENDING_INTAKE ga o'tadi: admin/qadoqlovchi jismonan
   * qabul qilishi (confirmIntake) kutiladi. pickedUpAt o'rnatiladi. Yuvuvchilarga
   * xabar QABULDAN keyin boradi.
   */
  async completePickup(orderId: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.getOrderForDriverAction(orderId, user, 'pickup');

    if (order.status !== OrderLifecycleStatus.IN_TRANSIT) {
      throw new BadRequestException("Avval yo'lga chiqishni tasdiqlang");
    }
    if (!order.pickupInVanAt) {
      throw new BadRequestException(
        'Avval gilamlarni mashinaga oling («Mashinaga oldim»)',
      );
    }

    const items = await this.itemRepo.find({
      where: { orderId, companyId },
    });
    if (!items.length) {
      throw new BadRequestException('Avval buyumlarni kiriting');
    }

    for (const item of items) {
      if (item.itemStatus === OrderLifecycleStatus.IN_TRANSIT) {
        item.itemStatus = OrderLifecycleStatus.PENDING_INTAKE;
      }
    }
    await this.itemRepo.save(items);

    await this.recalculateOrderTotal(orderId);
    if (order.driverId) {
      await this.payrollService.freezeOrderPickupPercent(order);
    }
    await this.orderRepo.update(
      { id: orderId, companyId },
      {
        intakeReason: OrderIntakeReason.PICKUP,
        pickedUpAt: new Date(),
        ...(order.driverPickupPercent != null
          ? { driverPickupPercent: order.driverPickupPercent }
          : {}),
      },
    );
    // Buyum qo'lga tegdi — va'da shu kundan qayta hisoblanadi.
    await this.refreshPromiseAfterIntake(orderId, user);
    await this.syncOrderStatus(orderId, user);

    await this.activityLogService.log({
      orderId,
      activityType: OrderActivityType.INTAKE_PENDING,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: { reason: OrderIntakeReason.PICKUP, itemCount: items.length },
    });

    return this.findOne(orderId);
  }

  async addOrderItems(
    orderId: string,
    dto: RecordPickupItemsDto,
    user: AuthUser,
  ) {
    await this.assertCanCorrectOrder(user);

    const companyId = this.tenantService.requireCompanyId();
    const order = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
      relations: ['items'],
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');
    this.assertAdminCanEditOrder(order);

    if (!dto.lines?.length) {
      throw new BadRequestException('Kamida bitta xizmat qatorini kiriting');
    }

    const existingCount = order.items?.length ?? 0;
    const itemStatus = this.resolveAddedItemStatus(order);

    const newItems = await this.createItemsFromPickupLines(
      order,
      dto.lines,
      existingCount,
      itemStatus,
    );

    await this.itemRepo.save(newItems);
    await this.recalculateOrderTotal(orderId);
    await this.syncOrderStatus(orderId, user);

    await this.activityLogService.log({
      orderId,
      activityType: OrderActivityType.ORDER_ITEMS_ADDED,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: { itemCount: newItems.length, lines: dto.lines },
    });

    return this.findOne(orderId);
  }

  /** Buyurtmaga qo'shiladigan yangi buyum holati — joriy bosqichga mos. */
  private resolveAddedItemStatus(order: Order): OrderLifecycleStatus {
    const existing = order.items ?? [];

    if (order.status === OrderLifecycleStatus.PENDING_INTAKE) {
      return OrderLifecycleStatus.PENDING_INTAKE;
    }
    if (order.status === OrderLifecycleStatus.PENDING_STORAGE) {
      return OrderLifecycleStatus.PENDING_STORAGE;
    }
    if (order.status === OrderLifecycleStatus.IN_STORAGE) {
      return OrderLifecycleStatus.IN_STORAGE;
    }
    if (order.status === OrderLifecycleStatus.IN_TRANSIT) {
      return OrderLifecycleStatus.IN_TRANSIT;
    }
    if (order.status === OrderLifecycleStatus.PENDING) {
      if (
        existing.some((i) => i.itemStatus === OrderLifecycleStatus.IN_TRANSIT)
      ) {
        return OrderLifecycleStatus.IN_TRANSIT;
      }
      return OrderLifecycleStatus.PENDING;
    }

    // Sexda qabul qilingan yoki undan keyingi bosqich — yuvish navbatiga.
    return OrderLifecycleStatus.QUEUED;
  }

  private async createItemsFromPickupLines(
    order: Order,
    lines: RecordPickupItemsDto['lines'],
    existingItemCount: number,
    itemStatus: OrderLifecycleStatus = OrderLifecycleStatus.QUEUED,
  ): Promise<OrderItem[]> {
    const companyId = order.companyId;
    let itemIndex = existingItemCount;
    const newItems: OrderItem[] = [];

    const serviceIds = lines.map((l) => l.serviceId);
    const services = await this.serviceRepo.find({
      where: { id: In(serviceIds), companyId, isActive: true },
    });
    const serviceMap = new Map(services.map((s) => [s.id, s]));

    for (const line of lines) {
      const service = serviceMap.get(line.serviceId);
      if (!service) throw new NotFoundException('Xizmat topilmadi');

      const count = Math.max(1, Math.floor(line.quantity));
      const area =
        line.width && line.length ? line.width * line.length : undefined;

      for (let i = 0; i < count; i++) {
        itemIndex += 1;
        const resolvedUnitPrice = resolveItemUnitPrice(
          {
            unitPrice:
              line.unitPrice != null && line.unitPrice >= 0
                ? line.unitPrice.toFixed(2)
                : null,
          },
          service,
          order.servicePriceOverrides,
          service.id,
        );
        newItems.push(
          this.itemRepo.create({
            companyId,
            orderId: order.id,
            serviceId: service.id,
            shortId: this.orderNumberService.buildShortId(
              order.orderNumber,
              itemIndex,
            ),
            width: line.width?.toString() ?? null,
            length: line.length?.toString() ?? null,
            area:
              service.unitType === ServiceUnitType.SQ_METER && area
                ? area.toString()
                : null,
            quantity: service.unitType === ServiceUnitType.PIECE ? 1 : 1,
            unitPrice: resolvedUnitPrice.toFixed(2),
            itemStatus,
            ...(itemStatus === OrderLifecycleStatus.QUEUED
              ? { queuedAt: new Date() }
              : {}),
            ...(itemStatus === OrderLifecycleStatus.WASHING
              ? { washingStartedAt: new Date() }
              : {}),
          }),
        );
      }
    }

    return newItems;
  }

  async startDelivery(orderId: string, user: AuthUser) {
    const order = await this.getOrderForDriverAction(orderId, user, 'delivery');
    if (order.status !== OrderLifecycleStatus.READY_FOR_DELIVERY) {
      throw new BadRequestException('Buyurtma yetkazishga tayyor emas');
    }

    await this.itemRepo.update(
      {
        orderId: order.id,
        companyId: order.companyId,
        itemStatus: OrderLifecycleStatus.READY_FOR_DELIVERY,
      },
      { itemStatus: OrderLifecycleStatus.OUT_FOR_DELIVERY },
    );

    if (!order.deliveryDriverId) {
      order.deliveryDriverId = user.userId;
      order.deliveryDriverAssignedAt = new Date();
      await this.orderRepo.save(order);
    }

    order.deliveryEnRouteAt = new Date();
    await this.orderRepo.save(order);

    await this.syncOrderStatus(orderId, user);

    await this.activityLogService.log({
      orderId,
      activityType: OrderActivityType.DELIVERY_STARTED,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        phase: 'delivery',
        enRouteAt: order.deliveryEnRouteAt,
        scheduledAt: order.deliveryScheduledAt,
        itemCount: order.items?.length ?? null,
      },
    });

    return this.findOne(orderId);
  }

  /** Yetkazish «yo‘lda»ni bekor — buyumlar hali yetkazilmagan bo‘lsa. */
  async undoDeliveryEnRoute(orderId: string, user: AuthUser) {
    const order = await this.getOrderForDriverAction(orderId, user, 'delivery');
    if (order.status !== OrderLifecycleStatus.OUT_FOR_DELIVERY) {
      throw new BadRequestException('Buyurtma yetkazish yo‘lida emas');
    }

    const companyId = this.tenantService.requireCompanyId();
    const completedCount = await this.itemRepo.count({
      where: {
        orderId,
        companyId,
        itemStatus: OrderLifecycleStatus.COMPLETED,
      },
    });
    if (completedCount > 0) {
      throw new BadRequestException(
        'Baʼzi buyumlar allaqachon yetkazilgan — bekor qilib bo‘lmaydi',
      );
    }

    await this.itemRepo.update(
      {
        orderId: order.id,
        companyId: order.companyId,
        itemStatus: OrderLifecycleStatus.OUT_FOR_DELIVERY,
      },
      { itemStatus: OrderLifecycleStatus.READY_FOR_DELIVERY },
    );

    order.status = OrderLifecycleStatus.READY_FOR_DELIVERY;
    order.deliveryEnRouteAt = null;
    await this.orderRepo.save(order);

    await this.activityLogService.log({
      orderId,
      activityType: OrderActivityType.ORDER_STATUS_CHANGED,
      fromStatus: OrderLifecycleStatus.OUT_FOR_DELIVERY,
      toStatus: OrderLifecycleStatus.READY_FOR_DELIVERY,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        undo: true,
        undoKind: 'delivery_en_route',
        phase: 'delivery',
      },
    });

    return this.findOne(orderId);
  }

  async completeDelivery(orderId: string, user: AuthUser) {
    const order = await this.getOrderForDriverAction(orderId, user, 'delivery');
    if (order.status !== OrderLifecycleStatus.OUT_FOR_DELIVERY) {
      throw new BadRequestException('Avval yetkazishni boshlang');
    }

    await this.itemRepo.update(
      {
        orderId: order.id,
        companyId: order.companyId,
        itemStatus: OrderLifecycleStatus.OUT_FOR_DELIVERY,
      },
      { itemStatus: OrderLifecycleStatus.COMPLETED },
    );

    const deliveredAt = new Date();
    await this.payrollService.freezeOrderDeliveryPercent(order);
    await this.orderRepo.update(
      { id: orderId, companyId: order.companyId },
      {
        deliveredAt,
        completedAt: deliveredAt,
        ...(order.driverDeliveryPercent != null
          ? { driverDeliveryPercent: order.driverDeliveryPercent }
          : {}),
      },
    );
    // Statusni delivered_at yozilgach sync qilamiz (sync delivered_at ni o‘chirib yubormasligi uchun).
    await this.syncOrderStatus(orderId, user);

    await this.activityLogService.log({
      orderId,
      activityType: OrderActivityType.DELIVERY_COMPLETED,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        itemCount: order.items?.length ?? null,
        totalAmount: order.totalAmount,
        paidAmount: order.paidAmount,
        remainingAmount: (
          Number(order.totalAmount) - Number(order.paidAmount)
        ).toFixed(2),
      },
    });

    // To'lovsiz yetkazildi — qolgan summa mijoz qarziga yoziladi
    const remaining = Number(order.totalAmount) - Number(order.paidAmount);
    if (remaining > 0) {
      await this.paymentsService.syncCustomerDebt(order.customerId);
      await this.activityLogService.log({
        orderId,
        activityType: OrderActivityType.ORDER_CLOSED,
        performedById: user.userId,
        performedByRole: user.role,
        metadata: {
          totalAmount: order.totalAmount,
          paidAmount: order.paidAmount,
          debt: remaining.toFixed(2),
        },
      });
    }

    return this.findOne(orderId);
  }

  /**
   * Mijoz o‘zi olib kelgan buyurtma: operator sexda buyumlarni qabul qiladi.
   * Buyumlar to‘g‘ridan-to‘g‘ri QUEUED ga o‘tadi (intake bosqichi o‘tkazib yuboriladi).
   */
  async confirmCustomerDropOff(
    orderId: string,
    dto: RecordPickupItemsDto,
    user: AuthUser,
  ) {
    await this.assertCanCorrectOrder(user);
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
      relations: ['items'],
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');

    if (order.pickupMode !== OrderLogisticsMode.CUSTOMER) {
      throw new BadRequestException(
        'Bu amal faqat «mijoz o‘zi olib keladi» buyurtmalar uchun',
      );
    }
    if (order.status !== OrderLifecycleStatus.PENDING) {
      throw new BadRequestException(
        'Mijoz olib kelishini faqat kutilayotgan buyurtmada tasdiqlash mumkin',
      );
    }
    if (!dto.lines?.length) {
      throw new BadRequestException('Kamida bitta xizmat qatorini kiriting');
    }
    if (order.items.length) {
      throw new BadRequestException(
        'Buyurtmada allaqachon buyumlar bor — avval ularni tahrirlang',
      );
    }

    const newItems = await this.createItemsFromPickupLines(
      order,
      dto.lines,
      0,
      OrderLifecycleStatus.QUEUED,
    );
    await this.itemRepo.save(newItems);
    await this.recalculateOrderTotal(orderId);
    await this.orderRepo.update(
      { id: orderId, companyId },
      { pickedUpAt: new Date() },
    );
    // Mijoz o'zi olib keldi — sanoq bugundan.
    await this.refreshPromiseAfterIntake(orderId, user);
    await this.syncOrderStatus(orderId, user);

    await this.activityLogService.log({
      orderId,
      activityType: OrderActivityType.CUSTOMER_DROPOFF_CONFIRMED,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: { itemCount: newItems.length },
    });

    return this.findOne(orderId);
  }

  /**
   * Mijoz o‘zi olib ketadi: READY_FOR_DELIVERY dan to‘g‘ridan-to‘g‘ri COMPLETED.
   */
  async confirmCustomerCollect(orderId: string, user: AuthUser) {
    await this.assertCanCorrectOrder(user);
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
      relations: ['items'],
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');

    if (order.deliveryMode !== OrderLogisticsMode.CUSTOMER) {
      throw new BadRequestException(
        'Bu amal faqat «mijoz o‘zi olib ketadi» buyurtmalar uchun',
      );
    }
    const canCollect =
      order.status === OrderLifecycleStatus.PACKAGED ||
      order.status === OrderLifecycleStatus.READY_FOR_DELIVERY;
    if (!canCollect) {
      throw new BadRequestException(
        'Buyurtma hali mijozga topshirishga tayyor emas',
      );
    }

    await this.itemRepo
      .createQueryBuilder()
      .update(OrderItem)
      .set({ itemStatus: OrderLifecycleStatus.COMPLETED })
      .where('order_id = :orderId', { orderId: order.id })
      .andWhere('company_id = :companyId', { companyId })
      .andWhere('item_status IN (:...statuses)', {
        statuses: [
          OrderLifecycleStatus.PACKAGED,
          OrderLifecycleStatus.READY_FOR_DELIVERY,
        ],
      })
      .execute();

    const deliveredAt = new Date();
    await this.orderRepo.update(
      { id: orderId, companyId },
      { deliveredAt, completedAt: deliveredAt },
    );
    await this.syncOrderStatus(orderId, user);

    await this.activityLogService.log({
      orderId,
      activityType: OrderActivityType.CUSTOMER_COLLECTED,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        itemCount: order.items?.length ?? null,
        totalAmount: order.totalAmount,
        paidAmount: order.paidAmount,
        remainingAmount: (
          Number(order.totalAmount) - Number(order.paidAmount)
        ).toFixed(2),
      },
    });

    const remaining = Number(order.totalAmount) - Number(order.paidAmount);
    if (remaining > 0) {
      await this.paymentsService.syncCustomerDebt(order.customerId);
      await this.activityLogService.log({
        orderId,
        activityType: OrderActivityType.ORDER_CLOSED,
        performedById: user.userId,
        performedByRole: user.role,
        metadata: {
          totalAmount: order.totalAmount,
          paidAmount: order.paidAmount,
          debt: remaining.toFixed(2),
        },
      });
    }

    return this.findOne(orderId);
  }

  /**
   * Olib kelish / yetkazish usulini o‘zgartirish (haydovchi ↔ mijoz).
   * Reja yuvishdan keyin ham o‘zgarishi mumkin.
   */
  async updateLogisticsMode(
    orderId: string,
    dto: UpdateLogisticsModeDto,
    user: AuthUser,
  ) {
    await this.assertCanCorrectOrder(user);
    if (dto.pickupMode === undefined && dto.deliveryMode === undefined) {
      throw new BadRequestException('Kamida bitta usul yuborilishi kerak');
    }

    const companyId = this.tenantService.requireCompanyId();
    const order = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
      relations: ['items'],
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');

    if (
      order.status === OrderLifecycleStatus.COMPLETED ||
      order.status === OrderLifecycleStatus.CANCELLED
    ) {
      throw new BadRequestException(
        'Yakunlangan yoki bekor qilingan buyurtmada usulni o‘zgartirib bo‘lmaydi',
      );
    }

    const changes: Record<string, unknown> = {};

    if (dto.pickupMode !== undefined && dto.pickupMode !== order.pickupMode) {
      const canChangePickup =
        order.status === OrderLifecycleStatus.PENDING ||
        (order.status === OrderLifecycleStatus.IN_TRANSIT &&
          order.items.length === 0);
      if (!canChangePickup) {
        throw new BadRequestException(
          'Olib kelish usulini faqat buyumlar qabul qilinishidan oldin o‘zgartirish mumkin',
        );
      }

      const previous = order.pickupMode;
      order.pickupMode = dto.pickupMode;
      if (dto.pickupMode === OrderLogisticsMode.CUSTOMER) {
        order.driverId = null;
        delete (order as { driver?: unknown }).driver;
        order.pickupScheduledAt = null;
        order.driverNote = null;
      }
      changes.pickupMode = { from: previous, to: dto.pickupMode };
    }

    if (
      dto.deliveryMode !== undefined &&
      dto.deliveryMode !== order.deliveryMode
    ) {
      if (order.status === OrderLifecycleStatus.OUT_FOR_DELIVERY) {
        throw new BadRequestException(
          'Yetkazish boshlangandan keyin usulni o‘zgartirib bo‘lmaydi',
        );
      }
      const previous = order.deliveryMode;
      order.deliveryMode = dto.deliveryMode;
      if (dto.deliveryMode === OrderLogisticsMode.CUSTOMER) {
        order.deliveryDriverId = null;
        delete (order as { deliveryDriver?: unknown }).deliveryDriver;
        order.deliveryScheduledAt = null;
        // Rejalashtirilgan (READY) dan mijoz olib ketishga o‘tganda —
        // PACKAGED ga qaytaramiz: «Rejalashtirilmagan» tabiga tushadi
        // (boshidan mijoz olib ketadi deb yaratilgandagi kabi).
        const readyItems = (order.items ?? []).filter(
          (i) => i.itemStatus === OrderLifecycleStatus.READY_FOR_DELIVERY,
        );
        for (const item of readyItems) {
          item.itemStatus = OrderLifecycleStatus.PACKAGED;
          await this.itemRepo.save(item);
        }
      } else if (
        order.status === OrderLifecycleStatus.READY_FOR_DELIVERY &&
        !order.deliveryDriverId
      ) {
        // Mijozdan haydovchiga o‘tganda — packaged ga qaytarib, operator
        // qayta rejalashtiradi.
        const readyItems = (order.items ?? []).filter(
          (i) => i.itemStatus === OrderLifecycleStatus.READY_FOR_DELIVERY,
        );
        for (const item of readyItems) {
          item.itemStatus = OrderLifecycleStatus.PACKAGED;
          await this.itemRepo.save(item);
        }
      }
      changes.deliveryMode = { from: previous, to: dto.deliveryMode };
    }

    if (!Object.keys(changes).length) {
      return this.findOne(orderId);
    }

    await this.orderRepo.save(order);
    if (changes.deliveryMode) {
      await this.syncOrderStatus(orderId, user);
    }

    await this.activityLogService.log({
      orderId,
      activityType: OrderActivityType.LOGISTICS_MODE_CHANGED,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: changes,
    });

    return this.findOne(orderId);
  }

  async measureAndWash(itemId: string, dto: MeasureAndWashDto, user: AuthUser) {
    if (user.role !== UserRole.WASHER && user.role !== UserRole.COMPANY_ADMIN) {
      throw new ForbiddenException("Faqat yuvuvchi o'lchashi mumkin");
    }

    const companyId = this.tenantService.requireCompanyId();
    const item = await this.itemRepo.findOne({
      where: { id: itemId, companyId },
      relations: ['order', 'service'],
    });
    if (!item) throw new NotFoundException('Buyum topilmadi');
    if (item.itemStatus !== OrderLifecycleStatus.QUEUED) {
      throw new BadRequestException('Faqat navbatdagi buyumni yuvish mumkin');
    }

    const service = item.service;
    if (service?.unitType === ServiceUnitType.SQ_METER) {
      const nextWidth =
        dto.width ?? (dto.length != null ? Number(item.width) : undefined);
      const nextLength =
        dto.length ?? (dto.width != null ? Number(item.length) : undefined);
      const area =
        dto.area ??
        (nextWidth && nextLength ? nextWidth * nextLength : undefined) ??
        (item.area ? Number(item.area) : undefined);
      if (!area) {
        throw new BadRequestException("O'lcham yoki maydon kiritilishi shart");
      }
      if (dto.width != null) item.width = dto.width.toString();
      if (dto.length != null) item.length = dto.length.toString();
      item.area = area.toString();
    }

    if (service?.unitType === ServiceUnitType.KG) {
      // Vazn (kg) `area` maydonida saqlanadi.
      const weight = dto.area ?? (item.area ? Number(item.area) : undefined);
      if (!weight) {
        throw new BadRequestException('Vazn (kg) kiritilishi shart');
      }
      item.area = weight.toString();
    }

    if (
      user.role === UserRole.WASHER &&
      dto.unitPrice != null &&
      dto.unitPrice >= 0
    ) {
      const agreed = resolveAgreedUnitPrice(
        item.serviceId,
        item.order.servicePriceOverrides,
      );
      if (agreed != null && dto.unitPrice > agreed + 0.009) {
        throw new BadRequestException(
          `Kelishilgan narxdan (${agreed.toFixed(2)}) yuqori kiritib bo'lmaydi`,
        );
      }
    }

    if (dto.unitPrice != null && dto.unitPrice >= 0) {
      item.unitPrice = resolveItemUnitPrice(
        { unitPrice: dto.unitPrice.toFixed(2) },
        service!,
        item.order.servicePriceOverrides,
        item.serviceId,
      ).toFixed(2);
    } else if (!item.unitPrice) {
      item.unitPrice = resolveItemUnitPrice(
        item,
        service!,
        item.order.servicePriceOverrides,
        item.serviceId,
      ).toFixed(2);
    }

    // Asosiy yuvuvchi: admin boshqa xodimni belgilashi mumkin.
    let leadId = user.userId;
    if (dto.leadWasherId) {
      if (user.role !== UserRole.COMPANY_ADMIN) {
        throw new ForbiddenException(
          'Faqat admin boshqa yuvuvchini belgilashi mumkin',
        );
      }
      const [resolved] = await this.resolveWasherIds(
        [dto.leadWasherId],
        companyId,
      );
      if (!resolved) {
        throw new BadRequestException('Belgilangan yuvuvchi topilmadi');
      }
      leadId = resolved;
    }

    // Asosiy yuvuvchi belgilagan yordamchilar (o'zidan tashqari, faqat yuvuvchilar)
    const helperIds = await this.resolveWasherIds(
      (dto.additionalWasherIds ?? []).filter((id) => id !== leadId),
      companyId,
    );

    item.workerId = leadId;
    item.kpiCounted = !item.isRewash;
    const fromStatus = item.itemStatus;
    applyItemStageTimestamps(item, OrderLifecycleStatus.WASHING);
    item.itemStatus = OrderLifecycleStatus.WASHING;
    await this.dataSource.transaction(async (manager) => {
      await manager.save(item);
      // Asosiy yuvuvchi (lead)
      await manager.save(
        manager.create(OrderItemWasher, {
          companyId,
          orderItemId: item.id,
          workerId: leadId,
          isLead: true,
          approved: true,
          share: '1',
        }),
      );
      // Belgilangan yordamchilar — darrov faol (lead ularni tanladi)
      for (const helperId of helperIds) {
        await manager.save(
          manager.create(OrderItemWasher, {
            companyId,
            orderItemId: item.id,
            workerId: helperId,
            isLead: false,
            approved: true,
            share: '1',
          }),
        );
      }
      if (dto.shares?.length) {
        await this.applyWasherShares(item.id, dto.shares, manager);
      } else {
        await this.recomputeWasherShares(item.id, manager);
      }
    });
    await this.recalculateOrderTotal(item.orderId);

    await this.activityLogService.log({
      orderId: item.orderId,
      activityType: OrderActivityType.ITEM_STATUS_CHANGED,
      orderItemId: item.id,
      shortId: item.shortId,
      fromStatus,
      toStatus: OrderLifecycleStatus.WASHING,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        width: item.width,
        length: item.length,
        area: item.area,
        unitPrice: item.unitPrice,
      },
    });

    // Belgilangan har bir yordamchi uchun tarixga yozuv (+ o'sha yuvuvchiga bildirishnoma)
    for (const helperId of helperIds) {
      const helper = await this.findUserSummary(helperId);
      await this.activityLogService.log({
        orderId: item.orderId,
        activityType: OrderActivityType.WASHER_JOINED,
        orderItemId: item.id,
        shortId: item.shortId,
        performedById: user.userId,
        performedByRole: user.role,
        metadata: {
          workerId: helperId,
          washerName: helper?.fullName ?? null,
          assignedByLead: true,
        },
      });
    }

    await this.syncOrderStatus(item.orderId, user);
    return item;
  }

  /**
   * Berilgan ID'lardan haqiqiy, faol YUVUVCHI foydalanuvchilarni tekshiradi.
   * Noto'g'ri yoki yuvuvchi bo'lmagan ID'lar chetlab o'tiladi.
   */
  private async resolveWasherIds(
    ids: string[],
    companyId: string,
  ): Promise<string[]> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return [];
    const users = await this.userRepo.find({
      where: {
        id: In(unique),
        companyId,
        role: UserRole.WASHER,
        isActive: true,
      },
      select: ['id'],
    });
    return users.map((u) => u.id);
  }

  /**
   * Boshqa yuvuvchi yuvilayotgan buyumga qo'shilish uchun SO'ROV yuboradi.
   * So'rov asosiy yuvuvchi (yoki admin) tomonidan tasdiqlanmaguncha faol emas.
   */
  async joinWash(itemId: string, user: AuthUser) {
    if (
      user.role !== UserRole.WASHER &&
      user.role !== UserRole.ON_SITE_WASHER &&
      user.role !== UserRole.COMPANY_ADMIN
    ) {
      throw new ForbiddenException("Faqat yuvuvchi qo'shila oladi");
    }

    const companyId = this.tenantService.requireCompanyId();
    const item = await this.itemRepo.findOne({
      where: { id: itemId, companyId },
      relations: ['order'],
    });
    if (!item) throw new NotFoundException('Buyum topilmadi');
    if (item.itemStatus !== OrderLifecycleStatus.WASHING) {
      throw new BadRequestException(
        "Faqat yuvilayotgan buyumga qo'shilish mumkin",
      );
    }

    const isOnSite =
      item.order?.fulfillmentMode === OrderFulfillmentMode.ON_SITE;
    if (isOnSite && user.role === UserRole.WASHER) {
      throw new ForbiddenException(
        'Joyida buyurtmaga faqat joyida yuvuvchi qo‘shila oladi',
      );
    }
    if (!isOnSite && user.role === UserRole.ON_SITE_WASHER) {
      throw new ForbiddenException(
        'Sex buyumiga faqat sex yuvuvchisi qo‘shila oladi',
      );
    }

    const existing = await this.itemWasherRepo.findOne({
      where: { orderItemId: item.id, workerId: user.userId, companyId },
    });
    if (existing) {
      throw new BadRequestException(
        existing.approved
          ? 'Siz allaqachon bu buyumni yuvyapsiz'
          : "Sizning so'rovingiz allaqachon yuborilgan, tasdiq kutilmoqda",
      );
    }

    // Tasdiqlanmagan so'rov (share = 0)
    await this.itemWasherRepo.save(
      this.itemWasherRepo.create({
        companyId,
        orderItemId: item.id,
        workerId: user.userId,
        isLead: false,
        approved: false,
        share: '0',
      }),
    );

    const joiner = await this.findUserSummary(user.userId);
    // So'rov shu buyumning asosiy yuvuvchisiga boradi (u tasdiqlaydi).
    const lead = await this.itemWasherRepo.findOne({
      where: { orderItemId: item.id, companyId, isLead: true },
    });
    await this.activityLogService.log({
      orderId: item.orderId,
      activityType: OrderActivityType.WASHER_JOIN_REQUESTED,
      orderItemId: item.id,
      shortId: item.shortId,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        washerName: joiner?.fullName ?? null,
        leadWasherId: lead?.workerId ?? null,
        fulfillmentMode: item.order?.fulfillmentMode ?? null,
      },
    });

    return this.itemRepo.findOne({
      where: { id: item.id, companyId },
      relations: ['washers', 'washers.worker'],
    });
  }

  /**
   * Asosiy yuvuvchi yoki admin qo'shilish so'rovini tasdiqlaydi.
   */
  async approveWasher(itemId: string, workerId: string, user: AuthUser) {
    const { item, companyId } = await this.assertWasherManager(itemId, user);

    const request = await this.itemWasherRepo.findOne({
      where: { orderItemId: item.id, workerId, companyId },
    });
    if (!request) throw new NotFoundException("Qo'shilish so'rovi topilmadi");
    if (request.approved) {
      throw new BadRequestException('Bu yuvuvchi allaqachon tasdiqlangan');
    }

    let washerCount = 0;
    await this.dataSource.transaction(async (manager) => {
      request.approved = true;
      await manager.save(request);
      await this.recomputeWasherShares(item.id, manager);
      washerCount = await manager.count(OrderItemWasher, {
        where: { orderItemId: item.id, approved: true },
      });
    });

    const washer = await this.findUserSummary(workerId);
    await this.activityLogService.log({
      orderId: item.orderId,
      activityType: OrderActivityType.WASHER_JOINED,
      orderItemId: item.id,
      shortId: item.shortId,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: { workerId, washerName: washer?.fullName ?? null, washerCount },
    });

    return this.itemRepo.findOne({
      where: { id: item.id, companyId },
      relations: ['washers', 'washers.worker'],
    });
  }

  /**
   * Asosiy yuvuvchi yoki admin so'rovni rad etadi yoki yuvuvchini olib tashlaydi.
   * Asosiy yuvuvchini olib tashlab bo'lmaydi.
   */
  async rejectWasher(itemId: string, workerId: string, user: AuthUser) {
    const { item, companyId } = await this.assertWasherManager(itemId, user);

    const row = await this.itemWasherRepo.findOne({
      where: { orderItemId: item.id, workerId, companyId },
    });
    if (!row) throw new NotFoundException('Yuvuvchi topilmadi');
    if (row.isLead) {
      throw new BadRequestException("Asosiy yuvuvchini olib tashlab bo'lmaydi");
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.delete(OrderItemWasher, { id: row.id });
      await this.recomputeWasherShares(item.id, manager);
    });

    const washer = await this.findUserSummary(workerId);
    await this.activityLogService.log({
      orderId: item.orderId,
      activityType: OrderActivityType.WASHER_REMOVED,
      orderItemId: item.id,
      shortId: item.shortId,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        washerName: washer?.fullName ?? null,
        wasPending: !row.approved,
      },
    });

    return this.itemRepo.findOne({
      where: { id: item.id, companyId },
      relations: ['washers', 'washers.worker'],
    });
  }

  /**
   * Asosiy yuvuvchi yoki admin faol yuvuvchilar ro'yxatini to'liq belgilaydi
   * (xato kiritilgan bo'lsa tuzatish uchun). Asosiy yuvuvchi doim saqlanadi.
   * `shares` berilsa — teng bo‘lish o‘rniga qo‘lda foizlar saqlanadi.
   */
  async setWashers(
    itemId: string,
    workerIds: string[],
    user: AuthUser,
    shares?: { workerId: string; percent: number }[],
    leadWasherId?: string,
  ) {
    const { item, companyId } = await this.assertWasherManager(itemId, user);

    const rows = await this.itemWasherRepo.find({
      where: { orderItemId: item.id, companyId },
    });
    const existingLead = rows.find((r) => r.isLead);
    const previousLeadId = existingLead?.workerId;

    const isOnSite =
      item.order?.fulfillmentMode === OrderFulfillmentMode.ON_SITE;

    let leadId = previousLeadId;
    if (leadWasherId) {
      const [resolvedLead] = isOnSite
        ? await this.resolveOnSiteWasherIds([leadWasherId], companyId)
        : await this.resolveWasherIds([leadWasherId], companyId);
      if (!resolvedLead) {
        throw new BadRequestException('Asosiy yuvuvchi topilmadi');
      }
      leadId = resolvedLead;
    }
    if (!leadId) {
      throw new BadRequestException('Asosiy yuvuvchi belgilanmagan');
    }

    // Yakuniy faol yuvuvchilar: yangi lead + tanlanganlar (eski lead majburiy emas)
    const helperCandidates = workerIds.filter((id) => id !== leadId);
    const validIds = isOnSite
      ? await this.resolveOnSiteWasherIds(helperCandidates, companyId)
      : await this.resolveWasherIds(helperCandidates, companyId);
    const targetActive = new Set<string>(validIds);
    targetActive.add(leadId);

    const existingById = new Map(rows.map((r) => [r.workerId, r]));

    await this.dataSource.transaction(async (manager) => {
      // Targetda yo‘qlar (shu jumladan eski lead) olib tashlanadi
      for (const row of rows) {
        if (!targetActive.has(row.workerId)) {
          await manager.delete(OrderItemWasher, { id: row.id });
        }
      }

      for (const workerId of targetActive) {
        const existing = existingById.get(workerId);
        const shouldBeLead = workerId === leadId;
        if (!existing) {
          await manager.save(
            manager.create(OrderItemWasher, {
              companyId,
              orderItemId: item.id,
              workerId,
              isLead: shouldBeLead,
              approved: true,
              share: '1',
            }),
          );
        } else {
          let dirty = false;
          if (!existing.approved) {
            existing.approved = true;
            dirty = true;
          }
          if (existing.isLead !== shouldBeLead) {
            existing.isLead = shouldBeLead;
            dirty = true;
          }
          if (dirty) await manager.save(existing);
        }
      }

      if (item.workerId !== leadId) {
        item.workerId = leadId;
        await manager.save(item);
      }

      if (shares?.length) {
        await this.applyWasherShares(item.id, shares, manager);
      } else {
        await this.recomputeWasherShares(item.id, manager);
      }
    });

    await this.activityLogService.log({
      orderId: item.orderId,
      activityType: OrderActivityType.WASHER_JOINED,
      orderItemId: item.id,
      shortId: item.shortId,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        washersUpdated: true,
        washerCount: targetActive.size,
        sharesManual: Boolean(shares?.length),
        leadWasherId: leadId,
        previousLeadWasherId: previousLeadId ?? null,
        leadChanged: Boolean(previousLeadId && previousLeadId !== leadId),
      },
    });

    return this.itemRepo.findOne({
      where: { id: item.id, companyId },
      relations: ['washers', 'washers.worker'],
    });
  }

  /**
   * Yuvuvchilarni boshqarishga ruxsat: asosiy yuvuvchi (sex yoki joyida) yoki admin.
   */
  private async assertWasherManager(itemId: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const item = await this.itemRepo.findOne({
      where: { id: itemId, companyId },
      relations: ['order'],
    });
    if (!item) throw new NotFoundException('Buyum topilmadi');

    if (user.role === UserRole.COMPANY_ADMIN) {
      return { item, companyId };
    }

    const isOnSite =
      item.order?.fulfillmentMode === OrderFulfillmentMode.ON_SITE;
    const allowedRole = isOnSite
      ? UserRole.ON_SITE_WASHER
      : UserRole.WASHER;

    if (user.role === allowedRole) {
      const isLead = await this.itemWasherRepo.exists({
        where: {
          orderItemId: item.id,
          workerId: user.userId,
          isLead: true,
          companyId,
        },
      });
      if (isLead) return { item, companyId };
      // Buyurtma leadi ham boshqara oladi (joyida)
      if (
        isOnSite &&
        item.order?.onSiteWasherId === user.userId
      ) {
        return { item, companyId };
      }
    }
    throw new ForbiddenException(
      'Faqat asosiy yuvuvchi yoki admin yuvuvchilarni boshqara oladi',
    );
  }

  async completeWash(
    itemId: string,
    dto: CompleteWashDto,
    user: AuthUser,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const dryingLocation = await this.companyFieldRules.normalize(
      companyId,
      COMPANY_FIELDS.DRYING_LOCATION,
      dto?.dryingLocation,
      'Quritish joyini kiriting',
    );
    return this.updateItemStatus(
      itemId,
      {
        status: OrderLifecycleStatus.WASHED,
        dryingLocation: dryingLocation ?? undefined,
      },
      user,
    );
  }

  /**
   * Qadoqlashni boshlash: YUVILDI → QADOQLANMOQDA. Asosiy qadoqlovchi belgilanadi,
   * ixtiyoriy ravishda yordamchilar va rack raqami kiritiladi.
   */
  async startPackaging(itemId: string, dto: StartPackagingDto, user: AuthUser) {
    if (
      user.role !== UserRole.PACKAGER &&
      user.role !== UserRole.COMPANY_ADMIN
    ) {
      throw new ForbiddenException('Faqat qadoqlovchi boshlashi mumkin');
    }

    const companyId = this.tenantService.requireCompanyId();
    const item = await this.itemRepo.findOne({
      where: { id: itemId, companyId },
      relations: ['order'],
    });
    if (!item) throw new NotFoundException('Buyum topilmadi');
    if (item.itemStatus !== OrderLifecycleStatus.WASHED) {
      throw new BadRequestException('Faqat yuvilgan buyumni qadoqlash mumkin');
    }
    await this.ensureDried(item, companyId);

    let leadId = user.userId;
    if (dto.leadPackagerId) {
      if (user.role !== UserRole.COMPANY_ADMIN) {
        throw new ForbiddenException(
          'Faqat admin boshqa qadoqlovchini belgilashi mumkin',
        );
      }
      const [resolved] = await this.resolvePackagerIds(
        [dto.leadPackagerId],
        companyId,
      );
      if (!resolved) {
        throw new BadRequestException('Belgilangan qadoqlovchi topilmadi');
      }
      leadId = resolved;
    }

    const helperIds = await this.resolvePackagerIds(
      (dto.additionalPackagerIds ?? []).filter((id) => id !== leadId),
      companyId,
    );

    item.packagerId = leadId;
    if (dto.rackNumber) item.rackNumber = dto.rackNumber;
    const fromStatus = item.itemStatus;
    applyItemStageTimestamps(item, OrderLifecycleStatus.PACKAGING);
    item.itemStatus = OrderLifecycleStatus.PACKAGING;
    await this.dataSource.transaction(async (manager) => {
      await manager.save(item);
      await manager.save(
        manager.create(OrderItemPackager, {
          companyId,
          orderItemId: item.id,
          workerId: leadId,
          isLead: true,
          approved: true,
          share: '1',
        }),
      );
      for (const helperId of helperIds) {
        await manager.save(
          manager.create(OrderItemPackager, {
            companyId,
            orderItemId: item.id,
            workerId: helperId,
            isLead: false,
            approved: true,
            share: '1',
          }),
        );
      }
      if (dto.shares?.length) {
        await this.applyPackagerShares(item.id, dto.shares, manager);
      } else {
        await this.recomputePackagerShares(item.id, manager);
      }
    });

    await this.activityLogService.log({
      orderId: item.orderId,
      activityType: OrderActivityType.ITEM_STATUS_CHANGED,
      orderItemId: item.id,
      shortId: item.shortId,
      fromStatus,
      toStatus: OrderLifecycleStatus.PACKAGING,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: { rackNumber: item.rackNumber },
    });

    for (const helperId of helperIds) {
      const helper = await this.findUserSummary(helperId);
      await this.activityLogService.log({
        orderId: item.orderId,
        activityType: OrderActivityType.PACKAGER_JOINED,
        orderItemId: item.id,
        shortId: item.shortId,
        performedById: user.userId,
        performedByRole: user.role,
        metadata: {
          workerId: helperId,
          packagerName: helper?.fullName ?? null,
          assignedByLead: true,
        },
      });
    }

    await this.syncOrderStatus(item.orderId, user);
    return item;
  }

  /**
   * Qadoqlashni yakunlash: QADOQLANMOQDA → QADOQLANDI. Faqat faol qadoqlovchi.
   */
  async completePackaging(itemId: string, dto: PackageItemDto, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const item = await this.itemRepo.findOne({
      where: { id: itemId, companyId },
      select: ['id', 'rackNumber'],
    });
    if (!item) throw new NotFoundException('Buyum topilmadi');

    // Javon raqami — rejimi korxona sozlamasidan (ilgari hammaga majburiy edi).
    const rackNumber = await this.companyFieldRules.normalize(
      companyId,
      COMPANY_FIELDS.PACKAGING_RACK,
      dto?.rackNumber ?? item.rackNumber,
      'Javon raqamini kiriting',
    );
    // Rejim «o'chirilgan» bo'lsa normalize null qaytaradi — eski qiymat ham
    // tozalanmasin deb faqat yangi kelganda yozamiz.
    if (rackNumber && rackNumber !== item.rackNumber) {
      await this.itemRepo.update(
        { id: itemId, companyId },
        { rackNumber },
      );
    }
    return this.updateItemStatus(
      itemId,
      { status: OrderLifecycleStatus.PACKAGED, rackNumber: rackNumber ?? undefined },
      user,
    );
  }

  /**
   * Xato bosilgan sex amalini bekor qilish (qayta yuvish EMAS).
   * - washing → queued: yuvishni bekor (o‘lcham saqlanadi)
   * - washed → washing: «yuvildi»ni bekor (KPI yozuvi o‘chadi)
   * - packaging → washed: qadoqlashni bekor
   * - packaged → packaging: «qadoqlandi»ni bekor
   */
  async undoItemAction(
    itemId: string,
    user: AuthUser,
    kind: 'wash_start' | 'wash_complete' | 'pack_start' | 'pack_complete',
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const item = await this.itemRepo.findOne({
      where: { id: itemId, companyId },
      relations: ['order'],
    });
    if (!item) throw new NotFoundException('Buyum topilmadi');

    const targetByKind: Record<
      typeof kind,
      { from: OrderLifecycleStatus; to: OrderLifecycleStatus }
    > = {
      wash_start: {
        from: OrderLifecycleStatus.WASHING,
        to: OrderLifecycleStatus.QUEUED,
      },
      wash_complete: {
        from: OrderLifecycleStatus.WASHED,
        to: OrderLifecycleStatus.WASHING,
      },
      pack_start: {
        from: OrderLifecycleStatus.PACKAGING,
        to: OrderLifecycleStatus.WASHED,
      },
      pack_complete: {
        from: OrderLifecycleStatus.PACKAGED,
        to: OrderLifecycleStatus.PACKAGING,
      },
    };
    const { from, to } = targetByKind[kind];
    if (item.itemStatus !== from) {
      throw new BadRequestException(
        `Bu amalni bekor qilib bo‘lmaydi — buyum holati: ${item.itemStatus}`,
      );
    }
    this.lifecycleService.assertUndoTransition(item.itemStatus, to);
    this.lifecycleService.assertRoleCanTransition(user.role, to);

    if (kind === 'wash_start' || kind === 'wash_complete') {
      if (
        user.role !== UserRole.WASHER &&
        user.role !== UserRole.COMPANY_ADMIN
      ) {
        throw new ForbiddenException('Faqat yuvuvchi yoki rahbar bekor qila oladi');
      }
      if (user.role === UserRole.WASHER) {
        if (kind === 'wash_start') {
          const isLead = await this.itemWasherRepo.exists({
            where: {
              orderItemId: item.id,
              workerId: user.userId,
              companyId,
              isLead: true,
              approved: true,
            },
          });
          if (!isLead) {
            throw new ForbiddenException(
              'Yuvishni bekor qilish faqat asosiy yuvuvchiga ruxsat',
            );
          }
        } else {
          const isActive = await this.itemWasherRepo.exists({
            where: {
              orderItemId: item.id,
              workerId: user.userId,
              companyId,
              approved: true,
            },
          });
          if (!isActive) {
            throw new ForbiddenException(
              'Faqat shu buyumdagi faol yuvuvchi «yuvildi»ni bekor qila oladi',
            );
          }
        }
      }
    } else {
      if (
        user.role !== UserRole.PACKAGER &&
        user.role !== UserRole.COMPANY_ADMIN
      ) {
        throw new ForbiddenException(
          'Faqat qadoqlovchi yoki rahbar bekor qila oladi',
        );
      }
      if (user.role === UserRole.PACKAGER) {
        if (kind === 'pack_start') {
          const isLead = await this.itemPackagerRepo.exists({
            where: {
              orderItemId: item.id,
              workerId: user.userId,
              companyId,
              isLead: true,
              approved: true,
            },
          });
          if (!isLead) {
            throw new ForbiddenException(
              'Qadoqlashni bekor qilish faqat asosiy qadoqlovchiga ruxsat',
            );
          }
        } else {
          const isActive = await this.itemPackagerRepo.exists({
            where: {
              orderItemId: item.id,
              workerId: user.userId,
              companyId,
              approved: true,
            },
          });
          if (!isActive) {
            throw new ForbiddenException(
              'Faqat shu buyumdagi faol qadoqlovchi «qadoqlandi»ni bekor qila oladi',
            );
          }
        }
      }
    }

    // «Qadoqlandi» bekor — faqat yetkazish boshlanganidan keyin taqiqlanadi
    if (kind === 'pack_complete') {
      const orderStatus = item.order?.status;
      if (
        orderStatus === OrderLifecycleStatus.OUT_FOR_DELIVERY ||
        orderStatus === OrderLifecycleStatus.COMPLETED
      ) {
        throw new BadRequestException(
          'Buyurtma yetkazishga chiqqan — «qadoqlandi»ni bekor qilib bo‘lmaydi',
        );
      }
    }

    const fromStatus = item.itemStatus;
    item.itemStatus = to;
    if (kind === 'wash_start') {
      item.workerId = null;
      item.washingStartedAt = null;
      item.washedAt = null;
    }
    if (kind === 'wash_complete') {
      item.washedAt = null;
      clearItemStageLocations(item, 'drying');
    }
    if (kind === 'pack_start') {
      item.packagerId = null;
      item.packagingStartedAt = null;
      item.packagedAt = null;
      // Javon qadoqlash yakunida — boshlash bekorida tozalash ixtiyoriy
    }
    if (kind === 'pack_complete') {
      item.packagedAt = null;
      clearItemStageLocations(item, 'rack');
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.save(item);
      if (kind === 'wash_start') {
        await manager.delete(OrderItemWasher, {
          orderItemId: item.id,
          companyId,
        });
      }
      if (kind === 'wash_complete') {
        await manager.delete(OrderItemWorkLog, {
          orderItemId: item.id,
          companyId,
          role: WorkLogRole.WASHER,
          status: WorkLogStatus.COUNTED,
        });
      }
      if (kind === 'pack_start') {
        await manager.delete(OrderItemPackager, {
          orderItemId: item.id,
          companyId,
        });
      }
      if (kind === 'pack_complete') {
        await manager.delete(OrderItemWorkLog, {
          orderItemId: item.id,
          companyId,
          role: WorkLogRole.PACKAGER,
          status: WorkLogStatus.COUNTED,
        });
      }
    });

    await this.activityLogService.log({
      orderId: item.orderId,
      activityType: OrderActivityType.ITEM_STATUS_CHANGED,
      orderItemId: item.id,
      shortId: item.shortId,
      fromStatus,
      toStatus: to,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: { undo: true, undoKind: kind },
    });

    await this.syncOrderStatus(item.orderId, user);
    return this.itemRepo.findOne({ where: { id: item.id, companyId } });
  }

  /** O‘z qo‘shilish so‘rovini yoki (asosiy emas) jamoa a’zoligini bekor qilish. */
  async cancelOwnWashJoin(itemId: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const item = await this.itemRepo.findOne({
      where: { id: itemId, companyId },
    });
    if (!item) throw new NotFoundException('Buyum topilmadi');
    const row = await this.itemWasherRepo.findOne({
      where: { orderItemId: item.id, workerId: user.userId, companyId },
    });
    if (!row) throw new NotFoundException('Siz bu buyumda emassiz');
    if (row.isLead) {
      throw new BadRequestException(
        'Asosiy yuvuvchi jamoadan chiqa olmaydi — «Yuvishni bekor qilish»ni ishlating',
      );
    }
    await this.dataSource.transaction(async (manager) => {
      await manager.delete(OrderItemWasher, { id: row.id });
      if (row.approved) {
        await this.recomputeWasherShares(item.id, manager);
      }
    });
    await this.activityLogService.log({
      orderId: item.orderId,
      activityType: OrderActivityType.WASHER_REMOVED,
      orderItemId: item.id,
      shortId: item.shortId,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: { selfCancel: true, wasPending: !row.approved },
    });
    return { ok: true };
  }

  async cancelOwnPackagingJoin(itemId: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const item = await this.itemRepo.findOne({
      where: { id: itemId, companyId },
    });
    if (!item) throw new NotFoundException('Buyum topilmadi');
    const row = await this.itemPackagerRepo.findOne({
      where: { orderItemId: item.id, workerId: user.userId, companyId },
    });
    if (!row) throw new NotFoundException('Siz bu buyumda emassiz');
    if (row.isLead) {
      throw new BadRequestException(
        'Asosiy qadoqlovchi jamoadan chiqa olmaydi — «Qadoqlashni bekor qilish»ni ishlating',
      );
    }
    await this.dataSource.transaction(async (manager) => {
      await manager.delete(OrderItemPackager, { id: row.id });
      if (row.approved) {
        await this.recomputePackagerShares(item.id, manager);
      }
    });
    await this.activityLogService.log({
      orderId: item.orderId,
      activityType: OrderActivityType.PACKAGER_REMOVED,
      orderItemId: item.id,
      shortId: item.shortId,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: { selfCancel: true, wasPending: !row.approved },
    });
    return { ok: true };
  }

  /**
   * Boshqa qadoqlovchi qadoqlanayotgan buyumga qo'shilish uchun SO'ROV yuboradi.
   */
  async joinPackaging(itemId: string, user: AuthUser) {
    if (
      user.role !== UserRole.PACKAGER &&
      user.role !== UserRole.COMPANY_ADMIN
    ) {
      throw new ForbiddenException("Faqat qadoqlovchi qo'shila oladi");
    }

    const companyId = this.tenantService.requireCompanyId();
    const item = await this.itemRepo.findOne({
      where: { id: itemId, companyId },
    });
    if (!item) throw new NotFoundException('Buyum topilmadi');
    if (item.itemStatus !== OrderLifecycleStatus.PACKAGING) {
      throw new BadRequestException(
        "Faqat qadoqlanayotgan buyumga qo'shilish mumkin",
      );
    }

    const existing = await this.itemPackagerRepo.findOne({
      where: { orderItemId: item.id, workerId: user.userId, companyId },
    });
    if (existing) {
      throw new BadRequestException(
        existing.approved
          ? 'Siz allaqachon bu buyumni qadoqlayapsiz'
          : "Sizning so'rovingiz allaqachon yuborilgan, tasdiq kutilmoqda",
      );
    }

    await this.itemPackagerRepo.save(
      this.itemPackagerRepo.create({
        companyId,
        orderItemId: item.id,
        workerId: user.userId,
        isLead: false,
        approved: false,
        share: '0',
      }),
    );

    const joiner = await this.findUserSummary(user.userId);
    // So'rov shu buyumning asosiy qadoqlovchisiga boradi (u tasdiqlaydi).
    const lead = await this.itemPackagerRepo.findOne({
      where: { orderItemId: item.id, companyId, isLead: true },
    });
    await this.activityLogService.log({
      orderId: item.orderId,
      activityType: OrderActivityType.PACKAGER_JOIN_REQUESTED,
      orderItemId: item.id,
      shortId: item.shortId,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        packagerName: joiner?.fullName ?? null,
        leadPackagerId: lead?.workerId ?? null,
      },
    });

    return this.itemRepo.findOne({
      where: { id: item.id, companyId },
      relations: ['packagers', 'packagers.worker'],
    });
  }

  async approvePackager(itemId: string, workerId: string, user: AuthUser) {
    const { item, companyId } = await this.assertPackagerManager(itemId, user);

    const request = await this.itemPackagerRepo.findOne({
      where: { orderItemId: item.id, workerId, companyId },
    });
    if (!request) throw new NotFoundException("Qo'shilish so'rovi topilmadi");
    if (request.approved) {
      throw new BadRequestException('Bu qadoqlovchi allaqachon tasdiqlangan');
    }

    let count = 0;
    await this.dataSource.transaction(async (manager) => {
      request.approved = true;
      await manager.save(request);
      await this.recomputePackagerShares(item.id, manager);
      count = await manager.count(OrderItemPackager, {
        where: { orderItemId: item.id, approved: true },
      });
    });

    const packager = await this.findUserSummary(workerId);
    await this.activityLogService.log({
      orderId: item.orderId,
      activityType: OrderActivityType.PACKAGER_JOINED,
      orderItemId: item.id,
      shortId: item.shortId,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        workerId,
        packagerName: packager?.fullName ?? null,
        packagerCount: count,
      },
    });

    return this.itemRepo.findOne({
      where: { id: item.id, companyId },
      relations: ['packagers', 'packagers.worker'],
    });
  }

  async rejectPackager(itemId: string, workerId: string, user: AuthUser) {
    const { item, companyId } = await this.assertPackagerManager(itemId, user);

    const row = await this.itemPackagerRepo.findOne({
      where: { orderItemId: item.id, workerId, companyId },
    });
    if (!row) throw new NotFoundException('Qadoqlovchi topilmadi');
    if (row.isLead) {
      throw new BadRequestException(
        "Asosiy qadoqlovchini olib tashlab bo'lmaydi",
      );
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.delete(OrderItemPackager, { id: row.id });
      await this.recomputePackagerShares(item.id, manager);
    });

    const packager = await this.findUserSummary(workerId);
    await this.activityLogService.log({
      orderId: item.orderId,
      activityType: OrderActivityType.PACKAGER_REMOVED,
      orderItemId: item.id,
      shortId: item.shortId,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        packagerName: packager?.fullName ?? null,
        wasPending: !row.approved,
      },
    });

    return this.itemRepo.findOne({
      where: { id: item.id, companyId },
      relations: ['packagers', 'packagers.worker'],
    });
  }

  async setPackagers(
    itemId: string,
    workerIds: string[],
    user: AuthUser,
    shares?: { workerId: string; percent: number }[],
  ) {
    const { item, companyId } = await this.assertPackagerManager(itemId, user);

    const rows = await this.itemPackagerRepo.find({
      where: { orderItemId: item.id, companyId },
    });
    const lead = rows.find((r) => r.isLead);
    const leadId = lead?.workerId;

    const validIds = await this.resolvePackagerIds(
      workerIds.filter((id) => id !== leadId),
      companyId,
    );
    const targetActive = new Set<string>(validIds);
    if (leadId) targetActive.add(leadId);

    const existingById = new Map(rows.map((r) => [r.workerId, r]));

    await this.dataSource.transaction(async (manager) => {
      for (const row of rows) {
        if (row.isLead) continue;
        if (!targetActive.has(row.workerId)) {
          await manager.delete(OrderItemPackager, { id: row.id });
        }
      }
      for (const workerId of targetActive) {
        const existing = existingById.get(workerId);
        if (!existing) {
          await manager.save(
            manager.create(OrderItemPackager, {
              companyId,
              orderItemId: item.id,
              workerId,
              isLead: false,
              approved: true,
              share: '1',
            }),
          );
        } else if (!existing.approved) {
          existing.approved = true;
          await manager.save(existing);
        }
      }
      if (shares?.length) {
        await this.applyPackagerShares(item.id, shares, manager);
      } else {
        await this.recomputePackagerShares(item.id, manager);
      }
    });

    await this.activityLogService.log({
      orderId: item.orderId,
      activityType: OrderActivityType.PACKAGER_JOINED,
      orderItemId: item.id,
      shortId: item.shortId,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        packagersUpdated: true,
        packagerCount: targetActive.size,
        sharesManual: Boolean(shares?.length),
      },
    });

    return this.itemRepo.findOne({
      where: { id: item.id, companyId },
      relations: ['packagers', 'packagers.worker'],
    });
  }

  private async assertPackagerManager(itemId: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const item = await this.itemRepo.findOne({
      where: { id: itemId, companyId },
    });
    if (!item) throw new NotFoundException('Buyum topilmadi');

    if (user.role === UserRole.COMPANY_ADMIN) {
      return { item, companyId };
    }
    if (user.role === UserRole.PACKAGER) {
      const isLead = await this.itemPackagerRepo.exists({
        where: {
          orderItemId: item.id,
          workerId: user.userId,
          isLead: true,
          companyId,
        },
      });
      if (isLead) return { item, companyId };
    }
    throw new ForbiddenException(
      'Faqat asosiy qadoqlovchi yoki admin qadoqlovchilarni boshqara oladi',
    );
  }

  private async resolvePackagerIds(
    ids: string[],
    companyId: string,
  ): Promise<string[]> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return [];
    const users = await this.userRepo.find({
      where: {
        id: In(unique),
        companyId,
        role: UserRole.PACKAGER,
        isActive: true,
      },
      select: ['id'],
    });
    return users.map((u) => u.id);
  }

  async rewashItem(itemId: string, dto: RewashItemDto, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const item = await this.itemRepo.findOne({
      where: { id: itemId, companyId },
      relations: ['order'],
    });
    if (!item) throw new NotFoundException('Buyum topilmadi');

    const { category, extras, note } = this.resolveRewashCategories(
      dto.category,
      dto.extraCategories,
      dto.note,
    );

    return this.updateItemStatus(
      itemId,
      {
        status: OrderLifecycleStatus.QUEUED,
        rewashReason: note ?? undefined,
        rewashCategory: category,
        rewashExtraCategories: extras,
        rewashPhotos: dto.photos,
      },
      user,
    );
  }

  private assertAdminCanEditOrder(order: { status: OrderLifecycleStatus }) {
    if (order.status === OrderLifecycleStatus.COMPLETED) {
      throw new BadRequestException("Yopilgan buyurtmani tahrirlab bo'lmaydi");
    }
  }

  private async assertCanCorrectOrder(
    user: AuthUser,
    order?: {
      id?: string;
      status: OrderLifecycleStatus;
      fulfillmentMode?: OrderFulfillmentMode;
      onSiteWasherId?: string | null;
    },
  ) {
    if (
      user.role === UserRole.COMPANY_ADMIN ||
      user.role === UserRole.OPERATOR
    ) {
      return;
    }
    if (
      user.role === UserRole.ON_SITE_WASHER &&
      order &&
      order.fulfillmentMode === OrderFulfillmentMode.ON_SITE &&
      order.status === OrderLifecycleStatus.WASHING
    ) {
      if (order.onSiteWasherId === user.userId) return;
      if (order.id) {
        const companyId = this.tenantService.requireCompanyId();
        const viaJoin = await this.itemWasherRepo
          .createQueryBuilder('w')
          .innerJoin('w.orderItem', 'item')
          .where('w.companyId = :companyId', { companyId })
          .andWhere('w.workerId = :workerId', { workerId: user.userId })
          .andWhere('w.approved = true')
          .andWhere('item.orderId = :orderId', { orderId: order.id })
          .getExists();
        if (viaJoin) return;
      }
    }
    throw new ForbiddenException(
      'Faqat operator, korxona admini yoki biriktirilgan joyida yuvuvchi tahrirlashi mumkin',
    );
  }

  async correctOrderItem(
    itemId: string,
    dto: CorrectOrderItemDto,
    user: AuthUser,
  ) {
    const hasChange =
      dto.width !== undefined ||
      dto.length !== undefined ||
      dto.area !== undefined ||
      dto.quantity !== undefined ||
      dto.unitPrice !== undefined ||
      dto.rackNumber !== undefined ||
      dto.defectNote !== undefined ||
      dto.defectPhotos !== undefined;
    if (!hasChange) {
      throw new BadRequestException('Kamida bitta maydon kiritilishi kerak');
    }

    const companyId = this.tenantService.requireCompanyId();
    const item = await this.itemRepo.findOne({
      where: { id: itemId, companyId },
      relations: ['order', 'service'],
    });
    if (!item) throw new NotFoundException('Buyum topilmadi');
    await this.assertCanCorrectOrder(user, item.order);
    this.assertAdminCanEditOrder(item.order);

    // Joyida yuvuvchi javon raqamini o‘zgartirmaydi
    if (
      user.role === UserRole.ON_SITE_WASHER &&
      dto.rackNumber !== undefined
    ) {
      throw new ForbiddenException('Joyida yuvishda javon raqami yo‘q');
    }

    const before = {
      width: item.width,
      length: item.length,
      area: item.area,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      rackNumber: item.rackNumber,
      defectNote: item.defectNote,
      defectPhotos: item.defectPhotos ?? [],
    };

    const service = item.service;
    if (service?.unitType === ServiceUnitType.SQ_METER) {
      if (dto.width != null) item.width = dto.width.toString();
      if (dto.length != null) item.length = dto.length.toString();
      if (dto.area != null) {
        item.area = dto.area.toString();
      } else if (dto.width != null || dto.length != null) {
        const w = dto.width ?? Number(item.width);
        const l = dto.length ?? Number(item.length);
        if (w > 0 && l > 0) {
          item.area = (w * l).toFixed(2);
        }
      }
    }

    if (service?.unitType === ServiceUnitType.KG && dto.area != null) {
      // Vazn (kg) `area` maydonida saqlanadi.
      item.area = dto.area.toString();
    }

    if (service?.unitType === ServiceUnitType.PIECE && dto.quantity != null) {
      item.quantity = Math.max(1, Math.floor(dto.quantity));
    }

    if (dto.unitPrice != null && dto.unitPrice >= 0) {
      item.unitPrice = dto.unitPrice.toFixed(2);
    }

    if (dto.rackNumber !== undefined) {
      item.rackNumber = dto.rackNumber.trim() || null;
    }

    if (dto.defectNote !== undefined) {
      item.defectNote = dto.defectNote.trim() || null;
    }

    if (dto.defectPhotos !== undefined) {
      item.defectPhotos = dto.defectPhotos.filter((url) => !!url);
    }

    await this.itemRepo.save(item);
    await this.recalculateOrderTotal(item.orderId);

    await this.activityLogService.log({
      orderId: item.orderId,
      activityType: OrderActivityType.ORDER_ITEM_CORRECTED,
      orderItemId: item.id,
      shortId: item.shortId,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        note: dto.note ?? null,
        before,
        after: {
          width: item.width,
          length: item.length,
          area: item.area,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          rackNumber: item.rackNumber,
          defectNote: item.defectNote,
          defectPhotos: item.defectPhotos ?? [],
        },
      },
    });

    return item;
  }

  async deleteOrderItem(itemId: string, user: AuthUser) {
    await this.assertCanCorrectOrder(user);

    const companyId = this.tenantService.requireCompanyId();
    const item = await this.itemRepo.findOne({
      where: { id: itemId, companyId },
      relations: ['order', 'service'],
    });
    if (!item) throw new NotFoundException('Buyum topilmadi');
    this.assertAdminCanEditOrder(item.order);

    const orderId = item.orderId;

    // Buyurtmada kamida bitta buyum qolishi shart — oxirgi buyumni o'chirib
    // bo'lmaydi (buyurtmaning o'zini o'chirish kerak).
    const itemCount = await this.itemRepo.count({
      where: { orderId, companyId },
    });
    if (itemCount <= 1) {
      throw new BadRequestException(
        "Buyurtmadagi oxirgi buyumni o'chirib bo'lmaydi. Buyurtmani bekor qiling.",
      );
    }

    // Tarix uchun buyum ma'lumotini o'chirishdan oldin qayd etamiz
    // (order_item_id o'chgach NULL bo'ladi, shortId esa saqlanadi).
    await this.activityLogService.log({
      orderId,
      activityType: OrderActivityType.ORDER_ITEM_REMOVED,
      shortId: item.shortId,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        serviceName: item.service?.name ?? null,
        unitPrice: item.unitPrice,
        area: item.area,
        quantity: item.quantity,
        itemStatus: item.itemStatus,
      },
    });

    // Yuvuvchi/qadoqlovchi bog'lanishlari CASCADE bilan o'chadi.
    await this.itemRepo.remove(item);
    await this.recalculateOrderTotal(orderId);
    await this.syncOrderStatus(orderId, user);

    return this.findOne(orderId);
  }

  async updateOrderByAdmin(
    orderId: string,
    dto: UpdateOrderAdminDto,
    user: AuthUser,
  ) {
    await this.assertCanCorrectOrder(user);

    const companyId = this.tenantService.requireCompanyId();
    const order = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');
    this.assertAdminCanEditOrder(order);

    // Eski holatni suratga olamiz — jurnal «nimadan nimaga» ni ko'rsatishi
    // kerak. Ilgari faqat yangi qiymat yozilardi va tarixdan foyda yo'q edi.
    const before = this.orderEditSnapshot(order);
    let touched = false;

    if (dto.notes !== undefined) {
      order.notes = dto.notes.trim() || null;
      touched = true;
    }
    if (dto.deliveryNotes !== undefined) {
      order.deliveryNotes = dto.deliveryNotes.trim() || null;
      touched = true;
    }
    if (dto.driverNote !== undefined) {
      if (order.fulfillmentMode === OrderFulfillmentMode.ON_SITE) {
        order.onSiteNote = dto.driverNote.trim() || null;
      } else {
        order.driverNote = dto.driverNote.trim() || null;
      }
      touched = true;
    }
    if (dto.onSiteNote !== undefined) {
      order.onSiteNote = dto.onSiteNote.trim() || null;
      touched = true;
    }
    if (dto.pickupScheduledAt !== undefined) {
      if (order.fulfillmentMode === OrderFulfillmentMode.ON_SITE) {
        order.onSiteScheduledAt = dto.pickupScheduledAt
          ? new Date(dto.pickupScheduledAt)
          : null;
      } else {
        order.pickupScheduledAt = dto.pickupScheduledAt
          ? new Date(dto.pickupScheduledAt)
          : null;
      }
      touched = true;
    }
    if (dto.onSiteScheduledAt !== undefined) {
      order.onSiteScheduledAt = dto.onSiteScheduledAt
        ? new Date(dto.onSiteScheduledAt)
        : null;
      touched = true;
    }
    if (dto.orderType !== undefined) {
      order.orderType = dto.orderType;
      touched = true;
    }
    if (dto.promisedAt !== undefined) {
      // Qiymat berilsa — qo'lda kiritilgan; null — avtomatikka qaytadi.
      order.promisedAt = dto.promisedAt ? new Date(dto.promisedAt) : null;
      order.promiseManual = Boolean(dto.promisedAt);
      touched = true;
    }

    // Tur o'zgargan bo'lsa muddat ham o'zgaradi — qo'lda kiritilgani bosilmaydi.
    if (touched && !order.promiseManual) {
      await this.orderPromise.refresh(order);
    }

    if (dto.discountType !== undefined) {
      order.discountType = dto.discountType;
      touched = true;
    }
    if (dto.discountPercent !== undefined) {
      order.discountPercent = dto.discountPercent.toFixed(2);
      touched = true;
    }
    if (dto.discountValue !== undefined) {
      order.discountValue = dto.discountValue.toFixed(2);
      touched = true;
    }
    if (dto.servicePriceOverrides !== undefined) {
      order.servicePriceOverrides = dto.servicePriceOverrides.map((row) => ({
        serviceId: row.serviceId,
        unitPrice: row.unitPrice.toFixed(2),
      }));
      touched = true;
    }

    if (!touched) {
      throw new BadRequestException('Kamida bitta maydon kiritilishi kerak');
    }

    await this.orderRepo.save(order);
    await this.recalculateOrderTotal(orderId);

    // Jami summa qayta hisoblangandan keyin o'qiymiz — chegirma o'zgarishi
    // summani ham o'zgartiradi va buni tarixda ko'rish muhim.
    const updated = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
    });
    const changes = diffFields(
      before,
      this.orderEditSnapshot(updated ?? order),
    );

    if (hasChanges(changes)) {
      const typeChanged = before.orderType !== (updated ?? order).orderType;

      if (typeChanged) {
        await this.activityLogService.log({
          orderId,
          activityType: OrderActivityType.ORDER_TYPE_CHANGED,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: {
            changes: {
              orderType: {
                from: before.orderType,
                to: (updated ?? order).orderType,
              },
              // Tur o'zgarishining ma'nosi — muddat: yangi va'dani ham yozamiz.
              ...(changes.promisedAt ? { promisedAt: changes.promisedAt } : {}),
            },
            promisedAt: (updated ?? order).promisedAt?.toISOString() ?? null,
            note: null,
          },
        });
      }

      // Turdan boshqa maydonlar ham o‘zgagan bo‘lsa — umumiy jurnal.
      const otherChanges = { ...changes };
      if (typeChanged) {
        delete otherChanges.orderType;
        delete otherChanges.promisedAt;
      }
      if (hasChanges(otherChanges) || !typeChanged) {
        await this.activityLogService.log({
          orderId,
          activityType: OrderActivityType.ORDER_UPDATED,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: {
            changes: typeChanged ? otherChanges : changes,
            note: null,
          },
        });
      }
    }

    return this.findOne(orderId);
  }

  /**
   * Shoshilinchga olish/chiqarish — korxona sozlaydigan amal
   * (`COMPANY_ACTIONS.ORDER_MARK_URGENT`). Endpoint guardi bilan bir manba;
   * bu yerdagi tekshiruv servis boshqa joydan chaqirilsa ham qoidani saqlaydi.
   */
  private async assertCanMarkUrgent(companyId: string, user: AuthUser) {
    const can = await this.companyPermissions.can(
      companyId,
      user.userId,
      user.role,
      COMPANY_ACTIONS.ORDER_MARK_URGENT,
    );
    if (!can) {
      throw new ForbiddenException('Shoshilinchga olishga ruxsat yo‘q');
    }
  }

  /**
   * Buyurtmani shoshilinchga oladi yoki shoshilinchdan chiqaradi.
   *
   * Bu buyurtma TURINI (standart/tezkor) va mijozga berilgan VA'DANI
   * o'zgartirmaydi — faqat navbatdagi o'rnini: shoshilinch buyum barcha ish
   * kartalarida eng tepada turadi. Mijoz bilan yangi sanaga kelishilgan bo'lsa,
   * uni alohida (va'da maydoni) o'zgartirish kerak.
   */
  async setUrgent(orderId: string, dto: SetOrderUrgentDto, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    await this.assertCanMarkUrgent(companyId, user);

    const order = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');
    if (
      order.status === OrderLifecycleStatus.COMPLETED ||
      order.status === OrderLifecycleStatus.CANCELLED
    ) {
      throw new BadRequestException(
        'Yakunlangan yoki bekor qilingan buyurtmani shoshilinchga olib bo‘lmaydi',
      );
    }

    const reason = dto.reason?.trim() || null;
    this.assertUrgentReason(dto.isUrgent, reason);
    if (order.isUrgent === dto.isUrgent) {
      throw new BadRequestException(
        dto.isUrgent
          ? 'Buyurtma allaqachon shoshilinch'
          : 'Buyurtma shoshilinch emas',
      );
    }

    const before = {
      isUrgent: order.isUrgent,
      urgentReason: order.urgentReason,
    };
    order.isUrgent = dto.isUrgent;
    order.urgentReason = dto.isUrgent ? reason : null;
    order.urgentMarkedAt = dto.isUrgent ? new Date() : null;
    order.urgentMarkedById = dto.isUrgent ? user.userId : null;
    await this.orderRepo.save(order);

    await this.activityLogService.log({
      orderId,
      activityType: dto.isUrgent
        ? OrderActivityType.ORDER_MARKED_URGENT
        : OrderActivityType.ORDER_URGENT_CLEARED,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        changes: diffFields(before, {
          isUrgent: order.isUrgent,
          urgentReason: order.urgentReason,
        }),
        orderNumber: order.orderNumber,
        note: reason,
      },
    });

    return this.findOne(orderId);
  }

  /**
   * Buyum jismonan qo'lga tekkanda va'dani aniq sanaga suradi.
   *
   * Telefonda bugun yozilgan, haydovchi ertaga olib keladigan buyurtmaning
   * muddati ertadan boshlanishi kerak — aks holda mijozga aytilgan sana bilan
   * sexdagi haqiqiy muddat bir-biriga to'g'ri kelmaydi.
   */
  private async refreshPromiseAfterIntake(orderId: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
    });
    if (!order) return;
    const change = await this.orderPromise.refresh(order);
    if (!change) return;
    await this.orderRepo.update(
      { id: orderId, companyId },
      { promisedAt: order.promisedAt },
    );
    await this.activityLogService.log({
      orderId,
      activityType: OrderActivityType.PROMISE_RECALCULATED,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        changes: { promisedAt: { from: change.from, to: change.to } },
        orderNumber: order.orderNumber,
        promisedAt: change.to?.toISOString() ?? null,
      },
    });
  }

  /** Shoshilinchda sabab majburiy — jurnalda «nima uchun» qolishi kerak. */
  private assertUrgentReason(isUrgent: boolean, reason: string | null) {
    if (isUrgent && !reason?.trim()) {
      throw new BadRequestException(
        'Shoshilinch buyurtma uchun sabab kiritilishi shart',
      );
    }
  }

  /**
   * Admin tahriri kuzatadigan maydonlar surati.
   * Massiv/obyekt qiymatlar JSON satrga aylantiriladi — aks holda farq
   * havola bo'yicha solishtirilib, har safar «o'zgardi» deb chiqardi.
   */
  private orderEditSnapshot(order: Order): Record<string, unknown> {
    return {
      notes: order.notes,
      deliveryNotes: order.deliveryNotes,
      driverNote: order.driverNote,
      onSiteNote: order.onSiteNote,
      pickupScheduledAt: order.pickupScheduledAt,
      onSiteScheduledAt: order.onSiteScheduledAt,
      orderType: order.orderType,
      isUrgent: order.isUrgent,
      urgentReason: order.urgentReason,
      promisedAt: order.promisedAt,
      discountType: order.discountType,
      discountPercent: order.discountPercent,
      discountValue: order.discountValue,
      servicePriceOverrides: order.servicePriceOverrides
        ? JSON.stringify(order.servicePriceOverrides)
        : null,
      totalAmount: order.totalAmount,
    };
  }

  // ─── Joyida yuvish (on-site) ─────────────────────────────────

  async findMyOnSiteTasks(user: AuthUser, query: DriverTasksQueryDto) {
    if (user.role !== UserRole.ON_SITE_WASHER) {
      throw new ForbiddenException(
        "Bu ro'yxat faqat joyida yuvuvchilar uchun",
      );
    }

    const companyId = this.tenantService.requireCompanyId();
    const { page, limit, skip } = resolvePagination(query);
    const stage = this.normalizeOnSiteStage(query.stage);

    const qb = this.orderRepo
      .createQueryBuilder('order')
      .leftJoinAndSelect('order.customer', 'customer')
      .leftJoinAndSelect('order.operator', 'operator')
      .leftJoinAndSelect('order.items', 'items')
      .leftJoinAndSelect('items.service', 'service')
      .leftJoinAndSelect('order.payments', 'payments')
      .where('order.companyId = :companyId', { companyId });

    this.applyOnSiteTasksStageFilter(qb, user.userId, stage);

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

    const isDone = stage === 'done';
    const doneDateRange = isDone ? resolveDateRange(query) : null;
    if (isDone) {
      if (doneDateRange) {
        qb.andWhere('order.completedAt BETWEEN :dateFrom AND :dateTo', {
          dateFrom: doneDateRange.from,
          dateTo: doneDateRange.to,
        });
      }
      qb.orderBy('order.completedAt', 'DESC', 'NULLS LAST');
    } else if (stage === 'pool' || stage === 'assigned') {
      qb.orderBy('order.pickupScheduledAt', 'ASC', 'NULLS LAST')
        .addOrderBy('order.isUrgent', 'DESC')
        .addOrderBy('order.orderType', 'DESC')
        .addOrderBy('order.createdAt', 'ASC');
    } else {
      qb.orderBy('order.isUrgent', 'DESC')
        .addOrderBy('order.orderType', 'DESC')
        .addOrderBy('order.createdAt', 'ASC');
    }

    qb.skip(skip).take(limit);

    const [data, total] = await qb.getManyAndCount();

    type WasherEntry = {
      workerId: string;
      workerName: string;
      share: string;
      isLead: boolean;
    };
    const activeByOrder = new Map<string, WasherEntry[]>();
    const pendingByOrder = new Map<string, WasherEntry[]>();
    const washersByItem = new Map<string, WasherEntry[]>();
    const pendingByItem = new Map<string, WasherEntry[]>();
    const itemIds = data.flatMap((o) => (o.items ?? []).map((i) => i.id));
    if (itemIds.length > 0) {
      const washerRows = await this.itemWasherRepo.find({
        where: { orderItemId: In(itemIds), companyId },
        relations: ['worker'],
      });
      const itemToOrder = new Map<string, string>();
      for (const order of data) {
        for (const item of order.items ?? []) {
          itemToOrder.set(item.id, order.id);
        }
      }
      const seenActive = new Map<string, Set<string>>();
      const seenPending = new Map<string, Set<string>>();
      for (const row of washerRows) {
        const entry: WasherEntry = {
          workerId: row.workerId,
          workerName: row.worker?.fullName ?? '',
          share: row.share,
          isLead: row.isLead,
        };
        const itemList = row.approved
          ? (washersByItem.get(row.orderItemId) ?? [])
          : (pendingByItem.get(row.orderItemId) ?? []);
        itemList.push(entry);
        if (row.approved) washersByItem.set(row.orderItemId, itemList);
        else pendingByItem.set(row.orderItemId, itemList);

        const orderId = itemToOrder.get(row.orderItemId);
        if (!orderId) continue;
        const target = row.approved ? activeByOrder : pendingByOrder;
        const seen = row.approved ? seenActive : seenPending;
        const ids = seen.get(orderId) ?? new Set<string>();
        if (ids.has(row.workerId)) continue;
        ids.add(row.workerId);
        seen.set(orderId, ids);
        const list = target.get(orderId) ?? [];
        list.push(entry);
        target.set(orderId, list);
      }
    }

    return buildPaginatedResult(
      data.map((order) => {
        const washers = activeByOrder.get(order.id) ?? [];
        const pendingWashers = pendingByOrder.get(order.id) ?? [];
        const lead =
          washers.find((w) => w.isLead) ??
          (order.onSiteWasherId
            ? washers.find((w) => w.workerId === order.onSiteWasherId)
            : undefined);
        return {
          id: order.id,
          orderNumber: order.orderNumber,
          status: order.status,
          orderType: order.orderType,
          isUrgent: order.isUrgent,
          urgentReason: order.urgentReason,
          phase: 'on_site' as const,
          fulfillmentMode: order.fulfillmentMode,
          notes: order.notes,
          driverNote: order.driverNote,
          onSiteNote: order.onSiteNote,
          onSiteWasherId: order.onSiteWasherId,
          operatorName: order.operator?.fullName ?? null,
          isAssignedToMe: order.onSiteWasherId === user.userId,
          washers,
          pendingWashers,
          leadWasherId: lead?.workerId ?? order.onSiteWasherId ?? null,
          isMyWash: washers.some((w) => w.workerId === user.userId),
          isMyPending: pendingWashers.some((w) => w.workerId === user.userId),
          isLead:
            order.onSiteWasherId === user.userId ||
            lead?.workerId === user.userId,
          // Qayta tashrif: buyumlar hali tanlanmagan (yuvuvchi joyida belgilaydi)
          rewashVisitPendingSelection:
            order.intakeReason === OrderIntakeReason.REWORK &&
            (order.items ?? []).length > 0 &&
            (order.items ?? []).every(
              (i) => i.itemStatus === OrderLifecycleStatus.COMPLETED,
            ) &&
            !(order.items ?? []).some((i) => i.isRewash),
          createdAt: order.createdAt,
          updatedAt: order.updatedAt,
          pickupScheduledAt: order.pickupScheduledAt,
          onSiteScheduledAt: order.onSiteScheduledAt,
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
          items: [...(order.items ?? [])]
            .sort((a, b) => {
              const idx = (shortId: string) => {
                const m = shortId.match(/-(\d+)$/);
                return m ? Number(m[1]) : Number.MAX_SAFE_INTEGER;
              };
              const byShort = idx(a.shortId) - idx(b.shortId);
              if (byShort !== 0) return byShort;
              return (
                new Date(a.createdAt).getTime() -
                new Date(b.createdAt).getTime()
              );
            })
            .map((item) => {
            const itemWashers = washersByItem.get(item.id) ?? [];
            const itemPending = pendingByItem.get(item.id) ?? [];
            const itemLead =
              itemWashers.find((w) => w.isLead)?.workerId ?? null;
            return {
              id: item.id,
              shortId: item.shortId,
              itemStatus: item.itemStatus,
              serviceId: item.serviceId,
              serviceName: item.service?.name ?? null,
              unitType: item.service?.unitType ?? null,
              quantity: item.quantity,
              width: item.width,
              length: item.length,
              area: item.area,
              unitPrice: item.unitPrice,
              isRewash: item.isRewash,
              rewashCategory: item.rewashCategory,
              rewashReason: item.rewashReason,
              washers: itemWashers,
              pendingWashers: itemPending,
              leadWasherId: itemLead,
              isMyWash: itemWashers.some((w) => w.workerId === user.userId),
              isMyPending: itemPending.some((w) => w.workerId === user.userId),
              isLead: itemLead === user.userId,
              defectPhotos: item.defectPhotos ?? [],
              defectNote: item.defectNote ?? null,
              service: item.service
                ? {
                    id: item.service.id,
                    name: item.service.name,
                    unitType: item.service.unitType,
                    pricePerUnit: item.service.pricePerUnit,
                  }
                : null,
            };
          }),
          payments: order.payments ?? [],
        };
      }),
      total,
      page,
      limit,
    );
  }

  async claimOnSite(orderId: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');
    if (order.fulfillmentMode !== OrderFulfillmentMode.ON_SITE) {
      throw new BadRequestException('Bu buyurtma joyida yuvish emas');
    }
    if (order.status !== OrderLifecycleStatus.PENDING) {
      throw new BadRequestException(
        'Faqat kutilayotgan buyurtmani olish mumkin',
      );
    }
    if (order.onSiteWasherId && order.onSiteWasherId !== user.userId) {
      throw new ForbiddenException(
        'Buyurtma boshqa joyida yuvuvchiga tayinlangan',
      );
    }
    if (order.onSiteWasherId === user.userId) return this.findOne(orderId);

    const result = await this.orderRepo.update(
      {
        id: orderId,
        companyId,
        status: OrderLifecycleStatus.PENDING,
        onSiteWasherId: IsNull(),
        fulfillmentMode: OrderFulfillmentMode.ON_SITE,
      },
      { onSiteWasherId: user.userId },
    );

    if (!result.affected) {
      const fresh = await this.orderRepo.findOne({
        where: { id: orderId, companyId },
      });
      if (fresh?.onSiteWasherId && fresh.onSiteWasherId !== user.userId) {
        throw new ForbiddenException(
          'Buyurtma boshqa joyida yuvuvchiga tayinlangan',
        );
      }
      if (fresh?.onSiteWasherId === user.userId) return this.findOne(orderId);
      throw new BadRequestException(
        'Faqat kutilayotgan buyurtmani olish mumkin',
      );
    }

    await this.activityLogService.log({
      orderId,
      activityType: OrderActivityType.ORDER_CLAIMED,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: { fulfillmentMode: OrderFulfillmentMode.ON_SITE },
    });

    return this.findOne(orderId);
  }

  async confirmOnSiteEnRoute(orderId: string, user: AuthUser) {
    const order = await this.getOrderForOnSiteAction(orderId, user);
    if (order.status !== OrderLifecycleStatus.PENDING) {
      throw new BadRequestException(
        "Buyurtma allaqachon yo'lda yoki keyingi bosqichda",
      );
    }
    if (!order.onSiteWasherId) {
      order.onSiteWasherId = user.userId;
    }

    order.status = OrderLifecycleStatus.IN_TRANSIT;
    order.pickupEnRouteAt = new Date();
    await this.orderRepo.save(order);

    await this.activityLogService.log({
      orderId,
      activityType: OrderActivityType.ON_SITE_EN_ROUTE,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: { fulfillmentMode: OrderFulfillmentMode.ON_SITE },
    });

    return this.findOne(orderId);
  }

  /** Joyida yuvuvchi xato egallagan buyurtmani qaytaradi (hali yo‘lda emas). */
  async releaseOnSiteClaim(orderId: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');
    if (order.fulfillmentMode !== OrderFulfillmentMode.ON_SITE) {
      throw new BadRequestException('Bu buyurtma joyida yuvish emas');
    }
    if (order.onSiteWasherId !== user.userId) {
      throw new ForbiddenException('Bu buyurtmani siz egallamagan');
    }
    if (order.status !== OrderLifecycleStatus.PENDING) {
      throw new BadRequestException(
        'Faqat hali yo‘lda bo‘lmagan egallashni bekor qilish mumkin',
      );
    }

    const previous = await this.findUserSummary(user.userId);
    order.onSiteWasherId = null;
    await this.orderRepo.save(order);
    await this.activityLogService.log({
      orderId,
      activityType: OrderActivityType.ON_SITE_WASHER_ASSIGNED,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        released: true,
        onSiteWasherId: null,
        onSiteWasherName: null,
        previousOnSiteWasherId: user.userId,
        previousOnSiteWasherName: previous?.fullName ?? null,
        fulfillmentMode: OrderFulfillmentMode.ON_SITE,
      },
    });
    return this.findOne(orderId);
  }

  /** «Yo‘lda»ni bekor — ish hali boshlanmagan va buyum yozilmagan bo‘lsa. */
  async undoOnSiteEnRoute(orderId: string, user: AuthUser) {
    const order = await this.getOrderForOnSiteLeadAction(orderId, user);
    if (order.status !== OrderLifecycleStatus.IN_TRANSIT) {
      throw new BadRequestException('Buyurtma yo‘lda emas');
    }
    const companyId = this.tenantService.requireCompanyId();
    const washingCount = await this.itemRepo.count({
      where: {
        orderId,
        companyId,
        itemStatus: OrderLifecycleStatus.WASHING,
      },
    });
    if (washingCount > 0) {
      throw new BadRequestException(
        'Ish allaqachon boshlangan — «yo‘lda»ni bekor qilib bo‘lmaydi',
      );
    }
    const itemCount = await this.itemRepo.count({
      where: { orderId, companyId },
    });
    if (itemCount > 0) {
      throw new BadRequestException(
        'Buyumlar allaqachon yozilgan — «yo‘lda»ni bekor qilib bo‘lmaydi',
      );
    }
    order.status = OrderLifecycleStatus.PENDING;
    order.pickupEnRouteAt = null;
    await this.orderRepo.save(order);
    await this.activityLogService.log({
      orderId,
      activityType: OrderActivityType.ORDER_STATUS_CHANGED,
      fromStatus: OrderLifecycleStatus.IN_TRANSIT,
      toStatus: OrderLifecycleStatus.PENDING,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        undo: true,
        undoKind: 'on_site_en_route',
        fulfillmentMode: OrderFulfillmentMode.ON_SITE,
      },
    });
    return this.findOne(orderId);
  }

  /**
   * Joyida buyumlarni saqlash (1-qadam) — buyurtma Yo‘lda qoladi, ish boshlanmaydi.
   */
  async recordOnSiteItems(
    orderId: string,
    dto: RecordPickupItemsDto,
    user: AuthUser,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.getOrderForOnSiteLeadAction(orderId, user);
    if (order.status !== OrderLifecycleStatus.IN_TRANSIT) {
      throw new BadRequestException("Avval yo'lga chiqishni tasdiqlang");
    }
    if (!dto.lines?.length) {
      throw new BadRequestException('Kamida bitta xizmat qatorini kiriting');
    }

    const existing = await this.itemRepo.find({
      where: { orderId, companyId },
    });
    if (
      existing.some(
        (i) =>
          i.itemStatus !== OrderLifecycleStatus.IN_TRANSIT &&
          i.itemStatus !== OrderLifecycleStatus.PENDING,
      )
    ) {
      throw new BadRequestException(
        'Buyumlar allaqachon ishga tushgan — tahrirlash o‘rniga yangi buyum qo‘shing',
      );
    }
    if (existing.length) {
      await this.itemRepo.remove(existing);
    }

    const fullOrder = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
    });
    if (!fullOrder) throw new NotFoundException('Buyurtma topilmadi');

    const newItems = await this.createItemsFromPickupLines(
      fullOrder,
      dto.lines,
      0,
      OrderLifecycleStatus.IN_TRANSIT,
    );
    await this.itemRepo.save(newItems);
    await this.recalculateOrderTotal(orderId);

    await this.activityLogService.log({
      orderId,
      activityType: OrderActivityType.ORDER_ITEMS_ADDED,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        fulfillmentMode: OrderFulfillmentMode.ON_SITE,
        itemCount: newItems.length,
        draft: true,
      },
    });

    return this.findOne(orderId);
  }

  /**
   * Ish jarayonida yangi buyum qo‘shish — mavjud jamoa yangi qatorlarga ham o‘tadi.
   */
  async addOnSiteItems(
    orderId: string,
    dto: RecordPickupItemsDto,
    user: AuthUser,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.getOrderForOnSiteLeadAction(orderId, user);
    if (order.status !== OrderLifecycleStatus.WASHING) {
      throw new BadRequestException(
        'Yangi buyumni faqat ish jarayonida qo‘shish mumkin',
      );
    }
    if (!dto.lines?.length) {
      throw new BadRequestException('Kamida bitta xizmat qatorini kiriting');
    }

    const existing = await this.itemRepo.find({
      where: { orderId, companyId },
    });
    const washing = existing.filter(
      (i) => i.itemStatus === OrderLifecycleStatus.WASHING,
    );

    const fullOrder = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
    });
    if (!fullOrder) throw new NotFoundException('Buyurtma topilmadi');

    const newItems = await this.createItemsFromPickupLines(
      fullOrder,
      dto.lines,
      existing.length,
      OrderLifecycleStatus.WASHING,
    );
    const orderLeadId = fullOrder.onSiteWasherId ?? user.userId;
    const template = washing[0]
      ? await this.itemWasherRepo.find({
          where: {
            orderItemId: washing[0].id,
            companyId,
            approved: true,
          },
        })
      : [];

    await this.dataSource.transaction(async (manager) => {
      for (const item of newItems) {
        item.workerId = orderLeadId;
        await manager.save(item);
        if (template.length) {
          for (const row of template) {
            await manager.save(
              manager.create(OrderItemWasher, {
                companyId,
                orderItemId: item.id,
                workerId: row.workerId,
                isLead: row.isLead,
                approved: true,
                share: row.share,
              }),
            );
          }
        } else {
          await manager.save(
            manager.create(OrderItemWasher, {
              companyId,
              orderItemId: item.id,
              workerId: orderLeadId,
              isLead: true,
              approved: true,
              share: '1',
            }),
          );
        }
      }
    });

    await this.recalculateOrderTotal(orderId);
    await this.activityLogService.log({
      orderId,
      activityType: OrderActivityType.ORDER_ITEMS_ADDED,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        fulfillmentMode: OrderFulfillmentMode.ON_SITE,
        itemCount: newItems.length,
        appended: true,
      },
    });

    return this.findOne(orderId);
  }

  /**
   * Joyida yetib kelish: Yo‘lda → WASHING. Buyum shart emas — ular joyida qo‘shiladi.
   * Eski mijoz: lines bilan chaqirilsa, qatorlardan buyum yaratiladi.
   */
  async startOnSiteWork(
    orderId: string,
    dto: StartOnSiteWorkDto,
    user: AuthUser,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.getOrderForOnSiteLeadAction(orderId, user);

    if (order.status !== OrderLifecycleStatus.IN_TRANSIT) {
      throw new BadRequestException("Avval yo'lga chiqishni tasdiqlang");
    }

    const existingEarly = await this.itemRepo.find({
      where: { orderId, companyId },
    });
    const rewashOpen = existingEarly.filter(
      (i) =>
        i.isRewash && i.itemStatus !== OrderLifecycleStatus.COMPLETED,
    );
    if (rewashOpen.length > 0) {
      return this.startOnSiteRewashWork(orderId, user);
    }
    // Qayta tashrif: buyum tanlash kerak — bo‘sh start-work bilan ochilmasin
    if (
      order.intakeReason === OrderIntakeReason.REWORK &&
      existingEarly.length > 0 &&
      existingEarly.every((i) => i.itemStatus === OrderLifecycleStatus.COMPLETED)
    ) {
      throw new BadRequestException(
        'Avval qayta yuviladigan buyumlarni tanlang (qayta yuvishni boshlash)',
      );
    }

    const fullOrder = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
    });
    if (!fullOrder) throw new NotFoundException('Buyurtma topilmadi');

    const orderLeadId = fullOrder.onSiteWasherId ?? user.userId;
    const fallbackHelpers = await this.resolveOnSiteWasherIds(
      (dto.additionalWasherIds ?? []).filter((id) => id !== orderLeadId),
      companyId,
    );

    if (!dto.lines?.length) {
      // Yetib keldik: buyum shart emas. Eski mijozda yo‘lda qoralama bo‘lsa — yuvishga o‘tkaziladi.
      const drafts = existingEarly.filter(
        (i) =>
          i.itemStatus === OrderLifecycleStatus.IN_TRANSIT ||
          i.itemStatus === OrderLifecycleStatus.PENDING,
      );
      if (
        existingEarly.some(
          (i) =>
            i.itemStatus !== OrderLifecycleStatus.PENDING &&
            i.itemStatus !== OrderLifecycleStatus.IN_TRANSIT &&
            i.itemStatus !== OrderLifecycleStatus.WASHING,
        )
      ) {
        throw new BadRequestException(
          'Buyurtma buyumlari allaqachon yakunlangan',
        );
      }

      const assignedHelperIds = new Set<string>();
      const startedAt = new Date();
      await this.dataSource.transaction(async (manager) => {
        for (const item of drafts) {
          item.itemStatus = OrderLifecycleStatus.WASHING;
          item.workerId = orderLeadId;
          item.washingStartedAt = startedAt;
          await manager.save(item);
          await manager.save(
            manager.create(OrderItemWasher, {
              companyId,
              orderItemId: item.id,
              workerId: orderLeadId,
              isLead: true,
              approved: true,
              share: '1',
            }),
          );
          for (const helperId of fallbackHelpers) {
            assignedHelperIds.add(helperId);
            await manager.save(
              manager.create(OrderItemWasher, {
                companyId,
                orderItemId: item.id,
                workerId: helperId,
                isLead: false,
                approved: true,
                share: '1',
              }),
            );
          }
          if (dto.shares?.length) {
            await this.applyWasherShares(item.id, dto.shares, manager);
          } else {
            await this.recomputeWasherShares(item.id, manager);
          }
        }
        await manager.update(
          Order,
          { id: orderId, companyId },
          {
            status: OrderLifecycleStatus.WASHING,
            onSiteWasherId: orderLeadId,
            pickedUpAt: startedAt,
          },
        );
      });

      await this.activityLogService.log({
        orderId,
        activityType: OrderActivityType.ORDER_STATUS_CHANGED,
        fromStatus: OrderLifecycleStatus.IN_TRANSIT,
        toStatus: OrderLifecycleStatus.WASHING,
        performedById: user.userId,
        performedByRole: user.role,
        metadata: {
          fulfillmentMode: OrderFulfillmentMode.ON_SITE,
          arrived: true,
          itemCount: drafts.length,
          helperCount: assignedHelperIds.size,
        },
      });

      for (const helperId of assignedHelperIds) {
        const helper = await this.findUserSummary(helperId);
        await this.activityLogService.log({
          orderId,
          activityType: OrderActivityType.WASHER_JOINED,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: {
            workerId: helperId,
            washerName: helper?.fullName ?? null,
            assignedByLead: true,
            fulfillmentMode: OrderFulfillmentMode.ON_SITE,
          },
        });
      }

      return this.findOne(orderId);
    }

    const existing = existingEarly;
    if (
      existing.some(
        (i) =>
          i.itemStatus !== OrderLifecycleStatus.PENDING &&
          i.itemStatus !== OrderLifecycleStatus.IN_TRANSIT &&
          i.itemStatus !== OrderLifecycleStatus.WASHING,
      )
    ) {
      throw new BadRequestException('Buyurtma buyumlari allaqachon yakunlangan');
    }
    if (existing.length) {
      await this.itemRepo.remove(existing);
    }

    type LineTeam = {
      leadId: string;
      helperIds: string[];
      shares?: { workerId: string; percent: number }[];
      items: OrderItem[];
    };
    const lineTeams: LineTeam[] = [];
    let itemCount = 0;

    for (const line of dto.lines) {
      let lineLead = orderLeadId;
      if (line.leadWasherId) {
        const resolved = await this.resolveOnSiteWasherIds(
          [line.leadWasherId],
          companyId,
        );
        if (!resolved.length) {
          throw new BadRequestException('Qator uchun yuvuvchi topilmadi');
        }
        lineLead = resolved[0]!;
      }

      const hasLineTeam =
        Boolean(line.leadWasherId) ||
        (line.additionalWasherIds?.length ?? 0) > 0 ||
        (line.shares?.length ?? 0) > 0;

      const helperIds = hasLineTeam
        ? await this.resolveOnSiteWasherIds(
            (line.additionalWasherIds ?? []).filter((id) => id !== lineLead),
            companyId,
          )
        : fallbackHelpers.filter((id) => id !== lineLead);

      const shares = hasLineTeam ? line.shares : dto.shares;

      const items = await this.createItemsFromPickupLines(
        fullOrder,
        [line],
        itemCount,
        OrderLifecycleStatus.WASHING,
      );
      itemCount += items.length;
      for (const item of items) {
        item.workerId = lineLead;
      }
      lineTeams.push({ leadId: lineLead, helperIds, shares, items });
    }

    const allItems = lineTeams.flatMap((t) => t.items);
    const assignedHelperIds = new Set<string>();

    await this.dataSource.transaction(async (manager) => {
      await manager.save(allItems);
      for (const team of lineTeams) {
        for (const item of team.items) {
          await manager.save(
            manager.create(OrderItemWasher, {
              companyId,
              orderItemId: item.id,
              workerId: team.leadId,
              isLead: true,
              approved: true,
              share: '1',
            }),
          );
          for (const helperId of team.helperIds) {
            assignedHelperIds.add(helperId);
            await manager.save(
              manager.create(OrderItemWasher, {
                companyId,
                orderItemId: item.id,
                workerId: helperId,
                isLead: false,
                approved: true,
                share: '1',
              }),
            );
          }
          if (team.shares?.length) {
            await this.applyWasherShares(item.id, team.shares, manager);
          } else {
            await this.recomputeWasherShares(item.id, manager);
          }
        }
      }
      await manager.update(
        Order,
        { id: orderId, companyId },
        {
          status: OrderLifecycleStatus.WASHING,
          onSiteWasherId: orderLeadId,
          pickedUpAt: new Date(),
        },
      );
    });

    await this.recalculateOrderTotal(orderId);

    await this.activityLogService.log({
      orderId,
      activityType: OrderActivityType.ORDER_ITEMS_ADDED,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        fulfillmentMode: OrderFulfillmentMode.ON_SITE,
        itemCount: allItems.length,
        helperCount: assignedHelperIds.size,
        perLineTeams: true,
      },
    });

    for (const helperId of assignedHelperIds) {
      const helper = await this.findUserSummary(helperId);
      await this.activityLogService.log({
        orderId,
        activityType: OrderActivityType.WASHER_JOINED,
        performedById: user.userId,
        performedByRole: user.role,
        metadata: {
          workerId: helperId,
          washerName: helper?.fullName ?? null,
          assignedByLead: true,
          fulfillmentMode: OrderFulfillmentMode.ON_SITE,
        },
      });
    }

    return this.findOne(orderId);
  }

  /**
   * «Yetib keldik»ni bekor — buyum yozilmagan bo‘lsa Yo‘ldaga qaytadi.
   * Qayta yuvish: buyumlar PENDING ga qaytadi.
   */
  async undoOnSiteStartWork(orderId: string, user: AuthUser) {
    const order = await this.getOrderForOnSiteLeadAction(orderId, user);
    if (order.status !== OrderLifecycleStatus.WASHING) {
      throw new BadRequestException('Buyurtma ish jarayonida emas');
    }

    const companyId = this.tenantService.requireCompanyId();
    const items = await this.itemRepo.find({
      where: { orderId, companyId },
    });
    if (
      items.some((i) => i.itemStatus !== OrderLifecycleStatus.WASHING)
    ) {
      throw new BadRequestException(
        'Ba’zi buyumlar allaqachon yakunlangan — ishni bekor qilib bo‘lmaydi',
      );
    }

    if (items.length > 0) {
      const counted = await this.workLogRepo.count({
        where: {
          companyId,
          orderItemId: In(items.map((i) => i.id)),
          role: WorkLogRole.ON_SITE_WASHER,
          status: WorkLogStatus.COUNTED,
        },
      });
      if (counted > 0) {
        throw new BadRequestException(
          'Ish hisobi yozilgan — ishni bekor qilib bo‘lmaydi',
        );
      }
    }

    const isRewash =
      order.intakeReason === OrderIntakeReason.REWORK ||
      items.some((i) => i.isRewash);

    if (!isRewash && items.length > 0) {
      throw new BadRequestException(
        'Buyumlar allaqachon yozilgan — tashrifni bekor qilib bo‘lmaydi',
      );
    }

    await this.dataSource.transaction(async (manager) => {
      if (items.length) {
        const ids = items.map((i) => i.id);
        await manager.delete(OrderItemWasher, {
          orderItemId: In(ids),
          companyId,
        });
        for (const item of items) {
          item.itemStatus = isRewash
            ? OrderLifecycleStatus.PENDING
            : OrderLifecycleStatus.IN_TRANSIT;
          item.workerId = null;
          item.washingStartedAt = null;
          await manager.save(item);
        }
      }
      await manager.update(
        Order,
        { id: orderId, companyId },
        { status: OrderLifecycleStatus.IN_TRANSIT, pickedUpAt: null },
      );
    });

    if (!isRewash) {
      await this.recalculateOrderTotal(orderId);
    }

    await this.activityLogService.log({
      orderId,
      activityType: OrderActivityType.ORDER_STATUS_CHANGED,
      fromStatus: OrderLifecycleStatus.WASHING,
      toStatus: OrderLifecycleStatus.IN_TRANSIT,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        undo: true,
        undoKind: 'on_site_start_work',
        fulfillmentMode: OrderFulfillmentMode.ON_SITE,
        itemCount: items.length,
        isRewash,
      },
    });

    return this.findOne(orderId);
  }

  /** Boshqa joyida yuvuvchi ishga qo‘shilish so‘rovi (barcha WASHING buyumlar). */
  async joinOnSite(orderId: string, user: AuthUser) {
    if (user.role !== UserRole.ON_SITE_WASHER) {
      throw new ForbiddenException("Faqat joyida yuvuvchi qo'shila oladi");
    }

    const companyId = this.tenantService.requireCompanyId();
    const order = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');
    if (order.fulfillmentMode !== OrderFulfillmentMode.ON_SITE) {
      throw new BadRequestException('Bu buyurtma joyida yuvish emas');
    }
    if (order.status !== OrderLifecycleStatus.WASHING) {
      throw new BadRequestException(
        "Faqat ish jarayonidagi buyurtmaga qo'shilish mumkin",
      );
    }
    if (order.onSiteWasherId === user.userId) {
      throw new BadRequestException('Siz allaqachon asosiy yuvuvchisiz');
    }

    const items = await this.itemRepo.find({
      where: {
        orderId,
        companyId,
        itemStatus: OrderLifecycleStatus.WASHING,
      },
    });
    if (!items.length) {
      throw new BadRequestException('Yuvilayotgan buyum topilmadi');
    }

    const existing = await this.itemWasherRepo.findOne({
      where: {
        orderItemId: In(items.map((i) => i.id)),
        workerId: user.userId,
        companyId,
      },
    });
    if (existing) {
      throw new BadRequestException(
        existing.approved
          ? 'Siz allaqachon bu buyurtmani yuvyapsiz'
          : "Sizning so'rovingiz allaqachon yuborilgan, tasdiq kutilmoqda",
      );
    }

    await this.itemWasherRepo.save(
      items.map((item) =>
        this.itemWasherRepo.create({
          companyId,
          orderItemId: item.id,
          workerId: user.userId,
          isLead: false,
          approved: false,
          share: '0',
        }),
      ),
    );

    const joiner = await this.findUserSummary(user.userId);
    await this.activityLogService.log({
      orderId,
      activityType: OrderActivityType.WASHER_JOIN_REQUESTED,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        washerName: joiner?.fullName ?? null,
        leadWasherId: order.onSiteWasherId,
        fulfillmentMode: OrderFulfillmentMode.ON_SITE,
      },
    });

    return this.findOne(orderId);
  }

  async approveOnSiteWasher(
    orderId: string,
    workerId: string,
    user: AuthUser,
  ) {
    const { order, companyId, items } =
      await this.assertOnSiteWasherManager(orderId, user);

    const rows = await this.itemWasherRepo.find({
      where: {
        orderItemId: In(items.map((i) => i.id)),
        workerId,
        companyId,
      },
    });
    if (!rows.length) {
      throw new NotFoundException("Qo'shilish so'rovi topilmadi");
    }
    if (rows.every((r) => r.approved)) {
      throw new BadRequestException('Bu yuvuvchi allaqachon tasdiqlangan');
    }

    await this.dataSource.transaction(async (manager) => {
      for (const row of rows) {
        if (!row.approved) {
          row.approved = true;
          await manager.save(row);
        }
        await this.recomputeWasherShares(row.orderItemId, manager);
      }
    });

    const washer = await this.findUserSummary(workerId);
    await this.activityLogService.log({
      orderId: order.id,
      activityType: OrderActivityType.WASHER_JOINED,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        workerId,
        washerName: washer?.fullName ?? null,
        fulfillmentMode: OrderFulfillmentMode.ON_SITE,
      },
    });

    return this.findOne(orderId);
  }

  async rejectOnSiteWasher(
    orderId: string,
    workerId: string,
    user: AuthUser,
  ) {
    const { order, companyId, items } =
      await this.assertOnSiteWasherManager(orderId, user);

    if (workerId === order.onSiteWasherId) {
      throw new BadRequestException("Asosiy yuvuvchini olib tashlab bo'lmaydi");
    }

    const rows = await this.itemWasherRepo.find({
      where: {
        orderItemId: In(items.map((i) => i.id)),
        workerId,
        companyId,
      },
    });
    if (!rows.length) throw new NotFoundException('Yuvuvchi topilmadi');
    if (rows.some((r) => r.isLead)) {
      throw new BadRequestException("Asosiy yuvuvchini olib tashlab bo'lmaydi");
    }

    const wasPending = rows.some((r) => !r.approved);
    await this.dataSource.transaction(async (manager) => {
      for (const row of rows) {
        await manager.delete(OrderItemWasher, { id: row.id });
        await this.recomputeWasherShares(row.orderItemId, manager);
      }
    });

    const washer = await this.findUserSummary(workerId);
    await this.activityLogService.log({
      orderId: order.id,
      activityType: OrderActivityType.WASHER_REMOVED,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        washerName: washer?.fullName ?? null,
        wasPending,
        fulfillmentMode: OrderFulfillmentMode.ON_SITE,
      },
    });

    return this.findOne(orderId);
  }

  async setOnSiteWashers(
    orderId: string,
    workerIds: string[],
    user: AuthUser,
    shares?: { workerId: string; percent: number }[],
  ) {
    const { order, companyId, items } =
      await this.assertOnSiteWasherManager(orderId, user);

    const leadId = order.onSiteWasherId;
    const validIds = await this.resolveOnSiteWasherIds(
      workerIds.filter((id) => id !== leadId),
      companyId,
    );
    const targetActive = new Set<string>(validIds);
    if (leadId) targetActive.add(leadId);

    await this.dataSource.transaction(async (manager) => {
      for (const item of items) {
        const rows = await manager.find(OrderItemWasher, {
          where: { orderItemId: item.id, companyId },
        });
        const existingById = new Map(rows.map((r) => [r.workerId, r]));

        for (const row of rows) {
          if (row.isLead) continue;
          if (!targetActive.has(row.workerId)) {
            await manager.delete(OrderItemWasher, { id: row.id });
          }
        }
        for (const workerId of targetActive) {
          const existing = existingById.get(workerId);
          if (!existing) {
            const itemHasLead = rows.some((r) => r.isLead);
            await manager.save(
              manager.create(OrderItemWasher, {
                companyId,
                orderItemId: item.id,
                workerId,
                isLead: !itemHasLead && workerId === leadId,
                approved: true,
                share: '1',
              }),
            );
          } else if (!existing.approved) {
            existing.approved = true;
            await manager.save(existing);
          }
        }
        if (shares?.length) {
          await this.applyWasherShares(item.id, shares, manager);
        } else {
          await this.recomputeWasherShares(item.id, manager);
        }
      }
    });

    await this.activityLogService.log({
      orderId: order.id,
      activityType: OrderActivityType.WASHER_JOINED,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        washersUpdated: true,
        washerCount: targetActive.size,
        sharesManual: Boolean(shares?.length),
        fulfillmentMode: OrderFulfillmentMode.ON_SITE,
      },
    });

    return this.findOne(orderId);
  }

  /**
   * Yakunlangan joyida buyurtmani qayta yuvishga ochadi (to‘lov o‘zgarmaydi).
   * - scope=all: faqat qayta tashrif (buyumlar hali isRewash emas — yuvuvchi joyida belgilaydi)
   * - scope=items: tanlangan buyumlar darhol qayta yuvishga
   */
  async requestOnSiteRewash(
    orderId: string,
    dto: {
      scope: 'all' | 'items';
      itemIds?: string[];
      onSiteWasherId: string;
      category: RewashCategory;
      extraCategories?: RewashCategory[];
      note?: string;
      photos?: string[];
    },
    user: AuthUser,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
      relations: ['items'],
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');
    if (order.fulfillmentMode !== OrderFulfillmentMode.ON_SITE) {
      throw new BadRequestException('Faqat joyida yuvish buyurtmasi uchun');
    }
    if (order.status !== OrderLifecycleStatus.COMPLETED) {
      throw new BadRequestException(
        'Faqat yakunlangan joyida buyurtmani qayta yuvishga ochish mumkin',
      );
    }
    if (!order.items?.length) {
      throw new BadRequestException('Buyurtmada buyum yo‘q');
    }

    const washerIds = await this.resolveOnSiteWasherIds(
      [dto.onSiteWasherId],
      companyId,
    );
    if (!washerIds.length) {
      throw new BadRequestException('Joyida yuvuvchi topilmadi');
    }
    const onSiteWasherId = washerIds[0]!;

    const { category, extras, note } = this.resolveRewashCategories(
      dto.category,
      dto.extraCategories,
      dto.note,
    );
    const photos = dto.photos ?? [];
    const previousWasherId = order.onSiteWasherId;
    const itemSelectionPending = dto.scope === 'all';

    let reworkItems: typeof order.items = [];
    if (dto.scope === 'items') {
      const idSet = new Set(dto.itemIds ?? []);
      if (!idSet.size) {
        throw new BadRequestException('Kamida bitta buyum tanlang');
      }
      reworkItems = order.items.filter((i) => idSet.has(i.id));
      if (reworkItems.length !== idSet.size) {
        throw new BadRequestException(
          "Ba'zi buyumlar bu buyurtmaga tegishli emas",
        );
      }
      if (
        reworkItems.some((i) => i.itemStatus !== OrderLifecycleStatus.COMPLETED)
      ) {
        throw new BadRequestException(
          'Faqat yakunlangan buyumlarni qayta yuvishga ochish mumkin',
        );
      }
    }

    await this.dataSource.transaction(async (manager) => {
      for (const item of reworkItems) {
        item.itemStatus = OrderLifecycleStatus.PENDING;
        item.isRewash = true;
        item.kpiCounted = false;
        item.workerId = null;
        item.packagerId = null;
        clearItemStageLocations(item);
        item.rewashRequestedById = user.userId;
        item.rewashRequestedByRole = user.role;
        item.rewashReason = note;
        item.rewashCategory = category;
        item.rewashExtraCategories = extras;
        item.rewashPhotos = photos;
        await manager.save(item);
        await this.markWorkCompletionsReturned(
          manager,
          item.id,
          companyId,
          user.role,
          user.userId,
          note,
          category,
          extras,
        );
        await manager.delete(OrderItemWasher, { orderItemId: item.id });
      }

      await manager.update(
        Order,
        { id: orderId, companyId },
        {
          status: OrderLifecycleStatus.PENDING,
          onSiteWasherId,
          completedAt: null,
          deliveredAt: null,
          // Qayta tashrif belgisi — sync barcha COMPLETED bo‘lsa ham yakunlamasligi uchun
          intakeReason: OrderIntakeReason.REWORK,
        },
      );
    });

    await this.activityLogService.log({
      orderId,
      activityType: OrderActivityType.ON_SITE_REWASH_REQUESTED,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        fulfillmentMode: OrderFulfillmentMode.ON_SITE,
        scope: dto.scope,
        itemSelectionPending,
        itemCount: reworkItems.length,
        itemIds: reworkItems.map((i) => i.id),
        category,
        extraCategories: extras,
        note,
        onSiteWasherId,
        previousWasherId,
        noPayment: true,
      },
    });

    if (previousWasherId !== onSiteWasherId) {
      const washer = await this.findUserSummary(onSiteWasherId);
      await this.activityLogService.log({
        orderId,
        activityType: OrderActivityType.ON_SITE_WASHER_ASSIGNED,
        performedById: user.userId,
        performedByRole: user.role,
        metadata: {
          onSiteWasherId,
          washerName: washer?.fullName ?? null,
          previousWasherId,
          forRewash: true,
        },
      });
    }

    return this.findOne(orderId);
  }

  /**
   * Qayta yuvish ishini boshlash.
   * - Operator oldindan buyum tanlagan bo‘lsa: ularni WASHING ga o‘tkazadi.
   * - Tashrif «noma'lum» bo‘lsa: itemIds majburiy — joyida belgilangan buyumlar.
   */
  async startOnSiteRewashWork(
    orderId: string,
    user: AuthUser,
    dto: { itemIds?: string[] } = {},
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.getOrderForOnSiteLeadAction(orderId, user);

    if (order.status !== OrderLifecycleStatus.IN_TRANSIT) {
      throw new BadRequestException("Avval yo'lga chiqishni tasdiqlang");
    }

    const items = await this.itemRepo.find({
      where: { orderId, companyId },
      relations: ['service'],
    });
    let rewashOpen = items.filter(
      (i) =>
        i.isRewash && i.itemStatus !== OrderLifecycleStatus.COMPLETED,
    );

    // Operator buyum tanlamagan — yuvuvchi joyida belgilaydi
    if (!rewashOpen.length) {
      const idSet = new Set(dto.itemIds ?? []);
      if (!idSet.size) {
        throw new BadRequestException(
          'Qayta yuviladigan buyumlarni tanlang (joyida aniqlang)',
        );
      }
      const selected = items.filter((i) => idSet.has(i.id));
      if (selected.length !== idSet.size) {
        throw new BadRequestException(
          "Ba'zi buyumlar bu buyurtmaga tegishli emas",
        );
      }
      if (
        selected.some((i) => i.itemStatus !== OrderLifecycleStatus.COMPLETED)
      ) {
        throw new BadRequestException(
          'Faqat yakunlangan buyumlarni qayta yuvishga ochish mumkin',
        );
      }

      const pendingMeta = await this.loadLatestOnSiteRewashMeta(orderId);
      const category =
        (pendingMeta?.category as RewashCategory | undefined) ??
        RewashCategory.OTHER;
      const extras = (pendingMeta?.extraCategories as RewashCategory[]) ?? [];
      const note =
        typeof pendingMeta?.note === 'string' ? pendingMeta.note : null;
      const resolved = this.resolveRewashCategories(
        category,
        extras,
        note,
      );

      await this.dataSource.transaction(async (manager) => {
        for (const item of selected) {
          item.itemStatus = OrderLifecycleStatus.WASHING;
          item.washingStartedAt = new Date();
          item.isRewash = true;
          item.kpiCounted = false;
          item.workerId = order.onSiteWasherId ?? user.userId;
          item.packagerId = null;
          clearItemStageLocations(item);
          item.rewashRequestedById = user.userId;
          item.rewashRequestedByRole = user.role;
          item.rewashReason = resolved.note;
          item.rewashCategory = resolved.category;
          item.rewashExtraCategories = resolved.extras;
          await manager.save(item);
          await this.markWorkCompletionsReturned(
            manager,
            item.id,
            companyId,
            user.role,
            user.userId,
            resolved.note,
            resolved.category,
            resolved.extras,
          );
          await manager.delete(OrderItemWasher, { orderItemId: item.id });
        }
      });

      rewashOpen = await this.itemRepo.find({
        where: {
          orderId,
          companyId,
          id: In([...idSet]),
        },
      });
    }

    if (!rewashOpen.length) {
      throw new BadRequestException(
        'Qayta yuvish buyumlari topilmadi — oddiy ish boshlashdan foydalaning',
      );
    }

    const orderLeadId = order.onSiteWasherId ?? user.userId;

    await this.dataSource.transaction(async (manager) => {
      for (const item of rewashOpen) {
        if (!item.washingStartedAt) {
          item.washingStartedAt = new Date();
        }
        item.itemStatus = OrderLifecycleStatus.WASHING;
        item.workerId = orderLeadId;
        await manager.save(item);

        const existingLead = await manager.findOne(OrderItemWasher, {
          where: {
            orderItemId: item.id,
            companyId,
            workerId: orderLeadId,
          },
        });
        if (!existingLead) {
          await manager.save(
            manager.create(OrderItemWasher, {
              companyId,
              orderItemId: item.id,
              workerId: orderLeadId,
              isLead: true,
              approved: true,
              share: '1',
            }),
          );
        } else if (!existingLead.approved || !existingLead.isLead) {
          existingLead.approved = true;
          existingLead.isLead = true;
          await manager.save(existingLead);
        }
        await this.recomputeWasherShares(item.id, manager);
      }

      await manager.update(
        Order,
        { id: orderId, companyId },
        {
          status: OrderLifecycleStatus.WASHING,
          onSiteWasherId: orderLeadId,
          pickedUpAt: new Date(),
        },
      );
    });

    await this.activityLogService.log({
      orderId,
      activityType: OrderActivityType.ORDER_ITEMS_ADDED,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        fulfillmentMode: OrderFulfillmentMode.ON_SITE,
        isRewash: true,
        itemCount: rewashOpen.length,
        itemIds: rewashOpen.map((i) => i.id),
      },
    });

    return this.findOne(orderId);
  }

  private async loadLatestOnSiteRewashMeta(
    orderId: string,
  ): Promise<Record<string, unknown> | null> {
    const companyId = this.tenantService.requireCompanyId();
    const row = await this.dataSource.getRepository(OrderActivityLog).findOne({
      where: {
        companyId,
        orderId,
        activityType: OrderActivityType.ON_SITE_REWASH_REQUESTED,
      },
      order: { createdAt: 'DESC' },
    });
    return (row?.metadata as Record<string, unknown> | null) ?? null;
  }

  async completeOnSite(orderId: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.getOrderForOnSiteParticipantAction(orderId, user);

    if (order.status !== OrderLifecycleStatus.WASHING) {
      throw new BadRequestException('Avval joyiga yetib keling');
    }

    const items = await this.itemRepo.find({
      where: { orderId, companyId },
      relations: ['service'],
    });
    if (!items.length) {
      throw new BadRequestException('Avval buyumlarni kiriting');
    }

    // Qisman qayta yuvishda faqat WASHING buyumlar yakunlanadi; qolgan COMPLETED saqlanadi.
    const toComplete = items.filter(
      (i) => i.itemStatus === OrderLifecycleStatus.WASHING,
    );
    if (!toComplete.length) {
      throw new BadRequestException('Yakunlanadigan buyum topilmadi');
    }

    const unmeasured = toComplete.filter((item) => {
      const unit = item.service?.unitType;
      if (unit !== ServiceUnitType.SQ_METER && unit !== ServiceUnitType.KG) {
        return false;
      }
      const n = Number(item.area);
      return !item.area || !Number.isFinite(n) || n <= 0;
    });
    if (unmeasured.length) {
      throw new BadRequestException(
        "Avval barcha buyumlarning o'lchamini (yoki vaznini) kiriting",
      );
    }

    const completedAt = new Date();
    const orderLeadId = order.onSiteWasherId ?? user.userId;

    await this.dataSource.transaction(async (manager) => {
      for (const item of toComplete) {
        const activeCount = await manager.count(OrderItemWasher, {
          where: { orderItemId: item.id, companyId, approved: true },
        });
        if (activeCount === 0) {
          await manager.save(
            manager.create(OrderItemWasher, {
              companyId,
              orderItemId: item.id,
              workerId: orderLeadId,
              isLead: true,
              approved: true,
              share: '1',
            }),
          );
        }
        const itemLead = await manager.findOne(OrderItemWasher, {
          where: {
            orderItemId: item.id,
            companyId,
            isLead: true,
            approved: true,
          },
        });
        item.itemStatus = OrderLifecycleStatus.COMPLETED;
        item.washedAt = item.washedAt ?? completedAt;
        item.workerId = itemLead?.workerId ?? orderLeadId;
        await manager.save(item);
        await this.recordWorkCompletions(
          manager,
          item,
          WorkLogRole.ON_SITE_WASHER,
        );
      }

      await manager.update(
        Order,
        { id: orderId, companyId },
        {
          status: OrderLifecycleStatus.COMPLETED,
          completedAt,
          deliveredAt: completedAt,
          pickedUpAt:
            order.pickedUpAt ??
            toComplete
              .map((i) => i.washingStartedAt ?? i.createdAt)
              .filter((d): d is Date => Boolean(d))
              .sort((a, b) => a.getTime() - b.getTime())[0] ??
            completedAt,
          intakeReason: null,
        },
      );
    });

    await this.activityLogService.log({
      orderId,
      activityType: OrderActivityType.ON_SITE_COMPLETED,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: { fulfillmentMode: OrderFulfillmentMode.ON_SITE },
    });

    const fresh = await this.findOne(orderId);
    const remaining =
      Number(fresh.totalAmount) -
      Number(fresh.paidAmount) -
      Number(fresh.waivedAmount ?? 0);
    if (remaining > 0) {
      await this.paymentsService.syncCustomerDebt(fresh.customerId);
      await this.activityLogService.log({
        orderId,
        activityType: OrderActivityType.ORDER_CLOSED,
        performedById: user.userId,
        performedByRole: user.role,
        metadata: {
          totalAmount: fresh.totalAmount,
          paidAmount: fresh.paidAmount,
          debt: remaining.toFixed(2),
        },
      });
    }

    return fresh;
  }

  private async resolveOnSiteWasherIds(
    ids: string[],
    companyId: string,
  ): Promise<string[]> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return [];
    const users = await this.userRepo.find({
      where: {
        id: In(unique),
        companyId,
        role: UserRole.ON_SITE_WASHER,
        isActive: true,
      },
      select: ['id'],
    });
    return users.map((u) => u.id);
  }

  /** Lead (tayinlangan) yoki admin — start / claim oqimi. */
  private async getOrderForOnSiteLeadAction(orderId: string, user: AuthUser) {
    return this.getOrderForOnSiteAction(orderId, user, 'lead');
  }

  /** Lead yoki tasdiqlangan yordamchi — yakunlash. */
  private async getOrderForOnSiteParticipantAction(
    orderId: string,
    user: AuthUser,
  ) {
    return this.getOrderForOnSiteAction(orderId, user, 'participant');
  }

  private async getOrderForOnSiteAction(
    orderId: string,
    user: AuthUser,
    mode: 'lead' | 'participant' = 'lead',
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');
    if (order.fulfillmentMode !== OrderFulfillmentMode.ON_SITE) {
      throw new BadRequestException('Bu buyurtma joyida yuvish emas');
    }

    if (!order.onSiteWasherId || order.onSiteWasherId === user.userId) {
      return order;
    }

    if (mode === 'participant') {
      const viaJoin = await this.itemWasherRepo
        .createQueryBuilder('w')
        .innerJoin('w.orderItem', 'item')
        .where('w.companyId = :companyId', { companyId })
        .andWhere('w.workerId = :workerId', { workerId: user.userId })
        .andWhere('w.approved = true')
        .andWhere('item.orderId = :orderId', { orderId })
        .getExists();
      if (viaJoin) return order;
    }

    throw new ForbiddenException('Bu vazifa sizga tayinlanmagan');
  }

  private async assertOnSiteWasherManager(orderId: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');
    if (order.fulfillmentMode !== OrderFulfillmentMode.ON_SITE) {
      throw new BadRequestException('Bu buyurtma joyida yuvish emas');
    }
    if (order.status !== OrderLifecycleStatus.WASHING) {
      throw new BadRequestException(
        'Yuvuvchilarni faqat ish jarayonida boshqarish mumkin',
      );
    }

    const items = await this.itemRepo.find({
      where: {
        orderId,
        companyId,
        itemStatus: OrderLifecycleStatus.WASHING,
      },
    });
    if (!items.length) {
      throw new BadRequestException('Yuvilayotgan buyum topilmadi');
    }

    if (user.role === UserRole.COMPANY_ADMIN) {
      return { order, companyId, items };
    }
    if (
      user.role === UserRole.ON_SITE_WASHER &&
      order.onSiteWasherId === user.userId
    ) {
      return { order, companyId, items };
    }

    throw new ForbiddenException(
      'Faqat asosiy joyida yuvuvchi yoki admin yuvuvchilarni boshqara oladi',
    );
  }

  private normalizeOnSiteStage(
    stage?: string,
  ): 'pool' | 'assigned' | 'en_route' | 'working' | 'done' {
    if (
      stage === 'assigned' ||
      stage === 'en_route' ||
      stage === 'working' ||
      stage === 'done'
    ) {
      return stage;
    }
    return 'pool';
  }

  private applyOnSiteTasksStageFilter(
    qb: SelectQueryBuilder<Order>,
    userId: string,
    stage: 'pool' | 'assigned' | 'en_route' | 'working' | 'done',
  ): void {
    qb.andWhere('order.fulfillmentMode = :onSiteMode', {
      onSiteMode: OrderFulfillmentMode.ON_SITE,
    });

    if (stage === 'done') {
      qb.andWhere('order.onSiteWasherId = :washerId', {
        washerId: userId,
      }).andWhere('order.status = :status', {
        status: OrderLifecycleStatus.COMPLETED,
      });
      return;
    }

    if (stage === 'working') {
      // Barcha kompaniya joyida WASHING buyurtmalari — boshqalar qo'shilishi uchun
      qb.andWhere('order.status = :status', {
        status: OrderLifecycleStatus.WASHING,
      });
      return;
    }

    if (stage === 'en_route') {
      qb.andWhere('order.onSiteWasherId = :washerId', {
        washerId: userId,
      }).andWhere('order.status = :status', {
        status: OrderLifecycleStatus.IN_TRANSIT,
      });
      return;
    }

    qb.andWhere('order.status = :status', {
      status: OrderLifecycleStatus.PENDING,
    });
    if (stage === 'pool') {
      qb.andWhere('order.onSiteWasherId IS NULL');
    } else {
      qb.andWhere('order.onSiteWasherId = :washerId', { washerId: userId });
    }
  }

  private countOnSiteTasks(
    userId: string,
    stage: 'pool' | 'assigned' | 'en_route' | 'working' | 'done',
  ): Promise<number> {
    const companyId = this.tenantService.requireCompanyId();
    const qb = this.orderRepo
      .createQueryBuilder('order')
      .where('order.companyId = :companyId', { companyId });
    this.applyOnSiteTasksStageFilter(qb, userId, stage);
    return qb.getCount();
  }

  /**
   * Buyurtmalar ro‘yxati / detail: maydon rollari faqat o‘z bajarish turini ko‘radi.
   * on_site_washer → joyida; driver/washer/packager → sex;
   * operator/admin/cashier → hammasi (query filtri ixtiyoriy).
   */
  private resolveOrdersFulfillmentFilter(
    requested?: OrderFulfillmentMode,
  ): OrderFulfillmentMode | undefined {
    const role = TenantContext.getRole();
    if (role === UserRole.ON_SITE_WASHER) {
      return OrderFulfillmentMode.ON_SITE;
    }
    if (
      role === UserRole.DRIVER ||
      role === UserRole.WASHER ||
      role === UserRole.PACKAGER
    ) {
      return OrderFulfillmentMode.WORKSHOP;
    }
    return requested;
  }

  private assertOrderFulfillmentVisible(order: Order): void {
    const forced = this.resolveOrdersFulfillmentFilter();
    if (forced && order.fulfillmentMode !== forced) {
      throw new ForbiddenException("Bu buyurtmani ko‘rishga ruxsat yo‘q");
    }
  }

  private async getOrderForDriverAction(
    orderId: string,
    user: AuthUser,
    phase: 'pickup' | 'delivery',
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');

    if (order.fulfillmentMode === OrderFulfillmentMode.ON_SITE) {
      throw new BadRequestException(
        'Bu buyurtma joyida yuvish — haydovchi amallari qo‘llanmaydi',
      );
    }

    if (phase === 'pickup') {
      if (order.driverId && order.driverId !== user.userId) {
        throw new ForbiddenException('Bu vazifa sizga tayinlanmagan');
      }
    } else if (
      order.deliveryDriverId &&
      order.deliveryDriverId !== user.userId
    ) {
      throw new ForbiddenException('Bu yetkazish vazifasi sizga tayinlanmagan');
    }

    return order;
  }

  private async recalculateOrderTotal(orderId: string) {
    const order = await this.orderRepo.findOne({
      where: { id: orderId },
      relations: ['items', 'items.service'],
    });
    if (!order) return;

    let subtotal = 0;
    for (const item of order.items) {
      const service = item.service;
      if (!service) continue;
      subtotal += computeItemLineTotal(
        item,
        service,
        order.servicePriceOverrides,
        item.serviceId,
      );
    }

    order.subtotalAmount = subtotal.toFixed(2);
    order.totalAmount = applyOrderDiscountFromOrder(subtotal, order).toFixed(2);
    await this.orderRepo.save(order);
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

  async updateItemStatus(
    itemId: string,
    dto: UpdateItemStatusDto,
    user: AuthUser,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const item = await this.itemRepo.findOne({
      where: { id: itemId, companyId },
      relations: ['order'],
    });
    if (!item) {
      throw new NotFoundException('Buyum topilmadi');
    }

    const isRewash =
      (item.itemStatus === OrderLifecycleStatus.PACKAGED ||
        item.itemStatus === OrderLifecycleStatus.WASHED) &&
      (dto.status === OrderLifecycleStatus.WASHING ||
        dto.status === OrderLifecycleStatus.QUEUED);

    this.lifecycleService.assertTransition(
      item.itemStatus,
      dto.status,
      isRewash,
    );
    this.lifecycleService.assertRoleCanTransition(user.role, dto.status);
    this.assertDriverAssignment(item.order, item.itemStatus, dto.status, user);

    // Qayta yuvishda: avval o'sha buyumni yuvgan yuvuvchi(lar)ni bildirishnoma
    // uchun o'chirilishdan oldin saqlab qolamiz.
    let rewashWasherIds: string[] = [];
    if (isRewash) {
      const activeWashers = await this.itemWasherRepo.find({
        where: { orderItemId: item.id, companyId, approved: true },
        select: ['workerId'],
      });
      rewashWasherIds = activeWashers.map((w) => w.workerId);

      item.isRewash = true;
      item.kpiCounted = false;
      item.workerId = null;
      item.packagerId = null;
      clearItemStageLocations(item);
      item.rewashRequestedById = user.userId;
      item.rewashRequestedByRole = user.role;
      // Qayta yuvish sababi — intake NUQSON (defectNote) dan alohida maydonda.
      item.rewashReason = dto.rewashReason?.trim() || null;
      item.rewashCategory = dto.rewashCategory ?? RewashCategory.OTHER;
      item.rewashExtraCategories = dto.rewashExtraCategories ?? [];
      if (
        item.rewashCategory === RewashCategory.OTHER &&
        !item.rewashReason
      ) {
        throw new BadRequestException(
          '«Boshqa» kategoriyasi uchun izoh majburiy',
        );
      }
      item.rewashPhotos = dto.rewashPhotos ?? [];
    }

    if (
      dto.status === OrderLifecycleStatus.WASHING &&
      user.role === UserRole.WASHER
    ) {
      item.workerId = user.userId;
      if (!item.isRewash) {
        item.kpiCounted = true;
      }
    }

    if (
      dto.status === OrderLifecycleStatus.WASHED &&
      user.role === UserRole.WASHER
    ) {
      const isActiveWasher = await this.itemWasherRepo.exists({
        where: {
          orderItemId: item.id,
          workerId: user.userId,
          approved: true,
          companyId,
        },
      });
      if (!isActiveWasher) {
        throw new ForbiddenException(
          'Bu buyumni faqat unga biriktirilgan (tasdiqlangan) yuvuvchi yakunlay oladi',
        );
      }
    }

    if (
      dto.status === OrderLifecycleStatus.PACKAGING &&
      user.role === UserRole.PACKAGER
    ) {
      item.packagerId = user.userId;
    }

    if (
      dto.status === OrderLifecycleStatus.PACKAGED &&
      user.role === UserRole.PACKAGER
    ) {
      const isActivePackager = await this.itemPackagerRepo.exists({
        where: {
          orderItemId: item.id,
          workerId: user.userId,
          approved: true,
          companyId,
        },
      });
      if (!isActivePackager) {
        throw new ForbiddenException(
          'Bu buyumni faqat unga biriktirilgan (tasdiqlangan) qadoqlovchi yakunlay oladi',
        );
      }
      item.rackNumber = dto.rackNumber ?? item.rackNumber;
    }

    if (dto.evidenceUrl) {
      item.evidenceUrl = dto.evidenceUrl;
      item.evidenceNote = dto.evidenceNote ?? null;
    }

    if (dto.status === OrderLifecycleStatus.WASHED) {
      if (dto.dryingLocation !== undefined) {
        item.dryingLocation = dto.dryingLocation ?? null;
      }
      item.washedAt = new Date();
      // Yuvish yakunlandi — qayta yuvilgan bo'lsa ham KPI'ga qaytadi.
      item.kpiCounted = true;
    }
    if (dto.status === OrderLifecycleStatus.PACKAGED) {
      item.packagedAt = new Date();
    }

    const fromStatus = item.itemStatus;
    applyItemStageTimestamps(item, dto.status);
    item.itemStatus = dto.status;
    const restartWash =
      dto.status === OrderLifecycleStatus.WASHING &&
      user.role === UserRole.WASHER;
    const restartPackaging =
      dto.status === OrderLifecycleStatus.PACKAGING &&
      user.role === UserRole.PACKAGER;
    await this.dataSource.transaction(async (manager) => {
      await manager.save(item);
      if (isRewash) {
        // Qayta yuvishga qaytdi — bajarilgan ish yozuvlarini RETURNED ga o'tkazamiz
        // (o'chirmasdan): ish "Bajarilgan"da qoladi, KPI'ga hisoblanmaydi.
        await this.markWorkCompletionsReturned(
          manager,
          item.id,
          companyId,
          user.role,
          user.userId,
          item.rewashReason,
          item.rewashCategory,
          item.rewashExtraCategories ?? [],
        );
        // Qayta yuvishda eski yuvuvchilar va qadoqlovchilar KPI kreditini yo'qotadi
        await manager.delete(OrderItemWasher, { orderItemId: item.id });
        await manager.delete(OrderItemPackager, { orderItemId: item.id });
      }
      // Yuvish/qadoqlash yakunlanganda — bajarilgan ish jurnaliga COUNTED yozuv.
      if (dto.status === OrderLifecycleStatus.WASHED) {
        await this.recordWorkCompletions(manager, item, WorkLogRole.WASHER);
      }
      if (dto.status === OrderLifecycleStatus.PACKAGED) {
        await this.recordWorkCompletions(manager, item, WorkLogRole.PACKAGER);
      }
      if (restartWash) {
        const already = await manager.findOne(OrderItemWasher, {
          where: { orderItemId: item.id, workerId: user.userId },
        });
        if (!already) {
          // Qayta boshlagan yuvuvchi yangi asosiy yuvuvchi bo'ladi
          await manager.save(
            manager.create(OrderItemWasher, {
              companyId,
              orderItemId: item.id,
              workerId: user.userId,
              isLead: true,
              approved: true,
              share: '1',
            }),
          );
        }
        await this.recomputeWasherShares(item.id, manager);
      }
      if (restartPackaging) {
        const already = await manager.findOne(OrderItemPackager, {
          where: { orderItemId: item.id, workerId: user.userId },
        });
        if (!already) {
          await manager.save(
            manager.create(OrderItemPackager, {
              companyId,
              orderItemId: item.id,
              workerId: user.userId,
              isLead: true,
              approved: true,
              share: '1',
            }),
          );
        }
        await this.recomputePackagerShares(item.id, manager);
      }
    });

    await this.activityLogService.log({
      orderId: item.orderId,
      activityType: OrderActivityType.ITEM_STATUS_CHANGED,
      orderItemId: item.id,
      shortId: item.shortId,
      fromStatus,
      toStatus: dto.status,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        rackNumber: dto.rackNumber ?? item.rackNumber,
        evidenceUrl: dto.evidenceUrl ?? null,
        evidenceNote: dto.evidenceNote ?? null,
        isRewash,
        washerIds: isRewash ? rewashWasherIds : undefined,
        // Quritish: qayerga qo'yildi va qachondan hisoblanadi. Bildirishnoma
        // shu ikkisidan «qachon qadoqlashga tayyor bo'ladi»ni chiqaradi.
        dryingLocation: item.dryingLocation ?? null,
        washedAt: item.washedAt ? item.washedAt.toISOString() : null,
      },
    });

    await this.syncOrderStatus(item.orderId, user);
    return item;
  }

  async lookupAndUpdateByShortId(
    shortId: string,
    dto: UpdateItemStatusDto,
    user: AuthUser,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const item = await this.itemRepo.findOne({
      where: { companyId, shortId },
    });
    if (!item) {
      throw new NotFoundException('Buyum topilmadi');
    }
    return this.updateItemStatus(item.id, dto, user);
  }

  /**
   * Tanlangan buyumlarni yangi bog'langan sub-buyurtmaga ko'chiradi.
   * Chegirma ulushga mutanosib bo'linib, ota-buyurtmadan ayiriladi.
   * Buyum holatlari va summalar CHAQIRUVCHIDA (recalculateOrderTotal/syncOrderStatus)
   * moslanadi — bu metod faqat sub-buyurtma yaratish + buyumlarni ko'chirish
   * tranzaksiyasini bajaradi va yangi sub-buyurtmani qaytaradi.
   */
  private async splitItemsIntoSubOrder(
    order: Order,
    splitItems: OrderItem[],
  ): Promise<Order> {
    const companyId = this.tenantService.requireCompanyId();

    // Chegirmani ulushga mutanosib bo'lish uchun ajratilayotgan buyumlarning
    // subtotal ulushini hisoblaymiz.
    const lineTotalOf = (item: OrderItem) => {
      const service = item.service;
      if (!service) return 0;
      return computeItemLineTotal(
        item,
        service,
        order.servicePriceOverrides,
        item.serviceId,
      );
    };
    const splitSubtotal = splitItems.reduce((s, i) => s + lineTotalOf(i), 0);
    const parentSubtotal = order.items.reduce((s, i) => s + lineTotalOf(i), 0);
    const ratio = parentSubtotal > 0 ? splitSubtotal / parentSubtotal : 0;

    // Sobit (fixed) chegirma ulushga mutanosib bo'linadi; foizli chegirma
    // ikkala buyurtmada bir xil qoladi (o'z-o'zidan mutanosib).
    const parentFixedDiscount = Number(order.discountValue) || 0;
    const subFixedDiscount =
      order.discountType === OrderDiscountType.AMOUNT
        ? Number((parentFixedDiscount * ratio).toFixed(2))
        : 0;

    const subOrderNumber =
      await this.orderNumberService.getNextOrderNumber(companyId);

    return this.dataSource.transaction(async (manager) => {
      const subOrder = manager.create(Order, {
        companyId,
        orderNumber: subOrderNumber,
        customerId: order.customerId,
        operatorId: order.operatorId,
        driverId: order.driverId,
        deliveryDriverId: order.deliveryDriverId,
        pickupMode: order.pickupMode,
        deliveryMode: order.deliveryMode,
        orderType: order.orderType,
        isUrgent: order.isUrgent,
        urgentReason: order.urgentReason,
        urgentMarkedAt: order.urgentMarkedAt,
        urgentMarkedById: order.urgentMarkedById,
        promisedAt: order.promisedAt,
        promiseManual: order.promiseManual,
        parentOrderId: order.id,
        // Status buyum holatlaridan syncOrderStatus orqali aniqlanadi.
        status: OrderLifecycleStatus.PACKAGED,
        subtotalAmount: '0.00',
        totalAmount: '0.00',
        paidAmount: '0.00',
        discountType: order.discountType,
        discountPercent: order.discountPercent,
        discountValue: subFixedDiscount.toFixed(2),
        servicePriceOverrides: order.servicePriceOverrides,
        notes: `Asosiy buyurtma #${order.orderNumber} dan ajratilgan`,
      });

      const saved = await manager.save(Order, subOrder);

      await manager.update(
        OrderItem,
        { id: In(splitItems.map((i) => i.id)) },
        { orderId: saved.id },
      );

      // Ota-buyurtmada sobit chegirmaning qolgan ulushi saqlanadi.
      if (order.discountType === OrderDiscountType.AMOUNT) {
        order.discountValue = Math.max(
          parentFixedDiscount - subFixedDiscount,
          0,
        ).toFixed(2);
        await manager.save(Order, order);
      }

      return saved;
    });
  }

  async splitOrder(id: string, dto: SplitOrderDto, user?: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.orderRepo.findOne({
      where: { id, companyId },
      relations: ['items', 'items.service', 'customer'],
    });
    if (!order) {
      throw new NotFoundException('Buyurtma topilmadi');
    }

    // Ajratish faqat yetkazishga tayyor (qadoqlangan / skladdagi / rejalashtirilgan)
    // buyumlar uchun mumkin. Hali jarayondagi buyumni ajratib bo'lmaydi.
    const DELIVERABLE = new Set<OrderLifecycleStatus>([
      OrderLifecycleStatus.PACKAGED,
      OrderLifecycleStatus.IN_STORAGE,
      OrderLifecycleStatus.READY_FOR_DELIVERY,
    ]);

    const readyItems = order.items.filter((item) =>
      dto.readyItemIds.includes(item.id),
    );

    if (!readyItems.length) {
      throw new BadRequestException('Ajratish uchun buyumlar tanlanmagan');
    }

    if (readyItems.some((item) => !DELIVERABLE.has(item.itemStatus))) {
      throw new BadRequestException(
        'Faqat qadoqlangan (yetkazishga tayyor) buyumlarni ajratish mumkin',
      );
    }

    const notReadyItems = order.items.filter(
      (item) => !dto.readyItemIds.includes(item.id),
    );

    if (!notReadyItems.length) {
      throw new BadRequestException(
        "Barcha buyumlarni ajratib bo'lmaydi — asosiy buyurtmada kamida bitta buyum qolishi kerak",
      );
    }

    const savedSubOrder = await this.splitItemsIntoSubOrder(order, readyItems);

    // Ikkala buyurtma summasini buyumlardan qayta hisoblaymiz (chegirma bilan)
    // va statuslarini buyum holatlariga moslaymiz.
    await this.recalculateOrderTotal(order.id);
    await this.recalculateOrderTotal(savedSubOrder.id);
    await this.syncOrderStatus(order.id, user);
    await this.syncOrderStatus(savedSubOrder.id, user);

    await this.activityLogService.log({
      orderId: order.id,
      activityType: OrderActivityType.ORDER_SPLIT,
      performedById: user?.userId ?? null,
      performedByRole: user?.role ?? null,
      metadata: {
        subOrderId: savedSubOrder.id,
        subOrderNumber: savedSubOrder.orderNumber,
        itemCount: readyItems.length,
      },
    });

    return {
      originalOrder: await this.findOne(order.id),
      subOrder: await this.findOne(savedSubOrder.id),
    };
  }

  private async findUserSummary(userId: string) {
    const companyId = this.tenantService.requireCompanyId();
    const user = await this.userRepo.findOne({
      where: { id: userId, companyId },
      select: ['id', 'fullName'],
    });
    return user;
  }

  private assertDriverAssignment(
    order: Order,
    current: OrderLifecycleStatus,
    next: OrderLifecycleStatus,
    user: AuthUser,
  ) {
    if (user.role !== UserRole.DRIVER) return;

    const pickupFlow = [
      OrderLifecycleStatus.PENDING,
      OrderLifecycleStatus.IN_TRANSIT,
      OrderLifecycleStatus.QUEUED,
    ];
    const deliveryFlow = [
      OrderLifecycleStatus.READY_FOR_DELIVERY,
      OrderLifecycleStatus.OUT_FOR_DELIVERY,
      OrderLifecycleStatus.COMPLETED,
    ];

    if (pickupFlow.includes(current) || pickupFlow.includes(next)) {
      if (order.driverId !== user.userId) {
        throw new ForbiddenException(
          'Bu olib kelish vazifasi sizga tayinlanmagan',
        );
      }
    }

    if (deliveryFlow.includes(current) || deliveryFlow.includes(next)) {
      if (!order.deliveryDriverId) return;
      if (order.deliveryDriverId !== user.userId) {
        throw new ForbiddenException(
          'Bu yetkazish vazifasi sizga tayinlanmagan',
        );
      }
    }
  }

  /**
   * Buyurtmaning umumiy holatini buyumlardan qayta hisoblaydi.
   *
   * Holat o'zgarsa TARIXGA yoziladi: ilgari bu jimgina sodir bo'lardi va
   * «buyurtma qachon yuvishga o'tdi / qachon tayyor bo'ldi» degan savolga
   * jurnalda javob yo'q edi.
   */
  private async syncOrderStatus(orderId: string, user?: AuthUser) {
    const order = await this.orderRepo.findOne({
      where: { id: orderId },
      relations: ['items'],
    });
    if (!order?.items.length) return;

    // Bekor qilingan buyurtma terminal — qayta hisoblanmaydi.
    if (order.status === OrderLifecycleStatus.CANCELLED) return;

    const previousStatus = order.status;
    const persist = async () => {
      await this.orderRepo.save(order);
      if (order.status === previousStatus) return;
      await this.activityLogService.log({
        orderId: order.id,
        activityType: OrderActivityType.ORDER_STATUS_CHANGED,
        fromStatus: previousStatus,
        toStatus: order.status,
        performedById: user?.userId ?? null,
        performedByRole: user?.role ?? null,
        metadata: { itemCount: order.items.length },
      });
    };

    const statuses = order.items.map((i) => i.itemStatus);
    const allDelivered = statuses.every(
      (s) => s === OrderLifecycleStatus.COMPLETED,
    );

    if (allDelivered) {
      // Joyida qayta tashrif: buyumlar hali COMPLETED, lekin tashrif ochiq —
      // avtomatik yakunlamaslik.
      if (
        order.fulfillmentMode === OrderFulfillmentMode.ON_SITE &&
        order.intakeReason === OrderIntakeReason.REWORK &&
        order.status !== OrderLifecycleStatus.COMPLETED &&
        order.status !== OrderLifecycleStatus.WASHING
      ) {
        return;
      }
      order.status = OrderLifecycleStatus.COMPLETED;
      order.completedAt ??= new Date();
      order.deliveredAt ??= order.completedAt;
      await persist();
      return;
    }

    // Hold holatlari chiziqli oqimda emas — alohida hal qilinadi.
    // Sexga qabul kutilayotgan bo'lsa (PENDING_INTAKE) eng yuqori ustuvorlik.
    if (statuses.some((s) => s === OrderLifecycleStatus.PENDING_INTAKE)) {
      order.status = OrderLifecycleStatus.PENDING_INTAKE;
      await persist();
      return;
    }
    // Qadoqlovchi tasdig'i kutilayotgan bo'lsa (PENDING_STORAGE) yuqori ustuvorlik.
    if (statuses.some((s) => s === OrderLifecycleStatus.PENDING_STORAGE)) {
      order.status = OrderLifecycleStatus.PENDING_STORAGE;
      await persist();
      return;
    }
    if (statuses.every((s) => s === OrderLifecycleStatus.IN_STORAGE)) {
      order.status = OrderLifecycleStatus.IN_STORAGE;
      await persist();
      return;
    }

    const indices = statuses
      .map((s) => ORDER_STATUS_FLOW.indexOf(s))
      .filter((i) => i !== -1);

    if (indices.length === 0) return;

    const minIndex = Math.min(...indices);
    order.status = ORDER_STATUS_FLOW[minIndex] ?? order.status;
    await persist();
  }

  private normalizeDriverTaskQuery(query: DriverTasksQueryDto): {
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

  private normalizePickupStage(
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

  private normalizeDeliveryStage(
    stage?: string,
  ): 'pool' | 'assigned' | 'en_route' | 'delivered' {
    if (stage === 'delivering' || stage === 'en_route') return 'en_route';
    if (stage === 'assigned') return 'assigned';
    if (stage === 'delivered') return 'delivered';
    if (stage === 'scheduled') return 'pool';
    return 'pool';
  }

  private applyDriverTasksPhaseFilter(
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

  private countDriverTasks(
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
