import { pinQuality } from '../../common/utils/pin-source.util';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, IsNull } from 'typeorm';
import { TenantContext } from '../../common/context/tenant.context';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { TenantService } from '../../common/services/tenant.service';
import {
  addDays,
  atMinuteOf,
  isAttendanceTracked,
  type AttendanceUserSchedule,
  isWorkDay,
  resolveAttendanceRules,
  resolveSchedule,
  workDateOf,
} from '../../common/settings/attendance-rules';
import {
  capacitySkip,
  effectiveAssignSource,
  handBackBlock,
  hasFixedHours,
  isBeforeOffers,
  isOffHoursOrder,
  lastOrdersFrom,
  leftAtWorkshop,
  loadingBatch,
  onRoutePickupFit,
  offHoursInPool,
  offHoursNoticeDue,
  pickLooseDriver,
  rebalanceWorth,
  reclaimDue,
  sweepOrder,
  isDispatchHour,
  isNearDeadline,
  pickDriver,
  rankDriverOptions,
  resolveDispatchRules,
  suggestionAtLimit,
  visitHoursOver,
  visitWindow,
  windowWithinShift,
  type DispatchBlock,
  type DispatchRules,
  type DriverLoad,
  type DriverOption,
  type DriverSkipReason,
  type RouteLeg,
} from '../../common/settings/dispatch-rules';
import {
  ROUTE_DAY_START_MINUTES,
  orderWindow,
  routeDayKey,
  routeDayOf,
  timeWindowLabel,
  windowDeadline,
  type TimeWindow,
} from '../../common/utils/time-window.util';
import { Company } from '../../entities/company.entity';
import { OrderReturnRequest } from '../../entities/order-return-request.entity';
import { User } from '../../entities/user.entity';
import { carpetsInVan } from '../driver-tracking/vehicle-shift';
import {
  dutyDateOf,
  endDriverDuty,
  setDriverLastOrders,
  startDriverDuty,
  todayDriverDuty,
} from '../driver-tracking/driver-duty';
import { NotificationCategory, UserRole } from '../../common/enums';
import { DriverRouteService } from '../orders/driver-route.service';
import { loadOrInferTripState } from '../orders/trip-state.query';
import { OrderDeliveryService } from '../orders/order-delivery.service';
import { OrderIntakeService } from '../orders/order-intake.service';
import {
  OrderStopRouteService,
  type RouteStopInput,
} from '../orders/order-stop-route.service';
import { driverPresenceDetails } from '../operations/driver-presence.query';
import { OperationsService } from '../operations/operations.service';
import type { DriverDemand } from '../operations/logistics-rules';
import {
  DRIVER_ABSENT_AFTER_MINUTES,
  driverWorkStartMinute,
  isOnDuty,
  type DriverPresence,
} from '../operations/logistics-rules';
import { PayReadinessService } from '../payroll/pay-readiness.service';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import {
  DRIVER_RETURN_REASON_UZ,
  actorLabelUz,
} from '../notifications/notification-actor';
import { normalizeReturnInput } from '../orders/driver-return';

/** Bir tikda ko'pi bilan shuncha buyurtma taqsimlanadi (yo'l hisobi og'ir). */
const SWEEP_MAX_ORDERS = 15;
/** Bir tikda ko'pi bilan shuncha yetkazish boshqa haydovchiga o'tkaziladi. */
const REBALANCE_MAX_ORDERS = 10;
/** «Haydovchilarni chaqirish» korxonaga shuncha daqiqada bir marta. */
export const CALL_DRIVERS_COOLDOWN_MINUTES = 15;
/** Vaqtdan tashqari ishga shuncha qolganda tugmalar ish kunisiz ham ochiq. */
const OFF_HOURS_WORK_LEAD_MINUTES = 4 * 60;

/** Taqsimlanadigan buyurtma (bitta tur bo'yicha). */
export interface DispatchCandidate {
  id: string;
  orderNumber: number;
  leg: RouteLeg;
  customerName: string | null;
  isUrgent: boolean;
  orderType: string | null;
  window: TimeWindow;
  lat: number | null;
  lng: number | null;
  driverId: string | null;
  source: string | null;
  /** Olib kelish: hali yo'lga chiqilmagan; yetkazish: gilam javonda. */
  free: boolean;
  /** Tizim oxirgi marta nega bera olmagani va qachon tekshirgani. */
  block: string | null;
  checkedAt: Date | null;
  /** Olib kelish: nuqta taxminiy (operator qo'ygan) — yo'l hisoblanmaydi. */
  approxPin: boolean;
}

/** Tavsiya qatori — ekranda haydovchi nomi bilan. */
export interface DriverSuggestion extends DriverOption {
  name: string;
  avatarUrl: string | null;
  presence: DriverPresence;
  current: boolean;
  best: boolean;
  /** Olib kelish: yetkazish yo‘liga ±N daqiqada yopishadi. */
  onRoute: boolean;
  /**
   * Soft limmit (avto bermas edi): olib kelishda oldinda N, yetkazishda
   * safarga M / sexda yuk — dispetcher ogohlantirib biriktirishi mumkin.
   */
  atLimit: boolean;
}

type DriverRow = { id: string; full_name: string; avatar_url: string | null };

/**
 * Buyurtmalarni haydovchilarga TAQSIMLASH (`dispatch-rules.ts`):
 * - tavsiya — dispetcher tayinlaganda kim eng mos (reysga qo'shilsa qancha
 *   qo'shimcha yo'l, kim kechikadi, ish yuki);
 * - avtomatik — bugungi navbatni ishdagi haydovchilarga o'zi beradi;
 *   ishdan ketgan / kelmagan haydovchining tizim bergan va o'zi olgan
 *   buyurtmalarini qayta taqsimlaydi. Dispetcher biriktirganiga TEGMAYDI.
 * Tayinlash oddiy servis yo'lidan (`assignDriver` / `assignDeliveryDriver`)
 * — qoida, jurnal va bildirishnoma ekrandagi bilan bir xil.
 */
@Injectable()
export class OrderDispatchService {
  private readonly logger = new Logger(OrderDispatchService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly tenantService: TenantService,
    private readonly intake: OrderIntakeService,
    private readonly delivery: OrderDeliveryService,
    private readonly driverRoute: DriverRouteService,
    private readonly stopRoute: OrderStopRouteService,
    private readonly payReadiness: PayReadinessService,
    private readonly notifications: NotificationsService,
    private readonly recipients: NotificationRecipientsService,
    private readonly operations: OperationsService,
  ) {}

  // ===== Sozlama =====

  // ===== Haydovchining ish kuni =====

  /**
   * Bugungi ish kuni. `attendance` — korxonada davomat yoqilgan va haydovchi
   * davomatda: web ish kunini davomatning «Ishga keldim» i (yuz bilan)
   * orqali boshlaydi, ikki alohida tugma bo'lmasin. Mobilda belgilash ekrani
   * hali yo'q — u yerda oddiy tugma.
   */
  async myDuty(user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const [found, company, me, trip] = await Promise.all([
      todayDriverDuty(this.dataSource.manager, user.userId),
      this.dataSource.getRepository(Company).findOne({
        where: { id: companyId },
        select: ['id', 'attendanceEnabled', 'dispatchRules'],
      }),
      this.dataSource.getRepository(User).findOne({
        where: { id: user.userId, companyId },
        select: ['id', 'role', 'attendanceSchedule'],
      }),
      loadOrInferTripState(this.dataSource.manager, companyId, user.userId),
    ]);
    // Safarda turgan, lekin ish kuni yozuvi yo'q (funksiyadan oldin yo'lga
    // chiqqan yoki yozilmay qolgan) — ish kuni safar boshidan tiklanadi.
    // Aks holda ekranda «Safarda» va «Ish kuningiz boshlanmagan» yonma-yon
    // turardi.
    const duty =
      trip && (!found || found.endedAt)
        ? await startDriverDuty(
            this.dataSource.manager,
            companyId,
            user.userId,
            found ? new Date() : trip.startedAt,
            'trip',
          )
        : found;
    const rules = resolveDispatchRules(company?.dispatchRules);
    const shift = (await this.shiftEnds(companyId, [user.userId], new Date())).get(user.userId) ?? null;
    const from = lastOrdersFrom(shift);
    const work = await this.driverWorkToday(companyId, user.userId);
    const van = await carpetsInVan(this.dataSource.manager, companyId, user.userId);
    return {
      startedAt: duty?.startedAt?.toISOString() ?? null,
      endedAt: duty?.endedAt?.toISOString() ?? null,
      lastOrdersAt: duty?.lastOrdersAt?.toISOString() ?? null,
      /**
       * «Ishga keldim» bosilgan va ketish yozilmagan. Faqat shunda ish
       * tugatish davomatga olib boradi: ish kuni yo'lga chiqishdan ochilgan
       * bo'lsa u yerda ketish tugmasi yo'q, faqat «Ishga keldim» turadi.
       */
      checkedIn: await this.hasOpenCheckIn(companyId, user.userId),
      /** Vaqtdan tashqari ish: tugmalar ish kuni ochilmagan bo'lsa ham ochiq. */
      offHoursWork: await this.offHoursWork(companyId, user.userId, rules),
      /** Hali berilmayotgan bo'lsa — qachondan (avtomatik usulda). */
      offersFrom:
        rules.mode === 'auto' && isBeforeOffers(rules, new Date()) ? rules.offersFrom : null,
      /** Borish vaqti — «vaqtdan tashqari» belgisi uchun. */
      visitStart: rules.from,
      visitEnd: rules.to,
      /** Mashinada qolgan gilamlar; `overnight` — kechadan beri. */
      vanOrders: van,
      /** Jadvalli (oylik/kunlik) haydovchining ish tugashi; erkinda `null`. */
      shiftEnd: shift?.toISOString() ?? null,
      lastOrdersFrom: from?.toISOString() ?? null,
      doneToday: work.done,
      openOrders: work.open,
      attendance:
        company?.attendanceEnabled === true &&
        !!me &&
        isAttendanceTracked(me.role, me.attendanceSchedule),
      dispatchMode: rules.mode,
    };
  }

