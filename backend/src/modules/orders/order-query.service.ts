import {
  ownOrderCounts,
  ownOrdersAttention,
} from '../../common/utils/own-orders-attention';
import { dryReadyAtOf } from '../../common/utils/drying-ready.util';
import {
  DRYING_FOR_SQL,
  itemDelay,
  ITEM_STEP_SQL,
  type ItemStep,
} from '../../common/utils/item-step.util';
import { itemPathOf, nextJobOf } from '../../common/utils/item-path.util';
import { nextWork, requiredWorks } from '../../common/utils/item-works.util';
import { loadWorkshopPace } from '../../common/utils/workshop-pace.query';
import {
  itemAddonShift,
  itemPaidWorks,
  type OrderServiceAddon,
} from '../../common/utils/service-addons.util';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { effectiveAssignSource } from '../../common/settings/dispatch-rules';
import {
  orderWindow,
  windowDeadline,
  windowDeadlineSql,
  windowDeadlineSqlFor,
  windowWire,
  type TimeWindowKind,
} from '../../common/utils/time-window.util';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  In,
  Repository,
  Brackets,
  SelectQueryBuilder,
  MoreThanOrEqual,
} from 'typeorm';
import {
  UserRole,
  CLOSED_ORDER_STATUSES,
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
  TERMINAL_ITEM_STATUSES,
  LossCaseStatus,
} from '../../common/enums';
import { TenantContext } from '../../common/context/tenant.context';
import { CompanyFieldRulesService } from '../../common/services/company-field-rules.service';
import {
  isSlotLayoutConfigured,
  slotCodes,
  slotKey,
} from '../../common/settings/slot-layouts';
import { getNextItemStatusForRole } from '../../common/utils/item-status.util';
import { catalogUnitPriceField } from '../../common/utils/order-pricing.util';
import {
  buildOrderItemStageProgress,
  terminalItemFields,
  type OrderItemStageProgress,
} from '../../common/utils/order-items.util';
import { hasCustomerMapPin } from '../../common/utils/customer-map-pin.util';
import { resolveOrderServiceLocation } from '../../common/utils/order-service-address.util';
import { pinQuality } from '../../common/utils/pin-source.util';
import {
  findManualPendingAdvance,
  findOnlinePendingAdvance,
  findOnlinePendingOrderPayment,
  findSettledAdvanceCollectedAt,
  hasSettledAdvance,
  sumSettledAdvanceTotal,
  sumSettledPaidByMethod,
  onlineClickLinkState,
} from '../../common/utils/advance-payment.util';
import { AuthUser } from '../../common/interfaces/auth.interface';
import { OrderActivityLogService } from '../../common/services/order-activity-log.service';
import { TenantService } from '../../common/services/tenant.service';
import { CompanyPermissionsService } from '../../common/services/company-permissions.service';
import { CompanyTimingsService } from '../../common/services/company-timings.service';
import { OrderPromiseService } from '../../common/services/order-promise.service';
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
import {
  WorkshopLocationsQueryDto,
  type WorkshopLocationSection,
} from './dto/workshop-locations-query.dto';
import { DriverTasksQueryDto } from './dto/driver-tasks-query.dto';
import { CompanyClickService } from '../click/company-click.service';
import { Customer } from '../../entities/customer.entity';
import { OrderItem } from '../../entities/order-item.entity';
import { OrderItemWasher } from '../../entities/order-item-washer.entity';
import { OrderItemPackager } from '../../entities/order-item-packager.entity';
import { OrderItemWork } from '../../entities/order-item-work.entity';
import { OrderItemWorkLog } from '../../entities/order-item-work-log.entity';
import { Order } from '../../entities/order.entity';
import { CustomerOrderRequest } from '../../entities/customer-order-request.entity';
import { Expense } from '../../entities/expense.entity';
import { OrderItemLossCase } from '../../entities/order-item-loss-case.entity';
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
import { rankQueue } from '../../common/utils/item-start.query';
import { startView } from '../../common/utils/item-start.util';
import {
  applyQueueRankOrder,
  queueRankSql,
} from '../../common/utils/order-queue-rank.util';
import { OrderSupportService } from './order-support.service';
import { OrderOnSiteService } from './order-on-site.service';
import {
  serviceItemKind,
  serviceGroupKey,
  serviceItemName,
} from '../../common/settings/service-catalog';
import { loadPlaceAreaNames } from '../../common/utils/place-area-names.util';
import {
  intakePlaceOf,
  intakePlaceSql,
} from '../../common/utils/intake-place.util';
import { RACK_PLACED_STATUSES } from '../../common/utils/item-place.util';
import {
  DEFAULT_AREA_ID,
  placeAreaNames,
  stageAreas,
  type PlaceArea,
  type PlaceStage,
} from '../../common/settings/place-areas';
import {
  resolveWorkshopLaborSide,
  workshopSidesOf,
} from '../../common/utils/workshop-labor.util';
import {
  applyWashLines,
  companyWashLines,
  IN_HAND_SQL,
  jobAccess,
  nextJobView,
  queueActor,
  washLineOf,
  washLinesFor,
} from '../../common/utils/workshop-worker';
import {
  rankServicesByUse,
  SERVICE_USE_WINDOW_DAYS,
} from './service-use-rank';

/**
 * Buyurtma bo'yicha O'QISH: ro'yxatlar, navbatlar, hisoblar, tafsilotlar.
 *
 * Yozuv oqimlaridan ATAYLAB ajratilgan. Bu yerdagi kod hech narsani
 * o'zgartirmaydi — u faqat so'rov quradi va sanaydi. Aralashib turganda
 * «bu metod yozadimi yoki yo'qmi» degan savol har safar faylni o'qishni
 * talab qilardi; endi javob fayl nomidan ko'rinadi.
 */
/**
 * Buyurtmaning javonlari: qaysi joyda nechta buyumi bor va keyingi
 * buyumga qaysi joy taklif qilinadi.
 *
 * Joriy buyum ro'yxatdan chiqariladi — «boshqa buyumlar» haqidagi
 * ma'lumot o'zini o'zi ko'rsatib turmasligi kerak.
 */
function buildOrderSlots<L extends string, S extends string>(
  entries: Array<{ itemId: string; code: string; area?: string }> | undefined,
  currentItemId: string,
  listKey: L,
  suggestionKey: S,
): Record<L, Array<{ code: string; itemCount: number; areaId: string }>> &
  Record<S, string | null> &
  Record<`${S}AreaId`, string | null> {
  const others = (entries ?? []).filter(
    (entry) => entry.itemId !== currentItemId,
  );
  // Bo'lim bir nechta joyni ishlatsa bir xil kod (B) ikki joyda bo'lishi
  // mumkin — sanoq joy + kod bo'yicha.
  const counts = new Map<string, { code: string; areaId: string; n: number }>();
  for (const entry of others) {
    const areaId = entry.area ?? DEFAULT_AREA_ID;
    const key = `${areaId}|${entry.code}`;
    const row = counts.get(key) ?? { code: entry.code, areaId, n: 0 };
    row.n += 1;
    counts.set(key, row);
  }
  const last = others.length ? others[others.length - 1] : null;
  return {
    // Ko'rsatish tartibi — joy kodi bo'yicha (barqaror, o'qish oson).
    [listKey]: [...counts.values()]
      .map(({ code, areaId, n }) => ({ code, itemCount: n, areaId }))
      .sort((a, b) => a.code.localeCompare(b.code)),
    // Taklif — OXIRGI qo'yilgan joy (ro'yxat eskidan yangiga tartiblangan).
    [suggestionKey]: last?.code ?? null,
    [`${suggestionKey}AreaId`]: last ? (last.area ?? DEFAULT_AREA_ID) : null,
  } as Record<L, Array<{ code: string; itemCount: number; areaId: string }>> &
    Record<S, string | null> &
    Record<`${S}AreaId`, string | null>;
}

function buildOrderRacks(
  entries: Array<{ itemId: string; code: string }> | undefined,
  currentItemId: string,
) {
  return buildOrderSlots(
    entries,
    currentItemId,
    'orderRacks',
    'orderRackNumber',
  );
}

/**
 * Band joylar ro‘yxati. Sxema sozlangan bo‘lsa — faqat to‘rdan tashqaridagilar
 * (`outside`). Sozlanmagan bo‘lsa — barcha egallangan kodlar: erkin matn
 * korxonasida ham «Sex joylari» sahifasi filtrlash uchun chiplar kerak.
 */
function occupiedOutsideSlots(
  counts: Map<string, number>,
  known: Set<string>,
  configured: boolean,
): Array<{ code: string; itemCount: number }> {
  return [...counts.entries()]
    .filter(([code]) => (configured ? !known.has(code) : true))
    .map(([code, itemCount]) => ({ code, itemCount }))
    .sort((a, b) => a.code.localeCompare(b.code));
}

/** Haydovchi «yo'lda» bosqichlari — joy kuzatuvi shular bo'yicha. */
const DRIVER_ROAD_STAGES: { phase: 'pickup' | 'delivery'; stage: string }[] = [
  { phase: 'pickup', stage: 'en_route' },
  { phase: 'pickup', stage: 'in_van' },
  { phase: 'delivery', stage: 'in_van' },
  { phase: 'delivery', stage: 'en_route' },
];

/**
 * Haydovchi o‘z xaritasida ko‘radigan bosqichlar — GPS’siz ham mijoz
 * nuqtalari chiqadi. Navbat (pool) + biriktirilgan + yo‘lda: ro‘yxatda
 * ko‘rinadigan ochiq vazifalar xaritada ham bo‘lsin. Yakunlanganlar
 * (`picked_up` / `delivered`) ATAYLAB yo‘q — arxiv xaritani to‘ldirmasin.
 */
const DRIVER_MAP_STAGES: { phase: 'pickup' | 'delivery'; stage: string }[] = [
  { phase: 'pickup', stage: 'pool' },
  { phase: 'pickup', stage: 'assigned' },
  ...DRIVER_ROAD_STAGES.filter((s) => s.phase === 'pickup'),
  { phase: 'delivery', stage: 'pool' },
  { phase: 'delivery', stage: 'assigned' },
  ...DRIVER_ROAD_STAGES.filter((s) => s.phase === 'delivery'),
];

/** Hali haydovchiga berilmagan olib kelish/yetkazish — dispetcher xaritasi uchun. */
export interface DispatchPoolOrder {
  id: string;
  orderNumber: number;
  phase: 'pickup' | 'delivery';
  isUrgent: boolean;
  scheduledAt: string | null;
  windowEnd: string | null;
  windowKind: TimeWindowKind | null;
  customerName: string | null;
  address: string | null;
  customerLat: number | null;
  customerLng: number | null;
}

export interface DriverRoadOrder {
  id: string;
  orderNumber: number;
  phase: 'pickup' | 'delivery';
  stage: string;
  customerName: string | null;
  address: string | null;
  customerLat: number | null;
  customerLng: number | null;
  /** Mijozga yetib kelgan payt (tugma yoki joydan) — «Mijoz oldida». */
  arrivedAt: string | null;
  /** Yetkazish reysidagi o'rin (haydovchi tartibi) — «keyin» ro'yxati shundan. */
  deliveryStopRank: number | null;
}

/**
 * Sexga qabul — gilam BIRINCHI marta keldi. Mijozga chiqib qaytgani (`rework`,
 * `not_accepted`) qaysi taqdirda bo'lsa ham «Qaytgan buyurtmalar» da: sahifa
 * gilam QAYERDAN kelgani bilan belgilanadi, taqdiri esa qabulda o'zgaradi.
 */
const NEW_INTAKE_SQL = `(order.intakeReason IS NULL OR order.intakeReason = :newReason)`;

/** Haydovchi kartasiga: mijoz tanlagani va shu buyumlarda DOIM qilinadigan ish. */
function withAlwaysWorks(order: Order): OrderServiceAddon[] | null {
  const out = [...(order.serviceAddons ?? [])];
  for (const item of order.items ?? []) {
    for (const a of item.service?.addons ?? []) {
      if (!a.always || out.some((o) => o.addonId === a.id)) continue;
      out.push({
        serviceId: item.serviceId,
        addonId: a.id,
        name: a.name,
        price: '0.00',
        leg: a.leg,
      });
    }
  }
  return out.length ? out : order.serviceAddons;
}

