import { stepReadyAt, workSpan } from '../../common/utils/item-step.util';
import { discountBaseOf } from '../../common/utils/addon-pricing.util';
import { findActiveStopRow, findActiveStopRows } from './active-stop.query';
import { settleOrderBonus } from '../bonus/order-bonus';
import { sameSpot } from './same-spot';
import {
  addonsUnitTotal,
  freezeOrderAddons,
  ownAddonsTotal,
  type OrderServiceAddon,
} from '../../common/utils/service-addons.util';
import {
  resolvePriceRules,
  unconditionalOverrides,
} from '../../common/utils/price-rules.util';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Repository, SelectQueryBuilder } from 'typeorm';
import {
  OrderActivityType,
  OrderFulfillmentMode,
  OrderIntakeReason,
  OrderLifecycleStatus,
  OrderLogisticsMode,
  OrderType,
  RewashCategory,
  ServiceUnitType,
  UserRole,
  WorkLogRole,
  WorkLogStatus,
  ORDER_STATUS_FLOW,
  isTerminalItemStatus,
} from '../../common/enums';
import { AuthUser } from '../../common/interfaces/auth.interface';
import { TenantService } from '../../common/services/tenant.service';
import { TenantContext } from '../../common/context/tenant.context';
import { OrderActivityLogService } from '../../common/services/order-activity-log.service';
import { OrderNumberService } from '../../common/services/order-number.service';
import { applyItemStageTimestamps } from '../../common/utils/stage-timing.util';
import { liveOrderItems } from '../../common/utils/order-items.util';
import { nextReadyAt } from '../../common/utils/order-ready.util';
import {
  catalogUnitPrice,
  itemPriceParts,
  computeOrderTotals,
  resolveItemUnitPrice,
} from '../../common/utils/order-pricing.util';
import {
  loadOrderPromoRows,
  loadOrderPromoViews,
  markPromoWinner,
  pickPromoCandidate,
  toPromoRule,
} from '../promotions/order-promo-rule';
import { assertServiceMatchesFulfillment } from '../../common/utils/service-fulfillment.util';
import {
  CUSTOMER_MAP_PIN_REQUIRED,
  hasCustomerMapPin,
} from '../../common/utils/customer-map-pin.util';
import { resolveOrderServiceLocation } from '../../common/utils/order-service-address.util';
import { pinMoved, staffPinSource } from '../../common/utils/pin-source.util';
import { Order } from '../../entities/order.entity';
import { OrderItem } from '../../entities/order-item.entity';
import { OrderItemWasher } from '../../entities/order-item-washer.entity';
import { OrderItemWork } from '../../entities/order-item-work.entity';
import { OrderItemWorkLog } from '../../entities/order-item-work-log.entity';
import { OrderItemPackager } from '../../entities/order-item-packager.entity';
import { CompensationPlan } from '../../entities/compensation-plan.entity';
import { Customer } from '../../entities/customer.entity';
import { PayrollSettings } from '../../entities/payroll-settings.entity';
import { Service } from '../../entities/service.entity';
import { User } from '../../entities/user.entity';
import { PayrollService } from '../payroll/payroll.service';
import { RewashPenaltyService } from '../payroll/rewash-penalty.service';
import { RecordPickupItemsDto } from './dto/order.dto';

/**
 * Buyurtma sohalari ORASIDA ulashiladigan yordamchilar.
 *
 * `orders.service.ts` 10 000 qatordan oshgan edi va uni bo'lishga urinishda
 * bir muammo chiqadi: yordamchilarning bir qismi bir nechta sohaga tegishli
 * (summani qayta hisoblash qabulda ham, sexda ham, tahrirda ham kerak).
 * Ular hech bir sohaga tegishli emas — shuning uchun shu yerda, YADROda.
 *
 * O'lchangan holat: 63 ta private yordamchidan faqat 18 tasi ikki va undan
 * ortiq sohada ishlatiladi. Qolgan 45 tasi o'z sohasi bilan birga ko'chadi.
 * Ya'ni bo'linish chegaralari aniq va bu servis kichik qoladi — bu yerga
 * «boshqa joyga to'g'ri kelmagan hamma narsa» tashlanmasin.
 */