  async startDuty(user: AuthUser, point: { lat: number; lng: number } | null = null) {
    const companyId = this.tenantService.requireCompanyId();
    await startDriverDuty(this.dataSource.manager, companyId, user.userId, new Date(), 'button', point);
    return this.myDuty(user);
  }

  /** «Ishni tugatish» — «Ishdan ketdim» bilan bir xil: safar va mashina navbati yopiladi. */
  async endDuty(user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    await this.dataSource.transaction((m) =>
      endDriverDuty(m, companyId, user.userId, new Date(), 'button', true),
    );
    return this.myDuty(user);
  }

  /** «Oxirgi buyurtmalar» — oylikdagi haydovchiga ish tugashidan bir soat oldin. */
  async setLastOrders(user: AuthUser, on: boolean) {
    const companyId = this.tenantService.requireCompanyId();
    const now = new Date();
    if (on) {
      const shift = (await this.shiftEnds(companyId, [user.userId], now)).get(user.userId) ?? null;
      const from = lastOrdersFrom(shift);
      if (from && now < from) {
        throw new BadRequestException('Ish vaqtingiz hali tugamagan');
      }
    }
    const row = await setDriverLastOrders(this.dataSource.manager, user.userId, now, on);
    if (!row) throw new BadRequestException('Avval ishni boshlang');
    return this.myDuty(user);
  }

  /**
   * Haydovchiga biriktirilgan, vaqti yaqin vaqtdan tashqari buyurtma. Ish
   * kuni yopiq bo'lsa ham u borishi kerak: 02:00 dagi mijozga biriktirilgan
   * odam uydan chiqadi, davomatdagi «Ishga keldim» esa sexdan uzoqda rad
   * etiladi. Yo'lga chiqish ish kunini o'zi ochadi (`ensureStarted`).
   */
  private async offHoursWork(companyId: string, driverId: string, rules: DispatchRules) {
    const now = new Date();
    const held = [
      ...(await this.queryCandidates(
        companyId,
        `o.driver_id = $2 AND o.status = 'pending' AND o.pickup_mode = 'driver'`,
        [driverId],
        'pickup',
      )),
      ...(await this.queryCandidates(
        companyId,
        `o.delivery_driver_id = $2 AND o.status = 'ready_for_delivery' AND o.delivery_mode = 'driver'`,
        [driverId],
        'delivery',
      )),
    ];
    const next = held
      .filter(
        (c) =>
          c.window.at &&
          isOffHoursOrder(c.window, rules) &&
          c.window.at.getTime() - now.getTime() <= OFF_HOURS_WORK_LEAD_MINUTES * 60_000,
      )
      .sort((a, b) => a.window.at!.getTime() - b.window.at!.getTime())[0];
    return next
      ? { orderNumber: next.orderNumber, when: timeWindowLabel(next.window, 'uz', now) }
      : null;
  }

  private async hasOpenCheckIn(companyId: string, userId: string): Promise<boolean> {
    const rows: unknown[] = await this.dataSource.query(
      `SELECT 1 FROM attendance_records
        WHERE company_id = $1 AND user_id = $2 AND work_date = $3
          AND check_in_at IS NOT NULL AND check_out_at IS NULL`,
      [companyId, userId, workDateOf(new Date())],
    );
    return rows.length > 0;
  }

  /** Bugun bajargani va qo'lidagi ochiq buyurtmalar. */
  private async driverWorkToday(companyId: string, userId: string) {
    const done = await this.doneToday(companyId, [userId], new Date());
    const rows: { n: number }[] = await this.dataSource.query(
      `SELECT COUNT(*)::int AS n FROM orders
        WHERE company_id = $1 AND (
          (driver_id = $2 AND pickup_mode = 'driver' AND status IN ('pending', 'in_transit'))
          OR (delivery_driver_id = $2 AND delivery_mode = 'driver' AND delivered_at IS NULL
              AND status IN ('ready_for_delivery', 'out_for_delivery')))`,
      [companyId, userId],
    );
    return { done: done.get(userId) ?? 0, open: Number(rows[0]?.n) || 0 };
  }

  /** Bugun bajarilgan ish: mijozdan olingan va yetkazilgan buyurtmalar. */
  private async doneToday(companyId: string, ids: string[], now: Date) {
    const out = new Map<string, number>();
    if (!ids.length) return out;
    const dayStart = dutyDayStart(now).toISOString();
    const rows: { id: string; n: number }[] = await this.dataSource.query(
      `SELECT id, SUM(n)::int AS n FROM (
         SELECT driver_id AS id, COUNT(*) AS n FROM orders
          WHERE company_id = $1 AND driver_id = ANY($2::uuid[]) AND pickup_in_van_at >= $3
          GROUP BY driver_id
         UNION ALL
         SELECT delivery_driver_id, COUNT(*) FROM orders
          WHERE company_id = $1 AND delivery_driver_id = ANY($2::uuid[]) AND delivered_at >= $3
          GROUP BY delivery_driver_id
       ) x GROUP BY id`,
      [companyId, ids, dayStart],
    );
    for (const r of rows) out.set(r.id, Number(r.n) || 0);
    return out;
  }

  /**
   * Bugun jadval bo'yicha ishlaydigan haydovchilarning ish tugashi: maoshi
   * oylik/kunlik (`hasFixedHours`) va davomat jadvali bor. Davomat o'chiq,
   * dam olish kuni yoki tungi smenada ro'yxatda YO'Q — taxmin qilinmaydi.
   */
  private async shiftEnds(companyId: string, ids: string[], now: Date) {
    const out = new Map<string, Date>();
    if (!ids.length) return out;
    const company = await this.dataSource.getRepository(Company).findOne({
      where: { id: companyId },
      select: ['id', 'attendanceEnabled', 'attendanceRules'],
    });
    if (company?.attendanceEnabled !== true) return out;
    const rows: {
      id: string;
      role: UserRole;
      attendance_schedule: AttendanceUserSchedule | null;
      wage_type: string | null;
      configured_at: Date | null;
    }[] = await this.dataSource.query(
      `SELECT u.id, u.role, u.attendance_schedule, p.wage_type::text AS wage_type, p.configured_at
         FROM users u
         LEFT JOIN compensation_plans p ON p.worker_id = u.id
        WHERE u.company_id = $1 AND u.id = ANY($2::uuid[])`,
      [companyId, ids],
    );
    const rules = resolveAttendanceRules(company.attendanceRules);
    const workDate = workDateOf(now);
    for (const r of rows) {
      if (!hasFixedHours(r.wage_type, r.configured_at != null)) continue;
      if (!isAttendanceTracked(r.role, r.attendance_schedule)) continue;
      const schedule = resolveSchedule(rules, r.attendance_schedule);
      if (!isWorkDay(schedule, workDate) || schedule.workEnd <= schedule.workStart) continue;
      out.set(r.id, atMinuteOf(workDate, schedule.workEnd));
    }
    return out;
  }

  async rulesFor(companyId: string): Promise<DispatchRules> {
    const company = await this.dataSource.getRepository(Company).findOne({
      where: { id: companyId },
      select: ['id', 'dispatchRules'],
    });
    return resolveDispatchRules(company?.dispatchRules);
  }

  async getSettings() {
    return this.rulesFor(this.tenantService.requireCompanyId());
  }

  async saveSettings(input: Partial<DispatchRules>) {
    const companyId = this.tenantService.requireCompanyId();
    const current = await this.rulesFor(companyId);
    // Yuborilmagan maydon (DTO'da `undefined`) saqlanganini bosmasin — aks
    // holda faqat chegarani o'zgartirish usulni «Qo'lda» ga tushirib yuborardi.
    const patch = Object.fromEntries(
      Object.entries(input).filter(([k, v]) => v !== undefined && k !== 'maxOpen'),
    );
    const next = resolveDispatchRules({ ...current, ...patch });
    await this.dataSource
      .getRepository(Company)
      .update({ id: companyId }, { dispatchRules: next });
    return next;
  }

  // ===== Tavsiya =====