/** Yuvishdan keyin nechta qo'shimcha ish («Dazmol») bajarilishi kerak. */
const afterWorkCountOf = (item: OrderItem, order: Order): number =>
  requiredWorks(
    item.serviceId,
    item.service?.addons,
    order,
    item.addons,
  ).filter((w) => w.leg === 'after_wash').length;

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
    private readonly companyFieldRules: CompanyFieldRulesService,
    private readonly companyClick: CompanyClickService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Onlayn Click PENDING uchun havola — modal yopilsa ham kartada qoladi.
   * So‘rov bir korxonaga tegishli, config bir marta o‘qiladi.
   */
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

  private mapPendingOnlineClick(
    payments: Parameters<typeof findOnlinePendingAdvance>[0],
    orderId: string,
    buildUrl: (
      paymentId: string,
      amount: string | number,
      orderId: string,
    ) => string | null,
    kind: 'advance' | 'order',
  ) {
    const row =
      kind === 'advance'
        ? findOnlinePendingAdvance(payments)
        : findOnlinePendingOrderPayment(payments);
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

  private mapPendingOnlineAdvance(
    payments: Parameters<typeof findOnlinePendingAdvance>[0],
    orderId: string,
    buildUrl: (
      paymentId: string,
      amount: string | number,
      orderId: string,
    ) => string | null,
  ) {
    return this.mapPendingOnlineClick(payments, orderId, buildUrl, 'advance');
  }

  private mapPendingOnlinePayment(
    payments: Parameters<typeof findOnlinePendingAdvance>[0],
    orderId: string,
    buildUrl: (
      paymentId: string,
      amount: string | number,
      orderId: string,
    ) => string | null,
  ) {
    return this.mapPendingOnlineClick(payments, orderId, buildUrl, 'order');
  }

  /**
   * QADOQLASH JAVONI — to'r va har joydagi buyumlar soni.
   *
   * Joy BAND bo'lib qolmaydi: bitta joyga bir nechta gilam sig'adi, shuning
   * uchun son «to'silgan» degani emas — qadoqlovchi javonga qarab o'zi hal
   * qiladi (to'lib qolgan bo'lsa boshqasini tanlaydi).
   *
   * `outside` — to'rdan tashqarida qolgan, lekin hali buyum turgan joylar:
   * javon kichraytirilsa yoki to'r kiritilgunga qadar erkin matn yozilgan
   * bo'lsa. Ular tanlovda ko'rinmaydi, lekin ro'yxatdan yo'qolmasligi kerak.
   */
  async getPackagingRacks(areaId?: string | null) {
    const companyId = this.tenantService.requireCompanyId();
    // Hudud bo'yicha: sxema o'shaniki, bandlik faqat shu hududdagi buyumlar.
    const area = await this.companyFieldRules.stageArea(
      companyId,
      'rack',
      areaId,
    );
    const grid = area.layout;

    const rows = await this.itemRepo
      .createQueryBuilder('item')
      .innerJoin('item.order', 'order')
      .select('item.rackNumber', 'rack')
      .addSelect('COUNT(item.id)', 'count')
      .where('item.companyId = :companyId', { companyId })
      .andWhere('item.rackNumber IS NOT NULL')
      .andWhere(`COALESCE(item.rackAreaId, :defaultArea) = :areaId`, {
        defaultArea: DEFAULT_AREA_ID,
        areaId: area.id,
      })
      /*
       * Faqat javonga JISMONAN QO'YILGAN buyum sanaladi. Qadoqlanayotgan
       * buyumda javon oldindan belgilangan bo'lishi mumkin, lekin u hali
       * qadoqlovchining qo'lida — uni sanash «A1 · 1 ta» deb o'zining
       * buyumini ko'rsatib, joy bandmi degan savolga yolg'on javob berardi.
       * Rejalashtirilgan (`ready_for_delivery`) buyum javonda turaveradi —
       * u sexdan berilgandagina olinadi.
       */
      .andWhere('item.itemStatus IN (:...placedStatuses)', {
        placedStatuses: RACK_PLACED_STATUSES,
      })
      .andWhere('order.status NOT IN (:...closedStatuses)', {
        closedStatuses: [
          OrderLifecycleStatus.COMPLETED,
          OrderLifecycleStatus.CANCELLED,
        ],
      })
      // Sexdan chiqarilgan yoki omborga ko'chirilgan buyum ham qadoqlash
      // javonida emas (ombor javoni alohida joy).
      .andWhere('order.workshopReleasedAt IS NULL')
      .andWhere('order.warehouseLocation IS NULL')
      .andWhere('order.storedAt IS NULL')
      .groupBy('item.rackNumber')
      .getRawMany<{ rack: string; count: string }>();

    // Eski yozuvlar har xil registrda bo'lishi mumkin (`a1` va `A1`) —
    // ular bitta joy, shuning uchun sonlar qo'shiladi.
    const counts = new Map<string, number>();
    for (const row of rows) {
      const code = slotKey(row.rack);
      counts.set(code, (counts.get(code) ?? 0) + Number(row.count));
    }
    const slots = slotCodes(grid).map((code) => ({
      code,
      itemCount: counts.get(slotKey(code)) ?? 0,
    }));
    const known = new Set(slots.map((slot) => slotKey(slot.code)));
    const configured = isSlotLayoutConfigured(grid);
    const outside = occupiedOutsideSlots(counts, known, configured);

    return {
      areaId: area.id,
      areaName: area.name,
      mode: grid.mode,
      rows: grid.rows,
      columns: grid.columns,
      // Nomsiz ekran harfni o'zi yasardi va nomlangan o'rin yo'qolardi.
      names: grid.names ?? [],
      slots,
      outside,
    };
  }

  /**
   * QURITISH JOYLARI — sxema, tezkor belgilari va bandlik.
   *
   * Bandlik faqat `washed` bo'yicha: buyum quritishga yuvish yakunida
   * qo'yiladi va qadoqlash boshlanganda javondan olinadi. Qadoqlanayotgan
   * buyumni sanash odamga bo'sh joyni «band» ko'rsatgan bo'lardi.
   */
  async getDryingLocations(areaId?: string | null) {
    const companyId = this.tenantService.requireCompanyId();
    const area = await this.companyFieldRules.stageArea(
      companyId,
      'drying',
      areaId,
    );
    const layout = area.layout;

    const rows = await this.itemRepo
      .createQueryBuilder('item')
      .select('item.dryingLocation', 'slot')
      .addSelect('COUNT(item.id)', 'count')
      .where('item.companyId = :companyId', { companyId })
      .andWhere('item.dryingLocation IS NOT NULL')
      .andWhere(`COALESCE(item.dryingAreaId, :defaultArea) = :areaId`, {
        defaultArea: DEFAULT_AREA_ID,
        areaId: area.id,
      })
      .andWhere('item.itemStatus = :dryingStatus', {
        dryingStatus: OrderLifecycleStatus.WASHED,
      })
      .groupBy('item.dryingLocation')
      .getRawMany<{ slot: string; count: string }>();

    const counts = new Map<string, number>();
    for (const row of rows) {
      const code = slotKey(row.slot);
      counts.set(code, (counts.get(code) ?? 0) + Number(row.count));
    }
    const slots = slotCodes(layout).map((code) => ({
      code,
      itemCount: counts.get(slotKey(code)) ?? 0,
    }));
    const known = new Set(slots.map((slot) => slotKey(slot.code)));
    const configured = isSlotLayoutConfigured(layout);
    const outside = occupiedOutsideSlots(counts, known, configured);

    return {
      areaId: area.id,
      areaName: area.name,
      mode: layout.mode,
      rows: layout.rows,
      columns: layout.columns,
      names: layout.names ?? [],
      express: layout.express,
      slots,
      outside,
    };
  }

  /**
   * SEXDAGI QABUL JOYLARI — sxema, tezkor belgilari va bandlik.
   *
   * Joy BUYURTMA darajasida saqlanadi, lekin bandlik BUYUM bo'yicha
   * sanaladi: javonda turgani gilamlar, buyurtma emas. Faqat sexda
   * kutayotgan/yuvilayotgan buyumlar — yuvilgani quritishga ko'chgan,
   * qabul qilinmagani esa hali joyga qo'yilmagan.
   */
  async getIntakeLocations(areaId?: string | null) {
    const companyId = this.tenantService.requireCompanyId();
    // Hudud bo'yicha: buyurtma darajasidagi joy — «Umumiy» hududda.
    const area = await this.companyFieldRules.stageArea(
      companyId,
      'intake',
      areaId,
    );
    const layout = area.layout;

    const rows = await this.itemRepo
      .createQueryBuilder('item')
      .innerJoin('item.order', 'order')
      .select(intakePlaceSql(), 'slot')
      .addSelect('COUNT(item.id)', 'count')
      .where('item.companyId = :companyId', { companyId })
      .andWhere(`${intakePlaceSql()} IS NOT NULL`)
      .andWhere(`COALESCE(item.intakeAreaId, :defaultArea) = :areaId`, {
        defaultArea: DEFAULT_AREA_ID,
        areaId: area.id,
      })
      .andWhere('item.itemStatus IN (:...atIntake)', {
        atIntake: [OrderLifecycleStatus.QUEUED, OrderLifecycleStatus.WASHING],
      })
      .groupBy(intakePlaceSql())
      .getRawMany<{ slot: string; count: string }>();

    const counts = new Map<string, number>();
    for (const row of rows) {
      const code = slotKey(row.slot);
      counts.set(code, (counts.get(code) ?? 0) + Number(row.count));
    }
    const slots = slotCodes(layout).map((code) => ({
      code,
      itemCount: counts.get(slotKey(code)) ?? 0,
    }));
    const known = new Set(slots.map((slot) => slotKey(slot.code)));
    const configured = isSlotLayoutConfigured(layout);
    const outside = occupiedOutsideSlots(counts, known, configured);

    return {
      areaId: area.id,
      areaName: area.name,
      mode: layout.mode,
      rows: layout.rows,
      columns: layout.columns,
      names: layout.names ?? [],
      express: layout.express,
      // Qaysi o'ringa qaysi buyum — qabul oynasi shundan taklif qiladi.
      kinds: layout.kinds ?? {},
      slots,
      outside,
    };
  }

  /**
   * OMBOR JOYLARI — sxema va bandlik.
   *
   * Bandlik JISMONIY holat bo'yicha: joy yozilgan va buyum hali sexdan
   * chiqarilmagan (`workshop_released_at IS NULL`) — «Omborda» bo'limi
   * bilan bir xil qoida. Yetkazish rejalashtirilgani buyumni javondan
   * OLMAYDI, shuning uchun holat bo'yicha filtrlash noto'g'ri bo'lardi.
   */
  async getWarehouseLocations() {
    const companyId = this.tenantService.requireCompanyId();
    const layout = await this.companyFieldRules.warehouseLayout(companyId);

    const rows = await this.itemRepo
      .createQueryBuilder('item')
      .innerJoin('item.order', 'order')
      .select('order.warehouseLocation', 'slot')
      .addSelect('COUNT(item.id)', 'count')
      .where('item.companyId = :companyId', { companyId })
      .andWhere('order.warehouseLocation IS NOT NULL')
      .andWhere('order.workshopReleasedAt IS NULL')
      .andWhere('item.itemStatus NOT IN (:...goneStatuses)', {
        goneStatuses: [
          ...TERMINAL_ITEM_STATUSES,
          OrderLifecycleStatus.COMPLETED,
        ],
      })
      .groupBy('order.warehouseLocation')
      .getRawMany<{ slot: string; count: string }>();

    const counts = new Map<string, number>();
    for (const row of rows) {
      const code = slotKey(row.slot);
      counts.set(code, (counts.get(code) ?? 0) + Number(row.count));
    }
    const slots = slotCodes(layout).map((code) => ({
      code,
      itemCount: counts.get(slotKey(code)) ?? 0,
    }));
    const known = new Set(slots.map((slot) => slotKey(slot.code)));
    const configured = isSlotLayoutConfigured(layout);
    const outside = occupiedOutsideSlots(counts, known, configured);

    return {
      mode: layout.mode,
      rows: layout.rows,
      columns: layout.columns,
      names: layout.names ?? [],
      slots,
      outside,
    };
  }

  /**
   * SEX JOYLARI zaxirasi — joy bo‘yicha buyumlar ro‘yxati.
   *
   * Ombor «Omborda» bo‘limining jufti: ish navbati emas («nima qilaman?»),
   * balki jismoniy zaxira («qayerda nima turibdi?»). Bandlik qoidalari
   * `getPackagingRacks` / `getDryingLocations` / `getIntakeLocations` bilan
   * BIR XIL — aks holda xaritadagi «3 ta» bilan ochilgan ro‘yxat mos
   * kelmasdi.
   */
  async findWorkshopLocations(query: WorkshopLocationsQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const section: WorkshopLocationSection = query.section ?? 'drying';
    const { skip, page, limit } = resolvePagination(query);
    const slot = query.slot?.trim().toUpperCase() || null;
    const lines = await companyWashLines(this.dataSource.manager, companyId);

    const qb = this.itemRepo
      .createQueryBuilder('item')
      .innerJoinAndSelect('item.order', 'order')
      .leftJoinAndSelect('order.customer', 'customer')
      .leftJoinAndSelect('item.service', 'service')
      .where('item.companyId = :companyId', { companyId });

    this.applyWorkshopLocationScope(qb, section);
    this.filterByLine(qb, query.washLine, lines);

    // Hudud: ikki hududda ham «A» bo'lishi mumkin — joy kodi hudud ichida.
    const areaColumn =
      section === 'packaging_rack'
        ? 'item.rackAreaId'
        : section === 'drying'
          ? 'item.dryingAreaId'
          : 'item.intakeAreaId';
    if (areaColumn && query.areaId) {
      qb.andWhere(`COALESCE(${areaColumn}, :defaultArea) = :areaId`, {
        defaultArea: DEFAULT_AREA_ID,
        areaId: query.areaId,
      });
    }

    if (slot) {
      if (section === 'packaging_rack') {
        qb.andWhere('UPPER(TRIM(item.rackNumber)) = :slot', { slot });
      } else if (section === 'drying') {
        qb.andWhere('UPPER(TRIM(item.dryingLocation)) = :slot', { slot });
      } else {
        qb.andWhere(`UPPER(TRIM(${intakePlaceSql()})) = :slot`, { slot });
      }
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

    applyQueueRankOrder(qb).addOrderBy('item.createdAt', 'ASC');

    qb.skip(skip).take(limit);
    const [data, total] = await qb.getManyAndCount();
    const { company } = await this.companyFieldRules.placeSource(companyId);
    const areaStage =
      section === 'packaging_rack'
        ? 'rack'
        : section === 'drying'
          ? 'drying'
          : 'intake';
    const areas = stageAreas(areaStage, company);
    // Bitta «Umumiy» hudud bo'lsa nom ko'rsatilmaydi — ortiqcha so'z.
    const areaName = (id: string | null) =>
      areas.length > 1
        ? (areas.find((a) => a.id === (id ?? DEFAULT_AREA_ID))?.name ?? null)
        : null;

    return buildPaginatedResult(
      data.map((item) => ({
        id: item.id,
        shortId: item.shortId,
        itemStatus: item.itemStatus,
        // Joy hududi nomi — «Nozik quritish · A» (bitta «Umumiy» bo'lsa null).
        slotAreaName: areaName(
          section === 'packaging_rack'
            ? item.rackAreaId
            : section === 'drying'
              ? item.dryingAreaId
              : item.intakeAreaId,
        ),
        orderNumber: item.order.orderNumber,
        orderId: item.orderId,
        orderType: item.order.orderType,
        orderIsUrgent: item.order.isUrgent,
        orderUrgentReason: item.order.urgentReason ?? null,
        orderPromisedAt: item.order.promisedAt
          ? item.order.promisedAt.toISOString()
          : null,
        customerFullName: item.order.customer?.fullName ?? '',
        customerPhone: item.order.customer?.phoneNumber ?? null,
        serviceName: item.service?.name ?? '',
        serviceId: item.serviceId,
        unitType: item.service?.unitType ?? null,
        quantity: item.quantity,
        area: item.area,
        width: item.width,
        length: item.length,
        rackNumber: item.rackNumber,
        dryingLocation: item.dryingLocation,
        dryingAreaName:
          section === 'drying' ? areaName(item.dryingAreaId) : null,
        intakeLocation: intakePlaceOf(item, item.order),
        intakeAreaName:
          section === 'intake' ? areaName(item.intakeAreaId) : null,
        rackAreaName:
          section === 'packaging_rack' ? areaName(item.rackAreaId) : null,
        slotCode:
          section === 'packaging_rack'
            ? item.rackNumber
            : section === 'drying'
              ? item.dryingLocation
              : intakePlaceOf(item, item.order),
        isRewash: item.isRewash,
        createdAt: item.createdAt,
        washedAt: item.washedAt ? item.washedAt.toISOString() : null,
        dryReadyAt: item.dryReadyAt ? item.dryReadyAt.toISOString() : null,
        packagedAt: item.packagedAt ? item.packagedAt.toISOString() : null,
      })),
      total,
      page,
      limit,
    );
  }

  /**
   * Bo‘lim sonlari — sidebar/tab badge. Har bo‘lim o‘z jismoniy
   * filtrida, bir-biridan mustaqil.
   */
  async getWorkshopLocationCounts(washLine?: string) {
    const companyId = this.tenantService.requireCompanyId();
    const lines = await companyWashLines(this.dataSource.manager, companyId);

    const countSection = async (section: WorkshopLocationSection) => {
      const qb = this.itemRepo
        .createQueryBuilder('item')
        .innerJoin('item.order', 'order')
        .leftJoin('item.service', 'service')
        .where('item.companyId = :companyId', { companyId });
      this.applyWorkshopLocationScope(qb, section);
      this.filterByLine(qb, washLine, lines);
      return qb.getCount();
    };

    const { company } = await this.companyFieldRules.placeSource(companyId);
    /*
     * Hudud bo'yicha sonlar — sex xaritasi hudud tanlashi uchun. Ro'yxat bilan
     * BIR XIL filtr: tabdagi «5» ochilgan ro'yxatdagi 5 ta bilan mos keladi.
     * O'chirilgan hudud faqat ichida buyum bo'lsa chiqadi (buyumlar joyida
     * qoladi, ularni topish kerak); bo'sh o'chirilgani — ortiqcha tab.
     */
    const areasOf = async (section: WorkshopLocationSection) => {
      const stage: PlaceStage =
        section === 'packaging_rack'
          ? 'rack'
          : section === 'drying'
            ? 'drying'
            : 'intake';
      const column =
        stage === 'rack'
          ? 'item.rackAreaId'
          : stage === 'drying'
            ? 'item.dryingAreaId'
            : 'item.intakeAreaId';
      const qb = this.itemRepo
        .createQueryBuilder('item')
        .innerJoin('item.order', 'order')
        .leftJoin('item.service', 'service')
        .select(`COALESCE(${column}, :defaultArea)`, 'areaId')
        .addSelect('COUNT(item.id)', 'count')
        .where('item.companyId = :companyId', { companyId })
        .setParameter('defaultArea', DEFAULT_AREA_ID);
      this.applyWorkshopLocationScope(qb, section);
      this.filterByLine(qb, washLine, lines);
      const rows = await qb
        .groupBy(`COALESCE(${column}, :defaultArea)`)
        .getRawMany<{ areaId: string; count: string }>();
      const counts = new Map(rows.map((r) => [r.areaId, Number(r.count)]));
      return stageAreas(stage, company)
        .map((area) => ({
          id: area.id,
          name: area.name,
          active: area.active !== false,
          itemCount: counts.get(area.id) ?? 0,
        }))
        .filter((area) => area.active || area.itemCount > 0);
    };

    const [drying, packagingRack, intake, areas] = await Promise.all([
      countSection('drying'),
      countSection('packaging_rack'),
      countSection('intake'),
      Promise.all([
        areasOf('drying'),
        areasOf('packaging_rack'),
        areasOf('intake'),
      ]),
    ]);

    return {
      drying,
      packagingRack,
      intake,
      areas: { drying: areas[0], packagingRack: areas[1], intake: areas[2] },
    };
  }

  /** `findWorkshopLocations` va sonlar uchun umumiy jismoniy filtr. */
  private applyWorkshopLocationScope(
    qb: SelectQueryBuilder<OrderItem>,
    section: WorkshopLocationSection,
  ): void {
    if (section === 'packaging_rack') {
      qb.andWhere('item.rackNumber IS NOT NULL')
        .andWhere('item.itemStatus IN (:...placedStatuses)', {
          placedStatuses: RACK_PLACED_STATUSES,
        })
        .andWhere('order.status NOT IN (:...closedStatuses)', {
          closedStatuses: [
            OrderLifecycleStatus.COMPLETED,
            OrderLifecycleStatus.CANCELLED,
          ],
        })
        .andWhere('order.workshopReleasedAt IS NULL')
        .andWhere('order.warehouseLocation IS NULL')
        .andWhere('order.storedAt IS NULL');
      return;
    }
    if (section === 'drying') {
      qb.andWhere('item.dryingLocation IS NOT NULL').andWhere(
        'item.itemStatus = :dryingStatus',
        { dryingStatus: OrderLifecycleStatus.WASHED },
      );
      return;
    }
    qb.andWhere(`${intakePlaceSql()} IS NOT NULL`).andWhere(
      'item.itemStatus IN (:...atIntake)',
      {
        atIntake: [
          OrderLifecycleStatus.QUEUED,
          OrderLifecycleStatus.WASHING,
        ],
      },
    );
  }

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
    // Ish — «hal qilingan» degan savolning YAGONA javobi. Ilgari u puldan
    // hisoblanardi (`tovon = 0 && jarima = 0`), ya'ni «tekshirildi, hech
    // kim aybdor emas» degan to'liq qaror «hali hech kim qaramagan» dan
    // farq qilmasdi.
    const lossCase = await this.dataSource
      .getRepository(OrderItemLossCase)
      .findOne({
        where: { companyId, orderItemId: itemId },
        order: { openedAt: 'DESC' },
      });
    if (!lossCase) return null;

    const [compensation, penalty] = await Promise.all([
      this.dataSource
        .createQueryBuilder(Expense, 'e')
        .select('COALESCE(SUM(CAST(e.amount AS DECIMAL)), 0)', 'total')
        .where('e.company_id = :companyId', { companyId })
        .andWhere('e.loss_case_id = :caseId', { caseId: lossCase.id })
        .andWhere('e.status != :rejected', {
          rejected: ExpenseStatus.REJECTED,
        })
        .getRawOne<{ total: string }>(),
      this.dataSource
        .createQueryBuilder(PayrollAdjustment, 'a')
        .select('COALESCE(SUM(CAST(a.amount AS DECIMAL)), 0)', 'total')
        .where('a.company_id = :companyId', { companyId })
        .andWhere('a.loss_case_id = :caseId', { caseId: lossCase.id })
        .andWhere('a.type = :penalty', {
          penalty: PayrollAdjustmentType.PENALTY,
        })
        .andWhere('a.cancelled_at IS NULL')
        .getRawOne<{ total: string }>(),
    ]);

    const compensated = Number(compensation?.total ?? 0);
    const charged = Number(penalty?.total ?? 0);
    const open = lossCase.status !== LossCaseStatus.RESOLVED;
    return {
      caseId: lossCase.id,
      caseStatus: lossCase.status,
      kind: lossCase.kind,
      outcome: lossCase.outcome,
      conclusion: lossCase.conclusion,
      openedAt: lossCase.openedAt,
      dueAt: lossCase.dueAt,
      closedAt: lossCase.closedAt,
      overdue:
        open && !!lossCase.dueAt && lossCase.dueAt.getTime() < Date.now(),
      compensatedAmount: compensated.toFixed(2),
      penaltyAmount: charged.toFixed(2),
      netLoss: (compensated - charged).toFixed(2),
      /** Qaror hali chiqarilmagan — e'tibor talab qiladi. */
      unresolved: open,
    };
  }

  async getItemDetail(itemId: string, _user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const item = await this.itemRepo.findOne({
      where: { id: itemId, companyId },
      relations: [
        'order',
        'order.customer',
        'order.driver',
        'order.deliveryDriver',
        'order.onSiteWasher',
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
    // Yo'qotish ishi buyum TOPILGANDAN keyin ham ko'rsatiladi: qaror va
    // pul tarixda qoladi. Ilgari `item_status = lost` sharti bor edi va
    // «Topildi» bosilishi bilan butun tergov izsiz yo'qolardi.
    const resolution = await this.loadLossResolution(companyId, itemId);

    const areaNames = await loadPlaceAreaNames(
      this.dataSource.manager,
      companyId,
    );

    const mapShare = (rows: (OrderItemWasher | OrderItemPackager)[]) =>
      rows.map((r) => ({
        workerId: r.workerId,
        workerName: r.worker?.fullName ?? '',
        avatarUrl: r.worker?.avatarUrl ?? null,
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
      catalogUnitPrice: catalogUnitPriceField(
            item.service,
            item.order,
          ),
      servicePriceOverrides: item.order?.servicePriceOverrides ?? null,
      quantity: item.quantity,
      area: item.area,
      width: item.width,
      length: item.length,
      unitPrice: item.unitPrice,
      // O'z ishi bor buyumda narx shu yerda (`resolveEffectiveUnitPrice`).
      addons: item.addons,
      addonShift: itemAddonShift(item, item.order?.serviceAddons),
      works: itemPaidWorks(item, item.order?.serviceAddons),
      rackNumber: item.rackNumber,
      // Vaqtlar bo'limi quritish va dazmolni qadoqlash navbatidan ajratadi.
      dryReadyAt: item.dryReadyAt,
      afterWorkCount: item.order ? afterWorkCountOf(item, item.order) : 0,
      dryingLocation: item.dryingLocation,
      // Hozirgi jismoniy joy: qadoqlangan bo'lsa javon, keyin quritish, aks holda sexdagi joy.
      intakeLocation: intakePlaceOf(item, item.order),
      ...areaNames(item),
      // «Buyum hozir qayerda» — yorliq skanerlanganda (sarlavhadagi «Buyumni
      // topish») shu maydonlardan bitta jumla quriladi: mijozda, mashinada,
      // sexda, javonda, omborda yoki topshirilgan.
      whereabouts: item.order
        ? {
            fulfillmentMode: item.order.fulfillmentMode,
            pickupMode: item.order.pickupMode,
            deliveryMode: item.order.deliveryMode,
            pickupInVanAt: item.order.pickupInVanAt,
            pickedUpAt: item.order.pickedUpAt,
            workshopReleasedAt: item.order.workshopReleasedAt,
            storedAt: item.order.storedAt,
            warehouseLocation: item.order.warehouseLocation,
            deliveredAt: item.order.deliveredAt,
            completedAt: item.order.completedAt,
            returnHandedAt: item.order.returnHandedAt,
            driverName: item.order.driver?.fullName ?? null,
            deliveryDriverName: item.order.deliveryDriver?.fullName ?? null,
            onSiteWasherName: item.order.onSiteWasher?.fullName ?? null,
          }
        : null,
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
      // Bekor qilish sababi — buyum sahifasida ham «nega chiqarilgan»
      // degan savol turadi, yo'qotishdagidek.
      cancelReason: item.cancelReason,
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
        avatarUrl: l.worker?.avatarUrl ?? null,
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

    const catalog = await this.serviceRepo.find({
      where: { companyId, isActive: true },
      select: [
        'id',
        'name',
        'unitType',
        'pricePerUnit',
        'onSitePricePerUnit',
        'expressPricePerUnit',
        'fulfillmentScope',
        'addons',
        // Haydovchining ikki qadamli tanlovi: buyum plitkasi (rasm — `itemKind`),
        // keyin o'lcham × tur.
        'itemKind',
        'itemName',
        'variantName',
        'sizeName',
        'typeName',
      ],
      order: { name: 'ASC' },
    });
    const useRows = await this.itemRepo
      .createQueryBuilder('i')
      .select('i.service_id', 'serviceId')
      .addSelect('COUNT(*)::int', 'n')
      .where('i.company_id = :companyId', { companyId })
      .andWhere(
        `i.created_at > now() - interval '${SERVICE_USE_WINDOW_DAYS} days'`,
      )
      .groupBy('i.service_id')
      .getRawMany<{ serviceId: string; n: number }>();
    const services = rankServicesByUse(
      catalog,
      new Map(useRows.map((r) => [r.serviceId, Number(r.n)])),
    );

    // Yuvuvchilar va qadoqlovchilar ro'yxati — yordamchi belgilash/tahrirlash UI uchun
    // (menejer ham jamoaga kirishi mumkin).
    const workshopStaff = await this.userRepo.find({
      where: {
        companyId,
        role: In([UserRole.WASHER, UserRole.PACKAGER, UserRole.MANAGER]),
        isActive: true,
      },
      select: ['id', 'fullName', 'phone', 'role', 'workshopJobs'],
      order: { fullName: 'ASC' },
    });
    const teamFor = (side: 'wash' | 'pack') =>
      workshopStaff
        .filter(
          (u) =>
            u.role === UserRole.MANAGER || workshopSidesOf(u).includes(side),
        )
        .map(({ id, fullName, phone }) => ({ id, fullName, phone }));
    const washers = teamFor('wash');
    const packagers = teamFor('pack');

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
      user.role === UserRole.MANAGER ||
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

  /**
   * Buyurtmalar ro'yxati ustidagi CHIPLAR uchun sonlar.
   *
   * Uchta mustaqil o'q bor va ular ierarxiya bo'yicha joylashgan:
   *   1) hayot bosqichi — jarayonda / yopilgan (ODATIY: jarayonda);
   *   2) bajarish turi — sexda / joyida;
   *   3) diqqat — kechikkan / bugun / shoshilinch / tezkor.
   *
   * Har son O'ZIDAN YUQORIDAGI o'qlarni hisobga oladi, o'zinikini emas:
   * «Sexda (12)» — joriy bosqichdagi 12 ta, «Kechikkan (3)» — joriy
   * bosqich va turdagi 3 ta. Aks holda chipdagi raqam bosilgandan keyin
   * chiqadigan ro'yxatdan farq qilib, foydalanuvchini aldardi.
   *
   * Qidiruv va sana oralig'i hamma songa taalluqli — ular ro'yxatning
   * umumiy doirasi.
   */
  async countViews(query: OrdersListQueryDto, operatorId?: string) {
    const companyId = this.tenantService.requireCompanyId();
    const closedStatuses = [
      OrderLifecycleStatus.COMPLETED,
      OrderLifecycleStatus.CANCELLED,
    ];

    /** Umumiy doira: korxona + mijoz + qidiruv + sana. */
    const base = () => {
      const qb = this.orderRepo
        .createQueryBuilder('order')
        .leftJoin('order.customer', 'customer')
        .where('order.companyId = :companyId', { companyId });

      if (operatorId) {
        qb.andWhere('order.operatorId = :operatorId', { operatorId });
      }
      if (query.customerId) {
        qb.andWhere('order.customerId = :customerId', {
          customerId: query.customerId,
        });
      }
      // Holat — o'q emas, DOIRA (toolbar filtri): tanlangan bo'lsa chipdagi
      // son ham shu doirada bo'lsin, aks holda raqam ro'yxatdan farq qilardi.
      if (query.status) {
        qb.andWhere('order.status = :countStatus', {
          countStatus: query.status,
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
      const range = resolveDateRange(query);
      if (range) {
        qb.andWhere('order.createdAt BETWEEN :dateFrom AND :dateTo', {
          dateFrom: range.from,
          dateTo: range.to,
        });
      }
      // Maydon roli o'z turidan tashqarisini umuman ko'rmaydi — son ham
      // shu doirada bo'lsin.
      const forced = this.support.resolveOrdersFulfillmentFilter(
        query.fulfillmentMode,
      );
      if (forced) {
        qb.andWhere('order.fulfillmentMode = :forcedMode', {
          forcedMode: forced,
        });
      }
      return qb;
    };

    /** 1-o'q qo'shilgan doira. */
    const withStage = () => {
      const qb = base();
      if (query.closed) {
        qb.andWhere('order.status IN (:...stageClosed)', {
          stageClosed: closedStatuses,
        });
      } else if (query.open) {
        qb.andWhere('order.status NOT IN (:...stageOpen)', {
          stageOpen: closedStatuses,
        });
      }
      return qb;
    };

    /** 1 + 2-o'q qo'shilgan doira (diqqat sonlari uchun). */
    const withMode = () => {
      const qb = withStage();
      if (query.fulfillmentMode) {
        qb.andWhere('order.fulfillmentMode = :countMode', {
          countMode: query.fulfillmentMode,
        });
      }
      return qb;
    };

    const today = resolveDateRange({ period: DateRangePeriod.TODAY });
    const deadline = this.effectiveDeadlineSql('order');

    const [open, closed, workshop, onSite, overdue, dueToday, urgent, express] =
      await Promise.all([
        base()
          .andWhere('order.status NOT IN (:...openClosed)', {
            openClosed: closedStatuses,
          })
          .getCount(),
        base()
          .andWhere('order.status IN (:...closedOnly)', {
            closedOnly: closedStatuses,
          })
          .getCount(),
        withStage()
          .andWhere('order.fulfillmentMode = :workshopMode', {
            workshopMode: OrderFulfillmentMode.WORKSHOP,
          })
          .getCount(),
        withStage()
          .andWhere('order.fulfillmentMode = :onSiteMode', {
            onSiteMode: OrderFulfillmentMode.ON_SITE,
          })
          .getCount(),
        today
          ? withMode()
              .andWhere(`${deadline} < :overdueStart`, {
                overdueStart: today.from,
              })
              .andWhere('order.status NOT IN (:...overdueClosed)', {
                overdueClosed: closedStatuses,
              })
              .getCount()
          : 0,
        today
          ? withMode()
              .andWhere(`${deadline} BETWEEN :todayStart AND :todayEnd`, {
                todayStart: today.from,
                todayEnd: today.to,
              })
              .andWhere('order.status NOT IN (:...todayClosed)', {
                todayClosed: closedStatuses,
              })
              .getCount()
          : 0,
        withMode().andWhere('order.isUrgent = true').getCount(),
        withMode()
          .andWhere('order.orderType = :countExpress', {
            countExpress: OrderType.EXPRESS,
          })
          .getCount(),
      ]);

    return {
      open,
      closed,
      workshop,
      onSite,
      overdue,
      today: dueToday,
      urgent,
      express,
    };
  }

  /** `operatorId` — «Buyurtmalarim»: kim so'rayotganini controller aytadi. */
  async findAll(query: OrdersListQueryDto, operatorId?: string) {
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

    if (operatorId) {
      qb.andWhere('order.operatorId = :operatorId', { operatorId });
    }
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
        openClosed: CLOSED_ORDER_STATUSES,
      });
    }

    // «Yopilgan» — arxiv ko'rinishi. Ro'yxatning ODATIY holati «jarayonda»
    // bo'lgani uchun yopilganlarga alohida kirish kerak: har kuni ro'yxatga
    // qaraydigan odam avval hozir nima bilan ishlayotganini ko'radi.
    if (query.closed) {
      qb.andWhere('order.status IN (:...closedOnly)', {
        closedOnly: [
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

    /*
     * «Jarayonda» ko'rinishida tartib — ISH TARTIBI, yaratilgan sana emas.
     *
     * Ochiq ro'yxatga har kuni qaraydigan odam «qaysi biri bilan hozir
     * shug'ullanish kerak?» degan savolga javob izlaydi. Yaratilgan sana
     * bo'yicha saralash bu savolga javob bermaydi: kechagi kechikkan
     * buyurtma bugungi yangisidan pastda qolib ketadi. Shuning uchun
     * shoshilinch → kechikkan → bugun → tezkor → standart → eng yaqin
     * muddat (`applyQueueDeadlineOrder` — sex navbatlari bilan bir manba).
     *
     * Foydalanuvchi ustunga bosib o'z tartibini tanlasa — uniki ustun.
     * Arxivda (yopilganlar) esa ish tartibining ma'nosi yo'q: u yerda eng
     * yangisi tepada.
     */
    if (query.open && !query.sortBy) {
      this.applyQueueDeadlineOrder(qb, this.effectiveDeadlineSql('order'));
    } else if (query.sortBy === 'deadline') {
      // Sof muddat tartibi: navbat tartibida shoshilinch buyurtma muddatidan qat'i
      // nazar oldinda turadi va «eng eski kechikkan» deb o'sha ko'rsatilardi.
      qb.addSelect(this.effectiveDeadlineSql('order'), 'deadline_only').orderBy(
        'deadline_only',
        query.sortOrder === 'desc' ? 'DESC' : 'ASC',
        'NULLS LAST',
      );
    } else {
      applyListSort(
        qb,
        query.sortBy,
        query.sortOrder,
        {
          orderNumber: 'order.orderNumber',
          customer: 'customer.fullName',
          status: 'order.status',
          totalAmount: 'order.totalAmount',
          paidAmount: 'order.paidAmount',
          createdAt: 'order.createdAt',
        },
        { column: 'order.createdAt', direction: 'DESC' },
      );
    }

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
        // Kassada tekshiriladigan Click — faqat qo‘lda (onlayn webhook kutadi).
        const isHandoverPending = (p: (typeof pendingPayments)[number]) =>
          !p.externalProvider;
        const pendingCashAmount = pendingPayments
          .filter(
            (p) => p.paymentMethod === PaymentMethod.CASH && isHandoverPending(p),
          )
          .reduce((sum, p) => sum + Number(p.amount), 0);
        const pendingClickAmount = pendingPayments
          .filter(
            (p) =>
              p.paymentMethod === PaymentMethod.CLICK && isHandoverPending(p),
          )
          .reduce((sum, p) => sum + Number(p.amount), 0);
        return {
          ...order,
          hasPendingCash: pendingCashAmount > 0,
          pendingCashAmount: pendingCashAmount.toFixed(2),
          hasPendingConfirmation: pendingClickAmount > 0,
          pendingClickAmount: pendingClickAmount.toFixed(2),
          pendingTerminalAmount: '0.00',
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
      // «Mashinada» / yo‘lda — reys tartibi (haydovchi qo‘ygan ketma-ketlik).
      // Boshqa bosqichlarda (pool/assigned) avvalgidek navbat + muddat.
      const deliveryStage = this.normalizeDeliveryStage(stage);
      if (deliveryStage === 'in_van' || deliveryStage === 'en_route') {
        qb.addSelect(windowDeadlineSqlFor('order', 'delivery'), 'window_deadline')
          .orderBy('order.deliveryStopRank', 'ASC', 'NULLS LAST')
          .addOrderBy('window_deadline', 'ASC', 'NULLS LAST')
          .addOrderBy('order.createdAt', 'ASC');
      } else {
        // Kelishilgan oraliq OXIRI bo'yicha — «kun davomida» (boshi yarim
        // tun) bugun 10:00 dagi aniq vaqtdan oldin chiqmasin.
        applyQueueRankOrder(qb)
          .addSelect(windowDeadlineSqlFor('order', 'delivery'), 'window_deadline')
          .addOrderBy('window_deadline', 'ASC', 'NULLS LAST')
          .addOrderBy('order.createdAt', 'ASC');
      }
    } else if (isPickupActive) {
      // «Menda» — avval haydovchi qo'ygan reys tartibi (`pickup-route.ts`
      // bilan BIR XIL), tartiblanmaganlar navbat bo'yicha.
      if (this.normalizePickupStage(stage) === 'assigned') {
        qb.addSelect(queueRankSql('order'), 'queue_rank')
          .orderBy('order.pickupStopRank', 'ASC', 'NULLS LAST')
          .addOrderBy('queue_rank', 'ASC');
      } else {
        applyQueueRankOrder(qb);
      }
      // Shoshilinch → tezkor → standart, keyin eng yaqin CHEGARA (oraliq
      // oxiri — `pickup-route.ts` bilan bir xil).
      qb
        .addSelect(windowDeadlineSqlFor('order', 'pickup'), 'window_deadline')
        .addOrderBy('window_deadline', 'ASC', 'NULLS LAST')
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

    const areaNames = await loadPlaceAreaNames(
      this.dataSource.manager,
      companyId,
    );
    return qb.getManyAndCount().then(async ([data, total]) => {
      const buildClickUrl = await this.clickPaymentUrlBuilder();
      const arrivedBy =
        phase === 'pickup' || phase === 'delivery'
          ? await this.arrivalsFor(
              data.map((o) => o.id),
              phase,
            )
          : new Map<string, Date>();
      return buildPaginatedResult(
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
            readyAt: order.readyAt,
            phase,
            notes: order.notes,
            // Operatorning haydovchiga yozgani («eshik kodi 45») — karta olib
            // ketishda ko'rsatadi; ilgari yuborilmay, haydovchiga yetmasdi.
            driverNote: order.driverNote,
            expectedItems: order.expectedItems,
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
            // Sexga qaytardim, sex hali tasdiqlamadi — kartada kutish
            // holati va «bekor qilish» shu maydonga qarab chiqadi.
            returnHandedAt: order.returnHandedAt,
            // Mijozga yetib kelgan payt — tugma yoki joydan (`visitArrivedAt`).
            // Karta shundan «Mijoz oldida» bosqichiga o'tadi.
            arrivedAt: arrivedBy.get(order.id) ?? null,
            pickupScheduledAt: order.pickupScheduledAt,
            pickupWindowEnd: order.pickupWindowEnd,
            pickupWindowKind: order.pickupWindowKind,
            deliveryScheduledAt: order.deliveryScheduledAt,
            deliveryWindowEnd: order.deliveryWindowEnd,
            deliveryWindowKind: order.deliveryWindowKind,
            deliveryNotes: order.deliveryNotes,
            workshopReleasedAt: order.workshopReleasedAt,
            workshopDispatchStaffAt: order.workshopDispatchStaffAt,
            workshopDispatchDriverAt: order.workshopDispatchDriverAt,
            deliveryStopRank: order.deliveryStopRank ?? null,
            pickupStopRank: order.pickupStopRank ?? null,
            // Kim bergan (dispetcher / tizim / o'zi oldi) — karta «Qaytarish»
            // yoki «Dispetcherga so'rov» ni shundan tanlaydi.
            assignSource: effectiveAssignSource(
              phase === 'delivery' ? order.deliveryDriverId : order.driverId,
              phase === 'delivery' ? order.deliveryAssignSource : order.pickupAssignSource,
            ),
            totalAmount: order.totalAmount,
            paidAmount: order.paidAmount,
            waivedAmount: order.waivedAmount,
            subtotalAmount: order.subtotalAmount,
            addonPricing: order.addonPricing,
            addonsAmount: order.addonsAmount,
            discountType: order.discountType,
            discountPercent: order.discountPercent,
            discountValue: order.discountValue,
            servicePriceOverrides: order.servicePriceOverrides ?? null,
            serviceAddons: withAlwaysWorks(order),
            addonsAgreed: order.serviceAddons != null,
            customer: this.taskCustomerLocation(order),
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
            advanceCollectedAt: findSettledAdvanceCollectedAt(
              order.payments ?? [],
            ),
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
                  !!pay.collectedById &&
                  !pay.externalProvider,
              )
              .reduce((sum, pay) => sum + Number(pay.amount), 0)
              .toFixed(2),
            pendingTerminalAmount: '0.00',
            // Kassada tasdiq kutayotgan yetkazish to'lovlari (naqd + qo‘lda Click).
            pendingConfirmationTotal: (order.payments ?? [])
              .filter(
                (pay) =>
                  pay.status === PaymentStatus.PENDING &&
                  pay.type !== PaymentType.ADVANCE &&
                  !!pay.collectedById &&
                  !pay.externalProvider,
              )
              .reduce((sum, pay) => sum + Number(pay.amount), 0)
              .toFixed(2),
            // Kutilayotgan (tasdiqlanmagan) avans — haydovchi uni tahrirlashi yoki
            // bekor qilishi mumkin (bir buyurtmaga bittadan ortiq bo'lmaydi).
            pendingAdvance: (() => {
              const adv = findManualPendingAdvance(
                order.payments ?? [],
                user.userId,
              );
              return adv
                ? {
                    id: adv.id,
                    amount: String(adv.amount),
                    paymentMethod: adv.paymentMethod,
                    receiptUrl: adv.receiptUrl ?? null,
                    placeId: adv.placeId ?? null,
                  }
                : null;
            })(),
            pendingOnlineAdvance: this.mapPendingOnlineAdvance(
              order.payments ?? [],
              order.id,
              buildClickUrl,
            ),
            // Yetkazish/yopish Click havolasi — modal yopilsa ham QR qayta chiqsin.
            pendingOnlinePayment: this.mapPendingOnlinePayment(
              order.payments ?? [],
              order.id,
              buildClickUrl,
            ),
            // Buyurtmaga umuman avans olinganmi (tasdiqlangan yoki qo‘lda kutilayotgan).
            // Onlayn Click PENDING bu yerda EMAS — hali pul yo‘q.
            hasAdvance: hasSettledAdvance(order.payments ?? []),
            advanceTotal: sumSettledAdvanceTotal(order.payments ?? []),
            ...(() => {
              const by = sumSettledPaidByMethod(order.payments ?? []);
              return {
                paidCashAmount: by.cash,
                paidClickAmount: by.click,
              };
            })(),
            items: (order.items ?? []).map((item) => {
              const process = resolveItemProcessDuration(item);
              return {
                id: item.id,
                shortId: item.shortId,
                itemStatus: item.itemStatus,
                serviceId: item.serviceId,
                serviceName: item.service?.name ?? '',
                unitType: item.service?.unitType ?? null,
                servicePricePerUnit: catalogUnitPriceField(
              item.service,
              order,
            ),
                unitPrice: item.unitPrice,
                // O'z ishi bor buyumda narx shu yerda (`resolveEffectiveUnitPrice`).
                addons: item.addons,
                addonShift: itemAddonShift(item, order.serviceAddons),
                works: itemPaidWorks(item, order.serviceAddons),
                quantity: item.quantity,
                area: item.area,
                width: item.width,
                length: item.length,
                rackNumber: item.rackNumber,
                rackAreaName: areaNames(item).rackAreaName,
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
                // Chiqib ketgan buyumda «nima bo'ldi» — bosqich va sabab.
                ...terminalItemFields(item),
              };
            }),
            itemCount: order.items?.length ?? 0,
            ...timing,
          };
        }),
        total,
        page,
        limit,
      );
    });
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
   * Shu ish (yuvish/qadoqlash) bo'yicha har bo'limdagi buyumlar soni va xodim
   * bo'limni ko'radimi. Sex menyusi va bo'lim sahifasi yorliqlari shundan
   * (`WorkshopLinesService`). Shartlar `findWorkQueue` bilan bir xil, aks holda
   * son ro'yxatga to'g'ri kelmasdi. `none` — bo'limsiz buyumlar.
   */
  async sideLineCounts(user: AuthUser, side: 'wash' | 'pack') {
    const companyId = this.tenantService.requireCompanyId();
    const { manager } = this.dataSource;
    const actor = await queueActor(manager, user, side);
    const visible = await washLinesFor(manager, actor, side);
    const lines = await companyWashLines(manager, companyId);
    const steps =
      side === 'wash'
        ? { waiting: 'wash_queue', active: 'washing' }
        : { waiting: 'pack_queue', active: 'packaging' };
    // «Qurimoqda» — alohida son: navbatga qo'shilsa, karta navbatdan ko'p
    // ko'rsatib, ro'yxati kam chiqardi.
    const kind = `CASE ${Object.entries(steps)
      .map(
        ([name, step]) =>
          `WHEN ${ITEM_STEP_SQL[step as ItemStep]} THEN '${name}'`,
      )
      .join(
        ' ',
      )}${side === 'pack' ? ` WHEN ${DRYING_FOR_SQL.pack} THEN 'drying'` : ''} END`;
    const qb = this.itemRepo
      .createQueryBuilder('item')
      .innerJoin('item.order', 'order')
      .innerJoin('item.service', 'service')
      .select(kind, 'kind')
      .addSelect('service.washLineId', 'lineId')
      .addSelect('COUNT(*)::int', 'n')
      .addSelect(
        `(COUNT(*) FILTER (WHERE ${ITEM_STEP_SQL[steps.active as ItemStep]} AND ${IN_HAND_SQL[side]}))::int`,
        'hand',
      )
      .setParameter('handUser', user.userId)
      .where('item.companyId = :companyId', { companyId })
      .andWhere('order.fulfillmentMode = :mode', {
        mode: OrderFulfillmentMode.WORKSHOP,
      })
      .andWhere(`${kind} IS NOT NULL`)
      .groupBy(kind)
      .addGroupBy('service.washLineId');
    applyWashLines(qb, visible, user.userId, side);
    const rows = await qb.getRawMany<{
      kind: string;
      lineId: string | null;
      n: number;
      hand: number;
    }>();
    const known = new Set(lines.map((l) => l.id));
    return [...lines.map((l) => l.id), 'none'].map((id) => {
      const own = rows.filter(
        (r) => (r.lineId && known.has(r.lineId) ? r.lineId : 'none') === id,
      );
      const sum = (name: string) =>
        own
          .filter((r) => r.kind === name)
          .reduce((total, r) => total + Number(r.n), 0);
      return {
        id,
        visible: id !== 'none' && (!visible || visible.includes(id)),
        waiting: sum('waiting'),
        active: sum('active'),
        drying: sum('drying'),
        /** Shulardan so'rovchining o'zi ishlayotgani («Qo'limda»). */
        hand: own.reduce((total, r) => total + Number(r.hand), 0),
      };
    });
  }

  /** Bo'lim filtri: id yoki `none` (bo'limsiz). Noma'lum id — filtrsiz. */
  private filterByLine(
    qb: SelectQueryBuilder<any>,
    washLine: string | undefined,
    lines: { id: string }[],
  ) {
    if (washLine === 'none') {
      if (lines.length) {
        qb.andWhere(
          '(service.washLineId IS NULL OR service.washLineId NOT IN (:...lineIds))',
          { lineIds: lines.map((l) => l.id) },
        );
      }
    } else if (lines.some((l) => l.id === washLine)) {
      qb.andWhere('service.washLineId = :washLine', { washLine });
    }
  }

  async findWorkQueue(user: AuthUser, query: WorkQueueQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const { page, limit, skip } = resolvePagination(query);
    user = await queueActor(this.dataSource.manager, user, query.department);
    // Operator sexni faqat ko'radi — ish turi so'rovdan olinadi.
    const side =
      resolveWorkshopLaborSide(user.role, query.department, query.stage) ??
      (user.role === UserRole.OPERATOR ? query.department : null);
    if (!side) {
      throw new ForbiddenException(
        'Bu navbat faqat yuvuvchi, qadoqlovchi yoki menejer uchun',
      );
    }

    // "Bajarilgan" bosqichi — bajarilgan ish jurnalidan (har urinish alohida,
    // qaytganlar ham ko'rinadi).
    if (query.stage === 'done') {
      return this.findWorkHistory(user, query, side);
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
    applyWashLines(
      qb,
      await washLinesFor(this.dataSource.manager, user, side),
      user.userId,
      side,
    );
    const lines = await companyWashLines(this.dataSource.manager, companyId);
    this.filterByLine(qb, query.washLine, lines);

    if (side === 'wash') {
      const stage = query.stage ?? 'queued';
      if (stage === 'queued') {
        qb.andWhere(ITEM_STEP_SQL.wash_queue);
      } else if (stage === 'washing') {
        qb.andWhere(ITEM_STEP_SQL.washing);
      } else {
        throw new BadRequestException("Yuvish uchun noto'g'ri bosqich");
      }
    } else {
      const stage = query.stage ?? 'queue';
      // Qurimoqda vs qadoqlash navbati — bir xil washed, lekin joy/vaqt
      // bo‘yicha ajratiladi (UI tablar; taqiq emas, egasi 2026-12-17).
      if (stage === 'drying') {
        // Dazmolga boradigani — «Dazmol» sahifasida (`DRYING_FOR_SQL`).
        qb.andWhere(DRYING_FOR_SQL.pack);
      } else if (stage === 'queue') {
        qb.andWhere(ITEM_STEP_SQL.pack_queue);
      } else if (stage === 'packaging') {
        qb.andWhere(ITEM_STEP_SQL.packaging);
      } else {
        throw new BadRequestException("Qadoqlash uchun noto'g'ri bosqich");
      }
    }
    if (query.mine) {
      qb.andWhere(IN_HAND_SQL[side], { handUser: user.userId });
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

    // Kutayotgan ish — «qachongacha boshlash kerak» tartibida (`item-start.util`).
    // Qurimoqda va ish ustidagilar — avvalgidek: shoshilinch, tezkor, eng eski.
    const pace = await loadWorkshopPace(this.dataSource.manager, companyId);
    const waiting =
      query.stage === undefined ||
      query.stage === 'queued' ||
      query.stage === 'queue';
    const ranked = waiting
      ? await rankQueue(this.dataSource.manager, companyId, qb, pace)
      : null;
    let data: OrderItem[];
    let total: number;
    if (ranked) {
      const ids = ranked.ids.slice(skip, skip + limit);
      total = ranked.ids.length;
      data = ids.length
        ? await qb.andWhere('item.id IN (:...rankedIds)', { rankedIds: ids }).getMany()
        : [];
      data.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
    } else {
      applyQueueRankOrder(qb)
        .addOrderBy('item.isRewash', 'DESC')
        .addOrderBy('item.createdAt', 'ASC');
      [data, total] = await qb.skip(skip).take(limit).getManyAndCount();
    }

    const workStage =
      side === 'wash' ? (query.stage ?? 'queued') : (query.stage ?? 'queue');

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
    const worksByItem = new Map<string, OrderItemWork[]>();
    let washCounts = new Map<
      string,
      { washCount: number; rewashCount: number }
    >();
    if (data.length > 0) {
      const itemIds = data.map((i) => i.id);
      const [washerRows, packagerRows, counts, workRows] = await Promise.all([
        this.itemWasherRepo.find({
          where: { orderItemId: In(itemIds), companyId },
          relations: ['worker'],
        }),
        this.itemPackagerRepo.find({
          where: { orderItemId: In(itemIds), companyId },
          relations: ['worker'],
        }),
        this.loadWashCounts(companyId, itemIds),
        this.dataSource.manager.find(OrderItemWork, {
          where: { orderItemId: In(itemIds), companyId },
        }),
      ]);
      washCounts = counts;
      for (const row of workRows) {
        worksByItem.set(row.orderItemId, [
          ...(worksByItem.get(row.orderItemId) ?? []),
          row,
        ]);
      }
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

    /*
     * BUYURTMANING BUYUMLARI QAYSI JAVONLARDA — keyingi buyumga taklif.
     *
     * Katta buyurtma bitta javonga sig'maydi, shuning uchun BITTA joyni
     * ko'rsatish yetmaydi: qolgan javonlar ko'rinmay qolib, odam
     * buyurtmaning yarmi qayerdaligini bilmasdi. Ro'yxat TO'LIQ beriladi,
     * taklif esa OXIRGI qo'yilgan joydan — buyurtma A1 dan A2 ga
     * ko'chgan bo'lsa (A1 to'lgan) yana A1 ni taklif qilish odamni
     * to'lgan javonga qaytarish bo'lardi.
     */
    const racksByOrder = new Map<
      string,
      Array<{ itemId: string; code: string; area: string }>
    >();
    if (data.length > 0 && user.role !== UserRole.WASHER) {
      const orderIds = [...new Set(data.map((item) => item.orderId))];
      const siblings = await this.itemRepo
        .createQueryBuilder('item')
        .select([
          'item.id',
          'item.orderId',
          'item.rackNumber',
          'item.rackAreaId',
          'item.packagedAt',
        ])
        .where('item.companyId = :companyId', { companyId })
        .andWhere('item.orderId IN (:...orderIds)', { orderIds })
        .andWhere('item.rackNumber IS NOT NULL')
        // Javonga QO'YILGAN buyum bo'lsin: xabar «buyumlar shu joylarda
        // turibdi» deydi, ya'ni ular haqiqatan o'sha yerda bo'lishi kerak.
        .andWhere('item.itemStatus IN (:...placedStatuses)', {
          placedStatuses: RACK_PLACED_STATUSES,
        })
        // Eskidan yangiga: oxirgi yozuv — oxirgi qo'yilgan joy.
        .orderBy('item.packagedAt', 'ASC', 'NULLS FIRST')
        .addOrderBy('item.createdAt', 'ASC')
        .getMany();
      for (const sibling of siblings) {
        if (!sibling.rackNumber) continue;
        const list = racksByOrder.get(sibling.orderId) ?? [];
        list.push({
          itemId: sibling.id,
          code: sibling.rackNumber,
          area: sibling.rackAreaId ?? DEFAULT_AREA_ID,
        });
        racksByOrder.set(sibling.orderId, list);
      }
    }

    /*
     * BUYURTMANING BUYUMLARI QAYSI QURITISH JOYIDA — keyingi buyumga
     * taklif (javondagi bilan bir xil qoida). Faqat yuvuvchiga kerak:
     * quritish joyi yuvish yakunida so'raladi.
     */
    const dryingByOrder = new Map<
      string,
      Array<{ itemId: string; code: string; area: string }>
    >();
    if (data.length > 0 && user.role !== UserRole.PACKAGER) {
      const orderIds = [...new Set(data.map((item) => item.orderId))];
      const drying = await this.itemRepo
        .createQueryBuilder('item')
        .select([
          'item.id',
          'item.orderId',
          'item.dryingLocation',
          'item.dryingAreaId',
        ])
        .where('item.companyId = :companyId', { companyId })
        .andWhere('item.orderId IN (:...orderIds)', { orderIds })
        .andWhere('item.dryingLocation IS NOT NULL')
        // Quritishda TURGAN buyum bo'lsin — qadoqlashga olingani javonda yo'q.
        .andWhere('item.itemStatus = :dryingStatus', {
          dryingStatus: OrderLifecycleStatus.WASHED,
        })
        .orderBy('item.washedAt', 'ASC', 'NULLS FIRST')
        .addOrderBy('item.createdAt', 'ASC')
        .getMany();
      for (const sibling of drying) {
        if (!sibling.dryingLocation) continue;
        const list = dryingByOrder.get(sibling.orderId) ?? [];
        list.push({
          itemId: sibling.id,
          code: sibling.dryingLocation,
          area: sibling.dryingAreaId ?? DEFAULT_AREA_ID,
        });
        dryingByOrder.set(sibling.orderId, list);
      }
    }

    /*
     * BUYURTMA BO'YICHA SEX PROGRESSI — yuvuvchi/qadoqlovchi kartada
     * «2/5 yuvildi» ko'rinsin. Bitta sahifadagi buyurtmalar uchun
     * sibling holatlari BIR so'rovda olinadi (N+1 emas).
     */
    const progressByOrder = new Map<string, OrderItemStageProgress>();
    if (data.length > 0) {
      const orderIds = [...new Set(data.map((item) => item.orderId))];
      const [siblings, steps] = await Promise.all([
        this.itemRepo
          .createQueryBuilder('item')
          .select(['item.id', 'item.orderId', 'item.itemStatus'])
          .where('item.companyId = :companyId', { companyId })
          .andWhere('item.orderId IN (:...orderIds)', { orderIds })
          .getMany(),
        // Yuvilgan ≠ qadoqlashga tayyor: quriyotgan va dazmol kutayotgani alohida.
        this.itemRepo
          .createQueryBuilder('item')
          .select('item.order_id', 'orderId')
          .addSelect(`COUNT(*) FILTER (WHERE ${ITEM_STEP_SQL.drying})`, 'drying')
          .addSelect(
            `COUNT(*) FILTER (WHERE ${ITEM_STEP_SQL.after_work})`,
            'inWork',
          )
          .where('item.companyId = :companyId', { companyId })
          .andWhere('item.orderId IN (:...orderIds)', { orderIds })
          .andWhere('item.itemStatus = :washedStep', {
            washedStep: OrderLifecycleStatus.WASHED,
          })
          .groupBy('item.order_id')
          .getRawMany<{ orderId: string; drying: string; inWork: string }>(),
      ]);
      const stepsByOrder = new Map(steps.map((s) => [s.orderId, s]));
      const byOrder = new Map<string, typeof siblings>();
      for (const sibling of siblings) {
        const list = byOrder.get(sibling.orderId) ?? [];
        list.push(sibling);
        byOrder.set(sibling.orderId, list);
      }
      for (const [orderId, orderItems] of byOrder) {
        const step = stepsByOrder.get(orderId);
        progressByOrder.set(orderId, {
          ...buildOrderItemStageProgress(orderItems),
          drying: Number(step?.drying ?? 0),
          inWork: Number(step?.inWork ?? 0),
        });
      }
    }

    // Buyum bo'limining joy hududlari: taklif shu hudud ichida, karta
    // tanlagichi shu hudud sxemasi va rejimi bilan ishlaydi.
    const places = await this.companyFieldRules.placeSource(companyId);
    // «Tugatib, dazmolni boshlash» faqat yuvish ketayotganda kerak.
    const access =
      query.stage === 'washing' && data.length
        ? await jobAccess(this.dataSource.manager, companyId)
        : null;
    const areaView = (area: PlaceArea | null) =>
      area ? { id: area.id, name: area.name, mode: area.mode } : null;
    const inAreas = <T extends { area: string }>(
      entries: T[] | undefined,
      areas: PlaceArea[],
    ) => (entries ?? []).filter((e) => areas.some((a) => a.id === e.area));
    // Tanlovdagi hududlar: «so'ralmaydi» rejimidagisi chiqmaydi.
    const askAreas = (areas: PlaceArea[] | null) =>
      (areas ?? []).filter((a) => a.mode !== 'off');

    const result = buildPaginatedResult(
      data.map((item) => {
        const dryAreas = askAreas(places.dryingAreasOf(item.service));
        const rackAreas = askAreas(
          places.areasOfLine('rack', item.service?.washLineId),
        );
        const washers = activeByItem.get(item.id) ?? [];
        const pendingWashers = pendingByItem.get(item.id) ?? [];
        const lead = washers.find((w) => w.isLead);
        const packagers = activePackByItem.get(item.id) ?? [];
        const pendingPackagers = pendingPackByItem.get(item.id) ?? [];
        const packLead = packagers.find((w) => w.isLead);
        const required = requiredWorks(
          item.serviceId,
          item.service?.addons,
          item.order,
          item.addons,
        );
        const rows = worksByItem.get(item.id) ?? [];
        const delay = itemDelay(item, {
          pace,
          kind: item.service ? serviceGroupKey(item.service) : '',
          work: nextWork(item.itemStatus, required, rows),
          works: rows,
        });
        const timing = {
          // «Qadoqlash kutmoqda» quriganidan (yoki dazmol tugaganidan) sanaladi,
          // yuvilganidan emas: quritish vaqti kutish bo'lib ko'rinardi.
          ...buildStageTiming(
            item.itemStatus === OrderLifecycleStatus.WASHED && delay
              ? delay.since
              : resolveWorkItemStageStart(item, workStage),
          ),
          stageDurationKind: null as null,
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
          path: itemPathOf(item, required, rows, item.service?.dryingMinutes),
          nextJob:
            access && item.service
              ? nextJobView(
                  nextJobOf('after_wash', required, rows, null),
                  item.service,
                  access,
                  user.userId,
                )
              : null,
          // Quriyotgan buyum kutib turishi kerak — «uzoq» emas.
          isStuck: delay?.late ?? false,
          itemName: item.service ? serviceItemName(item.service) : '',
          itemKind: item.service ? serviceItemKind(item.service) : null,
          washLineName: washLineOf(item.service, lines)?.name ?? null,
          serviceName: item.service?.name ?? '',
          serviceId: item.serviceId,
          unitType: item.service?.unitType ?? null,
          quantity: item.quantity,
          area: item.area,
          width: item.width,
          length: item.length,
          rackNumber: item.rackNumber,
          // Shu buyurtmaning BOSHQA buyumlari turgan javonlar va taklif.
          ...buildOrderRacks(
            inAreas(racksByOrder.get(item.orderId), rackAreas),
            item.id,
          ),
          ...buildOrderSlots(
            inAreas(dryingByOrder.get(item.orderId), dryAreas),
            item.id,
            'orderDryingSlots',
            'orderDryingLocation',
          ),
          // `null` — bo'limda bu bosqichda joy so'ralmaydi. Birinchisi —
          // asosiy (eski mijozlar); ro'yxat — xodim tanlaydigan hamma joy.
          dryingArea: areaView(dryAreas[0] ?? null),
          rackArea: areaView(rackAreas[0] ?? null),
          dryingAreas: dryAreas.map(areaView),
          rackAreas: rackAreas.map(areaView),
          dryingAreaId: item.dryingAreaId ?? DEFAULT_AREA_ID,
          rackAreaId: item.rackAreaId ?? DEFAULT_AREA_ID,
          dryingLocation: item.dryingLocation,
          // Kartadagi «Quriyapti · N o'tdi · odatda M»: yuvilgan payt va
          // muzlatilgan «qurigan bo'lishi mumkin» vaqti (`null` — kutilmaydi).
          washedAt: item.washedAt ? item.washedAt.toISOString() : null,
          dryReadyAt: dryReadyAtOf(item, 0)?.toISOString() ?? null,
          // «Yuvish tugadimi?» oynasi: odatda qancha quriydi va keyin qaysi ish.
          dryingMinutes: item.service?.dryingMinutes ?? null,
          nextWorkName:
            side === 'wash'
              ? (required.find((w) => w.leg === 'after_wash')?.name ?? null)
              : null,
          // Hozirgi jismoniy joy — javon, keyin quritish, aks holda sexdagi joy.
          intakeLocation: intakePlaceOf(item, item.order),
          ...placeAreaNames(places.company, item),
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
          // O'z ishi bor buyumda narx shu yerda (`resolveEffectiveUnitPrice`).
          addons: item.addons,
          addonShift: itemAddonShift(item, item.order?.serviceAddons),
          works: itemPaidWorks(item, item.order?.serviceAddons),
          catalogUnitPrice: catalogUnitPriceField(
            item.service,
            item.order,
          ),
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
          orderItemProgress:
            progressByOrder.get(item.orderId) ??
            buildOrderItemStageProgress([item]),
          ...timing,
          ...(ranked ? { start: startView(ranked.starts.get(item.id)!) } : {}),
        };
      }),
      total,
      page,
      limit,
    );
    // Guruh sarlavhalaridagi son — butun navbatniki, ochilgan sahifaniki emas.
    return ranked ? { ...result, groups: ranked.counts } : result;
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
  async findWorkHistory(
    user: AuthUser,
    query: WorkQueueQueryDto,
    side: 'wash' | 'pack' = user.role === UserRole.WASHER ? 'wash' : 'pack',
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const { page, limit, skip } = resolvePagination(query);
    const role =
      side === 'wash' ? WorkLogRole.WASHER : WorkLogRole.PACKAGER;

    const qb = this.workLogRepo
      .createQueryBuilder('log')
      .innerJoinAndSelect('log.orderItem', 'item')
      .innerJoinAndSelect('log.worker', 'worker')
      .innerJoinAndSelect('item.order', 'order')
      .innerJoinAndSelect('order.customer', 'customer')
      .innerJoinAndSelect('item.service', 'service')
      .where('log.companyId = :companyId', { companyId })
      .andWhere('log.role = :role', { role });
    if (user.role === UserRole.WASHER || user.role === UserRole.PACKAGER) {
      qb.andWhere('log.workerId = :workerId', { workerId: user.userId });
    } else {
      // Ofis hammanikini ko'radi: jamoa ishi har xodimga alohida yoziladi,
      // ro'yxatda esa bitta qator (`workLogSessionKey` bilan bir xil seans).
      qb.andWhere(`NOT EXISTS (SELECT 1 FROM order_item_work_logs twin
        WHERE twin.order_item_id = log.order_item_id AND twin.role = log.role
          AND twin.status = log.status AND twin.id < log.id
          AND date_trunc('minute', twin.completed_at) = date_trunc('minute', log.completed_at))`);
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

    if (query.washLine) {
      this.filterByLine(
        qb,
        query.washLine,
        await companyWashLines(this.dataSource.manager, companyId),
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
    const areaNames = await loadPlaceAreaNames(
      this.dataSource.manager,
      companyId,
    );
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
          itemName: item.service ? serviceItemName(item.service) : '',
          itemKind: item.service ? serviceItemKind(item.service) : null,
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
          intakeLocation: intakePlaceOf(item, item.order),
          ...areaNames(item),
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
          // O'z ishi bor buyumda narx shu yerda (`resolveEffectiveUnitPrice`).
          addons: item.addons,
          addonShift: itemAddonShift(item, item.order?.serviceAddons),
          works: itemPaidWorks(item, item.order?.serviceAddons),
          catalogUnitPrice: catalogUnitPriceField(
            item.service,
            item.order,
          ),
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

  /**
   * Boshqa haydovchilardagi bugungi ochiq buyurtmalar — haydovchiga korxona
   * hajmini ko'rsatadi. Faqat SON: mijoz va pul ma'lumoti berilmaydi.
   */
  private async otherDriversToday(companyId: string, driverId: string): Promise<number> {
    const dayEnd = resolveDateRange({ period: DateRangePeriod.TODAY })!.to;
    const rows: { n: string }[] = await this.dataSource.query(
      `SELECT COUNT(*) AS n FROM orders
        WHERE company_id = $1 AND fulfillment_mode::text = $3
          AND ((pickup_mode::text = $4 AND status::text IN ($5, $6)
                AND driver_id IS NOT NULL AND driver_id <> $2
                AND (pickup_scheduled_at IS NULL OR pickup_scheduled_at <= $9))
            OR (delivery_mode::text = $4 AND status::text IN ($7, $8)
                AND delivery_driver_id IS NOT NULL AND delivery_driver_id <> $2
                AND (delivery_scheduled_at IS NULL OR delivery_scheduled_at <= $9)))`,
      [
        companyId,
        driverId,
        OrderFulfillmentMode.WORKSHOP,
        OrderLogisticsMode.DRIVER,
        OrderLifecycleStatus.PENDING,
        OrderLifecycleStatus.IN_TRANSIT,
        OrderLifecycleStatus.READY_FOR_DELIVERY,
        OrderLifecycleStatus.OUT_FOR_DELIVERY,
        dayEnd,
      ],
    );
    return Number(rows[0]?.n ?? 0);
  }

  async getTasksSummary(
    user: AuthUser,
    department?: 'wash' | 'pack',
  ) {
    const companyId = this.tenantService.requireCompanyId();
    // Bugungi throughput uchun kun boshi (biznes vaqt mintaqasi).
    const todayStart = resolveDateRange({
      period: DateRangePeriod.TODAY,
    })!.from;

    if (user.role === UserRole.DRIVER) {
      const otherDriversToday = await this.otherDriversToday(companyId, user.userId);
      return Promise.all([
        this.support.findActiveStop(this.dataSource.manager, companyId, user.userId),
        this.countDriverTasks(user.userId, 'pickup', 'pool'),
        this.countDriverTasks(user.userId, 'pickup', 'assigned'),
        this.countDriverTasks(user.userId, 'pickup', 'en_route'),
        this.countDriverTasks(user.userId, 'pickup', 'in_van'),
        this.countDriverTasks(user.userId, 'pickup', 'picked_up'),
        this.countDriverTasks(user.userId, 'delivery', 'pool'),
        this.countDriverTasks(user.userId, 'delivery', 'assigned'),
        this.countDriverTasks(user.userId, 'delivery', 'in_van'),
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
          activeStop,
          pickupPool,
          pickupAssigned,
          pickupEnRoute,
          pickupInVan,
          pickedUp,
          deliveryPool,
          deliveryAssigned,
          deliveryInVan,
          deliveryEnRoute,
          delivered,
          deliveredToday,
          pendingHandover,
        ]) => ({
          /*
           * Menyu belgisi — OCHIQ tablar yig'indisi, alohida so'rov EMAS.
           * Ilgari alohida so'rov olib kelish/yetkazish USULINI tekshirmasdi
           * va «mijozning o'zi olib keladi / olib ketadi» buyurtmalarni ham
           * sanardi: belgida 19, tablarda 17 turardi. Endi ikkalasi bitta
           * filtrdan (`applyDriverTasksPhaseFilter`).
           */
          pickupTasks: pickupPool + pickupAssigned + pickupEnRoute + pickupInVan,
          pickupDoneTasks: pickedUp,
          // Hozir yo'lda turgan manzil — boshqa kartada «Yo'ldaman» o'rniga
          // «Avval #N ni yetkazing» (`assertNoOtherActiveStop` bilan bir so'rov).
          activeStop,
          deliveryTasks:
            deliveryPool + deliveryAssigned + deliveryInVan + deliveryEnRoute,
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
              in_van: deliveryInVan,
              en_route: deliveryEnRoute,
              delivered,
            },
          },
          otherDriversToday,
        }),
      );
    }

    user = await queueActor(this.dataSource.manager, user, department);
    const laborSide = resolveWorkshopLaborSide(
      user.role,
      department ?? null,
      null,
    );
    // Son ro'yxat bilan bir xil bo'lsin — filtr `findWorkQueue` dagidek.
    const washLines = laborSide
      ? await washLinesFor(this.dataSource.manager, user, laborSide)
      : null;
    const inMyLines = (qb: SelectQueryBuilder<OrderItem>) => {
      if (laborSide) applyWashLines(qb, washLines, user.userId, laborSide);
      return qb;
    };

    if (user.role === UserRole.WASHER || laborSide === 'wash') {
      return Promise.all([
        inMyLines(
          this.itemRepo
            .createQueryBuilder('item')
            .innerJoin('item.order', 'order')
            .where('item.companyId = :companyId', { companyId })
            .andWhere(ITEM_STEP_SQL.wash_queue)
            .andWhere('order.fulfillmentMode = :mode', {
              mode: OrderFulfillmentMode.WORKSHOP,
            }),
        ).getCount(),
        inMyLines(
          this.itemRepo
            .createQueryBuilder('item')
            .innerJoin('item.order', 'order')
            .where('item.companyId = :companyId', { companyId })
            .andWhere(ITEM_STEP_SQL.washing)
            .andWhere('order.fulfillmentMode = :mode', {
              mode: OrderFulfillmentMode.WORKSHOP,
            }),
        ).getCount(),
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
        this.orderRepo.count({
          where: {
            companyId,
            onSiteWasherId: user.userId,
            fulfillmentMode: OrderFulfillmentMode.ON_SITE,
            status: OrderLifecycleStatus.COMPLETED,
            completedAt: MoreThanOrEqual(todayStart),
          },
        }),
      ]).then(([pool, assigned, enRoute, working, done, pendingHandover, doneToday]) => ({
        doneToday,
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

    if (user.role === UserRole.PACKAGER || laborSide === 'pack') {
      // Navbat soni `stage=queue` bilan bir xil: quriyotganlar `dryingItems`.
      const queueQb = this.itemRepo
        .createQueryBuilder('item')
        .innerJoin('item.order', 'order')
        .where('item.companyId = :companyId', { companyId })
        .andWhere(ITEM_STEP_SQL.pack_queue)
        .andWhere('order.fulfillmentMode = :mode', {
          mode: OrderFulfillmentMode.WORKSHOP,
        });
      inMyLines(queueQb);
      const dryingQb = this.itemRepo
        .createQueryBuilder('item')
        .innerJoin('item.order', 'order')
        .where('item.companyId = :companyId', { companyId })
        .andWhere(DRYING_FOR_SQL.pack)
        .andWhere('order.fulfillmentMode = :mode', {
          mode: OrderFulfillmentMode.WORKSHOP,
        });
      inMyLines(dryingQb);
      return Promise.all([
        queueQb.getCount(),
        dryingQb.getCount(),
        inMyLines(
          this.itemRepo
            .createQueryBuilder('item')
            .innerJoin('item.order', 'order')
            .where('item.companyId = :companyId', { companyId })
            .andWhere(ITEM_STEP_SQL.packaging)
            .andWhere('order.fulfillmentMode = :mode', {
              mode: OrderFulfillmentMode.WORKSHOP,
            }),
        ).getCount(),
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
      ]).then(([queueItems, dryingItems, packagingItems, doneItems, doneToday]) => ({
        pickupTasks: 0,
        pickupDoneTasks: 0,
        deliveryTasks: 0,
        queueItems,
        dryingItems,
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
    const normalized = ref.trim().replace(/^[#№]\s*/, '');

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
      // Kechilgan summa ham qoldiq emas — ilgari AI uni qarz deb aytardi.
      Number(order.totalAmount) -
        Number(order.paidAmount) -
        Number(order.waivedAmount ?? 0),
    );

    const delay = this.buildAssistantDelayContext(
      order,
      await this.statusEnteredAt(companyId, order),
    );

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
      waivedAmount: Number(order.waivedAmount ?? 0).toFixed(2),
      remainingAmount: remaining.toFixed(2),
      itemCount: order.items?.length ?? 0,
      driverName: order.driver?.fullName ?? null,
      deliveryDriverName: order.deliveryDriver?.fullName ?? null,
      createdAt: order.createdAt?.toISOString?.() ?? order.createdAt,
      promisedAt: order.promisedAt ?? null,
      readyAt: order.readyAt ?? null,
      onSiteScheduledAt: order.onSiteScheduledAt ?? null,
      // Ilgari yo'q edi: AI olib ketish vaqtini hech qachon ko'rmasdi.
      pickupScheduledAt: order.pickupScheduledAt ?? null,
      pickupWindowEnd: order.pickupWindowEnd ?? null,
      pickupWindowKind: order.pickupWindowKind ?? null,
      pickedUpAt: order.pickedUpAt?.toISOString?.() ?? order.pickedUpAt,
      deliveredAt: order.deliveredAt?.toISOString?.() ?? order.deliveredAt,
      completedAt: order.completedAt?.toISOString?.() ?? order.completedAt,
      deliveryScheduledAt:
        order.deliveryScheduledAt?.toISOString?.() ?? order.deliveryScheduledAt,
      deliveryWindowEnd:
        order.deliveryWindowEnd?.toISOString?.() ?? order.deliveryWindowEnd,
      deliveryWindowKind: order.deliveryWindowKind,
      cancelledAt: order.cancelledAt?.toISOString?.() ?? order.cancelledAt,
      cancelReason: order.cancelReason,
      ...delay,
    };
  }

  /** Ochiq (yopilmagan) buyurtmalar xulosasi — AI yordamchi uchun. */

  /** Ochiq (yopilmagan) buyurtmalar xulosasi — AI yordamchi uchun. */
  async getPendingOrdersSummary() {
    const companyId = this.tenantService.requireCompanyId();
    // Ro'yxatdagi «ochiq» filtri bilan BIR qoida: yopilmagan hammasi. Ilgari
    // holatlar qo'lda sanalgan edi va «qadoqlanmoqda», «tsexga qabul kutmoqda»,
    // ombor tushib qolgan: AI 13 ta o'rniga 11 ta derdi (2026-12-25).
    const closed = CLOSED_ORDER_STATUSES;
    const deliveryOpen = [
      OrderLifecycleStatus.READY_FOR_DELIVERY,
      OrderLifecycleStatus.OUT_FOR_DELIVERY,
    ];

    const [statusRows, totalOpen, lateDelivery, staleOver7Days, expressOpen, money, overdue] =
      await Promise.all([
        this.orderRepo
          .createQueryBuilder('o')
          .select('o.status', 'status')
          .addSelect('COUNT(*)', 'count')
          .where('o.company_id = :companyId', { companyId })
          .andWhere('o.status NOT IN (:...closed)', { closed })
          .groupBy('o.status')
          .getRawMany<{ status: string; count: string }>(),
        this.orderRepo
          .createQueryBuilder('o')
          .where('o.company_id = :companyId', { companyId })
          .andWhere('o.status NOT IN (:...closed)', { closed })
          .getCount(),
        this.orderRepo
          .createQueryBuilder('o')
          .where('o.company_id = :companyId', { companyId })
          .andWhere('o.status IN (:...deliveryOpen)', { deliveryOpen })
          .andWhere('o.delivery_scheduled_at IS NOT NULL')
          // Oraliq OXIRI o'tgandagina kechikkan — «kun davomida» ertalab emas.
          .andWhere(
            `${windowDeadlineSql('o.delivery_scheduled_at', 'o.delivery_window_end')} < NOW()`,
          )
          .getCount(),
        this.orderRepo
          .createQueryBuilder('o')
          .where('o.company_id = :companyId', { companyId })
          .andWhere('o.status NOT IN (:...closed)', { closed })
          .andWhere("o.created_at < NOW() - INTERVAL '7 days'")
          .getCount(),
        this.orderRepo
          .createQueryBuilder('o')
          .where('o.company_id = :companyId', { companyId })
          .andWhere('o.status NOT IN (:...closed)', { closed })
          .andWhere("o.is_urgent OR o.order_type = 'express'")
          .getCount(),
        this.orderRepo
          .createQueryBuilder('o')
          .select(
            'COALESCE(SUM(GREATEST(o.total_amount - o.paid_amount - o.waived_amount, 0)), 0)',
            'due',
          )
          .addSelect('COUNT(*) FILTER (WHERE o.total_amount <= 0)', 'unpriced')
          .where('o.company_id = :companyId', { companyId })
          .andWhere('o.status NOT IN (:...closed)', { closed })
          .getRawOne<{ due: string; unpriced: string }>(),
        this.orderRepo
          .createQueryBuilder('o')
          .where('o.company_id = :companyId', { companyId })
          .andWhere('o.status NOT IN (:...closed)', { closed })
          .andWhere(`(${this.effectiveDeadlineSql('o')}) < NOW()`)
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
      overdue,
      expressOpen,
      /** Ochiq buyurtmalarda hali to'lanmagan pul (qarz EMAS). */
      unpaidAmount: Number(money?.due ?? 0).toFixed(2),
      /** Summasi hali hisoblanmagan ochiq buyurtmalar. */
      unpriced: Number(money?.unpriced ?? 0),
    };
  }

  /** Buyurtma kechikish konteksti (AI tahlil uchun). */

  /** Buyurtma HOZIRGI holatiga qachon o'tgan (jurnaldan); yozuv bo'lmasa null. */
  private async statusEnteredAt(
    companyId: string,
    order: Order,
  ): Promise<Date | null> {
    const rows: { at: Date }[] = await this.dataSource.query(
      `SELECT created_at AS at FROM order_activity_logs
        WHERE company_id = $1 AND order_id = $2
          AND activity_type = 'order_status_changed'
          AND to_status::text = $3
          AND from_status::text IS DISTINCT FROM to_status::text
        ORDER BY created_at DESC LIMIT 1`,
      [companyId, order.id, order.status],
    );
    return rows[0] ? new Date(rows[0].at) : null;
  }

  /** Buyurtma kechikish konteksti (AI tahlil uchun). */
  buildAssistantDelayContext(order: Order, enteredAt: Date | null = null) {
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
        hints.push('Tsex navbatida — yuvishni kutmoqda.');
        break;
      case OrderLifecycleStatus.WASHING:
        stageStart = order.pickedUpAt ?? order.createdAt;
        hints.push('Yuvilmoqda.');
        break;
      case OrderLifecycleStatus.PACKAGED:
      case OrderLifecycleStatus.READY_FOR_DELIVERY:
        stageStart = order.readyAt ?? order.pickedUpAt ?? order.createdAt;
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
    const deliveryDeadline = windowDeadline(orderWindow(order, 'delivery'));
    const isDeliveryLate = Boolean(
      deliveryDeadline &&
      !order.deliveredAt &&
      deliveryDeadline.getTime() < now &&
      [
        OrderLifecycleStatus.READY_FOR_DELIVERY,
        OrderLifecycleStatus.OUT_FOR_DELIVERY,
      ].includes(status),
    );
    if (isDeliveryLate) {
      hints.push('Rejalashtirilgan yetkazish vaqti o‘tib ketgan.');
    }

    // Jurnaldagi vaqt aniq; ustunlardan taxmin faqat yozuvsiz buyurtmaga.
    // Taxmin tsexdagi buyurtmani olib kelingan kundan sanardi: qabulni 3 kun
    // kutgan buyurtmaga AI «navbatda 12 kun» der edi (aslida 9 kun).
    if (
      enteredAt &&
      status !== OrderLifecycleStatus.COMPLETED &&
      status !== OrderLifecycleStatus.CANCELLED
    ) {
      stageStart = enteredAt;
    }
    const stageElapsedMinutes = stageStart
      ? elapsedMinutesSince(stageStart)
      : null;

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
  async findOne(id: string) {
    const order = await this.support.findOne(id);
    const buildClickUrl = await this.clickPaymentUrlBuilder();
    const payments = order.payments ?? [];
    // Kelib chiqishi: buyurtma botdagi so'rovdan ochilganmi. Ma'lumot
    // so'rovda turadi (`order_id`) — izohga yozilmaydi.
    const fromRequest = await this.dataSource.manager.findOne(
      CustomerOrderRequest,
      {
        where: { orderId: order.id, companyId: order.companyId },
        select: ['id', 'createdAt', 'source'],
      },
    );
    const areaNames = await loadPlaceAreaNames(
      this.dataSource.manager,
      order.companyId,
    );
    for (const item of order.items ?? []) {
      Object.assign(item, areaNames(item), {
        // «Bosqichlar bo'yicha vaqt»: dazmol kutish qadoqlash navbati emas.
        afterWorkCount: afterWorkCountOf(item, order),
      });
    }
    return Object.assign(order, {
      fromOrderRequest: fromRequest
        ? {
            id: fromRequest.id,
            createdAt: fromRequest.createdAt,
            source: fromRequest.source,
          }
        : null,
      pendingOnlineAdvance: this.mapPendingOnlineAdvance(
        payments,
        order.id,
        buildClickUrl,
      ),
      pendingOnlinePayment: this.mapPendingOnlinePayment(
        payments,
        order.id,
        buildClickUrl,
      ),
    });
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
   * OMBOR SAHIFASINING DOIRASI — ro'yxat ham, SONLAR ham shu yerdan.
   *
   * «Omborda» degani holat emas, JISMONIY holat: buyum javonga qo'yilgan
   * (`stored_at`) va hali sexdan berilmagan (`workshop_released_at`).
   * Yetkazish rejalashtirilganda holat `ready_for_delivery` ga o'tadi,
   * lekin gilam javonda qoladi — uni sexdan beruvchi keyinroq olib
   * chiqadi. Faqat holatga qarasak buyurtma ombordan darrov yo'qolardi.
   *
   * Belgi `warehouse_location` EMAS, `stored_at`: joy maydoni korxona
   * sozlamasida o'chirilgan bo'lishi mumkin va o'shanda joy bo'sh
   * bo'ladi-yu, buyum baribir javonda turadi.
   *
   * Qoida BITTA joyda: ro'yxat va sonlar ajralib qolsa, ekranda «0» turadi-yu
   * ro'yxatda yozuv chiqadi (yoki teskarisi).
   */
  applyWarehouseScope(
    qb: SelectQueryBuilder<Order>,
    statuses: OrderLifecycleStatus[],
  ) {
    qb.andWhere(
      new Brackets((sub) => {
        sub.where('order.status IN (:...whStatuses)', {
          whStatuses: statuses,
        });
        if (statuses.includes(OrderLifecycleStatus.IN_STORAGE)) {
          sub.orWhere(
            new Brackets((stored) => {
              stored
                .where('order.storedAt IS NOT NULL')
                .andWhere('order.workshopReleasedAt IS NULL')
                // Yopilgan buyurtma javonda turmaydi. Eski yozuvlarda
                // ombor izlari tozalanmay qolgan bo'lishi mumkin —
                // ular ro'yxatni ifloslantirmasin.
                .andWhere('order.status NOT IN (:...whClosed)', {
                  whClosed: [
                    OrderLifecycleStatus.COMPLETED,
                    OrderLifecycleStatus.CANCELLED,
                  ],
                });
            }),
          );
        }
      }),
    );
    return qb;
  }

  /**
   * Muddat (deadline) ustuni bo'yicha urgency filtri — overdue/today/upcoming.
   * `column` — masalan 'order.expectedRetrievalAt' yoki `effectiveDeadlineSql()`.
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

  /**
   * Amaldagi muddat — urgency filtri/sort uchun. `effectiveDeadline`
   * (`deadline-urgency.util.ts`) ning SQL aksi, qoida o'sha yerda.
   *
   * Joyida yuvishda `promised_at` — TASHRIF vaqti, faqat yuvuvchi yetib
   * kelguncha (keyin ish davom etayotgan buyurtma «kechikkan» to'lib
   * turardi). Sexda tayyor buyurtmada (`ready_at`) tayyor bo'lish muddati
   * bajarilgan — faqat yetkazish oralig'ining OXIRI qoladi. `LEAST` NULL ni
   * tashlab yuboradi — ikkalasidan mavjudi.
   */
  effectiveDeadlineSql(alias = 'order'): string {
    const delivery = windowDeadlineSqlFor(alias, 'delivery');
    return `CASE
      WHEN ${alias}.fulfillment_mode = 'on_site'
        THEN CASE WHEN ${alias}.picked_up_at IS NULL
                  THEN ${alias}.promised_at END
      WHEN ${alias}.ready_at IS NOT NULL THEN ${delivery}
      ELSE LEAST(${delivery}, ${alias}.promised_at)
    END`;
  }

  /**
   * Ombordan olib berishning AMALDAGI sanasi — reja yoki taxmin.
   *
   * `expected_retrieval_at` — omborga qo'yishda kiritilgan TAXMIN,
   * `delivery_scheduled_at` — mijoz bilan kelishilgan ANIQ vaqt. Reja
   * paydo bo'lganda taxmin o'chirilmaydi (kiritilgan qaror tarixda
   * qolsin), shuning uchun filtr, sonlar va tartib eskirgan taxminga
   * qarab qolardi: 10-sentabrga rejalashtirilgan buyurtma «kelasi hafta»
   * chipida turardi. Frontend oynasi — `utils/warehouse-retrieval.ts`.
   */
  effectiveRetrievalSql(alias = 'order'): string {
    return `COALESCE(${alias}.delivery_scheduled_at, ${alias}.expected_retrieval_at)`;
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

  /** Olib berish muddati bo'yicha filtr — reja yoki taxmin. */
  applyWarehouseUrgency(
    qb: SelectQueryBuilder<Order>,
    urgency: WarehouseQueryDto['urgency'],
  ) {
    this.applyUrgencyFilter(qb, urgency, this.effectiveRetrievalSql('order'));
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
      user.role === UserRole.MANAGER ||
      user.role === UserRole.OPERATOR ||
      (await this.companyPermissions.can(
        companyId,
        user.userId,
        user.role,
        COMPANY_ACTIONS.WAREHOUSE_DISPATCH,
      ));
    const canQueues = [
      UserRole.COMPANY_ADMIN,
      UserRole.MANAGER,
      UserRole.OPERATOR,
      UserRole.PACKAGER,
    ].includes(user.role);
    const canBoards = [
      UserRole.COMPANY_ADMIN,
      UserRole.MANAGER,
      UserRole.OPERATOR,
    ].includes(user.role);
    // Yo'qotish ishlari — sozlanadigan amal ostida. Ruxsati yo'q odamga
    // son ham qaytarilmaydi: bosilganda yopiq sahifa ochilardi.
    const canLosses = await this.companyPermissions.can(
      companyId,
      user.userId,
      user.role,
      COMPANY_ACTIONS.LOSS_RESOLVE,
    );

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
      returned,
      failedVisits,
      ready,
      warehouse,
      readyUrgency,
      warehouseUrgency,
      lossCounts,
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
            .andWhere(NEW_INTAKE_SQL, {
              newReason: OrderIntakeReason.PICKUP,
            })
            .getCount()
        : undefined,
      canIntake
        ? (() => {
            const qb = this.orderRepo
              .createQueryBuilder('order')
              .where('order.companyId = :companyId', { companyId })
              .andWhere('order.status = :status', {
                status: OrderLifecycleStatus.PENDING_INTAKE,
              });
            this.applyIntakeIntentFilter(qb, 'came_back');
            return qb.getCount();
          })()
        : undefined,
      canBoards
        ? this.orderRepo
            .createQueryBuilder('order')
            .where('order.companyId = :companyId', { companyId })
            .andWhere('order.visitFailedAt IS NOT NULL')
            .andWhere('order.status NOT IN (:...failedClosed)', {
              failedClosed: closedStatuses,
            })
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
      // Badge — YOPILMAGAN ishlar soni; muddati o'tgani esa uni qizil
      // qiladi (ombor bilan bir xil naqsh).
      canLosses
        ? this.dataSource
            .getRepository(OrderItemLossCase)
            .createQueryBuilder('c')
            .select(
              `COUNT(*) FILTER (WHERE c.status <> '${LossCaseStatus.RESOLVED}')`,
              'open',
            )
            .addSelect(
              `COUNT(*) FILTER (WHERE c.status <> '${LossCaseStatus.RESOLVED}'
                 AND c.due_at IS NOT NULL AND c.due_at < now())`,
              'overdue',
            )
            .where('c.company_id = :companyId', { companyId })
            .getRawOne<{ open: string; overdue: string }>()
        : undefined,
    ]);

    return {
      urgent,
      open,
      express,
      overdue: overdueCounts.overdue,
      intake,
      returned,
      failedVisits,
      ready,
      readyOverdue: readyUrgency?.overdue,
      warehouse,
      warehouseOverdue: warehouseUrgency?.overdue,
      losses: lossCounts ? Number(lossCounts.open) : undefined,
      lossesOverdue: lossCounts ? Number(lossCounts.overdue) : undefined,
    };
  }

  /** Ombor sahifasi: operator/admin doim, qolganlari sozlamadan. */

  /** Ombor sahifasi: operator/admin doim, qolganlari sozlamadan. */
  async assertWarehouseAccess(user: AuthUser): Promise<void> {
    if (
      user.role === UserRole.COMPANY_ADMIN ||
      user.role === UserRole.MANAGER ||
      user.role === UserRole.OPERATOR
    ) {
      return;
    }
    const allowed = await this.companyPermissions.can(
      this.tenantService.requireCompanyId(),
      user.userId,
      user.role,
      COMPANY_ACTIONS.WAREHOUSE_DISPATCH,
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

    // Ombor sahifasida IKKI xil ish bor va ular aralashmasligi kerak:
    // «omborga qo'yish» (hali javonga qo'yilmagan) — bajariladigan navbat,
    // «omborda» — turgan zaxira. Bo'lim sonlari holat filtridan MUSTAQIL
    // hisoblanadi, aks holda tanlangan bo'limning soni ikkinchisini ham
    // o'zgartirib yuborardi.
    /** Bo'lim soni — ro'yxat bilan AYNAN bir xil doirada. */
    const countStage = (stage: OrderLifecycleStatus) =>
      this.applyWarehouseScope(
        this.orderRepo
          .createQueryBuilder('order')
          .where('order.companyId = :companyId', { companyId }),
        [stage],
      ).getCount();

    const [urgency, pendingStorage, inStorage] = await Promise.all([
      // Muddat sonlari — TANLANGAN bo'lim ichida, o'sha doirada.
      this.computeUrgencyCounts(
        () =>
          this.applyWarehouseScope(
            this.orderRepo
              .createQueryBuilder('order')
              .where('order.companyId = :companyId', { companyId }),
            statuses,
          ),
        this.effectiveRetrievalSql('order'),
      ),
      countStage(OrderLifecycleStatus.PENDING_STORAGE),
      countStage(OrderLifecycleStatus.IN_STORAGE),
    ]);

    return { ...urgency, pendingStorage, inStorage };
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
      .leftJoinAndSelect('order.deliveryDriver', 'deliveryDriver')
      .leftJoinAndSelect('order.items', 'items')
      .leftJoinAndSelect('items.service', 'service')
      .where('order.companyId = :companyId', { companyId });

    this.applyWarehouseScope(qb, statuses);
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

    /*
     * Tartib AMALDAGI sana bo'yicha: kelishilgan yetkazish taxmindan
     * ustun. TypeORM join + skip/take da orderBy ichidagi COALESCE ni
     * alias deb o'qiydi, shuning uchun ifoda addSelect aliasiga chiqadi
     * (`applyQueueDeadlineOrder` bilan bir xil naqsh).
     */
    qb.addSelect(this.effectiveRetrievalSql('order'), 'retrieval_sort')
      .orderBy('retrieval_sort', 'ASC', 'NULLS LAST')
      .addOrderBy('order.storedAt', 'ASC', 'NULLS LAST')
      .addOrderBy('order.createdAt', 'ASC')
      .skip(skip)
      .take(limit);

    const areaNames = await loadPlaceAreaNames(
      this.dataSource.manager,
      companyId,
    );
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
          readyAt: order.readyAt,
          totalAmount: order.totalAmount,
          servicePriceOverrides: order.servicePriceOverrides ?? null,
          customer: this.taskCustomerLocation(order, { slim: true }),
          items: (order.items ?? []).map((item) => ({
            id: item.id,
            shortId: item.shortId,
            serviceId: item.serviceId,
            itemStatus: item.itemStatus,
            serviceName: item.service?.name ?? '',
            unitType: item.service?.unitType ?? null,
            servicePricePerUnit: catalogUnitPriceField(
              item.service,
              order,
            ),
            unitPrice: item.unitPrice,
            // O'z ishi bor buyumda narx shu yerda (`resolveEffectiveUnitPrice`).
            addons: item.addons,
            addonShift: itemAddonShift(item, order.serviceAddons),
            works: itemPaidWorks(item, order.serviceAddons),
            quantity: item.quantity,
            area: item.area,
            width: item.width,
            length: item.length,
            rackNumber: item.rackNumber,
            dryingLocation: item.dryingLocation,
            intakeLocation: intakePlaceOf(item, order),
            ...areaNames(item),
            // Chiqib ketgan buyumda «nima bo'ldi» — bosqich va sabab.
            ...terminalItemFields(item),
          })),
          itemCount: order.items?.length ?? 0,
          warehouseLocation: order.warehouseLocation,
          // Buyum ombordan chiqib qaytgan bo'lsa — oldingi joyi.
          // Ombor xodimiga «oldingi joyga qaytaramizmi?» deb taklif etiladi.
          previousWarehouseLocation: order.previousWarehouseLocation,
          storageReason: order.storageReason,
          storedAt: order.storedAt,
          expectedRetrievalAt: order.expectedRetrievalAt,
          /*
           * Yetkazish rejasi buyum ombordan chiqqanini BILDIRMAYDI — gilam
           * javonda, uni sexdan beruvchi keyinroq olib chiqadi. Lekin
           * kelishilgan vaqt kartada ko'rinishi shart: aks holda ekranda
           * eskirgan taxmin turib, ombor xodimi buyumni kech tayyorlardi.
           */
          deliveryScheduledAt: order.deliveryScheduledAt,
          deliveryWindowEnd: order.deliveryWindowEnd,
          deliveryWindowKind: order.deliveryWindowKind,
          // Yaratishdagi «shu haydovchi» / oldindan tanlov — rejalashtirish
          // oynasida oldindan to'ldiriladi (faqat ism yetarli emas).
          deliveryDriverId: order.deliveryDriverId,
          deliveryDriverName: order.deliveryDriver?.fullName ?? null,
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
      // Mijozga chiqib qaytganlar — alohida sahifa («Qaytgan buyurtmalar»).
      count: pickup + customer,
      cameBack: rework + returned,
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
    if (intent === 'came_back') {
      qb.andWhere('order.intakeReason IN (:...cameBack)', {
        cameBack: [OrderIntakeReason.REWORK, OrderIntakeReason.NOT_ACCEPTED],
      });
    } else if (intent === 'pickup') {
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
    } else if (query.intent === 'inbound') {
      // Sexga qabul: birinchi marta kelganlar.
      qb.andWhere(
        `(order.status = :pendingIntake OR (order.status = :customerPending AND order.pickupMode = :customerPickup AND order.fulfillmentMode = :workshopMode))`,
        {
          pendingIntake: OrderLifecycleStatus.PENDING_INTAKE,
          customerPending: OrderLifecycleStatus.PENDING,
          customerPickup: OrderLogisticsMode.CUSTOMER,
          workshopMode: OrderFulfillmentMode.WORKSHOP,
        },
      );
      qb.andWhere(NEW_INTAKE_SQL, {
        newReason: OrderIntakeReason.PICKUP,
      });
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

    return qb.getManyAndCount().then(async ([data, total]) => {
      const buildClickUrl = await this.clickPaymentUrlBuilder();
      const lines = await companyWashLines(this.dataSource.manager, companyId);
      const places = await this.companyFieldRules.placeSource(companyId);
      return buildPaginatedResult(
        data.map((order) =>
          this.mapIntakeOrder(order, user.userId, buildClickUrl, lines, (id) =>
            places.areaOfLine('intake', id),
          ),
        ),
        total,
        page,
        limit,
      );
    });
  }

  mapIntakeOrder(
    order: Order,
    userId?: string,
    buildClickUrl?: (
      paymentId: string,
      amount: string | number,
      orderId: string,
    ) => string | null,
    lines: { id: string; name: string }[] = [],
    intakeAreaOf?: (lineId: string | null | undefined) => PlaceArea | null,
  ) {
    const payments = order.payments ?? [];
    const pendingAdvancePay = findManualPendingAdvance(payments, userId);
    const pendingOnline = buildClickUrl
      ? this.mapPendingOnlineAdvance(payments, order.id, buildClickUrl)
      : null;
    const pendingOnlinePayment = buildClickUrl
      ? this.mapPendingOnlinePayment(payments, order.id, buildClickUrl)
      : null;
    return {
      id: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      orderType: order.orderType,
      isUrgent: order.isUrgent,
      urgentReason: order.urgentReason,
      promisedAt: order.promisedAt,
      readyAt: order.readyAt,
      pickupMode: order.pickupMode,
      // O'zi olib ketadigan mijozga uydagi ish («Ilish») taklif qilinmaydi.
      deliveryMode: order.deliveryMode,
      intakeReason: order.intakeReason,
      intakeDisposition: order.intakeDisposition,
      // Buyum qayerdan chiqqan edi — qabulda «qayerga qaytaramiz?» shu
      // bilan hal bo'ladi (ombordan bo'lsa o'sha joy taklif qilinadi).
      previousWarehouseLocation: order.previousWarehouseLocation,
      returnHandedAt: order.returnHandedAt,
      customer: this.taskCustomerLocation(order, { slim: true }),
      driverName: order.driver?.fullName ?? null,
      servicePriceOverrides: order.servicePriceOverrides ?? null,
      expectedItems: order.expectedItems,
      // Buyum kartasi va oynasi haydovchidagidek: kelishilgan ishlar shundan.
      serviceAddons: withAlwaysWorks(order),
      addonsAgreed: order.serviceAddons != null,
      totalAmount: order.totalAmount,
      paidAmount: order.paidAmount,
      waivedAmount: order.waivedAmount,
      addonPricing: order.addonPricing,
      addonsAmount: order.addonsAmount,
      discountType: order.discountType,
      discountPercent: order.discountPercent,
      discountValue: order.discountValue,
      hasAdvance: hasSettledAdvance(payments),
      advanceTotal: sumSettledAdvanceTotal(payments),
      ...(() => {
        const by = sumSettledPaidByMethod(payments);
        return {
          paidCashAmount: by.cash,
          paidClickAmount: by.click,
        };
      })(),
      pendingAdvance: pendingAdvancePay
        ? {
            id: pendingAdvancePay.id,
            amount: String(pendingAdvancePay.amount),
            paymentMethod: pendingAdvancePay.paymentMethod,
            receiptUrl: pendingAdvancePay.receiptUrl ?? null,
            placeId: pendingAdvancePay.placeId ?? null,
          }
        : null,
      pendingOnlineAdvance: pendingOnline,
      pendingOnlinePayment,
      items: (order.items ?? []).map((item) => ({
        id: item.id,
        shortId: item.shortId,
        serviceId: item.serviceId,
        itemStatus: item.itemStatus,
        serviceName: item.service?.name ?? '',
        // Qabul qiluvchi buyumni qaysi bo'limga eltishini ko'rsin.
        washLineId: washLineOf(item.service, lines)?.id ?? null,
        washLineName: washLineOf(item.service, lines)?.name ?? null,
        // Qabul hududi: joy shu bo'yicha so'raladi (`null` — so'ralmaydi).
        intakeArea: (() => {
          if (!intakeAreaOf) return undefined;
          const a = intakeAreaOf(item.service?.washLineId);
          return a ? { id: a.id, name: a.name, mode: a.mode } : null;
        })(),
        unitType: item.service?.unitType ?? null,
        servicePricePerUnit: catalogUnitPriceField(
              item.service,
              order,
            ),
        unitPrice: item.unitPrice,
        // O'z ishi bor buyumda narx shu yerda (`resolveEffectiveUnitPrice`).
        addons: item.addons,
        addonShift: itemAddonShift(item, order.serviceAddons),
        works: itemPaidWorks(item, order.serviceAddons),
        quantity: item.quantity,
        area: item.area,
        width: item.width,
        length: item.length,
        isRewash: item.isRewash,
        // Oldingi qadoqlash javoni — qaytgan buyumda «shu joyga qo'yish»
        // taklifi shundan chiqadi. Yuborilmasa taklif hech qachon
        // ko'rinmasdi.
        rackNumber: item.rackNumber,
        defectNote: item.defectNote,
        defectPhotos: item.defectPhotos ?? [],
        rewashReason: item.rewashReason,
        rewashCategory: item.rewashCategory,
        rewashExtraCategories: item.rewashExtraCategories ?? [],
        rewashPhotos: item.rewashPhotos ?? [],
        // Chiqib ketgan buyumda «nima bo'ldi» — bosqich va sabab.
        ...terminalItemFields(item),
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
   * Reja tablar — ofis; sexdan berish / counts — warehouse_dispatch yoki ofis.
   */
  async assertOperatorReadyAccess(
    user: AuthUser,
    scheduled: OperatorReadyQueryDto['scheduled'] | 'counts',
  ): Promise<void> {
    const isOffice =
      user.role === UserRole.COMPANY_ADMIN || user.role === UserRole.MANAGER || user.role === UserRole.OPERATOR;
    if (scheduled === 'dispatch' || scheduled === 'counts') {
      if (isOffice) return;
      const allowed = await this.companyPermissions.can(
        this.tenantService.requireCompanyId(),
        user.userId,
        user.role,
        COMPANY_ACTIONS.WAREHOUSE_DISPATCH,
      );
      if (!allowed) {
        throw new ForbiddenException("Tsexdan berish sahifasiga ruxsat yo'q");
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

  /** Bosh sahifadagi «Siz ochgan buyurtmalar» (`ownOrdersAttention`). */
  async myOrdersAttention(user: AuthUser) {
    const input = {
      companyId: this.tenantService.requireCompanyId(),
      operatorId: user.userId,
      now: new Date(),
    };
    const [list, counts] = await Promise.all([
      ownOrdersAttention(this.dataSource.manager, input),
      ownOrderCounts(this.dataSource.manager, input),
    ]);
    return { ...list, counts };
  }

  /**
   * Tayyor buyurtmalar sonlari: rejalashtirilmagan / rejalashtirilgan
   * (vaqt kelishilgan) / sexdan berish kutilmoqda + muddat chiplari.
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
        // Rejalashtirilgan = mijoz bilan yetkazish vaqti kelishilgan.
        // Sexdan berilgan-berilmagani ahamiyatsiz — u «Sexdan berish» ishi.
        base()
          .andWhere('order.status = :ready', {
            ready: OrderLifecycleStatus.READY_FOR_DELIVERY,
          })
          .andWhere(
            '(order.deliveryMode IS NULL OR order.deliveryMode = :driverMode)',
            { driverMode: OrderLogisticsMode.DRIVER },
          )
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
              .andWhere(
                '(order.deliveryMode IS NULL OR order.deliveryMode = :driverMode)',
                { driverMode: OrderLogisticsMode.DRIVER },
              ),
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
      // Vaqt kelishilgan — sexda turgani ham shu yerda (dispatch alohida).
      qb.andWhere(
        '(order.deliveryMode IS NULL OR order.deliveryMode = :driverMode)',
        { driverMode: OrderLogisticsMode.DRIVER },
      );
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

    const areaNames = await loadPlaceAreaNames(
      this.dataSource.manager,
      companyId,
    );
    return qb.getManyAndCount().then(async ([data, total]) => {
      const buildClickUrl = await this.clickPaymentUrlBuilder();
      return buildPaginatedResult(
        data.map((order) => ({
          id: order.id,
          orderNumber: order.orderNumber,
          status: order.status,
          orderType: order.orderType,
          isUrgent: order.isUrgent,
          urgentReason: order.urgentReason,
          promisedAt: order.promisedAt,
          readyAt: order.readyAt,
          totalAmount: order.totalAmount,
          subtotalAmount: order.subtotalAmount,
          addonPricing: order.addonPricing,
          addonsAmount: order.addonsAmount,
          discountType: order.discountType,
          discountPercent: order.discountPercent,
          discountValue: order.discountValue,
          paidAmount: order.paidAmount,
          waivedAmount: order.waivedAmount,
          hasAdvance: hasSettledAdvance(order.payments ?? []),
          advanceTotal: sumSettledAdvanceTotal(order.payments ?? []),
          ...(() => {
            const by = sumSettledPaidByMethod(order.payments ?? []);
            return {
              paidCashAmount: by.cash,
              paidClickAmount: by.click,
            };
          })(),
          pendingOnlineAdvance: this.mapPendingOnlineAdvance(
            order.payments ?? [],
            order.id,
            buildClickUrl,
          ),
          pendingOnlinePayment: this.mapPendingOnlinePayment(
            order.payments ?? [],
            order.id,
            buildClickUrl,
          ),
          servicePriceOverrides: order.servicePriceOverrides ?? null,
          // Buyurtma ombordan chiqarilyaptimi — buyumni javondan olib
          // keladigan odamga JOY kerak. Sexdan berilguncha tozalanmaydi.
          warehouseLocation: order.warehouseLocation,
          /*
           * Ombordaligining ASOSIY belgisi — joy maydoni korxona
           * sozlamasida o'chirilgan bo'lishi mumkin va o'shanda joy bo'sh
           * bo'ladi-yu, gilam baribir javonda turadi. Faqat joyga qarasak
           * bunday korxonada kartada eskirgan QADOQLASH javoni «joriy»
           * bo'lib ko'rinardi.
           */
          storedAt: order.storedAt,
          expectedRetrievalAt: order.expectedRetrievalAt,
          workshopReleasedAt: order.workshopReleasedAt,
          workshopDispatchStaffAt: order.workshopDispatchStaffAt,
          workshopDispatchDriverAt: order.workshopDispatchDriverAt,
          customer: this.taskCustomerLocation(order),
          items: (order.items ?? []).map((item) => ({
            id: item.id,
            shortId: item.shortId,
            serviceId: item.serviceId,
            itemStatus: item.itemStatus,
            serviceName: item.service?.name ?? '',
            unitType: item.service?.unitType ?? null,
            servicePricePerUnit: catalogUnitPriceField(
              item.service,
              order,
            ),
            unitPrice: item.unitPrice,
            // O'z ishi bor buyumda narx shu yerda (`resolveEffectiveUnitPrice`).
            addons: item.addons,
            addonShift: itemAddonShift(item, order.serviceAddons),
            works: itemPaidWorks(item, order.serviceAddons),
            quantity: item.quantity,
            area: item.area,
            width: item.width,
            length: item.length,
            rackNumber: item.rackNumber,
            dryingLocation: item.dryingLocation,
            intakeLocation: intakePlaceOf(item, order),
            ...areaNames(item),
            // Chiqib ketgan buyumda «nima bo'ldi» — bosqich va sabab.
            ...terminalItemFields(item),
          })),
          itemCount: order.items?.length ?? 0,
          deliveryMode: order.deliveryMode,
          deliveryDriverId: order.deliveryDriverId,
          deliveryDriverName: order.deliveryDriver?.fullName ?? null,
          deliveryScheduledAt: order.deliveryScheduledAt,
          deliveryWindowEnd: order.deliveryWindowEnd,
          deliveryWindowKind: order.deliveryWindowKind,
          deliveryNotes: order.deliveryNotes,
          notes: order.notes,
          driverNote: order.driverNote,
          expectedItems: order.expectedItems,
        })),
        total,
        page,
        limit,
      );
    });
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
  ): 'pool' | 'assigned' | 'in_van' | 'en_route' | 'delivered' {
    if (stage === 'delivering' || stage === 'en_route') return 'en_route';
    if (stage === 'assigned') return 'assigned';
    if (stage === 'in_van') return 'in_van';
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
      // Mijoz topilmagan buyurtma — operatorda, vaqt kelishilguncha navbatda emas.
      if (pickupStage === 'pool') qb.andWhere('order.visitFailedAt IS NULL');
      if (pickupStage === 'picked_up') {
        /*
         * «Topshirildi» = sex QABUL QILGAN. Haydovchi «topshirdim» bosgani
         * bilan mas'uliyat o'tmaydi: gilam hali mashinada bo'lishi mumkin,
         * shuning uchun tasdiqlanmagan topshirish bu yerda EMAS,
         * «Mashinada» bo'limida turadi (pastga qarang).
         */
        qb.andWhere('order.driverId = :driverId', {
          driverId: userId,
        })
          .andWhere('order.status NOT IN (:...excludeStatuses)', {
            excludeStatuses: [
              OrderLifecycleStatus.PENDING,
              OrderLifecycleStatus.IN_TRANSIT,
              OrderLifecycleStatus.COMPLETED,
            ],
          })
          .andWhere(
            'NOT (order.status = :awaitingIntakeStatus AND order.intakeReason = :pickupReason)',
            {
              awaitingIntakeStatus: OrderLifecycleStatus.PENDING_INTAKE,
              pickupReason: OrderIntakeReason.PICKUP,
            },
          );
        return;
      }

      if (pickupStage === 'en_route' || pickupStage === 'in_van') {
        qb.andWhere('order.driverId = :driverId', { driverId: userId });
        // Mashinada = haydovchi «Mashinaga oldim» bosgan. Saqlangan buyum
        // hali Yo‘lda qoladi (tahrir/avans mijoz eshigida).
        if (pickupStage === 'in_van') {
          /*
           * «Mashinada» ro'yxatida ikki holat bor:
           *   • gilam mashinada (`in_transit` + `pickup_in_van_at`);
           *   • haydovchi sexga TOPSHIRDI, lekin qabul qiluvchi hali
           *     TASDIQLAMADI (`pending_intake` + `intake_reason = pickup`).
           * Ikkinchisi haydovchidan yo'qolmasligi kerak: mas'uliyat faqat
           * qabul tasdiqlanganda o'tadi va u topshirishni bekor qila oladi.
           */
          qb.andWhere(
            new Brackets((sub) => {
              sub
                .where(
                  'order.status = :inVanStatus AND order.pickupInVanAt IS NOT NULL',
                  { inVanStatus: OrderLifecycleStatus.IN_TRANSIT },
                )
                .orWhere(
                  'order.status = :awaitingIntakeStatus AND order.intakeReason = :pickupReason',
                  {
                    awaitingIntakeStatus: OrderLifecycleStatus.PENDING_INTAKE,
                    pickupReason: OrderIntakeReason.PICKUP,
                  },
                );
            }),
          );
        } else {
          qb.andWhere('order.status = :status', {
            status: OrderLifecycleStatus.IN_TRANSIT,
          }).andWhere('order.pickupInVanAt IS NULL');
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
      /*
       * «Yo'lda» ro'yxatida ikki holat bor:
       *   • buyum haqiqatan yo'lda (`out_for_delivery`);
       *   • haydovchi sexga QAYTARDI, lekin sex hali TASDIQLAMADI
       *     (`return_handed_at`) — gilam mashinada bo'lishi mumkin,
       *     shuning uchun u haydovchidan yo'qolmasligi kerak.
       * Ilgari ikkinchisi ro'yxatdan darrov tushib ketardi.
       */
      qb.andWhere('order.deliveryDriverId = :driverId', {
        driverId: userId,
      }).andWhere(
        new Brackets((sub) => {
          sub
            .where(
              `order.status = :enRouteStatus AND EXISTS (
                SELECT 1 FROM order_items di
                WHERE di.order_id = "order"."id"
                  AND di.company_id = "order"."company_id"
                  AND di.item_status = :deliveringItemStatus
              )`,
              {
                enRouteStatus: OrderLifecycleStatus.OUT_FOR_DELIVERY,
                deliveringItemStatus: OrderLifecycleStatus.OUT_FOR_DELIVERY,
              },
            )
            .orWhere('order.returnHandedAt IS NOT NULL');
        }),
      );
      return;
    }

    qb.andWhere('order.status = :status', {
      status: OrderLifecycleStatus.READY_FOR_DELIVERY,
    });
    if (deliveryStage === 'pool') {
      qb.andWhere('order.deliveryDriverId IS NULL');
      return;
    }
    qb.andWhere('order.deliveryDriverId = :driverId', { driverId: userId });
    /*
     * «Menda» va «Mashinada» — IKKI XIL ISH, aralashmaydi:
     *   • sexdan hali OLINMAGAN (`workshop_released_at IS NULL`) — odam
     *     javonga borib buyumni olishi kerak;
     *   • mashinaga OLINGAN — endi mijozga haydash kerak.
     * Haydovchi bir reysda bir nechta buyurtmani yuklaydi, shuning uchun
     * ular bitta ro'yxatda tursa qaysi biri hali sexda ekani ko'rinmasdi.
     */
    if (deliveryStage === 'in_van') {
      qb.andWhere('order.workshopReleasedAt IS NOT NULL');
    } else {
      qb.andWhere('order.workshopReleasedAt IS NULL');
    }
  }

  /**
   * Mijozga yetib kelgan vaqt — buyurtma × bosqich. Qoida
   * `order-visit-rules.ts` → `visitArrivedAt` bilan BIR XIL: «Yetib keldim»
   * tugmasi, aks holda joydan tasdiqlangan tashrif.
   */
  private async arrivalsFor(
    orderIds: string[],
    leg: 'pickup' | 'delivery',
  ): Promise<Map<string, Date>> {
    if (orderIds.length === 0) return new Map();
    const rows: { order_id: string; button_at: Date }[] =
      await this.orderRepo.manager.query(
        `SELECT order_id,
                COALESCE(button_at, CASE WHEN confirmed_at IS NOT NULL THEN arrived_at END) AS button_at
           FROM order_visits
          WHERE order_id = ANY($1::uuid[]) AND leg = $2
            AND (button_at IS NOT NULL OR (confirmed_at IS NOT NULL AND arrived_at IS NOT NULL))`,
        [orderIds, leg],
      );
    return new Map(rows.map((r) => [r.order_id, new Date(r.button_at)]));
  }

  /**
   * Haydovchi YO'LDA bo'lgan buyurtmalar — joy kuzatuvi FAQAT shu ro'yxat
   * bo'sh bo'lmaganda yoqiladi (`driver-tracking`). Bosqichlar haydovchi
   * vazifalari ro'yxati bilan AYNAN bir filtrdan (`applyDriverTasksPhaseFilter`):
   * ikkinchi qoida yozilsa ro'yxatda «Yo'lda» turgan buyurtma xaritada
   * ko'rinmay qolardi. «Tayinlangan» (hali yo'lga chiqmagan) ATAYLAB
   * kirmaydi — haydovchi buyurtmani olgani uni harakatga keltirmaydi.
   */
  async driverRoadOrders(userId: string): Promise<DriverRoadOrder[]> {
    /*
     * Sexga TOPSHIRILGAN (qabul kutilmoqda) va «qaytardim» bosilgan buyurtma
     * vazifalar ro'yxatida qoladi (haydovchi bekor qila oladi), lekin YO'LDA
     * EMAS: gilam sex eshigida. Ilgari sex qabulni tasdiqlamasa haydovchi
     * abadiy «yo'lda» qolardi — telefon uyda ham kuzatardi, dispetcher uni
     * hech qachon bo'sh ko'rmasdi. Uzoq kutish — `stuck_handover` signali.
     */
    return this.driverOrdersForStages(userId, DRIVER_ROAD_STAGES, (qb) =>
      qb
        .andWhere(
          'NOT (order.status = :handedStatus AND order.intakeReason = :handedReason)',
          {
            handedStatus: OrderLifecycleStatus.PENDING_INTAKE,
            handedReason: OrderIntakeReason.PICKUP,
          },
        )
        .andWhere('order.returnHandedAt IS NULL'),
    );
  }

  /** Haydovchi xaritasi — biriktirilgan + yo‘ldagi buyurtmalar. */
  async driverMapOrders(userId: string): Promise<DriverRoadOrder[]> {
    return this.driverOrdersForStages(userId, DRIVER_MAP_STAGES);
  }

  private async driverOrdersForStages(
    userId: string,
    stages: { phase: 'pickup' | 'delivery'; stage: string }[],
    narrow?: (qb: SelectQueryBuilder<Order>) => void,
  ): Promise<DriverRoadOrder[]> {
    const companyId = this.tenantService.requireCompanyId();
    const groups = await Promise.all(
      stages.map(async ({ phase, stage }) => {
        const qb = this.orderRepo
          .createQueryBuilder('order')
          .leftJoin('order.customer', 'customer')
          .select([
            'order.id',
            'order.orderNumber',
            'order.serviceLocationLat',
            'order.serviceLocationLng',
            'order.serviceAddress',
            'order.deliveryStopRank',
            'customer.id',
            'customer.fullName',
            'customer.locationLat',
            'customer.locationLng',
            'customer.address',
          ])
          .where('order.companyId = :companyId', { companyId });
        this.applyDriverTasksPhaseFilter(qb, userId, phase, stage);
        narrow?.(qb);
        const rows = await qb.getMany();
        const arrived = await this.arrivalsFor(
          rows.map((o) => o.id),
          phase,
        );
        return rows.map((o) => {
          const loc = resolveOrderServiceLocation(o, o.customer);
          const pinOk = hasCustomerMapPin(loc.locationLat, loc.locationLng);
          return {
            id: o.id,
            orderNumber: o.orderNumber,
            phase,
            stage,
            customerName: o.customer?.fullName ?? null,
            address: loc.address,
            customerLat: pinOk ? Number(loc.locationLat) : null,
            customerLng: pinOk ? Number(loc.locationLng) : null,
            arrivedAt: arrived.get(o.id)?.toISOString() ?? null,
            deliveryStopRank: o.deliveryStopRank ?? null,
          };
        });
      }),
    );
    const seen = new Set<string>();
    return groups.flat().filter((o) => !seen.has(o.id) && seen.add(o.id));
  }

  /**
   * Haydovchiga hali BERILMAGAN buyurtmalar (olib kelish va yetkazish
   * navbati) — logistika xaritasida «kimni yuboray?» uchun. Filtr haydovchi
   * vazifalaridagi «Navbat» bilan AYNAN bir (`applyDriverTasksPhaseFilter`,
   * `pool`): ikkinchi qoida yozilsa xaritadagi va ro'yxatdagi navbat farq
   * qilardi. Shoshilinchi va vaqti yaqini birinchi.
   */
  async dispatchPoolOrders(): Promise<DispatchPoolOrder[]> {
    const companyId = this.tenantService.requireCompanyId();
    const groups = await Promise.all(
      (['pickup', 'delivery'] as const).map(async (phase) => {
        const qb = this.orderRepo
          .createQueryBuilder('order')
          .leftJoin('order.customer', 'customer')
          .select([
            'order.id',
            'order.orderNumber',
            'order.isUrgent',
            'order.pickupScheduledAt',
            'order.pickupWindowEnd',
            'order.pickupWindowKind',
            'order.deliveryScheduledAt',
            'order.deliveryWindowEnd',
            'order.deliveryWindowKind',
            'order.serviceAddress',
            'order.serviceAddressDetails',
            'order.serviceLocationLat',
            'order.serviceLocationLng',
            'customer.id',
            'customer.fullName',
            'customer.address',
            'customer.addressDetails',
            'customer.locationLat',
            'customer.locationLng',
          ])
          .where('order.companyId = :companyId', { companyId });
        // `pool` bosqichi haydovchiga bog'liq emas — userId ishlatilmaydi.
        this.applyDriverTasksPhaseFilter(qb, '', phase, 'pool');
        // Navbat tartibi — yagona manba (shoshilinch → tezkor → muddat).
        applyQueueRankOrder(qb)
          .addSelect(windowDeadlineSqlFor('order', phase), 'window_deadline')
          .addOrderBy('window_deadline', 'ASC', 'NULLS LAST')
          .limit(100);
        const rows = await qb.getMany();
        return rows.map((o) => {
          const loc = resolveOrderServiceLocation(o, o.customer);
          return {
            id: o.id,
            orderNumber: o.orderNumber,
            phase,
            isUrgent: o.isUrgent,
            scheduledAt:
              (phase === 'pickup'
                ? o.pickupScheduledAt
                : o.deliveryScheduledAt
              )?.toISOString() ?? null,
            ...windowWire(orderWindow(o, phase)),
            customerName: o.customer?.fullName ?? null,
            address: loc.address,
            customerLat:
              loc.locationLat != null ? Number(loc.locationLat) : null,
            customerLng:
              loc.locationLng != null ? Number(loc.locationLng) : null,
          };
        });
      }),
    );
    return groups.flat();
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

  /**
   * Haydovchi/qabul kartasidagi manzil — buyurtma o‘z manzili bo‘lsa shu,
   * aks holda mijoz kartasi. `serviceAddressOverride` pin saqlash yo‘lini
   * ajratadi (buyurtma vs kartа).
   */
  private taskCustomerLocation(
    order: Order,
    opts?: { slim?: boolean },
  ) {
    if (!order.customer) return null;
    const loc = resolveOrderServiceLocation(order, order.customer);
    const hasPin = hasCustomerMapPin(loc.locationLat, loc.locationLng);
    if (opts?.slim) {
      return {
        id: order.customer.id,
        fullName: order.customer.fullName,
        phoneNumber: order.customer.phoneNumber,
        address: loc.address,
        serviceAddressOverride: loc.isOverride,
      };
    }
    return {
      id: order.customer.id,
      fullName: order.customer.fullName,
      phoneNumber: order.customer.phoneNumber,
      address: loc.address,
      addressDetails: loc.addressDetails,
      locationLat: loc.locationLat,
      locationLng: loc.locationLng,
      // Haydovchi nuqtaga qanchalik ishonishini bilsin (`pin-source.util.ts`).
      locationSource: hasPin ? loc.pinSource : null,
      locationApprox: hasPin && pinQuality(loc.pinSource) === 'approx',
      serviceAddressOverride: loc.isOverride,
    };
  }
}
