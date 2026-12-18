import { loadPlaceAreaNames } from '../../common/utils/place-area-names.util';
import { pendingWorkSql } from '../../common/utils/item-works.util';
import { intakePlaceOf } from '../../common/utils/intake-place.util';
import {
  visibleWashLines,
  workshopSidesOf,
} from '../../common/utils/workshop-labor.util';
import {
  companyWashLines,
  washLineOf,
} from '../../common/utils/workshop-worker';
import { dutyDateOf } from '../driver-tracking/driver-duty';
import { Injectable } from '@nestjs/common';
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
import { openPausesForCompany, returningTripsForCompany } from '../orders/trip-state.query';
import {
  elapsedMinutesSince,
  isStageStuck,
} from '../../common/utils/stage-timing.util';
import {
  compareByQueueOrder,
  deadlineUrgencyOf,
  effectiveDeadline,
  type DeadlineUrgency,
} from '../../common/utils/deadline-urgency.util';
import { TenantService } from '../../common/services/tenant.service';
import { Order } from '../../entities/order.entity';
import { OrderItem } from '../../entities/order-item.entity';
import { User } from '../../entities/user.entity';
import { Company } from '../../entities/company.entity';
import { AttendanceRecord } from '../../entities/attendance-record.entity';
import { VehicleAssignment } from '../../entities/vehicle-assignment.entity';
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

