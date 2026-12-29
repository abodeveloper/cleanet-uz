import { loadPlaceAreaNames } from '../../common/utils/place-area-names.util';
import {
  loadWorkshopItems,
  type LiveItem,
} from '../../common/utils/workshop-items.query';
import {
  ITEM_STEPS,
  type ItemStep,
} from '../../common/utils/item-step.util';
import { intakePlaceOf } from '../../common/utils/intake-place.util';
import {
  visibleWashLines,
  workshopSidesOf,
} from '../../common/utils/workshop-labor.util';
import {
  companyWashLines,
  washLineOf,
} from '../../common/utils/workshop-worker';
import { workshopStartsOf } from '../../common/utils/workshop-starts.query';
import { dutyDateOf } from '../driver-tracking/driver-duty';
import { Injectable, NotFoundException } from '@nestjs/common';
import {
  effectiveAssignSource,
  resolveDispatchRules,
  type AssignSource,
} from '../../common/settings/dispatch-rules';
import {
  orderWindow,
  windowDeadline,
  windowWire,
  type TimeWindowKind,
} from '../../common/utils/time-window.util';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, In, IsNull, Repository } from 'typeorm';
import {
  OrderFulfillmentMode,
  OrderIntakeReason,
  OrderLifecycleStatus,
  OrderLogisticsMode,
  UserRole,
} from '../../common/enums';
import {
  COMPANY_TIMINGS,
  resolveAllTimings,
} from '../../common/settings/timing-rules';
import { DriverLocationPoint } from '../../entities/driver-location-point.entity';
import {
  addDays,
  atMinuteOf,
  resolveAttendanceRules,
  resolveSchedule,
  workDateOf,
} from '../../common/settings/attendance-rules';
import {
  openPausesForCompany,
  returningTripsForCompany,
} from '../orders/trip-state.query';
import { elapsedMinutesSince } from '../../common/utils/stage-timing.util';
import {
  compareByQueueOrder,
  deadlineUrgencyOf,
  effectiveDeadline,
  type DeadlineUrgency,
} from '../../common/utils/deadline-urgency.util';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { TenantService } from '../../common/services/tenant.service';
import { resolveOrderServiceLocation } from '../../common/utils/order-service-address.util';
import { Order } from '../../entities/order.entity';
import { OrderItem } from '../../entities/order-item.entity';
import { User } from '../../entities/user.entity';
import { Company } from '../../entities/company.entity';
import { AttendanceRecord } from '../../entities/attendance-record.entity';
import { VehicleAssignment } from '../../entities/vehicle-assignment.entity';
import { blocksDriver, openFaults } from './vehicle-breakdown';
import { OrderVisit } from '../../entities/order-visit.entity';
import { OrderReturnRequest } from '../../entities/order-return-request.entity';
import { DriverDutyDay } from '../../entities/driver-duty-day.entity';
import {
  boardVisit,
  visitArrivedAt,
  type BoardVisit,
} from '../driver-tracking/order-visit-rules';
import {
  driverPresence,
  driverTaskStep,
  driverWorkStartMinute,
  isAwayFromWork,
  isLate,
  isOnDuty,
  isOnHand,
  legacyStage,
  driverDemand,
  isPendingStop,
  logisticsAttention,
  stopCycleMinutes,
  stepSince,
  type AttentionOrder,
  type DriverTaskStep,
  type LogisticsLimits,
} from './logistics-rules';
import { compareWorkshopLoad, pickBusiest } from './workshop-load';
import {
  loadWorkshopOrders,
  workshopCatalog,
  workshopDoneToday,
} from './workshop-overview.query';
import {
  loadItemCard,
  loadItemList,
  type ItemListData,
} from './workshop-item-list';
import { loadPlaceMap } from './workshop-places';
import { workshopAbout } from './workshop-about';
import { myWorkshop } from './workshop-mine';
import { lineSignals, type SignalItem } from './workshop-signals';
import {
  holdersOf,
  loadWorkshopStaff,
  loadWorkshopTeam,
} from './workshop-team';
import { loadWorkshopAnalysis } from './workshop-analysis.query';
import { loadWorkshopWeek } from './workshop-flow.query';
import { loadWorkshopForecast } from './workshop-forecast.query';

type Urgency = DeadlineUrgency;

/** Quriyotgan buyumning «vaqti yaqin» deb sanaladigan oralig'i. */
const DRYING_SOON_MINUTES = 60;

type WorkshopKindRow = {
  key: string;
  name: string;
  /** Rasmi uchun (`SERVICE_ITEM_KINDS`). */
  itemKind: string | null;
  steps: Partial<Record<ItemStep, number>>;
  /** Hozir qaysi qo'shimcha ishda yoki shuni kutyapti. */
  works: string[];
  /** Nechtasida ish boshlangan; 0 — hammasi kutyapti. */
  workActive: number;
  /** Shu turda bunday bosqich umuman bormi: yo'q bo'lsa «0» emas, chiziqcha. */
  hasWork: boolean;
  hasDrying: boolean;
  /** Bugun qadoqlab bo'lingan buyum soni. */
  doneToday: number;
};

/** Bitta manzil vaqti tarixdan bir soatda bir marta o'qiladi. */
const STOP_CYCLE_CACHE_MS = 60 * 60_000;

@Injectable()
export class OperationsService {
  private readonly cycleCache = new Map<string, { at: number; value: { minutes: number; fromData: boolean } }>();

  constructor(
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(OrderItem)
    private readonly itemRepo: Repository<OrderItem>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly tenantService: TenantService,
  ) {}

