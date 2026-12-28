import { PromotionsService } from '../promotions/promotions.service';
import {
  applyBonusToOpenOrders,
  releaseOrderBonus,
  settleOrderBonus,
} from '../bonus/order-bonus';
import {
  normalizePromoCode,
  PROMOTION_REJECTION_TEXT,
  type PromotionRejection,
} from '../promotions/promotion-rules';
import { asPinSource } from '../../common/utils/pin-source.util';
import { clearVisitFailed } from './driver-return';
import { leavesCurrentStop } from './postponed-stop';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  assertWindowNotPast,
  normalizeTimeWindow,
  orderWindow,
  timeWindowLabel,
  windowColumns,
} from '../../common/utils/time-window.util';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Not, Repository } from 'typeorm';
import {
  UserRole,
  OrderLifecycleStatus,
  ServiceUnitType,
  OrderActivityType,
  OrderType,
  OrderDiscountType,
  OrderLogisticsMode,
  OrderFulfillmentMode,
  isTerminalItemStatus,
  TERMINAL_ITEM_STATUSES,
  LossCaseKind,
  LossCaseOutcome,
  DISPATCH_MISSING_STATUSES,
  ServiceFulfillmentScope,
} from '../../common/enums';
import {
  noPricedServiceMessage,
  noStaffMessage,
  requiredStaffRoleForOrder,
} from '../../common/settings/company-readiness';
import {
  computeOrderTotals,
  catalogUnitPrice,
  itemPriceParts,
} from '../../common/utils/order-pricing.util';
import {
  findDuplicateRule,
  isConditionalRule,
  resolvePriceRules,
  type ServicePriceRule,
} from '../../common/utils/price-rules.util';
import { assertServiceMatchesFulfillment } from '../../common/utils/service-fulfillment.util';
import { AuthUser } from '../../common/interfaces/auth.interface';
import { OrderLifecycleService } from '../../common/services/order-lifecycle.service';
import { OrderActivityLogService } from '../../common/services/order-activity-log.service';
import { OrderNumberService } from '../../common/services/order-number.service';
import { TenantService } from '../../common/services/tenant.service';
import { TenantContext } from '../../common/context/tenant.context';
import { applyReferralToOrder } from '../promotions/referral-rule';
import {
  applyGiftToOrder,
  autoGiftOfOrder,
  moveGiftToOpenOrder,
} from '../bonus/order-gift';
import { diffFields, hasChanges } from '../../common/utils/field-diff.util';
import {
  onSiteVisitPromise,
  originalPromiseAfterEdit,
} from '../../common/utils/promise-deadline.util';
import { Company } from '../../entities/company.entity';
import { freezeAddonPricing } from '../../common/utils/addon-pricing.util';
import { CompanyPermissionsService } from '../../common/services/company-permissions.service';
import { CompanyFieldRulesService } from '../../common/services/company-field-rules.service';
import { CompanyTimingsService } from '../../common/services/company-timings.service';
import { OrderPromiseService } from '../../common/services/order-promise.service';
import { COMPANY_ACTIONS } from '../../common/permissions/action-permissions';
import { Customer } from '../../entities/customer.entity';
import { OrderItem } from '../../entities/order-item.entity';
import { OrderItemWasher } from '../../entities/order-item-washer.entity';
import { OrderItemPackager } from '../../entities/order-item-packager.entity';
import { OrderItemWorkLog } from '../../entities/order-item-work-log.entity';
import { Order } from '../../entities/order.entity';
import { PaymentsService } from '../payments/payments.service';
import { PayrollService } from '../payroll/payroll.service';
import { Service } from '../../entities/service.entity';
import { User } from '../../entities/user.entity';
import { OrderSupportService } from './order-support.service';
import { highestItemIndex } from './pickup-item-diff';
import { OrderOnSiteService } from './order-on-site.service';
import { LossCaseService } from '../losses/loss-case.service';
import {
  SetOrderUrgentDto,
  CorrectOrderItemDto,
  CreateOrderDto,
  RecordPickupItemsDto,
  UpdateOrderAdminDto,
  UpdateOrderStatusDto,
  CancelOrderDto,
  CancelOrderItemDto,
  MarkItemLostDto,
  OrderServiceAddonDto,
  ServicePriceOverrideDto,
} from './dto/order.dto';
import {
  freezeOrderAddons,
  type OrderServiceAddon,
} from '../../common/utils/service-addons.util';
import {
  expectedItemsText,
  normalizeExpectedItems,
} from '../../common/utils/expected-items.util';
import { PayReadinessService } from '../payroll/pay-readiness.service';

/**
 * Kelishilgan narx qatorlari → qoidalar. Bitta xizmatda bir xil chegarali
 * ikki qator rad etiladi — qaysi biri amal qilishi noaniq bo'lardi.
 */
function toPriceRules(
  rows: ServicePriceOverrideDto[] | undefined,
): ServicePriceRule[] | null {
  const rules = (rows ?? [])
    .filter((row) => row.serviceId)
    .map((row) => ({
      serviceId: row.serviceId,
      unitPrice: row.unitPrice.toFixed(2),
      minQuantity:
        row.minQuantity != null && row.minQuantity > 0
          ? row.minQuantity.toFixed(2)
          : null,
    }));
  if (findDuplicateRule(rules)) {
    throw new BadRequestException(
      'Bitta xizmatga bir xil hajm chegarasi bilan ikkita narx kiritilgan',
    );
  }
  return rules.length ? rules : null;
}

/**
 * Eski mijoz (yangilanmagan mobil ilova) chegirmani tahrirlaganda
 * kelishilgan narxlarni «saqlab qolish» uchun javobdagi `servicePriceOverrides`
 * ni — ya'ni AMALDAGI narxlarni — shartsiz qayta yuboradi. Uni qoida deb
 * qabul qilsak shartli narx jimgina yo'qolardi (yoki chegaraga yetmasdan
 * qotib qolardi). Yuborilgan qatorlar aynan amaldagi narxlar bo'lsa va
 * qoidalarda shart bor bo'lsa — bu o'zgarish emas, qayta yuborish.
 */
/**
 * Tarix uchun. Bir xil ish har xizmatda alohida qator («odatda» ishi hamma
 * parda turiga yoziladi) — takror nom o'rniga «×3»; soni o'zgarsa tarixda ko'rinadi.
 */
function addonsHistoryText(addons: OrderServiceAddon[]): string {
  const rows = new Map<string, number>();
  for (const a of addons) {
    const text = `${a.name} +${Number(a.price)}`;
    rows.set(text, (rows.get(text) ?? 0) + 1);
  }
  return [...rows]
    .map(([text, n]) => (n > 1 ? `${text} ×${n}` : text))
    .join(', ');
}

function isStaleRulesResend(
  order: Order,
  rows: ServicePriceOverrideDto[],
): boolean {
  // Qo'shimcha xizmat ham amaldagi narx ichida — qayta yuborilsa ikki marta qo'shilardi.
  if (
    !order.servicePriceRules?.some(isConditionalRule) &&
    !(
      order.servicePriceRules?.length &&
      order.serviceAddons?.length &&
      // Veb forma chegarani doim yuboradi (`null`), eski ilova — umuman yo'q.
      // Busiz operator ATAYLAB shu summani yozgani ham e'tiborsiz qolardi.
      rows.every((row) => row.minQuantity === undefined)
    )
  )
    return false;
  if (rows.some((row) => row.minQuantity != null)) return false;
  const key = (r: { serviceId: string; unitPrice: string | number }) =>
    `${r.serviceId}:${Number(r.unitPrice).toFixed(2)}`;
  const sent = rows.map(key).sort().join('|');
  const current = (order.servicePriceOverrides ?? []).map(key).sort().join('|');
  return sent === current;
}