  /**
   * Shu buyurtmani kimga berish qulay — ishdagi haydovchilar reysiga
   * QO'SHIB ko'riladi. Ishda bo'lmaganlar ham ro'yxatda (pastda, sababi
   * bilan): dispetcher ataylab ularni tanlashi mumkin.
   */
  async suggestions(orderId: string, leg: RouteLeg) {
    const companyId = this.tenantService.requireCompanyId();
    const cand = await this.loadCandidate(companyId, orderId, leg);
    if (!cand) throw new NotFoundException('Buyurtma topilmadi');
    const [ctx, rules] = await Promise.all([
      this.loadContext(companyId),
      this.rulesFor(companyId),
    ]);
    const options = await this.evaluate(companyId, cand, ctx, new Map());
    const ranked = rankDriverOptions(options);
    const hasLocation = cand.lat != null && cand.lng != null;
    const today = isDispatchDay(cand.window, new Date());
    const best = isLoose(cand)
      ? rankedBestByLoad(ranked)
      : hasLocation && today
        ? pickDriver(
            ranked,
            true,
            leg === 'pickup' ? ctx.onDeliveryTrip : undefined,
          )
        : rankedBestByLoad(ranked);
    const bestId = best && 'driverId' in best ? best.driverId : null;
    return {
      hasLocation,
      /** Bugungi reysga kirmaydi — yo'l hisoblanmadi, faqat ish yuki. */
      laterDay: !today,
      /** Nuqta taxminiy — yo'l hisoblanmadi, faqat ish yuki. */
      approxPin: isLoose(cand),
      overdue: isOverdue(cand.window, new Date()),
      options: ranked.map<DriverSuggestion>((o) => {
        const d = ctx.drivers.get(o.driverId)!;
        const load = ctx.load.get(o.driverId) ?? EMPTY_LOAD;
        return {
          ...o,
          name: d.full_name,
          avatarUrl: d.avatar_url,
          presence: ctx.presence.get(o.driverId) ?? 'off',
          current: cand.driverId === o.driverId,
          best: o.driverId === bestId,
          onRoute:
            leg === 'pickup' &&
            onRoutePickupFit(o, ctx.onDeliveryTrip.has(o.driverId)),
          // Soft: avto bermas edi, dispetcher ogohlantirib biriktirishi mumkin.
          atLimit: suggestionAtLimit(leg, load, rules),
        };
      }),
    };
  }

  // ===== Avtomatik taqsimlash =====

  /**
   * Bitta tik: avval ishda yo'q haydovchidan qayta olinadi, so'ng navbat
   * taqsimlanadi. Faqat `auto` usulda. Soat bilan TO'XTAMAYDI: haydovchi
   * vaqtini o'zi tanlaydi, borish vaqti esa har buyurtmada tekshiriladi.
   */
  async tick(
    companyId: string,
    now = new Date(),
  ): Promise<{ assigned: number; reclaimed: number; notLoaded: number; moved: number }> {
    const rules = await this.rulesFor(companyId);
    if (rules.mode !== 'auto') {
      return { assigned: 0, reclaimed: 0, notLoaded: 0, moved: 0 };
    }
    return TenantContext.run(
      { companyId, userId: 'system', role: UserRole.COMPANY_ADMIN },
      async () => {
        const reclaimed = await this.reclaim(companyId, rules, now);
        const notLoaded = await this.releaseNotLoaded(companyId, now);
        const moved = isBeforeOffers(rules, now)
          ? 0
          : await this.rebalance(companyId, rules, now);
        const assigned = await this.sweep(companyId, rules, now);
        return { assigned, reclaimed, notLoaded, moved };
      },
    );
  }

  /** Navbatdagi BUGUNGI buyurtmalarni eng mos haydovchiga beradi. */
  private async sweep(companyId: string, rules: DispatchRules, now: Date): Promise<number> {
    // Tekshirilmaganlar avval, tizim bera olmaganlari navbat bilan keyin —
    // berib bo'lmaydigan buyurtmalar tikni egallab olmasin (`sweepOrder`).
    const pool = sweepOrder(await this.loadPool(companyId, rules, now));
    if (pool.length === 0) return 0;
    const ctx = await this.loadContext(companyId);
    // Berish boshlanmagan yoki tunda hech kim ishda emas — faqat vaqtdan
    // tashqari buyurtmalar haqida xabar (navbatga «haydovchi yo'q» yozilmaydi).
    const idle = isBeforeOffers(rules, now) || (ctx.onDuty.size === 0 && !isDispatchHour(rules, now));
    const returnedAt = await this.lastReturns(pool.map((c) => c.id));
    const baseCache = new Map<string, BaseCost>();
    let assigned = 0;
    // Chegara faqat YO'L HISOBIGA (og'ir qism): arzon tekshiruvlar sanalmaydi.
    let evaluated = 0;

    for (const cand of pool) {
      if (isOffHoursOrder(cand.window, rules)) {
        await this.markBlocked(cand, 'off_hours');
        await this.offHoursNotices(companyId, cand, ctx, rules, now);
        continue;
      }
      if (idle) continue;
      if (visitHoursOver(cand.window, rules, now)) {
        await this.markBlocked(cand, 'after_hours');
        continue;
      }
      // Haydovchi qaytargan va vaqt yaqin — jim qayta berilmaydi, dispetcher
      // hal qiladi (mijozga qo'ng'iroq, vaqtni surish).
      if (
        returnedAt.has(`${cand.id}:${cand.leg}`) &&
        isNearDeadline(windowDeadline(cand.window), now)
      ) {
        await this.markBlocked(cand, 'near_deadline');
        continue;
      }
      if (evaluated >= SWEEP_MAX_ORDERS) continue;
      evaluated += 1;
      const options = await this.evaluate(companyId, cand, ctx, baseCache);
      const capped = this.withCapacity(options, cand.leg, ctx, rules);
      const decision =
        isLoose(cand)
          ? pickLooseDriver(capped)
          : pickDriver(
              capped,
              cand.lat != null && cand.lng != null,
              cand.leg === 'pickup' ? ctx.onDeliveryTrip : undefined,
            );
      if ('block' in decision) {
        await this.markBlocked(cand, decision.block);
        continue;
      }
      const ok = await this.assign(companyId, cand, decision.driverId);
      if (!ok) {
        await this.markBlocked(cand, 'busy');
        continue;
      }
      assigned += 1;
      this.bumpLoad(ctx, decision.driverId, cand.leg, 1);
      baseCache.delete(decision.driverId);
    }
    return assigned;
  }

  /**
   * Avtomatik taqsimlash chegaralari («oldinda N ta» olib kelish, «bir
   * safarga M ta» yetkazish). Tavsiyada QO'LLANMAYDI — dispetcher ataylab
   * ko'proq bera oladi.
   */
  private withCapacity(
    options: DriverOption[],
    leg: RouteLeg,
    ctx: DispatchContext,
    rules: DispatchRules,
  ): DriverOption[] {
    return options.map((o) => {
      if (o.skip) return o;
      // Partiya bronlangan yoki yuklash yopilgan — yangi yetkazish qo‘shilmaydi
      // (olib kelish mumkin). Birinchi tikda 0→M to‘ldirish `bumpLoad` bilan.
      if (
        leg === 'delivery' &&
        (ctx.loading.has(o.driverId) || ctx.loadDone.has(o.driverId))
      ) {
        return { ...o, skip: 'trip_full' };
      }
      const skip = capacitySkip(leg, ctx.load.get(o.driverId) ?? EMPTY_LOAD, rules);
      return skip ? { ...o, skip } : o;
    });
  }

  private bumpLoad(ctx: DispatchContext, driverId: string, leg: RouteLeg, by: number) {
    ctx.open.set(driverId, Math.max(0, (ctx.open.get(driverId) ?? 0) + by));
    const load = { ...(ctx.load.get(driverId) ?? EMPTY_LOAD) };
    if (leg === 'pickup') load.pickupsAhead = Math.max(0, load.pickupsAhead + by);
    else load.deliveriesHeld = Math.max(0, load.deliveriesHeld + by);
    ctx.load.set(driverId, load);
  }