  /**
   * Haydovchilar: kim BUGUN ishda, kimda nima bor, ochiq navbat.
   *
   * Bosqich va «ishda» qarori — `logistics-rules.ts` (sof). Ilgari hamma
   * faol haydovchi olinardi va uyda o'tirgan odam «bo'sh» deb sanalardi;
   * mijoz o'zi olib keladigan buyurtma ham haydovchi navbatiga tushardi.
   */
  async getLogistics() {
    const companyId = this.tenantService.requireCompanyId();
    const now = new Date();
    const workDate = workDateOf(now);

    const [drivers, company, orderRows] = await Promise.all([
      this.userRepo.find({
        where: { companyId, role: UserRole.DRIVER, isActive: true },
        order: { fullName: 'ASC' },
        select: ['id', 'fullName', 'phone', 'isActive', 'avatarUrl', 'attendanceSchedule'],
      }),
      this.orderRepo.manager.findOne(Company, {
        where: { id: companyId },
        select: ['id', 'attendanceEnabled', 'attendanceRules', 'timingRules', 'dispatchRules'],
      }),
      this.orderRepo
        .createQueryBuilder('order')
        .leftJoinAndSelect('order.customer', 'customer')
        .addSelect(
          `EXISTS (
            SELECT 1 FROM order_items di
            WHERE di.order_id = "order"."id"
              AND di.company_id = "order"."company_id"
              AND di.item_status = :outItemStatus
          )`,
          'has_out_item',
        )
        .where('order.companyId = :companyId', { companyId })
        .andWhere('order.fulfillmentMode = :workshopMode', {
          workshopMode: OrderFulfillmentMode.WORKSHOP,
        })
        .andWhere(
          new Brackets((q) => {
            q.where('order.status IN (:...roadStatuses)', {
              roadStatuses: [
                OrderLifecycleStatus.PENDING,
                OrderLifecycleStatus.IN_TRANSIT,
                OrderLifecycleStatus.READY_FOR_DELIVERY,
                OrderLifecycleStatus.OUT_FOR_DELIVERY,
              ],
            })
              .orWhere(
                'order.status = :awaitingIntake AND order.intakeReason = :pickupReason',
                {
                  awaitingIntake: OrderLifecycleStatus.PENDING_INTAKE,
                  pickupReason: OrderIntakeReason.PICKUP,
                },
              )
              .orWhere('order.returnHandedAt IS NOT NULL');
          }),
        )
        .setParameter('outItemStatus', OrderLifecycleStatus.OUT_FOR_DELIVERY)
        .getRawAndEntities(),
    ]);

    const attendanceEnabled = company?.attendanceEnabled === true;
    const attendanceRules = attendanceEnabled
      ? resolveAttendanceRules(company?.attendanceRules)
      : null;
    const dispatchRules = resolveDispatchRules(company?.dispatchRules);
    const dispatchFrom = dispatchRules.from;
    const lastOrdersRows: { user_id: string }[] = await this.orderRepo.query(
      `SELECT user_id FROM driver_duty_days
        WHERE company_id = $1 AND work_date = $2 AND ended_at IS NULL
          AND last_orders_at IS NOT NULL`,
      [companyId, dutyDateOf(now)],
    );
    const lastOrdersIds = new Set(lastOrdersRows.map((r) => r.user_id));
    // Haydovchi bugun qachon ishga kutiladi — «hali kelmagan» va «kelmadi»
    // shu vaqtdan ajraladi (`isAwayFromWork`).
    const startsAtOf = (d: (typeof drivers)[number]) =>
      atMinuteOf(
        workDate,
        driverWorkStartMinute({
          attendanceStart: attendanceRules
            ? resolveSchedule(attendanceRules, d.attendanceSchedule).workStart
            : null,
          dispatchFrom,
        }),
      );
    const timings = resolveAllTimings(company?.timingRules);
    const limits: LogisticsLimits = {
      inVanMinutes: timings[COMPANY_TIMINGS.LOGISTICS_IN_VAN_MINUTES],
      handoverMinutes: timings[COMPANY_TIMINGS.LOGISTICS_HANDOVER_MINUTES],
      enRouteMinutes: timings[COMPANY_TIMINGS.LOGISTICS_EN_ROUTE_MINUTES],
      signalMinutes: timings[COMPANY_TIMINGS.LOGISTICS_SIGNAL_MINUTES],
    };
    const driverIds = drivers.map((d) => d.id);
    const dayStart = atMinuteOf(workDate, 0);
    const [records, shifts, activity, phonePoints, done, dayEnded, duties] = await Promise.all([
      attendanceEnabled && driverIds.length
        ? this.orderRepo.manager.find(AttendanceRecord, {
            where: { companyId, workDate, userId: In(driverIds) },
            select: ['userId', 'checkInAt', 'checkOutAt'],
          })
        : Promise.resolve([] as AttendanceRecord[]),
      driverIds.length
        ? this.orderRepo.manager.find(VehicleAssignment, {
            where: { companyId, driverId: In(driverIds), endedAt: IsNull() },
            relations: ['vehicle'],
          })
        : Promise.resolve([] as VehicleAssignment[]),
      this.driverActivityToday(companyId, workDate, driverIds),
      driverIds.length
        ? this.orderRepo.manager
            .getRepository(DriverLocationPoint)
            .createQueryBuilder('p')
            .distinctOn(['p.userId'])
            .where('p.companyId = :companyId', { companyId })
            .andWhere('p.userId IN (:...driverIds)', { driverIds })
            .andWhere('p.recordedAt >= :dayStart', { dayStart })
            .orderBy('p.userId')
            .addOrderBy('p.recordedAt', 'DESC')
            .getMany()
        : Promise.resolve([] as DriverLocationPoint[]),
      this.driverDoneToday(companyId, dayStart),
      this.driverDayEnded(companyId, dayStart, driverIds),
      driverIds.length
        ? this.orderRepo.manager.find(DriverDutyDay, {
            where: { companyId, workDate, userId: In(driverIds) },
          })
        : Promise.resolve([] as DriverDutyDay[]),
    ]);
    const dutyBy = new Map(duties.map((x) => [x.userId, x]));
    const phoneBy = new Map(phonePoints.map((p) => [p.userId, p]));
    const recordBy = new Map(records.map((r) => [r.userId, r]));
    const shiftBy = new Map(shifts.map((s) => [s.driverId, s]));

    const hasOutItem = new Map<string, boolean>();
    for (const raw of orderRows.raw as Record<string, unknown>[]) {
      hasOutItem.set(String(raw.order_id), Boolean(raw.has_out_item));
    }

    const { map: visitBy, arrived: arrivedKeys } = await this.boardVisits(
      companyId,
      orderRows.entities.map((o) => o.id),
    );

    type OrderCard = {
      id: string;
      orderNumber: number;
      status: OrderLifecycleStatus;
      /** Joyida yuvishda tur yo'q — bu taxta faqat sex oqimini ko'rsatadi. */
      orderType: string | null;
      isUrgent: boolean;
      urgentReason: string | null;
      promisedAt: string | null;
      customerName: string;
      customerPhone: string | null;
      address: string | null;
      addressDetails: string | null;
      scheduledAt: string | null;
      /** Kelishilgan oraliq oxiri va turi — `time-window.util.ts`. */
      windowEnd: string | null;
      windowKind: TimeWindowKind | null;
      deadlineAt: string | null;
      phase: 'pickup' | 'delivery';
      /** Haydovchi ekranidagi qadam — yangi mijozlar shuni o'qiydi. */
      step: DriverTaskStep['step'];
      driverId: string | null;
      /** Eski mijozlar uchun uch bosqich (`legacyStage`). */
      stage: 'pool' | 'assigned' | 'en_route';
      urgency: Urgency;
      /**
       * Kelishilgan VAQT o'tib ketgan. `urgency` kun bo'yicha (kechikkan =
       * kechagi), logistikada esa soat muhim: 14:00 ga va'da qilingan olib
       * kelish 16:00 da allaqachon kechikkan.
       */
      late: boolean;
      /** Faol haydovchilar ro‘yxatida yo‘q (o‘chirilgan / topilmadi). */
      orphan: boolean;
      /** Joriy qadam boshlangan payt (`stepSince`). */
      since: string | null;
      /** «Nuqtani belgilash»: o'z manzili bo'lsa buyurtmaga, aks holda mijozga. */
      customerId: string | null;
      ownAddress: boolean;
      customerLat: number | null;
      customerLng: number | null;
      /** Haydovchi mijoz oldida / «Joy mos emas» — joydan (`order_visits`). */
      visit: BoardVisit | null;
      /** Haydovchi reysidagi o'rni (o'zi qo'ygan yoki «Optimal tartib»). */
      stopRank: number | null;
      /** Kim bergan: dispetcher / tizim / haydovchi o'zi (`AssignSource`). */
      assignSource: AssignSource | null;
      /** Navbatda: avtomatik taqsimlash nega bera olmadi (`DispatchBlock`). */
      dispatchBlock: string | null;
      /**
       * Navbatdagi buyurtmani bugun haydovchi QAYTARGAN — kim va nega
       * («Bekzod qaytardi: mashina to'la»). Dispetcher kimga berishni shundan
       * biladi (o'sha odamga qayta bermaydi).
       */
      returned?: {
        /** Tavsiya shu odamni qayta aytmasin. */
        driverId: string;
        driverName: string | null;
        reason: string | null;
        note: string | null;
        at: string;
      } | null;
    };

    const toCard = (
      o: Order,
      task: DriverTaskStep,
      orphan: boolean,
    ): OrderCard => {
      const window = orderWindow(o, task.phase);
      const scheduled = window.at;
      // Kechikish — oraliq OXIRIDAN (`time-window.util.ts`): «kun davomida»
      // deyilgan olib kelish ertalab «kechikkan» bo'lib chiqmasin. Vaqti
      // kelishilmagan yetkazishda muddat YO'Q: gilam tayyor, tayyor bo'lish
      // muddati bajarilgan — mijoz bilan vaqt kelishilmagani kechikish emas.
      const deadline = windowDeadline(window);
      // Buyurtmaning O'Z manzili bo'lsa — o'sha: haydovchi va taqsimlash ham
      // shuni o'qiydi, taxta esa mijoz kartasidagini ko'rsatib turardi.
      const place = resolveOrderServiceLocation(o, o.customer);
      return {
        id: o.id,
        orderNumber: o.orderNumber,
        status: o.status,
        orderType: o.orderType,
        isUrgent: o.isUrgent,
        urgentReason: o.urgentReason ?? null,
        promisedAt: o.promisedAt ? o.promisedAt.toISOString() : null,
        customerName: o.customer?.fullName ?? '—',
        customerPhone: o.customer?.phoneNumber ?? null,
        address: place.address,
        addressDetails: place.addressDetails,
        ownAddress: place.isOverride,
        scheduledAt: scheduled ? scheduled.toISOString() : null,
        ...windowWire(window),
        deadlineAt: deadline ? deadline.toISOString() : null,
        phase: task.phase,
        step: task.step,
        driverId: task.driverId,
        stage: legacyStage(task),
        urgency: deadlineUrgencyOf(deadline),
        late: isLate(task, deadline, now),
        orphan,
        since: stepSince(task, o)?.toISOString() ?? null,
        customerId: o.customerId ?? null,
        customerLat: place.locationLat != null ? Number(place.locationLat) : null,
        customerLng: place.locationLng != null ? Number(place.locationLng) : null,
        visit: visitBy.get(`${o.id}:${task.phase}`) ?? null,
        stopRank:
          (task.phase === 'pickup' ? o.pickupStopRank : o.deliveryStopRank) ?? null,
        assignSource: effectiveAssignSource(
          task.driverId,
          task.phase === 'pickup' ? o.pickupAssignSource : o.deliveryAssignSource,
        ),
        dispatchBlock: task.step === 'pool' ? (o.dispatchBlock ?? null) : null,
      };
    };

    const sortCards = (cards: OrderCard[]) =>
      cards.sort((a, b) =>
        compareByQueueOrder(
          {
            urgency: a.urgency,
            isUrgent: a.isUrgent,
            orderType: a.orderType,
            deadlineAt: a.deadlineAt ?? a.scheduledAt,
          },
          {
            urgency: b.urgency,
            isUrgent: b.isUrgent,
            orderType: b.orderType,
            deadlineAt: b.deadlineAt ?? b.scheduledAt,
          },
        ),
      );

    const queue = { pickup: [] as OrderCard[], delivery: [] as OrderCard[] };
    const failedVisits: {
      order: OrderCard;
      reason: string;
      failedAt: string;
      driverName: string | null;
      note: string | null;
    }[] = [];
    const byDriver = new Map<
      string,
      { task: DriverTaskStep; card: OrderCard }[]
    >(drivers.map((d) => [d.id, []]));

    for (const o of orderRows.entities) {
      const task = driverTaskStep({
        ...o,
        hasItemOutForDelivery: hasOutItem.get(o.id) ?? false,
      });
      if (!task) continue;
      if (task.step === 'pool') {
        // Mijoz topilmagan — haydovchi kutmaydi, qaror operatorniki.
        if (o.visitFailedAt) {
          failedVisits.push({
            order: toCard(o, task, false),
            reason: o.visitFailedReason ?? 'other',
            failedAt: o.visitFailedAt.toISOString(),
            driverName: null,
            note: null,
          });
          continue;
        }
        queue[task.phase].push(toCard(o, task, false));
        continue;
      }
      const own = task.driverId ? byDriver.get(task.driverId) : undefined;
      // Haydovchisi o'chirilgan / topilmagan — kimdir qayta tayinlashi kerak.
      if (!own) queue[task.phase].push(toCard(o, task, true));
      else own.push({ task, card: toCard(o, task, false) });
    }

    const count = (
      list: { task: DriverTaskStep }[],
      phase: 'pickup' | 'delivery',
      ...steps: string[]
    ) =>
      list.filter((x) => x.task.phase === phase && steps.includes(x.task.step))
        .length;

    const driverRows = drivers.map((d) => {
      const list = byDriver.get(d.id) ?? [];
      const record = recordBy.get(d.id);
      const shift = shiftBy.get(d.id);
      const onHand = list.filter((x) => isOnHand(x.task)).length;
      const { presence, source } = driverPresence({
        checkedInAt: record?.checkInAt ?? null,
        checkedOutAt: record?.checkOutAt ?? null,
        vehicleOpen: !!shift,
        activityToday: activity.has(d.id),
        onHand,
        dayEndedAt: dayEnded.get(d.id) ?? null,
        lastActivityAt: activity.get(d.id) ?? null,
        dutyStartedAt: dutyBy.get(d.id)?.startedAt ?? null,
        dutyEndedAt: dutyBy.get(d.id)?.endedAt ?? null,
      });
      const startsAt = startsAtOf(d);
      const away = isAwayFromWork(presence, now, startsAt);
      const steps = {
        pickupAssigned: count(list, 'pickup', 'assigned'),
        pickupEnRoute: count(list, 'pickup', 'en_route'),
        pickupInVan: count(list, 'pickup', 'in_van'),
        pickupHandedOver: count(list, 'pickup', 'handed_over'),
        deliveryAssigned: count(list, 'delivery', 'assigned'),
        deliveryInVan: count(list, 'delivery', 'in_van'),
        deliveryEnRoute: count(list, 'delivery', 'en_route'),
        deliveryReturning: count(list, 'delivery', 'returning'),
      };
      const cards = list.map((x) => x.card);
      const pickupOrders = sortCards(cards.filter((c) => c.phase === 'pickup'));
      const deliveryOrders = sortCards(
        cards.filter((c) => c.phase === 'delivery'),
      );
      const overdue = cards.filter((c) => c.urgency === 'overdue').length;
      const totalActive = cards.length;
      // Joy — eng yangisi: telefon nuqtasi yoki mashina trackeri.
      const phone = phoneBy.get(d.id);
      const car = shift?.vehicle;
      const candidates = [
        phone
          ? {
              lat: phone.lat,
              lng: phone.lng,
              at: phone.recordedAt,
              source: phone.source === 'web' ? ('web' as const) : ('phone' as const),
            }
          : null,
        car?.lastFixAt && car.lastLat != null && car.lastLng != null && car.lastFixAt >= dayStart
          ? { lat: car.lastLat, lng: car.lastLng, at: car.lastFixAt, source: 'vehicle' as const }
          : null,
      ].filter((x): x is NonNullable<typeof x> => x !== null);
      const last = candidates.sort((a, b) => b.at.getTime() - a.at.getTime())[0];
      return {
        workerId: d.id,
        workerName: d.fullName,
        phone: d.phone,
        avatarUrl: d.avatarUrl ?? null,
        presence,
        presenceSource: source,
        /**
         * Tizim buyurtma bera oladimi (`isOnDuty`) — mashina/faollik bilan
         * «ishda» ko'rinishi mumkin, lekin ish kuni ochilmagan bo'lsa false.
         */
        onDuty: isOnDuty({ presence, source }),
        /** «Oxirgi buyurtmalar» — qo'lidagilarni tugatyapti, yangisi berilmaydi. */
        lastOrders: lastOrdersIds.has(d.id),
        /** Bugun ishga kutilgan payt — «hali kelmagan · ish 09:00 da». */
        startsAt: startsAt.toISOString(),
        /** Ketgan yoki ish boshlanib bir soatda kelmagan. */
        away,
        checkedInAt: (dutyBy.get(d.id)?.startedAt ?? record?.checkInAt)?.toISOString() ?? null,
        checkedOutAt:
          (dutyBy.get(d.id)?.endedAt ??
            record?.checkOutAt ??
            (source === 'trip' ? (dayEnded.get(d.id) ?? null) : null)
          )?.toISOString() ?? null,
        vehicle: shift?.vehicle
          ? {
              id: shift.vehicle.id,
              name: shift.vehicle.name,
              plateNumber: shift.vehicle.plateNumber,
            }
          : null,
        location: last
          ? {
              lat: Number(last.lat),
              lng: Number(last.lng),
              at: last.at.toISOString(),
              source: last.source,
            }
          : null,
        doneToday: done.byDriver.get(d.id) ?? 0,
        status: totalActive === 0 ? ('idle' as const) : ('busy' as const),
        totalActive,
        onHand,
        overdue,
        steps,
        pickup: {
          assigned: steps.pickupAssigned,
          enRoute:
            steps.pickupEnRoute + steps.pickupInVan + steps.pickupHandedOver,
          orders: pickupOrders,
        },
        delivery: {
          assigned: steps.deliveryAssigned + steps.deliveryInVan,
          enRoute: steps.deliveryEnRoute + steps.deliveryReturning,
          overdue,
          orders: deliveryOrders,
        },
      };
    });

    // Ishdagilar tepada (kechikkani, keyin yuklamasi ko'pi), keyin ketganlar,
    // oxirida bugun ishda bo'lmaganlar.
    const presenceRank = { working: 0, left: 1, off: 2 } as const;
    driverRows.sort((a, b) => {
      if (a.presence !== b.presence) {
        return presenceRank[a.presence] - presenceRank[b.presence];
      }
      if (a.overdue !== b.overdue) return b.overdue - a.overdue;
      if (a.totalActive !== b.totalActive) return b.totalActive - a.totalActive;
      return a.workerName.localeCompare(b.workerName, 'uz');
    });

    const allCards = [
      ...queue.pickup,
      ...queue.delivery,
      ...driverRows.flatMap((d) => [...d.pickup.orders, ...d.delivery.orders]),
    ];
    const overduePickup = allCards.filter(
      (c) => c.phase === 'pickup' && c.urgency === 'overdue',
    ).length;
    const overdueDelivery = allCards.filter(
      (c) => c.phase === 'delivery' && c.urgency === 'overdue',
    ).length;
    const working = driverRows.filter((d) => d.presence === 'working');

    const busiest = driverRows.reduce<{ name: string | null; orders: number }>(
      (best, d) =>
        d.totalActive > best.orders
          ? { name: d.workerName, orders: d.totalActive }
          : best,
      { name: null, orders: 0 },
    );
    const sum = (key: keyof (typeof driverRows)[number]['steps']) =>
      driverRows.reduce((s, d) => s + d.steps[key], 0);

    const summary = {
      attendanceEnabled,
      driversTotal: drivers.length,
      driversWorking: working.length,
      driversLeft: driverRows.filter((d) => d.presence === 'left').length,
      driversOff: driverRows.filter((d) => d.presence === 'off').length,
      /** Gilam qo'lida (mashinada / yo'lda) bo'lgan haydovchilar. */
      driversOnRoad: driverRows.filter((d) => d.onHand > 0).length,
      driversBusy: driverRows.filter((d) => d.status === 'busy').length,
      /** Ishda va qo'lida hech narsa yo'q — buyurtma berish mumkin. */
      driversIdle: working.filter((d) => d.totalActive === 0).length,
      pickupPool: queue.pickup.length,
      pickupAssigned: sum('pickupAssigned'),
      pickupEnRoute: sum('pickupEnRoute') + sum('pickupInVan'),
      deliveryPool: queue.delivery.length,
      deliveryAssigned: sum('deliveryAssigned') + sum('deliveryInVan'),
      deliveryEnRoute: sum('deliveryEnRoute'),
      overduePickup,
      overdueDelivery,
      overdue: overduePickup + overdueDelivery,
      /** Navbatdagi kechikkanlar — haydovchisi yo'q, ya'ni hech kim qilmayapti. */
      overdueWaiting: [...queue.pickup, ...queue.delivery].filter(
        (c) => c.urgency === 'overdue',
      ).length,
      orphanCount: [...queue.pickup, ...queue.delivery].filter((c) => c.orphan)
        .length,
      busiestDriverName: busiest.orders > 0 ? busiest.name : null,
      busiestDriverOrders: busiest.orders,
    };

    const toAttention = (c: OrderCard): AttentionOrder => ({
      orderId: c.id,
      orderNumber: c.orderNumber,
      customerName: c.customerName,
      phase: c.phase,
      step: c.step,
      since: c.since ? new Date(c.since) : null,
      deadlineAt: c.deadlineAt ? new Date(c.deadlineAt) : null,
      overdue: c.late,
      hasCoords: c.customerLat != null && c.customerLng != null,
      upcoming: c.urgency === 'upcoming',
      arrived: arrivedKeys.has(`${c.id}:${c.phase}`),
    });
    // Ochiq to'xtashlar: rejada — jim, rejadan oshgan — signal.
    const pauses = await openPausesForCompany(this.orderRepo.manager, companyId, now);
    const returning = await returningTripsForCompany(this.orderRepo.manager, companyId, now);
    const [faults, returnRequests, returnedToday] = await Promise.all([
      openFaults(this.orderRepo.manager, companyId),
      this.orderRepo.manager.find(OrderReturnRequest, {
        where: { companyId, resolvedAt: IsNull() },
        order: { createdAt: 'ASC' },
      }),
      this.returnedToday(
        companyId,
        dayStart,
        [...queue.pickup, ...queue.delivery].map((c) => c.id),
      ),
    ]);
    const nameOf = new Map(drivers.map((d) => [d.id, d.fullName]));
    for (const c of [...queue.pickup, ...queue.delivery]) {
      const r = returnedToday.get(`${c.id}:${c.phase}`);
      if (r) {
        c.returned = {
          driverId: r.driver_id,
          driverName: nameOf.get(r.driver_id) ?? null,
          reason: r.reason,
          note: r.note,
          at: new Date(r.created_at).toISOString(),
        };
      }
    }
    const attention = logisticsAttention({
      now,
      limits,
      queue: [...queue.pickup, ...queue.delivery].map(toAttention),
      drivers: driverRows.map((d) => ({
        id: d.workerId,
        name: d.workerName,
        phone: d.phone,
        presence: d.presence,
        away: d.away,
        onDuty: isOnDuty({ presence: d.presence, source: d.presenceSource ?? null }),
        lastSeenAt: d.location ? new Date(d.location.at) : null,
        lastSeenSource: d.location?.source ?? null,
        paused: pauses.get(d.workerId)?.status === 'active',
        pauseOverrun:
          pauses.get(d.workerId)?.status === 'overrun' ? pauses.get(d.workerId)! : null,
        orders: [...d.pickup.orders, ...d.delivery.orders].map(toAttention),
      })),
      returnRequests,
      faults,
    });

    // Bugungi reja: bajarilgani + hali qilinishi kerak bo'lgan (bugungi va
    // kechikkan). Kelgusi kunlarning ishi bugungi rejaga kirmaydi.
    const dueToday = allCards.filter(
      (c) => c.urgency === 'overdue' || c.urgency === 'today',
    ).length;

    // Nechta haydovchi kerak: bugun (va kechikkan, vaqtsiz) hali borilishi
    // kerak bo'lgan manzillar — kelgusi kun ishi kirmaydi.
    const onDutyIds = new Set(
      driverRows
        .filter((d) => isOnDuty({ presence: d.presence, source: d.presenceSource ?? null }))
        .map((d) => d.workerId),
    );
    const [toH, toM] = dispatchRules.to.split(':').map(Number);
    const finishing = [...onDutyIds].filter((id) => lastOrdersIds.has(id)).length;
    const demand = driverDemand({
      stops: allCards.filter(
        (c) => c.urgency !== 'upcoming' && isPendingStop(c.phase, c.step),
      ).length,
      cycle: await this.stopCycle(companyId),
      // Oxirgi buyurtmalarini tugatayotgan haydovchi kechki rejaga kirmaydi.
      onDuty: onDutyIds.size - finishing,
      finishing,
      callable: driverRows.filter((d) => d.presence !== 'left' && !onDutyIds.has(d.workerId))
        .length,
      now,
      dayEnd: atMinuteOf(workDate, toH * 60 + toM || 24 * 60),
      dayEndLabel: dispatchRules.to,
    });

    return {
      summary,
      today: {
        done: done.pickedUp + done.delivered,
        pickedUp: done.pickedUp,
        delivered: done.delivered,
        planned: done.pickedUp + done.delivered + dueToday,
      },
      limits,
      attention,
      demand,
      // To'xtash holati taxtada ko'rinsin: «yo'lda» emas, «to'xtashda».
      drivers: driverRows.map((d) => ({
        ...d,
        pause: pauses.get(d.workerId) ?? null,
        returning: returning.get(d.workerId) ?? null,
        // Unga yangi ish berilmaydi (tavsiya va «kimga berish» ro'yxati).
        broken: faults.some((f) => f.driverId === d.workerId && blocksDriver(f)),
      })),
      failedVisits: await this.withFailedVisitDrivers(companyId, failedVisits),
      unassigned: {
        pickup: sortCards(queue.pickup),
        delivery: sortCards(queue.delivery),
      },
      refreshedAt: now.toISOString(),
    };
  }

