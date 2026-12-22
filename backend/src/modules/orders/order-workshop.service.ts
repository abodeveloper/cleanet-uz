import { dryReadyAtOf } from '../../common/utils/drying-ready.util';
import { loadPlaceAreaNames } from '../../common/utils/place-area-names.util';
import { itemPlaceOf, placeStageOf } from '../../common/utils/item-place.util';
import {
  DEFAULT_AREA_ID,
  type PlaceStage,
} from '../../common/settings/place-areas';
import { OrderLabelService } from './order-label.service';
import { proofStepForStatus } from './item-label-rules';
import { unconditionalOverrides } from '../../common/utils/price-rules.util';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import {
  UserRole,
  OrderLifecycleStatus,
  ServiceUnitType,
  OrderActivityType,
  WorkLogRole,
  WorkLogStatus,
  OrderLogisticsMode,
  OrderFulfillmentMode,
  RewashCategory,
} from '../../common/enums';
import {
  resolveAgreedUnitPrice,
  resolveItemUnitPrice,
} from '../../common/utils/order-pricing.util';
import { AuthUser } from '../../common/interfaces/auth.interface';
import { OrderLifecycleService } from '../../common/services/order-lifecycle.service';
import { OrderActivityLogService } from '../../common/services/order-activity-log.service';
import { TenantService } from '../../common/services/tenant.service';
import { clearItemStageLocations } from '../../common/utils/item-stage-locations.util';
import { releasedStorageFields } from '../../common/utils/order-storage.util';
import { CompanyPermissionsService } from '../../common/services/company-permissions.service';
import { CompanyFieldRulesService } from '../../common/services/company-field-rules.service';
import { CompanyTimingsService } from '../../common/services/company-timings.service';
import { COMPANY_ACTIONS } from '../../common/permissions/action-permissions';
import { OrderItem } from '../../entities/order-item.entity';
import { OrderItemWasher } from '../../entities/order-item-washer.entity';
import { OrderItemPackager } from '../../entities/order-item-packager.entity';
import { OrderItemWork } from '../../entities/order-item-work.entity';
import { OrderItemWorkLog } from '../../entities/order-item-work-log.entity';
import { Order } from '../../entities/order.entity';
import { User } from '../../entities/user.entity';
import { Service } from '../../entities/service.entity';
import { applyItemStageTimestamps } from '../../common/utils/stage-timing.util';
import {
  canPerformPackLabor,
  canPerformWashLabor,
  workshopSidesOf,
  type WorkshopLaborSide,
} from '../../common/utils/workshop-labor.util';
import {
  actAsWorkshop,
  assertWashLine,
  assertWorksDone,
} from '../../common/utils/workshop-worker';
import { OrderSupportService } from './order-support.service';
import { nextDeliveryStopRank } from './delivery-route';
import {
  MeasureAndWashDto,
  PackageItemDto,
  CompleteWashDto,
  SetDryingPlaceDto,
  SetItemPlaceDto,
  SetDryingTimeDto,
  StartPackagingDto,
  RewashItemDto,
  UpdateItemStatusDto,
} from './dto/order.dto';
import { PayReadinessService } from '../payroll/pay-readiness.service';
import { AttendanceService } from '../attendance/attendance.service';

const LABOR_SIDE_BY_STATUS: Partial<
  Record<OrderLifecycleStatus, WorkshopLaborSide>
> = {
  [OrderLifecycleStatus.WASHING]: 'wash',
  [OrderLifecycleStatus.WASHED]: 'wash',
  [OrderLifecycleStatus.PACKAGING]: 'pack',
  [OrderLifecycleStatus.PACKAGED]: 'pack',
};

const PLACE_EMPTY: Record<PlaceStage, string> = {
  intake: "Buyum tsexning qaysi joyiga qo'yilganini tanlang",
  drying: 'Quritish joyini tanlang',
  rack: 'Javonni tanlang',
};
const PLACE_MOVED: Record<PlaceStage, string> = {
  intake: 'Qabul joyi faqat yuvish navbatidagi buyumda yoziladi',
  drying: 'Joy faqat yuvilgan, hali qadoqlashga olinmagan buyumda o‘zgaradi',
  rack: 'Javon faqat qadoqlangan, hali olib ketilmagan buyumda yoziladi',
};

/**
 * SEX oqimi: o'lchash, yuvish, quritish, qadoqlash va jamoa (yuvuvchi/
 * qadoqlovchi) boshqaruvi.
 *
 * Joyida yuvishdan (`order-on-site.service.ts`) ATAYLAB ajratilgan —
 * bosqichlar boshqacha va ikkalasini bir joyda saqlash har ikkalasini ham
 * o'qishni qiyinlashtirardi.
 */
@Injectable()
export class OrderWorkshopService {
  constructor(
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(OrderItem)
    private readonly itemRepo: Repository<OrderItem>,
    @InjectRepository(OrderItemWasher)
    private readonly itemWasherRepo: Repository<OrderItemWasher>,
    @InjectRepository(OrderItemPackager)
    private readonly itemPackagerRepo: Repository<OrderItemPackager>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly tenantService: TenantService,
    private readonly companyPermissions: CompanyPermissionsService,
    private readonly companyFieldRules: CompanyFieldRulesService,
    private readonly companyTimings: CompanyTimingsService,
    private readonly lifecycleService: OrderLifecycleService,
    private readonly activityLogService: OrderActivityLogService,
    private readonly dataSource: DataSource,
    private readonly support: OrderSupportService,
    // Ishga qo'yish/tayinlashda ish haqi tayyorligi (`company-readiness.ts`).
    private readonly payReadiness: PayReadinessService,
    private readonly attendance: AttendanceService,
    private readonly labels: OrderLabelService,
  ) {}

