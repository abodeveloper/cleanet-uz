import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, IsNull, Repository } from 'typeorm';
import {
  UserRole,
  OrderLifecycleStatus,
  OrderActivityType,
  OrderDiscountType,
  OrderIntakeReason,
  OrderLogisticsMode,
  OrderFulfillmentMode,
} from '../../common/enums';
import { computeItemLineTotal } from '../../common/utils/order-pricing.util';
import { releasedStorageFields, clearedOutboundDispatchFields } from '../../common/utils/order-storage.util';
import { liveOrderItems } from '../../common/utils/order-items.util';
import { AuthUser } from '../../common/interfaces/auth.interface';
import { OrderActivityLogService } from '../../common/services/order-activity-log.service';
import { OrderNumberService } from '../../common/services/order-number.service';
import { TenantService } from '../../common/services/tenant.service';
import { diffFields } from '../../common/utils/field-diff.util';
import { clearItemStageLocations } from '../../common/utils/item-stage-locations.util';
import { CompanyPermissionsService } from '../../common/services/company-permissions.service';
import { CompanyFieldRulesService } from '../../common/services/company-field-rules.service';
import { COMPANY_ACTIONS } from '../../common/permissions/action-permissions';
import { OrderItem } from '../../entities/order-item.entity';
import { Order } from '../../entities/order.entity';
import { PaymentsService } from '../payments/payments.service';
import { WaiverRequestsService } from '../payments/waiver-requests.service';
import { PayrollService } from '../payroll/payroll.service';
import { OrderSupportService } from './order-support.service';
import {
  AssignDeliveryDriverDto,
  SplitOrderDto,
  UpdateLogisticsModeDto,
  RequestStorageDto,
  ReturnToStorageDto,
  ReturnItemsForRewashDto,
  ConfirmStorageDto,
  UpdateStorageDto,
} from './dto/order.dto';
import { PayReadinessService } from '../payroll/pay-readiness.service';
import { AttendanceService } from '../attendance/attendance.service';
import {
  moveDeliveryStop,
  reindexDeliveryStops,
} from './delivery-route';
import { RoutingService } from '../driver-tracking/routing.service';
import {
  minutesCostMatrix,
  planTimedRoute,
  type LatLng,
} from '../driver-tracking/routing-rules';
import { resolveAttendanceRules } from '../../common/settings/attendance-rules';
import { Company } from '../../entities/company.entity';
import { IsArray, ArrayMinSize, IsIn, IsUUID } from 'class-validator';

/** Reys optimallashtirishda haydovchi joyi shu yoshgacha ishonchli. */
const OPTIMIZE_DRIVER_FIX_MAX_AGE_MS = 4 * 60 * 60_000;

export class ReorderDeliveryStopsDto {
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  orderIds: string[];
}

export class MoveDeliveryStopDto {
  @IsIn(['up', 'down'])
  direction: 'up' | 'down';
}

/**
 * YETKAZISH va OMBOR: sexdan chiqqan buyurtmani mijozga topshirish,
 * omborda saqlash, qaytarish va ajratish (split).
 *
 * Sexdan keyingi bosqich — bu yerda buyum ustida ish qilinmaydi, faqat uning
 * joyi va egasi o'zgaradi.
 */
@Injectable()
export class OrderDeliveryService {
  constructor(
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(OrderItem)
    private readonly itemRepo: Repository<OrderItem>,
    private readonly tenantService: TenantService,
    private readonly companyPermissions: CompanyPermissionsService,
    private readonly companyFieldRules: CompanyFieldRulesService,
    private readonly orderNumberService: OrderNumberService,
    private readonly activityLogService: OrderActivityLogService,
    private readonly paymentsService: PaymentsService,
    private readonly waiverRequests: WaiverRequestsService,
    private readonly payrollService: PayrollService,
    private readonly dataSource: DataSource,
    private readonly support: OrderSupportService,
    // Ishga qo'yish/tayinlashda ish haqi tayyorligi (`company-readiness.ts`).
    private readonly payReadiness: PayReadinessService,
    private readonly attendance: AttendanceService,
    // DriverTrackingModule emas — tsikl bo‘lmasin; NotificationsModule kabi.
    private readonly routing: RoutingService,
  ) {}