  /** Kim borgani va izohi — `order_driver_returns` dagi oxirgi yozuvdan. */
  private async withFailedVisitDrivers<
    T extends { order: { id: string }; driverName: string | null; note: string | null },
  >(companyId: string, rows: T[]): Promise<T[]> {
    if (rows.length === 0) return rows;
    const found: { order_id: string; full_name: string | null; note: string | null }[] =
      await this.orderRepo.query(
        `SELECT DISTINCT ON (r.order_id) r.order_id, u.full_name, r.note
           FROM order_driver_returns r
           LEFT JOIN users u ON u.id = r.driver_id
          WHERE r.company_id = $1 AND r.order_id = ANY($2::uuid[])
          ORDER BY r.order_id, r.created_at DESC`,
        [companyId, rows.map((r) => r.order.id)],
      );
    const byOrder = new Map(found.map((f) => [f.order_id, f]));
    return rows.map((r) => ({
      ...r,
      driverName: byOrder.get(r.order.id)?.full_name ?? null,
      note: byOrder.get(r.order.id)?.note ?? null,
    }));
  }

  /**
   * Bugun buyurtma jurnalida amali bor haydovchilar. Davomat bilan bir xil
   * qoida (`AttendanceService.workActivity`): `created_at` mintaqasiz
   * ustun, chegaralar sessiya mintaqasiga o'giriladi.
   */
  /**
   * Bitta manzilga ketadigan vaqt (`stopCycleMinutes`): oxirgi 30 kunda
   * haydovchining bir kundagi ketma-ket ikki tashrifi orasi.
   */
  private async stopCycle(companyId: string) {
    const hit = this.cycleCache.get(companyId);
    if (hit && Date.now() - hit.at < STOP_CYCLE_CACHE_MS) return hit.value;
    const rows: { m: string }[] = await this.orderRepo.manager.query(
      `SELECT EXTRACT(EPOCH FROM (t - prev)) / 60 AS m FROM (
         SELECT t, LAG(t) OVER (PARTITION BY driver_id, (t + interval '5 hours')::date ORDER BY t) AS prev
           FROM (SELECT driver_id, COALESCE(arrived_at, button_at) AS t
                   FROM order_visits
                  WHERE company_id = $1 AND driver_id IS NOT NULL
                    AND COALESCE(arrived_at, button_at) >= now() - interval '30 days') v
       ) x WHERE prev IS NOT NULL`,
      [companyId],
    );
    const value = stopCycleMinutes(rows.map((r) => Number(r.m)));
    this.cycleCache.set(companyId, { at: Date.now(), value });
    return value;
  }