  /**
   * Sexdan yuklashda OLINMAY qolgan yetkazishlar navbatga qaytadi: tizim
   * bergan, haydovchi o'sha buyurtma berilgandan keyin sexdan boshqalarini
   * olib ketgan, bu esa hamon javonda (`leftAtWorkshop`). Mashina to'lgan
   * yoki haydovchi ataylab kamroq olgan — tizim sig'imni bilmaydi, shuning
   * uchun haydovchini so'roqqa tutmaydi. Iz `order_driver_returns` ga
   * `not_loaded` bo'lib tushadi — shu safarda unga qayta berilmaydi.
   * Dispetcher biriktirgani va haydovchining o'zi olgani tegilmaydi.
   */
  private async releaseNotLoaded(companyId: string, now: Date): Promise<number> {
    const rows: {
      id: string;
      order_number: number;
      delivery_driver_id: string;
      assigned_at: Date | null;
      last_load_at: Date | null;
    }[] = await this.dataSource.query(
      `SELECT o.id, o.order_number, o.delivery_driver_id,
              o.delivery_driver_assigned_at AS assigned_at,
              (SELECT MAX(x.workshop_released_at) FROM orders x
                WHERE x.company_id = o.company_id
                  AND x.delivery_driver_id = o.delivery_driver_id
                  AND x.workshop_released_at IS NOT NULL) AS last_load_at
         FROM orders o
        WHERE o.company_id = $1 AND o.status = 'ready_for_delivery'
          AND o.delivery_mode = 'driver' AND o.delivery_driver_id IS NOT NULL
          AND o.delivery_assign_source = 'auto'
          AND o.workshop_released_at IS NULL
          AND o.workshop_dispatch_staff_at IS NULL
          AND o.workshop_dispatch_driver_at IS NULL`,
      [companyId],
    );
    let released = 0;
    for (const r of rows) {
      const lastLoad = r.last_load_at ? new Date(r.last_load_at) : null;
      if (!leftAtWorkshop(r.assigned_at ? new Date(r.assigned_at) : null, lastLoad, now)) continue;
      try {
        await this.delivery.assignDeliveryDriver(r.id, { deliveryDriverId: null }, undefined, {
          source: 'auto',
          metadata: { source: 'auto', notLoaded: true },
        });
        await this.dataSource.query(
          `INSERT INTO order_driver_returns (company_id, order_id, leg, driver_id, source, reason)
           VALUES ($1, $2, 'delivery', $3, 'auto', 'not_loaded')`,
          [companyId, r.id, r.delivery_driver_id],
        );
        released += 1;
      } catch (err) {
        this.logger.warn(`Yuklanmaganni qaytarish bo'lmadi #${r.order_number}: ${(err as Error).message}`);
      }
    }
    return released;
  }

  /**
   * Yangi ishga kelgan haydovchi uchun: tizim bergan, hali sexda turgan
   * yetkazishlar (gilam javonda, sexdan berish boshlanmagan) eng mos
   * haydovchiga o'tadi — u sezilarli yaxshi bo'lsa (`rebalanceWorth`).
   * Faqat buyurtma berilgandan KEYIN ish kunini boshlagan haydovchi bor
   * bo'lsa ko'riladi: aks holda har tikda bir xil hisob takrorlanardi.
   * Olib kelish ko'chirilmaydi — haydovchi allaqachon mijozga qo'ng'iroq
   * qilgan bo'lishi mumkin; u yerda dispetcherga tavsiya chiqadi.
   */
  private async rebalance(companyId: string, rules: DispatchRules, now: Date): Promise<number> {
    const latest: { at: Date | null }[] = await this.dataSource.query(
      `SELECT MAX(started_at) AS at FROM driver_duty_days
        WHERE company_id = $1 AND work_date = $2 AND ended_at IS NULL`,
      [companyId, dutyDateOf(now)],
    );
    const dutyAt = latest[0]?.at ? new Date(latest[0].at) : null;
    if (!dutyAt) return 0;
    const held = (
      await this.queryCandidates(
        companyId,
        `o.status = 'ready_for_delivery' AND o.delivery_mode = 'driver'
          AND o.delivery_driver_id IS NOT NULL AND o.delivery_assign_source = 'auto'
          AND o.workshop_released_at IS NULL AND o.workshop_dispatch_staff_at IS NULL
          AND o.workshop_dispatch_driver_at IS NULL
          AND o.delivery_driver_assigned_at < $2`,
        [dutyAt.toISOString()],
        'delivery',
      )
    )
      .filter((c) => isDispatchDay(c.window, now) && c.lat != null)
      .slice(0, REBALANCE_MAX_ORDERS);
    if (held.length === 0) return 0;
    const ctx = await this.loadContext(companyId);
    const baseCache = new Map<string, BaseCost>();
    let moved = 0;
    for (const cand of sortForDispatch(held)) {
      const holderId = cand.driverId!;
      const options = await this.evaluate(companyId, cand, ctx, baseCache);
      // Egasining yukida shu buyurtmaning o'zi ham bor — solishtirishda olinadi.
      const fair = options.map((o) =>
        o.driverId === holderId ? { ...o, open: Math.max(0, o.open - 1) } : o,
      );
      const others = this.withCapacity(
        fair.filter((o) => o.driverId !== holderId),
        'delivery',
        ctx,
        rules,
      );
      const pick = pickDriver(others, true);
      if (!('driverId' in pick)) continue;
      const best = others.find((o) => o.driverId === pick.driverId)!;
      if (!rebalanceWorth(fair.find((o) => o.driverId === holderId), best)) continue;
      try {
        await this.delivery.assignDeliveryDriver(
          cand.id,
          { deliveryDriverId: best.driverId },
          undefined,
          { source: 'auto', metadata: { source: 'auto', rebalanced: true } },
        );
        moved += 1;
        this.bumpLoad(ctx, holderId, 'delivery', -1);
        this.bumpLoad(ctx, best.driverId, 'delivery', 1);
        baseCache.clear();
      } catch (err) {
        this.logger.warn(`Ko'chirish bo'lmadi #${cand.orderNumber}: ${(err as Error).message}`);
      }
    }
    return moved;
  }

  /**
   * Ishdan ketgan (yoki ish boshlanib bir soatdan keyin ham ko'rinmagan)
   * haydovchidagi BUGUNGI, hali qo'lga olinmagan, tizim bergan / o'zi
   * olgan buyurtmalar navbatga qaytadi. Dispetcher biriktirgani qoladi —
   * u logistika taxtasida «ishda yo'q odamda» signali bo'lib turadi.
   */
  private async reclaim(companyId: string, rules: DispatchRules, now: Date): Promise<number> {
    const presence = await driverPresenceDetails(this.dataSource.manager, companyId, now);
    // Ketgan yoki ISH KUNINI boshlamagan (mashina olgani yoki biror amal
    // qilgani yetmaydi — `isOnDuty`). Qachondan «kelmadi» — pastda, har
    // haydovchining O'Z ish boshlanishidan (`reclaimDue`).
    const gone = [...presence.entries()]
      .filter(([, p]) => p.presence === 'left' || !isOnDuty(p))
      .map(([id]) => id);
    if (gone.length === 0) return 0;
    const held = await this.loadHeldBy(companyId, gone, now);
    if (held.length === 0) return 0;
    const hours = await this.workHours(companyId, gone, rules, now);
    let moved = 0;
    for (const cand of held) {
      const source = effectiveAssignSource(cand.driverId, cand.source);
      if (handBackBlock({ leg: cand.leg, pickupPending: cand.free, deliveryOnShelf: cand.free, source })) {
        continue;
      }
      const p = presence.get(cand.driverId!);
      const h = hours.get(cand.driverId!);
      if (
        !p ||
        !h ||
        !reclaimDue({
          left: p.presence === 'left',
          onDuty: isOnDuty(p),
          source,
          fixedHours: h.fixedHours,
          now,
          absentFrom: h.absentFrom,
        })
      ) {
        continue;
      }
      try {
        const meta = { source: 'auto', reclaimed: true };
        if (cand.leg === 'pickup') {
          await this.intake.assignDriver(cand.id, { driverId: null }, undefined, {
            source: 'auto',
            metadata: meta,
          });
        } else {
          await this.delivery.assignDeliveryDriver(cand.id, { deliveryDriverId: null }, undefined, {
            source: 'auto',
            metadata: meta,
          });
        }
        moved += 1;
      } catch (err) {
        this.logger.warn(`Qayta olish bo'lmadi #${cand.orderNumber}: ${(err as Error).message}`);
      }
    }
    return moved;
  }

  /**
   * Haydovchi bugun qachondan «kelmadi» sanaladi va vaqti korxonanikimi.
   * Ish boshlanishi logistika taxtasi bilan BIR qoida
   * (`driverWorkStartMinute`): davomat jadvali (shaxsiy jadval ustun),
   * davomatsiz — mijozlarga borish vaqti boshi.
   */
  private async workHours(companyId: string, ids: string[], rules: DispatchRules, now: Date) {
    const out = new Map<string, { absentFrom: Date; fixedHours: boolean }>();
    if (!ids.length) return out;
    const company = await this.dataSource.getRepository(Company).findOne({
      where: { id: companyId },
      select: ['id', 'attendanceEnabled', 'attendanceRules'],
    });
    const attendance =
      company?.attendanceEnabled === true ? resolveAttendanceRules(company.attendanceRules) : null;
    const rows: {
      id: string;
      attendance_schedule: AttendanceUserSchedule | null;
      wage_type: string | null;
      configured_at: Date | null;
    }[] = await this.dataSource.query(
      `SELECT u.id, u.attendance_schedule, p.wage_type::text AS wage_type, p.configured_at
         FROM users u
         LEFT JOIN compensation_plans p ON p.worker_id = u.id
        WHERE u.company_id = $1 AND u.id = ANY($2::uuid[])`,
      [companyId, ids],
    );
    const workDate = workDateOf(now);
    for (const r of rows) {
      const start = driverWorkStartMinute({
        attendanceStart: attendance ? resolveSchedule(attendance, r.attendance_schedule).workStart : null,
        dispatchFrom: rules.from,
      });
      out.set(r.id, {
        absentFrom: atMinuteOf(workDate, start + DRIVER_ABSENT_AFTER_MINUTES),
        fixedHours: hasFixedHours(r.wage_type, r.configured_at != null),
      });
    }
    return out;
  }

