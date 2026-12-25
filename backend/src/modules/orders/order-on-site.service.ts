import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, DataSource, In, IsNull, Repository } from 'typeorm';
import {
  OrderActivityType,
  OrderFulfillmentMode,
  OrderIntakeReason,
  OrderLifecycleStatus,
  PaymentType,
  RewashCategory,
  ServiceUnitType,
  UserRole,
  WorkLogRole,
  WorkLogStatus,
} from '../../common/enums';
import { AuthUser } from '../../common/interfaces/auth.interface';
import { TenantService } from '../../common/services/tenant.service';
import { OrderActivityLogService } from '../../common/services/order-activity-log.service';
import { clearItemStageLocations } from '../../common/utils/item-stage-locations.util';
import { catalogUnitPriceField } from '../../common/utils/order-pricing.util';
import { liveOrderItems } from '../../common/utils/order-items.util';
import {
  findOnlinePendingOrderPayment,
  hasSettledAdvance,
  sumSettledAdvanceTotal,
  sumSettledPaidByMethod,
  onlineClickLinkState,
} from '../../common/utils/advance-payment.util';
import { ConfigService } from '@nestjs/config';
import { CompanyClickService } from '../click/company-click.service';
import {
  resolvePagination,
  buildPaginatedResult,
} from '../../common/dto/pagination.dto';
import { resolveDateRange } from '../../common/utils/date-range.util';
import { Order } from '../../entities/order.entity';
import { OrderItem } from '../../entities/order-item.entity';
import { OrderItemWasher } from '../../entities/order-item-washer.entity';
import { OrderItemWorkLog } from '../../entities/order-item-work-log.entity';
import { User } from '../../entities/user.entity';
import { OrderActivityLog } from '../../entities/order-activity-log.entity';
import type { CollectPaymentDto } from '../payments/dto/payment.dto';
import { PaymentsService } from '../payments/payments.service';
import { OrderSupportService } from './order-support.service';
import {
  AssignOnSiteWasherDto,
  RecordPickupItemsDto,
  StartOnSiteWorkDto,
} from './dto/order.dto';
import { DriverTasksQueryDto } from './dto/driver-tasks-query.dto';
import { PayReadinessService } from '../payroll/pay-readiness.service';
import { AttendanceService } from '../attendance/attendance.service';

/**
 * JOYIDA yuvish oqimi (`fulfillment_mode = on_site`).
 *
 * Sex oqimidan ATAYLAB ajratilgan: buyum sexga kelmaydi, yuvuvchi mijoz
 * manziliga boradi va ish o'sha yerda boshlanib, o'sha yerda tugaydi.
 * Bosqichlar ham boshqacha (qabul/qadoqlash/ombor yo'q), shuning uchun bu
 * kodni sex kodi bilan bir joyda saqlash ikkalasini ham chalkashtirardi.
 *
 * Ulashiladigan hisob-kitob (summa, holat, jamoa ulushlari) — `support`da.
 */