@Injectable()
export class OrderSupportService {
  constructor(
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(OrderItem)
    private readonly itemRepo: Repository<OrderItem>,
    @InjectRepository(OrderItemWasher)
    private readonly itemWasherRepo: Repository<OrderItemWasher>,
    @InjectRepository(Service)
    private readonly serviceRepo: Repository<Service>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Customer)
    private readonly customerRepo: Repository<Customer>,
    private readonly tenantService: TenantService,
    private readonly orderNumberService: OrderNumberService,
    private readonly activityLogService: OrderActivityLogService,
    private readonly payrollService: PayrollService,
    private readonly rewashPenalty: RewashPenaltyService,
  ) {}

  /**
   * KPI ulushini qayta hisoblaydi: faqat FAOL (approved) yuvuvchilar orasida
   * 1 / N. Tasdiqlanmagan so'rovlar ulush olmaydi (share = 0).
   */
  /**
   * Faol yuvuvchilar KPI ulushini teng bo‘lib beradi (1 / n).
   * Jamoa o‘zgaganda chaqiriladi — qo‘lda foizlar qayta tenglashtiriladi.
   */
  async recomputeWasherShares(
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

  /**
   * Qo‘lda foizlar (0–100). Yig‘indi 100% bo‘lishi shart.
   */
  async applyWasherShares(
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

  /**
   * Buyum qatorini qulflaydi va holati so'rov boshida o'qilgandek ekanini
   * tekshiradi — tranzaksiyaning BIRINCHI ishi. Ikki odam (yoki ikki marta
   * bosish) bitta buyumni birga o'tkazsa, ikkinchisi shu yerda to'xtaydi:
   * aks holda ish haqi ikki marta yozilardi (2026-12-23).
   */
  async lockItemAt(
    manager: EntityManager,
    item: Pick<OrderItem, 'id' | 'companyId' | 'shortId'>,
    expected: OrderLifecycleStatus,
  ): Promise<void> {
    const rows: Array<{ item_status: OrderLifecycleStatus }> =
      await manager.query(
        `SELECT item_status FROM order_items
          WHERE id = $1 AND company_id = $2 FOR UPDATE`,
        [item.id, item.companyId],
      );
    if (rows[0]?.item_status !== expected) {
      throw new ConflictException(
        `${item.shortId} holati hozirgina o‘zgardi — sahifani yangilang`,
      );
    }
  }

  /**
   * Buyum yuvib/qadoqlab bo'linganda — har bir FAOL (approved) ishchi uchun
   * "Bajarilgan ish jurnali"ga COUNTED yozuv qo'shadi. Bu yozuv qayta yuvishda
   * o'chirilmaydi (RETURNED ga o'tadi), shu bois "Bajarilgan" tarixi va KPI
   * doimiy saqlanadi. Tarif/foiz shu paytda muzlatiladi.
   */
  async recordWorkCompletions(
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
    const span = await this.workSpanOf(manager, item, role);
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
          ...span,
          completedAt,
        });
      }),
    );
  }

  /** Shu ish qachondan beri mumkin edi va qachon boshlangan — jurnalda qoladi. */
  private async workSpanOf(
    manager: EntityManager,
    item: OrderItem,
    role: WorkLogRole,
  ) {
    if (role === WorkLogRole.ON_SITE_WASHER) {
      return workSpan(item.washingStartedAt, null);
    }
    const works = await manager.find(OrderItemWork, {
      where: { companyId: item.companyId, orderItemId: item.id },
    });
    return role === WorkLogRole.WASHER
      ? workSpan(item.washingStartedAt, stepReadyAt(item, 'wash', works))
      : workSpan(item.packagingStartedAt, stepReadyAt(item, 'pack', works));
  }

  /**
   * Buyum qayta yuvishga qaytarilganda — shu buyumning barcha COUNTED ish
   * yozuvlarini RETURNED ga o'tkazadi (o'chirmaydi). Ishchilarda ish "Bajarilgan"da
   * qoladi, biroq KPI'ga hisoblanmaydi.
   */

  /**
   * Buyum qayta yuvishga qaytarilganda — shu buyumning barcha COUNTED ish
   * yozuvlarini RETURNED ga o'tkazadi (o'chirmaydi). Ishchilarda ish "Bajarilgan"da
   * qoladi, biroq KPI'ga hisoblanmaydi.
   */
  async markWorkCompletionsReturned(
    manager: EntityManager,
    itemId: string,
    companyId: string,
    returnedByRole: string | null,
    returnedById: string | null,
    rewashReason: string | null,
    rewashCategory: string | null = null,
    rewashExtraCategories: string[] = [],
  ): Promise<void> {
    // Qaytayotgan yozuvlar — ular uchun hisobga tushgan pul ayiriladi.
    const returning = await manager.find(OrderItemWorkLog, {
      where: { orderItemId: itemId, companyId, status: WorkLogStatus.COUNTED },
      select: ['id'],
    });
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

    // Qayta yuvilgan buyumda sex ishlari ham yangidan qilinadi.
    await manager.delete(OrderItemWork, { orderItemId: itemId, companyId });

    // Jarima SHU YERDA yoziladi — qaytarishning yagona nuqtasi shu.
    // Ish haqini yopishgacha kutilsa, summa xodimga uch hafta noma'lum
    // qolardi va tizimda ikkinchi, boshqacha ishlaydigan jarima oqimi
    // paydo bo'lardi. Bitta tranzaksiya ichida: qaytarish bo'ldi-yu
    // jarima yozilmadi degan yarim holat bo'lmaydi.
    const item = await manager.findOne(OrderItem, {
      where: { id: itemId, companyId },
      select: ['id', 'orderId', 'shortId'],
    });
    if (!item) return;
    // Sex ishi ish tugagan kuni hisobga tushgan — qaytgan kuni aynan o'sha
    // summa ayiriladi (`rewash_pay_back`). Qat'iy jarimadan (pastda) alohida.
    const payBack = await this.payrollService.reverseWorkPayForReturn(manager, {
      companyId,
      orderItemId: itemId,
      logIds: returning.map((l) => l.id),
      actorId: returnedById,
    });
    const charges = await this.rewashPenalty.chargeForItemReturn(manager, {
      companyId,
      orderId: item.orderId,
      orderItemId: itemId,
      actorId: returnedById,
    });

    // Xodimga «hisobingizdan qancha ushlandi va nega» — o'sha tranzaksiyada
    // hodisa bo'lib yoziladi, xabar navbatdan (commitdan keyin) ketadi.
    const workerIds = new Set([
      ...charges.map((c) => c.workerId),
      ...payBack.keys(),
    ]);
    if (!workerIds.size) return;
    const workers = [...workerIds].map((workerId) => {
      const c = charges.find((x) => x.workerId === workerId);
      return {
        workerId,
        penalty: c?.penalty ?? 0,
        payBack: payBack.get(workerId) ?? 0,
        status: c?.status ?? 'off',
        ordinal: c?.ordinal ?? null,
        quota: c?.quota ?? null,
        window: c?.window ?? null,
        mode: c?.mode ?? null,
      };
    });
    await this.activityLogService.log(
      {
        orderId: item.orderId,
        activityType: OrderActivityType.REWASH_CHARGED,
        orderItemId: itemId,
        shortId: item.shortId,
        performedById: returnedById,
        performedByRole: returnedByRole,
        metadata: { workers },
      },
      manager,
    );
  }

  /** Asosiy + qo‘shimcha kategoriyani normallashtiradi; "Boshqa"da izoh majburiy. */

  /** Asosiy + qo‘shimcha kategoriyani normallashtiradi; "Boshqa"da izoh majburiy. */
  resolveRewashCategories(
    category: RewashCategory,
    extra: RewashCategory[] | undefined,
    note: string | null | undefined,
  ): {
    category: RewashCategory;
    extras: RewashCategory[];
    note: string | null;
  } {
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

  async loadOrderWithItems(id: string): Promise<Order> {
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.orderRepo.findOne({
      where: { id, companyId },
      relations: ['items'],
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');
    return order;
  }

  /** Buyum holatlarini ko'chirish + har biriga tarix yozuvi. */

  /** Buyum holatlarini ko'chirish + har biriga tarix yozuvi. */
  async moveOrderItems(
    order: Order,
    fromStatuses: OrderLifecycleStatus[],
    toStatus: OrderLifecycleStatus,
    user: AuthUser,
    manager?: EntityManager,
  ) {
    const repo = manager ? manager.getRepository(OrderItem) : this.itemRepo;
    const fromSet = new Set(fromStatuses);
    for (const item of order.items) {
      if (!fromSet.has(item.itemStatus)) continue;
      const fromStatus = item.itemStatus;
      applyItemStageTimestamps(item, toStatus);
      item.itemStatus = toStatus;
      await repo.save(item);
      await this.activityLogService.log(
        {
          orderId: order.id,
          activityType: OrderActivityType.ITEM_STATUS_CHANGED,
          orderItemId: item.id,
          shortId: item.shortId,
          fromStatus,
          toStatus,
          performedById: user.userId,
          performedByRole: user.role,
        },
        manager,
      );
    }
  }

  /**
   * Case 1 & 2 — Operator buyurtmani omborga qo'yishni boshlaydi.
   * Manba: PACKAGED (rejalashtirilmagan) yoki READY_FOR_DELIVERY (rejalashtirilgan).
   * Buyumlar PENDING_STORAGE ga o'tadi; jismonan skladga qo'yishni qadoqlovchi tasdiqlaydi.
   */

  async createItemsFromPickupLines(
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
      assertServiceMatchesFulfillment(
        service.fulfillmentScope,
        order.fulfillmentMode,
        service.name,
      );

      const count = Math.max(1, Math.floor(line.quantity));
      const area =
        line.width && line.length ? line.width * line.length : undefined;
      const lineAddons = this.lineAddons(order, service, line.addons);

      for (let i = 0; i < count; i++) {
        itemIndex += 1;
        // Qatordagi ish birinchi `count` ta buyumga: «2 gilamdan 1 tasiga».
        const addons = lineAddons ? lineAddons(i) : null;
        const resolvedUnitPrice = resolveItemUnitPrice(
          {
            unitPrice:
              line.unitPrice != null && line.unitPrice >= 0
                ? line.unitPrice.toFixed(2)
                : null,
            addons,
          },
          service,
          // Buyumga faqat SHARTSIZ kelishilgan narx muzlatiladi — shartli
          // narx hajmga bog'liq va qayta hisoblashda qo'llanadi.
          unconditionalOverrides(order.servicePriceRules, order.serviceAddons),
          service.id,
          order,
        );
        const item = this.itemRepo.create({
          companyId,
          serviceId: service.id,
          shortId: this.orderNumberService.buildShortId(
            order.orderNumber,
            itemIndex,
          ),
          width: line.width?.toString() ?? null,
          length: line.length?.toString() ?? null,
          // Vazn (kg) ham `area` da. Haydovchida tarozi bo'lishi mumkin —
          // gilam o'lchami kabi ixtiyoriy (egasi, 2026-12-11).
          area:
            service.unitType === ServiceUnitType.SQ_METER && area
              ? area.toString()
              : service.unitType === ServiceUnitType.KG && line.weight
                ? line.weight.toString()
                : null,
          quantity: service.unitType === ServiceUnitType.PIECE ? 1 : 1,
          unitPrice: resolvedUnitPrice.toFixed(2),
          addons,
          itemStatus,
          ...(itemStatus === OrderLifecycleStatus.QUEUED
            ? { queuedAt: new Date() }
            : {}),
          ...(itemStatus === OrderLifecycleStatus.WASHING
            ? { washingStartedAt: new Date() }
            : {}),
        });
        // order_id + ManyToOne bir ustunda: create({ orderId }) ba'zan
        // relation null bilan bosib ketadi — aniq qo'lda yozamiz.
        item.orderId = order.id;
        newItems.push(item);
      }
    }

    return newItems;
  }

  /**
   * Qatordagi qo'shimcha ishlar → buyum indeksiga qarab ro'yxat. `null` —
   * qator ish aytmagan, buyum buyurtma kelishuviga ergashadi. Nom va narx
   * serverdan muzlatiladi; buyurtmada kelishilgani bo'lsa — o'sha narx.
   */
  private lineAddons(
    order: Order,
    service: Service,
    wanted: RecordPickupItemsDto['lines'][number]['addons'],
  ): ((index: number) => OrderServiceAddon[]) | null {
    if (wanted == null) return null;
    const picked = wanted.filter((w) => w.count > 0);
    if (picked.length && order.fulfillmentMode === OrderFulfillmentMode.ON_SITE) {
      throw new BadRequestException(
        'Qo‘shimcha xizmat faqat olib ketib yuviladigan buyurtmada',
      );
    }
    const frozen = freezeOrderAddons(
      picked.map((w) => ({ serviceId: service.id, addonId: w.addonId })),
      [service],
      order.serviceAddons,
    );
    if (frozen.unknown) {
      throw new BadRequestException('Qo‘shimcha xizmat topilmadi');
    }
    return (index) =>
      (frozen.addons ?? []).filter(
        (a) => (picked.find((w) => w.addonId === a.addonId)?.count ?? 0) > index,
      );
  }

  /**
   * Sexdan berib yuborish — DUAL tasdiq.
   * Sex beradi, haydovchi qabul qiladi;
   * `workshopReleasedAt` faqat ikkalasi bo‘lgach yoziladi.
   * Mijoz o‘zi olib ketadigan buyurtmada faqat sex tomoni yetarli.
   * Bir xil odam ikkala tomonni yakunlay olmaydi.
   */

  async assertCanCorrectOrder(
    user: AuthUser,
    order?: {
      id?: string;
      status: OrderLifecycleStatus;
      fulfillmentMode?: OrderFulfillmentMode;
      onSiteWasherId?: string | null;
    },
  ) {
    // Menejer bu yerga faqat rahbar yoqqan bo'lsa yetadi (`@ManagerGate`).
    if (
      user.role === UserRole.COMPANY_ADMIN ||
      user.role === UserRole.OPERATOR ||
      user.role === UserRole.MANAGER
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

  async resolveOnSiteWasherIds(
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

  /** Lead (tayinlangan) yoki admin — start / claim oqimi. */
  async getOrderForOnSiteLeadAction(orderId: string, user: AuthUser) {
    return this.getOrderForOnSiteAction(orderId, user, 'lead');
  }

  /** Lead yoki tasdiqlangan yordamchi — yakunlash. */

  /** Lead yoki tasdiqlangan yordamchi — yakunlash. */
  async getOrderForOnSiteParticipantAction(orderId: string, user: AuthUser) {
    return this.getOrderForOnSiteAction(orderId, user, 'participant');
  }

  async getOrderForOnSiteAction(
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

  applyOnSiteTasksStageFilter(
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

  async getOrderForDriverAction(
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

    // «Mijoz o'zi olib keladi / oladi» — bu bosqichda haydovchi ishi yo'q.
    const mode = phase === 'pickup' ? order.pickupMode : order.deliveryMode;
    if (mode === OrderLogisticsMode.CUSTOMER) {
      throw new BadRequestException(
        phase === 'pickup'
          ? 'Bu buyurtmada olib kelishni mijozning o‘zi qiladi'
          : 'Bu buyurtmada yetkazishni mijozning o‘zi qiladi',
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

  /**
   * Mijoz eshigidagi amal (mashinaga olish / yetkazib berish) — xarita
   * nuqtasisiz yo‘q. Matn manzil yetmaydi. Buyurtma o‘z manziliga ega
   * bo‘lsa shu pin tekshiriladi (mijoz kartasidagi emas).
   */
  async assertCustomerMapPin(order: Order): Promise<void> {
    if (!order.customerId) {
      throw new BadRequestException(CUSTOMER_MAP_PIN_REQUIRED);
    }
    const customer = await this.customerRepo.findOne({
      where: { id: order.customerId, companyId: order.companyId },
      select: ['id', 'address', 'addressDetails', 'locationLat', 'locationLng'],
    });
    const loc = resolveOrderServiceLocation(order, customer);
    if (!hasCustomerMapPin(loc.locationLat, loc.locationLng)) {
      throw new BadRequestException(CUSTOMER_MAP_PIN_REQUIRED);
    }
  }

  /**
   * Shu buyurtma manzilini yangilash — mijoz kartasiga tegmaydi.
   * Haydovchi eshikda «boshqa joy» buyurtmasida pin qo‘yadi.
   */
  async updateServiceLocation(
    orderId: string,
    dto: {
      address?: string;
      addressDetails?: string;
      locationLat?: number;
      locationLng?: number;
      locationSource?: string | null;
    },
    user: AuthUser,
  ) {
    const order = await this.orderRepo.findOne({
      where: { id: orderId, companyId: this.tenantService.requireCompanyId() },
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');

    /*
     * Maydon xodimi (haydovchi, joyida yuvuvchi) faqat O'ZIGA tayinlangan va
     * hali yopilmagan buyurtma nuqtasini qo'yadi. Ilgari istalgan haydovchi
     * korxonadagi istalgan buyurtmaning nuqtasini ko'chira olardi — tashrif
     * tekshiruvi esa aynan shu nuqta bilan solishtiriladi.
     */
    const isField =
      user.role === UserRole.DRIVER || user.role === UserRole.ON_SITE_WASHER;
    const setsPin =
      dto.locationLat !== undefined && dto.locationLng !== undefined;
    if (isField) {
      const assigned =
        user.role === UserRole.DRIVER
          ? order.driverId === user.userId ||
            order.deliveryDriverId === user.userId
          : order.onSiteWasherId === user.userId;
      if (!assigned) {
        throw new ForbiddenException('Bu buyurtma sizga tayinlanmagan');
      }
      if (
        order.status === OrderLifecycleStatus.COMPLETED ||
        order.status === OrderLifecycleStatus.CANCELLED
      ) {
        throw new BadRequestException(
          'Yopilgan buyurtmaning manzilini o‘zgartirib bo‘lmaydi',
        );
      }
    }

    /*
     * Aniq joyni mijoz eshigidagi maydon xodimi biladi — u har qanday nuqtani
     * (operator taxminini ham) tuzata oladi. Uning nuqtasi `field` (aniq),
     * lekin SHU buyurtmaning tashrif isboti emas (`order-visit.service`).
     */
    // Eski nuqta jurnalda qoladi — kim, qayerdan qayerga ko'chirgani dalil.
    const previousLat = order.serviceLocationLat;
    const previousLng = order.serviceLocationLng;

    if (dto.address !== undefined) {
      order.serviceAddress = dto.address.trim() || null;
    }
    if (dto.addressDetails !== undefined) {
      order.serviceAddressDetails = dto.addressDetails.trim() || null;
    }
    if (setsPin) {
      order.serviceLocationLat = dto.locationLat!.toString();
      order.serviceLocationLng = dto.locationLng!.toString();
      // Maydon xodimi qo'ysa — kim ekani yoziladi; ofis KO'CHIRSA — tozalanadi.
      const moved = pinMoved({
        prevLat: previousLat,
        prevLng: previousLng,
        lat: dto.locationLat,
        lng: dto.locationLng,
      });
      if (isField) order.servicePinUnverifiedById = user.userId;
      else if (moved) order.servicePinUnverifiedById = null;
      // Manba: ofisdan qo'yilgani (qidiruv / xarita) — TAXMINIY, haydovchiniki — aniq.
      order.servicePinSource = isField
        ? 'field'
        : staffPinSource({
            prevLat: previousLat,
            prevLng: previousLng,
            prevSource: order.servicePinSource,
            lat: dto.locationLat,
            lng: dto.locationLng,
            requested: dto.locationSource,
          });
    }
    await this.orderRepo.save(order);

    await this.activityLogService.log({
      orderId: order.id,
      activityType: OrderActivityType.ORDER_UPDATED,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: {
        field: 'service_address',
        address: order.serviceAddress,
        hasPin: hasCustomerMapPin(
          order.serviceLocationLat,
          order.serviceLocationLng,
        ),
        previousLat,
        previousLng,
        pinUnverified: order.servicePinUnverifiedById != null,
        pinSource: order.servicePinSource,
        lat: order.serviceLocationLat,
        lng: order.serviceLocationLng,
      },
    });

    return order;
  }

  /**
   * Buyurtma turi (standart ↔ tezkor) yoki qo'shimcha xizmat o'zgarganda
   * buyum narxi ham ergashadi. Qo'shimcha — alohida ish: uning farqi narxi
   * qo'lda yozilgan buyumga ham qo'shiladi (yoki ayiriladi).
   * Narx qabulda muzlatiladi, shuning uchun faqat ESKI turning katalog
   * narxida turgan buyum yangi turning katalog narxiga o'tadi. Qo'lda yoki
   * kelishuvda yozilgan narx (katalognikidan farqli) TEGILMAYDI — u odam
   * qarori. Chiqib ketgan buyum ham tegilmaydi. Summani chaqiruvchi
   * `recalculateOrderTotal` bilan qayta hisoblaydi.
   */
  async repriceItemsAfterEdit(
    orderId: string,
    from: {
      orderType: OrderType | null;
      serviceAddons: OrderServiceAddon[] | null;
    },
    manager?: EntityManager,
  ): Promise<void> {
    const repo = manager ? manager.getRepository(Order) : this.orderRepo;
    const order = await repo.findOne({
      where: { id: orderId },
      relations: ['items', 'items.service'],
    });
    if (!order) return;
    const itemRepo = manager ? manager.getRepository(OrderItem) : this.itemRepo;
    for (const item of order.items) {
      if (isTerminalItemStatus(item.itemStatus)) continue;
      if (!item.service || item.unitPrice == null || item.unitPrice === '')
        continue;
      const before = catalogUnitPrice(item.service, {
        fulfillmentMode: order.fulfillmentMode,
        orderType: from.orderType,
      });
      const after = catalogUnitPrice(item.service, {
        fulfillmentMode: order.fulfillmentMode,
        orderType: order.orderType,
      });
      const current = Number(item.unitPrice);
      // O'z qo'shimchasi bor buyum (`item.addons`) kelishuv o'zgarishiga
      // ergashmaydi — uni haydovchi/qabul buyum bo'yicha belgilagan.
      const own = item.addons != null ? ownAddonsTotal(item.addons) : null;
      // Qo'shimchasiz qismi: katalog narxida turgani yangi turga o'tadi.
      const base =
        current - (own ?? addonsUnitTotal(from.serviceAddons, item.serviceId));
      const next = Math.max(
        0,
        (Math.abs(base - before) <= 0.009 ? after : base) +
          (own ?? addonsUnitTotal(order.serviceAddons, item.serviceId)),
      );
      if (Math.abs(next - current) <= 0.009) continue;
      await itemRepo.update({ id: item.id }, { unitPrice: next.toFixed(2) });
    }
  }

  /**
   * Buyurtma summasini buyumlardan qayta hisoblaydi.
   *
   * `manager` berilsa — hisob chaqiruvchining tranzaksiyasi ICHIDA bo'ladi.
   * Aks holda buyum yozilib, summa yozilmay qolishi mumkin edi: buyum bor,
   * summa esa eski. Pul mijoz bilan nizoda dalil, shuning uchun u buyumlar
   * bilan bitta atomar yozuvda bo'lishi kerak.
   */
  async recalculateOrderTotal(orderId: string, manager?: EntityManager) {
    const repo = manager ? manager.getRepository(Order) : this.orderRepo;
    const order = await repo.findOne({
      where: { id: orderId },
      relations: ['items', 'items.service'],
    });
    if (!order) return;

    // Kelishilgan narx shartli bo'lishi mumkin («50 m² dan») — amaldagi
    // narxlar har qayta hisoblashda JAMI o'lchovdan qayta chiqariladi:
    // o'lchov kiritildi, buyum qo'shildi yoki bekor qilindi — hammasi shu
    // yerdan o'tadi.
    order.servicePriceOverrides = resolvePriceRules(
      order.servicePriceRules,
      order.items,
      order.serviceAddons,
    );

    let subtotal = 0;
    let works = 0;
    for (const item of order.items) {
      // Bekor qilingan / yo'qolgan buyum uchun mijoz TO'LAMAYDI.
      if (isTerminalItemStatus(item.itemStatus)) continue;
      const service = item.service;
      if (!service) continue;
      const parts = itemPriceParts(
        item,
        service,
        order.servicePriceOverrides,
        item.serviceId,
        order,
        order.addonPricing,
      );
      subtotal += parts.lineTotal;
      works += parts.lineTotal - parts.washTotal;
    }
    const discountBase = discountBaseOf(subtotal, works, order.addonPricing);

    // Aksiya va qo'lda chegirma qo'shilmaydi — kattasi (`computeOrderTotals`).
    // Promokod va kanal bonusi ham qo'shilmaydi — nomzodlardan kattasi,
    // keyin u qo'lda chegirma bilan solishtiriladi.
    const promoRows = await loadOrderPromoRows(repo.manager, order.id);
    const best = pickPromoCandidate(subtotal, promoRows, discountBase);
    const promoRow = best?.row ?? promoRows[0] ?? null;
    const totals = computeOrderTotals(
      subtotal,
      order,
      promoRow ? toPromoRule(promoRow) : null,
      { works, pricing: order.addonPricing },
    );
    await markPromoWinner(
      repo.manager,
      subtotal,
      promoRows,
      totals.promoDeduction > 0.009 ? (promoRow?.id ?? null) : null,
    );
    // Bonus — aksiyadan KEYIN, qolgan summadan (`settleOrderBonus`); xodim
    // foizi `payBase` dan, unga bonus ta'sir qilmaydi.
    const bonus = await settleOrderBonus(repo.manager, order, totals.total);
    order.subtotalAmount = subtotal.toFixed(2);
    order.totalAmount = Math.max(0, totals.total - bonus).toFixed(2);
    order.bonusAmount = bonus.toFixed(2);
    order.promoDiscountAmount = totals.promoDeduction.toFixed(2);
    order.prePromoTotal = totals.payBase.toFixed(2);
    order.addonsAmount = works.toFixed(2);
    await repo.save(order);
  }

  /**
   * Tayinlanayotgan odam — shu korxonaning FAOL HAYDOVCHISI. Ilgari id
   * tekshirilmasdi: `assertCanWork` topilmagan odamni jimgina o'tkazib
   * yuborardi va buyurtma yuvuvchiga, bloklangan xodimga yoki boshqa
   * korxona foydalanuvchisiga yozilib qolardi.
   */
  async assertAssignableDriver(driverId: string): Promise<void> {
    const companyId = this.tenantService.requireCompanyId();
    const driver = await this.userRepo.findOne({
      where: { id: driverId, companyId, role: UserRole.DRIVER, isActive: true },
      select: ['id'],
    });
    if (!driver) {
      throw new BadRequestException('Haydovchi topilmadi yoki faol emas');
    }
  }

  /**
   * Haydovchida bir vaqtda BITTA faol manzil (Onfleet qoidasi: boshlangan
   * vazifa tugamaguncha boshqasi boshlanmaydi). Faol = olib ketishda
   * «Yo'lda» (mashinaga hali olinmagan) yoki yetkazishda yo'lga chiqilgan.
   * Ilgari haydovchi bir nechta buyurtmada «Yo'ldaman» bosa olardi va
   * dispetcher u hozir QAYSI mijozga ketayotganini bilmasdi. Keyingisini
   * haydovchi o'zi tanlaydi — tartib majburlanmaydi.
   *
   * Tranzaksiya ICHIDA chaqiriladi: haydovchi bo'yicha qulf ikki bir
   * vaqtdagi bosish ikkita faol manzil yaratmasin.
   */
  /**
   * Haydovchining hozirgi FAOL manzili (yo'lda): olib kelishda «Yo'lda»
   * (mashinaga hali olinmagan), yetkazishda yo'lga chiqilgan (topshirilmagan
   * va qaytarilmagan). To'siq ham, haydovchi ekrani ham SHU so'rovdan —
   * ekran tugmani bosishdan OLDIN «Avval #152 ni yetkazing» deydi.
   */
  async findActiveStop(
    manager: EntityManager,
    companyId: string,
    driverId: string,
    excludeOrderId: string | null = null,
  ): Promise<{
    orderId: string;
    orderNumber: number;
    leg: 'pickup' | 'delivery';
  } | null> {
    return findActiveStopRow(manager, companyId, driverId, excludeOrderId);
  }

  async assertNoOtherActiveStop(
    manager: EntityManager,
    companyId: string,
    driverId: string,
    orderId: string,
  ): Promise<void> {
    await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
      `active-stop:${driverId}`,
    ]);
    const actives = await findActiveStopRows(
      manager,
      companyId,
      driverId,
      orderId,
    );
    // Bitta tashrif: o'sha joydagi ikkinchi ish (tozasini topshirib, kirini
    // olish) to'silmaydi — haydovchi allaqachon shu eshik oldida.
    let active: (typeof actives)[number] | null = actives[0] ?? null;
    if (actives.length) {
      const target: { lat: number | null; lng: number | null }[] =
        await manager.query(
          `SELECT COALESCE(o.service_location_lat, c.location_lat)::float AS lat,
                COALESCE(o.service_location_lng, c.location_lng)::float AS lng
           FROM orders o LEFT JOIN customers c ON c.id = o.customer_id
          WHERE o.company_id = $1 AND o.id = $2`,
          [companyId, orderId],
        );
      if (actives.every((x) => sameSpot(x, target[0]))) active = null;
    }
    if (active) {
      // QAYSI bo'limda ekanini aytamiz: qoida olib kelish va yetkazishni
      // birga sanaydi, haydovchi esa odatda shu paytdagi bo'limning
      // «Yo'lda»siga qaraydi va u yerda 0 ni ko'rib, xabarni xato deb
      // o'ylardi (#152 yetkazishda yo'lda, «Olib kelish → Yo'lda» bo'sh edi).
      const n = active.orderNumber;
      throw new BadRequestException(
        active.leg === 'delivery'
          ? `Siz hozir № ${n} ni yetkazyapsiz («Yetkazib berish → Yo‘lda»). Bir vaqtda bitta mijozga yo‘lga chiqiladi — avval uni yetkazing yoki o‘sha yerda «Yo‘lda»ni bekor qiling`
          : `Siz hozir № ${n} ni olib kelishga yo‘ldasiz («Olib kelish → Yo‘lda»). Bir vaqtda bitta mijozga yo‘lga chiqiladi — avval uni mashinaga oling yoki o‘sha yerda «Yo‘lda»ni bekor qiling`,
      );
    }
  }

  async findUserSummary(userId: string) {
    const companyId = this.tenantService.requireCompanyId();
    const user = await this.userRepo.findOne({
      where: { id: userId, companyId },
      select: ['id', 'fullName'],
    });
    return user;
  }

  /**
   * Buyurtmaning umumiy holatini buyumlardan qayta hisoblaydi.
   *
   * Holat o'zgarsa TARIXGA yoziladi: ilgari bu jimgina sodir bo'lardi va
   * «buyurtma qachon yuvishga o'tdi / qachon tayyor bo'ldi» degan savolga
   * jurnalda javob yo'q edi.
   */
  async syncOrderStatus(
    orderId: string,
    user?: AuthUser,
    manager?: EntityManager,
  ) {
    const repo = manager ? manager.getRepository(Order) : this.orderRepo;
    const order = await repo.findOne({
      where: { id: orderId },
      relations: ['items'],
    });
    if (!order?.items.length) return;

    // Bekor qilingan buyurtma terminal — qayta hisoblanmaydi.
    if (order.status === OrderLifecycleStatus.CANCELLED) return;

    const previousStatus = order.status;
    const persist = async () => {
      // Tayyor bo'lgan payt — tayyor bo'lish muddati shu bilan o'lchanadi
      // (`order-ready.util.ts`). Holat bilan birga, bitta saqlashda.
      order.readyAt = nextReadyAt(order);
      await repo.save(order);
      if (order.status === previousStatus) return;
      // `manager` bilan: jurnal yozuvi ham, undan chiqadigan hodisa ham
      // biznes tranzaksiyasiga bog'lanadi — rollback bo'lsa soxta yozuv ham,
      // soxta bildirishnoma ham qolmaydi.
      await this.activityLogService.log(
        {
          orderId: order.id,
          activityType: OrderActivityType.ORDER_STATUS_CHANGED,
          fromStatus: previousStatus,
          toStatus: order.status,
          performedById: user?.userId ?? null,
          performedByRole: user?.role ?? null,
          metadata: { itemCount: order.items.length },
        },
        manager,
      );
    };

    // TIRIK buyumlar — buyurtma holati faqat shular bo'yicha hisoblanadi.
    // Bekor qilingan / yo'qolgan buyum oqimdan chiqib ketgan: uni kutish
    // buyurtmani abadiy ochiq qoldirardi.
    const liveItems = liveOrderItems(order.items);

    // Hamma buyum chiqib ketgan bo'lsa yetkaziladigan narsa qolmaydi —
    // buyurtmaning o'zi ham bekor bo'ladi.
    if (liveItems.length === 0) {
      order.status = OrderLifecycleStatus.CANCELLED;
      order.cancelledAt ??= new Date();
      order.cancelledFromStatus ??= previousStatus;
      order.cancelReason ??= 'Barcha buyumlar buyurtmadan chiqarildi';
      await persist();
      return;
    }

    const statuses = liveItems.map((i) => i.itemStatus);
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

    if (
      order.servicePriceOverrides?.length ||
      order.servicePriceRules?.length
    ) {
      const overrideServiceIds = [
        ...(order.servicePriceOverrides ?? []),
        ...(order.servicePriceRules ?? []),
      ].map((o) => o.serviceId);
      const overrideServices = await this.serviceRepo.find({
        where: { id: In(overrideServiceIds), companyId },
        select: ['id', 'name'],
      });
      const nameById = new Map(overrideServices.map((s) => [s.id, s.name]));
      const withName = <T extends { serviceId: string }>(rows: T[] | null) =>
        rows?.map((o) => ({
          ...o,
          serviceName: nameById.get(o.serviceId) ?? null,
        })) ?? null;
      order.servicePriceOverrides = withName(order.servicePriceOverrides);
      order.servicePriceRules = withName(order.servicePriceRules);
    }

    // Asosiy aksiya (qo'llangani yoki eng kattasi) va yutqazgan nomzodlar.
    const [promotion = null, ...otherPromotions] = await loadOrderPromoViews(
      this.orderRepo.manager,
      order,
    );

    return Object.assign(order, { activityLogs, promotion, otherPromotions });
  }

  /**
   * AI yordamchi uchun qisqa buyurtma ma'lumoti (raqam yoki UUID).
   * To‘liq findOne o‘rniga minimal maydonlar — tezroq va arzonroq.
   */

  /**
   * Buyurtmalar ro‘yxati / detail: maydon rollari faqat o‘z bajarish turini ko‘radi.
   * on_site_washer → joyida; driver/washer/packager → sex;
   * operator/admin/cashier → hammasi (query filtri ixtiyoriy).
   */
  resolveOrdersFulfillmentFilter(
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

  assertOrderFulfillmentVisible(order: Order): void {
    const forced = this.resolveOrdersFulfillmentFilter();
    if (forced && order.fulfillmentMode !== forced) {
      throw new ForbiddenException('Bu buyurtmani ko‘rishga ruxsat yo‘q');
    }
  }
}