  private async assign(
    companyId: string,
    cand: DispatchCandidate,
    driverId: string,
  ): Promise<boolean> {
    try {
      // Poyga: tik davomida dispetcher yoki haydovchi olgan bo'lishi mumkin.
      const fresh = await this.loadCandidate(companyId, cand.id, cand.leg);
      if (!fresh || fresh.driverId) return false;
      if (cand.leg === 'pickup') {
        await this.intake.assignDriver(cand.id, { driverId }, undefined, { source: 'auto' });
      } else {
        await this.delivery.assignDeliveryDriver(
          cand.id,
          { deliveryDriverId: driverId },
          undefined,
          { source: 'auto' },
        );
      }
      return true;
    } catch (err) {
      this.logger.warn(`Avtomatik tayinlash bo'lmadi #${cand.orderNumber}: ${(err as Error).message}`);
      return false;
    }
  }

  private async markBlocked(cand: DispatchCandidate, block: DispatchBlock) {
    const driverCol = cand.leg === 'pickup' ? 'driver_id' : 'delivery_driver_id';
    await this.dataSource.query(
      `UPDATE orders SET dispatch_block = $2, dispatch_checked_at = now()
        WHERE id = $1 AND ${driverCol} IS NULL`,
      [cand.id, block],
    );
  }

  /**
   * Vaqtdan tashqari buyurtma: avval ishdagi haydovchilarga taklif (kim ko'proq
   * ishlamoqchi bo'lsa o'zi oladi), hech kim olmasa — dispetcherga. Har biri
   * buyurtmaga bir marta. Xabar xatosi taqsimlashni to'xtatmaydi.
   */
  private async offHoursNotices(
    companyId: string,
    cand: DispatchCandidate,
    ctx: DispatchContext,
    rules: DispatchRules,
    now: Date,
  ) {
    if (!cand.window.at) return;
    const due = offHoursNoticeDue(cand.window, rules, now);
    const data = {
      orderId: cand.id,
      orderNumber: cand.orderNumber,
      phase: cand.leg,
      scheduledAt: cand.window.at.toISOString(),
      ...(cand.window.end ? { windowEnd: cand.window.end.toISOString() } : {}),
      ...(cand.window.kind ? { windowKind: cand.window.kind } : {}),
      ...(cand.customerName ? { customer: cand.customerName } : {}),
    };
    const when = timeWindowLabel(cand.window, 'uz', now);
    const key = `${cand.id}:${cand.leg}:${cand.window.at.getTime()}`;
    try {
      if (due.offer && (await this.claimOnce(companyId, `offHoursOpen:${key}`))) {
        const targets = [...ctx.onDuty].filter((id) => !ctx.lastOrders.has(id));
        await this.notifications.deliver(
          companyId,
          targets.map((recipientId) => ({
            recipientId,
            category: NotificationCategory.TASK,
            type: 'off_hours_order_open',
            title: `Vaqtdan tashqari buyurtma — #${cand.orderNumber}`,
            body: `${when} · Olmoqchi bo‘lsangiz, «Reja → Navbat» dan oling`,
            data: { ...data, msg: 'off_hours_order_open', url: '/tasks/plan?day=queue' },
          })),
          [],
        );
      }
      if (due.alert && (await this.claimOnce(companyId, `offHoursAlert:${key}`))) {
        const targets = await this.recipients.operatorsAndAdmins(companyId);
        await this.notifications.deliver(
          companyId,
          targets.map((recipientId) => ({
            recipientId,
            category: NotificationCategory.TASK,
            type: 'off_hours_order_unclaimed',
            title: `Vaqtdan tashqari buyurtmani hech kim olmadi — #${cand.orderNumber}`,
            body: `${when} · Haydovchi bilan gaplashing yoki mijoz bilan vaqtni o‘zgartiring`,
            data: { ...data, msg: 'off_hours_order_unclaimed', url: '/operations/logistics' },
          })),
          [],
        );
      }
    } catch (err) {
      this.logger.warn(`Vaqtdan tashqari buyurtma xabari ketmadi #${cand.orderNumber}: ${(err as Error).message}`);
    }
  }

  private async claimOnce(companyId: string, key: string): Promise<boolean> {
    const claimed: unknown[] = await this.dataSource.query(
      `INSERT INTO notification_reminders (company_id, reminder_key)
       VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING 1`,
      [companyId, key],
    );
    return claimed.length > 0;
  }

  // ===== Haydovchilarni chaqirish =====

  /**
   * «Haydovchilarni chaqirish» — bugun ish kunini boshlamagan va ishdan
   * ketmagan faol haydovchilarga xabar: haydovchi yetmayapti, chiqsangiz
   * «Ishni boshlash» ni bosing. Kimni chaqirishni tizim tanlamaydi — ish
   * haqi asosan buyurtma soniga, kim chiqishini haydovchi o'zi hal qiladi.
   * Korxonaga 15 daqiqada bir marta (bir necha dispetcher ketma-ket bossa
   * haydovchiga xabar yog'ilmasin).
   */
  async callDrivers(user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const now = new Date();
    const details = await driverPresenceDetails(this.dataSource.manager, companyId, now);
    const targets = [...details.entries()]
      .filter(([, p]) => p.presence !== 'left' && !isOnDuty(p))
      .map(([id]) => id);
    if (targets.length === 0) {
      throw new BadRequestException('Chaqiradigan haydovchi yo‘q — hamma ishda yoki bugun ishini tugatgan');
    }
    const bucket = Math.floor(now.getTime() / (CALL_DRIVERS_COOLDOWN_MINUTES * 60_000));
    const claimed: unknown[] = await this.dataSource.query(
      `INSERT INTO notification_reminders (company_id, reminder_key)
       VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING 1`,
      [companyId, `dispatch:call:${companyId}:${bucket}`],
    );
    if (claimed.length === 0) {
      throw new BadRequestException(
        `Haydovchilar yaqinda chaqirildi — ${CALL_DRIVERS_COOLDOWN_MINUTES} daqiqada bir marta`,
      );
    }
    const board = await this.operations.getLogistics();
    const demand = board.demand as DriverDemand;
    // «Haydovchi yetmayapti» faqat hisob shuni aytsa — aks holda faqat chaqiruv.
    const short = demand.status === 'short' && demand.stops > 0;
    const actor = await this.recipients.actorById(companyId, user.userId);
    const who = actorLabelUz(actor.role, actor.name);
    await this.notifications.deliver(
      companyId,
      targets.map((recipientId) => ({
        recipientId,
        category: NotificationCategory.TASK,
        type: 'logistics_drivers_called',
        title: 'Ishga chiqish so‘ralmoqda',
        body: [
          `Chaqirdi: ${who}`,
          short ? `Bugun ${demand.stops} ta manzil, haydovchi yetmayapti` : null,
          'Chiqsangiz «Ishni boshlash» ni bosing',
        ]
          .filter(Boolean)
          .join(' · '),
        data: {
          msg: 'logistics_drivers_called',
          url: '/tasks',
          ...(short ? { stops: demand.stops } : {}),
          ...(actor.role ? { actorRole: actor.role } : {}),
          ...(actor.name ? { actorName: actor.name } : {}),
        },
      })),
      [],
      user.userId,
    );
    return { called: targets.length };
  }

  // ===== Dispetcherga qaytarish so'rovi =====

  /**
   * Dispetcher biriktirgan buyurtmani haydovchi o'zi qaytara olmaydi —
   * sababini dispetcherga yuboradi, qarorni u qiladi.
   */
  async returnRequest(
    orderId: string,
    input: { leg: RouteLeg; reason: string; note?: string | null },
    user: AuthUser,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const cand = await this.loadCandidate(companyId, orderId, input.leg);
    if (!cand) throw new NotFoundException('Buyurtma topilmadi');
    if (cand.driverId !== user.userId) {
      throw new ForbiddenException('Bu buyurtma sizda emas');
    }
    if (!cand.free) {
      throw new BadRequestException(
        'Gilam qo‘lingizda yoki mijozga yo‘l olgansiz — dispetcherga qo‘ng‘iroq qiling',
      );
    }
    const { reason, note } = normalizeReturnInput(input);
    // So'rov SAQLANADI — logistika taxtasida qaror kutadi. Buyurtmaga bitta
    // ochiq so'rov: shu haydovchiniki bo'lsa — takror; boshqasiniki (buyurtma
    // allaqachon boshqa haydovchiga o'tgan) — eskirgan, yopiladi.
    const repo = this.dataSource.getRepository(OrderReturnRequest);
    const open = await repo.findOne({
      where: { companyId, orderId: cand.id, leg: input.leg, resolvedAt: IsNull() },
    });
    if (open && open.driverId === user.userId) {
      throw new BadRequestException('So‘rov allaqachon yuborilgan — dispetcher javobini kuting');
    }
    if (open) {
      await repo.update(open.id, { resolvedAt: new Date(), resolution: 'stale' });
    }
    await repo.insert({
      companyId,
      orderId: cand.id,
      leg: input.leg,
      driverId: user.userId,
      reason,
      note,
    });
    const staff = await this.recipients.operatorsAndAdmins(companyId);
    const actor = await this.recipients.actorById(companyId, user.userId);
    const who = actorLabelUz(actor.role, actor.name);
    const reasonUz = reason ? (DRIVER_RETURN_REASON_UZ[reason] ?? reason) : null;
    await this.notifications.deliver(
      companyId,
      staff.map((recipientId) => ({
        recipientId,
        category: NotificationCategory.TASK,
        type: 'driver_return_request',
        title: `${who} #${cand.orderNumber} ni qaytarmoqchi`,
        body: [
          cand.customerName ? `Mijoz: ${cand.customerName}` : null,
          reasonUz ? `Sabab: ${reasonUz}` : null,
          note ? `Izoh: ${note}` : null,
          'Boshqa haydovchiga bering yoki vaqtni o‘zgartiring.',
        ]
          .filter(Boolean)
          .join(' · '),
        data: {
          msg: 'driver_return_request',
          orderId: cand.id,
          orderNumber: cand.orderNumber,
          url: `/orders/${cand.id}`,
          phase: cand.leg,
          ...(actor.role ? { actorRole: actor.role } : {}),
          ...(actor.name ? { actorName: actor.name } : {}),
          ...(cand.customerName ? { customerName: cand.customerName } : {}),
          ...(reason ? { returnReason: reason } : {}),
          ...(note ? { returnNote: note } : {}),
        },
      })),
      [],
      user.userId,
    );
    return { requested: true };
  }

