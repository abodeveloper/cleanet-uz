import { orderPinSql } from '../../common/utils/order-service-address.util';
import { pinQuality } from '../../common/utils/pin-source.util';
import { OrderContractService } from './order-contract.service';
import { OrderLabelService } from './order-label.service';
import {
  VISIT_FAILED_REASONS,
  type VisitFailedReason,
} from '../../common/settings/dispatch-rules';
import { clearVisitFailed } from './driver-return';
import { forgetPreviousVisit, leavesCurrentStop } from './postponed-stop';
import { endOpenPause } from './trip-state.query';
import { DriverTripService } from './driver-trip.service';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { RouteStopInput } from './order-stop-route.service';
import {
  assertWindowNotPast,
  leavesTodayRoute,
  normalizeTimeWindow,
  orderWindow,
  routeDayOf,
  timeWindowLabel,
  windowColumns,
} from '../../common/utils/time-window.util';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  EntityManager,
  In,
  IsNull,
  Not,
  Repository,
} from 'typeorm';
import {
  OrderLifecycleStatus,
  OrderActivityType,
  OrderIntakeReason,
  OrderLogisticsMode,
  OrderFulfillmentMode,
  RewashCategory,
  TERMINAL_ITEM_STATUSES,
  LossCaseKind,
} from '../../common/enums';
import { AuthUser } from '../../common/interfaces/auth.interface';
import { OrderActivityLogService } from '../../common/services/order-activity-log.service';
import { TenantService } from '../../common/services/tenant.service';
import { diffFields } from '../../common/utils/field-diff.util';
import { liveOrderItems } from '../../common/utils/order-items.util';
import { clearItemStageLocations } from '../../common/utils/item-stage-locations.util';
import { CompanyPermissionsService } from '../../common/services/company-permissions.service';
import { CompanyFieldRulesService } from '../../common/services/company-field-rules.service';
import { OrderPromiseService } from '../../common/services/order-promise.service';
import { COMPANY_FIELDS } from '../../common/settings/field-rules';
import { COMPANY_ACTIONS } from '../../common/permissions/action-permissions';
import { clearedOutboundDispatchFields } from '../../common/utils/order-storage.util';
import { OrderItem } from '../../entities/order-item.entity';
import { DEFAULT_AREA_ID } from '../../common/settings/place-areas';
import { OrderItemWasher } from '../../entities/order-item-washer.entity';
import { OrderItemPackager } from '../../entities/order-item-packager.entity';
import { Order } from '../../entities/order.entity';
import { PayrollService } from '../payroll/payroll.service';
import { applyItemStageTimestamps } from '../../common/utils/stage-timing.util';
import { OrderSupportService } from './order-support.service';
import { LossCaseService } from '../losses/loss-case.service';
import {
  AssignDriverDto,
  PickupItemEvidenceDto,
  RecordPickupItemsDto,
  UpdatePickupOrderTypeDto,
  ConfirmIntakeDto,
  AddItemsAtIntakeDto,
  ReportItemNotArrivedDto,
  UpdateIntakeLocationDto,
  ReceiveCustomerIntakeDto,
} from './dto/order.dto';
import { PayReadinessService } from '../payroll/pay-readiness.service';
import { AttendanceService } from '../attendance/attendance.service';
import { todayDriverDuty } from '../driver-tracking/driver-duty';
import { moveDeliveryStop, reindexDeliveryStops } from './delivery-route';
import { sortPickupStops } from './pickup-route';
import { OrderStopRouteService } from './order-stop-route.service';
import {
  highestItemIndex,
  labelOutdated,
  planPickupItems,
} from './pickup-item-diff';
import { itemAddonsText } from '../../common/utils/service-addons.util';
import {
  effectiveAssignSource,
  type AssignSource,
} from '../../common/settings/dispatch-rules';
import {
  assertDriverCanHandBack,
  normalizeReturnInput,
  recordDriverReturn,
  type DriverReturnInput,
} from './driver-return';

/**
 * QABUL: buyumni mijozdan olib kelish (haydovchi) yoki mijoz o'zi keltirishi,
 * so'ng sexga topshirish.
 *
 * Bu bosqichda buyum hali ish navbatiga tushmagan — u yo'lda yoki qabul
 * kutmoqda. Sex ishi `order-workshop.service.ts` da boshlanadi.
 */
@Injectable()
export class OrderIntakeService {
  constructor(
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(OrderItem)
    private readonly itemRepo: Repository<OrderItem>,
    private readonly tenantService: TenantService,
    private readonly companyPermissions: CompanyPermissionsService,
    private readonly companyFieldRules: CompanyFieldRulesService,
    private readonly orderPromise: OrderPromiseService,
    private readonly activityLogService: OrderActivityLogService,
    private readonly payrollService: PayrollService,
    private readonly dataSource: DataSource,
    private readonly support: OrderSupportService,
    private readonly lossCases: LossCaseService,
    // Ishga qo'yish/tayinlashda ish haqi tayyorligi (`company-readiness.ts`).
    private readonly payReadiness: PayReadinessService,
    private readonly attendance: AttendanceService,
    private readonly stopRoute: OrderStopRouteService,
    // Haydovchi safari — «Yo'ldaman» da o'zi ochiladi, topshirishda yopiladi.
    private readonly trips: DriverTripService,
    private readonly labels: OrderLabelService,
    private readonly contracts: OrderContractService,
  ) {}

  /**
   * Yo‘lda «Mashina to‘ldi»: hali olinmagan tizim bergan olib kelishlar
   * navbatga qaytadi. Dispetcher biriktirgani va yo‘ldagisi tegilmaydi.
   */
  async releaseAutoPickupsAhead(user: AuthUser): Promise<void> {
    const companyId = this.tenantService.requireCompanyId();
    const driverId = user.userId;
    const rows: { id: string }[] = await this.dataSource.query(
      `SELECT o.id FROM orders o
        WHERE o.company_id = $1 AND o.driver_id = $2
          AND o.pickup_mode = 'driver'
          AND o.status IN ('pending', 'in_transit')
          AND o.pickup_assign_source = 'auto'
          AND o.pickup_in_van_at IS NULL
          AND o.pickup_en_route_at IS NULL`,
      [companyId, driverId],
    );
    for (const r of rows) {
      try {
        await this.assignDriver(r.id, { driverId: null }, undefined, {
          source: 'auto',
          metadata: { source: 'auto', notLoaded: true },
        });
        await this.dataSource.query(
          `INSERT INTO order_driver_returns (company_id, order_id, leg, driver_id, source, reason)
           VALUES ($1, $2, 'pickup', $3, 'auto', 'not_loaded')`,
          [companyId, r.id, driverId],
        );
      } catch {
        // Holat o'zgargan — jim.
      }
    }
  }

  async assignDriver(
    id: string,
    dto: AssignDriverDto,
    user?: AuthUser,
    /**
     * Kim beryapti: odatda dispetcher (`manual`). Avtomatik taqsimlash
     * (`auto`) va haydovchidan haydovchiga berish (`claim`) shu yo'ldan
     * o'tadi — qoida va jurnal bitta; `metadata` jurnal yozuviga qo'shiladi.
     */
    opts: { source?: AssignSource; metadata?: Record<string, unknown> } = {},
  ) {
    const order = await this.support.findOne(id);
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

    if (dto.driverId && dto.driverId !== order.driverId) {
      await this.support.assertAssignableDriver(dto.driverId);
      await this.payReadiness.assertCanWork(
        order.companyId,
        [dto.driverId],
        user?.userId ?? null,
      );
    }

    const previousDriverId = order.driverId;
    const previousDriver = previousDriverId
      ? await this.support.findUserSummary(previousDriverId)
      : null;

    order.driverId = dto.driverId ?? null;
    if (dto.driverId) clearVisitFailed(order);
    // Boshqa haydovchining reysidagi o'rin yangisiga tegishli emas.
    if (order.driverId !== previousDriverId) {
      order.pickupStopRank = null;
      order.pickupAssignSource = order.driverId ? (opts.source ?? 'manual') : null;
      order.dispatchBlock = null;
    }
    if (dto.driverId && dto.driverId !== previousDriverId) {
      order.pickupDriverAssignedAt = new Date();
    } else if (!dto.driverId) {
      order.pickupDriverAssignedAt = null;
    }
    // Relation null qilinsa TypeORM FK ustunni bekor qiladi — relation kalitini olib tashlaymiz.
    delete (order as { driver?: unknown }).driver;
    // «Yo'lda» oldingi haydovchiniki edi: boshqasiga berilsa (mashina
    // buzildi, haydovchi ishni tashladi) yangi haydovchi o'zi «Yo'ldaman»
    // bosadi — aks holda u bosmagan safar va «bir vaqtda bitta mijoz»
    // to'sig'i uning nomiga tushardi.
    if (
      order.status === OrderLifecycleStatus.IN_TRANSIT &&
      order.driverId !== previousDriverId
    ) {
      order.status = OrderLifecycleStatus.PENDING;
      order.pickupEnRouteAt = null;
    }
    const driver = dto.driverId
      ? await this.support.findUserSummary(dto.driverId)
      : null;
    await this.dataSource.transaction(async (manager) => {
      await manager.save(order);
      await this.activityLogService.log(
        {
          orderId: id,
          activityType: OrderActivityType.PICKUP_DRIVER_ASSIGNED,
          performedById: user?.userId ?? null,
          performedByRole: user?.role ?? null,
          metadata: {
            driverId: dto.driverId ?? null,
            driverName: driver?.fullName ?? null,
            previousDriverId,
            previousDriverName: previousDriver?.fullName ?? null,
            ...(opts.source && opts.source !== 'manual' ? { source: opts.source } : {}),
            ...opts.metadata,
          },
        },
        manager,
      );
    });

    return this.support.findOne(id);
  }

  async updateIntakeLocation(
    id: string,
    dto: UpdateIntakeLocationDto,
    user: AuthUser,
  ) {
    const order = await this.support.loadOrderWithItems(id);

    const mode = await this.companyFieldRules.modeFor(
      order.companyId,
      COMPANY_FIELDS.INTAKE_LOCATION,
    );
    if (mode === 'off') {
      throw new BadRequestException(
        "Qabul joyi sozlamada o'chirilgan — avval uni yoqing",
      );
    }

    const previous = order.intakeLocation;
    order.intakeLocation = await this.companyFieldRules.normalizeIntakeLocation(
      order.companyId,
      dto.intakeLocation,
      "Buyum tsexning qaysi joyiga qo'yilganini tanlang",
    );
    await this.orderRepo.save(order);
    // Buyurtma kartasidagi bitta joy — «hammasini shu yerga qo'ydim»:
    // bo'limlar bo'yicha yozilgan buyum joylari tozalanadi.
    await this.dataSource.manager.update(
      OrderItem,
      { orderId: order.id },
      { intakeLocation: null, intakeAreaId: null },
    );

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

    return this.support.findOne(order.id);
  }