  async recomputePackagerShares(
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

  async applyPackagerShares(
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

  async releaseWorkshop(orderId: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const proof = await this.labels.assertReleaseProof(orderId, user);
    /*
     * Dual topshirish — ikki odam deyarli bir vaqtda bosadi. Qulfsiz ikkalasi
     * ham ikkinchi tomonni bo'sh ko'rib `fullyReleased = false` hisoblardi:
     * ikkala belgi qo'yilib, `workshop_released_at` NULL qolardi va buyurtma
     * qotardi. Qator qulflanadi — ikkinchi so'rov birinchisini kutadi.
     */
    await this.dataSource.transaction(async (manager) => {
      await manager.query(
        'SELECT 1 FROM orders WHERE id = $1 AND company_id = $2 FOR UPDATE',
        [orderId, companyId],
      );
      await this.releaseWorkshopLocked(manager, orderId, user);
      await this.labels.consume(manager, proof);
    });
    return this.support.findOne(orderId);
  }

  private async releaseWorkshopLocked(
    manager: EntityManager,
    orderId: string,
    user: AuthUser,
  ): Promise<void> {
    const companyId = this.tenantService.requireCompanyId();
    const order = await manager.getRepository(Order).findOne({
      where: { id: orderId, companyId },
      relations: ['items'],
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');

    if (order.fulfillmentMode !== OrderFulfillmentMode.WORKSHOP) {
      throw new BadRequestException('Bu amal faqat olib ketib yuviladigan buyurtmalar uchun');
    }
    if (order.workshopReleasedAt) {
      return;
    }

    const isCustomer = order.deliveryMode === OrderLogisticsMode.CUSTOMER;
    const canCollectStatus =
      order.status === OrderLifecycleStatus.PACKAGED ||
      order.status === OrderLifecycleStatus.READY_FOR_DELIVERY;

    if (isCustomer) {
      if (!canCollectStatus) {
        throw new BadRequestException(
          'Buyurtma hali mijozga topshirishga tayyor emas',
        );
      }
    } else if (order.status !== OrderLifecycleStatus.READY_FOR_DELIVERY) {
      throw new BadRequestException(
        'Avval yetkazishni rejalashtiring — keyin tsexdan beriladi',
      );
    }

    const canDispatch = await this.companyPermissions.can(
      companyId,
      user.userId,
      user.role,
      COMPANY_ACTIONS.WAREHOUSE_DISPATCH,
    );
    const isAssignedDriver =
      !isCustomer &&
      user.role === UserRole.DRIVER &&
      order.deliveryDriverId === user.userId;

    // Haydovchi (hatto dispatch huquqi bo‘lsa ham) faqat o‘z tomonini bosadi —
    // aks holda bitta odam dualni yolg‘ondan yopib qo‘yardi.
    const asDriver = isAssignedDriver;
    const asStaff = !asDriver && canDispatch;

    if (!asDriver && !asStaff) {
      throw new ForbiddenException(
        'Tsexdan berib yuborishga ruxsat yo‘q — huquqli xodim yoki tayinlangan haydovchi',
      );
    }

    const now = new Date();
    const patch: Partial<Order> = {};
    let partialActivity: OrderActivityType | null = null;

    if (asStaff) {
      if (order.workshopDispatchStaffAt) {
        return;
      }
      if (
        order.workshopDispatchDriverById &&
        order.workshopDispatchDriverById === user.userId
      ) {
        throw new BadRequestException(
          'Bir xil odam tsex va haydovchi tomonini tasdiqlay olmaydi',
        );
      }
      patch.workshopDispatchStaffAt = now;
      patch.workshopDispatchStaffById = user.userId;
      partialActivity = OrderActivityType.DISPATCH_STAFF_HANDED;
    } else {
      if (order.workshopDispatchDriverAt) {
        return;
      }
      if (
        order.workshopDispatchStaffById &&
        order.workshopDispatchStaffById === user.userId
      ) {
        throw new BadRequestException(
          'Bir xil odam tsex va haydovchi tomonini tasdiqlay olmaydi',
        );
      }
      patch.workshopDispatchDriverAt = now;
      patch.workshopDispatchDriverById = user.userId;
      partialActivity = OrderActivityType.DISPATCH_DRIVER_RECEIVED;
    }

    const staffDone = Boolean(
      patch.workshopDispatchStaffAt ?? order.workshopDispatchStaffAt,
    );
    const driverDone = isCustomer
      ? true
      : Boolean(
          patch.workshopDispatchDriverAt ?? order.workshopDispatchDriverAt,
        );
    const fullyReleased = staffDone && driverDone;

    // Buyum javondan JISMONAN olinadigan payt — «ombordan olindi» hodisasi
    // shu yerda yoziladi (rejalashtirishda emas: o'shanda gilam javonda
    // turadi va ombor xodimi uni ko'rib turishi kerak).
    // Joy maydoni o'chirilgan bo'lsa ham `storedAt` omborda ekanini aytadi.
    const retrievedFromStorage =
      fullyReleased && (!!order.warehouseLocation || !!order.storedAt);

    if (fullyReleased) {
      patch.workshopReleasedAt = now;
      patch.workshopReleasedById = user.userId;
      // Buyum JISMONAN javondan olindi — ombor izlari endi tozalanadi.
      // Rejalashtirishda emas, aynan shu yerda: reja paytida gilam hali
      // javonda turadi va uni olib keladigan odamga joy KERAK.
      // Joyning O'ZI eslab qolinadi: buyum qaytsa o'sha joy taklif etiladi.
      Object.assign(patch, releasedStorageFields(order));
      // Reys oxiriga qo‘shiladi — haydovchi «Mashinada»da tartibni o‘zgartiradi.
      const driverId = order.deliveryDriverId;
      if (driverId && order.deliveryStopRank == null) {
        patch.deliveryStopRank = nextDeliveryStopRank(
          await this.openDeliveryRanks(companyId, driverId, manager),
        );
      }
    }

    await manager.update(Order, { id: orderId, companyId }, patch);

    if (retrievedFromStorage) {
      await this.activityLogService.log({
        orderId,
        activityType: OrderActivityType.RETRIEVED_FROM_STORAGE,
        performedById: user.userId,
        performedByRole: user.role,
        metadata: {
          warehouseLocation: order.warehouseLocation,
          storageReason: order.storageReason,
          itemCount: order.items?.length ?? null,
        },
      }, manager);
    }

    // Ikkinchi tomon yopganda faqat yakuniy hodisa — qisman + yakuniy
    // ikkalasi ketib, «hali kutmoqda» xabari chalkashmasin.
    if (fullyReleased) {
      await this.activityLogService.log({
        orderId,
        activityType: OrderActivityType.DISPATCH_CONFIRMED,
        performedById: user.userId,
        performedByRole: user.role,
        metadata: {
          dual: !isCustomer,
          deliveryMode: order.deliveryMode,
          itemCount: order.items?.length ?? null,
          deliveryDriverId: order.deliveryDriverId,
          staffById:
            patch.workshopDispatchStaffById ?? order.workshopDispatchStaffById,
          driverById:
            patch.workshopDispatchDriverById ??
            order.workshopDispatchDriverById,
          completedBy: asStaff ? 'staff' : 'driver',
        },
      }, manager);
    } else if (partialActivity) {
      await this.activityLogService.log({
        orderId,
        activityType: partialActivity,
        performedById: user.userId,
        performedByRole: user.role,
        metadata: {
          deliveryMode: order.deliveryMode,
          itemCount: order.items?.length ?? null,
          deliveryDriverId: order.deliveryDriverId,
          waitingFor: asStaff ? 'driver' : 'staff',
        },
      }, manager);
    }

    return;
  }

  /**
   * Dualning bir tomonini bekor qilish — yo‘lga chiqilmaguncha.
   * To‘liq yopilgan bo‘lsa ham (`workshopReleasedAt`) o‘z tomonini
   * bekor qilish mumkin: yakun yechiladi, ikkinchi tomon saqlanadi.
   */

  /**
   * Dualning bir tomonini bekor qilish — yo‘lga chiqilmaguncha.
   * To‘liq yopilgan bo‘lsa ham (`workshopReleasedAt`) o‘z tomonini
   * bekor qilish mumkin: yakun yechiladi, ikkinchi tomon saqlanadi.
   */
  async undoWorkshopDispatch(orderId: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    // Berish bilan bir qulf: bekor qilish yarim yozilgan holatni ko'rmasin.
    await this.dataSource.transaction(async (manager) => {
      await manager.query(
        'SELECT 1 FROM orders WHERE id = $1 AND company_id = $2 FOR UPDATE',
        [orderId, companyId],
      );
      await this.undoWorkshopDispatchLocked(manager, orderId, user);
    });
    return this.support.findOne(orderId);
  }

  private async undoWorkshopDispatchLocked(
    manager: EntityManager,
    orderId: string,
    user: AuthUser,
  ): Promise<void> {
    const companyId = this.tenantService.requireCompanyId();
    const order = await manager.getRepository(Order).findOne({
      where: { id: orderId, companyId },
      relations: ['items'],
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');

    if (order.fulfillmentMode !== OrderFulfillmentMode.WORKSHOP) {
      throw new BadRequestException('Bu amal faqat olib ketib yuviladigan buyurtmalar uchun');
    }
    if (order.deliveryMode === OrderLogisticsMode.CUSTOMER) {
      throw new BadRequestException(
        'Mijoz o‘zi olib ketadigan buyurtmada bu amal yo‘q',
      );
    }
    if (order.status !== OrderLifecycleStatus.READY_FOR_DELIVERY) {
      throw new BadRequestException(
        'Yetkazish boshlangan — berishni bekor qilib bo‘lmaydi',
      );
    }

    const canDispatch = await this.companyPermissions.can(
      companyId,
      user.userId,
      user.role,
      COMPANY_ACTIONS.WAREHOUSE_DISPATCH,
    );
    const isAssignedDriver =
      user.role === UserRole.DRIVER && order.deliveryDriverId === user.userId;

    const asDriver = isAssignedDriver;
    const asStaff = !asDriver && canDispatch;

    if (!asDriver && !asStaff) {
      throw new ForbiddenException('Topshirishni bekor qilishga ruxsat yo‘q');
    }

    const patch: Partial<Order> = {};
    let side: 'staff' | 'driver';

    if (asStaff) {
      if (!order.workshopDispatchStaffAt) {
        throw new BadRequestException('Tsex hali topshirishni tasdiqlamagan');
      }
      patch.workshopDispatchStaffAt = null;
      patch.workshopDispatchStaffById = null;
      side = 'staff';
    } else if (order.workshopDispatchDriverAt) {
      // O‘z «Qabul qilish»ini bekor — sex yana kutadi (adashib bosgan).
      patch.workshopDispatchDriverAt = null;
      patch.workshopDispatchDriverById = null;
      side = 'driver';
    } else if (order.workshopDispatchStaffAt) {
      // Hali o‘zi olmagan — sex «berdim»ini rad etadi.
      patch.workshopDispatchStaffAt = null;
      patch.workshopDispatchStaffById = null;
      side = 'staff';
    } else {
      throw new BadRequestException('Bekor qilish uchun tasdiq yo‘q');
    }

    if (order.workshopReleasedAt) {
      patch.workshopReleasedAt = null;
      patch.workshopReleasedById = null;
      patch.deliveryStopRank = null;
      // Sex to‘liq topshirishni bekor qilsa — haydovchi qabuli ham ochiladi
      // (gilam yana sexda). Haydovchi o‘z tomonini bekor qilsa sex tomoni qoladi.
      if (asStaff) {
        patch.workshopDispatchDriverAt = null;
        patch.workshopDispatchDriverById = null;
      }
    }

    await manager.update(Order, { id: orderId, companyId }, patch);

    const rejectedByDriver = isAssignedDriver && side === 'staff';

    await this.activityLogService.log({
      orderId,
      activityType: OrderActivityType.DISPATCH_UNDONE,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        undo: true,
        undoKind: rejectedByDriver
          ? 'dispatch_staff_rejected'
          : side === 'staff'
            ? 'dispatch_staff'
            : 'dispatch_driver',
        side,
        rejectedByDriver,
        wasFullyReleased: Boolean(order.workshopReleasedAt),
        deliveryMode: order.deliveryMode,
        deliveryDriverId: order.deliveryDriverId,
        itemCount: order.items?.length ?? null,
      },
    }, manager);

    return;
  }

  async measureAndWash(itemId: string, dto: MeasureAndWashDto, user: AuthUser) {
    user = await actAsWorkshop(this.dataSource.manager, user, 'wash');
    if (!canPerformWashLabor(user.role)) {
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
    await assertWashLine(
      this.dataSource.manager,
      user,
      'wash',
      item.serviceId,
    );
    await assertWorksDone(this.dataSource.manager, item, item.order);
    const proof = await this.labels.assertItemProof(item, 'wash_start', user);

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
        service,
        unconditionalOverrides(
          item.order.servicePriceRules,
          item.order.serviceAddons,
        ),
        item.serviceId,
        item.order,
      ).toFixed(2);
    } else if (!item.unitPrice) {
      item.unitPrice = resolveItemUnitPrice(
        item,
        service,
        unconditionalOverrides(
          item.order.servicePriceRules,
          item.order.serviceAddons,
        ),
        item.serviceId,
        item.order,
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

    // Ish haqi tayyorligi ish BOSHLANISHIDA: tarif ish tugaganda
    // muzlatiladi, 0 bo'lsa keyin tuzatib bo'lmaydi.
    // Davomat: kelmasdan ishni O'ZI boshlay olmaydi (korxona yoqqan bo'lsa).
    await this.attendance.assertCanStartWork(companyId, user.userId);
    await this.payReadiness.assertCanWork(
      companyId,
      [leadId, ...helperIds],
      user.userId,
      {
        role:
          item.order?.fulfillmentMode === OrderFulfillmentMode.ON_SITE
            ? WorkLogRole.ON_SITE_WASHER
            : WorkLogRole.WASHER,
        serviceIds: [item.serviceId],
      },
    );

    item.workerId = leadId;
    item.kpiCounted = !item.isRewash;
    const fromStatus = item.itemStatus;
    applyItemStageTimestamps(item, OrderLifecycleStatus.WASHING);
    item.itemStatus = OrderLifecycleStatus.WASHING;
    await this.dataSource.transaction(async (manager) => {
      await this.support.lockItemAt(manager, item, fromStatus);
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
        await this.support.applyWasherShares(item.id, dto.shares, manager);
      } else {
        await this.support.recomputeWasherShares(item.id, manager);
      }
      await this.support.recalculateOrderTotal(item.orderId, manager);

      await this.activityLogService.log(
        {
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
            // Tarixda birlik to'g'ri chiqsin: kg buyumning vazni ham `area` da.
            unitType: service?.unitType ?? null,
            unitPrice: item.unitPrice,
          },
        },
        manager,
      );

      // Belgilangan har bir yordamchi uchun tarixga yozuv (+ o'sha yuvuvchiga bildirishnoma)
      for (const helperId of helperIds) {
        const helper = await this.support.findUserSummary(helperId);
        await this.activityLogService.log(
          {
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
          },
          manager,
        );
      }

      await this.support.syncOrderStatus(item.orderId, user, manager);
      await this.labels.consume(manager, proof);
    });

    return item;
  }

  /**
   * Berilgan ID'lardan haqiqiy, faol YUVUVCHI foydalanuvchilarni tekshiradi.
   * Noto'g'ri yoki yuvuvchi bo'lmagan ID'lar chetlab o'tiladi.
   */

  /**
   * Berilgan ID'lardan haqiqiy, faol YUVUVCHI foydalanuvchilarni tekshiradi.
   * Noto'g'ri yoki yuvuvchi bo'lmagan ID'lar chetlab o'tiladi.
   */
  async resolveWasherIds(ids: string[], companyId: string): Promise<string[]> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return [];
    const users = await this.userRepo.find({
      where: {
        id: In(unique),
        companyId,
        isActive: true,
      },
      select: ['id', 'role', 'workshopJobs'],
    });
    return users
      .filter((u) => workshopSidesOf(u).includes('wash'))
      .map((u) => u.id);
  }

  /**
   * Boshqa yuvuvchi yuvilayotgan buyumga qo'shilish uchun SO'ROV yuboradi.
   * So'rov asosiy yuvuvchi (yoki admin) tomonidan tasdiqlanmaguncha faol emas.
   */

  /**
   * Boshqa yuvuvchi yuvilayotgan buyumga qo'shilish uchun SO'ROV yuboradi.
   * So'rov asosiy yuvuvchi (yoki admin) tomonidan tasdiqlanmaguncha faol emas.
   */
  async joinWash(itemId: string, user: AuthUser) {
    user = await actAsWorkshop(this.dataSource.manager, user, 'wash');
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
        'Tsex buyumiga faqat tsex yuvuvchisi qo‘shila oladi',
      );
    }
    await assertWashLine(
      this.dataSource.manager,
      user,
      'wash',
      item.serviceId,
    );
    // Davomat: kelmasdan ishni O'ZI boshlay olmaydi (korxona yoqqan bo'lsa).
    await this.attendance.assertCanStartWork(companyId, user.userId);
    await this.payReadiness.assertCanWork(
      companyId,
      [user.userId],
      user.userId,
      {
        role: isOnSite ? WorkLogRole.ON_SITE_WASHER : WorkLogRole.WASHER,
        serviceIds: [item.serviceId],
      },
    );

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

    const joiner = await this.support.findUserSummary(user.userId);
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
      await this.support.recomputeWasherShares(item.id, manager);
      washerCount = await manager.count(OrderItemWasher, {
        where: { orderItemId: item.id, approved: true },
      });
    });