  /**
   * Dispetcher so'rovni RAD ETADI — buyurtma haydovchida qoladi, unga sabab
   * bilan xabar boradi. «Boshqaga berish» uchun alohida amal yo'q: oddiy
   * tayinlash oynasi — buyurtma boshqasiga o'tgach so'rov taxtadan o'zi
   * tushadi (`openReturnRequests` amaldagi haydovchini tekshiradi).
   */
  async rejectReturnRequest(id: string, note: string | null | undefined, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const repo = this.dataSource.getRepository(OrderReturnRequest);
    const req = await repo.findOne({ where: { id, companyId } });
    if (!req) throw new NotFoundException('So‘rov topilmadi');
    const text = note?.trim() || null;
    const res = await repo.update(
      { id, resolvedAt: IsNull() },
      {
        resolvedAt: new Date(),
        resolvedById: user.userId,
        resolution: 'rejected',
        resolutionNote: text,
      },
    );
    if (!res.affected) throw new BadRequestException('So‘rov allaqachon hal qilingan');
    const cand = await this.loadCandidate(companyId, req.orderId, req.leg as RouteLeg);
    const actor = await this.recipients.actorById(companyId, user.userId);
    const who = actorLabelUz(actor.role, actor.name);
    const number = cand?.orderNumber;
    try {
      await this.notifications.deliver(
        companyId,
        [
          {
            recipientId: req.driverId,
            category: NotificationCategory.TASK,
            type: 'driver_return_request',
            title: `#${number ?? ''} sizda qoladi`,
            body: [`${who} qaytarishga rozi bo‘lmadi`, text ? `Izoh: ${text}` : null]
              .filter(Boolean)
              .join(' · '),
            data: {
              msg: 'driver_return_rejected',
              orderId: req.orderId,
              ...(number ? { orderNumber: number } : {}),
              url: '/tasks',
              phase: req.leg,
              ...(actor.role ? { actorRole: actor.role } : {}),
              ...(actor.name ? { actorName: actor.name } : {}),
              ...(text ? { returnNote: text } : {}),
            },
          },
        ],
        [],
        user.userId,
      );
    } catch (err) {
      // Xabar yiqilsa qaror bekor bo'lmaydi.
      this.logger.warn(`Rad etish xabari ketmadi: ${(err as Error).message}`);
    }
    return { rejected: true };
  }

  // ===== Baholash =====