  /**
   * Sexdagi joyni yozadi — buyum bo'limining QABUL HUDUDI bo'yicha (rejim va
   * sxema o'shaniki). Hammasi «Umumiy» hududda bo'lsa avvalgidek bitta joy
   * buyurtmaga yoziladi (mobil ilova ham shunday yuboradi) va buyum joylari
   * tozalanadi. Hududlar turlicha bo'lsa har hudud buyumiga o'z joyi
   * (`areaLocations`), buyurtma joyiga tegilmaydi; «so'ralmaydi» bo'limning
   * buyumiga joy yozilmaydi.
   * Rad etilgan: joyni bo'lim bo'yicha so'rash (#219) — bitta qabul joyini
   * ishlatadigan bo'limlarga ortiqcha savol edi (egasi, 2026-12-09).
   */
  private async placeIntakeItems(
    order: Order,
    intakeItems: OrderItem[],
    dto: ConfirmIntakeDto,
  ): Promise<void> {
    const areas = await this.companyFieldRules.serviceAreas(
      order.companyId,
      'intake',
      intakeItems.map((i) => i.serviceId),
    );
    const areaOf = (item: OrderItem) => areas.get(item.serviceId) ?? null;
    const allDefault = intakeItems.every(
      (i) => areaOf(i)?.id === DEFAULT_AREA_ID,
    );
    const valueOf = (item: OrderItem, areaId: string) =>
      dto.itemLocations?.[item.id] ??
      dto.areaLocations?.[areaId] ??
      dto.intakeLocation;
    /*
     * Buyum bo'yicha joy (egasi, 2026-12-12): bir hududda ham parda A ga,
     * adyol B ga. Hammasi «Umumiy»da va bir joyda bo'lsa — avvalgidek buyurtma
     * joyi (buyurtma kartasida bitta joy ko'rinadi). Rad etilgan: hudud uchun
     * BITTA joy — hamma buyum bitta joyga yozilar, aslida qayerda turgani
     * yo'qolardi.
     */
    if (allDefault && intakeItems.length && dto.itemLocations) {
      const area = areaOf(intakeItems[0])!;
      const places = intakeItems.map((item) =>
        this.companyFieldRules.normalizeInArea(
          area,
          valueOf(item, DEFAULT_AREA_ID),
          "Buyum tsexning qaysi joyiga qo'yilganini tanlang",
          'Qabul joyi',
        ),
      );
      const one = places.every((p) => p === places[0]);
      if (one) {
        if (places[0] !== null) order.intakeLocation = places[0];
      } else {
        order.intakeLocation = null;
      }
      intakeItems.forEach((item, i) => {
        item.intakeLocation = one ? null : places[i];
        item.intakeAreaId = null;
      });
      return;
    }
    if (allDefault || !intakeItems.length) {
      const place = await this.companyFieldRules.normalizeIntakeLocation(
        order.companyId,
        dto.areaLocations?.[DEFAULT_AREA_ID] ?? dto.intakeLocation,
        "Buyum tsexning qaysi joyiga qo'yilganini tanlang",
      );
      if (place !== null) {
        order.intakeLocation = place;
        for (const item of intakeItems) {
          item.intakeLocation = null;
          item.intakeAreaId = null;
        }
      }
      return;
    }
    for (const item of intakeItems) {
      const area = areaOf(item);
      if (!area) {
        item.intakeLocation = null;
        item.intakeAreaId = null;
        continue;
      }
      const name = area.id === DEFAULT_AREA_ID ? null : area.name;
      item.intakeLocation = this.companyFieldRules.normalizeInArea(
        area,
        valueOf(item, area.id),
        name
          ? `«${name}» joyini tanlang`
          : "Buyum tsexning qaysi joyiga qo'yilganini tanlang",
        'Qabul joyi',
      );
      item.intakeAreaId =
        item.intakeLocation && area.id !== DEFAULT_AREA_ID ? area.id : null;
    }
  }

  /**
   * Qabulda buyum YETIB KELMADI deb belgilaydi.
   *
   * Nega «o'chirish» EMAS: haydovchi yozgani bilan sexga kelgani mos
   * kelmasligi — kiritish xatosi emas, IKKI ODAM o'rtasidagi nomuvofiqlik.
   * Qabul qiluvchi uchta ehtimolni farqlay olmaydi: haydovchi eshik oldida
   * noto'g'ri yozdimi, buyum yo'lda yo'qoldimi, yoki mijoz qaytarib oldimi.
   * O'chirish tugmasi berilsa, u YO'QOLGAN gilamni bir bosishda «xato yozuv»
   * ga aylantirib yuborardi — hech qanday izsiz, va buni eng kam ma'lumotga
   * ega odam qilardi.
   *
   * Shuning uchun qabul qiluvchining vazifasi — XABAR BERISH:
   *  - buyum oqimdan chiqadi (yuvish navbatiga tushmaydi);
   *  - tarixda «qabulda kelmadi» bo'lib qoladi;
   *  - HAYDOVCHIGA darhol xabar ketadi — u hali yaqin va mashinasida
   *    bo'lishi mumkin.
   * Qaror (xato yozuv → bekor qilish, haqiqatan yo'q → yo'qotish) rahbarniki.
   *
   * Buyum `lost` holatiga o'tadi, `lostFromStatus = pending_intake` bilan:
   * mashinadan topilsa «Topildi» uni aynan qabul kutish holatiga qaytaradi.
   */
  async reportItemNotArrived(
    itemId: string,
    dto: ReportItemNotArrivedDto,
    user: AuthUser,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    // Qabul qiluvchining o'zi — alohida ruxsat kerak emas: kim qabul qila
    // olsa, nomuvofiqlikni ham qayd eta oladi. Bu huquq ATAYLAB tor: u
    // buyumni faqat QABUL bosqichida va faqat shu sabab bilan chiqaradi.
    const canConfirm = await this.companyPermissions.can(
      companyId,
      user.userId,
      user.role,
      COMPANY_ACTIONS.INTAKE_CONFIRM,
    );
    if (!canConfirm) {
      throw new ForbiddenException("Tsexga qabul qilishga ruxsat yo'q");
    }

    const item = await this.itemRepo.findOne({
      where: { id: itemId, companyId },
      relations: ['order', 'service'],
    });
    if (!item) throw new NotFoundException('Buyum topilmadi');
    if (item.itemStatus !== OrderLifecycleStatus.PENDING_INTAKE) {
      throw new BadRequestException(
        'Faqat qabul kutayotgan buyumni «kelmadi» deb belgilash mumkin',
      );
    }
    if (item.intakeScannedAt) {
      throw new BadRequestException(
        'Bu buyum skanerlangan — u tsexda, «kelmadi» deb bo‘lmaydi',
      );
    }

    // Buyurtmada kamida bitta buyum qabulga qolishi kerak: hammasi kelmagan
    // bo'lsa bu boshqa hodisa — buyurtmaning o'zi bilan ishlash kerak.
    const liveCount = await this.itemRepo.count({
      where: {
        orderId: item.orderId,
        companyId,
        itemStatus: Not(In(TERMINAL_ITEM_STATUSES)),
      },
    });
    if (liveCount <= 1) {
      throw new BadRequestException(
        'Bu buyurtmadagi oxirgi buyum. Hech narsa kelmagan bo‘lsa rahbarga ayting: u buyumni buyurtma sahifasida «Yo‘qolgan» deb belgilaydi.',
      );
    }

    const note = dto.note?.trim() || null;
    const orderId = item.orderId;

    await this.dataSource.transaction(async (manager) => {
      await manager.update(
        OrderItem,
        { id: item.id },
        {
          itemStatus: OrderLifecycleStatus.LOST,
          lostFromStatus: OrderLifecycleStatus.PENDING_INTAKE,
          // Sabab matni oqimdan ANIQ: qabulda aniqlangan nomuvofiqlik.
          lostReason: note
            ? `Tsexga yetib kelmadi (qabulda aniqlandi): ${note}`
            : 'Tsexga yetib kelmadi (qabulda aniqlandi)',
          lostAt: new Date(),
          lostById: user.userId,
        },
      );
      // Nomuvofiqlik ham TERGOV talab qiladi: haydovchi xato yozdimi,
      // buyum yo'lda qoldimi yoki mijoz qaytarib oldimi — buni qabul
      // qiluvchi hal qilmaydi. Ish ochiladi va rahbar uni ro'yxatda
      // ko'radi.
      await this.lossCases.open(manager, {
        companyId: item.companyId,
        orderId,
        orderItemId: item.id,
        kind: LossCaseKind.NOT_ARRIVED,
        fromStatus: OrderLifecycleStatus.PENDING_INTAKE,
        reason: note,
        openedById: user.userId,
      });
      await this.support.recalculateOrderTotal(orderId, manager);
      await this.support.syncOrderStatus(orderId, user, manager);
      await this.activityLogService.log(
        {
          orderId,
          activityType: OrderActivityType.ORDER_ITEM_NOT_ARRIVED,
          orderItemId: item.id,
          shortId: item.shortId,
          fromStatus: OrderLifecycleStatus.PENDING_INTAKE,
          toStatus: OrderLifecycleStatus.LOST,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: {
            note,
            serviceName: item.service?.name ?? null,
            // Kim olib kelgan — xabar birinchi navbatda shu odamga ketadi.
            driverId: item.order?.driverId ?? null,
          },
        },
        manager,
      );
    });

    return this.support.findOne(orderId);
  }