  /** Taxtadagi tashrif belgilari — `orderId:leg` bo'yicha (`boardVisit`). */
  private async boardVisits(companyId: string, orderIds: string[]) {
    const map = new Map<string, BoardVisit>();
    // Mijozga yetib kelgan bosqichlar — «yo'lda qotib qoldi» ularni sanamaydi.
    const arrived = new Set<string>();
    if (!orderIds.length) return { map, arrived };
    const rows = await this.orderRepo.manager.find(OrderVisit, {
      where: { companyId, orderId: In(orderIds) },
    });
    for (const v of rows) {
      const b = boardVisit(v);
      if (b) map.set(`${v.orderId}:${v.leg}`, b);
      if (visitArrivedAt(v)) arrived.add(`${v.orderId}:${v.leg}`);
    }
    return { map, arrived };
  }

  private async driverActivityToday(
    companyId: string,
    workDate: string,
    userIds: string[],
  ): Promise<Map<string, Date>> {
    if (!userIds.length) return new Map();
    const rows: { user_id: string; at: Date }[] = await this.orderRepo.manager.query(
      `SELECT performed_by_id AS user_id,
              MAX(created_at) AT TIME ZONE current_setting('TimeZone') AS at
         FROM order_activity_logs
        WHERE company_id = $1
          AND performed_by_id = ANY($2::uuid[])
          AND created_at >= ($3::timestamptz AT TIME ZONE current_setting('TimeZone'))
          AND created_at < ($4::timestamptz AT TIME ZONE current_setting('TimeZone'))
        GROUP BY performed_by_id`,
      [
        companyId,
        userIds,
        atMinuteOf(workDate, 0).toISOString(),
        atMinuteOf(addDays(workDate, 1), 0).toISOString(),
      ],
    );
    return new Map(rows.map((r) => [r.user_id, new Date(r.at)]));
  }