  /**
   * Har haydovchiga buyurtmani reysiga qo'shib ko'radi. Nomzod bo'lmaganlar
   * sababi bilan (`DriverSkipReason`) — ular ham ro'yxatda qoladi.
   */
  async evaluate(
    companyId: string,
    cand: DispatchCandidate,
    ctx: DispatchContext,
    baseCache: Map<string, BaseCost>,
  ): Promise<DriverOption[]> {
    const declined = await this.declinedBy(cand.id, cand.leg);
    const hasLocation = cand.lat != null && cand.lng != null;
    // Muddati O'TIB KETGAN buyurtma kimga bersa ham kechikadi — uning o'z
    // kechikishi haydovchilarni farqlamaydi. Faqat BOSHQA mijozlarga
    // ta'siri solishtiriladi (aks holda tizim uni hech qachon bermasdi).
    const overdue = isOverdue(cand.window, new Date());
    // Ertangi (va keyingi) buyurtmani BUGUNGI reysga qo'shib hisoblash
    // ma'nosiz — u kutib turadi va boshqa mijozlar «kechikadi» bo'lib
    // chiqardi. Bunday buyurtmada faqat ish yuki solishtiriladi.
    const now = new Date();
    const today = isDispatchDay(cand.window, now);
    const window = visitWindow(routeWindow(cand.window, now), ctx.rules, now);
    // Haydovchilar PARALLEL baholanadi — ketma-ket hisob oynani sekinlatardi.
    const evalOne = async (id: string): Promise<DriverOption> => {
      const open = ctx.open.get(id) ?? 0;
      const base: DriverOption = {
        driverId: id,
        skip: null,
        open,
        doneToday: ctx.doneToday.get(id) ?? 0,
        extraMinutes: null,
        extraKm: null,
        newLate: 0,
        newLateMinutes: 0,
      };
      const skip = this.skipReason(id, cand, ctx, declined);
      if (skip) {
        return { ...base, skip };
      }
      const fit = today ? windowWithinShift(window, ctx.shiftEnd.get(id) ?? null, now) : window;
      if (!fit) {
        return { ...base, skip: 'shift_end' };
      }
      if (!hasLocation || !today || isLoose(cand)) {
        return base;
      }
      const input: RouteStopInput = {
        id: cand.id,
        orderNumber: cand.orderNumber,
        window: fit as TimeWindow,
        lat: cand.lat,
        lng: cand.lng,
        leg: cand.leg,
      };
      try {
        const { stops, mode } = await this.driverRoute.stopsFor(
          companyId,
          id,
          cand.leg === 'pickup' ? { pickups: [input] } : { held: [input] },
        );
        await this.stopRoute.warm(companyId, id, stops);
        const before = await this.baseCost(companyId, id, cand.id, baseCache);
        const seen = new Set<string>();
        const unique = stops.filter((s) => {
          const key = `${s.leg}:${s.id}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
        const after = await this.stopRoute.routeCost(companyId, id, unique, mode);
        const newLateIds = after.late.filter(
          (x) => !before.late.includes(x) && !(overdue && x === cand.id),
        );
        return {
          ...base,
          approx: before.approx || after.approx,
          extraMinutes: Math.max(0, after.drive - before.drive),
          extraKm: Math.max(0, Math.round((after.km - before.km) * 10) / 10),
          newLate: newLateIds.length,
          newLateMinutes: overdue ? 0 : Math.max(0, after.lateMin - before.lateMin),
        };
      } catch (err) {
        this.logger.warn(`Reys hisobi bo'lmadi (${id}): ${(err as Error).message}`);
        return base;
      }
    };
    const out = await Promise.all([...ctx.drivers.keys()].map(evalOne));
    return out;
  }

  private skipReason(
    driverId: string,
    cand: DispatchCandidate,
    ctx: DispatchContext,
    declined: Set<string>,
  ): DriverSkipReason | null {
    if (ctx.presence.get(driverId) !== 'working') return 'off';
    if (!ctx.onDuty.has(driverId)) return 'not_started';
    if (ctx.notReady.has(driverId)) return 'not_ready';
    if (declined.has(driverId)) return 'declined';
    if (ctx.lastOrders.has(driverId)) return 'last_orders';
    const ret = ctx.returning.get(driverId);
    if (ret === 'day_end') return 'returning';
    if (cand.leg === 'pickup' && (ret === 'full' || ctx.vanFull.has(driverId))) return 'van_full';
    // Haydovchi sexda «Mashina to'ldi» dedi — hech qaysi tur berilmaydi.
    if (ctx.loadFull.has(driverId)) return 'van_full';
    // «Olib kelishga ketaman» — yangi yetkazish bermaydi, olib kelish mumkin.
    if (cand.leg === 'delivery' && ctx.loadDone.has(driverId)) return 'trip_full';
    return null;
  }

  private async baseCost(
    companyId: string,
    driverId: string,
    excludeOrderId: string,
    cache: Map<string, BaseCost>,
  ): Promise<BaseCost> {
    const key = `${driverId}:${excludeOrderId}`;
    const hit = cache.get(key) ?? cache.get(driverId);
    if (hit) return hit;
    const { stops, mode } = await this.driverRoute.stopsFor(companyId, driverId);
    const own = stops.some((s) => s.id === excludeOrderId);
    const cost = await this.stopRoute.routeCost(
      companyId,
      driverId,
      stops.filter((s) => s.id !== excludeOrderId),
      mode,
    );
    // Haydovchining o'z buyurtmasi bo'lmasa natija boshqa nomzodlarda ham to'g'ri.
    cache.set(own ? key : driverId, cost);
    return cost;
  }

  // ===== Ma'lumot =====

  private async loadContext(companyId: string): Promise<DispatchContext> {
    const now = new Date();
    const drivers: DriverRow[] = await this.dataSource.query(
      `SELECT id, full_name, avatar_url FROM users
        WHERE company_id = $1 AND role = 'driver' AND is_active = true
        ORDER BY full_name`,
      [companyId],
    );
    const ids = drivers.map((d) => d.id);
    const details = await driverPresenceDetails(this.dataSource.manager, companyId, now);
    const presence = new Map([...details].map(([id, p]) => [id, p.presence]));
    // Ish kunini boshlagani (`isOnDuty`) — tizim faqat shularga beradi.
    const onDuty = new Set([...details].filter(([, p]) => isOnDuty(p)).map(([id]) => id));
    const open = new Map<string, number>();
    const load = new Map<string, DriverLoad>();
    const returning = new Map<string, string | null>();
    const vanFull = new Set<string>();
    const loadFull = new Set<string>();
    const loadDone = new Set<string>();
    const loading = new Set<string>();
    const onDeliveryTrip = new Set<string>();
    const notReady = new Set<string>();
    const lastOrders = new Set<string>();
    const [rules, doneToday, shiftEnd] = await Promise.all([
      this.rulesFor(companyId),
      this.doneToday(companyId, ids, now),
      this.shiftEnds(companyId, ids, now),
    ]);
    if (ids.length) {
      const last: { user_id: string }[] = await this.dataSource.query(
        `SELECT user_id FROM driver_duty_days
          WHERE company_id = $1 AND work_date = $2 AND ended_at IS NULL
            AND last_orders_at IS NOT NULL`,
        [companyId, dutyDateOf(now)],
      );
      for (const r of last) lastOrders.add(r.user_id);
      const rows: { driver_id: string; n: number }[] = await this.dataSource.query(
        `SELECT driver_id, SUM(n)::int AS n FROM (
           SELECT driver_id, COUNT(*) AS n FROM orders
            WHERE company_id = $1 AND driver_id = ANY($2::uuid[])
              AND status IN ('pending', 'in_transit') AND pickup_mode = 'driver'
            GROUP BY driver_id
           UNION ALL
           SELECT delivery_driver_id, COUNT(*) FROM orders
            WHERE company_id = $1 AND delivery_driver_id = ANY($2::uuid[])
              AND status IN ('ready_for_delivery', 'out_for_delivery')
              AND delivered_at IS NULL AND delivery_mode = 'driver'
            GROUP BY delivery_driver_id
         ) x GROUP BY driver_id`,
        [companyId, ids],
      );
      for (const r of rows) open.set(r.driver_id, Number(r.n) || 0);
      const loads: { driver_id: string; ahead: number; held: number }[] =
        await this.dataSource.query(
          `SELECT driver_id, SUM(ahead)::int AS ahead, SUM(held)::int AS held FROM (
             SELECT driver_id, COUNT(*) AS ahead, 0 AS held FROM orders
              WHERE company_id = $1 AND driver_id = ANY($2::uuid[])
                AND status IN ('pending', 'in_transit') AND pickup_mode = 'driver'
                AND pickup_in_van_at IS NULL
              GROUP BY driver_id
             UNION ALL
             SELECT delivery_driver_id, 0, COUNT(*) FROM orders
              WHERE company_id = $1 AND delivery_driver_id = ANY($2::uuid[])
                AND status = 'ready_for_delivery' AND delivery_mode = 'driver'
                AND workshop_released_at IS NULL
              GROUP BY delivery_driver_id
           ) x GROUP BY driver_id`,
          [companyId, ids],
        );
      for (const l of loads) {
        const row = { pickupsAhead: Number(l.ahead) || 0, deliveriesHeld: Number(l.held) || 0 };
        load.set(l.driver_id, row);
        if (loadingBatch(row)) loading.add(l.driver_id);
      }
      // Yetkazish ochiq (sexda / mashinada / yo‘lda) — olib kelish shu yo‘lga.
      const deliveryTrip: { id: string }[] = await this.dataSource.query(
        `SELECT DISTINCT delivery_driver_id AS id FROM orders
          WHERE company_id = $1 AND delivery_driver_id = ANY($2::uuid[])
            AND delivery_mode = 'driver'
            AND delivered_at IS NULL AND return_handed_at IS NULL
            AND status IN ('ready_for_delivery', 'out_for_delivery')`,
        [companyId, ids],
      );
      for (const r of deliveryTrip) onDeliveryTrip.add(r.id);
      const dayStart = dutyDayStart(now);
      const trips: { driver_id: string; return_reason: string | null }[] =
        await this.dataSource.query(
          `SELECT driver_id, return_reason FROM driver_trips
            WHERE company_id = $1 AND ended_at IS NULL AND returning_at IS NOT NULL
              AND started_at >= $2`,
          [companyId, dayStart.toISOString()],
        );
      for (const t of trips) returning.set(t.driver_id, t.return_reason);
      // «Mashina to'la» deb qaytargan — sexga borib topshirmaguncha (safar
      // yopilmaguncha) unga olib kelish berilmaydi.
      const full: { driver_id: string }[] = await this.dataSource.query(
        `SELECT DISTINCT r.driver_id FROM order_driver_returns r
          WHERE r.company_id = $1 AND r.reason = 'van_full' AND r.created_at >= $2
            AND NOT EXISTS (
              SELECT 1 FROM driver_trips t
               WHERE t.company_id = r.company_id AND t.driver_id = r.driver_id
                 AND t.ended_at > r.created_at)`,
        [companyId, dayStart.toISOString()],
      );
      for (const f of full) vanFull.add(f.driver_id);
      const dayKey = routeDayKey(now);
      const loaded: { id: string; van_full: boolean; load_done: boolean }[] =
        await this.dataSource.query(
          `SELECT id,
                  COALESCE((driver_route->>'vanFull')::boolean, false) AS van_full,
                  COALESCE((driver_route->>'loadDone')::boolean, false) AS load_done
             FROM users
            WHERE company_id = $1 AND id = ANY($2::uuid[])
              AND driver_route->>'day' = $3
              AND (
                (driver_route->>'vanFull')::boolean IS TRUE
                OR (driver_route->>'loadDone')::boolean IS TRUE
              )`,
          [companyId, ids, dayKey],
        );
      for (const u of loaded) {
        if (u.van_full) loadFull.add(u.id);
        if (u.load_done && !u.van_full) loadDone.add(u.id);
      }
      for (const id of ids) {
        if (presence.get(id) !== 'working') continue;
        try {
          await this.payReadiness.assertCanWork(companyId, [id], null);
        } catch {
          notReady.add(id);
        }
      }
    }
    return {
      drivers: new Map(drivers.map((d) => [d.id, d])),
      presence,
      onDuty,
      open,
      load,
      returning,
      vanFull,
      loadFull,
      loadDone,
      loading,
      onDeliveryTrip,
      notReady,
      rules,
      doneToday,
      shiftEnd,
      lastOrders,
    };
  }

  /**
   * Shu buyurtmani qaytarganlar — tizim ularga qayta bermaydi. «Sexda
   * yuklanmadi» (`not_loaded`) faqat o'sha safarga: haydovchi sexga qaytib
   * safari yopilgach u yana nomzod (keyingi yuklashda sig'ishi mumkin).
   */
  private async declinedBy(orderId: string, leg: RouteLeg): Promise<Set<string>> {
    const rows: { driver_id: string }[] = await this.dataSource.query(
      `SELECT DISTINCT r.driver_id FROM order_driver_returns r
        WHERE r.order_id = $1 AND r.leg = $2
          AND r.reason IS DISTINCT FROM 'no_answer' AND r.reason IS DISTINCT FROM 'not_home'
          AND (r.reason IS DISTINCT FROM 'not_loaded' OR NOT EXISTS (
            SELECT 1 FROM driver_trips t
             WHERE t.company_id = r.company_id AND t.driver_id = r.driver_id
               AND t.ended_at > r.created_at))`,
      [orderId, leg],
    );
    return new Set(rows.map((r) => r.driver_id));
  }

  private async lastReturns(orderIds: string[]): Promise<Set<string>> {
    if (!orderIds.length) return new Set();
    const rows: { order_id: string; leg: string }[] = await this.dataSource.query(
      `SELECT DISTINCT order_id, leg FROM order_driver_returns
        WHERE order_id = ANY($1::uuid[]) AND created_at >= now() - interval '1 day'`,
      [orderIds],
    );
    return new Set(rows.map((r) => `${r.order_id}:${r.leg}`));
  }

  /** Bitta buyurtma — bitta tur bo'yicha. */
  async loadCandidate(
    companyId: string,
    orderId: string,
    leg: RouteLeg,
  ): Promise<DispatchCandidate | null> {
    const rows = await this.queryCandidates(companyId, `o.id = $2`, [orderId], leg);
    return rows[0] ?? null;
  }

  /** Navbatdagi BUGUNGI buyurtmalar (ikkala tur), ish tartibida. */
  private async loadPool(companyId: string, rules: DispatchRules, now: Date): Promise<DispatchCandidate[]> {
    const pickups = await this.queryCandidates(
      companyId,
      `o.status = 'pending' AND o.driver_id IS NULL AND o.pickup_mode = 'driver'
        AND o.visit_failed_at IS NULL`,
      [],
      'pickup',
    );
    const deliveries = await this.queryCandidates(
      companyId,
      `o.status = 'ready_for_delivery' AND o.delivery_driver_id IS NULL AND o.delivery_mode = 'driver'`,
      [],
      'delivery',
    );
    return sortForDispatch(
      [...pickups, ...deliveries].filter(
        (c) => isDispatchDay(c.window, now) || offHoursInPool(c.window, rules, now),
      ),
    );
  }

  /** Ishda yo'q haydovchilardagi bugungi buyurtmalar. */
  private async loadHeldBy(
    companyId: string,
    driverIds: string[],
    now: Date,
  ): Promise<DispatchCandidate[]> {
    const pickups = await this.queryCandidates(
      companyId,
      `o.driver_id = ANY($2::uuid[]) AND o.status = 'pending' AND o.pickup_mode = 'driver'`,
      [driverIds],
      'pickup',
    );
    const deliveries = await this.queryCandidates(
      companyId,
      `o.delivery_driver_id = ANY($2::uuid[]) AND o.status = 'ready_for_delivery'
        AND o.workshop_released_at IS NULL AND o.delivery_mode = 'driver'`,
      [driverIds],
      'delivery',
    );
    return [...pickups, ...deliveries].filter((c) => isDispatchDay(c.window, now));
  }

  private async queryCandidates(
    companyId: string,
    where: string,
    params: unknown[],
    leg: RouteLeg,
  ): Promise<DispatchCandidate[]> {
    const rows: Array<Record<string, any>> = await this.dataSource.query(
      `SELECT o.id, o.order_number, o.is_urgent, o.order_type::text AS order_type,
              o.status::text AS status, o.driver_id, o.delivery_driver_id,
              o.pickup_assign_source, o.delivery_assign_source,
              o.pickup_scheduled_at, o.pickup_window_end, o.pickup_window_kind,
              o.delivery_scheduled_at, o.delivery_window_end, o.delivery_window_kind,
              o.workshop_released_at, o.workshop_dispatch_staff_at, o.workshop_dispatch_driver_at,
              o.dispatch_block, o.dispatch_checked_at,
              CASE WHEN o.service_location_lat IS NOT NULL
                   THEN o.service_pin_source ELSE c.location_source END::text AS pin_source,
              COALESCE(o.service_location_lat, c.location_lat)::float AS lat,
              COALESCE(o.service_location_lng, c.location_lng)::float AS lng,
              c.full_name AS customer_name
         FROM orders o
         JOIN customers c ON c.id = o.customer_id
        WHERE o.company_id = $1 AND o.fulfillment_mode = 'workshop' AND ${where}`,
      [companyId, ...params],
    );
    return rows.map((r) => {
      const window = orderWindow(
        {
          pickupScheduledAt: r.pickup_scheduled_at,
          pickupWindowEnd: r.pickup_window_end,
          pickupWindowKind: r.pickup_window_kind,
          deliveryScheduledAt: r.delivery_scheduled_at,
          deliveryWindowEnd: r.delivery_window_end,
          deliveryWindowKind: r.delivery_window_kind,
        },
        leg,
      );
      const lat = r.lat != null && Number.isFinite(Number(r.lat)) && Number(r.lat) !== 0 ? Number(r.lat) : null;
      const lng = r.lng != null && Number.isFinite(Number(r.lng)) && Number(r.lng) !== 0 ? Number(r.lng) : null;
      return {
        id: r.id,
        orderNumber: Number(r.order_number),
        leg,
        customerName: r.customer_name ?? null,
        isUrgent: r.is_urgent === true,
        orderType: r.order_type ?? null,
        window,
        lat: lat != null && lng != null ? lat : null,
        lng: lat != null && lng != null ? lng : null,
        driverId: leg === 'pickup' ? r.driver_id : r.delivery_driver_id,
        source: leg === 'pickup' ? r.pickup_assign_source : r.delivery_assign_source,
        free:
          leg === 'pickup'
            ? r.status === 'pending'
            : r.status === 'ready_for_delivery' &&
              !r.workshop_released_at &&
              !r.workshop_dispatch_staff_at &&
              !r.workshop_dispatch_driver_at,
        block: r.dispatch_block ?? null,
        approxPin: leg === 'pickup' && pinQuality(r.pin_source) === 'approx',
        checkedAt: r.dispatch_checked_at ? new Date(r.dispatch_checked_at) : null,
      };
    });
  }
}

/**
 * Haydovchi ish kunining boshi — 04:00 (`dutyDateOf` bilan bir chegara):
 * yarim tundan keyingi ish kechagi kunning davomi. «Bugun bajargani»,
 * «mashina to'la» va sexga qaytish shu kun ichida sanaladi.
 */
function dutyDayStart(now: Date): Date {
  return atMinuteOf(dutyDateOf(now), ROUTE_DAY_START_MINUTES);
}

const EMPTY_LOAD: DriverLoad = { pickupsAhead: 0, deliveriesHeld: 0 };

export type BaseCost = { km: number; drive: number; late: string[]; lateMin: number; approx: boolean };

export interface DispatchContext {
  drivers: Map<string, DriverRow>;
  presence: Map<string, DriverPresence>;
  /** Ish kunini boshlaganlar — mashina yoki amal bilan «ishda» sanalgan emas. */
  onDuty: Set<string>;
  open: Map<string, number>;
  /** Tur bo'yicha yuk — avtomatik taqsimlash chegaralari uchun. */
  load: Map<string, DriverLoad>;
  /** Sexga qaytayotganlar — sababi (`full` / `day_end` / `other`). */
  returning: Map<string, string | null>;
  vanFull: Set<string>;
  /** Sexda «Mashina to'ldi» degan haydovchilar. */
  loadFull: Set<string>;
  /** Sexda «Olib kelishga ketaman» — yangi yetkazish bermaslik. */
  loadDone: Set<string>;
  /** Bazada hali yuklanmagan yetkazishi bor — partiya bronlangan. */
  loading: Set<string>;
  /**
   * Yetkazish safari ochiq (sexda yuklanmoqda / mashinada / yo‘lda) —
   * olib kelishni shu yo‘lga yopishtirish ustuvor.
   */
  onDeliveryTrip: Set<string>;
  notReady: Set<string>;
  rules: DispatchRules;
  doneToday: Map<string, number>;
  /** Jadvalli haydovchilarning ish tugashi; erkinlar ro'yxatda yo'q. */
  shiftEnd: Map<string, Date>;
  /** «Oxirgi buyurtmalar» ni bosganlar. */
  lastOrders: Set<string>;
}

/**
 * Taqsimlash faqat BUGUNGI ish: kelishilgan vaqti bugun yoki o'tib ketgan
 * (kechikkan), yoki vaqt hali kelishilmagan («kun davomida» deb olinadi).
 * Ertangi buyurtma ertaga — kim ishga kelgani ma'lum bo'lgach.
 */
export function isDispatchDay(window: TimeWindow, now: Date): boolean {
  if (!window.at) return true;
  return routeDayOf(window, now) === 'today';
}

/**
 * Vaqti kelishilmagan buyurtma reys hisobida «bugun, kun davomida» —
 * aks holda u reysga umuman kirmasdi va yo'l hisoblanmasdi.
 */
export function routeWindow(window: TimeWindow, now = new Date()): TimeWindow {
  if (window.at) return window;
  const day = workDateOf(now);
  return {
    at: atMinuteOf(day, 0),
    end: new Date(atMinuteOf(addDays(day, 1), 0).getTime() - 60_000),
    kind: 'day',
  };
}

/** Taxminiy nuqtali olib kelish — reysga daqiqa bilan qo'shilmaydi. */
function isLoose(cand: DispatchCandidate): boolean {
  return cand.leg === 'pickup' && cand.approxPin && cand.lat != null;
}

/** Yo'l hisoblanmaganda (ertangi buyurtma, xaritasiz manzil) — eng bo'shi. */
function rankedBestByLoad(ranked: DriverOption[]): { driverId: string } | null {
  const fit = ranked.filter((o) => !o.skip).sort((a, b) => a.open - b.open);
  return fit[0] ? { driverId: fit[0].driverId } : null;
}

/** Kelishilgan vaqt allaqachon o'tib ketgan. */
export function isOverdue(window: TimeWindow, now: Date): boolean {
  const d = windowDeadline(window);
  return !!d && d.getTime() < now.getTime();
}

/** Ish tartibi: shoshilinch → tezkor → eng yaqin chegara. */
export function sortForDispatch(list: DispatchCandidate[]): DispatchCandidate[] {
  const deadline = (c: DispatchCandidate) =>
    windowDeadline(c.window)?.getTime() ?? Number.POSITIVE_INFINITY;
  return [...list].sort(
    (a, b) =>
      Number(b.isUrgent) - Number(a.isUrgent) ||
      Number(b.orderType === 'express') - Number(a.orderType === 'express') ||
      deadline(a) - deadline(b) ||
      a.orderNumber - b.orderNumber,
  );
}