  async assignDeliveryDriver(
    id: string,
    dto: AssignDeliveryDriverDto,
    user?: AuthUser,
  ) {
    const order = await this.support.findOne(id);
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
    // Chiqib ketgan buyum (bekor qilingan / yo'qolgan) qadoqlanmaydi va
    // yetkazilmaydi — uni kutish haydovchi tayinlashni abadiy bloklardi.
    const hasUnpackaged = liveOrderItems(order.items).some(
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

    const driverChanges =
      dto.deliveryDriverId !== undefined &&
      (dto.deliveryDriverId ?? null) !== (order.deliveryDriverId ?? null);
    /*
     * Haydovchi buyumni sexdan QABUL QILGAN bo'lsa gilam uning mashinasida.
     * Ilgari shu payt ham boshqa haydovchiga berib bo'lardi: yangisining
     * «Mashinada» ro'yxatida yo'q gilam paydo bo'lar, egasidan esa yo'qolardi.
     * Avval sexdan berish bekor qilinadi (gilam sexga qaytadi).
     */
    if (
      driverChanges &&
      (order.workshopReleasedAt || order.workshopDispatchDriverAt)
    ) {
      throw new BadRequestException(
        'Buyum allaqachon haydovchiga berilgan — almashtirishdan oldin sexdan berishni bekor qiling',
      );
    }

    if (
      dto.deliveryDriverId &&
      dto.deliveryDriverId !== order.deliveryDriverId
    ) {
      await this.support.assertAssignableDriver(dto.deliveryDriverId);
      await this.payReadiness.assertCanWork(
        order.companyId,
        [dto.deliveryDriverId],
        user?.userId ?? null,
      );
    }

    const previousStatus = order.status;
    const previousDriverId = order.deliveryDriverId;
    const previousDriver = previousDriverId
      ? await this.support.findUserSummary(previousDriverId)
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
      // Reysdagi o'rin oldingi haydovchining tartibi edi — yangisida u
      // sexdan berilganda oxiriga qo'shiladi.
      if (driverChanges) order.deliveryStopRank = null;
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

    /*
     * OMBOR MAYDONLARI BU YERDA TOZALANMAYDI.
     *
     * Bu qadam — operatorning REJASI: mijoz bilan vaqt kelishildi, haydovchi
     * tayinlandi. Gilam esa hali javonda TURIBDI: uni keyinroq sexdagi odam
     * borib oladi. Ilgari `warehouse_location` aynan shu yerda o'chirilardi
     * va «Sexdan berish» navbatiga tushgan buyurtmada javon raqami YO'Q
     * bo'lardi — buyumni olib kelishi kerak bo'lgan odam uni qayerdan
     * izlashni bilmasdi (qadoqlash javoni ko'rinardi, lekin buyum u yerdan
     * allaqachon olingan).
     *
     * Tozalash buyum JISMONAN chiqib ketganda bo'ladi — `confirmDispatch`
     * (`workshopReleasedAt`) va mijoz o'zi olib ketganda.
     */

    const RETRIEVABLE = new Set<OrderLifecycleStatus>([
      OrderLifecycleStatus.PACKAGED,
      OrderLifecycleStatus.PENDING_STORAGE,
      OrderLifecycleStatus.IN_STORAGE,
    ]);
    // Ombordan olish, buyum holatlari, tayinlash va jurnal —
    // bitta atomar yozuv.
    await this.dataSource.transaction(async (manager) => {
      for (const item of order.items) {
        if (RETRIEVABLE.has(item.itemStatus)) {
          const fromStatus = item.itemStatus;
          item.itemStatus = OrderLifecycleStatus.READY_FOR_DELIVERY;
          await manager.save(item);
          await this.activityLogService.log(
            {
              orderId: order.id,
              activityType: OrderActivityType.ITEM_STATUS_CHANGED,
              orderItemId: item.id,
              shortId: item.shortId,
              fromStatus,
              toStatus: OrderLifecycleStatus.READY_FOR_DELIVERY,
              performedById: user?.userId ?? null,
              performedByRole: user?.role ?? UserRole.OPERATOR,
            },
            manager,
          );
        }
      }

      await manager.save(order);
      await this.support.syncOrderStatus(order.id, user, manager);

      /*
       * «Ombordan olindi» BU YERDA yozilmaydi.
       *
       * Bu qadam — operatorning rejasi, gilam esa hali javonda: uni
       * sexdan beruvchi keyinroq olib chiqadi. Hodisa aynan o'sha
       * paytda yoziladi (`confirmDispatch` → `workshopReleasedAt`).
       */

      const resolvedDriverId =
        dto.deliveryDriverId !== undefined
          ? dto.deliveryDriverId
          : order.deliveryDriverId;
      const driver = resolvedDriverId
        ? await this.support.findUserSummary(resolvedDriverId)
        : null;
      await this.activityLogService.log(
        {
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
        },
        manager,
      );
    });

    return this.support.findOne(order.id);
  }

  async requestStorage(id: string, dto: RequestStorageDto, user: AuthUser) {
    const order = await this.support.loadOrderWithItems(id);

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

    // Rejalashtirilgan VAQT tozalanadi — omborga qo'yish rejani bekor qiladi.
    // Lekin yaratishda («yetkazuvchi ham shu haydovchi») yoki oldin
    // tanlangan delivery_driver_id SAQLANADI: u hali reja emas, keyinroq
    // ombordan rejalashtirishda taklif qilinadi. Haydovchini ham o'chirish
    // operatorni qayta tanlashga majbur qilardi.
    order.deliveryScheduledAt = null;
    order.storageReason = dto.storageReason?.trim() || null;
    order.expectedRetrievalAt = dto.expectedRetrievalAt
      ? new Date(dto.expectedRetrievalAt)
      : null;
    order.status = OrderLifecycleStatus.PENDING_STORAGE;

    await this.support.moveOrderItems(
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

    return this.support.findOne(order.id);
  }

  /**
   * Case 3 — Haydovchi mijozda: mijoz qabul qilmadi, buyum omborga qaytadi.
   * Manba: OUT_FOR_DELIVERY. Buyumlar sexga qaytadi va PENDING_INTAKE ga o'tadi —
   * admin/qadoqlovchi qabul qilib, taqdirini (ombor/qayta yuvish/qayta rejalashtirish)
   * belgilaydi (confirmIntake).
   */

  /**
   * Case 3 — Haydovchi mijozda: mijoz qabul qilmadi, buyum omborga qaytadi.
   * Manba: OUT_FOR_DELIVERY. Buyumlar sexga qaytadi va PENDING_INTAKE ga o'tadi —
   * admin/qadoqlovchi qabul qilib, taqdirini (ombor/qayta yuvish/qayta rejalashtirish)
   * belgilaydi (confirmIntake).
   */
  async returnToStorage(id: string, dto: ReturnToStorageDto, user: AuthUser) {
    const order = await this.support.loadOrderWithItems(id);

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
    order.deliveryEnRouteAt = null;
    order.intakeReason = OrderIntakeReason.NOT_ACCEPTED;
    // Haydovchi taqdirni tanladi (bilmasa null — admin hal qiladi).
    order.intakeDisposition = dto.disposition ?? null;
    order.status = OrderLifecycleStatus.PENDING_INTAKE;

    /*
     * HAYDOVCHI BIRIKTIRILGAN QOLADI.
     *
     * Sexdan chiqishda ikki tomon tasdiqlaydi, qaytishda esa buyurtma
     * «qaytardim» bosilishi bilan haydovchidan uzilardi — gilam mashinada
     * turgan bo'lsa ham tizimda hech kimda bo'lmay qolardi. Endi u
     * haydovchining «yo'lda» ro'yxatida «sex tasdiqlashini kutmoqda» bo'lib
     * turadi (bekor qilish mumkin), uzilish esa faqat qabul tasdiqlanganda.
     */
    order.returnHandedAt = new Date();
    order.returnHandedById = user.userId;

    await this.support.moveOrderItems(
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
        // Kelib chiqish — qabulda «qayerga qaytaramiz?» shu bilan hal
        // bo'ladi (ombordan chiqqan bo'lsa joy taklif qilinadi).
        previousWarehouseLocation: order.previousWarehouseLocation,
      },
    });

    return this.support.findOne(order.id);
  }