  /**
   * Bugun ish kunini TUGATGAN payt — safar «Ishdan ketdim» (`checkout`) yoki
   * mashinani «Topshirish» (`released`) bilan yopilgan (`driverPresence`).
   */
  /** Bugun qaytarilgan navbat buyurtmalari — har buyurtma × tur bo'yicha oxirgisi. */
  private async returnedToday(
    companyId: string,
    dayStart: Date,
    orderIds: string[],
  ): Promise<
    Map<string, { driver_id: string; reason: string | null; note: string | null; created_at: Date }>
  > {
    const out = new Map<
      string,
      { driver_id: string; reason: string | null; note: string | null; created_at: Date }
    >();
    if (!orderIds.length) return out;
    const rows: {
      order_id: string;
      leg: string;
      driver_id: string;
      reason: string | null;
      note: string | null;
      created_at: Date;
    }[] = await this.orderRepo.manager.query(
      `SELECT DISTINCT ON (order_id, leg) order_id, leg, driver_id, reason, note, created_at
         FROM order_driver_returns
        WHERE company_id = $1 AND created_at >= $2 AND order_id = ANY($3::uuid[])
        ORDER BY order_id, leg, created_at DESC`,
      [companyId, dayStart, orderIds],
    );
    for (const r of rows) out.set(`${r.order_id}:${r.leg}`, r);
    return out;
  }

  private async driverDayEnded(
    companyId: string,
    dayStart: Date,
    userIds: string[],
  ): Promise<Map<string, Date>> {
    if (!userIds.length) return new Map();
    const rows: { driver_id: string; at: Date }[] = await this.orderRepo.manager.query(
      `SELECT driver_id, MAX(ended_at) AS at FROM driver_trips
        WHERE company_id = $1 AND driver_id = ANY($2::uuid[])
          AND ended_at >= $3 AND end_reason IN ('checkout', 'released')
        GROUP BY driver_id`,
      [companyId, userIds, dayStart.toISOString()],
    );
    return new Map(rows.map((r) => [r.driver_id, new Date(r.at)]));
  }

  /**
   * Bugun haydovchi BAJARGAN ishlar: olib kelingan (sexga topshirilgan)
   * va yetkazilgan buyurtmalar, haydovchi bo'yicha.
   */
  private async driverDoneToday(
    companyId: string,
    dayStart: Date,
  ): Promise<{ pickedUp: number; delivered: number; byDriver: Map<string, number> }> {
    const rows: { driver_id: string; kind: 'pickup' | 'delivery'; n: number }[] =
      await this.orderRepo.manager.query(
        `SELECT driver_id, 'pickup' AS kind, COUNT(*)::int AS n
           FROM orders
          WHERE company_id = $1 AND fulfillment_mode::text = $3 AND pickup_mode::text = $4
            AND driver_id IS NOT NULL AND picked_up_at >= $2
            -- Tsexga topshirilgan, lekin qabul tasdiqlanmagan — hali «bajarildi» emas.
            AND NOT (status::text = 'pending_intake' AND intake_reason::text = 'pickup')
          GROUP BY driver_id
         UNION ALL
         SELECT delivery_driver_id, 'delivery', COUNT(*)::int
           FROM orders
          WHERE company_id = $1 AND fulfillment_mode::text = $3 AND delivery_mode::text = $4
            AND delivery_driver_id IS NOT NULL AND delivered_at >= $2
          GROUP BY delivery_driver_id`,
        [
          companyId,
          dayStart.toISOString(),
          OrderFulfillmentMode.WORKSHOP,
          OrderLogisticsMode.DRIVER,
        ],
      );
    const byDriver = new Map<string, number>();
    let pickedUp = 0;
    let delivered = 0;
    for (const r of rows) {
      byDriver.set(r.driver_id, (byDriver.get(r.driver_id) ?? 0) + r.n);
      if (r.kind === 'pickup') pickedUp += r.n;
      else delivered += r.n;
    }
    return { pickedUp, delivered, byDriver };
  }