    const washer = await this.support.findUserSummary(workerId);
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
      await this.support.recomputeWasherShares(item.id, manager);
    });

    const washer = await this.support.findUserSummary(workerId);
    await this.activityLogService.log({
      orderId: item.orderId,
      activityType: OrderActivityType.WASHER_REMOVED,
      orderItemId: item.id,
      shortId: item.shortId,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        workerId,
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
        ? await this.support.resolveOnSiteWasherIds([leadWasherId], companyId)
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
      ? await this.support.resolveOnSiteWasherIds(helperCandidates, companyId)
      : await this.resolveWasherIds(helperCandidates, companyId);
    const targetActive = new Set<string>(validIds);
    targetActive.add(leadId);

    const existingById = new Map(rows.map((r) => [r.workerId, r]));
    // Faqat YANGI qo'shilayotganlar — jamoadagilar allaqachon tekshirilgan.
    await this.payReadiness.assertCanWork(
      companyId,
      [...targetActive].filter((id) => !existingById.has(id)),
      user.userId,
      {
        role: isOnSite ? WorkLogRole.ON_SITE_WASHER : WorkLogRole.WASHER,
        serviceIds: [item.serviceId],
      },
    );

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
        await this.support.applyWasherShares(item.id, shares, manager);
      } else {
        await this.support.recomputeWasherShares(item.id, manager);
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

  /**
   * Yuvuvchilarni boshqarishga ruxsat: asosiy yuvuvchi (sex yoki joyida) yoki admin.
   */
  async assertWasherManager(itemId: string, user: AuthUser) {
    user = await actAsWorkshop(this.dataSource.manager, user, 'wash');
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
    const allowedRole = isOnSite ? UserRole.ON_SITE_WASHER : UserRole.WASHER;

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
      if (isOnSite && item.order?.onSiteWasherId === user.userId) {
        return { item, companyId };
      }
    }
    throw new ForbiddenException(
      'Faqat asosiy yuvuvchi yoki admin yuvuvchilarni boshqara oladi',
    );
  }

  async completeWash(itemId: string, dto: CompleteWashDto, user: AuthUser) {
    user = await actAsWorkshop(this.dataSource.manager, user, 'wash');
    const companyId = this.tenantService.requireCompanyId();
    // Quritish joyi — buyum bo'limining hududi bo'yicha (rejim va sxema
    // o'shaniki); bo'limda quritish so'ralmasa joy yozilmaydi.
    const washed = await this.itemRepo.findOne({
      where: { id: itemId, companyId },
      select: ['id', 'serviceId', 'shortId', 'itemStatus'],
    });
    if (!washed) throw new NotFoundException('Buyum topilmadi');
    if (washed.itemStatus !== OrderLifecycleStatus.WASHING) {
      throw new BadRequestException(
        `${washed.shortId} hozir yuvilmayapti — sahifani yangilang`,
      );
    }
    // Quruq chiqqan buyum quritishga qo'yilmaydi — majburiy joy ham so'ralmaydi.
    const { code: dryingLocation, areaId: dryingAreaId } = dto?.dry
      ? { code: null, areaId: null }
      : await this.companyFieldRules.normalizeAreaPlace(
          companyId,
          'drying',
          washed.serviceId,
          dto?.dryingLocation,
          'Quritish joyini tanlang',
          // Bo'lim bir nechta quritish joyini ishlatsa — xodim tanlagani.
          dto?.dryingAreaId,
        );
    return this.updateItemStatus(
      itemId,
      {
        status: OrderLifecycleStatus.WASHED,
        dryingLocation: dryingLocation ?? undefined,
        dryingAreaId: dryingLocation
          ? (dryingAreaId ?? DEFAULT_AREA_ID)
          : undefined,
      },
      user,
      { dry: dto?.dry === true, dryingMinutes: dto?.dryingMinutes },
    );
  }

  /**
   * Yuvilgan buyum yana qancha quriydi — HOZIRDAN sanaladi: odam ushlab ko'rib
   * «yana bir soat» deydi. Vaqti to'lib navbatga o'tgan, lekin hali ho'l buyum
   * shu bilan «Qurimoqda» ga qaytadi va eslatma qayta keladi (egasi,
   * 2026-12-22). Faqat shu buyum: tur sozlamasiga tegilmaydi.
   */
  async setDryingTime(itemId: string, dto: SetDryingTimeDto, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const item = await this.itemRepo.findOne({
      where: { id: itemId, companyId },
    });
    if (!item) throw new NotFoundException('Buyum topilmadi');
    // Dazmol boshlangan bo'lsa buyum qurigan deb olingan: vaqt endi hech
    // narsani o'zgartirmaydi (`itemStepOf`), jim qabul qilish chalg'itardi.
    const taken =
      item.itemStatus !== OrderLifecycleStatus.WASHED ||
      (await this.dataSource.manager.exists(OrderItemWork, {
        where: { orderItemId: item.id, leg: 'after_wash' },
      }));
    if (taken) {
      throw new BadRequestException(
        'Qurish vaqti faqat yuvilgan, hali keyingi ishga olinmagan buyumda o‘zgaradi',
      );
    }
    const from = dryReadyAtOf(item, 0);
    const to = new Date(Date.now() + dto.minutes * 60_000);
    await this.dataSource.transaction(async (manager) => {
      await manager.update(
        OrderItem,
        { id: item.id, companyId },
        { dryReadyAt: to },
      );
      await this.activityLogService.log(
        {
          orderId: item.orderId,
          activityType: OrderActivityType.ORDER_UPDATED,
          orderItemId: item.id,
          shortId: item.shortId,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: {
            changes: {
              dryReadyAt: {
                from: from?.toISOString() ?? null,
                to: to.toISOString(),
              },
            },
          },
        },
        manager,
      );
    });
    return { dryReadyAt: to.toISOString() };
  }

  /**
   * Quriyotgan buyumning joyi keyin yoziladi yoki ko'chiriladi. Yuvuvchi joyni
   * yozmay qoldirsa (ixtiyoriy) yoki gilam boshqa ilgakka olinsa, qadoqlovchi
   * uni butun tsexdan qidirardi. Holat va vaqtlar o'zgarmaydi.
   */
  async setDryingPlace(
    itemId: string,
    dto: SetDryingPlaceDto,
    user: AuthUser,
  ) {
    const place = await this.writePlace(
      itemId,
      {
        stage: 'drying',
        location: dto.dryingLocation,
        areaId: dto.dryingAreaId,
      },
      user,
    );
    return { dryingLocation: place.code, dryingAreaId: place.areaId };
  }

  /**
   * «Joyini yozish» (egasi, 2026-12-23): joyi yozilmay qolgan buyum. Bosqichni
   * odam aytadi, server esa tekshiradi — sahifa ochiq turganda gilam javonga
   * o'tgan bo'lsa, quritish kodi javonga yozilib qolmasin.
   */
  setItemPlace(itemId: string, dto: SetItemPlaceDto, user: AuthUser) {
    return this.writePlace(itemId, dto, user);
  }

  private async writePlace(
    itemId: string,
    dto: { stage: PlaceStage; location?: string; areaId?: string },
    user: AuthUser,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const item = await this.itemRepo.findOne({
      where: { id: itemId, companyId },
      relations: ['order'],
    });
    if (!item) throw new NotFoundException('Buyum topilmadi');
    const moved = new BadRequestException(PLACE_MOVED[dto.stage]);
    if (
      item.itemStatus === OrderLifecycleStatus.WASHING ||
      placeStageOf(item, item.order) !== dto.stage
    ) {
      throw moved;
    }
    const place = await this.companyFieldRules.normalizeAreaPlace(
      companyId,
      dto.stage,
      item.serviceId,
      dto.location,
      PLACE_EMPTY[dto.stage],
      dto.areaId,
    );
    // Sozlamada o'chirilgan joy jim tashlanmasin: odam yozdim deb o'ylaydi.
    if (dto.location?.trim() && !place.code) {
      throw new BadRequestException('Bu bosqichda joy so‘ralmaydi');
    }
    const fields = {
      intake: { code: 'intakeLocation', area: 'intakeAreaId' },
      drying: { code: 'dryingLocation', area: 'dryingAreaId' },
      rack: { code: 'rackNumber', area: 'rackAreaId' },
    } as const;
    const { code, area } = fields[dto.stage];
    const old = itemPlaceOf(item, item.order);
    const areaNames = await loadPlaceAreaNames(
      this.dataSource.manager,
      companyId,
    );
    const label = (
      areaId: string | null | undefined,
      value: string | null | undefined,
    ) => {
      const name = areaNames({ [area]: areaId })[
        `${dto.stage}AreaName` as const
      ];
      return value ? (name ? `${name}, ${value}` : value) : null;
    };
    const change = {
      from: label(old?.areaId, old?.code),
      to: label(place.areaId, place.code),
    };
    await this.dataSource.transaction(async (manager) => {
      const saved = await manager.update(
        OrderItem,
        // O'qilgandan beri keyingi ishga olingan bo'lsa yozilmaydi.
        { id: item.id, companyId, itemStatus: item.itemStatus },
        { [code]: place.code, [area]: place.areaId },
      );
      if (!saved.affected) throw moved;
      await this.activityLogService.log(
        {
          orderId: item.orderId,
          activityType: OrderActivityType.ORDER_UPDATED,
          orderItemId: item.id,
          shortId: item.shortId,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: { changes: { [code]: change } },
        },
        manager,
      );
    });
    return place;
  }

  /**
   * Qadoqlashni boshlash: YUVILDI → QADOQLANMOQDA. Asosiy qadoqlovchi belgilanadi,
   * ixtiyoriy ravishda yordamchilar va rack raqami kiritiladi.
   */

  /**
   * Qadoqlashni boshlash: YUVILDI → QADOQLANMOQDA. Asosiy qadoqlovchi belgilanadi,
   * ixtiyoriy ravishda yordamchilar va rack raqami kiritiladi.
   */
  async startPackaging(itemId: string, dto: StartPackagingDto, user: AuthUser) {
    user = await actAsWorkshop(this.dataSource.manager, user, 'pack');
    if (!canPerformPackLabor(user.role)) {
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
    await assertWashLine(
      this.dataSource.manager,
      user,
      'pack',
      item.serviceId,
    );
    await assertWorksDone(this.dataSource.manager, item, item.order);
    const proof = await this.labels.assertItemProof(item, 'pack_start', user);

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

    // Davomat: kelmasdan ishni O'ZI boshlay olmaydi (korxona yoqqan bo'lsa).
    await this.attendance.assertCanStartWork(companyId, user.userId);
    await this.payReadiness.assertCanWork(
      companyId,
      [leadId, ...helperIds],
      user.userId,
      { role: WorkLogRole.PACKAGER, serviceIds: [item.serviceId] },
    );

    item.packagerId = leadId;
    // Javon boshlanishida ixtiyoriy (asosiy savol yakunda), lekin kiritilsa
    // to'rdagi joy bo'lishi kerak — aks holda yo'q joy saqlanib qolardi.
    const startRack = await this.companyFieldRules.assertAreaSlot(
      companyId,
      'rack',
      item.serviceId,
      dto.rackNumber,
      dto.rackAreaId,
    );
    if (startRack.code) {
      item.rackNumber = startRack.code;
      item.rackAreaId = startRack.areaId;
    }
    const fromStatus = item.itemStatus;
    applyItemStageTimestamps(item, OrderLifecycleStatus.PACKAGING);
    item.itemStatus = OrderLifecycleStatus.PACKAGING;
    await this.dataSource.transaction(async (manager) => {
      await this.support.lockItemAt(manager, item, fromStatus);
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
      await this.activityLogService.log(
        {
          orderId: item.orderId,
          activityType: OrderActivityType.ITEM_STATUS_CHANGED,
          orderItemId: item.id,
          shortId: item.shortId,
          fromStatus,
          toStatus: OrderLifecycleStatus.PACKAGING,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: { rackNumber: item.rackNumber },
        },
        manager,
      );

      for (const helperId of helperIds) {
        const helper = await this.support.findUserSummary(helperId);
        await this.activityLogService.log(
          {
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
          },
          manager,
        );
      }

      await this.support.syncOrderStatus(item.orderId, user, manager);
      await this.labels.consume(manager, proof);
    });

    return item;
  }

  /**
   * Qadoqlashni yakunlash: QADOQLANMOQDA → QADOQLANDI. Faqat faol qadoqlovchi.
   */

  /**
   * Qadoqlashni yakunlash: QADOQLANMOQDA → QADOQLANDI. Faqat faol qadoqlovchi.
   */
  async completePackaging(itemId: string, dto: PackageItemDto, user: AuthUser) {
    user = await actAsWorkshop(this.dataSource.manager, user, 'pack');
    const companyId = this.tenantService.requireCompanyId();
    const item = await this.itemRepo.findOne({
      where: { id: itemId, companyId },
      select: [
        'id',
        'rackNumber',
        'rackAreaId',
        'serviceId',
        'shortId',
        'itemStatus',
      ],
    });
    if (!item) throw new NotFoundException('Buyum topilmadi');
    // Javon pastda holatdan OLDIN yoziladi — qadoqlangan buyumniki siljib ketmasin.
    if (item.itemStatus !== OrderLifecycleStatus.PACKAGING) {
      throw new BadRequestException(
        `${item.shortId} hozir qadoqlanmayapti — sahifani yangilang`,
      );
    }

    // Yangi javon kelmasa va buyum allaqachon javonda turgan bo'lsa (qadoqlash
    // boshida yozilgan) — o'sha joy qoladi, qayta tekshirilmaydi: hudud
    // keyin o'chirib qo'yilgan bo'lsa ham buyum jismonan o'sha yerda.
    if (!dto?.rackNumber && item.rackNumber) {
      return this.updateItemStatus(
        itemId,
        { status: OrderLifecycleStatus.PACKAGED },
        user,
      );
    }

    // Javon — bo'limning hududlari bo'yicha (rejim va sxema o'shaniki).
    const rack = await this.companyFieldRules.normalizeAreaPlace(
      companyId,
      'rack',
      item.serviceId,
      dto?.rackNumber,
      'Javon joyini tanlang',
      dto?.rackAreaId,
    );
    if (rack.code) {
      await this.itemRepo.update(
        { id: itemId, companyId },
        { rackNumber: rack.code, rackAreaId: rack.areaId },
      );
    }
    return this.updateItemStatus(
      itemId,
      {
        status: OrderLifecycleStatus.PACKAGED,
        rackNumber: rack.code ?? undefined,
        rackAreaId: rack.code ? (rack.areaId ?? DEFAULT_AREA_ID) : undefined,
      },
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
    user = await actAsWorkshop(
      this.dataSource.manager,
      user,
      kind.startsWith('wash') ? 'wash' : 'pack',
    );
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
    if (
      kind === 'wash_complete' &&
      (await this.dataSource.manager.exists(OrderItemWork, {
        where: { orderItemId: item.id, companyId, leg: 'after_wash' },
      }))
    ) {
      throw new BadRequestException(
        'Yuvishdan keyingi ish boshlangan — avval uni bekor qiling',
      );
    }
    this.lifecycleService.assertUndoTransition(item.itemStatus, to);
    this.lifecycleService.assertRoleCanTransition(user.role, to);

    if (kind === 'wash_start' || kind === 'wash_complete') {
      if (!canPerformWashLabor(user.role)) {
        throw new ForbiddenException(
          'Faqat yuvuvchi yoki rahbar bekor qila oladi',
        );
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
      if (!canPerformPackLabor(user.role)) {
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
      item.dryReadyAt = null;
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
      await this.activityLogService.log(
        {
          orderId: item.orderId,
          activityType: OrderActivityType.ITEM_STATUS_CHANGED,
          orderItemId: item.id,
          shortId: item.shortId,
          fromStatus,
          toStatus: to,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: { undo: true, undoKind: kind },
        },
        manager,
      );

      await this.support.syncOrderStatus(item.orderId, user, manager);
    });

    return this.itemRepo.findOne({ where: { id: item.id, companyId } });
  }

  /** O‘z qo‘shilish so‘rovini yoki (asosiy emas) jamoa a’zoligini bekor qilish. */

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
        await this.support.recomputeWasherShares(item.id, manager);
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

  /**
   * Boshqa qadoqlovchi qadoqlanayotgan buyumga qo'shilish uchun SO'ROV yuboradi.
   */
  async joinPackaging(itemId: string, user: AuthUser) {
    user = await actAsWorkshop(this.dataSource.manager, user, 'pack');
    if (!canPerformPackLabor(user.role)) {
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
    await assertWashLine(
      this.dataSource.manager,
      user,
      'pack',
      item.serviceId,
    );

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
    // Davomat: kelmasdan ishni O'ZI boshlay olmaydi (korxona yoqqan bo'lsa).
    await this.attendance.assertCanStartWork(companyId, user.userId);
    await this.payReadiness.assertCanWork(
      companyId,
      [user.userId],
      user.userId,
      {
        role: WorkLogRole.PACKAGER,
        serviceIds: [item.serviceId],
      },
    );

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

    const joiner = await this.support.findUserSummary(user.userId);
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

    const packager = await this.support.findUserSummary(workerId);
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

    const packager = await this.support.findUserSummary(workerId);
    await this.activityLogService.log({
      orderId: item.orderId,
      activityType: OrderActivityType.PACKAGER_REMOVED,
      orderItemId: item.id,
      shortId: item.shortId,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        workerId,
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
    // Faqat YANGI qo'shilayotganlar — jamoadagilar allaqachon tekshirilgan.
    await this.payReadiness.assertCanWork(
      companyId,
      [...targetActive].filter((id) => !existingById.has(id)),
      user.userId,
      { role: WorkLogRole.PACKAGER, serviceIds: [item.serviceId] },
    );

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

  async assertPackagerManager(itemId: string, user: AuthUser) {
    user = await actAsWorkshop(this.dataSource.manager, user, 'pack');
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

  async resolvePackagerIds(
    ids: string[],
    companyId: string,
  ): Promise<string[]> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return [];
    const users = await this.userRepo.find({
      where: {
        id: In(unique),
        companyId,
        isActive: true,
      },
      select: ['id', 'role', 'workshopJobs'],
    });
    return users
      .filter((u) => workshopSidesOf(u).includes('pack'))
      .map((u) => u.id);
  }

  async rewashItem(itemId: string, dto: RewashItemDto, user: AuthUser) {
    user = await actAsWorkshop(this.dataSource.manager, user, 'pack');
    const companyId = this.tenantService.requireCompanyId();
    const item = await this.itemRepo.findOne({
      where: { id: itemId, companyId },
      relations: ['order'],
    });
    if (!item) throw new NotFoundException('Buyum topilmadi');

    const { category, extras, note } = this.support.resolveRewashCategories(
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

  /**
   * Tahrir faqat TIRIK buyurtmada. Ikkala terminal holat ham yopiq:
   * yopilgan (COMPLETED) va bekor qilingan (CANCELLED).
   *
   * CANCELLED ilgari e'tibordan chetda qolgan edi va oqibati jimgina edi:
   * `resolveAddedItemStatus` bekor qilingan buyurtma uchun hech bir shoxga
   * tushmay QUEUED qaytarardi, ya'ni qo'shilgan buyum yuvuvchi navbatida
   * paydo bo'lardi — bekor qilingan buyurtmaniki bo'la turib. Summa ham
   * qayta hisoblanib, bekor qilingan buyurtmaning puli o'zgarardi.
   */

  async updateItemStatus(
    itemId: string,
    dto: UpdateItemStatusDto,
    user: AuthUser,
    /**
     * `dry` — yuvishdan quruq chiqdi (`completeWash`): quritish kutilmaydi.
     * `dryingMinutes` — shu buyum uchun yuvuvchi aytgan vaqt, turnikidan ustun.
     */
    opts: { dry?: boolean; dryingMinutes?: number } = {},
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const item = await this.itemRepo.findOne({
      where: { id: itemId, companyId },
      relations: ['order'],
    });
    if (!item) {
      throw new NotFoundException('Buyum topilmadi');
    }
    // Shu bosqichning o'ziga o'tish — ikkinchi bosish. `assertTransition` buni
    // jim o'tkazadi va «yuvildi» har safar yana ish haqi yozardi (2026-12-23).
    if (item.itemStatus === dto.status) {
      throw new BadRequestException(
        `${item.shortId} allaqachon shu bosqichda — sahifani yangilang`,
      );
    }

    const isRewash =
      (item.itemStatus === OrderLifecycleStatus.PACKAGED ||
        item.itemStatus === OrderLifecycleStatus.WASHED) &&
      (dto.status === OrderLifecycleStatus.WASHING ||
        dto.status === OrderLifecycleStatus.QUEUED);

    // To'g'ridan-to'g'ri holat so'rovi ham shu yerdan o'tadi (skaner, qisqa ID).
    const side = isRewash ? undefined : LABOR_SIDE_BY_STATUS[dto.status];
    if (side) {
      user = await actAsWorkshop(this.dataSource.manager, user, side);
      if (
        dto.status === OrderLifecycleStatus.WASHING ||
        dto.status === OrderLifecycleStatus.PACKAGING
      ) {
        await assertWashLine(
          this.dataSource.manager,
          user,
          side,
          item.serviceId,
        );
        await assertWorksDone(this.dataSource.manager, item, item.order);
      }
    }

    this.lifecycleService.assertTransition(
      item.itemStatus,
      dto.status,
      isRewash,
    );
    this.lifecycleService.assertRoleCanTransition(user.role, dto.status);
    this.assertDriverAssignment(item.order, item.itemStatus, dto.status, user);
    // Skanersiz «yuvildi» yo'q: tugma ham, to'g'ridan-to'g'ri so'rov ham shu yerdan.
    const proofStep = isRewash ? null : proofStepForStatus(dto.status);
    const proof = proofStep
      ? await this.labels.assertItemProof(item, proofStep, user)
      : null;

    // Qayta yuvishda: avval o'sha buyumni yuvgan/qadoqlaganlarni bildirishnoma
    // uchun o'chirilishdan oldin saqlab qolamiz.
    let rewashWasherIds: string[] = [];
    let rewashPackagerIds: string[] = [];
    if (isRewash) {
      const [activeWashers, activePackagers] = await Promise.all([
        this.itemWasherRepo.find({
          where: { orderItemId: item.id, companyId, approved: true },
          select: ['workerId'],
        }),
        this.itemPackagerRepo.find({
          where: { orderItemId: item.id, companyId, approved: true },
          select: ['workerId'],
        }),
      ]);
      rewashWasherIds = activeWashers.map((w) => w.workerId);
      rewashPackagerIds = activePackagers.map((w) => w.workerId);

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
      if (item.rewashCategory === RewashCategory.OTHER && !item.rewashReason) {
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
      const rack = await this.companyFieldRules.assertAreaSlot(
        companyId,
        'rack',
        item.serviceId,
        dto.rackNumber,
        dto.rackAreaId,
      );
      if (rack.code) {
        item.rackNumber = rack.code;
        item.rackAreaId = rack.areaId;
      }
    }

    if (dto.evidenceUrl) {
      item.evidenceUrl = dto.evidenceUrl;
      item.evidenceNote = dto.evidenceNote ?? null;
    }

    let dryingChange: { from: number | null; to: number } | null = null;
    if (dto.status === OrderLifecycleStatus.WASHED) {
      if (dto.dryingLocation !== undefined) {
        // Sxema sozlangan bo'lsa admin ham yo'q joyni yoza olmaydi; sxema —
        // buyum bo'limining hududiniki.
        const place = await this.companyFieldRules.assertAreaSlot(
          companyId,
          'drying',
          item.serviceId,
          dto.dryingLocation,
          dto.dryingAreaId,
        );
        item.dryingLocation = place.code;
        item.dryingAreaId = place.code ? place.areaId : null;
      }
      item.washedAt = new Date();
      // Qachon qurigan bo'lishi mumkin — buyum turining quritish vaqti, shu
      // paytda muzlatiladi (sozlama keyin o'zgarsa quriyotgan buyum siljimaydi).
      // Bu eslatma va kartadagi vaqt uchun; qadoqlashni to'xtatmaydi.
      // Vaqt yo'q — `washedAt` ning o'zi («kutilmaydi», eski korxona soatiga
      // tushib qolmasin).
      const usualMinutes =
        (
          await this.dataSource.manager.findOne(Service, {
            where: { id: item.serviceId },
            select: ['id', 'dryingMinutes'],
          })
        )?.dryingMinutes ?? null;
      const dryingMinutes = opts.dryingMinutes ?? usualMinutes ?? 0;
      if (!opts.dry && dryingMinutes !== (usualMinutes ?? 0)) {
        dryingChange = { from: usualMinutes, to: dryingMinutes };
      }
      // «Quruq chiqdi» ham shu belgi bilan: keyingi ish navbatiga darhol o'tadi.
      item.dryReadyAt = new Date(
        item.washedAt.getTime() +
          (opts.dry ? 0 : Math.max(dryingMinutes, 0)) * 60_000,
      );
      if (opts.dry) {
        // Qayta yuvishdan qolgan eski joy «Qurimoqda» ga qaytarib qo'ymasin.
        item.dryingLocation = null;
        item.dryingAreaId = null;
      }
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
      await this.support.lockItemAt(manager, item, fromStatus);
      await manager.save(item);
      if (isRewash) {
        // Qayta yuvishga qaytdi — bajarilgan ish yozuvlarini RETURNED ga o'tkazamiz
        // (o'chirmasdan): ish "Bajarilgan"da qoladi, KPI'ga hisoblanmaydi.
        await this.support.markWorkCompletionsReturned(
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
        await this.support.recordWorkCompletions(
          manager,
          item,
          WorkLogRole.WASHER,
        );
      }
      if (dto.status === OrderLifecycleStatus.PACKAGED) {
        await this.support.recordWorkCompletions(
          manager,
          item,
          WorkLogRole.PACKAGER,
        );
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
        await this.support.recomputeWasherShares(item.id, manager);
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
      await this.activityLogService.log(
        {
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
            packagerIds: isRewash ? rewashPackagerIds : undefined,
            // Quritish: qayerga qo'yildi va qachondan hisoblanadi. Bildirishnoma
            // shu ikkisidan «qachon qadoqlashga tayyor bo'ladi»ni chiqaradi.
            dryingLocation: item.dryingLocation ?? null,
            washedAt: item.washedAt ? item.washedAt.toISOString() : null,
            // Qayta yuvilganda ustun o'zgaradi — eski davr vaqti jurnaldan olinadi.
            dryReadyAt: item.dryReadyAt ? item.dryReadyAt.toISOString() : null,
            ...(dryingChange
              ? { changes: { dryingMinutes: dryingChange } }
              : {}),
            // Tur odatda quriydi, lekin quruq chiqdi — xodim aytgani tarixda.
            ...(opts.dry ? { dry: true } : {}),
          },
        },
        manager,
      );

      await this.support.syncOrderStatus(item.orderId, user, manager);
      await this.labels.consume(manager, proof);
    });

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
  /**
   * `manager` berilsa chaqiruvchining tranzaksiyasiga QO'SHILADI, aks holda
   * o'zi ochadi. Ajratish ikki buyurtmaning summasini o'zgartiradi, shuning
   * uchun u chaqiruvchining qayta hisoblashi bilan bitta yozuvda bo'lishi
   * kerak — aks holda ajratilgan, lekin summasi hisoblanmagan sub-buyurtma
   * qolib ketardi.
   */

  assertDriverAssignment(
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

  /** Haydovchining mashinadagi ochiq yetkazishlari — reys o‘rni uchun. */
  private async openDeliveryRanks(
    companyId: string,
    driverId: string,
    manager: EntityManager = this.orderRepo.manager,
  ): Promise<Array<number | null>> {
    const rows: Array<{ delivery_stop_rank: number | null }> =
      await manager.query(
        `SELECT delivery_stop_rank
           FROM orders
          WHERE company_id = $1
            AND delivery_driver_id = $2
            AND workshop_released_at IS NOT NULL
            AND delivered_at IS NULL`,
        [companyId, driverId],
      );
    return rows.map((r) => r.delivery_stop_rank);
  }
}