  /**
   * Haydovchi «sexga qaytardim» ni BEKOR qiladi — sex hali tasdiqlamagan.
   *
   * Gilam mashinasida, ya'ni u yana mijozga urinib ko'rishi mumkin. Sexdan
   * chiqishdagi `undoWorkshopDispatch` ning oynasi: tasdiqlanmagan
   * topshirish qaytariladi.
   */
  async undoReturnHandover(id: string, user: AuthUser) {
    const order = await this.support.loadOrderWithItems(id);

    if (!order.returnHandedAt) {
      throw new BadRequestException('Bu buyurtma sexga qaytarilmagan');
    }
    if (order.deliveryDriverId && order.deliveryDriverId !== user.userId) {
      throw new ForbiddenException('Bu yetkazish vazifasi sizga tayinlanmagan');
    }
    if (order.status !== OrderLifecycleStatus.PENDING_INTAKE) {
      throw new BadRequestException(
        'Sex allaqachon qabul qildi — bekor qilib bo‘lmaydi',
      );
    }

    // Qabul qiluvchi ish boshlagan bo'lsa (biror buyum qabul qilingan yoki
    // «kelmadi» deb belgilangan) — bekor qilish tarixni buzadi.
    // Pickup undo bilan BIR XIL qoida: faqat order.status ga qarasak sex
    // bitta buyumni qabul qilgan holda ham haydovchi bekor qila olardi.
    const live = liveOrderItems(order.items ?? []);
    const allPending =
      live.length > 0 &&
      live.every((i) => i.itemStatus === OrderLifecycleStatus.PENDING_INTAKE);
    if (!allPending || live.length !== (order.items ?? []).length) {
      throw new BadRequestException(
        'Sex allaqachon qabul qila boshlagan — bekor qilib bo‘lmaydi',
      );
    }

    order.returnHandedAt = null;
    order.returnHandedById = null;
    order.intakeReason = null;
    order.intakeDisposition = null;
    order.status = OrderLifecycleStatus.OUT_FOR_DELIVERY;

    await this.support.moveOrderItems(
      order,
      [OrderLifecycleStatus.PENDING_INTAKE],
      OrderLifecycleStatus.OUT_FOR_DELIVERY,
      user,
    );
    await this.orderRepo.save(order);

    await this.activityLogService.log({
      orderId: order.id,
      activityType: OrderActivityType.RETURN_HANDOVER_UNDONE,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: { itemCount: order.items.length },
    });

    return this.support.findOne(order.id);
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
    const order = await this.support.getOrderForDriverAction(
      id,
      user,
      'delivery',
    );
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

    const { category, extras, note } = this.support.resolveRewashCategories(
      dto.category,
      dto.extraCategories,
      dto.note,
    );
    const photos = dto.photos ?? [];
    // Yo‘qolgan/bekor buyum «qaytarilmagan» emas — u allaqachon oqimdan
    // chiqqan. Ularni sanasak bitta tirik buyumni qaytarganda ham split
    // ochilib, hammasi qaytarilganda esa asosiy buyurtma faqat `lost`
    // bilan ochiq qolib ketardi.
    const outForDelivery = liveOrderItems(fullOrder.items).filter(
      (i) => i.itemStatus === OrderLifecycleStatus.OUT_FOR_DELIVERY,
    );
    const allReturned = reworkItems.length === outForDelivery.length;

    // Ba'zi buyum qaytarilsa — ularni sub-buyurtmaga ajratamiz. Aks holda
    // buyumlar shu buyurtmada qoladi.
    let targetOrderId = fullOrder.id;

    // Rework buyumlarini SEXGA QABUL (PENDING_INTAKE) holatiga o'tkazamiz — QUEUED ga
    // emas: avval admin/qadoqlovchi qabul qiladi (confirmIntake), keyin yuvish navbatiga
    // tushadi.
    //
    // Haq/KPI — DARROV bekor: qaror aniq (qayta yuvish), qabulni kutib turish
    // yuvuvchi/qadoqlovchiga soxta «bajarilgan» kredit qoldirardi. Yuvuvchi
    // yozuvlari esa QABULDA tozalanadi — bildirishnoma uchun washerIds hali
    // kerak. splitItemsIntoSubOrder buyum orderId sini o'zgartirgani uchun
    // uni ham qayta o'rnatamiz.
    await this.dataSource.transaction(async (manager) => {
      if (!allReturned) {
        const subOrder = await this.splitItemsIntoSubOrder(
          fullOrder,
          reworkItems,
          manager,
        );
        targetOrderId = subOrder.id;
      }

      for (const item of reworkItems) {
        item.orderId = targetOrderId;
        // TypeORM ManyToOne: `item.order` hali ota-buyurtmani ushlab tursa,
        // save() orderId ni qayta otaga yozib, splitni bekor qilardi.
        delete (item as { order?: Order }).order;
        item.itemStatus = OrderLifecycleStatus.PENDING_INTAKE;
        item.isRewash = true;
        item.kpiCounted = false;
        item.rewashRequestedById = user.userId;
        item.rewashRequestedByRole = user.role;
        // Qayta yuvish sababi — intake NUQSON (defectNote/defectPhotos) dan alohida.
        item.rewashReason = note;
        item.rewashCategory = category;
        item.rewashExtraCategories = extras;
        item.rewashPhotos = photos;
        clearItemStageLocations(item);
        await manager.save(item);
        // Eski yuvish/qadoqlash ish yozuvlari KPI/maoshga kirmasin.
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
      }
      // Ota-buyurtma xotirasidan ham olib tashlash — sync/recalc noto‘g‘ri
      // ro‘yxatni ko‘rmasin.
      if (!allReturned) {
        fullOrder.items = fullOrder.items.filter((i) => !idSet.has(i.id));
      }
      // Qabul kutilayotgan (rework buyumlar bo'lgan) buyurtmaga intakeReason qo'yiladi:
      // to'liq qaytishda — asosiy buyurtma; qisman qaytishda — faqat sub-buyurtma
      // (asosiy buyurtma qabul qilingan buyumlar bilan yetkazishda qoladi).
      if (allReturned) {
        fullOrder.deliveryDriverId = null;
        fullOrder.deliveryDriver = null;
        fullOrder.deliveryScheduledAt = null;
        fullOrder.deliveryEnRouteAt = null;
        fullOrder.intakeReason = OrderIntakeReason.REWORK;
        Object.assign(fullOrder, clearedOutboundDispatchFields());
      }
      await manager.save(fullOrder);
      if (targetOrderId !== fullOrder.id) {
        await manager.update(
          Order,
          { id: targetOrderId, companyId },
          { intakeReason: OrderIntakeReason.REWORK },
        );
      }

      // Summalar va statuslarni buyum holatlariga moslaymiz.
      await this.support.recalculateOrderTotal(fullOrder.id, manager);
      await this.support.syncOrderStatus(fullOrder.id, user, manager);
      if (targetOrderId !== fullOrder.id) {
        await this.support.recalculateOrderTotal(targetOrderId, manager);
        await this.support.syncOrderStatus(targetOrderId, user, manager);
      }

      // Buyum sexga keldi — admin/qadoqlovchiga «qabul qiling» bildirishnomasi.
      // Mijoz qabul qilmagan buyum — alohida hodisa turi. Ilgari bu oddiy
      // INTAKE_PENDING deb yozilardi va tarixda «Sexga keldi» bo'lib ko'rinardi,
      // ya'ni mijoz rad etgani bilinmasdi.
      await this.activityLogService.log(
        {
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
        },
        manager,
      );
    });

    return this.support.findOne(fullOrder.id);
  }