  /** Doska, «Umumiy» va signallar uchun umumiy ma'lumot: bir marta o'qiladi. */
  private async workshopData() {
    const companyId = this.tenantService.requireCompanyId();
    const manager = this.itemRepo.manager;
    const now = new Date();
    const lines = await companyWashLines(manager, companyId);
    const areaNames = await loadPlaceAreaNames(manager, companyId);
    const allStaff = await loadWorkshopStaff(manager, companyId);
    const { items, pace } = await loadWorkshopItems(
      manager,
      companyId,
      now.getTime(),
    );
    const team = await loadWorkshopTeam(
      manager,
      companyId,
      allStaff,
      items,
      lines,
      now,
    );
    const known = new Set(allStaff.map((w) => w.id));
    const missing = new Set(
      items.flatMap(({ item, step }) =>
        step === 'washing' || step === 'packaging'
          ? holdersOf(item, step === 'washing' ? 'wash' : 'pack')
              .map((h) => h.workerId)
              .filter((id) => !known.has(id))
          : [],
      ),
    );
    // `isActive` filtrisiz: bloklangan xodimning buyumi egasiz ko'rinmasin.
    const gone = missing.size
      ? await this.userRepo.find({
          where: { companyId, id: In([...missing]) },
          select: ['id', 'fullName', 'phone', 'isActive'],
        })
      : [];
    return {
      companyId,
      now,
      lines,
      areaNames,
      allStaff,
      items,
      pace,
      team,
      others: [...allStaff, ...gone].map((u) => ({
        id: u.id,
        fullName: u.fullName,
        phone: u.phone,
        isActive: known.has(u.id) || (u as User).isActive,
      })),
      doneToday: await workshopDoneToday(manager, companyId, now),
      catalog: await workshopCatalog(manager, companyId),
    };
  }

  /**
   * Sex: yuvuvchi va qadoqlovchi — kim ishlayapti, navbat.
   * `washLine` — bo'lim id'si yoki `none` (bo'limsiz buyumlar). Filtr
   * serverda: plitkalar, navbat va jamoa bitta to'plamdan sanaladi.
   */
  async getWorkshop(washLine?: string) {
    return this.workshopView(await this.workshopData(), washLine);
  }

  /** «Sex → Umumiy»: bo'limlar yonma-yon va buyurtmalar kesimi. */
  async getWorkshopOverview() {
    const data = await this.workshopData();
    const lineOf = (item: OrderItem) =>
      washLineOf(item.service, data.lines)?.id ?? 'none';
    const stray = data.items.some(({ item }) => lineOf(item) === 'none');
    // Bo'limi yo'q korxonada — bitta «Sex»; aks holda bo'limsizlar faqat bor bo'lsa.
    const lines = !data.lines.length
      ? [{ id: 'all', name: null }]
      : [...data.lines, ...(stray ? [{ id: 'none', name: null }] : [])];
    return {
      lines: lines.map(({ id, name }) => {
        const view = this.workshopView(data, id === 'all' ? undefined : id);
        return {
          id,
          name,
          steps: view.steps,
          hasWork: view.hasWork,
          signals: view.signals.length,
        };
      }),
      ...(await loadWorkshopOrders(this.itemRepo.manager, {
        ...data,
        waiting: workshopStartsOf({ ...data, staff: data.allStaff }).waiting,
        staffOf: (job, entry) => data.team.staffOf(job, entry),
      })),
      forecast: await loadWorkshopForecast(this.itemRepo.manager, {
        ...data,
        lines,
        lineIdOf: (id) =>
          !data.lines.length
            ? 'all'
            : (data.lines.find((l) => l.id === id)?.id ?? 'none'),
      }),
      refreshedAt: data.now.toISOString(),
    };
  }

  /** Xodimning bosh sahifasi: o'zi ishlaydigan bo'limlar (`myWorkshop`). */
  /** «Buyumlar» va «Joylar»: doska ma'lumotining kerakli qismi (jamoa, tarixsiz). */
  private async itemListData(user: AuthUser): Promise<ItemListData> {
    const companyId = this.tenantService.requireCompanyId();
    const manager = this.itemRepo.manager;
    const now = new Date();
    const [lines, { items, pace }] = await Promise.all([
      companyWashLines(manager, companyId),
      loadWorkshopItems(manager, companyId, now.getTime()),
    ]);
    const { waiting } = workshopStartsOf({
      items,
      pace,
      lines,
      staff: [],
      now,
    });
    return {
      companyId,
      now,
      lines,
      items,
      pace,
      waiting: new Set(waiting.map((w) => w.item.id)),
      viewer: {
        id: user.userId,
        worker: ![
          UserRole.COMPANY_ADMIN,
          UserRole.MANAGER,
          UserRole.OPERATOR,
        ].includes(user.role),
      },
    };
  }

  async getWorkshopItems(user: AuthUser) {
    const data = await this.itemListData(user);
    const { rows } = await loadItemList(this.itemRepo.manager, data);
    return {
      items: rows,
      lines: data.lines.map(({ id, name }) => ({ id, name })),
      refreshedAt: data.now.toISOString(),
    };
  }

  async getWorkshopItem(itemId: string, user: AuthUser) {
    const card = await loadItemCard(
      this.itemRepo.manager,
      await this.itemListData(user),
      itemId,
    );
    if (!card) throw new NotFoundException('Buyum hozir tsexda emas');
    return card;
  }

  getWorkshopPlaces() {
    return loadPlaceMap(
      this.itemRepo.manager,
      this.tenantService.requireCompanyId(),
    );
  }

  async getMyWorkshop(user: AuthUser) {
    const data = await this.workshopData();
    return myWorkshop(this.itemRepo.manager, user.userId, data, (lineId) =>
      this.workshopView(data, lineId === 'all' ? undefined : lineId),
    );
  }

  /** Xodimning «Bo'lim haqida» sahifasi (`workshopAbout`). */
  async getWorkshopAbout(user: AuthUser, lineId: string) {
    const data = await this.workshopData();
    const company = await this.itemRepo.manager.findOne(Company, {
      where: { id: data.companyId },
      select: [
        'id',
        'fieldRules',
        'intakeLocations',
        'dryingLocations',
        'packagingRacks',
        'placeAreas',
        'washLines',
      ],
    });
    const about = workshopAbout(data, company ?? {}, user.userId, lineId);
    if (!about) throw new NotFoundException('Bo‘lim topilmadi');
    return about;
  }

  /** «Umumiy → Tahlil»: bir hafta yakuni va bo'limlarning 30 kunlik odati. */
  async getWorkshopWeek(week?: string) {
    const companyId = this.tenantService.requireCompanyId();
    const [data, lines] = await Promise.all([
      loadWorkshopWeek(this.itemRepo.manager, companyId, week),
      this.getWorkshopAnalysis(),
    ]);
    return { ...data, lines };
  }

  /** Bo'limlar tahlili: qayerda va nega kutilyapti (`loadWorkshopAnalysis`). */
  getWorkshopAnalysis() {
    return loadWorkshopAnalysis(
      this.itemRepo.manager,
      this.tenantService.requireCompanyId(),
    );
  }