@Injectable()
export class OrderOnSiteService {
  constructor(
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(OrderItem)
    private readonly itemRepo: Repository<OrderItem>,
    @InjectRepository(OrderItemWasher)
    private readonly itemWasherRepo: Repository<OrderItemWasher>,
    @InjectRepository(OrderItemWorkLog)
    private readonly workLogRepo: Repository<OrderItemWorkLog>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly tenantService: TenantService,
    private readonly activityLogService: OrderActivityLogService,
    private readonly paymentsService: PaymentsService,
    private readonly dataSource: DataSource,
    private readonly support: OrderSupportService,
    private readonly companyClick: CompanyClickService,
    private readonly config: ConfigService,
    // Ishga qo'yish/tayinlashda ish haqi tayyorligi (`company-readiness.ts`).
    private readonly payReadiness: PayReadinessService,
    private readonly attendance: AttendanceService,
  ) {}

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
      await this.payReadiness.assertCanWork(
        companyId,
        [washer.id],
        user?.userId ?? null,
      );
    }

    const previousId = order.onSiteWasherId;
    const previous = previousId
      ? await this.support.findUserSummary(previousId)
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
      ? await this.support.findUserSummary(dto.onSiteWasherId)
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

    return this.support.findOne(id);
  }

  /** Onlayn Click PENDING uchun havola — modal yopilsa ham qayta chiqsin. */
  private async clickPaymentUrlBuilder(): Promise<
    (paymentId: string, amount: string | number, orderId: string) => string | null
  > {
    const companyId = this.tenantService.requireCompanyId();
    const cfg = await this.companyClick.getConfigForCompany(companyId);
    const frontendUrl =
      this.config.get<string>('FRONTEND_URL')?.trim().replace(/\/+$/, '') ||
      null;
    return (paymentId, amount, orderId) => {
      const returnUrl = frontendUrl
        ? `${frontendUrl}/orders/${orderId}?clickPaid=1`
        : null;
      return this.companyClick.buildPaymentUrl({
        cfg,
        paymentId,
        amount,
        returnUrl,
      });
    };
  }

  private mapPendingOnlinePayment(
    payments: Parameters<typeof findOnlinePendingOrderPayment>[0],
    orderId: string,
    buildUrl: (
      paymentId: string,
      amount: string | number,
      orderId: string,
    ) => string | null,
  ) {
    const row = findOnlinePendingOrderPayment(payments);
    if (!row) return null;
    return {
      id: row.id,
      amount: String(row.amount),
      paymentUrl: buildUrl(row.id, row.amount, orderId),
      createdAt: row.createdAt
        ? new Date(row.createdAt).toISOString()
        : null,
      ...onlineClickLinkState(row),
    };
  }

  async findMyOnSiteTasks(user: AuthUser, query: DriverTasksQueryDto) {
    if (user.role !== UserRole.ON_SITE_WASHER) {
      throw new ForbiddenException("Bu ro'yxat faqat joyida yuvuvchilar uchun");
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

    this.support.applyOnSiteTasksStageFilter(qb, user.userId, stage);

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
    } else {
      // JOYIDA YUVISHNING NAVBATI — TASHRIF JADVALI.
      //
      // Sexdagi `queueRank` (shoshilinch → tezkor → standart) bu yerda
      // ishlamaydi: joyida yuvishda na tur, na shoshilinch bor. Ilgari
      // shu funksiya chaqirilardi va u hech narsani ajratmagach, ro'yxat
      // amalda `pickupScheduledAt` (joyida yuvishda HAR DOIM bo'sh) dan
      // keyin `createdAt` ga tushib qolardi — ya'ni yuvuvchi tashrif
      // vaqtiga qaramay, buyurtma yozilgan tartibda ko'rardi.
      //
      // Endi tartib mijozga aytilgan vaqt bo'yicha: eng yaqin tashrif
      // tepada. Vaqti belgilanmaganlar oxirida — ular hali kelishilmagan.
      qb.orderBy('order.onSiteScheduledAt', 'ASC', 'NULLS LAST')
        .addOrderBy('order.pickupScheduledAt', 'ASC', 'NULLS LAST')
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

    const buildClickUrl = await this.clickPaymentUrlBuilder();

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
          // Tur ham, shoshilinch ham ATAYLAB yuborilmaydi: joyida yuvishda
          // ikkalasi ham yo'q (navbat emas — tashrif jadvali).
          promisedAt: order.promisedAt,
          // Yuvuvchi yetib kelgan vaqt: shu to'lgach «tashrif vaqti o'tgan»
          // belgisi so'nadi — tashrif bo'lib bo'lgan.
          pickedUpAt: order.pickedUpAt,
          phase: 'on_site' as const,
          fulfillmentMode: order.fulfillmentMode,
          notes: order.notes,
          driverNote: order.driverNote,
          onSiteNote: order.onSiteNote,
          expectedItems: order.expectedItems,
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
          // Qayta tashrif: buyumlar hali tanlanmagan (yuvuvchi joyida
          // belgilaydi). Sanoq TIRIK buyumlar bo'yicha — bitta bekor
          // qilingan buyum «hammasi yakunlangan» shartini buzib, qayta
          // tashrif oynasini jimgina yopib qo'yardi.
          rewashVisitPendingSelection: (() => {
            const live = liveOrderItems(order.items);
            return (
              order.intakeReason === OrderIntakeReason.REWORK &&
              live.length > 0 &&
              live.every(
                (i) => i.itemStatus === OrderLifecycleStatus.COMPLETED,
              ) &&
              !live.some((i) => i.isRewash)
            );
          })(),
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
          hasAdvance: hasSettledAdvance(order.payments ?? []),
          advanceTotal: sumSettledAdvanceTotal(order.payments ?? []),
          ...(() => {
            const by = sumSettledPaidByMethod(order.payments ?? []);
            return {
              paidCashAmount: by.cash,
              paidClickAmount: by.click,
            };
          })(),
          pendingOnlinePayment: this.mapPendingOnlinePayment(
            order.payments ?? [],
            order.id,
            buildClickUrl,
          ),
          customer: order.customer
            ? {
                id: order.customer.id,
                fullName: order.customer.fullName,
                phoneNumber: order.customer.phoneNumber,
                address: order.customer.address,
                locationLat: order.customer.locationLat,
                locationLng: order.customer.locationLng,
                locationSource: order.customer.locationSource ?? null,
                locationApprox:
                  order.customer.locationLat != null &&
                  order.customer.locationSource === 'search',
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
                isMyPending: itemPending.some(
                  (w) => w.workerId === user.userId,
                ),
                isLead: itemLead === user.userId,
                defectPhotos: item.defectPhotos ?? [],
                defectNote: item.defectNote ?? null,
                service: item.service
                  ? {
                      id: item.service.id,
                      name: item.service.name,
                      unitType: item.service.unitType,
                      // Joyida narxi — mijoz xom sex narxini ko'rmasin.
                      pricePerUnit: catalogUnitPriceField(
                        item.service,
                        order,
                      ),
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
    if (order.onSiteWasherId === user.userId)
      return this.support.findOne(orderId);
    // Davomat: kelmasdan ishni O'ZI boshlay olmaydi (korxona yoqqan bo'lsa).
    await this.attendance.assertCanStartWork(companyId, user.userId);
    await this.payReadiness.assertCanWork(
      companyId,
      [user.userId],
      user.userId,
    );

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
      if (fresh?.onSiteWasherId === user.userId)
        return this.support.findOne(orderId);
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

    return this.support.findOne(orderId);
  }

  async confirmOnSiteEnRoute(orderId: string, user: AuthUser) {
    const order = await this.support.getOrderForOnSiteAction(orderId, user);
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

    return this.support.findOne(orderId);
  }

  /** Joyida yuvuvchi xato egallagan buyurtmani qaytaradi (hali yo‘lda emas). */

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

    const previous = await this.support.findUserSummary(user.userId);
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
    return this.support.findOne(orderId);
  }

  /** «Yo‘lda»ni bekor — ish hali boshlanmagan va buyum yozilmagan bo‘lsa. */

  /** «Yo‘lda»ni bekor — ish hali boshlanmagan va buyum yozilmagan bo‘lsa. */
  async undoOnSiteEnRoute(orderId: string, user: AuthUser) {
    const order = await this.support.getOrderForOnSiteLeadAction(orderId, user);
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
    return this.support.findOne(orderId);
  }

  /**
   * Joyida buyumlarni saqlash (1-qadam) — buyurtma Yo‘lda qoladi, ish boshlanmaydi.
   */

  /**
   * Joyida buyumlarni saqlash (1-qadam) — buyurtma Yo‘lda qoladi, ish boshlanmaydi.
   */
  async recordOnSiteItems(
    orderId: string,
    dto: RecordPickupItemsDto,
    user: AuthUser,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.support.getOrderForOnSiteLeadAction(orderId, user);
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
      liveOrderItems(existing).some(
        (i) =>
          i.itemStatus !== OrderLifecycleStatus.IN_TRANSIT &&
          i.itemStatus !== OrderLifecycleStatus.PENDING,
      )
    ) {
      throw new BadRequestException(
        'Buyumlar allaqachon ishga tushgan — tahrirlash o‘rniga yangi buyum qo‘shing',
      );
    }
    const fullOrder = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
    });
    if (!fullOrder) throw new NotFoundException('Buyurtma topilmadi');

    const newItems = await this.support.createItemsFromPickupLines(
      fullOrder,
      dto.lines,
      0,
      OrderLifecycleStatus.IN_TRANSIT,
    );

    // Eski buyumlarni almashtirish — atomar (yuqoridagi izohga qarang).
    await this.dataSource.transaction(async (manager) => {
      if (existing.length) {
        await manager.remove(existing);
      }
      await manager.save(newItems);
      await this.support.recalculateOrderTotal(orderId, manager);

      await this.activityLogService.log(
        {
          orderId,
          activityType: OrderActivityType.ORDER_ITEMS_ADDED,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: {
            fulfillmentMode: OrderFulfillmentMode.ON_SITE,
            itemCount: newItems.length,
            draft: true,
          },
        },
        manager,
      );
    });

    return this.support.findOne(orderId);
  }

  /**
   * Ish jarayonida yangi buyum qo‘shish — mavjud jamoa yangi qatorlarga ham o‘tadi.
   */

  /**
   * Ish jarayonida yangi buyum qo‘shish — mavjud jamoa yangi qatorlarga ham o‘tadi.
   */
  async addOnSiteItems(
    orderId: string,
    dto: RecordPickupItemsDto,
    user: AuthUser,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.support.getOrderForOnSiteLeadAction(orderId, user);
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
    // Yangi xizmat jamoaning HAR biri uchun tarifli bo'lsin — yangi buyumga
    // ham o'sha yuvuvchilar yoziladi.
    const teamRows = washing.length
      ? await this.itemWasherRepo.find({
          where: {
            orderItemId: In(washing.map((i) => i.id)),
            companyId,
            approved: true,
          },
          select: ['workerId'],
        })
      : [];
    await this.payReadiness.assertCanWork(
      companyId,
      [order.onSiteWasherId, ...teamRows.map((r) => r.workerId)],
      user.userId,
      {
        role: WorkLogRole.ON_SITE_WASHER,
        serviceIds: dto.lines.map((l) => l.serviceId),
      },
    );

    const fullOrder = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
    });
    if (!fullOrder) throw new NotFoundException('Buyurtma topilmadi');

    const newItems = await this.support.createItemsFromPickupLines(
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
      await this.support.recalculateOrderTotal(orderId, manager);
      await this.activityLogService.log(
        {
          orderId,
          activityType: OrderActivityType.ORDER_ITEMS_ADDED,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: {
            fulfillmentMode: OrderFulfillmentMode.ON_SITE,
            itemCount: newItems.length,
            appended: true,
          },
        },
        manager,
      );
    });

    return this.support.findOne(orderId);
  }

  /**
   * Joyida yetib kelish: Yo‘lda → WASHING. Buyum shart emas — ular joyida qo‘shiladi.
   * Eski mijoz: lines bilan chaqirilsa, qatorlardan buyum yaratiladi.
   */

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
    const order = await this.support.getOrderForOnSiteLeadAction(orderId, user);

    if (order.status !== OrderLifecycleStatus.IN_TRANSIT) {
      throw new BadRequestException("Avval yo'lga chiqishni tasdiqlang");
    }

    const existingEarly = await this.itemRepo.find({
      where: { orderId, companyId },
    });
    const rewashOpen = existingEarly.filter(
      (i) => i.isRewash && i.itemStatus !== OrderLifecycleStatus.COMPLETED,
    );
    // Ish haqi tayyorligi ish BOSHLANISHIDA (tarif tugashda muzlatiladi):
    // asosiy yuvuvchi + yordamchilar, kiritilgan va mavjud buyum xizmatlari.
    // Davomat: kelmasdan ishni O'ZI boshlay olmaydi (korxona yoqqan bo'lsa).
    await this.attendance.assertCanStartWork(companyId, user.userId);
    await this.payReadiness.assertCanWork(
      companyId,
      [order.onSiteWasherId ?? user.userId, ...(dto.additionalWasherIds ?? [])],
      user.userId,
      {
        role: WorkLogRole.ON_SITE_WASHER,
        serviceIds: [
          ...(dto.lines ?? []).map((l) => l.serviceId),
          ...liveOrderItems(
            rewashOpen.length > 0 ? rewashOpen : existingEarly,
          ).map((i) => i.serviceId),
        ],
      },
    );
    if (rewashOpen.length > 0) {
      return this.startOnSiteRewashWork(orderId, user);
    }
    // Qayta tashrif: buyum tanlash kerak — bo‘sh start-work bilan ochilmasin.
    // Shart TIRIK buyumlar bo'yicha: bitta bekor qilingan buyum «hammasi
    // yakunlangan» ni buzib, to'siqni jimgina ochib yuborardi (kartadagi
    // `rewashVisitPendingSelection` bilan bir xil qoida).
    const liveEarly = liveOrderItems(existingEarly);
    if (
      order.intakeReason === OrderIntakeReason.REWORK &&
      liveEarly.length > 0 &&
      liveEarly.every((i) => i.itemStatus === OrderLifecycleStatus.COMPLETED)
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
    const fallbackHelpers = await this.support.resolveOnSiteWasherIds(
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
        liveOrderItems(existingEarly).some(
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
            await this.support.applyWasherShares(item.id, dto.shares, manager);
          } else {
            await this.support.recomputeWasherShares(item.id, manager);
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
        const helper = await this.support.findUserSummary(helperId);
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

      return this.support.findOne(orderId);
    }

    const existing = existingEarly;
    if (
      liveOrderItems(existing).some(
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
        const resolved = await this.support.resolveOnSiteWasherIds(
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
        ? await this.support.resolveOnSiteWasherIds(
            (line.additionalWasherIds ?? []).filter((id) => id !== lineLead),
            companyId,
          )
        : fallbackHelpers.filter((id) => id !== lineLead);

      const shares = hasLineTeam ? line.shares : dto.shares;

      const items = await this.support.createItemsFromPickupLines(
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
            await this.support.applyWasherShares(item.id, team.shares, manager);
          } else {
            await this.support.recomputeWasherShares(item.id, manager);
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
      await this.support.recalculateOrderTotal(orderId, manager);

      await this.activityLogService.log(
        {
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
        },
        manager,
      );

      for (const helperId of assignedHelperIds) {
        const helper = await this.support.findUserSummary(helperId);
        await this.activityLogService.log(
          {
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
          },
          manager,
        );
      }
    });

    return this.support.findOne(orderId);
  }

  /**
   * «Yetib keldik»ni bekor — buyum yozilmagan bo‘lsa Yo‘ldaga qaytadi.
   * Qayta yuvish: buyumlar PENDING ga qaytadi.
   */

  /**
   * «Yetib keldik»ni bekor — buyum yozilmagan bo‘lsa Yo‘ldaga qaytadi.
   * Qayta yuvish: buyumlar PENDING ga qaytadi.
   */
  async undoOnSiteStartWork(orderId: string, user: AuthUser) {
    const order = await this.support.getOrderForOnSiteLeadAction(orderId, user);
    if (order.status !== OrderLifecycleStatus.WASHING) {
      throw new BadRequestException('Buyurtma ish jarayonida emas');
    }

    const companyId = this.tenantService.requireCompanyId();
    const items = await this.itemRepo.find({
      where: { orderId, companyId },
    });
    if (
      liveOrderItems(items).some(
        (i) => i.itemStatus !== OrderLifecycleStatus.WASHING,
      )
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
      if (!isRewash) {
        await this.support.recalculateOrderTotal(orderId, manager);
      }

      await this.activityLogService.log(
        {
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
        },
        manager,
      );
    });

    return this.support.findOne(orderId);
  }

  /** Boshqa joyida yuvuvchi ishga qo‘shilish so‘rovi (barcha WASHING buyumlar). */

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
    // Davomat: kelmasdan ishni O'ZI boshlay olmaydi (korxona yoqqan bo'lsa).
    await this.attendance.assertCanStartWork(companyId, user.userId);
    await this.payReadiness.assertCanWork(
      companyId,
      [user.userId],
      user.userId,
      {
        role: WorkLogRole.ON_SITE_WASHER,
        serviceIds: items.map((it) => it.serviceId),
      },
    );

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

    const joiner = await this.support.findUserSummary(user.userId);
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

    return this.support.findOne(orderId);
  }

  async approveOnSiteWasher(orderId: string, workerId: string, user: AuthUser) {
    const { order, companyId, items } = await this.assertOnSiteWasherManager(
      orderId,
      user,
    );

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
        await this.support.recomputeWasherShares(row.orderItemId, manager);
      }
    });

    const washer = await this.support.findUserSummary(workerId);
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

    return this.support.findOne(orderId);
  }

  async rejectOnSiteWasher(orderId: string, workerId: string, user: AuthUser) {
    const { order, companyId, items } = await this.assertOnSiteWasherManager(
      orderId,
      user,
    );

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
        await this.support.recomputeWasherShares(row.orderItemId, manager);
      }
    });

    const washer = await this.support.findUserSummary(workerId);
    await this.activityLogService.log({
      orderId: order.id,
      activityType: OrderActivityType.WASHER_REMOVED,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        workerId,
        washerName: washer?.fullName ?? null,
        wasPending,
        fulfillmentMode: OrderFulfillmentMode.ON_SITE,
      },
    });

    return this.support.findOne(orderId);
  }

  async setOnSiteWashers(
    orderId: string,
    workerIds: string[],
    user: AuthUser,
    shares?: { workerId: string; percent: number }[],
  ) {
    const { order, companyId, items } = await this.assertOnSiteWasherManager(
      orderId,
      user,
    );

    const leadId = order.onSiteWasherId;
    const validIds = await this.support.resolveOnSiteWasherIds(
      workerIds.filter((id) => id !== leadId),
      companyId,
    );
    const targetActive = new Set<string>(validIds);
    if (leadId) targetActive.add(leadId);

    // Faqat YANGI qo'shilayotganlar — jamoadagilar allaqachon tekshirilgan.
    const currentRows = await this.itemWasherRepo.find({
      where: { orderItemId: In(items.map((it) => it.id)), companyId },
      select: ['workerId'],
    });
    const current = new Set(currentRows.map((r) => r.workerId));
    await this.payReadiness.assertCanWork(
      companyId,
      [...targetActive].filter((id) => !current.has(id)),
      user.userId,
      {
        role: WorkLogRole.ON_SITE_WASHER,
        serviceIds: items.map((it) => it.serviceId),
      },
    );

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
          await this.support.applyWasherShares(item.id, shares, manager);
        } else {
          await this.support.recomputeWasherShares(item.id, manager);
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

    return this.support.findOne(orderId);
  }

  /**
   * Yakunlangan joyida buyurtmani qayta yuvishga ochadi (to‘lov o‘zgarmaydi).
   * - scope=all: faqat qayta tashrif (buyumlar hali isRewash emas — yuvuvchi joyida belgilaydi)
   * - scope=items: tanlangan buyumlar darhol qayta yuvishga
   */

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

    const washerIds = await this.support.resolveOnSiteWasherIds(
      [dto.onSiteWasherId],
      companyId,
    );
    if (!washerIds.length) {
      throw new BadRequestException('Joyida yuvuvchi topilmadi');
    }
    const onSiteWasherId = washerIds[0];

    const { category, extras, note } = this.support.resolveRewashCategories(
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
        await this.support.markWorkCompletionsReturned(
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
      const washer = await this.support.findUserSummary(onSiteWasherId);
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

    return this.support.findOne(orderId);
  }

  /**
   * Qayta yuvish ishini boshlash.
   * - Operator oldindan buyum tanlagan bo‘lsa: ularni WASHING ga o‘tkazadi.
   * - Tashrif «noma'lum» bo‘lsa: itemIds majburiy — joyida belgilangan buyumlar.
   */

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
    const order = await this.support.getOrderForOnSiteLeadAction(orderId, user);

    if (order.status !== OrderLifecycleStatus.IN_TRANSIT) {
      throw new BadRequestException("Avval yo'lga chiqishni tasdiqlang");
    }

    const items = await this.itemRepo.find({
      where: { orderId, companyId },
      relations: ['service'],
    });
    let rewashOpen = items.filter(
      (i) => i.isRewash && i.itemStatus !== OrderLifecycleStatus.COMPLETED,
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
      const resolved = this.support.resolveRewashCategories(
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
          await this.support.markWorkCompletionsReturned(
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
        await this.support.recomputeWasherShares(item.id, manager);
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

    return this.support.findOne(orderId);
  }

  async loadLatestOnSiteRewashMeta(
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

  /**
   * `payment` — ish yakuni va mijoz to'lovi BITTA tranzaksiya. Ilgari ish avval
   * yopilardi: to'lov rad etilsa (masalan summa qoldiqdan ko'p) buyurtma
   * yakunlangan, butun summa esa mijozning qarzi bo'lib qolardi va yuvuvchi
   * pulni qayta yoza olmasdi (2026-12-23).
   */
  async completeOnSite(
    orderId: string,
    user: AuthUser,
    payment?: CollectPaymentDto,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.support.getOrderForOnSiteParticipantAction(
      orderId,
      user,
    );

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
        await this.support.lockItemAt(
          manager,
          item,
          OrderLifecycleStatus.WASHING,
        );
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
        await this.support.recordWorkCompletions(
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
      await this.activityLogService.log(
        {
          orderId,
          activityType: OrderActivityType.ON_SITE_COMPLETED,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: { fulfillmentMode: OrderFulfillmentMode.ON_SITE },
        },
        manager,
      );
      // Qarz (bo'lsa) ham shu yerda yoziladi — pastdagi «to'lovsiz yopildi» yo'q.
      if (payment) {
        await this.paymentsService.collectFromCustomer(orderId, payment, user, {
          manager,
        });
      }
    });

    const fresh = await this.support.findOne(orderId);
    if (payment) return fresh;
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

  async assertOnSiteWasherManager(orderId: string, user: AuthUser) {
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

  normalizeOnSiteStage(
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
}