type Urgency = DeadlineUrgency;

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
        address: o.customer?.address ?? null,
        addressDetails: o.customer?.addressDetails ?? null,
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
        customerLat:
          o.customer?.locationLat != null ? Number(o.customer.locationLat) : null,
        customerLng:
          o.customer?.locationLng != null ? Number(o.customer.locationLng) : null,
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
      arrived: arrivedKeys.has(`${c.id}:${c.phase}`),
    });
    // Ochiq to'xtashlar: rejada — jim, rejadan oshgan — signal.
    const pauses = await openPausesForCompany(this.orderRepo.manager, companyId, now);
    const returning = await returningTripsForCompany(this.orderRepo.manager, companyId, now);
    const [returnRequests, returnedToday] = await Promise.all([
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
            -- Sexga topshirilgan, lekin qabul tasdiqlanmagan — hali «bajarildi» emas.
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

  /** Sex: yuvuvchi va qadoqlovchi — kim ishlayapti, navbat. */
  /**
   * `washLine` — bo'lim id'si yoki `none` (bo'limsiz buyumlar). Filtr
   * serverda: plitkalar, navbat va jamoa bitta to'plamdan sanaladi.
   */
  async getWorkshop(washLine?: string) {
    const companyId = this.tenantService.requireCompanyId();
    const lines = await companyWashLines(this.itemRepo.manager, companyId);
    const areaNames = await loadPlaceAreaNames(
      this.itemRepo.manager,
      companyId,
    );
    const lineIds = lines.map((l) => l.id);
    const lineFilter =
      washLine === 'none' || (washLine && lineIds.includes(washLine))
        ? washLine
        : null;

    const allStaff = await this.userRepo.find({
      where: {
        companyId,
        role: In([UserRole.WASHER, UserRole.PACKAGER]),
        isActive: true,
      },
      order: { fullName: 'ASC' },
      select: [
        'id',
        'fullName',
        'phone',
        'role',
        'workshopJobs',
      ],
    });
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

    const activeItems = await this.itemRepo
      .createQueryBuilder('item')
      .innerJoinAndSelect('item.order', 'order')
      .leftJoinAndSelect('order.customer', 'customer')
      .leftJoinAndSelect('item.service', 'service')
      .leftJoinAndSelect('item.washers', 'iw')
      .leftJoinAndSelect('iw.worker', 'iwWorker')
      .leftJoinAndSelect('item.packagers', 'ip')
      .leftJoinAndSelect('ip.worker', 'ipWorker')
      .where('item.companyId = :companyId', { companyId })
      .andWhere('order.fulfillmentMode = :workshopMode', {
        workshopMode: OrderFulfillmentMode.WORKSHOP,
      })
      .andWhere('item.itemStatus IN (:...statuses)', {
        statuses: [
          OrderLifecycleStatus.QUEUED,
          OrderLifecycleStatus.WASHING,
          OrderLifecycleStatus.WASHED,
          OrderLifecycleStatus.PACKAGING,
        ],
      })
      .orderBy('item.updatedAt', 'DESC')
      .getMany()
      .then((rows) =>
        lineFilter
          ? rows.filter(
              (item) =>
                (washLineOf(item.service, lines)?.id ?? 'none') === lineFilter,
            )
          : rows,
      );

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

    const now = Date.now();

    const enrich = (
      item: (typeof activeItems)[number],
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
      const active =
        item.itemStatus === OrderLifecycleStatus.WASHING ||
        item.itemStatus === OrderLifecycleStatus.PACKAGING;
      const queued =
        item.itemStatus === OrderLifecycleStatus.QUEUED ||
        item.itemStatus === OrderLifecycleStatus.WASHED;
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
        area: item.area ?? null,
        quantity: item.quantity ?? null,
        unitType: item.service?.unitType ?? null,
        updatedAt,
        durationMinutes,
        isStuck:
          (queued || active) &&
          isStageStuck(active ? 'active' : 'waiting', durationMinutes),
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

    // Qo'shimcha ishni kutayotgan buyum yuvish/qadoqlash navbatida emas.
    const atWork = new Set(
      (
        await this.itemRepo
          .createQueryBuilder('item')
          .select('item.id', 'id')
          .where('item.companyId = :companyId', { companyId })
          .andWhere(
            `((item.itemStatus = :queued AND ${pendingWorkSql('before_wash')})
              OR (item.itemStatus = :washed AND ${pendingWorkSql('after_wash')}))`,
            {
              queued: OrderLifecycleStatus.QUEUED,
              washed: OrderLifecycleStatus.WASHED,
            },
          )
          .getRawMany<{ id: string }>()
      ).map((row) => row.id),
    );

    const washQueued: ItemCard[] = [];
    const packQueued: ItemCard[] = [];

    type WorkerBucket = {
      workerId: string;
      workerName: string;
      phone: string;
      items: ItemCard[];
    };

    const washerMap = new Map<string, WorkerBucket>();
    for (const w of washers) {
      washerMap.set(w.id, {
        workerId: w.id,
        workerName: w.fullName,
        phone: w.phone,
        items: [],
      });
    }

    const packagerMap = new Map<string, WorkerBucket>();
    for (const p of packagers) {
      packagerMap.set(p.id, {
        workerId: p.id,
        workerName: p.fullName,
        phone: p.phone,
        items: [],
      });
    }

    for (const item of activeItems) {
      if (atWork.has(item.id)) continue;
      if (item.itemStatus === OrderLifecycleStatus.QUEUED) {
        washQueued.push(enrich(item));
      } else if (item.itemStatus === OrderLifecycleStatus.WASHING) {
        const approved = (item.washers ?? []).filter(
          (w) => w.approved !== false,
        );
        const workerIds = approved.map((w) => w.workerId);
        const leadWorkerId =
          approved.find((w) => w.isLead)?.workerId ?? item.workerId ?? null;
        if (approved.length === 0 && item.workerId) {
          const bucket = washerMap.get(item.workerId);
          if (bucket) {
            bucket.items.push(
              enrich(item, {
                isLead: true,
                share: null,
                workerIds: [item.workerId],
                workerShares: [{ workerId: item.workerId, share: '1' }],
                leadWorkerId: item.workerId,
              }),
            );
          }
        } else {
          for (const w of approved) {
            const bucket = washerMap.get(w.workerId);
            if (bucket) {
              bucket.items.push(
                enrich(item, {
                  isLead: Boolean(w.isLead),
                  share: w.share ?? null,
                  workerIds,
                  workerShares: approved.map((row) => ({
                    workerId: row.workerId,
                    share: row.share ?? '0',
                  })),
                  leadWorkerId,
                }),
              );
            }
          }
        }
      } else if (item.itemStatus === OrderLifecycleStatus.WASHED) {
        packQueued.push(enrich(item));
      } else if (item.itemStatus === OrderLifecycleStatus.PACKAGING) {
        const approved = (item.packagers ?? []).filter(
          (p) => p.approved !== false,
        );
        const workerIds = approved.map((p) => p.workerId);
        const leadWorkerId =
          approved.find((p) => p.isLead)?.workerId ?? item.packagerId ?? null;
        if (approved.length === 0 && item.packagerId) {
          const bucket = packagerMap.get(item.packagerId);
          if (bucket) {
            bucket.items.push(
              enrich(item, {
                isLead: true,
                share: null,
                workerIds: [item.packagerId],
                workerShares: [{ workerId: item.packagerId, share: '1' }],
                leadWorkerId: item.packagerId,
              }),
            );
          }
        } else {
          for (const p of approved) {
            const bucket = packagerMap.get(p.workerId);
            if (bucket) {
              bucket.items.push(
                enrich(item, {
                  isLead: Boolean(p.isLead),
                  share: p.share ?? null,
                  workerIds,
                  workerShares: approved.map((row) => ({
                    workerId: row.workerId,
                    share: row.share ?? '0',
                  })),
                  leadWorkerId,
                }),
              );
            }
          }
        }
      }
    }

    const mapWorkers = (map: Map<string, WorkerBucket>) =>
      [...map.values()]
        .map((b) => ({
          workerId: b.workerId,
          workerName: b.workerName,
          phone: b.phone,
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

    const washingItemIds = new Set<string>();
    for (const w of washerRows) {
      for (const item of w.items) washingItemIds.add(item.itemId);
    }
    const packagingItemIds = new Set<string>();
    for (const p of packagerRows) {
      for (const item of p.items) packagingItemIds.add(item.itemId);
    }

    const allActiveCards = [
      ...washQueued,
      ...packQueued,
      ...washerRows.flatMap((w) => w.items),
      ...packagerRows.flatMap((p) => p.items),
    ];
    // Unique by itemId for rewash/stuck counts
    const byId = new Map<string, ItemCard>();
    for (const c of allActiveCards) {
      if (!byId.has(c.itemId)) byId.set(c.itemId, c);
    }
    const uniqueCards = [...byId.values()];
    const rewashCount = uniqueCards.filter((c) => c.isRewash).length;
    const stuckCount = uniqueCards.filter((c) => c.isStuck).length;

    const busiestWasher = pickBusiest(washerRows);
    const busiestPackager = pickBusiest(packagerRows);

    const summary = {
      washersTotal: washerRows.length,
      washersWorking: washerRows.filter((w) => w.status === 'working').length,
      washersIdle: washerRows.filter((w) => w.status === 'idle').length,
      packagersTotal: packagerRows.length,
      packagersWorking: packagerRows.filter((p) => p.status === 'working')
        .length,
      packagersIdle: packagerRows.filter((p) => p.status === 'idle').length,
      washQueued: washQueued.length,
      washing: washingItemIds.size,
      packQueued: packQueued.length,
      packaging: packagingItemIds.size,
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
      washers: washerRows,
      packagers: packagerRows,
      queues: {
        wash: sortItems(washQueued).slice(0, 50),
        pack: sortItems(packQueued).slice(0, 50),
      },
      washLines: lines,
      washLine: lineFilter,
      refreshedAt: new Date().toISOString(),
    };
  }
}