  /**
   * Qabulda ORTIQCHA buyum chiqdi — haydovchi yozganidan ko'p keldi.
   *
   * «Kelmadi» ning ko'zgusi, lekin qaror boshqacha va bu ATAYLAB: yetib
   * kelmagan buyumda uchta ehtimol bor edi (xato yozuv / yo'lda yo'qolish /
   * mijoz qaytarib oldi) va qabul qiluvchi ularni farqlay olmasdi, shuning
   * uchun u faqat XABAR beradi. Ortiqcha buyumda esa gilam JISMONAN shu
   * yerda turibdi: ro'yxatga kirmasa u umuman kuzatilmaydi — yuvilmaydi,
   * hisobga tushmaydi, kim javobgar ekani ham yozilmaydi. Ro'yxatga olish
   * hech narsani buzmaydi (yozuv qo'shiladi, jurnalga tushadi, rahbar keyin
   * bekor qila oladi), shuning uchun bu yerda to'sib turish zarar keltiradi.
   *
   * Ruxsat — alohida amal EMAS, `INTAKE_CONFIRM`: kim qabul qila olsa,
   * nomuvofiqlikni ikkala tomonga ham qayd eta oladi.
   */
  async addItemsAtIntake(
    orderId: string,
    dto: AddItemsAtIntakeDto,
    user: AuthUser,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const canConfirm = await this.companyPermissions.can(
      companyId,
      user.userId,
      user.role,
      COMPANY_ACTIONS.INTAKE_CONFIRM,
    );
    if (!canConfirm) {
      throw new ForbiddenException("Tsexga qabul qilishga ruxsat yo'q");
    }

    const order = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
      relations: ['items'],
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');
    // Huquq ATAYLAB tor: faqat QABUL bosqichida. Keyinroq buyum qo'shish —
    // operatorning ishi (`addOrderItems`), u yerda narx ham kelishiladi.
    if (order.status !== OrderLifecycleStatus.PENDING_INTAKE) {
      throw new BadRequestException(
        'Faqat qabul kutayotgan buyurtmaga qabulda buyum qo‘shish mumkin',
      );
    }

    const note = dto.note?.trim() || null;
    const newItems = await this.support.createItemsFromPickupLines(
      order,
      dto.lines,
      highestItemIndex(order.items ?? []),
      OrderLifecycleStatus.PENDING_INTAKE,
    );

    await this.dataSource.transaction(async (manager) => {
      await manager.save(newItems);
      await this.support.recalculateOrderTotal(orderId, manager);
      await this.support.syncOrderStatus(orderId, user, manager);
      await this.activityLogService.log(
        {
          orderId,
          activityType: OrderActivityType.ORDER_ITEM_EXTRA_ARRIVED,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: {
            note,
            itemCount: newItems.length,
            shortIds: newItems.map((item) => item.shortId),
            // Kim olib kelgan — xabar birinchi navbatda shu odamga ketadi.
            driverId: order.driverId ?? null,
          },
        },
        manager,
      );
    });

    return this.support.findOne(orderId);
  }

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
      throw new ForbiddenException("Tsexga qabul qilishga ruxsat yo'q");
    }

    const order = await this.support.loadOrderWithItems(orderId);
    if (order.status !== OrderLifecycleStatus.PENDING_INTAKE) {
      throw new BadRequestException(
        'Faqat qabul kutilayotgan buyurtmani tasdiqlash mumkin',
      );
    }

    const reason = order.intakeReason;

    /*
     * «SEXDAGI JOY» faqat buyum SEXDA qoladigan holatda so'raladi.
     *
     *   • olib kelish / qayta yuvish → buyum sexda, joy kerak ✓
     *   • mijoz qabul qilmadi + omborga → OMBOR joyi so'raladi ✗
     *   • mijoz qabul qilmadi + qayta yetkazish → JAVON so'raladi ✗
     *
     * Ilgari u har doim majburiy edi va «omborga qo'yish» tanlanganda
     * «Buyum sexning qaysi joyiga qo'yilganini kiriting» degan xato
     * chiqardi — ekranda esa bunday maydon yo'q edi (u boshqa taqdirga
     * tegishli). Ya'ni tugmani bosib bo'lmasdi.
     */
    // Yakuniy taqdir BIR MARTA hisoblanadi: admin tanlovi > haydovchi
    // tanlovi > standart (ombor). Ilgari u uch joyda takrorlanardi.
    const finalDisposition =
      reason === OrderIntakeReason.NOT_ACCEPTED
        ? (dto.disposition ?? order.intakeDisposition ?? 'storage')
        : null;
    const needsIntakeLocation =
      finalDisposition === null || finalDisposition === 'rewash';

    const intakeItems = order.items.filter(
      (i) => i.itemStatus === OrderLifecycleStatus.PENDING_INTAKE,
    );
    if (needsIntakeLocation) {
      await this.placeIntakeItems(order, intakeItems, dto);
    }
    await this.labels.assertIntakeReady(orderId, intakeItems);
    // Xotiradagi nusxa ham: `moveOrderItems` saqlaganda belgi qaytib yozilmasin.
    for (const item of order.items) item.intakeScannedAt = null;

    // Buyum harakati, buyurtma maydonlari, holat va jurnal — bitta
    // atomar yozuv (qabul bir necha buyumga tegadi).
    await this.dataSource.transaction(async (manager) => {
      await this.labels.clearIntakeScans(orderId, manager);
      // Buyum joyi (bo'limlarga bo'lingan qabul) — keyingi bosqichlar
      // buyumni qayta saqlamasligi mumkin, shuning uchun shu yerda.
      if (needsIntakeLocation && intakeItems.length) {
        await manager.save(intakeItems);
      }
      if (reason === OrderIntakeReason.PICKUP) {
        await this.support.moveOrderItems(
          order,
          [OrderLifecycleStatus.PENDING_INTAKE],
          OrderLifecycleStatus.QUEUED,
          user,
          manager,
        );
        // Yuvuvchilarga «yangi buyumlar navbatda» xabari.
        await this.activityLogService.log(
          {
            orderId: order.id,
            activityType: OrderActivityType.PICKUP_ITEMS_RECORDED,
            performedById: user.userId,
            performedByRole: user.role,
            metadata: { itemCount: intakeItems.length },
          },
          manager,
        );
      } else if (reason === OrderIntakeReason.REWORK) {
        await this.queueItemsForRewash(
          intakeItems,
          user,
          { note: dto.note ?? null },
          manager,
        );
      } else if (reason === OrderIntakeReason.NOT_ACCEPTED) {
        const disposition = finalDisposition;
        if (disposition === 'rewash') {
          if (!dto.category) {
            throw new BadRequestException(
              'Qayta yuvish uchun kategoriya tanlang',
            );
          }
          await this.queueItemsForRewash(
            intakeItems,
            user,
            {
              category: dto.category,
              extraCategories: dto.extraCategories,
              note: dto.note ?? null,
            },
            manager,
          );
        } else if (disposition === 'reschedule') {
          /*
           * Qayta yetkazish — qadoqlangan holatga, operator-ready navbatiga.
           *
           * Buyum mashinaga chiqib QAYTGAN, ya'ni eski qadoqlash javonida
           * turmaydi. Uni qayta olib chiqadigan odam qayerdan olishini
           * bilishi kerak, shuning uchun javon QAYTA yoziladi. Ilgari bu
           * so'ralmasdi va ekranda eski (allaqachon noto'g'ri) javon
           * ko'rinib turardi — buyumning jismoniy joyi yo'qolardi.
           */
          // Javon har buyum bo'limining hududi bo'yicha tekshiriladi.
          let placed = false;
          for (const item of intakeItems) {
            const rack = await this.companyFieldRules.normalizeAreaPlace(
              order.companyId,
              'rack',
              item.serviceId,
              dto.rackNumber,
              'Buyum qaysi javonga qo‘yilganini tanlang',
              dto.rackAreaId,
            );
            if (rack.code === null) continue;
            item.rackNumber = rack.code;
            item.rackAreaId = rack.areaId;
            placed = true;
          }
          if (placed) await manager.save(intakeItems);
          await this.support.moveOrderItems(
            order,
            [OrderLifecycleStatus.PENDING_INTAKE],
            OrderLifecycleStatus.PACKAGED,
            user,
            manager,
          );
        } else {
          order.storageReason =
            dto.note?.trim() || order.storageReason || 'Mijoz qabul qilmadi';
          if (dto.expectedRetrievalAt) {
            order.expectedRetrievalAt = new Date(dto.expectedRetrievalAt);
          }

          /*
           * OMBOR JOYI shu yerda so'raladi.
           *
           * Qabul qiluvchi gilamni qo'lida ushlab turibdi va uni qaysi
           * javonga qo'yishini biladi — «omborga qo'yish» deb belgilab,
           * joyni boshqa odam keyin kiritishini kutish ortiqcha qadam.
           * Ombordan chiqib qaytgan buyumda oldingi joy taklif qilinadi
           * (`previous_warehouse_location`), band bo'lsa yangisi yoziladi.
           *
           * Joy kiritilmasa (sozlamada o'chirilgan yoki ixtiyoriy va bo'sh
           * qoldirilgan) — eski yo'l: «omborga qo'yish kutilmoqda».
           */
          const place = await this.companyFieldRules.normalizeWarehouseLocation(
            order.companyId,
            dto.warehouseLocation,
            'Ombordagi joyni tanlang',
          );

          if (place !== null) {
            order.warehouseLocation = place;
            order.storedAt = new Date();
            order.storedById = user.userId;
            await this.support.moveOrderItems(
              order,
              [OrderLifecycleStatus.PENDING_INTAKE],
              OrderLifecycleStatus.IN_STORAGE,
              user,
              manager,
            );
            await this.activityLogService.log(
              {
                orderId: order.id,
                activityType: OrderActivityType.STORAGE_CONFIRMED,
                performedById: user.userId,
                performedByRole: user.role,
                metadata: {
                  warehouseLocation: order.warehouseLocation,
                  expectedRetrievalAt: order.expectedRetrievalAt,
                  storageReason: order.storageReason,
                },
              },
              manager,
            );
          } else {
            await this.support.moveOrderItems(
              order,
              [OrderLifecycleStatus.PENDING_INTAKE],
              OrderLifecycleStatus.PENDING_STORAGE,
              user,
              manager,
            );
            // «Omborga joylashtiring» xabari — joyni keyin kiritadilar.
            await this.activityLogService.log(
              {
                orderId: order.id,
                activityType: OrderActivityType.STORAGE_REQUESTED,
                performedById: user.userId,
                performedByRole: user.role,
                metadata: { storageReason: order.storageReason },
              },
              manager,
            );
          }
        }
      } else {
        throw new BadRequestException('Qabul sababi aniqlanmadi');
      }

      order.intakeReason = null;
      order.intakeDisposition = null;
      /*
       * Qabul TASDIQLANDI — endi haydovchi uziladi.
       *
       * Ilgari u «qaytardim» bosilishi bilan uzilardi va gilam mashinada
       * turgan bo'lsa ham tizimda hech kimda bo'lmay qolardi.
       */
      order.deliveryDriverId = null;
      order.deliveryDriver = null;
      order.returnHandedAt = null;
      order.returnHandedById = null;
      /*
       * Oldingi REYS uchun sexdan-berish bayroqlari qolmasin.
       * Aks holda keyingi yetkazishda dual topshirish o‘tkazib yuboriladi
       * va ombor ro‘yxati buyurtmani «chiqib ketgan» deb yashiradi.
       * (PICKUP da ular allaqachon bo‘sh — tozalash no-op.)
       */
      Object.assign(order, clearedOutboundDispatchFields());
      /*
       * Kelib chiqish xotirasi.
       *
       * «Omborga qo'yish» da joyni KEYINROQ ombor xodimi kiritadi
       * (`confirmStorage`), shuning uchun xotira o'sha paytgacha turadi —
       * u yerda «oldingi joyga qaytaramizmi?» deb so'raladi. Qolgan
       * taqdirlarda xotira shu yerda ishlatilib bo'ldi.
       */
      if (finalDisposition !== 'storage' || order.warehouseLocation) {
        order.previousWarehouseLocation = null;
      }
      await manager.save(order);
      await this.support.syncOrderStatus(order.id, user, manager);

      await this.activityLogService.log(
        {
          orderId: order.id,
          activityType: OrderActivityType.INTAKE_CONFIRMED,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: {
            reason,
            disposition: finalDisposition,
            itemCount: intakeItems.length,
            intakeLocation: order.intakeLocation,
            // Bo'limlarga bo'lingan qabulda — har buyumning joyi.
            ...(intakeItems.some((i) => i.intakeLocation)
              ? {
                  itemLocations: intakeItems.map((i) => ({
                    shortId: i.shortId,
                    intakeLocation: i.intakeLocation,
                  })),
                }
              : {}),
            // Qayta yetkazishda javon qayta yozilgan bo'lsa — jurnalda ham.
            ...(finalDisposition === 'reschedule' && dto.rackNumber?.trim()
              ? { rackNumber: dto.rackNumber.trim() }
              : {}),
          },
        },
        manager,
      );
    });

    return this.support.findOne(order.id);
  }

  /**
   * PENDING_INTAKE (yoki boshqa hold) buyumlarni QUEUED (rewash) ga o'tkazadi:
   * yuvuvchi/qadoqlovchilarni tozalaydi va o'sha yuvuvchilarga «Qayta yuvish kerak»
   * bildirishnomasini yuboradi (ITEM_STATUS_CHANGED→QUEUED, isRewash, washerIds/packagerIds).
   */

  /**
   * PENDING_INTAKE (yoki boshqa hold) buyumlarni QUEUED (rewash) ga o'tkazadi:
   * yuvuvchi/qadoqlovchilarni tozalaydi va o'sha yuvuvchi/qadoqlovchilarga «Qayta yuvish kerak»
   * bildirishnomasini yuboradi (ITEM_STATUS_CHANGED→QUEUED, isRewash, washerIds/packagerIds).
   */
  async queueItemsForRewash(
    items: OrderItem[],
    user: AuthUser,
    opts: {
      note?: string | null;
      category?: RewashCategory;
      extraCategories?: RewashCategory[];
    } = {},
    outerManager?: EntityManager,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const washerIdsByItem = new Map<string, string[]>();
    const packagerIdsByItem = new Map<string, string[]>();

    const run = async (manager: EntityManager) => {
      for (const item of items) {
        const [activeWashers, activePackagers] = await Promise.all([
          manager.find(OrderItemWasher, {
            where: { orderItemId: item.id, companyId, approved: true },
            select: ['workerId'],
          }),
          manager.find(OrderItemPackager, {
            where: { orderItemId: item.id, companyId, approved: true },
            select: ['workerId'],
          }),
        ]);
        washerIdsByItem.set(
          item.id,
          activeWashers.map((w) => w.workerId),
        );
        packagerIdsByItem.set(
          item.id,
          activePackagers.map((w) => w.workerId),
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
          const resolved = this.support.resolveRewashCategories(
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
          const resolved = this.support.resolveRewashCategories(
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
        // Qayta yuvishda eski yuvuvchi/qadoqlovchilar KPI kreditini yo'qotadi.
        await manager.delete(OrderItemWasher, { orderItemId: item.id });
        await manager.delete(OrderItemPackager, { orderItemId: item.id });
      }

      for (const item of items) {
        await this.activityLogService.log(
          {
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
              packagerIds: packagerIdsByItem.get(item.id) ?? [],
            },
          },
          manager,
        );
      }
    };

    if (outerManager) {
      await run(outerManager);
      return;
    }
    await this.dataSource.transaction(run);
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
    // Davomat: kelmasdan ishni O'ZI boshlay olmaydi (korxona yoqqan bo'lsa).
    await this.attendance.assertCanStartWork(companyId, user.userId);
    await this.payReadiness.assertCanWork(
      companyId,
      [user.userId],
      user.userId,
    );
    // Navbatdan olish — ish kuni ochiq bo'lsin (auto taqsimlash bilan bir xil).
    const duty = await todayDriverDuty(this.dataSource.manager, user.userId);
    if (!duty || duty.endedAt) {
      throw new BadRequestException(
        'Avval ish kunini boshlang — «Ishni boshlash» tugmasi',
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
    if (order.driverId === user.userId) return this.support.findOne(orderId);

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
      {
        driverId: user.userId,
        pickupDriverAssignedAt: new Date(),
        pickupAssignSource: 'claim',
        dispatchBlock: null,
      },
    );

    if (!result.affected) {
      // Poyga: shu oraliqda boshqa haydovchi egalladi yoki holat o'zgardi.
      const fresh = await this.orderRepo.findOne({
        where: { id: orderId, companyId },
      });
      if (fresh?.driverId && fresh.driverId !== user.userId) {
        throw new ForbiddenException('Buyurtma boshqa haydovchiga tayinlangan');
      }
      if (fresh?.driverId === user.userId) return this.support.findOne(orderId);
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

    return this.support.findOne(orderId);
  }

  async confirmEnRoute(orderId: string, user: AuthUser) {
    const order = await this.support.getOrderForDriverAction(
      orderId,
      user,
      'pickup',
    );
    if (order.status !== OrderLifecycleStatus.PENDING) {
      throw new BadRequestException(
        "Buyurtma allaqachon yo'lda yoki keyingi bosqichda",
      );
    }
    /*
     * Navbatdagi (hech kimga berilmagan) buyurtmada «Yo'ldaman» — avval
     * EGALLASH. Ilgari haydovchi shu yerda jimgina yozilardi va egallashning
     * hamma qoidasi (atomar, davomat, ish haqi rejasi, «mijoz o'zi olib
     * keladi») chetlab o'tilardi.
     */
    if (!order.driverId) {
      await this.claimPickup(orderId, user);
    }

    // Atomar: faqat hali kutilayotgan va AYNAN shu haydovchiniki o'tadi —
    // bir vaqtda bosilgan ikkinchi so'rov oldingisini bosib ketmasin.
    const enRouteAt = new Date();
    await this.dataSource.transaction(async (manager) => {
      await this.trips.ensureStarted(manager, order.companyId, user.userId);
      await this.support.assertNoOtherActiveStop(
        manager,
        order.companyId,
        user.userId,
        orderId,
      );
      await forgetPreviousVisit(manager, order.companyId, orderId, 'pickup');
      const result = await manager.update(
        Order,
        {
          id: orderId,
          companyId: order.companyId,
          status: OrderLifecycleStatus.PENDING,
          driverId: user.userId,
        },
        { status: OrderLifecycleStatus.IN_TRANSIT, pickupEnRouteAt: enRouteAt },
      );
      if (!result.affected) {
        throw new BadRequestException(
          "Buyurtma allaqachon yo'lda yoki boshqa haydovchiga o'tgan",
        );
      }
      await this.activityLogService.log(
        {
          orderId,
          activityType: OrderActivityType.EN_ROUTE_CONFIRMED,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: {
            phase: 'pickup',
            enRouteAt,
            scheduledAt: order.pickupScheduledAt,
          },
        },
        manager,
      );
    });

    return this.support.findOne(orderId);
  }

  /**
   * Haydovchi mijoz bilan YANGI olib kelish vaqtini yozadi. Biriktirish
   * saqlanadi — ertaga surilsa bugungi reysdan o‘zi chiqadi.
   */
  async rescheduleByDriver(
    orderId: string,
    user: AuthUser,
    dto: {
      scheduledAt: string;
      windowEnd?: string | null;
      windowKind?: string | null;
      note?: string | null;
    },
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.orderRepo.findOne({ where: { id: orderId, companyId } });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');
    if (order.driverId !== user.userId) {
      throw new ForbiddenException('Bu olib kelish sizga biriktirilmagan');
    }
    if (order.pickupInVanAt) {
      throw new BadRequestException('Mashinaga olingan buyurtmaning vaqtini o‘zgartirib bo‘lmaydi');
    }
    if (
      order.status !== OrderLifecycleStatus.PENDING &&
      order.status !== OrderLifecycleStatus.IN_TRANSIT
    ) {
      throw new BadRequestException('Olib kelish vaqtini hozir o‘zgartirib bo‘lmaydi');
    }
    const previous = orderWindow(order, 'pickup');
    const previousWindowLabel = timeWindowLabel(previous, 'uz', null);
    const previousScheduledAt = order.pickupScheduledAt;
    const window = normalizeTimeWindow({
      at: dto.scheduledAt,
      end: dto.windowEnd,
      kind: dto.windowKind,
    });
    if (!window.at) throw new BadRequestException('Yangi vaqtni tanlang');
    assertWindowNotPast(window, previous);
    Object.assign(order, windowColumns('pickup', window));
    const releasesStop =
      order.status === OrderLifecycleStatus.IN_TRANSIT && leavesCurrentStop(window);
    if (releasesStop) {
      order.status = OrderLifecycleStatus.PENDING;
      order.pickupEnRouteAt = null;
      // `undoEnRoute` bilan bir xil: yo'lda qo'yilgan avto muddat ketadi.
      if (!order.promiseManual) order.promisedAt = null;
    }
    const previousDriver = await this.support.findUserSummary(user.userId);
    await this.dataSource.transaction(async (manager) => {
      await manager.save(order);
      if (releasesStop) {
        await this.activityLogService.log(
          {
            orderId,
            activityType: OrderActivityType.ORDER_STATUS_CHANGED,
            fromStatus: OrderLifecycleStatus.IN_TRANSIT,
            toStatus: OrderLifecycleStatus.PENDING,
            performedById: user.userId,
            performedByRole: user.role,
            metadata: { undo: true, undoKind: 'en_route' },
          },
          manager,
        );
      }
      await this.activityLogService.log(
        {
          orderId,
          activityType: OrderActivityType.PICKUP_DRIVER_ASSIGNED,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: {
            phase: 'pickup',
            driverId: user.userId,
            driverName: previousDriver?.fullName ?? null,
            previousDriverId: user.userId,
            previousDriverName: previousDriver?.fullName ?? null,
            previousScheduledAt: previousScheduledAt
              ? previousScheduledAt.toISOString()
              : null,
            previousWindowLabel,
            pickupScheduledAt: order.pickupScheduledAt?.toISOString() ?? null,
            pickupWindowEnd: order.pickupWindowEnd?.toISOString() ?? null,
            pickupWindowKind: order.pickupWindowKind,
            rescheduledByDriver: true,
            leavesToday: leavesTodayRoute(window),
            ...(dto.note?.trim() ? { note: dto.note.trim() } : {}),
          },
        },
        manager,
      );
    });
    return this.support.findOne(orderId);
  }

  /**
   * Haydovchi buyurtmani QAYTARADI (hali yo'lga chiqmagan) — sabab bilan.
   * Dispetcher biriktirganini qaytarib bo'lmaydi (dispetcherga so'rov);
   * tizim bergan va o'zi olganini — mumkin: iz qoladi va avtomatik
   * taqsimlash uni qayta shu haydovchiga bermaydi.
   */
  async releaseClaim(orderId: string, user: AuthUser, input?: DriverReturnInput) {
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');
    if (order.driverId !== user.userId) {
      throw new ForbiddenException('Bu buyurtmani siz egallamagan');
    }
    const source = effectiveAssignSource(order.driverId, order.pickupAssignSource);
    assertDriverCanHandBack({
      leg: 'pickup',
      pickupPending: order.status === OrderLifecycleStatus.PENDING,
      source,
    });
    const { reason, note } = normalizeReturnInput(input);
    // Avvalgi mas'ulni yozib qo'yamiz: bildirishnoma ham, tarix ham «kim voz
    // kechdi» degan savolga javob bera olsin (joyida yuvishda ham shunday).
    const previous = await this.support.findUserSummary(user.userId);
    order.driverId = null;
    order.pickupDriverAssignedAt = null;
    order.pickupStopRank = null;
    order.pickupAssignSource = null;
    order.dispatchBlock = null;
    await this.dataSource.transaction(async (manager) => {
      await manager.save(order);
      await recordDriverReturn(manager, {
        companyId,
        orderId,
        leg: 'pickup',
        driverId: user.userId,
        source,
        reason,
        note,
      });
      await this.activityLogService.log(
        {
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
            ...(reason ? { returnReason: reason } : {}),
            ...(note ? { returnNote: note } : {}),
          },
        },
        manager,
      );
    });
    return this.support.findOne(orderId);
  }

  /**
   * «Bajarilmadi»: haydovchi borgan, mijoz topilmagan. Buyurtma qaytadi va
   * «Haydovchilar» taxtasidagi muammolar ro'yxatida turadi; yangi vaqt kelishilgach yoki
   * dispetcher biriktirgach yana ishga kiradi. Qo'ng'iroqlar navbatiga
   * yozilmaydi: u yerda oddiy qatorlar orasida yo'qolardi. Haq yozilmaydi: ish haqi faqat
   * bajarilgan olib kelishga (rahbar qarori — pullansa soxta «Bajarilmadi»
   * ko'payardi).
   */
  async failPickupVisit(
    orderId: string,
    user: AuthUser,
    input: { reason?: string; note?: string },
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.orderRepo.findOne({ where: { id: orderId, companyId } });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');
    if (order.driverId !== user.userId) {
      throw new ForbiddenException('Bu buyurtma sizga biriktirilmagan');
    }
    if (!VISIT_FAILED_REASONS.includes(input.reason as VisitFailedReason)) {
      throw new BadRequestException("Sabab noto'g'ri");
    }
    const reason = input.reason as VisitFailedReason;
    const note = input.note?.trim() || null;
    if (reason === 'other' && !note) {
      throw new BadRequestException('Sababini qisqacha yozing');
    }
    if (
      order.pickupInVanAt ||
      ![OrderLifecycleStatus.PENDING, OrderLifecycleStatus.IN_TRANSIT].includes(order.status)
    ) {
      throw new BadRequestException('Buyumlar olingan — bajarilmadi deb bo‘lmaydi');
    }
    const source = effectiveAssignSource(order.driverId, order.pickupAssignSource);
    const previous = await this.support.findUserSummary(user.userId);
    order.status = OrderLifecycleStatus.PENDING;
    order.driverId = null;
    order.pickupDriverAssignedAt = null;
    order.pickupEnRouteAt = null;
    order.pickupStopRank = null;
    order.pickupAssignSource = null;
    order.dispatchBlock = null;
    order.visitFailedAt = new Date();
    order.visitFailedReason = reason;
    await this.dataSource.transaction(async (manager) => {
      await manager.save(order);
      await recordDriverReturn(manager, {
        companyId,
        orderId,
        leg: 'pickup',
        driverId: user.userId,
        source,
        reason,
        note,
      });
      await this.activityLogService.log(
        {
          orderId,
          activityType: OrderActivityType.PICKUP_DRIVER_ASSIGNED,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: {
            phase: 'pickup',
            released: true,
            visitFailed: true,
            driverId: null,
            previousDriverId: user.userId,
            previousDriverName: previous?.fullName ?? null,
            returnReason: reason,
            ...(note ? { returnNote: note } : {}),
          },
        },
        manager,
      );
    });
    return this.support.findOne(orderId);
  }

  /** «Yo‘lda»ni bekor — buyumlar hali yozilmagan bo‘lsa. */

  /** «Yo‘lda»ni bekor — buyumlar hali yozilmagan bo‘lsa. */
  async undoEnRoute(orderId: string, user: AuthUser) {
    const order = await this.support.getOrderForDriverAction(
      orderId,
      user,
      'pickup',
    );
    if (order.status !== OrderLifecycleStatus.IN_TRANSIT) {
      throw new BadRequestException('Buyurtma yo‘lda emas');
    }
    // Faqat gilam mashinaga olinmaguncha. Oldindan yozilgan buyum to'siq
    // emas: operator kiritgan buyurtmada haydovchi xato bosib qotib qolardi.
    if (order.pickupInVanAt) {
      throw new BadRequestException(
        'Buyum mashinaga olingan — avval «Mashinaga oldim» ni bekor qiling',
      );
    }
    const companyId = this.tenantService.requireCompanyId();
    order.status = OrderLifecycleStatus.PENDING;
    order.pickupEnRouteAt = null;
    // Tur o'zgartirish vaqtida qo'yilgan avto muddat — yo'lda bekor
    // qilinganda ham ketishi kerak (picked_up_at hali yo'q).
    if (!order.promiseManual) {
      order.promisedAt = null;
    }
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
    await this.trips.closeIfNotDeparted(companyId, user.userId);
    return this.support.findOne(orderId);
  }

  /**
   * Mijozdan olingan gilamlarni mashinaga solish. Status yo‘lda qoladi —
   * sexga topshirish `completePickup`.
   */

  /**
   * Mijozdan olingan gilamlarni mashinaga solish. Status yo‘lda qoladi —
   * sexga topshirish `completePickup`.
   */
  async confirmPickupInVan(orderId: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.support.getOrderForDriverAction(
      orderId,
      user,
      'pickup',
    );
    if (order.status !== OrderLifecycleStatus.IN_TRANSIT) {
      throw new BadRequestException("Avval yo'lga chiqishni tasdiqlang");
    }
    await this.support.assertCustomerMapPin(order);
    if (order.pickupInVanAt) {
      return this.support.findOne(orderId);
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
    await this.labels.assertPickupReady(
      orderId,
      await this.itemRepo.find({
        where: {
          orderId,
          companyId,
          itemStatus: OrderLifecycleStatus.IN_TRANSIT,
        },
      }),
    );
    await this.contracts.assertPickupReady(order);

    order.pickupInVanAt = new Date();
    await this.orderRepo.save(order);
    // Ish amali — safardagi to'xtash (yoqilg'i, tushlik …) o'zi tugaydi.
    await endOpenPause(this.dataSource.manager, order.companyId, user.userId);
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
    return this.support.findOne(orderId);
  }

  /** «Mashinaga oldim»ni bekor — yana Yo‘lda (tahrir/avans). */

  /** «Mashinaga oldim»ni bekor — yana Yo‘lda (tahrir/avans). */
  async undoPickupInVan(orderId: string, user: AuthUser) {
    const order = await this.support.getOrderForDriverAction(
      orderId,
      user,
      'pickup',
    );
    if (order.status !== OrderLifecycleStatus.IN_TRANSIT) {
      throw new BadRequestException('Buyurtma yo‘lda emas');
    }
    if (!order.pickupInVanAt) {
      throw new BadRequestException('Buyurtma mashinada emas');
    }
    // Hamkasbi mijozdan olgan gilam: mijozga «qaytarish» bu haydovchining ishi
    // emas, olib kelish haqi ham noto'g'ri odamga o'tib ketardi.
    if (order.pickupCollectorId) {
      throw new BadRequestException(
        'Bu gilamni boshqa haydovchidan olgansiz, faqat tsexga topshiriladi',
      );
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
    return this.support.findOne(orderId);
  }

  /**
   * Haydovchi mijoz uyida buyumlarni qabul qilayotganda turini
   * (standart ↔ tezkor) o‘zgartiradi. Faqat yo‘lda va hali mashinaga
   * olinmagan paytda — keyin admin/operator admin-details orqali.
   */

  /**
   * Haydovchi mijoz uyida buyumlarni qabul qilayotganda turini
   * (standart ↔ tezkor) o‘zgartiradi. Faqat yo‘lda va hali mashinaga
   * olinmagan paytda — keyin admin/operator admin-details orqali.
   */
  async updatePickupOrderType(
    orderId: string,
    dto: UpdatePickupOrderTypeDto,
    user: AuthUser,
  ) {
    const order = await this.support.getOrderForDriverAction(
      orderId,
      user,
      'pickup',
    );

    if (order.status !== OrderLifecycleStatus.IN_TRANSIT) {
      throw new BadRequestException(
        'Turini faqat mijoz uyida (yo‘lda) o‘zgartirish mumkin',
      );
    }
    if (order.pickupInVanAt) {
      throw new BadRequestException(
        'Buyumlar mashinada — turini o‘zgartirib bo‘lmaydi',
      );
    }
    if (order.orderType === dto.orderType) {
      return this.support.findOne(orderId);
    }

    const beforeType = order.orderType;
    const beforePromised = order.promisedAt;
    order.orderType = dto.orderType;

    // Haydovchi mijoz uyida — `picked_up_at` hali completePickup da yoziladi.
    // Oddiy refresh `picked_up_at` yo'q deb muddatni o'tkazib yuborardi
    // (jadvalda bo'sh qolardi). Shu yerda sanoq nuqtasi — hozir; sexga
    // topshirilganda yana qayta hisoblanadi.
    if (!order.promiseManual) {
      await this.orderPromise.refresh(order, {
        asOf: order.pickedUpAt ?? new Date(),
      });
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.save(order);
      // Mijoz uyida yozilgan buyumlar ham yangi tur narxiga (qo'lda yoki
      // kelishuvda yozilgani tegilmaydi — `repriceItemsAfterEdit`).
      await this.support.repriceItemsAfterEdit(
        orderId,
        { orderType: beforeType, serviceAddons: order.serviceAddons },
        manager,
      );
      await this.support.recalculateOrderTotal(orderId, manager);
    });

    await this.activityLogService.log({
      orderId,
      activityType: OrderActivityType.ORDER_TYPE_CHANGED,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        changes: {
          orderType: { from: beforeType, to: order.orderType },
          ...(beforePromised?.getTime() !== order.promisedAt?.getTime()
            ? {
                promisedAt: {
                  from: beforePromised?.toISOString() ?? null,
                  to: order.promisedAt?.toISOString() ?? null,
                },
              }
            : {}),
        },
        promisedAt: order.promisedAt?.toISOString() ?? null,
        note: null,
        source: 'pickup',
      },
    });

    return this.support.findOne(orderId);
  }

  /**
   * 1-qadam: mijozdan olingan buyumlarni SAQLAYDI. Buyumlar `IN_TRANSIT`
   * holatida yaratiladi (yuvuvchi navbatida hali ko'rinmaydi) va buyurtma
   * Yo'lda (IN_TRANSIT) qoladi. Haydovchi buyumlarga nuqson isbotini biriktirib,
   * so'ng `completePickup` bilan yakunlaydi. Qayta chaqirilsa — hali navbatga
   * tushmagan (IN_TRANSIT) buyumlar almashtiriladi (tahrirlash).
   */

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
    const order = await this.support.getOrderForDriverAction(
      orderId,
      user,
      'pickup',
    );

    if (order.status !== OrderLifecycleStatus.IN_TRANSIT) {
      throw new BadRequestException("Avval yo'lga chiqishni tasdiqlang");
    }
    if (order.pickupInVanAt) {
      throw new BadRequestException(
        'Buyumlar mashinada — tahrir uchun avval mashinadan qaytaring',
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
    // Chiqib ketgan buyum tekshiruvga kirmaydi — u oqimdan chiqqan.
    if (
      liveOrderItems(existing).some(
        (i) => i.itemStatus !== OrderLifecycleStatus.IN_TRANSIT,
      )
    ) {
      throw new BadRequestException('Buyurtma buyumlari allaqachon kiritilgan');
    }
    const fullOrder = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
    });
    if (!fullOrder) throw new NotFoundException('Buyurtma topilmadi');

    const worksBefore = itemAddonsText(liveOrderItems(existing));
    const draftItems = await this.planDraftItems(
      fullOrder,
      liveOrderItems(existing),
      existing,
      dto.lines,
      OrderLifecycleStatus.IN_TRANSIT,
      true,
    );

    // ATOMAR: o'rtada uzilsa buyurtma yarim buyumli qolardi.
    await this.dataSource.transaction(async (manager) => {
      await this.applyDraftItems(draftItems, manager, {
        orderId,
        user,
        worksBefore,
      });
      await this.support.recalculateOrderTotal(orderId, manager);
    });
    // Buyurtma Yo'lda qoladi; yuvuvchiga xabar yo'q — bu faqat qoralama saqlash.

    return this.support.findOne(orderId);
  }

  /**
   * Buyumga nuqson isbotini biriktiradi: rasm + izoh.
   * Haydovchi — olib kelish (IN_TRANSIT). Joyida yuvuvchi — tashrif yoki ish.
   * Sex qabuli — mijoz o‘zi olib kelganda (pending / pending_intake).
   */

  /**
   * Buyumga nuqson isbotini biriktiradi: rasm + izoh.
   * Haydovchi — olib kelish (IN_TRANSIT). Joyida yuvuvchi — tashrif yoki ish.
   * Sex qabuli — mijoz o‘zi olib kelganda (pending / pending_intake).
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

    const order = item.order;
    const customerIntakeDraft =
      order.fulfillmentMode === OrderFulfillmentMode.WORKSHOP &&
      order.pickupMode === OrderLogisticsMode.CUSTOMER &&
      (order.status === OrderLifecycleStatus.PENDING ||
        (order.status === OrderLifecycleStatus.PENDING_INTAKE &&
          order.intakeReason === OrderIntakeReason.PICKUP));

    if (customerIntakeDraft) {
      const canConfirm = await this.companyPermissions.can(
        companyId,
        user.userId,
        user.role,
        COMPANY_ACTIONS.INTAKE_CONFIRM,
      );
      if (!canConfirm) {
        throw new ForbiddenException("Tsexga qabul qilishga ruxsat yo'q");
      }
    } else if (order.fulfillmentMode === OrderFulfillmentMode.ON_SITE) {
      await this.support.getOrderForOnSiteParticipantAction(item.orderId, user);
      if (
        order.status !== OrderLifecycleStatus.IN_TRANSIT &&
        order.status !== OrderLifecycleStatus.WASHING
      ) {
        throw new BadRequestException(
          'Nuqsonni faqat ish yakunlanmasidan oldin biriktirish mumkin',
        );
      }
    } else {
      await this.support.getOrderForDriverAction(item.orderId, user, 'pickup');
      if (order.status !== OrderLifecycleStatus.IN_TRANSIT) {
        throw new BadRequestException(
          'Nuqsonni faqat olib kelish yakunlanmasidan oldin biriktirish mumkin',
        );
      }
      if (order.pickupInVanAt) {
        throw new BadRequestException(
          'Buyumlar mashinada — nuqson uchun avval mashinadan qaytaring',
        );
      }
    }

    item.defectPhotos = (dto.photos ?? []).filter((u) => !!u);
    item.defectNote = dto.note?.trim() || null;
    await this.itemRepo.save(item);

    return this.support.findOne(item.orderId);
  }

  /**
   * 2-qadam: olib kelishni YAKUNLAYDI — haydovchi buyumlarni sexga topshiradi.
   * Buyumlar QUEUED ga EMAS, PENDING_INTAKE ga o'tadi: admin/qadoqlovchi jismonan
   * qabul qilishi (confirmIntake) kutiladi. pickedUpAt o'rnatiladi. Yuvuvchilarga
   * xabar QABULDAN keyin boradi.
   */

  /**
   * 2-qadam: olib kelishni YAKUNLAYDI — haydovchi buyumlarni sexga topshiradi.
   * Buyumlar QUEUED ga EMAS, PENDING_INTAKE ga o'tadi: admin/qadoqlovchi jismonan
   * qabul qilishi (confirmIntake) kutiladi. pickedUpAt o'rnatiladi. Yuvuvchilarga
   * xabar QABULDAN keyin boradi.
   */
  async completePickup(orderId: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.support.getOrderForDriverAction(
      orderId,
      user,
      'pickup',
    );

    if (order.status !== OrderLifecycleStatus.IN_TRANSIT) {
      throw new BadRequestException("Avval yo'lga chiqishni tasdiqlang");
    }
    if (!order.pickupInVanAt) {
      throw new BadRequestException(
        'Avval buyumlarni mashinaga oling («Mashinaga oldim»)',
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

    // Foizni tranzaksiyadan TASHQARIDA muzlatamiz: bu faqat `order` obyektini
    // xotirada to'ldiradi (bazaga yozmaydi), lekin ish haqi sozlamalarini
    // o'qiydi — uni ochiq tranzaksiya ichida kutib turishning ma'nosi yo'q.
    if (order.driverId) {
      await this.payrollService.freezeOrderPickupPercent(order);
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.save(items);
      await this.support.recalculateOrderTotal(orderId, manager);
      await manager.update(
        Order,
        { id: orderId, companyId },
        {
          intakeReason: OrderIntakeReason.PICKUP,
          pickedUpAt: new Date(),
          ...(order.driverPickupPercent != null
            ? { driverPickupPercent: order.driverPickupPercent }
            : {}),
          ...(order.driverPickupFee != null
            ? { driverPickupFee: order.driverPickupFee }
            : {}),
          ...(order.driverWorkPay
            ? { driverWorkPay: order.driverWorkPay }
            : {}),
        },
      );
      // Buyum qo'lga tegdi — va'da shu kundan qayta hisoblanadi.
      await this.refreshPromiseAfterIntake(orderId, user, manager);
      await this.support.syncOrderStatus(orderId, user, manager);

      await this.activityLogService.log(
        {
          orderId,
          activityType: OrderActivityType.INTAKE_PENDING,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: {
            reason: OrderIntakeReason.PICKUP,
            itemCount: items.length,
          },
        },
        manager,
      );
    });

    // Sexda topshirildi — to'xtash tugaydi, mashinada boshqa narsa qolmasa
    // safar yopiladi.
    await endOpenPause(this.dataSource.manager, companyId, user.userId);
    await this.trips.endIfVanEmpty(companyId, user.userId);

    return this.support.findOne(orderId);
  }
  /**
   * Sexda «Mashinadagilarni topshirish» — haydovchining mashinadagi BARCHA
   * olib kelishlari bitta amalda (har biri oddiy `completePickup` orqali —
   * qoida, jurnal va ish haqi o'sha). 10 ta gilam bilan qaytgan haydovchi
   * tugmani 10 marta bosmasin. Bittasi yiqilsa qolganlari to'xtamaydi —
   * javobda nima o'tmagani va nega.
   */
  async completePickupAll(user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const inVan = await this.orderRepo.find({
      where: {
        companyId,
        driverId: user.userId,
        status: OrderLifecycleStatus.IN_TRANSIT,
        pickupMode: OrderLogisticsMode.DRIVER,
      },
      select: ['id', 'orderNumber', 'pickupInVanAt'],
      order: { orderNumber: 'ASC' },
    });
    const done: number[] = [];
    const failed: { orderNumber: number; reason: string }[] = [];
    for (const o of inVan.filter((x) => x.pickupInVanAt)) {
      try {
        await this.completePickup(o.id, user);
        done.push(o.orderNumber);
      } catch (e) {
        failed.push({
          orderNumber: o.orderNumber,
          reason: e instanceof Error ? e.message : String(e),
        });
      }
    }
    return { done, failed };
  }


  /**
   * «Sexga topshirdim» ni BEKOR qiladi — qabul qiluvchi hali tasdiqlamagan.
   *
   * Topshirish IKKI TOMONLAMA: haydovchi «topshirdim» bosgani bilan
   * mas'uliyat o'tmaydi — gilam hali mashinada yoki sex eshigida turibdi.
   * Shuning uchun buyurtma haydovchining «Mashinada» ro'yxatida qoladi va
   * u xato bosilgan tugmani qaytara oladi. Uzilish faqat `confirmIntake` da.
   */
  async undoCompletePickup(orderId: string, user: AuthUser) {
    const order = await this.support.loadOrderWithItems(orderId);

    if (order.fulfillmentMode === OrderFulfillmentMode.ON_SITE) {
      throw new BadRequestException(
        'Bu buyurtma joyida yuvish — haydovchi amallari qo‘llanmaydi',
      );
    }
    if (order.pickupMode !== OrderLogisticsMode.DRIVER) {
      throw new BadRequestException('Bu buyurtmani haydovchi olib kelmagan');
    }
    if (order.driverId && order.driverId !== user.userId) {
      throw new ForbiddenException('Bu vazifa sizga tayinlanmagan');
    }
    if (
      order.status !== OrderLifecycleStatus.PENDING_INTAKE ||
      order.intakeReason !== OrderIntakeReason.PICKUP
    ) {
      throw new BadRequestException('Buyurtma tsexga topshirilmagan');
    }

    // Qabul qiluvchi ish boshlagan bo'lsa (biror buyum qabul qilingan yoki
    // «kelmadi» deb belgilangan) — bekor qilish tarixni buzadi.
    const live = liveOrderItems(order.items ?? []);
    const allPending =
      live.length > 0 &&
      live.every((i) => i.itemStatus === OrderLifecycleStatus.PENDING_INTAKE);
    if (!allPending || live.length !== (order.items ?? []).length) {
      throw new BadRequestException(
        'Tsex allaqachon qabul qila boshlagan — bekor qilib bo‘lmaydi',
      );
    }

    order.status = OrderLifecycleStatus.IN_TRANSIT;
    order.intakeReason = null;
    order.pickedUpAt = null;
    // Gilam mashinadan tushmagan — «Mashinaga oldim» kuchida qoladi.
    if (!order.pickupInVanAt) order.pickupInVanAt = new Date();

    await this.dataSource.transaction(async (manager) => {
      await this.support.moveOrderItems(
        order,
        [OrderLifecycleStatus.PENDING_INTAKE],
        OrderLifecycleStatus.IN_TRANSIT,
        user,
        manager,
      );
      await manager.update(
        Order,
        { id: order.id, companyId: order.companyId },
        {
          status: OrderLifecycleStatus.IN_TRANSIT,
          intakeReason: null,
          pickedUpAt: null,
          pickupInVanAt: order.pickupInVanAt,
        },
      );
      // Buyum qo'lga tegmagan bo'lib qoldi — va'da yana yo'q.
      await this.refreshPromiseAfterIntake(order.id, user, manager);
      await this.activityLogService.log(
        {
          orderId: order.id,
          activityType: OrderActivityType.PICKUP_HANDOVER_UNDONE,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: { itemCount: live.length },
        },
        manager,
      );
    });

    return this.support.findOne(order.id);
  }

  /**
   * Qoralama buyumlarni qatorlarga moslaydi (`planPickupItems`): `itemId` li
   * qator o'z buyumini saqlaydi — ID, `shortId`, yorliq kodi o'zgarmaydi.
   * Avval hammasi o'chib qayta yozilardi va yopishtirilgan yorliq o'lardi.
   * Haydovchi (`recordPickupItems`) va sex qabuli (`receiveCustomerAtIntake`).
   *
   * `relabel` — faqat haydovchida: yorliqdagi ma'lumot o'zgarsa yorliq eskiradi
   * (kodi qoladi, `label_printed_at` tozalanadi → checklist `stale`), «Mashinaga
   * oldim» yangisini kutadi. Sexda yo'q: u yerda o'lcham baribir o'zgaradi va
   * yakuniy yorliq qadoqda chiqadi, skanerlangan gilamni qaytarish ortiqcha.
   */
  private async planDraftItems(
    order: Order,
    drafts: OrderItem[],
    allItems: OrderItem[],
    lines: RecordPickupItemsDto['lines'],
    itemStatus: OrderLifecycleStatus,
    relabel = false,
  ) {
    const draftIds = new Set(drafts.map((i) => i.id));
    if (lines.some((l) => l.itemId && !draftIds.has(l.itemId))) {
      throw new BadRequestException('Buyum bu buyurtmada topilmadi');
    }
    const plan = planPickupItems(drafts, lines, relabel);
    // Qolgan buyumning narx/o'lchami yangi qatordan — narx yo'li bitta
    // (`createItemsFromPickupLines`), qo'lda takrorlanmaydi. Raqam ishlatilmaydi.
    const templates = await this.support.createItemsFromPickupLines(
      order,
      plan.keep.map((k) => k.line),
      0,
      itemStatus,
    );
    const kept = plan.keep.map(({ item }, i) => {
      const next = templates[i];
      if (relabel && item.labelPrintedAt && labelOutdated(item, next)) {
        item.labelPrintedAt = null;
        item.labelSkippedAt = null;
        item.pickupScannedAt = null;
      }
      item.serviceId = next.serviceId;
      item.width = next.width;
      item.length = next.length;
      item.area = next.area;
      item.quantity = next.quantity;
      item.unitPrice = next.unitPrice;
      item.addons = next.addons;
      item.itemStatus = itemStatus;
      return item;
    });
    const created = await this.support.createItemsFromPickupLines(
      order,
      plan.create,
      highestItemIndex(allItems),
      itemStatus,
    );
    return { remove: plan.remove, save: [...kept, ...created] };
  }

  private async applyDraftItems(
    draft: { remove: OrderItem[]; save: OrderItem[] },
    manager: EntityManager,
    log: { orderId: string; user: AuthUser; worksBefore: string },
  ) {
    if (draft.remove.length) await manager.remove(draft.remove);
    await manager.save(draft.save);
    // Qo'shimcha ish narxni o'zgartiradi — kim, qaysi buyumga belgilagani
    // tarixda (egasi, 2026-12-10). Kelishuvga ergashadigan buyum yozilmaydi.
    const worksAfter = itemAddonsText(draft.save);
    if (worksAfter !== log.worksBefore) {
      await this.activityLogService.log(
        {
          orderId: log.orderId,
          activityType: OrderActivityType.ORDER_UPDATED,
          performedById: log.user.userId,
          performedByRole: log.user.role,
          metadata: {
            changes: {
              itemAddons: {
                from: log.worksBefore || null,
                to: worksAfter || null,
              },
            },
            note: null,
          },
        },
        manager,
      );
    }
  }

  async receiveCustomerAtIntake(
    orderId: string,
    dto: ReceiveCustomerIntakeDto,
    user: AuthUser,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const canConfirm = await this.companyPermissions.can(
      companyId,
      user.userId,
      user.role,
      COMPANY_ACTIONS.INTAKE_CONFIRM,
    );
    if (!canConfirm) {
      throw new ForbiddenException("Tsexga qabul qilishga ruxsat yo'q");
    }

    const order = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
      relations: ['items'],
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');

    if (order.fulfillmentMode !== OrderFulfillmentMode.WORKSHOP) {
      throw new BadRequestException('Bu amal faqat olib ketib yuviladigan buyurtmalar uchun');
    }
    if (order.pickupMode !== OrderLogisticsMode.CUSTOMER) {
      throw new BadRequestException(
        'Bu amal faqat «mijoz o‘zi olib keladi» buyurtmalar uchun',
      );
    }

    const isPending = order.status === OrderLifecycleStatus.PENDING;
    const isPendingIntake =
      order.status === OrderLifecycleStatus.PENDING_INTAKE &&
      order.intakeReason === OrderIntakeReason.PICKUP;
    if (!isPending && !isPendingIntake) {
      throw new BadRequestException(
        'Buyumlarni faqat mijoz kutilayotganda yoki tsexga qabuldan oldin yozish mumkin',
      );
    }

    const existing = order.items ?? [];
    // Mijoz kutilmoqda bo‘lsa QUEUED ham qoralama — eski one-step qabul
    // buyumlarni queued qilib, buyurtmani pendingda qoldirgan edi (#33).
    const isEditableDraft = (status: OrderLifecycleStatus) =>
      status === OrderLifecycleStatus.PENDING ||
      status === OrderLifecycleStatus.PENDING_INTAKE ||
      (isPending && status === OrderLifecycleStatus.QUEUED);
    const live = liveOrderItems(existing);
    const editable = live.filter((i) => isEditableDraft(i.itemStatus));
    if (live.some((i) => !isEditableDraft(i.itemStatus))) {
      throw new BadRequestException(
        'Buyurtma buyumlari allaqachon keyingi bosqichda — tahrirlab bo‘lmaydi',
      );
    }

    const handOffOnly = !dto.lines?.length;
    if (handOffOnly && !editable.length) {
      throw new BadRequestException('Avval buyumlarni kiriting');
    }

    // Buyum almashtirish, summa, va'da, holat va jurnal — bitta atomar yozuv.
    // Ayniqsa qoralamani almashtirishda muhim: eski buyumlar o'chib, yangisi
    // yozilmasa buyurtma buyumsiz qolardi.
    await this.dataSource.transaction(async (manager) => {
      if (handOffOnly) {
        for (const item of editable) {
          item.itemStatus = OrderLifecycleStatus.PENDING_INTAKE;
        }
        await manager.save(editable);
      } else {
        const orderRef = await manager.findOne(Order, {
          where: { id: orderId, companyId },
        });
        if (!orderRef) throw new NotFoundException('Buyurtma topilmadi');

        // Qoralama: pending da PENDING; allaqachon sexga topshirilgan bo‘lsa
        // PENDING_INTAKE (tahrir «Qabul qildim»dan oldin). Sex shu paytda
        // yorliq chop etadi — haydovchidagi kabi buyum (va kodi) saqlanadi.
        const itemStatus = isPendingIntake
          ? OrderLifecycleStatus.PENDING_INTAKE
          : OrderLifecycleStatus.PENDING;
        const worksBefore = itemAddonsText(editable);
        await this.applyDraftItems(
          await this.planDraftItems(
            orderRef,
            editable,
            existing,
            dto.lines!,
            itemStatus,
          ),
          manager,
          { orderId, user, worksBefore },
        );
      }

      await this.support.recalculateOrderTotal(orderId, manager);

      // Faqat sexga topshirish (qatorlarsiz) — pending da faqat buyum saqlash
      // statusni o‘zgartirmaydi.
      const shouldHandOff = handOffOnly && isPending;
      if (shouldHandOff) {
        const itemCount = editable.length;
        await manager.update(
          Order,
          { id: orderId, companyId },
          {
            intakeReason: OrderIntakeReason.PICKUP,
            pickedUpAt: order.pickedUpAt ?? new Date(),
          },
        );
        await this.refreshPromiseAfterIntake(orderId, user, manager);
        await this.support.syncOrderStatus(orderId, user, manager);
        await this.activityLogService.log(
          {
            orderId,
            activityType: OrderActivityType.CUSTOMER_DROPOFF_CONFIRMED,
            performedById: user.userId,
            performedByRole: user.role,
            metadata: { itemCount },
          },
          manager,
        );
        await this.activityLogService.log(
          {
            orderId,
            activityType: OrderActivityType.INTAKE_PENDING,
            performedById: user.userId,
            performedByRole: user.role,
            metadata: {
              reason: OrderIntakeReason.PICKUP,
              itemCount,
            },
          },
          manager,
        );
      } else {
        await this.support.syncOrderStatus(orderId, user, manager);
        const itemCount = await manager.count(OrderItem, {
          where: { orderId, companyId },
        });
        await this.activityLogService.log(
          {
            orderId,
            activityType: OrderActivityType.ORDER_ITEMS_ADDED,
            performedById: user.userId,
            performedByRole: user.role,
            metadata: {
              itemCount,
              replaced: existing.length > 0,
              source: 'customer_intake',
              // Hali «Qabul qildim» bosilmagan — yuvuvchiga xabar qabuldan keyin.
              inQueue: false,
            },
          },
          manager,
        );
      }
    });

    return this.support.findOne(orderId);
  }

  /**
   * @deprecated Operator endi /intake orqali qabul qiladi.
   * Eski mijozlar uchun zaxira — receiveCustomerAtIntake ga yo‘naltiradi.
   */

  /**
   * @deprecated Operator endi /intake orqali qabul qiladi.
   * Eski mijozlar uchun zaxira — receiveCustomerAtIntake ga yo‘naltiradi.
   */
  async confirmCustomerDropOff(
    orderId: string,
    dto: RecordPickupItemsDto,
    user: AuthUser,
  ) {
    return this.receiveCustomerAtIntake(orderId, dto, user);
  }

  /**
   * Buyum jismonan qo'lga tekkanda va'dani aniq sanaga suradi.
   *
   * Telefonda bugun yozilgan, haydovchi ertaga olib keladigan buyurtmaning
   * muddati ertadan boshlanishi kerak — aks holda mijozga aytilgan sana bilan
   * sexdagi haqiqiy muddat bir-biriga to'g'ri kelmaydi.
   */
  /**
   * `manager` chaqiruvchining tranzaksiyasidan kelsa — yozuv ham o'sha
   * tranzaksiyada. Bu ixtiyoriy qulaylik emas, SHART: chaqiruvchi allaqachon
   * shu buyurtma qatorini yangilagan bo'lsa, alohida ulanishdan yozishga
   * urinish o'z tranzaksiyasining qulfini kutib qotib qolardi.
   */
  async refreshPromiseAfterIntake(
    orderId: string,
    user: AuthUser,
    manager?: EntityManager,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const repo = manager ? manager.getRepository(Order) : this.orderRepo;
    const order = await repo.findOne({
      where: { id: orderId, companyId },
    });
    if (!order) return;
    const change = await this.orderPromise.refresh(order);
    if (!change) return;
    await repo.update(
      { id: orderId, companyId },
      { promisedAt: order.promisedAt },
    );
    await this.activityLogService.log(
      {
        orderId,
        activityType: OrderActivityType.PROMISE_RECALCULATED,
        performedById: user.userId,
        performedByRole: user.role,
        metadata: {
          changes: {
            promisedAt: {
              from: change.from?.toISOString() ?? null,
              to: change.to?.toISOString() ?? null,
            },
          },
          orderNumber: order.orderNumber,
          promisedAt: change.to?.toISOString() ?? null,
        },
      },
      manager,
    );
  }

  /**
   * «Menda»dagi olib kelishlar tartibini saqlash — haydovchi qaysi mijozga
   * birinchi borishini o'zi qo'yadi. Ro'yxatda uning HAMMA biriktirilgan,
   * hali yo'lga chiqmagan olib kelishlari bo'lishi shart.
   */
  async reorderPickupStops(user: AuthUser, orderIds: string[]) {
    const companyId = this.tenantService.requireCompanyId();
    const indexed = reindexDeliveryStops(orderIds);
    if (indexed.length === 0) {
      throw new BadRequestException('Tartib bo‘sh');
    }
    const open = await this.openPickupStops(companyId, user.userId);
    const openIds = new Set(open.map((o) => o.id));
    if (indexed.length !== open.length) {
      throw new BadRequestException(
        'Tartibda sizga biriktirilgan barcha olib kelishlar bo‘lishi kerak',
      );
    }
    for (const { orderId } of indexed) {
      if (!openIds.has(orderId)) {
        throw new ForbiddenException('Buyurtma sizga biriktirilmagan');
      }
    }
    await this.dataSource.transaction(async (manager) => {
      for (const { orderId, rank } of indexed) {
        await manager.update(
          Order,
          { id: orderId, companyId },
          { pickupStopRank: rank },
        );
      }
    });
    return { ok: true as const, orderIds: indexed.map((x) => x.orderId) };
  }

  /** Bitta olib kelishni tartibda yuqoriga yoki pastga surish. */
  async movePickupStop(
    orderId: string,
    user: AuthUser,
    direction: 'up' | 'down',
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const open = await this.openPickupStops(companyId, user.userId);
    const next = moveDeliveryStop(
      sortPickupStops(open).map((o) => o.id),
      orderId,
      direction,
    );
    if (!next) {
      throw new BadRequestException(
        direction === 'up'
          ? 'Allaqachon birinchi manzil'
          : 'Allaqachon oxirgi manzil',
      );
    }
    return this.reorderPickupStops(user, next);
  }

  /**
   * Olib kelishlarni yo'l bo'yicha tartiblash — yetkazish bilan BIR qoida
   * (`OrderStopRouteService`): kelishilgan olib ketish vaqti qat'iy,
   * qolgani eng qisqa yo'l; pinsizlar oxirida.
   */
  async optimizePickupStops(user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const open = sortPickupStops(
      await this.openPickupStops(companyId, user.userId),
    );
    // Reys — BUGUNNING rejasi: ertangi va vaqtsiz buyurtmalar tartiblanmaydi,
    // avvalgi tartibida reysdan keyin qoladi (`routeDayOf`).
    const now = new Date();
    const today = open.filter((o) => routeDayOf(orderWindow(o, 'pickup'), now) === 'today');
    const rest = open.filter((o) => !today.includes(o));
    if (today.length < 2) {
      throw new BadRequestException(
        'Optimal tartib uchun bugungi reysda kamida 2 ta manzil bo‘lishi kerak',
      );
    }
    const plan = await this.stopRoute.plan(
      companyId,
      user.userId,
      await this.pickupStopInputs(companyId, today),
      'pickup',
    );
    const saved = await this.reorderPickupStops(user, [
      ...plan.orderedIds,
      ...rest.map((o) => o.id),
    ]);
    return { ...saved, late: plan.late };
  }

  /**
   * Haydovchi ekranidagi reys taxmini — ekrandagi TARTIB bo'yicha (mijoz
   * yuboradi: sudrab o'zgartirilgan, hali saqlanmagan tartib ham to'g'ri
   * hisoblansin). Faqat shu haydovchining «Menda»dagi buyurtmalari.
   */
  async pickupRoutePlan(user: AuthUser, orderIds: string[]) {
    const companyId = this.tenantService.requireCompanyId();
    const open = await this.openPickupStops(companyId, user.userId);
    const byId = new Map(open.map((o) => [o.id, o]));
    const ordered = orderIds
      .map((id) => byId.get(id))
      .filter((o): o is (typeof open)[number] => Boolean(o));
    return this.stopRoute.estimate(
      companyId,
      user.userId,
      await this.pickupStopInputs(companyId, ordered),
      'pickup',
    );
  }

  /**
   * «Bugungi reys» uchun — haydovchining olib kelish manzillari reys
   * tartibida (`DriverRouteService` ikkala turni birlashtiradi).
   */
  async pickupRouteStops(companyId: string, driverId: string): Promise<RouteStopInput[]> {
    const open = sortPickupStops(await this.openPickupStops(companyId, driverId));
    return (await this.pickupStopInputs(companyId, open)).map((s) => ({ ...s, leg: 'pickup' as const }));
  }

  /** Reys manzillari: kelishilgan oraliq va xaritadagi nuqta. */
  private async pickupStopInputs(
    companyId: string,
    open: Awaited<ReturnType<OrderIntakeService['openPickupStops']>>,
  ): Promise<RouteStopInput[]> {
    if (open.length === 0) return [];
    const pins: Array<{ id: string; lat: string | null; lng: string | null; source: string | null }> =
      await this.dataSource.query(
        `SELECT o.id,
                ${orderPinSql('lat')}::text AS lat,
                ${orderPinSql('lng')}::text AS lng,
                CASE WHEN o.service_location_lat IS NOT NULL
                     THEN o.service_pin_source ELSE c.location_source END::text AS source
           FROM orders o
           JOIN customers c ON c.id = o.customer_id
          WHERE o.company_id = $1 AND o.id = ANY($2::uuid[])`,
        [companyId, open.map((o) => o.id)],
      );
    const pinById = new Map(pins.map((p) => [p.id, p]));
    return open.map((o) => {
      const pin = pinById.get(o.id);
      const lat = pin?.lat ?? null;
      const lng = pin?.lng ?? null;
      return {
        id: o.id,
        orderNumber: o.orderNumber,
        window: orderWindow(o, 'pickup'),
        lat,
        lng,
        approxPin: lat == null || lng == null || pinQuality(pin?.source) === 'approx',
      };
    });
  }

  /** Haydovchiga biriktirilgan, hali yo'lga chiqmagan olib kelishlar («Menda»). */
  private openPickupStops(companyId: string, driverId: string) {
    return this.orderRepo.find({
      where: {
        companyId,
        driverId,
        status: OrderLifecycleStatus.PENDING,
        pickupMode: OrderLogisticsMode.DRIVER,
      },
      select: [
        'id',
        'orderNumber',
        'pickupStopRank',
        'pickupScheduledAt',
        'pickupWindowEnd',
        'pickupWindowKind',
        'isUrgent',
        'orderType',
        'createdAt',
      ],
    });
  }

  /** Shoshilinchda sabab majburiy — jurnalda «nima uchun» qolishi kerak. */
}