  /**
   * Qadoqlovchi buyurtmani jismonan skladga joylashtiradi va joyni kiritadi.
   * Manba: PENDING_STORAGE → IN_STORAGE. Eslatma (follow-up) yaratiladi.
   */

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
      COMPANY_ACTIONS.WAREHOUSE_DISPATCH,
    );
    if (!canPlace) {
      throw new ForbiddenException("Omborga joylashtirishga ruxsat yo'q");
    }

    const order = await this.support.loadOrderWithItems(id);

    if (order.status !== OrderLifecycleStatus.PENDING_STORAGE) {
      throw new BadRequestException(
        "Faqat omborga qo'yish kutilayotgan buyurtmani tasdiqlash mumkin",
      );
    }

    // Joy yozildi — kelib chiqish xotirasi ishlatilib bo'ldi.
    order.previousWarehouseLocation = null;
    order.warehouseLocation =
      await this.companyFieldRules.normalizeWarehouseLocation(
        order.companyId,
        dto.warehouseLocation,
        'Ombordagi joyni tanlang',
      );
    order.storedAt = new Date();
    order.storedById = user.userId;
    if (dto.expectedRetrievalAt) {
      order.expectedRetrievalAt = new Date(dto.expectedRetrievalAt);
    }
    order.status = OrderLifecycleStatus.IN_STORAGE;

    await this.support.moveOrderItems(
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

    return this.support.findOne(order.id);
  }

  /**
   * Case 5 — Ombordagi buyurtma ma'lumotini yangilash (mijoz yana kechiktirdi,
   * joy o'zgardi va h.k.). Eslatma sanasi ham yangilanadi.
   */

  /**
   * Case 5 — Ombordagi buyurtma ma'lumotini yangilash (mijoz yana kechiktirdi,
   * joy o'zgardi va h.k.). Eslatma sanasi ham yangilanadi.
   */
  async updateStorage(id: string, dto: UpdateStorageDto, user: AuthUser) {
    const order = await this.support.loadOrderWithItems(id);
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

    return this.support.findOne(order.id);
  }

  /**
   * Sexdagi joyni keyin o'zgartirish — buyumlar bir joydan boshqasiga ko'chsa.
   * Ruxsat qabul huquqi bilan bir xil: kim joyni yozadi, o'sha tuzatadi.
   */

  /**
   * Yetkazish ochiq navbatidan egallash — olib kelishdagi `claimPickup` bilan
   * bir xil: atomar (delivery_driver_id IS NULL), davomat + ish haqi tayyorligi.
   * Sexdan berish (`releaseWorkshop`) faqat TAYINLANGAN haydovchiga ruxsat
   * beradi; shuning uchun pool'dan avval shu qadam kerak.
   */
  async claimDelivery(orderId: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');
    if (order.fulfillmentMode === OrderFulfillmentMode.ON_SITE) {
      throw new BadRequestException(
        'Bu buyurtma joyida yuvish — haydovchi yetkazishi yo‘q',
      );
    }
    if (order.deliveryMode === OrderLogisticsMode.CUSTOMER) {
      throw new BadRequestException(
        'Bu buyurtmada yetkazishni mijozning o‘zi qiladi',
      );
    }
    await this.attendance.assertCanStartWork(companyId, user.userId);
    await this.payReadiness.assertCanWork(
      companyId,
      [user.userId],
      user.userId,
    );
    if (order.status !== OrderLifecycleStatus.READY_FOR_DELIVERY) {
      throw new BadRequestException(
        'Faqat yetkazishga tayyor buyurtmani olish mumkin',
      );
    }
    if (order.deliveryDriverId && order.deliveryDriverId !== user.userId) {
      throw new ForbiddenException('Buyurtma boshqa haydovchiga tayinlangan');
    }
    if (order.deliveryDriverId === user.userId) {
      return this.support.findOne(orderId);
    }

    const result = await this.orderRepo.update(
      {
        id: orderId,
        companyId,
        status: OrderLifecycleStatus.READY_FOR_DELIVERY,
        deliveryDriverId: IsNull(),
      },
      {
        deliveryDriverId: user.userId,
        deliveryDriverAssignedAt: new Date(),
      },
    );

    if (!result.affected) {
      const fresh = await this.orderRepo.findOne({
        where: { id: orderId, companyId },
      });
      if (fresh?.deliveryDriverId && fresh.deliveryDriverId !== user.userId) {
        throw new ForbiddenException('Buyurtma boshqa haydovchiga tayinlangan');
      }
      if (fresh?.deliveryDriverId === user.userId) {
        return this.support.findOne(orderId);
      }
      throw new BadRequestException(
        'Faqat yetkazishga tayyor buyurtmani olish mumkin',
      );
    }

    await this.activityLogService.log({
      orderId,
      activityType: OrderActivityType.ORDER_CLAIMED,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: { phase: 'delivery' },
    });

    return this.support.findOne(orderId);
  }

  /** Haydovchi xato egallagan yetkazishni qaytaradi (sexdan hali olinmagan). */
  async releaseDeliveryClaim(orderId: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');
    if (order.deliveryDriverId !== user.userId) {
      throw new ForbiddenException('Bu buyurtmani siz egallamagan');
    }
    if (order.status !== OrderLifecycleStatus.READY_FOR_DELIVERY) {
      throw new BadRequestException(
        'Faqat hali sexdan olinmagan egallashni bekor qilish mumkin',
      );
    }
    if (order.workshopReleasedAt) {
      throw new BadRequestException(
        'Buyum allaqachon sexdan olingan — egallashni bekor qilib bo‘lmaydi',
      );
    }
    // Dual topshirish boshlangan — qaytarish ofis yoki undo orqali.
    if (order.workshopDispatchStaffAt || order.workshopDispatchDriverAt) {
      throw new BadRequestException(
        'Sexdan berish boshlangan — egallashni bekor qilib bo‘lmaydi',
      );
    }

    const previous = await this.support.findUserSummary(user.userId);
    order.deliveryDriverId = null;
    order.deliveryDriverAssignedAt = null;
    delete (order as { deliveryDriver?: unknown }).deliveryDriver;
    await this.dataSource.transaction(async (manager) => {
      await manager.save(order);
      await this.activityLogService.log(
        {
          orderId,
          activityType: OrderActivityType.DELIVERY_DRIVER_ASSIGNED,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: {
            phase: 'delivery',
            released: true,
            driverId: null,
            previousDriverId: user.userId,
            previousDriverName: previous?.fullName ?? null,
          },
        },
        manager,
      );
    });
    return this.support.findOne(orderId);
  }

  async startDelivery(orderId: string, user: AuthUser) {
    const order = await this.support.getOrderForDriverAction(
      orderId,
      user,
      'delivery',
    );
    if (order.status !== OrderLifecycleStatus.READY_FOR_DELIVERY) {
      throw new BadRequestException('Buyurtma yetkazishga tayyor emas');
    }
    if (!order.workshopReleasedAt) {
      const waitingStaff = !order.workshopDispatchStaffAt;
      const waitingDriver = !order.workshopDispatchDriverAt;
      throw new BadRequestException(
        waitingStaff && waitingDriver
          ? 'Avval sex berishi va haydovchi qabul qilishi kerak'
          : waitingStaff
            ? 'Sex hali buyurtmani bermagan'
            : 'Haydovchi hali qabulni tasdiqlamagan',
      );
    }

    await this.dataSource.transaction(async (manager) => {
      await this.support.assertNoOtherActiveStop(
        manager,
        order.companyId,
        user.userId,
        order.id,
      );
      await manager.update(
        OrderItem,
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
      }
      order.deliveryEnRouteAt = new Date();
      await manager.save(order);

      await this.support.syncOrderStatus(orderId, user, manager);

      await this.activityLogService.log(
        {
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
        },
        manager,
      );
    });

    return this.support.findOne(orderId);
  }

  /** Yetkazish «yo‘lda»ni bekor — buyumlar hali yetkazilmagan bo‘lsa. */

  /** Yetkazish «yo‘lda»ni bekor — buyumlar hali yetkazilmagan bo‘lsa. */
  async undoDeliveryEnRoute(orderId: string, user: AuthUser) {
    const order = await this.support.getOrderForDriverAction(
      orderId,
      user,
      'delivery',
    );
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

    // Buyumlar, buyurtma va jurnal — bitta yozuv: ilgari alohida edi va
    // yarmida yiqilsa buyumlar «tayyor», buyurtma esa «yo'lda» qolardi.
    await this.dataSource.transaction(async (manager) => {
      await manager.update(
        OrderItem,
        {
          orderId: order.id,
          companyId: order.companyId,
          itemStatus: OrderLifecycleStatus.OUT_FOR_DELIVERY,
        },
        { itemStatus: OrderLifecycleStatus.READY_FOR_DELIVERY },
      );
      await manager.update(
        Order,
        { id: order.id, companyId: order.companyId },
        {
          status: OrderLifecycleStatus.READY_FOR_DELIVERY,
          deliveryEnRouteAt: null,
        },
      );
      await this.activityLogService.log(
        {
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
        },
        manager,
      );
    });

    return this.support.findOne(orderId);
  }

  /**
   * Yopilishda qoladigan qarz — to'lov moduli bilan BIR qoida
   * (`orderRemainingBalance`): kechilgan va hali tasdiqdagi kechish ham
   * ayiriladi. Ilgari `jami − to'langan` olinardi va kechish bilan to'liq
   * yopilgan buyurtma mijozga «qarz qoldi» bo'lib ketardi.
   */
  private async closingDebt(order: Order): Promise<number> {
    const pending = await this.waiverRequests.sumPendingForOrder(
      this.dataSource.manager,
      order.id,
    );
    return this.waiverRequests.orderRemainingBalance(order, pending);
  }

  async completeDelivery(orderId: string, user: AuthUser) {
    const order = await this.support.getOrderForDriverAction(
      orderId,
      user,
      'delivery',
    );
    if (order.status !== OrderLifecycleStatus.OUT_FOR_DELIVERY) {
      throw new BadRequestException('Avval yetkazishni boshlang');
    }
    await this.support.assertCustomerMapPin(order);

    const deliveredAt = new Date();
    // Faqat xotiradagi `order` ni to'ldiradi (bazaga yozmaydi).
    await this.payrollService.freezeOrderDeliveryPercent(order);
    const remaining = await this.closingDebt(order);

    await this.dataSource.transaction(async (manager) => {
      await manager.update(
        OrderItem,
        {
          orderId: order.id,
          companyId: order.companyId,
          itemStatus: OrderLifecycleStatus.OUT_FOR_DELIVERY,
        },
        { itemStatus: OrderLifecycleStatus.COMPLETED },
      );

      await manager.update(
        Order,
        { id: orderId, companyId: order.companyId },
        {
          deliveredAt,
          completedAt: deliveredAt,
          deliveryStopRank: null,
          ...(order.driverDeliveryPercent != null
            ? { driverDeliveryPercent: order.driverDeliveryPercent }
            : {}),
          ...(order.driverDeliveryFee != null
            ? { driverDeliveryFee: order.driverDeliveryFee }
            : {}),
        },
      );
      // Statusni delivered_at yozilgach sync qilamiz (sync delivered_at ni o‘chirib yubormasligi uchun).
      await this.support.syncOrderStatus(orderId, user, manager);

      await this.activityLogService.log(
        {
          orderId,
          activityType: OrderActivityType.DELIVERY_COMPLETED,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: {
            itemCount: order.items?.length ?? null,
            totalAmount: order.totalAmount,
            paidAmount: order.paidAmount,
            remainingAmount: remaining.toFixed(2),
          },
        },
        manager,
      );
    });

    // Qarz hisobi ATAYLAB commitdan keyin: u boshqa ulanishdan buyurtmalarni
    // qayta o'qiydi va hali commit bo'lmagan yopilishni ko'rmasdi.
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
          waivedAmount: order.waivedAmount,
          debt: remaining.toFixed(2),
        },
      });
    }

    return this.support.findOne(orderId);
  }

  /**
   * Mijoz o‘zi olib kelgan buyumlarni sexda yozish / sexga topshirish.
   * Haydovchi oqimiga o‘xshash:
   * 1) `lines` + pending — qoralama buyumlar (PENDING), status o‘zgarmaydi.
   * 2) qatorlarsiz — PENDING → PENDING_INTAKE (sexga topshirildi).
   * 3) pending_intake da `lines` — hali qabul qilinmagan buyumlarni tahrirlash.
   * Joy va yuvish navbati — keyin «Qabul qildim» (confirmIntake).
   */

  /**
   * Mijoz o‘zi olib ketadi: READY_FOR_DELIVERY / PACKAGED dan COMPLETED.
   * To‘lov bilan yopish — `payments.collectAtCounter` (controller orqali).
   */
  async confirmCustomerCollect(orderId: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const canDispatch = await this.companyPermissions.can(
      companyId,
      user.userId,
      user.role,
      COMPANY_ACTIONS.WAREHOUSE_DISPATCH,
    );
    if (!canDispatch) {
      throw new ForbiddenException('Mijozga berib yuborishga ruxsat yo‘q');
    }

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

    // Mijoz olib ketadi — haydovchi yo‘q, faqat sex tomoni yetarli.
    if (!order.workshopReleasedAt) {
      const now = new Date();
      await this.orderRepo.update(
        { id: orderId, companyId },
        {
          workshopDispatchStaffAt: order.workshopDispatchStaffAt ?? now,
          workshopDispatchStaffById:
            order.workshopDispatchStaffById ?? user.userId,
          workshopReleasedAt: now,
          workshopReleasedById: user.userId,
          // Buyum mijoz qo'liga o'tdi — javondan olindi, izlar tozalanadi.
          // Mijoz qabul qilgani uchun qaytish ehtimoli yo'q, lekin qoida
          // bir xil bo'lsin: joy eslab qolinadi.
          ...releasedStorageFields(order),
        },
      );
      await this.activityLogService.log({
        orderId,
        activityType: OrderActivityType.DISPATCH_CONFIRMED,
        performedById: user.userId,
        performedByRole: user.role,
        metadata: {
          dual: false,
          deliveryMode: OrderLogisticsMode.CUSTOMER,
          withCollect: true,
          itemCount: order.items?.length ?? null,
          staffById: order.workshopDispatchStaffById ?? user.userId,
          completedBy: 'staff',
        },
      });
    }

    const deliveredAt = new Date();
    const remaining = await this.closingDebt(order);
    await this.dataSource.transaction(async (manager) => {
      await manager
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

      await manager.update(
        Order,
        { id: orderId, companyId },
        { deliveredAt, completedAt: deliveredAt },
      );
      await this.support.syncOrderStatus(orderId, user, manager);

      await this.activityLogService.log(
        {
          orderId,
          activityType: OrderActivityType.CUSTOMER_COLLECTED,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: {
            itemCount: order.items?.length ?? null,
            totalAmount: order.totalAmount,
            paidAmount: order.paidAmount,
            remainingAmount: remaining.toFixed(2),
          },
        },
        manager,
      );
    });

    // Qarz hisobi commitdan keyin (completeDelivery dagi kabi).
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
          waivedAmount: order.waivedAmount,
          debt: remaining.toFixed(2),
        },
      });
    }

    return this.support.findOne(orderId);
  }

  /**
   * Olib kelish / yetkazish usulini o‘zgartirish (haydovchi ↔ mijoz).
   * Reja yuvishdan keyin ham o‘zgarishi mumkin.
   */

  /**
   * Olib kelish / yetkazish usulini o‘zgartirish (haydovchi ↔ mijoz).
   * Reja yuvishdan keyin ham o‘zgarishi mumkin.
   */
  async updateLogisticsMode(
    orderId: string,
    dto: UpdateLogisticsModeDto,
    user: AuthUser,
  ) {
    await this.support.assertCanCorrectOrder(user);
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
    // Buyum holatlari xotirada o'zgartiriladi, bazaga esa quyida — buyurtma
    // va jurnal bilan bitta tranzaksiyada yoziladi.
    const itemsToPersist: OrderItem[] = [];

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
          itemsToPersist.push(item);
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
          itemsToPersist.push(item);
        }
      }
      changes.deliveryMode = { from: previous, to: dto.deliveryMode };
    }

    if (!Object.keys(changes).length) {
      return this.support.findOne(orderId);
    }

    await this.dataSource.transaction(async (manager) => {
      if (itemsToPersist.length) {
        await manager.save(itemsToPersist);
      }
      await manager.save(order);
      if (changes.deliveryMode) {
        await this.support.syncOrderStatus(orderId, user, manager);
      }

      await this.activityLogService.log(
        {
          orderId,
          activityType: OrderActivityType.LOGISTICS_MODE_CHANGED,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: changes,
        },
        manager,
      );
    });

    return this.support.findOne(orderId);
  }

  async splitItemsIntoSubOrder(
    order: Order,
    splitItems: OrderItem[],
    manager?: EntityManager,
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
        order.fulfillmentMode,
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

    // Shartli kelishilgan narx («50 m² dan») JAMI hajmga qaraydi. Ajratishda
    // hajm allaqachon yakunlangan (buyumlar qadoqlangan), lekin ikkala
    // buyurtma alohida sanalsa har biri chegaradan tushib, mijoz kelishilgan
    // narxni yo'qotardi. Shuning uchun HOZIR amaldagi narx ikkalasida ham
    // shartsiz qoida bo'lib qotiriladi.
    const frozenRules =
      order.servicePriceOverrides?.map((row) => ({
        serviceId: row.serviceId,
        unitPrice: row.unitPrice,
        minQuantity: null,
      })) ?? null;

    const run = async (manager: EntityManager): Promise<Order> => {
      order.servicePriceRules = frozenRules;
      await manager.update(
        Order,
        { id: order.id },
        { servicePriceRules: frozenRules },
      );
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
        servicePriceRules: frozenRules,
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
    };

    return manager ? run(manager) : this.dataSource.transaction(run);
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

    // Asosiy buyurtmada qoladigan buyumlar. Chiqib ketgani hisobga
    // kirmaydi: aks holda «kamida bitta buyum qolsin» sharti bekor
    // qilingan buyum bilan ham qanoatlantirilib, asosiy buyurtma bo'sh
    // qolib ketardi.
    const notReadyItems = liveOrderItems(order.items).filter(
      (item) => !dto.readyItemIds.includes(item.id),
    );

    if (!notReadyItems.length) {
      throw new BadRequestException(
        "Barcha buyumlarni ajratib bo'lmaydi — asosiy buyurtmada kamida bitta buyum qolishi kerak",
      );
    }

    const savedSubOrder = await this.dataSource.transaction(async (manager) => {
      const sub = await this.splitItemsIntoSubOrder(order, readyItems, manager);

      // Ikkala buyurtma summasini buyumlardan qayta hisoblaymiz (chegirma bilan)
      // va statuslarini buyum holatlariga moslaymiz.
      await this.support.recalculateOrderTotal(order.id, manager);
      await this.support.recalculateOrderTotal(sub.id, manager);
      await this.support.syncOrderStatus(order.id, user, manager);
      await this.support.syncOrderStatus(sub.id, user, manager);

      await this.activityLogService.log(
        {
          orderId: order.id,
          activityType: OrderActivityType.ORDER_SPLIT,
          performedById: user?.userId ?? null,
          performedByRole: user?.role ?? null,
          metadata: {
            subOrderId: sub.id,
            subOrderNumber: sub.orderNumber,
            itemCount: readyItems.length,
          },
        },
        manager,
      );

      return sub;
    });

    return {
      originalOrder: await this.support.findOne(order.id),
      subOrder: await this.support.findOne(savedSubOrder.id),
    };
  }

  /**
   * «Mashinada»dagi yetkazishlar tartibini saqlash.
   * Ro‘yxat — haydovchining OCHIQ (sexdan olingan, hali topshirilmagan)
   * buyurtmalarining yangi ketma-ketligi.
   */
  async reorderDeliveryStops(user: AuthUser, orderIds: string[]) {
    const companyId = this.tenantService.requireCompanyId();
    const indexed = reindexDeliveryStops(orderIds);
    if (indexed.length === 0) {
      throw new BadRequestException('Tartib bo‘sh');
    }
    const open = await this.openDeliveryStops(companyId, user.userId);
    const openIds = new Set(open.map((o) => o.id));
    if (indexed.length !== open.length) {
      throw new BadRequestException(
        'Reys tartibida barcha mashinadagi buyurtmalar bo‘lishi kerak',
      );
    }
    for (const { orderId } of indexed) {
      if (!openIds.has(orderId)) {
        throw new ForbiddenException('Buyurtma sizning reysingizda emas');
      }
    }
    await this.dataSource.transaction(async (manager) => {
      for (const { orderId, rank } of indexed) {
        await manager.update(
          Order,
          { id: orderId, companyId },
          { deliveryStopRank: rank },
        );
      }
    });
    return { ok: true as const, orderIds: indexed.map((x) => x.orderId) };
  }

  /** Bitta manzilni yuqoriga yoki pastga surish. */
  async moveDeliveryStop(
    orderId: string,
    user: AuthUser,
    direction: 'up' | 'down',
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const open = await this.openDeliveryStops(companyId, user.userId);
    const orderedIds = open
      .sort((a, b) => {
        const ra = a.deliveryStopRank ?? 1_000_000;
        const rb = b.deliveryStopRank ?? 1_000_000;
        if (ra !== rb) return ra - rb;
        return a.orderNumber - b.orderNumber;
      })
      .map((o) => o.id);
    const next = moveDeliveryStop(orderedIds, orderId, direction);
    if (!next) {
      throw new BadRequestException(
        direction === 'up'
          ? 'Allaqachon birinchi manzil'
          : 'Allaqachon oxirgi manzil',
      );
    }
    return this.reorderDeliveryStops(user, next);
  }

  /**
   * Mashinadagi yetkazishlarni yo‘l bo‘yicha qisqa tartibga solish.
   * Pinli manzillar — OSRM (yoki taxmin) + NN/2-opt; pinsizlar oxirida
   * avvalgi tartibda qoladi (ularni taxmin qilib yolg‘on yo‘l qurmaslik).
   */
  async optimizeDeliveryStops(user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const rows: Array<{
      id: string;
      order_number: number;
      delivery_stop_rank: number | null;
      delivery_scheduled_at: Date | null;
      lat: string | null;
      lng: string | null;
    }> = await this.dataSource.query(
      `SELECT o.id, o.order_number, o.delivery_stop_rank, o.delivery_scheduled_at,
              COALESCE(o.service_location_lat, c.location_lat)::text AS lat,
              COALESCE(o.service_location_lng, c.location_lng)::text AS lng
         FROM orders o
         JOIN customers c ON c.id = o.customer_id
        WHERE o.company_id = $1
          AND o.delivery_driver_id = $2
          AND o.delivered_at IS NULL
          AND o.workshop_released_at IS NOT NULL
        ORDER BY COALESCE(o.delivery_stop_rank, 1000000) ASC,
                 o.order_number ASC`,
      [companyId, user.userId],
    );

    if (rows.length < 2) {
      throw new BadRequestException(
        'Optimal tartib uchun mashinada kamida 2 ta buyurtma bo‘lishi kerak',
      );
    }

    const withPin: Array<{
      id: string;
      orderNumber: number;
      scheduledAt: Date | null;
      point: LatLng;
    }> = [];
    const withoutPin: string[] = [];
    for (const r of rows) {
      const lat = Number(r.lat);
      const lng = Number(r.lng);
      if (
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        !(lat === 0 && lng === 0)
      ) {
        withPin.push({
          id: r.id,
          orderNumber: r.order_number,
          scheduledAt: r.delivery_scheduled_at
            ? new Date(r.delivery_scheduled_at)
            : null,
          point: { lat, lng },
        });
      } else {
        withoutPin.push(r.id);
      }
    }

    if (withPin.length < 2) {
      throw new BadRequestException(
        'Optimal tartib uchun kamida 2 ta manzilda xarita nuqtasi bo‘lishi kerak',
      );
    }

    const points = withPin.map((s) => s.point);
    const legs = await this.routing.matrix(points, points);
    const cost = minutesCostMatrix(legs);

    const start = await this.optimizeStartPoint(companyId, user.userId);
    let startCost: number[] | null = null;
    if (start) {
      const startLegs = await this.routing.matrix([start], points);
      startCost = (startLegs[0] ?? []).map((leg) => leg.minutes);
    }

    // Mijoz bilan kelishilgan vaqt — tartibning qat'iy qismi (`planTimedRoute`).
    const now = Date.now();
    const plan = planTimedRoute(
      cost,
      startCost,
      withPin.map((w) =>
        w.scheduledAt ? (w.scheduledAt.getTime() - now) / 60_000 : null,
      ),
    );
    const optimizedIds = [
      ...plan.order.map((i) => withPin[i].id),
      ...withoutPin,
    ];
    const saved = await this.reorderDeliveryStops(user, optimizedIds);
    return {
      ...saved,
      // Kelishilgan vaqtga ulgurmaydiganlar — haydovchi mijozga oldindan aytsin.
      late: plan.late.map((i) => ({
        orderId: withPin[i].id,
        orderNumber: withPin[i].orderNumber,
        scheduledAt: withPin[i].scheduledAt!.toISOString(),
        etaAt: new Date(now + plan.arrival[i] * 60_000).toISOString(),
      })),
    };
  }

  /** Haydovchi joyi (4 soatgacha) → sex joyi. */
  private async optimizeStartPoint(
    companyId: string,
    driverId: string,
  ): Promise<LatLng | null> {
    const fixes: Array<{ lat: number; lng: number; recorded_at: Date }> =
      await this.dataSource.query(
        `SELECT lat, lng, recorded_at
           FROM driver_location_points
          WHERE company_id = $1 AND user_id = $2
          ORDER BY recorded_at DESC
          LIMIT 1`,
        [companyId, driverId],
      );
    const fix = fixes[0];
    if (fix) {
      const age = Date.now() - new Date(fix.recorded_at).getTime();
      const lat = Number(fix.lat);
      const lng = Number(fix.lng);
      if (
        age <= OPTIMIZE_DRIVER_FIX_MAX_AGE_MS &&
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        !(lat === 0 && lng === 0)
      ) {
        return { lat, lng };
      }
    }

    const company = await this.dataSource.getRepository(Company).findOne({
      where: { id: companyId },
      select: ['id', 'attendanceRules'],
    });
    const loc = company
      ? resolveAttendanceRules(company.attendanceRules).location
      : null;
    if (!loc) return null;
    return { lat: loc.lat, lng: loc.lng };
  }

  private async openDeliveryStops(
    companyId: string,
    driverId: string,
  ): Promise<
    Array<{ id: string; orderNumber: number; deliveryStopRank: number | null }>
  > {
    return this.orderRepo.find({
      where: {
        companyId,
        deliveryDriverId: driverId,
      },
      select: ['id', 'orderNumber', 'deliveryStopRank', 'workshopReleasedAt', 'deliveredAt'],
    }).then((rows) =>
      rows.filter((o) => o.workshopReleasedAt && !o.deliveredAt),
    );
  }
}