@Injectable()
export class OrdersService {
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
    // Sohalar orasida ulashiladigan yordamchilar — `order-support.service.ts`.
    private readonly support: OrderSupportService,
    // Haydovchi ro'yxatida `phase=on_site` shu servisga o'tadi.
    private readonly onSite: OrderOnSiteService,
    // Yo'qotish ISHI: yo'qolish qayd etilgan joyda ochiladi, buyum
    // qaytgan (yoki xato yozuv deb bekor qilingan) joyda yopiladi.
    private readonly lossCases: LossCaseService,
    // Ishga qo'yish/tayinlashda ish haqi tayyorligi (`company-readiness.ts`).
    private readonly payReadiness: PayReadinessService,
    // Aksiya (promokod) — buyurtma tranzaksiyasi ichida bog'lanadi.
    private readonly promotions: PromotionsService,
  ) {}

  async remove(id: string) {
    const order = await this.support.findOne(id);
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
    await this.dataSource.transaction(async (manager) => {
      // Buyurtma ushlab turgan bonus mijozga qaytadi (bekor qilishdagi kabi).
      await releaseOrderBonus(manager, id);
      const giftId = await autoGiftOfOrder(manager, id);
      await manager.delete(Order, { id, companyId });
      await this.passReturnedPerks(manager, order, giftId);
    });
    return { success: true };
  }

  /**
   * Yopilgan buyurtmadan qaytgan bonus va sovg'a mijozning boshqa ochiq
   * buyurtmasiga darhol tushadi — yangi bonusdagi bilan bitta qoida.
   */
  private async passReturnedPerks(
    manager: EntityManager,
    from: Pick<Order, 'companyId' | 'customerId' | 'createdAt'>,
    giftId: string | null,
  ): Promise<void> {
    const { companyId, customerId, createdAt } = from;
    if (!customerId) return;
    const target = giftId
      ? await moveGiftToOpenOrder(
          manager,
          { companyId, customerId, createdAt },
          giftId,
        )
      : null;
    if (target) {
      await this.support.recalculateOrderTotal(target, manager);
      await this.activityLogService.log(
        {
          orderId: target,
          activityType: OrderActivityType.ORDER_UPDATED,
          performedById: null,
          performedByRole: null,
          metadata: { changes: { promoCode: { from: null, to: 'gift' } } },
        },
        manager,
      );
    }
    await applyBonusToOpenOrders(manager, companyId, customerId);
  }

  /**
   * Buyurtmani bekor qiladi (operator/admin). Sabab majburiy. Buyurtma va buyumlar
   * CANCELLED (terminal) holatga o'tadi — bazadan o'chmaydi. Barcha faol navbatlardan
   * chiqib ketadi (buyum holatlari bo'yicha filtr).
   */
  async cancelOrder(id: string, dto: CancelOrderDto, user: AuthUser) {
    await this.support.assertCanCorrectOrder(user); // operator yoki admin
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.support.loadOrderWithItems(id);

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
        'Bu buyurtma uchun pul olingan. Avval kassir pulni mijozga qaytarsin, so‘ng bekor qiling',
      );
    }

    const fromStatus = order.status;
    order.cancelReasonCategory = dto.category;
    order.cancelReason = note || null;
    order.cancelledFromStatus = fromStatus;
    order.status = OrderLifecycleStatus.CANCELLED;
    order.cancelledAt = new Date();
    order.cancelledById = user.userId;

    // Ishlatilgan bonus mijozga qaytadi — o'sha lotlarga, o'z muddati bilan.
    const bonus = Number(order.bonusAmount) || 0;
    if (bonus > 0) {
      order.totalAmount = (Number(order.totalAmount) + bonus).toFixed(2);
      order.bonusAmount = '0.00';
    }

    await this.dataSource.transaction(async (manager) => {
      if (bonus > 0) await releaseOrderBonus(manager, order.id);
      await manager.save(order);
      await manager.update(
        OrderItem,
        // Topilmagan buyum `lost` bo'lib QOLADI: uning ishi ochiq, «bekor»
        // qilib yozilsa «Topildi» yo'qolib, ish osilib qolardi.
        {
          orderId: order.id,
          companyId,
          itemStatus: Not(OrderLifecycleStatus.LOST),
        },
        { itemStatus: OrderLifecycleStatus.CANCELLED },
      );
      const giftId = await autoGiftOfOrder(manager, order.id);
      await this.passReturnedPerks(manager, order, giftId);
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

    return this.support.findOne(order.id);
  }

  async create(dto: CreateOrderDto, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    // Shoshilinch — sozlanadigan amal: menyuni yashirish himoya emas.
    if (dto.isUrgent) {
      await this.assertCanMarkUrgent(companyId, user);
    }
    await this.assertCanOpenOrder(companyId, dto, user);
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
      // Javobsiz qo'ng'iroqdan saqlangan odam — ism o'rnida raqam. Buyurtma
      // yorliq, chek va haydovchi kartasiga chiqadi, ismsiz ochilmasin.
      if (customer.nameUnknown) {
        throw new BadRequestException('Avval mijozning ismini kiriting');
      }
      // Aksiya SMS'iga rozilik — operator mijozdan so'radi (kim yozgani
      // saqlanadi). Voz kechgan mijozga qo'yilmaydi.
      if (
        dto.promoSmsConsent === true &&
        !customer.promoSmsConsentAt &&
        !customer.smsOptOut
      ) {
        await manager.update(
          Customer,
          { id: customer.id, companyId },
          {
            promoSmsConsentAt: new Date(),
            promoSmsConsentSource: 'staff',
            promoSmsConsentById: user.userId,
          },
        );
      }

      const itemsDto = dto.items ?? [];
      let totalAmount = 0;
      const items: OrderItem[] = [];

      const fulfillmentMode =
        dto.fulfillmentMode ?? OrderFulfillmentMode.WORKSHOP;
      const isOnSite = fulfillmentMode === OrderFulfillmentMode.ON_SITE;

      // Kelishilgan narx QOIDALARI (shartli bo'lishi mumkin). Amaldagi
      // narxlar barcha buyum kiritilgach jami o'lchovdan chiqariladi.
      const servicePriceRules = toPriceRules(dto.servicePriceOverrides);
      const ruleItems: { item: OrderItem; service: Service }[] = [];
      const serviceAddons = isOnSite
        ? null
        : this.withoutSkippedHomeWorks(
            await this.resolveAddons(manager, companyId, dto.serviceAddons),
            dto,
          );

      for (let i = 0; i < itemsDto.length; i++) {
        const itemDto = itemsDto[i];
        const service = await manager.findOne(Service, {
          where: { id: itemDto.serviceId, companyId, isActive: true },
        });
        if (!service) {
          throw new NotFoundException('Xizmat topilmadi');
        }
        assertServiceMatchesFulfillment(
          service.fulfillmentScope,
          fulfillmentMode,
          service.name,
        );

        const area =
          itemDto.area ??
          (itemDto.width && itemDto.length
            ? itemDto.width * itemDto.length
            : undefined);

        const quantity = Math.max(1, Math.floor(itemDto.quantity ?? 1));

        if (service.unitType === ServiceUnitType.SQ_METER && !area) {
          throw new BadRequestException(
            "Maydon yoki o'lcham kiritilishi shart",
          );
        }

        // NARX QABULDA MUZLATILADI. Ilgari `unitPrice` faqat operator qo'lda
        // kiritganda yozilar, aks holda null qolardi — va buyum keyin HAR
        // qayta hisoblashda JORIY prayslistdan baholanardi. Ya'ni xizmat narxi
        // ko'tarilsa hali yopilmagan eski buyurtma ham qimmatlashar, mijoz
        // «menga boshqa narx aytilgandi» deganda esa dalil qolmasdi.
        // Maydon (m²/kg) keyin o'lchanadi, lekin BIRLIK narxi qabulda ma'lum —
        // muzlatiladigan ham o'sha.
        const unitPrice =
          itemDto.unitPrice != null
            ? itemDto.unitPrice
            : catalogUnitPrice(service, {
                fulfillmentMode,
                orderType: isOnSite
                  ? null
                  : (dto.orderType ?? OrderType.STANDARD),
                serviceAddons,
              });

        const item = manager.create(OrderItem, {
          companyId,
          serviceId: service.id,
          shortId: this.orderNumberService.buildShortId(orderNumber, i + 1),
          width: itemDto.width?.toString() ?? null,
          length: itemDto.length?.toString() ?? null,
          area: area?.toString() ?? null,
          quantity:
            service.unitType === ServiceUnitType.SQ_METER ? 1 : quantity,
          unitPrice: unitPrice.toFixed(2),
          itemStatus: OrderLifecycleStatus.PENDING,
        });
        items.push(item);
        ruleItems.push({ item, service });
      }

      // Qator summasi `recalculateOrderTotal` bilan BIR XIL funksiyadan —
      // ikki joyda ikki xil hisob bo'lmasligi uchun. Shartli narx JAMI
      // o'lchovga qaraydi, shuning uchun hamma buyum yig'ilgandan keyin.
      const servicePriceOverrides = resolvePriceRules(
        servicePriceRules,
        ruleItems.map(({ item, service }) => ({ ...item, service })),
        serviceAddons,
      );
      // Hisob yo'li ochilgan paytda muzlatiladi: sozlama keyin o'zgarsa ham
      // mijozga aytilgan summa sakramaydi.
      const addonPricing = isOnSite
        ? null
        : freezeAddonPricing(
            (
              await manager.findOne(Company, {
                where: { id: companyId },
                select: ['id', 'addonPricing'],
              })
            )?.addonPricing,
          );
      let addonsAmount = 0;
      for (const { item, service } of ruleItems) {
        const parts = itemPriceParts(
          item,
          service,
          servicePriceOverrides,
          service.id,
          { fulfillmentMode, serviceAddons },
          addonPricing,
        );
        totalAmount += parts.lineTotal;
        addonsAmount += parts.lineTotal - parts.washTotal;
      }

      const discountPercent = (dto.discountPercent ?? 0).toFixed(2);
      const discountValue = (dto.discountValue ?? 0).toFixed(2);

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

      const operatorRates = await this.payrollService.getResolvedRatesForWorker(
        user.userId,
      );

      // Tashrif vaqti joyida yuvishning YAGONA vaqt kelishuvi: muddat ham
      // shundan olinadi, shuning uchun bir marta hisoblab ikki maydonga
      // beriladi.
      const onSiteScheduledAtValue =
        isOnSite && (dto.onSiteScheduledAt || dto.pickupScheduledAt)
          ? new Date(dto.onSiteScheduledAt ?? dto.pickupScheduledAt!)
          : null;

      const pickupWindow =
        !isOnSite && pickupMode === OrderLogisticsMode.DRIVER
          ? normalizeTimeWindow({
              at: dto.pickupScheduledAt,
              end: dto.pickupWindowEnd,
              kind: dto.pickupWindowKind,
            })
          : { at: null, end: null, kind: null };
      // Yangi buyurtmaga o'tib ketgan vaqtni va'da qilib bo'lmaydi.
      assertWindowNotPast(pickupWindow);
      // Yangi buyurtmada aksiya hali yo'q — u keyin bog'lanadi va
      // `recalculateOrderTotal` summani qaytadan chiqaradi.
      const createTotals = computeOrderTotals(
        totalAmount,
        {
          discountType: OrderDiscountType.NONE,
          discountPercent,
          discountValue,
        },
        null,
        { works: addonsAmount, pricing: addonPricing },
      );
      const order = manager.create(Order, {
        companyId,
        orderNumber,
        customerId: dto.customerId,
        // Manba shu paytda muzlatiladi — mijoz kartasida keyin o'zgarishi mumkin.
        customerSource: customer.source ?? null,
        operatorId: user.userId,
        driverId,
        deliveryDriverId,
        // Qabulda tanlangan haydovchi — dispetcher biriktirgani.
        pickupAssignSource: driverId ? 'manual' : null,
        deliveryAssignSource: deliveryDriverId ? 'manual' : null,
        fulfillmentMode,
        onSiteWasherId,
        pickupMode,
        deliveryMode,
        ...windowColumns('pickup', pickupWindow),
        onSiteScheduledAt: onSiteScheduledAtValue,
        status: OrderLifecycleStatus.PENDING,
        // Joyida yuvishda TUR YO'Q — soxta `standard` yozilmaydi. Mijoz
        // bilan kelishiladigan yagona vaqt tashrif, «3 kunda yoki 1 kunda»
        // degan tanlov u yerda ma'nosiz. Eski mijoz baribir tur yuborsa
        // (mobil ilova, bot) — e'tiborsiz qoldiriladi.
        orderType: isOnSite ? null : (dto.orderType ?? OrderType.STANDARD),
        // Shoshilinch ham SEXNING tushunchasi: u navbatdagi o'rinni
        // o'zgartiradi. Joyida yuvishda navbat yo'q — TASHRIF JADVALI bor,
        // ya'ni «tezroq bo'lsin» degani tashrif vaqtini oldinga surish.
        // Bayroqni saqlab qo'yish ikkinchi, hech narsani harakatga
        // keltirmaydigan «ustuvorlik» tushunchasini paydo qilardi.
        isUrgent: !isOnSite && Boolean(dto.isUrgent),
        urgentReason:
          !isOnSite && dto.isUrgent ? dto.urgentReason?.trim() || null : null,
        urgentMarkedAt: !isOnSite && dto.isUrgent ? new Date() : null,
        urgentMarkedById: !isOnSite && dto.isUrgent ? user.userId : null,
        // Sex: operator qo'lda sana kiritsa — o'sha qoladi, avtomatik
        // hisoblash uni bosmaydi (`promiseManual`).
        // Joyida: muddat = tashrif vaqti, qo'lda kiritish YO'Q (aks holda
        // tashrif ko'chirilganda muddat eski sanada qotib qolardi).
        promisedAt: isOnSite
          ? onSiteVisitPromise({ onSiteScheduledAt: onSiteScheduledAtValue })
          : dto.promisedAt
            ? new Date(dto.promisedAt)
            : null,
        promiseManual: !isOnSite && Boolean(dto.promisedAt),
        subtotalAmount: totalAmount.toFixed(2),
        totalAmount: createTotals.total.toFixed(2),
        prePromoTotal: createTotals.payBase.toFixed(2),
        addonPricing,
        addonsAmount: addonsAmount.toFixed(2),
        paidAmount: '0.00',
        discountType: OrderDiscountType.NONE,
        discountPercent,
        discountValue,
        servicePriceOverrides,
        servicePriceRules,
        serviceAddons,
        expectedItems: normalizeExpectedItems(dto.expectedItems),
        notes: dto.notes ?? null,
        serviceAddress: dto.serviceAddress?.trim() || null,
        serviceAddressDetails: dto.serviceAddressDetails?.trim() || null,
        serviceLocationLat:
          dto.serviceLocationLat != null
            ? dto.serviceLocationLat.toString()
            : null,
        serviceLocationLng:
          dto.serviceLocationLng != null
            ? dto.serviceLocationLng.toString()
            : null,
        servicePinSource:
          dto.serviceLocationLat != null && dto.serviceLocationLng != null
            ? asPinSource(dto.serviceLocationSource)
            : null,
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

      if (dto.promoCode?.trim()) {
        await this.attachPromoOrThrow(manager, {
          companyId,
          orderId: persistedOrder.id,
          code: dto.promoCode,
          actorId: user.userId,
        });
        await this.support.recalculateOrderTotal(persistedOrder.id, manager);
      } else {
        // Bonus ochilishdayoq — dona bilan hisoblanadigan buyurtma keyin
        // qayta hisoblanmasligi mumkin (`recalculateOrderTotal` bilan bir formula).
        const bonus = await settleOrderBonus(
          manager,
          persistedOrder,
          createTotals.total,
        );
        if (bonus > 0) {
          persistedOrder.bonusAmount = bonus.toFixed(2);
          persistedOrder.totalAmount = Math.max(
            0,
            createTotals.total - bonus,
          ).toFixed(2);
          await manager.update(
            Order,
            { id: persistedOrder.id },
            {
              bonusAmount: persistedOrder.bonusAmount,
              totalAmount: persistedOrder.totalAmount,
            },
          );
        }
      }

      return persistedOrder;
    });

    // Yetkazish haydovchisi yaratishda oldindan saqlanishi mumkin (keyinroq
    // rejalashtirish uchun), lekin DELIVERY_DRIVER_ASSIGNED yuborilmaydi —
    // buyurtma hali tayyor emas; bildirishnoma operator yetkazishni
    // rejalashtirganda (assignDeliveryDriver) chiqadi.
    const deliveryDriver = savedOrder.deliveryDriverId
      ? await this.support.findUserSummary(savedOrder.deliveryDriverId)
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
      const driver = await this.support.findUserSummary(savedOrder.driverId);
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
      const washer = await this.support.findUserSummary(
        savedOrder.onSiteWasherId,
      );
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

    return this.support.findOne(savedOrder.id);
  }

  /**
   * Korxona shu buyurtmani BAJARA oladimi (`company-readiness.ts`). Narxsiz
   * katalogda buyurtma summasi ma'nosiz, haydovchisiz korxonada «haydovchi
   * olib keladi» buyurtmasi esa pulda abadiy osilib qolardi. Tayinlangan
   * xodimlar va buyurtmani ochayotgan odamning ish haqi ham shu yerda —
   * operator komissiyasi va haydovchi haqi shu buyurtmadan yoziladi.
   */
  private async assertCanOpenOrder(
    companyId: string,
    dto: CreateOrderDto,
    user: AuthUser,
  ): Promise<void> {
    const mode = dto.fulfillmentMode ?? OrderFulfillmentMode.WORKSHOP;
    const isOnSite = mode === OrderFulfillmentMode.ON_SITE;
    const pickupMode = isOnSite
      ? OrderLogisticsMode.DRIVER
      : (dto.pickupMode ?? OrderLogisticsMode.DRIVER);
    const deliveryMode = isOnSite
      ? OrderLogisticsMode.DRIVER
      : (dto.deliveryMode ?? OrderLogisticsMode.DRIVER);

    const pricedServices = await this.serviceRepo
      .createQueryBuilder('s')
      .where('s.company_id = :companyId', { companyId })
      .andWhere('s.is_active = true')
      // Joyida yuvishda o'z narxi bo'lsa O'SHA tekshiriladi (`catalogUnitPrice`
      // bilan bir xil qoida) — sex narxi bor-u joyida narxi 0 bo'lgan xizmat
      // joyida yuvish buyurtmasini «narxli» qilmasin.
      .andWhere(
        isOnSite
          ? 'COALESCE(s.on_site_price_per_unit, s.price_per_unit) > 0'
          : 's.price_per_unit > 0',
      )
      .andWhere('s.fulfillment_scope IN (:...scopes)', {
        scopes: [
          isOnSite
            ? ServiceFulfillmentScope.ON_SITE
            : ServiceFulfillmentScope.WORKSHOP,
          ServiceFulfillmentScope.BOTH,
        ],
      })
      .getCount();
    if (!pricedServices) {
      throw new BadRequestException(noPricedServiceMessage(mode));
    }

    const staffRole = requiredStaffRoleForOrder(mode, pickupMode);
    if (staffRole) {
      const staff = await this.userRepo.count({
        where: { companyId, role: staffRole, isActive: true },
      });
      if (!staff) throw new BadRequestException(noStaffMessage(staffRole));
    }

    await this.payReadiness.assertCanWork(
      companyId,
      [
        user.userId,
        isOnSite ? dto.onSiteWasherId : null,
        !isOnSite && pickupMode === OrderLogisticsMode.DRIVER
          ? dto.driverId
          : null,
        !isOnSite && deliveryMode === OrderLogisticsMode.DRIVER
          ? dto.deliveryDriverId
          : null,
      ],
      user.userId,
    );
  }

  async updateStatus(id: string, dto: UpdateOrderStatusDto, user: AuthUser) {
    const order = await this.support.findOne(id);
    this.lifecycleService.assertTransition(order.status, dto.status);
    this.lifecycleService.assertRoleCanTransition(user.role, dto.status);
    order.status = dto.status;
    await this.orderRepo.save(order);
    return order;
  }

  updateServiceLocation(
    id: string,
    dto: {
      address?: string;
      addressDetails?: string;
      locationLat?: number;
      locationLng?: number;
    },
    user: AuthUser,
  ) {
    return this.support.updateServiceLocation(id, dto, user);
  }

  async addOrderItems(
    orderId: string,
    dto: RecordPickupItemsDto,
    user: AuthUser,
  ) {
    await this.support.assertCanCorrectOrder(user);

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

    const itemStatus = this.resolveAddedItemStatus(order);

    const newItems = await this.support.createItemsFromPickupLines(
      order,
      dto.lines,
      highestItemIndex(order.items ?? []),
      itemStatus,
    );

    // Buyum, summa, holat va jurnal — bitta atomar yozuv. Ilgari to'rttasi
    // ketma-ket, bog'lanmagan holda yozilardi: o'rtada uzilsa buyurtmada
    // buyum bor, summa esa eski bo'lib qolardi.
    await this.dataSource.transaction(async (manager) => {
      await manager.save(newItems);
      await this.support.recalculateOrderTotal(orderId, manager);
      await this.support.syncOrderStatus(orderId, user, manager);

      await this.activityLogService.log(
        {
          orderId,
          activityType: OrderActivityType.ORDER_ITEMS_ADDED,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: {
            itemCount: newItems.length,
            lines: dto.lines,
            inQueue: itemStatus === OrderLifecycleStatus.QUEUED,
          },
        },
        manager,
      );
    });

    return this.support.findOne(orderId);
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

  private assertAdminCanEditOrder(order: { status: OrderLifecycleStatus }) {
    if (order.status === OrderLifecycleStatus.COMPLETED) {
      throw new BadRequestException("Yopilgan buyurtmani tahrirlab bo'lmaydi");
    }
    if (order.status === OrderLifecycleStatus.CANCELLED) {
      throw new BadRequestException(
        "Bekor qilingan buyurtmani tahrirlab bo'lmaydi",
      );
    }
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
    await this.support.assertCanCorrectOrder(user, item.order);
    this.assertAdminCanEditOrder(item.order);

    // Joyida yuvuvchi javon raqamini o‘zgartirmaydi
    if (user.role === UserRole.ON_SITE_WASHER && dto.rackNumber !== undefined) {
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
      // To'r sozlangan bo'lsa admin ham yo'q joyni yoza olmaydi.
      const rack = await this.companyFieldRules.assertAreaSlot(
        companyId,
        'rack',
        item.serviceId,
        dto.rackNumber,
        dto.rackAreaId,
      );
      item.rackNumber = rack.code;
      item.rackAreaId = rack.code ? rack.areaId : null;
    }

    if (dto.defectNote !== undefined) {
      item.defectNote = dto.defectNote.trim() || null;
    }

    if (dto.defectPhotos !== undefined) {
      item.defectPhotos = dto.defectPhotos.filter((url) => !!url);
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.save(item);
      await this.support.recalculateOrderTotal(item.orderId, manager);

      await this.activityLogService.log(
        {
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
        },
        manager,
      );
    });

    return item;
  }

  /**
   * Buyumni buyurtmadan CHIQARISH uchun umumiy tekshiruv.
   *
   * Ikkala oqim (bekor qilish va yo'qolgan deb belgilash) bir xil qoidaga
   * bo'ysunadi: buyurtma tirik bo'lsin, amalga ruxsat bo'lsin va buyurtmada
   * kamida bitta TIRIK buyum qolsin. Oxirgi buyum chiqarilsa buyurtmaning
   * o'zi bekor qilinishi kerak — buni oqimga qoldirmaymiz, chunki u yerda
   * sabab va toifa alohida so'raladi.
   */
  /**
   * @param allowLost Yo'qolgan buyumni ham chiqarishga ruxsat.
   *
   * Yo'qolgan buyumni BEKOR QILISH — «bu buyum umuman bo'lmagan» degan
   * qaror (haydovchi xato yozgan). Bu yo'qotish bo'yicha ikkinchi yechim:
   * birinchisi «Topildi». Rahbarda ikkalasi ham bo'lishi kerak, aks holda
   * xato yozuv abadiy «yo'qolgan» bo'lib osilib qolardi va hisobotni
   * ifloslantirardi.
   */
  private async assertItemRemovable(
    itemId: string,
    user: AuthUser,
    mode: 'cancel' | 'lost',
  ): Promise<OrderItem> {
    const companyId = this.tenantService.requireCompanyId();
    const canRemove = await this.companyPermissions.can(
      companyId,
      user.userId,
      user.role,
      COMPANY_ACTIONS.ORDER_ITEM_REMOVE,
    );
    if (!canRemove) {
      throw new ForbiddenException(
        'Buyumni buyurtmadan chiqarishga ruxsat yo‘q',
      );
    }

    const item = await this.itemRepo.findOne({
      where: { id: itemId, companyId },
      relations: ['order', 'service'],
    });
    if (!item) throw new NotFoundException('Buyum topilmadi');

    const isLost = item.itemStatus === OrderLifecycleStatus.LOST;
    // «Xato yozuv edi» — buyum oqimda YO'Q, summaga ham kirmagan: qolgan
    // gilamlar topshirilib buyurtma yopilgan bo'lsa ham qaror chiqishi kerak,
    // aks holda ish hech qachon to'g'ri natija bilan yopilmasdi.
    if (!(mode === 'cancel' && isLost)) {
      this.assertAdminCanEditOrder(item.order);
      if (isTerminalItemStatus(item.itemStatus)) {
        throw new BadRequestException('Bu buyum allaqachon chiqarilgan');
      }
    }

    // «Oxirgi buyum» qoidasi faqat BEKOR QILISHGA tegishli (u yerda
    // buyurtmani bekor qilish sababi so'raladi). Yo'qolgan gilamda esa bu
    // qoida zarar qilardi: yagona gilam yo'qolsa ish ochilmas, tovon va jarima
    // bog'lanmasdi (egasi qarori, 2026-12-25). Allaqachon yo'qolganini bekor
    // qilish tirik buyumlar sonini kamaytirmaydi.
    if (mode === 'cancel' && !isLost) {
      const liveCount = await this.itemRepo.count({
        where: {
          orderId: item.orderId,
          companyId,
          itemStatus: Not(In(TERMINAL_ITEM_STATUSES)),
        },
      });
      if (liveCount <= 1) {
        throw new BadRequestException(
          'Bu buyurtmadagi oxirgi buyum. Buyumni emas, buyurtmaning o‘zini bekor qiling.',
        );
      }
    }

    return item;
  }

  /**
   * Bitta buyumni bekor qiladi (mijoz voz kechdi, xato kiritilgan va h.k.).
   *
   * Ilgari bunday imkoniyat YO'Q edi: butun buyurtmani bekor qilish yoki
   * buyumni O'CHIRISH (tarix bilan birga) kerak bo'lardi. Endi buyum
   * tarixda qoladi, lekin hisobdan ham, yetkazishdan ham chiqadi.
   */
  async cancelOrderItem(
    itemId: string,
    dto: CancelOrderItemDto,
    user: AuthUser,
  ) {
    // Yo'qolgan buyumni bekor qilish ham shu yo'l bilan: «xato yozuv edi».
    const item = await this.assertItemRemovable(itemId, user, 'cancel');
    const reason = dto.reason?.trim();
    if (!reason) {
      throw new BadRequestException('Bekor qilish izohi majburiy');
    }

    const fromStatus = item.itemStatus;
    const orderId = item.orderId;

    await this.dataSource.transaction(async (manager) => {
      await manager.update(
        OrderItem,
        { id: item.id },
        {
          itemStatus: OrderLifecycleStatus.CANCELLED,
          // Yo'qolgan buyum bekor qilinsa — u qaysi bosqichdan yo'qolgani
          // saqlanadi, «lost» dan emas: tarixda haqiqiy bosqich qolsin.
          cancelledFromStatus: item.lostFromStatus ?? fromStatus,
          cancelReason: reason,
          cancelledAt: new Date(),
          cancelledById: user.userId,
          // Yo'qotish belgilari olib tashlanadi — bu endi yo'qotish emas,
          // xato yozuv. Aks holda yo'qotish hisobotida qolib ketardi.
          lostFromStatus: null,
          lostReason: null,
          lostAt: null,
          lostById: null,
        },
      );
      // Yo'qolgan buyum bekor qilinsa — bu «bunday buyum umuman bo'lmagan»
      // degan QAROR, ya'ni tergovning natijasi. Ish shu natija bilan
      // yopiladi, aks holda xato yozuv abadiy ochiq ish bo'lib osilib
      // qolar va yo'qotish ro'yxatini ifloslantirardi.
      const closedCase =
        fromStatus === OrderLifecycleStatus.LOST
          ? await this.lossCases.closeFromFlow(manager, {
              companyId: item.companyId,
              orderItemId: item.id,
              outcome: LossCaseOutcome.ENTRY_ERROR,
              conclusion: reason,
              closedById: user.userId,
            })
          : null;
      // Yopilgan buyurtma QAYTA HISOBLANMAYDI: buyum summada yo'q edi, hajm
      // chegirmasi esa to'langan narxni orqaga qarab o'zgartirib yuborardi.
      if (
        item.order.status !== OrderLifecycleStatus.COMPLETED &&
        item.order.status !== OrderLifecycleStatus.CANCELLED
      ) {
        await this.support.recalculateOrderTotal(orderId, manager);
        await this.support.syncOrderStatus(orderId, user, manager);
      }
      await this.activityLogService.log(
        {
          orderId,
          activityType: OrderActivityType.ORDER_ITEM_CANCELLED,
          orderItemId: item.id,
          shortId: item.shortId,
          fromStatus,
          toStatus: OrderLifecycleStatus.CANCELLED,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: {
            reason,
            serviceName: item.service?.name ?? null,
            ...(closedCase ? { lossCaseId: closedCase.id } : {}),
          },
        },
        manager,
      );
    });

    return this.overpaymentAware(orderId);
  }

  /**
   * Buyumni YO'QOLGAN deb belgilaydi.
   *
   * Uch tomoni bor va ular ATAYLAB ajratilgan:
   *  - buyum: oqimdan chiqadi, lekin `lostFromStatus` saqlanadi (topilsa
   *    aynan o'sha bosqichga qaytariladi);
   *  - mijoz: yo'qolgan buyum uchun haq olinmaydi (summadan chiqadi), tovon
   *    esa alohida — kassadan chiqim sifatida (`Tovon` chiqim turi);
   *  - xodim: javobgarlik alohida jarima (`LOST_ITEM`), uni admin qo'yadi.
   *
   * Bajarilgan ish haqi SAQLANADI: yuvuvchi gilamni yuvgan bo'lsa, ishi
   * bajarilgan. Yo'qotish uchun javobgarlik — boshqa masala, aralashtirmaymiz.
   */
  async markItemLost(itemId: string, dto: MarkItemLostDto, user: AuthUser) {
    const item = await this.assertItemRemovable(itemId, user, 'lost');
    const reason = dto.reason?.trim();
    if (!reason) {
      throw new BadRequestException('Yo‘qolish izohi majburiy');
    }

    const fromStatus = item.itemStatus;
    const orderId = item.orderId;

    await this.dataSource.transaction(async (manager) => {
      await manager.update(
        OrderItem,
        { id: item.id },
        {
          itemStatus: OrderLifecycleStatus.LOST,
          lostFromStatus: fromStatus,
          lostReason: reason,
          lostAt: new Date(),
          lostById: user.userId,
        },
      );
      // Yo'qotish TERGOVI shu yerda ochiladi — bir tranzaksiyada, aks holda
      // «buyum yo'qolgan, lekin ishi yo'q» degan yarim holat paydo bo'lib,
      // yo'qotish hech kimning ish ro'yxatiga tushmasdi (aynan shu sababdan
      // ilgari yo'qotishlar oylab «hal qilinmagan» bo'lib yotardi).
      await this.lossCases.open(manager, {
        companyId: item.companyId,
        orderId,
        orderItemId: item.id,
        kind: LossCaseKind.LOST,
        fromStatus: fromStatus,
        reason,
        openedById: user.userId,
      });
      await this.support.recalculateOrderTotal(orderId, manager);
      await this.support.syncOrderStatus(orderId, user, manager);
      await this.activityLogService.log(
        {
          orderId,
          activityType: OrderActivityType.ORDER_ITEM_LOST,
          orderItemId: item.id,
          shortId: item.shortId,
          fromStatus,
          toStatus: OrderLifecycleStatus.LOST,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: {
            reason,
            serviceName: item.service?.name ?? null,
            // Oxirgi ma'lum bosqich — qidirishni shu yerdan boshlash kerak.
            lostFromStatus: fromStatus,
          },
        },
        manager,
      );
    });

    return this.overpaymentAware(orderId);
  }

  /**
   * Sexdan berish / ombordan olishda buyum JAVONDA YO'Q.
   *
   * Ruxsat — `WAREHOUSE_DISPATCH` (sexdan beradigan odam). Bu
   * `ORDER_ITEM_REMOVE` emas: beruvchi gilamni izlayotganda rahbarni
   * kutmasin, lekin buyumni istalgan joydan «yo‘qolgan» qila olmasin.
   * Faqat tayyor/ombor bosqichlarida (`DISPATCH_MISSING_STATUSES`).
   *
   * Holat DARROV `lost` bo'ladi (ghost inventory bo'lmasin); pul va
   * ayb keyin `/losses` da hal qilinadi — qabuldagi «kelmadi» bilan
   * bir xil mantiq.
   */
  async markItemMissingAtDispatch(
    itemId: string,
    dto: MarkItemLostDto,
    user: AuthUser,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const canDispatch = await this.companyPermissions.can(
      companyId,
      user.userId,
      user.role,
      COMPANY_ACTIONS.WAREHOUSE_DISPATCH,
    );
    if (!canDispatch) {
      throw new ForbiddenException(
        'Tsexdan berish huquqi yo‘q — buyumni «topilmadi» deb belgilay olmaysiz',
      );
    }

    const item = await this.itemRepo.findOne({
      where: { id: itemId, companyId },
      relations: ['order', 'service'],
    });
    if (!item) throw new NotFoundException('Buyum topilmadi');
    this.assertAdminCanEditOrder(item.order);

    if (
      !(DISPATCH_MISSING_STATUSES as readonly OrderLifecycleStatus[]).includes(
        item.itemStatus,
      )
    ) {
      throw new BadRequestException(
        'Faqat javonda / omborda turishi kerak bo‘lgan buyumni «topilmadi» deb belgilash mumkin',
      );
    }

    const reason = dto.reason?.trim();
    if (!reason) {
      throw new BadRequestException(
        'Izoh majburiy — qayerda qidirganingizni yozing',
      );
    }

    const fromStatus = item.itemStatus;
    const orderId = item.orderId;
    const lostReason = `Tsexdan berishda topilmadi: ${reason}`;

    await this.dataSource.transaction(async (manager) => {
      await manager.update(
        OrderItem,
        { id: item.id },
        {
          itemStatus: OrderLifecycleStatus.LOST,
          lostFromStatus: fromStatus,
          lostReason,
          lostAt: new Date(),
          lostById: user.userId,
        },
      );
      await this.lossCases.open(manager, {
        companyId: item.companyId,
        orderId,
        orderItemId: item.id,
        kind: LossCaseKind.MISSING_AT_DISPATCH,
        fromStatus,
        reason: lostReason,
        openedById: user.userId,
      });
      await this.support.recalculateOrderTotal(orderId, manager);
      await this.support.syncOrderStatus(orderId, user, manager);
      await this.activityLogService.log(
        {
          orderId,
          activityType: OrderActivityType.ORDER_ITEM_LOST,
          orderItemId: item.id,
          shortId: item.shortId,
          fromStatus,
          toStatus: OrderLifecycleStatus.LOST,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: {
            reason: lostReason,
            serviceName: item.service?.name ?? null,
            lostFromStatus: fromStatus,
            kind: LossCaseKind.MISSING_AT_DISPATCH,
          },
        },
        manager,
      );
    });

    return this.overpaymentAware(orderId);
  }

  /**
   * Yo'qolgan buyum topildi — oqimga qaytaradi.
   *
   * Gilam omborda boshqa joydan chiqib qolishi amalda uchraydi, shuning
   * uchun `lost` terminal bo'lsa ham QAYTARILADI: buyum aynan
   * `lostFromStatus` ga tiklanadi va summaga qaytadi. Jarima/tovon esa
   * avtomatik bekor qilinmaydi — ular alohida yozuvlar; «Topildi»
   * natijasida ularni ish sahifasidan qo'lda o'chirish mumkin.
   */
  async markItemFound(itemId: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const canResolve = await this.companyPermissions.can(
      companyId,
      user.userId,
      user.role,
      COMPANY_ACTIONS.LOSS_RESOLVE,
    );
    if (!canResolve) {
      throw new ForbiddenException('Bu amalga ruxsat yo‘q');
    }

    const item = await this.itemRepo.findOne({
      where: { id: itemId, companyId },
      relations: ['order', 'service'],
    });
    if (!item) throw new NotFoundException('Buyum topilmadi');
    if (item.itemStatus !== OrderLifecycleStatus.LOST) {
      throw new BadRequestException('Bu buyum yo‘qolgan deb belgilanmagan');
    }

    // Buyurtma yo'qolish sababli bekor bo'lgan bo'lishi mumkin — qaytarishda
    // holat buyumlardan qayta hisoblanadi, shuning uchun uni ochamiz.
    const stage = item.lostFromStatus ?? OrderLifecycleStatus.PENDING_INTAKE;
    // Buyurtmani ODAM bekor qilgan bo'lsa u ochilmaydi: gilam topildi, lekin
    // mijoz voz kechgan — buyum qolganlari kabi bekor holatga o'tadi, ish esa
    // «topildi» bilan yopiladi.
    const stayCancelled =
      item.order.status === OrderLifecycleStatus.CANCELLED &&
      (item.order.cancelledById !== null ||
        item.order.cancelReasonCategory !== null);
    const restoreTo = stayCancelled ? OrderLifecycleStatus.CANCELLED : stage;
    const orderId = item.orderId;

    await this.dataSource.transaction(async (manager) => {
      await manager.update(
        OrderItem,
        { id: item.id },
        {
          itemStatus: restoreTo,
          lostFromStatus: null,
          lostAt: null,
          lostById: null,
          ...(stayCancelled
            ? {
                cancelledFromStatus: stage,
                cancelledAt: item.order.cancelledAt,
                cancelledById: item.order.cancelledById,
                cancelReason: item.order.cancelReason,
              }
            : {}),
        },
      );
      // Tergov «topildi» natijasi bilan YOPILADI, o'chirilmaydi: hisobotda
      // «nechta yo'qoldi va nechtasi topildi» ko'rinib tursin. Ilgari
      // topilgan buyum hisobotdan butunlay yo'qolardi.
      const closedCase = await this.lossCases.closeFromFlow(manager, {
        companyId: item.companyId,
        orderItemId: item.id,
        outcome: LossCaseOutcome.FOUND,
        conclusion: stayCancelled
          ? 'Buyum topildi. Buyurtma bekor qilingani uchun mijozga qaytariladi.'
          : 'Buyum topildi va oqimga qaytarildi.',
        closedById: user.userId,
      });
      // Buyurtma «hammasi chiqib ketgan» sababli bekor bo'lgan bo'lsa —
      // endi tirik buyum bor, holat qayta hisoblanishi kerak.
      if (
        item.order.status === OrderLifecycleStatus.CANCELLED &&
        !stayCancelled
      ) {
        await manager.update(
          Order,
          { id: orderId, companyId },
          {
            status: restoreTo,
            cancelledAt: null,
            cancelledById: null,
            cancelReason: null,
            cancelledFromStatus: null,
          },
        );
      }
      // Odam bekor qilgan buyurtma summasi hisobotda («bekor qilingan
      // buyurtmalar») turadi — qayta hisoblash uni nolga tushirardi.
      if (!stayCancelled) {
        await this.support.recalculateOrderTotal(orderId, manager);
        await this.support.syncOrderStatus(orderId, user, manager);
      }
      await this.activityLogService.log(
        {
          orderId,
          activityType: OrderActivityType.ORDER_ITEM_FOUND,
          orderItemId: item.id,
          shortId: item.shortId,
          fromStatus: OrderLifecycleStatus.LOST,
          toStatus: restoreTo,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: {
            restoredTo: restoreTo,
            lostReason: item.lostReason,
            ...(closedCase ? { lossCaseId: closedCase.id } : {}),
          },
        },
        manager,
      );
    });

    return this.overpaymentAware(orderId);
  }

  /**
   * Buyurtmani qaytaradi va ORTIQCHA TO'LOV bo'lsa uni ko'rsatadi.
   *
   * Buyum chiqarilganda summa kamayadi va mijoz allaqachon ko'proq to'lagan
   * bo'lishi mumkin. Tizim pulni O'ZI harakatlantirmaydi (kassadan admin
   * bilmagan holda pul chiqmasin) — faqat farqni ko'rsatadi, qaytarish yoki
   * kelishuv admin qo'lida.
   */
  private async overpaymentAware(orderId: string) {
    const order = await this.support.findOne(orderId);
    const overpaid = Number(order.paidAmount) - Number(order.totalAmount);
    return Object.assign(order, {
      overpaidAmount: overpaid > 0.009 ? overpaid.toFixed(2) : null,
    });
  }

  async deleteOrderItem(itemId: string, user: AuthUser) {
    await this.support.assertCanCorrectOrder(user);

    const companyId = this.tenantService.requireCompanyId();
    const item = await this.itemRepo.findOne({
      where: { id: itemId, companyId },
      relations: ['order', 'service'],
    });
    if (!item) throw new NotFoundException('Buyum topilmadi');
    this.assertAdminCanEditOrder(item.order);

    const orderId = item.orderId;

    // O'CHIRISH — faqat XATO KIRITILGAN qator uchun: «bu buyum umuman
    // bo'lmagan». Ish boshlangan buyum o'chirilmaydi, u BEKOR QILINADI
    // (`cancelOrderItem`) — aks holda kim, qachon, nega degan savolga javob
    // beradigan iz yo'qolardi va tarix soxta bo'lib qolardi.
    if (item.itemStatus !== OrderLifecycleStatus.PENDING) {
      throw new BadRequestException(
        'Ish boshlangan buyumni o‘chirib bo‘lmaydi — uni bekor qiling (tarixda qoladi).',
      );
    }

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

    await this.dataSource.transaction(async (manager) => {
      // Tarix uchun buyum ma'lumotini o'chirishdan oldin qayd etamiz
      // (order_item_id o'chgach NULL bo'ladi, shortId esa saqlanadi).
      await this.activityLogService.log(
        {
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
        },
        manager,
      );

      // Yuvuvchi/qadoqlovchi bog'lanishlari CASCADE bilan o'chadi.
      await manager.remove(item);
      await this.support.recalculateOrderTotal(orderId, manager);
      await this.support.syncOrderStatus(orderId, user, manager);
    });

    return this.support.findOne(orderId);
  }

  async updateOrderByAdmin(
    orderId: string,
    dto: UpdateOrderAdminDto,
    user: AuthUser,
  ) {
    await this.support.assertCanCorrectOrder(user);

    const companyId = this.tenantService.requireCompanyId();
    const order = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');
    this.assertAdminCanEditOrder(order);

    const isOnSite = order.fulfillmentMode === OrderFulfillmentMode.ON_SITE;

    // Eski holatni suratga olamiz — jurnal «nimadan nimaga» ni ko'rsatishi
    // kerak. Ilgari faqat yangi qiymat yozilardi va tarixdan foyda yo'q edi.
    const before = this.orderEditSnapshot(order);
    const beforeAddons = order.serviceAddons;
    let touched = false;
    let releasedStop = false;

    if (dto.notes !== undefined) {
      order.notes = dto.notes.trim() || null;
      touched = true;
    }
    if (dto.expectedItems !== undefined) {
      order.expectedItems = normalizeExpectedItems(dto.expectedItems);
      touched = true;
    }
    if (dto.deliveryNotes !== undefined) {
      order.deliveryNotes = dto.deliveryNotes.trim() || null;
      touched = true;
    }
    if (dto.driverNote !== undefined) {
      if (isOnSite) {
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
    if (
      dto.pickupScheduledAt !== undefined ||
      dto.pickupWindowEnd !== undefined ||
      dto.pickupWindowKind !== undefined
    ) {
      if (isOnSite) {
        order.onSiteScheduledAt = dto.pickupScheduledAt
          ? new Date(dto.pickupScheduledAt)
          : null;
      } else {
        // Uchala ustun BIRGA yoziladi: faqat boshini almashtirish eski
        // oraliq oxirini qoldirib, «14:00–12:00» kabi buzuq oraliq berardi.
        const window = normalizeTimeWindow({
          at: dto.pickupScheduledAt,
          end: dto.pickupWindowEnd,
          kind: dto.pickupWindowKind,
        });
        assertWindowNotPast(window, orderWindow(order, 'pickup'));
        Object.assign(order, windowColumns('pickup', window));
        // Yangi vaqt kelishildi — buyurtma navbatga qaytadi.
        if (window.at) clearVisitFailed(order);
        // Haydovchi yo'lda edi, ofis esa vaqtni surdi: `rescheduleByDriver`
        // bilan bir qoida. Aks holda u ertangi mijozga «Yo'lda» bo'lib qolar
        // va keyingi manzilga chiqa olmasdi.
        if (
          order.status === OrderLifecycleStatus.IN_TRANSIT &&
          !order.pickupInVanAt &&
          leavesCurrentStop(window)
        ) {
          order.status = OrderLifecycleStatus.PENDING;
          order.pickupEnRouteAt = null;
          if (!order.promiseManual) order.promisedAt = null;
          releasedStop = true;
        }
      }
      touched = true;
    }
    if (dto.onSiteScheduledAt !== undefined) {
      order.onSiteScheduledAt = dto.onSiteScheduledAt
        ? new Date(dto.onSiteScheduledAt)
        : null;
      touched = true;
    }
    // Joyida yuvishda tur ham, mustaqil va'da sanasi ham YO'Q. Jimgina
    // e'tiborsiz qoldirilsa admin «saqladim» deb o'ylab qolardi, shuning
    // uchun ochiq xato: to'g'ri maydon — tashrif vaqti.
    if (isOnSite && dto.orderType !== undefined) {
      throw new BadRequestException(
        'Joyida yuvishda buyurtma turi (standart/tezkor) yo‘q',
      );
    }
    if (isOnSite && dto.promisedAt !== undefined) {
      throw new BadRequestException(
        'Joyida yuvishda muddat tashrif vaqtidan olinadi — tashrif vaqtini o‘zgartiring',
      );
    }

    if (dto.orderType !== undefined) {
      order.orderType = dto.orderType;
      touched = true;
    }
    if (dto.promisedAt !== undefined) {
      // Qiymat berilsa — qo'lda kiritilgan; null — avtomatikka qaytadi.
      const next = dto.promisedAt ? new Date(dto.promisedAt) : null;
      order.originalPromisedAt = originalPromiseAfterEdit(
        order,
        next,
        before.orderType !== order.orderType,
      );
      order.promisedAt = next;
      order.promiseManual = Boolean(dto.promisedAt);
      touched = true;
    }

    // Tur o'zgargan bo'lsa muddat ham o'zgaradi — qo'lda kiritilgani
    // bosilmaydi. Joyida yuvishda esa tashrif vaqti ko'chsa muddat SHU
    // YERDA ergashadi (`refresh` u yerda `promiseManual` ga qaramaydi).
    if (touched && (isOnSite || !order.promiseManual)) {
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
    // Amaldagi narxlar (`servicePriceOverrides`) bu yerda YOZILMAYDI —
    // pastdagi `recalculateOrderTotal` ularni qoidadan chiqaradi.
    if (
      dto.servicePriceOverrides !== undefined &&
      !isStaleRulesResend(order, dto.servicePriceOverrides)
    ) {
      order.servicePriceRules = toPriceRules(dto.servicePriceOverrides);
      touched = true;
    }

    if (dto.serviceAddons !== undefined) {
      if (isOnSite && dto.serviceAddons.length) {
        throw new BadRequestException(
          'Qo‘shimcha xizmat faqat olib ketib yuviladigan buyurtmada',
        );
      }
      order.serviceAddons = await this.resolveAddons(
        this.dataSource.manager,
        companyId,
        dto.serviceAddons,
        order.serviceAddons,
      );
      touched = true;
    }

    if (!touched) {
      throw new BadRequestException('Kamida bitta maydon kiritilishi kerak');
    }

    // Buyurtma maydonlari, qayta hisoblangan summa va tarix yozuvi —
    // bitta atomar yozuv.
    await this.dataSource.transaction(async (manager) => {
      await manager.save(order);
      if (releasedStop) {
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
      // Tezkor ↔ standart: katalog narxida turgan buyum yangi tur narxiga.
      await this.support.repriceItemsAfterEdit(
        orderId,
        {
          orderType: before.orderType as OrderType | null,
          serviceAddons: beforeAddons,
        },
        manager,
      );
      await this.support.recalculateOrderTotal(orderId, manager);

      // Jami summa qayta hisoblangandan keyin o'qiymiz — chegirma o'zgarishi
      // summani ham o'zgartiradi va buni tarixda ko'rish muhim. O'qish SHU
      // tranzaksiyadan: aks holda hali commit bo'lmagan qiymat ko'rinmasdi.
      const updated = await manager.findOne(Order, {
        where: { id: orderId, companyId },
      });
      const changes = diffFields(
        before,
        this.orderEditSnapshot(updated ?? order),
      );

      if (hasChanges(changes)) {
        const typeChanged = before.orderType !== (updated ?? order).orderType;

        if (typeChanged) {
          await this.activityLogService.log(
            {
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
                  ...(changes.promisedAt
                    ? { promisedAt: changes.promisedAt }
                    : {}),
                },
                promisedAt:
                  (updated ?? order).promisedAt?.toISOString() ?? null,
                note: null,
              },
            },
            manager,
          );
        }

        // Turdan boshqa maydonlar ham o‘zgagan bo‘lsa — umumiy jurnal.
        const otherChanges = { ...changes };
        if (typeChanged) {
          delete otherChanges.orderType;
          delete otherChanges.promisedAt;
        }
        if (hasChanges(otherChanges) || !typeChanged) {
          await this.activityLogService.log(
            {
              orderId,
              activityType: OrderActivityType.ORDER_UPDATED,
              performedById: user.userId,
              performedByRole: user.role,
              metadata: {
                changes: typeChanged ? otherChanges : changes,
                note: null,
              },
            },
            manager,
          );
        }
      }
    });

    return this.support.findOne(orderId);
  }

  /**
   * Buyurtmaga promokod qo'shish. Ruxsat — buyurtmani tahrirlash bilan bir xil
   * (`assertCanCorrectOrder`): kod rahbar ruxsat bergan chegirma, uni
   * operator mijoz aytganda kiritadi. Summa qayta hisoblanadi; to'langan
   * buyurtmada ortiqcha to'lov qaytadi (`overpaymentAware`) — qo'lda
   * chegirma o'zgarishi bilan bir xil.
   */
  async applyPromoCode(orderId: string, code: string, user: AuthUser) {
    await this.support.assertCanCorrectOrder(user);
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');
    this.assertAdminCanEditOrder(order);

    await this.dataSource.transaction(async (manager) => {
      const before = order.totalAmount;
      const target = await this.attachPromoOrThrow(manager, {
        companyId,
        orderId,
        code,
        actorId: user.userId,
      });
      await this.support.recalculateOrderTotal(orderId, manager);
      const updated = await manager.findOneOrFail(Order, {
        where: { id: orderId, companyId },
      });
      await this.activityLogService.log(
        {
          orderId,
          activityType: OrderActivityType.ORDER_UPDATED,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: {
            changes: {
              promoCode: { from: null, to: normalizePromoCode(code) },
              totalAmount: { from: before, to: updated.totalAmount },
            },
            ...target,
            note: null,
          },
        },
        manager,
      );
    });
    return this.overpaymentAware(orderId);
  }

  /**
   * Bot yoki Kabinet murojaati buyurtmaga bog'langanda (`convertForOrder`,
   * navbat) — murojaatdagi promokod va kanal bonusi buyurtmaga qo'shiladi.
   * Ikkalasi bo'lsa ikkala nomzod turadi, kattasi qo'llanadi (qarori 5).
   * IDEMPOTENT: navbat qayta yetkazsa ikkinchi marta qo'shilmaydi. Kod
   * yuborilgandan keyin yaroqsiz bo'lib qolsa (limit tugadi) — tarixga
   * sababi bilan yoziladi, buyurtma to'xtamaydi.
   */
  async applyRequestPromotions(order: {
    id: string;
    companyId: string;
  }): Promise<void> {
    // Navbat (outbox) so'rovsiz ishlaydi — korxona konteksti yo'q, tarix
    // yozuvi (`OrderActivityLogService.log`) esa uni talab qiladi. Kontekstsiz
    // xato navbatni qayta-qayta urar va «buyurtma ochildi» ham ketmasdi.
    const store = TenantContext.getStore();
    if (store?.companyId !== order.companyId) {
      return TenantContext.run(
        {
          ...(store ?? { userId: 'system', role: 'system' }),
          companyId: order.companyId,
        },
        () => this.applyRequestPromotions(order),
      );
    }
    const requests = await this.dataSource.query<
      {
        via: string | null;
        promo_code: string | null;
        chat_id: string | null;
      }[]
    >(
      `SELECT via, promo_code, chat_id FROM customer_order_requests
        WHERE company_id = $1 AND order_id = $2 AND status = 'converted'
          AND source = 'telegram' AND via IS NOT NULL`,
      [order.companyId, order.id],
    );
    await this.dataSource.transaction(async (manager) => {
      // Qulf: buyurtma ochilgan zahoti buyum yozilsa, qayta hisoblash eski
      // buyumlar ro'yxatini saqlab xato berar va chegirma 1 daqiqa kechikardi.
      // Buyum qatori buyurtmaga bog'langan — yozuvi shu qulfni kutadi.
      const before = await manager.findOne(Order, {
        where: { id: order.id, companyId: order.companyId },
        select: ['id', 'totalAmount', 'status', 'customerId'],
        lock: { mode: 'pessimistic_write' },
      });
      if (!before) return;
      const added: string[] = [];
      const rejected: Array<{ code: string; reason: string }> = [];
      for (const r of requests) {
        // AI suhbati ham bot ichida — kanali bot.
        const via = r.via === 'app' ? 'app' : 'bot';
        if (r.promo_code) {
          const res = await this.promotions.attachByCode(manager, {
            companyId: order.companyId,
            orderId: order.id,
            code: r.promo_code,
            source: via,
            actorId: null,
          });
          if (res.ok) added.push(normalizePromoCode(r.promo_code));
          else if (res.reason !== 'already_applied') {
            rejected.push({ code: r.promo_code, reason: res.reason });
          }
        }
        const bonus = await this.promotions.attachChannelBonus(manager, {
          companyId: order.companyId,
          orderId: order.id,
          via,
        });
        if (bonus) added.push(`bonus:${via}`);
      }
      // «Do'st tavsiyasi» — murojaatsiz (operator ochgan) buyurtmada ham:
      // do'st havola bilan kelib keyin qo'ng'iroq qilgan bo'lishi mumkin,
      // taklif qilganning mukofoti esa istalgan keyingi buyurtmaga.
      const [customer] = before.customerId
        ? await manager.query<{ telegram_chat_id: string | null }[]>(
            `SELECT telegram_chat_id FROM customers WHERE id = $1`,
            [before.customerId],
          )
        : [];
      const chatIds = [
        ...requests.map((r) => r.chat_id),
        customer?.telegram_chat_id ?? null,
      ].filter((x): x is string => !!x);
      const firstVia = requests[0]?.via;
      added.push(
        ...(await applyReferralToOrder(
          manager,
          {
            id: order.id,
            companyId: order.companyId,
            customerId: before.customerId,
          },
          {
            chatIds,
            source: firstVia
              ? firstVia === 'app'
                ? 'app'
                : 'bot'
              : 'operator',
          },
        )),
      );
      // Xodim bergan sovg'a (norozi mijozga uzr) — istalgan keyingi buyurtmaga.
      added.push(
        ...(await applyGiftToOrder(
          manager,
          {
            id: order.id,
            companyId: order.companyId,
            customerId: before.customerId,
          },
          firstVia ? (firstVia === 'app' ? 'app' : 'bot') : 'operator',
        )),
      );
      if (!added.length && !rejected.length) return;
      await this.support.recalculateOrderTotal(order.id, manager);
      const after = await manager.findOneOrFail(Order, {
        where: { id: order.id, companyId: order.companyId },
        select: ['id', 'totalAmount'],
      });
      await this.activityLogService.log(
        {
          orderId: order.id,
          activityType: OrderActivityType.ORDER_UPDATED,
          performedById: null,
          performedByRole: null,
          metadata: {
            changes: {
              ...(added.length
                ? { promoCode: { from: null, to: added.join(', ') } }
                : {}),
              ...(before.totalAmount !== after.totalAmount
                ? {
                    totalAmount: {
                      from: before.totalAmount,
                      to: after.totalAmount,
                    },
                  }
                : {}),
            },
            promoRejected: rejected.length ? rejected : undefined,
            note: 'customer_request',
          },
        },
        manager,
      );
    });
  }

  /** Aksiyani buyurtmadan olib tashlash — limit o'z-o'zidan bo'shaydi. */
  async removePromo(
    orderId: string,
    user: AuthUser,
    promotionId?: string,
    giftId?: string,
  ) {
    await this.support.assertCanCorrectOrder(user);
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');
    this.assertAdminCanEditOrder(order);

    await this.dataSource.transaction(async (manager) => {
      const [row] = await manager.query<{ code: string | null }[]>(
        `SELECT COALESCE(op.code_entered, p.code,
                  CASE WHEN op.gift_id IS NOT NULL THEN 'Sovg‘a' END) AS code
           FROM order_promotions op LEFT JOIN promotions p ON p.id = op.promotion_id
          WHERE op.order_id = $1 AND op.removed_at IS NULL
            AND ($2::uuid IS NULL OR op.promotion_id = $2::uuid)
            AND ($3::uuid IS NULL OR op.gift_id = $3::uuid)
          LIMIT 1`,
        [orderId, promotionId ?? null, giftId ?? null],
      );
      // Olib tashlangan sovg'a mijozda QOLADI (keyingi buyurtmaga) —
      // `availableGift` olib tashlangan qatorni ishlatilgan deb sanamaydi.
      const removed = await this.promotions.remove(manager, {
        companyId,
        orderId,
        actorId: user.userId,
        promotionId,
        giftId,
      });
      if (!removed) throw new BadRequestException('Buyurtmada aksiya yo‘q');
      const before = order.totalAmount;
      await this.support.recalculateOrderTotal(orderId, manager);
      const updated = await manager.findOneOrFail(Order, {
        where: { id: orderId, companyId },
      });
      await this.activityLogService.log(
        {
          orderId,
          activityType: OrderActivityType.ORDER_UPDATED,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: {
            changes: {
              promoCode: { from: row?.code ?? null, to: null },
              totalAmount: { from: before, to: updated.totalAmount },
            },
            note: null,
          },
        },
        manager,
      );
    });
    return this.overpaymentAware(orderId);
  }

  /** Kod shu mijozga yaraydimi — buyurtma hali yo'q; bog'lashda qayta tekshiriladi. */
  async checkPromo(code: string, customerId: string | null) {
    const result = await this.promotions.checkCodeForCustomer(
      this.orderRepo.manager,
      {
        companyId: this.tenantService.requireCompanyId(),
        customerId,
        code,
        forStaff: true,
      },
    );
    if (!result.ok) return result;
    const p = result.promotion;
    return {
      ok: true as const,
      offer: {
        code: p.code,
        name: p.name ?? null,
        rewardType: p.rewardType,
        rewardValue: p.rewardValue,
        maxDiscount: p.maxDiscount,
        minOrderAmount: p.minOrderAmount,
      },
    };
  }

  async assertPromoUsable(code: string, customerId: string | null) {
    const result = await this.checkPromo(code, customerId);
    if (!result.ok) throw this.promoRejected(result.reason);
  }

  private promoRejected(reason: PromotionRejection) {
    return new BadRequestException({
      message: PROMOTION_REJECTION_TEXT[reason],
      code: 'promo_rejected',
      reason,
    });
  }

  private async attachPromoOrThrow(
    manager: EntityManager,
    input: {
      companyId: string;
      orderId: string;
      code: string;
      actorId: string;
    },
  ): Promise<{ promotionId: string | null; giftId: string | null }> {
    const result = await this.promotions.attachByCode(manager, {
      ...input,
      source: 'operator',
    });
    if (!result.ok) {
      throw this.promoRejected(result.reason);
    }
    return { promotionId: result.promotionId, giftId: result.giftId };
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
   *
   * FAQAT SEX oqimida: joyida yuvishda navbat yo'q, tashrif jadvali bor.
   */
  async setUrgent(orderId: string, dto: SetOrderUrgentDto, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    await this.assertCanMarkUrgent(companyId, user);

    const order = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');
    if (order.fulfillmentMode === OrderFulfillmentMode.ON_SITE) {
      throw new BadRequestException(
        'Joyida yuvishda shoshilinch yo‘q — tashrif vaqtini oldinga suring',
      );
    }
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

    return this.support.findOne(orderId);
  }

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
      expectedItems: expectedItemsText(order.expectedItems),
      deliveryNotes: order.deliveryNotes,
      driverNote: order.driverNote,
      onSiteNote: order.onSiteNote,
      // Oraliq — BITTA matn: «boshi 00:00 → oxiri 23:59» kabi uch ustunli
      // farq tarixda o'qilmasdi. Eski yozuvlarda `pickupScheduledAt` qoladi.
      pickupWindow: timeWindowLabel(orderWindow(order, 'pickup'), 'uz', null),
      onSiteScheduledAt: order.onSiteScheduledAt,
      orderType: order.orderType,
      isUrgent: order.isUrgent,
      urgentReason: order.urgentReason,
      promisedAt: order.promisedAt,
      discountType: order.discountType,
      discountPercent: order.discountPercent,
      discountValue: order.discountValue,
      // Operator kelishgan QOIDA kuzatiladi; amaldagi narx undan kelib chiqadi.
      servicePriceOverrides: order.servicePriceRules
        ? JSON.stringify(order.servicePriceRules)
        : null,
      serviceAddons: order.serviceAddons?.length
        ? addonsHistoryText(order.serviceAddons)
        : null,
      totalAmount: order.totalAmount,
    };
  }

  /** Tanlangan qo'shimchalar — nomi va narxi shu korxona katalogidan. */
  /**
   * Mijoz o'zi olib kelsa uyida «Yig'ib olish», o'zi olib ketsa «Solib berish»
   * bo'lmaydi: hech kim bormaydi, narxga esa qo'shilib qolardi (2026-12-25).
   */
  private withoutSkippedHomeWorks(
    addons: OrderServiceAddon[] | null,
    dto: Pick<CreateOrderDto, 'pickupMode' | 'deliveryMode'>,
  ): OrderServiceAddon[] | null {
    return (
      addons?.filter(
        (a) =>
          !(
            (a.leg === 'pickup' &&
              dto.pickupMode === OrderLogisticsMode.CUSTOMER) ||
            (a.leg === 'delivery' &&
              dto.deliveryMode === OrderLogisticsMode.CUSTOMER)
          ),
      ) ?? null
    );
  }

  private async resolveAddons(
    manager: EntityManager,
    companyId: string,
    wanted: OrderServiceAddonDto[] | undefined,
    frozen: OrderServiceAddon[] | null = null,
  ): Promise<OrderServiceAddon[] | null> {
    if (!wanted) return null;
    // Bo'sh ro'yxat — operator hammasini OLIB TASHLAGAN; `null` — so'ralmagan.
    // Farqi haydovchida: so'ralmaganda «odatda» ishi belgilangan turadi.
    if (!wanted.length) return [];
    const services = await manager.find(Service, {
      where: {
        id: In([...new Set(wanted.map((w) => w.serviceId))]),
        companyId,
      },
      select: ['id', 'addons'],
    });
    const { addons, unknown } = freezeOrderAddons(wanted, services, frozen);
    if (unknown) {
      throw new BadRequestException(
        'Qo‘shimcha xizmat topilmadi — sahifani yangilang',
      );
    }
    return addons;
  }

  // ─── Joyida yuvish (on-site) ─────────────────────────────────
}