  private workshopView(
    data: Awaited<ReturnType<OperationsService['workshopData']>>,
    washLine?: string,
  ) {
    const { lines, areaNames, allStaff, others, team } = data;
    const lineIds = lines.map((l) => l.id);
    const lineFilter =
      washLine === 'none' || (washLine && lineIds.includes(washLine))
        ? washLine
        : null;

    // Bo'lim tanlanganda — shu bo'limni o'z navbatida ko'radigan xodimlar
    // (navbatlardagi `visibleWashLines` qoidasi bilan bir xil). Bo'limsiz
    // buyumni hamma ko'radi.
    const coversLine = (
      worker: (typeof allStaff)[number],
      side: 'wash' | 'pack',
    ) => {
      if (!lineFilter || lineFilter === 'none') return true;
      const seen = visibleWashLines(worker, side, allStaff, lineIds);
      return !seen || seen.includes(lineFilter);
    };
    // Ikkala ishni qiladigan xodim ikkala ro'yxatda.
    const washers = allStaff.filter((u) => workshopSidesOf(u).includes('wash'));
    const packagers = allStaff.filter((u) =>
      workshopSidesOf(u).includes('pack'),
    );
    const washCovers = new Set(
      washers.filter((u) => coversLine(u, 'wash')).map((u) => u.id),
    );
    const packCovers = new Set(
      packagers.filter((u) => coversLine(u, 'pack')).map((u) => u.id),
    );

    const now = data.now.getTime();
    const inLine = (service: OrderItem['service'] | undefined) =>
      !lineFilter || (washLineOf(service, lines)?.id ?? 'none') === lineFilter;
    const live = data.items.filter(({ item }) => inLine(item.service));
    const liveOf = new Map(live.map((l) => [l.item.id, l]));
    const activeItems = live.map((l) => l.item);

    type ItemCard = {
      itemId: string;
      shortId: string;
      orderId: string;
      orderNumber: number;
      serviceName: string;
      /** Bo'lim nomi; korxonada bo'lim bo'lmasa yoki xizmatga berilmagan — null. */
      washLineName: string | null;
      customerName: string;
      itemStatus: OrderLifecycleStatus;
      /** Buyum hozir qayerda — yagona qoida (`item-step.util.ts`). */
      step: ItemStep | null;
      /** Hozirgi yoki quriganidan keyingi qo'shimcha ish; `null` — yo'q. */
      nextWork: string | null;
      isRewash: boolean;
      orderType: string;
      isUrgent: boolean;
      urgentReason: string | null;
      promisedAt: string | null;
      deliveryScheduledAt: string | null;
      deadlineAt: string | null;
      urgency: Urgency;
      updatedAt: string;
      durationMinutes: number;
      isStuck: boolean;
      /** Shu turdagi buyum shu ishda odatda qancha turadi; tarix kam bo'lsa `null`. */
      usualMinutes: number | null;
      /** Sexdagi joy, quritish joyi va javon raqami. */
      intakeLocation: string | null;
      dryingLocation: string | null;
      rackNumber: string | null;
      intakeAreaName: string | null;
      dryingAreaName: string | null;
      rackAreaName: string | null;
      /** Quritish holati (Asosiy doska); `null` — hali yuvilmagan. */
      washedAt: string | null;
      /** `null` yoki = washedAt — quritish kutilmaydi (buyum turida vaqt yo‘q). */
      dryReadyAt: string | null;
      /** Buyum turining odatdagi quritish vaqti. */
      dryingMinutes: number | null;
      isLead?: boolean;
      share?: string | null;
      area?: string | null;
      quantity?: number | null;
      unitType?: string | null;
      workerIds?: string[];
      /** Jamoa a’zolarining ulushi (dialogda foiz ko‘rsatish uchun). */
      workerShares?: { workerId: string; share: string }[];
      leadWorkerId?: string | null;
    };

    const stepOf = (item: OrderItem) => liveOf.get(item.id)?.step ?? null;

    const enrich = (
      item: OrderItem,
      extras: Partial<ItemCard> = {},
    ): ItemCard => {
      const updatedAt = item.updatedAt.toISOString();
      const stageStart =
        item.itemStatus === OrderLifecycleStatus.WASHING
          ? (item.washingStartedAt ?? item.updatedAt)
          : item.itemStatus === OrderLifecycleStatus.PACKAGING
            ? (item.packagingStartedAt ?? item.updatedAt)
            : item.itemStatus === OrderLifecycleStatus.WASHED
              ? (item.washedAt ?? item.updatedAt)
              : (item.queuedAt ?? item.updatedAt);
      const durationMinutes = elapsedMinutesSince(stageStart, now) ?? 0;
      const { work, delay } = liveOf.get(item.id)!;
      const deadline = item.order ? effectiveDeadline(item.order) : null;
      return {
        itemId: item.id,
        shortId: item.shortId,
        orderId: item.orderId,
        orderNumber: item.order?.orderNumber ?? 0,
        serviceName: item.service?.name ?? '—',
        washLineName: washLineOf(item.service, lines)?.name ?? null,
        customerName: item.order?.customer?.fullName ?? '—',
        itemStatus: item.itemStatus,
        step: stepOf(item),
        // Quriyotgan buyum qaysi ishga boradi: «Dazmol»; `null` — qadoqlashga.
        nextWork: work?.name ?? null,
        isRewash: Boolean(item.isRewash),
        orderType: item.order?.orderType ?? 'standard',
        isUrgent: Boolean(item.order?.isUrgent),
        urgentReason: item.order?.urgentReason ?? null,
        promisedAt: item.order?.promisedAt
          ? item.order.promisedAt.toISOString()
          : null,
        deliveryScheduledAt: item.order?.deliveryScheduledAt
          ? item.order.deliveryScheduledAt.toISOString()
          : null,
        deadlineAt: deadline ? deadline.toISOString() : null,
        urgency: deadlineUrgencyOf(deadline),
        // Jismoniy joylar — doskada buyumni topish uchun.
        intakeLocation: intakePlaceOf(item, item.order),
        dryingLocation: item.dryingLocation ?? null,
        rackNumber: item.rackNumber ?? null,
        ...areaNames(item),
        washedAt: item.washedAt ? item.washedAt.toISOString() : null,
        dryReadyAt: item.dryReadyAt ? item.dryReadyAt.toISOString() : null,
        dryingMinutes: item.service?.dryingMinutes ?? null,
        area: item.area ?? null,
        quantity: item.quantity ?? null,
        unitType: item.service?.unitType ?? null,
        updatedAt,
        durationMinutes,
        isStuck: delay?.late ?? false,
        usualMinutes: delay?.usual ?? null,
        ...extras,
      };
    };

    const sortItems = (cards: ItemCard[]) =>
      cards.sort((a, b) => {
        const byDeadline = compareByQueueOrder(
          {
            urgency: a.urgency,
            isUrgent: a.isUrgent,
            orderType: a.orderType,
            deadlineAt: a.deadlineAt,
          },
          {
            urgency: b.urgency,
            isUrgent: b.isUrgent,
            orderType: b.orderType,
            deadlineAt: b.deadlineAt,
          },
        );
        if (byDeadline !== 0) return byDeadline;
        if (a.isStuck !== b.isStuck) return a.isStuck ? -1 : 1;
        return a.durationMinutes - b.durationMinutes;
      });

    const washQueued: ItemCard[] = [];
    const packQueued: ItemCard[] = [];
    const drying: ItemCard[] = [];
    const extra: ItemCard[] = [];

    type WorkerBucket = {
      workerId: string;
      workerName: string;
      phone: string;
      /** Bloklangan yoki bu ishga ruxsati olingan: yangi ish olmaydi, lekin buyum qo'lida. */
      inactive: 'blocked' | 'no_access' | null;
      items: ItemCard[];
    };
    const bucketsOf = (staff: typeof allStaff) =>
      new Map<string, WorkerBucket>(
        staff.map((w) => [
          w.id,
          {
            workerId: w.id,
            workerName: w.fullName,
            phone: w.phone,
            inactive: null,
            items: [],
          },
        ]),
      );
    const washerMap = bucketsOf(washers);
    const packagerMap = bucketsOf(packagers);
    // Xodimi yozilmagan buyum ham doskada turadi: ilgari u jim yo'qolib,
    // sahifaning bir joyida 0, ikkinchisida 4 chiqardi (egasi, 2026-12-20).
    const unheld = { wash: [] as ItemCard[], pack: [] as ItemCard[] };

    const inHand = activeItems.flatMap((item) => {
      const step = stepOf(item);
      const side =
        step === 'washing' ? 'wash' : step === 'packaging' ? 'pack' : null;
      return side
        ? [{ item, side, holders: holdersOf(item, side) } as const]
        : [];
    });
    for (const { item, side, holders } of inHand) {
      const map = side === 'wash' ? washerMap : packagerMap;
      const known = holders.filter((h) => {
        if (map.has(h.workerId)) return true;
        const user = others.find((u) => u.id === h.workerId);
        if (!user) return false;
        map.set(user.id, {
          workerId: user.id,
          workerName: user.fullName,
          phone: user.phone,
          inactive: user.isActive ? 'no_access' : 'blocked',
          items: [],
        });
        return true;
      });
      if (!known.length) {
        unheld[side].push(enrich(item));
        continue;
      }
      for (const h of known) {
        map.get(h.workerId)!.items.push(
          enrich(item, {
            isLead: h.isLead,
            share: h.share,
            workerIds: holders.map((x) => x.workerId),
            workerShares: holders.map((x) => ({
              workerId: x.workerId,
              share: x.share ?? (holders.length === 1 ? '1' : '0'),
            })),
            leadWorkerId: holders.find((x) => x.isLead)?.workerId ?? null,
          }),
        );
      }
    }
    for (const item of activeItems) {
      const step = stepOf(item);
      if (step === 'wash_queue') washQueued.push(enrich(item));
      else if (step === 'drying') drying.push(enrich(item));
      else if (step === 'pack_queue') packQueued.push(enrich(item));
      else if (step === 'before_work' || step === 'after_work') {
        extra.push(enrich(item));
      }
    }

    const mapWorkers = (map: Map<string, WorkerBucket>) =>
      [...map.values()]
        .map((b) => ({
          workerId: b.workerId,
          workerName: b.workerName,
          phone: b.phone,
          inactive: b.inactive,
          status:
            b.items.length === 0 ? ('idle' as const) : ('working' as const),
          activeCount: b.items.length,
          items: sortItems(b.items),
        }))
        .sort(compareWorkshopLoad);

    // Boshqa bo'lim xodimi shu bo'lim buyumida jamoada bo'lsa ham ko'rinadi.
    const washerRows = mapWorkers(washerMap).filter(
      (w) => washCovers.has(w.workerId) || w.activeCount > 0,
    );
    const packagerRows = mapWorkers(packagerMap).filter(
      (p) => packCovers.has(p.workerId) || p.activeCount > 0,
    );

    // Hamma son BITTA to'plamdan: buyumlardan, xodim qatorlaridan emas.
    const cards = [
      ...washQueued,
      ...packQueued,
      ...drying,
      ...extra,
      ...inHand.map(({ item }) => enrich(item)),
    ];
    const steps = Object.fromEntries(
      ITEM_STEPS.map((step) => [
        step,
        cards.filter((c) => c.step === step).length,
      ]),
    ) as Record<ItemStep, number>;
    const byKind = new Map<string, WorkshopKindRow>();
    const kindRow = (key: string, name: string, itemKind: string | null) => {
      const known = byKind.get(key);
      if (known) return known;
      const row: WorkshopKindRow = {
        key,
        name,
        itemKind,
        steps: {},
        works: [],
        workActive: 0,
        hasWork: false,
        hasDrying: false,
        doneToday: 0,
      };
      byKind.set(key, row);
      return row;
    };
    for (const { item, kindKey, kindName, step, work, works } of live) {
      if (!step || !kindKey) continue;
      const row = kindRow(kindKey, kindName, item.service?.itemKind ?? null);
      row.steps[step] = (row.steps[step] ?? 0) + 1;
      if (step === 'before_work' || step === 'after_work') {
        row.hasWork = true;
        if (work && !row.works.includes(work.name)) row.works.push(work.name);
        if (works.some((w) => !w.doneAt)) row.workActive += 1;
      }
      if (step === 'drying') row.hasDrying = true;
    }
    const done = data.doneToday.filter((d) => inLine(d.service));
    const packedToday = done.filter((d) => d.side === 'pack');
    for (const d of packedToday) {
      kindRow(d.kindKey, d.kindName, d.itemKind).doneToday += d.count;
    }
    const catalog = data.catalog.filter((s) => inLine(s.service));
    for (const s of catalog) {
      const row = byKind.get(s.kindKey);
      if (!row) continue;
      row.hasWork ||= s.hasWork;
      row.hasDrying ||= s.hasDrying;
    }
    const inWork = (row: WorkshopKindRow) =>
      Object.values(row.steps).reduce((n, v) => n + (v ?? 0), 0);
    const countDone = (rows: typeof done) =>
      rows.reduce((n, d) => n + d.count, 0);

    // Bosqichdagi eng uzoq kutish va «uzoq turib qoldi»lar — kartochkalar uchun.
    const oldest: Partial<Record<ItemStep, number>> = {};
    const late: Partial<Record<ItemStep, number>> = {};
    for (const { step, delay } of live) {
      if (!step || !delay) continue;
      oldest[step] = Math.max(oldest[step] ?? 0, delay.minutes);
      if (delay.late) late[step] = (late[step] ?? 0) + 1;
    }
    const dryingLeft = live
      .filter((l) => l.step === 'drying' && l.item.dryReadyAt)
      .map((l) =>
        Math.max(0, Math.round((+l.item.dryReadyAt! - now) / 60_000)),
      );

    const entryOf = (id: string) => liveOf.get(id)!;
    const signalItem = (entry: LiveItem): SignalItem => {
      const side =
        entry.step === 'washing'
          ? 'wash'
          : entry.step === 'packaging'
            ? 'pack'
            : null;
      const started = entry.works.find((w) => !w.doneAt)?.workerId;
      const ids = side
        ? holdersOf(entry.item, side).map((h) => h.workerId)
        : started
          ? [started]
          : [];
      return {
        itemId: entry.item.id,
        shortId: entry.item.shortId,
        orderId: entry.item.orderId,
        kindKey: entry.kindKey,
        kindName: entry.kindName,
        step: entry.step,
        delay: entry.delay,
        workName: entry.work?.name ?? null,
        workers: ids.flatMap(
          (id) => others.find((u) => u.id === id)?.fullName ?? [],
        ),
      };
    };
    const signals = lineSignals({
      items: live.filter((l) => l.step).map(signalItem),
      unheld: {
        wash: unheld.wash.map((c) => signalItem(entryOf(c.itemId))),
        pack: unheld.pack.map((c) => signalItem(entryOf(c.itemId))),
      },
      inactive: (['wash', 'pack'] as const).flatMap((job) =>
        (job === 'wash' ? washerRows : packagerRows).flatMap((w) =>
          w.inactive && w.activeCount
            ? [
                {
                  worker: w.workerName,
                  reason: w.inactive,
                  job,
                  count: w.activeCount,
                },
              ]
            : [],
        ),
      ),
      staffOf: (job, item) => team.staffOf(job, entryOf(item.itemId)),
    });

    const rewashCount = cards.filter((c) => c.isRewash).length;
    const stuckCount = cards.filter((c) => c.isStuck).length;

    // Bloklangan xodim «jami» va «eng band»ga kirmaydi — unga ish berilmaydi.
    const ownWashers = washerRows.filter((w) => !w.inactive);
    const ownPackagers = packagerRows.filter((p) => !p.inactive);
    const busiestWasher = pickBusiest(ownWashers);
    const busiestPackager = pickBusiest(ownPackagers);

    const summary = {
      washersTotal: ownWashers.length,
      washersWorking: ownWashers.filter((w) => w.status === 'working').length,
      washersIdle: ownWashers.filter((w) => w.status === 'idle').length,
      packagersTotal: ownPackagers.length,
      packagersWorking: ownPackagers.filter((p) => p.status === 'working')
        .length,
      packagersIdle: ownPackagers.filter((p) => p.status === 'idle').length,
      washQueued: washQueued.length,
      washing: steps.washing,
      packQueued: packQueued.length,
      packaging: steps.packaging,
      rewashCount,
      stuckCount,
      busiestWasherName: busiestWasher.count > 0 ? busiestWasher.name : null,
      busiestWasherItems: busiestWasher.count,
      busiestPackagerName:
        busiestPackager.count > 0 ? busiestPackager.name : null,
      busiestPackagerItems: busiestPackager.count,
    };

    return {
      summary,
      steps,
      byKind: [...byKind.values()].sort(
        (a, b) => inWork(b) - inWork(a) || a.name.localeCompare(b.name, 'uz'),
      ),
      signals,
      people: team.peopleOf(
        lineFilter && lineFilter !== 'none' ? lineFilter : null,
        live,
      ),
      oldest,
      late,
      drying: {
        soon: dryingLeft.filter((m) => m <= DRYING_SOON_MINUTES).length,
        nextMinutes: dryingLeft.length ? Math.min(...dryingLeft) : null,
      },
      doneToday: {
        wash: countDone(done.filter((d) => d.side === 'wash')),
        pack: countDone(packedToday),
      },
      /** Shu bo'limda qo'shimcha ishi bor buyum turi bormi — ustun kerakmi. */
      hasWork:
        catalog.some((s) => s.hasWork) ||
        steps.before_work + steps.after_work > 0,
      washers: washerRows,
      packagers: packagerRows,
      unheld: { wash: sortItems(unheld.wash), pack: sortItems(unheld.pack) },
      queues: {
        wash: sortItems(washQueued).slice(0, 50),
        pack: sortItems(packQueued).slice(0, 50),
        drying: sortItems(drying).slice(0, 50),
        extra: sortItems(extra).slice(0, 50),
      },
      washLines: lines,
      washLine: lineFilter,
      refreshedAt: new Date().toISOString(),
    };
  }
}
