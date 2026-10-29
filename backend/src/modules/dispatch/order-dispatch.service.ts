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
  workDateOf,
} from '../../common/settings/attendance-rules';
import {
  capacitySkip,
  effectiveAssignSource,
  handBackBlock,
  leftAtWorkshop,
  rebalanceWorth,
  isDispatchHour,
  isNearDeadline,
  pickDriver,
  rankDriverOptions,
  resolveDispatchRules,
  type DispatchBlock,
  type DispatchRules,
  type DriverLoad,
  type DriverOption,
  type DriverSkipReason,
  type RouteLeg,
} from '../../common/settings/dispatch-rules';
import {
  orderWindow,
  routeDayOf,
  windowDeadline,
  type TimeWindow,
} from '../../common/utils/time-window.util';
import { Company } from '../../entities/company.entity';
import { OrderReturnRequest } from '../../entities/order-return-request.entity';
import { User } from '../../entities/user.entity';
import {
  endDriverDuty,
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
}

/** Tavsiya qatori — ekranda haydovchi nomi bilan. */
export interface DriverSuggestion extends DriverOption {
  name: string;
  avatarUrl: string | null;
  presence: DriverPresence;
  current: boolean;
  best: boolean;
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
    return {
      startedAt: duty?.startedAt?.toISOString() ?? null,
      endedAt: duty?.endedAt?.toISOString() ?? null,
      attendance:
        company?.attendanceEnabled === true &&
        !!me &&
        isAttendanceTracked(me.role, me.attendanceSchedule),
      dispatchMode: resolveDispatchRules(company?.dispatchRules).mode,
    };
  }

  async startDuty(user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    await startDriverDuty(this.dataSource.manager, companyId, user.userId, new Date(), 'button');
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
    const ctx = await this.loadContext(companyId);
    const options = await this.evaluate(companyId, cand, ctx, new Map());
    const ranked = rankDriverOptions(options);
    const hasLocation = cand.lat != null && cand.lng != null;
    const today = isDispatchDay(cand.window, new Date());
    const best = hasLocation && today ? pickDriver(ranked, true) : rankedBestByLoad(ranked);
    const bestId = best && 'driverId' in best ? best.driverId : null;
    return {
      hasLocation,
      /** Bugungi reysga kirmaydi — yo'l hisoblanmadi, faqat ish yuki. */
      laterDay: !today,
      overdue: isOverdue(cand.window, new Date()),
      options: ranked.map<DriverSuggestion>((o) => {
        const d = ctx.drivers.get(o.driverId)!;
        return {
          ...o,
          name: d.full_name,
          avatarUrl: d.avatar_url,
          presence: ctx.presence.get(o.driverId) ?? 'off',
          current: cand.driverId === o.driverId,
          best: o.driverId === bestId,
        };
      }),
    };
  }

  // ===== Avtomatik taqsimlash =====

  /**
   * Bitta tik: avval ishda yo'q haydovchidan qayta olinadi, so'ng navbat
   * taqsimlanadi. Faqat `auto` usulda va sozlangan soatlarda.
   */
  async tick(
    companyId: string,
    now = new Date(),
  ): Promise<{ assigned: number; reclaimed: number; notLoaded: number; moved: number }> {
    const rules = await this.rulesFor(companyId);
    if (rules.mode !== 'auto' || !isDispatchHour(rules, now)) {
      return { assigned: 0, reclaimed: 0, notLoaded: 0, moved: 0 };
    }
    return TenantContext.run(
      { companyId, userId: 'system', role: UserRole.COMPANY_ADMIN },
      async () => {
        const reclaimed = await this.reclaim(companyId, rules, now);
        const notLoaded = await this.releaseNotLoaded(companyId, now);
        const moved = await this.rebalance(companyId, rules, now);
        const assigned = await this.sweep(companyId, rules, now);
        return { assigned, reclaimed, notLoaded, moved };
      },
    );
  }

  /** Navbatdagi BUGUNGI buyurtmalarni eng mos haydovchiga beradi. */
  private async sweep(companyId: string, rules: DispatchRules, now: Date): Promise<number> {
    const pool = (await this.loadPool(companyId, now)).slice(0, SWEEP_MAX_ORDERS);
    if (pool.length === 0) return 0;
    const ctx = await this.loadContext(companyId);
    const returnedAt = await this.lastReturns(pool.map((c) => c.id));
    const baseCache = new Map<string, BaseCost>();
    let assigned = 0;

    for (const cand of pool) {
      // Haydovchi qaytargan va vaqt yaqin — jim qayta berilmaydi, dispetcher
      // hal qiladi (mijozga qo'ng'iroq, vaqtni surish).
      if (
        returnedAt.has(`${cand.id}:${cand.leg}`) &&
        isNearDeadline(windowDeadline(cand.window), now)
      ) {
        await this.markBlocked(cand, 'near_deadline');
        continue;
      }
      const options = await this.evaluate(companyId, cand, ctx, baseCache);
      const decision = pickDriver(
        this.withCapacity(options, cand.leg, ctx, rules),
        cand.lat != null && cand.lng != null,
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
      [companyId, workDateOf(now)],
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
    const workDate = workDateOf(now);
    const [fh, fm] = rules.from.split(':').map(Number);
    const absentCutoff = atMinuteOf(workDate, fh * 60 + fm + DRIVER_ABSENT_AFTER_MINUTES);
    // Ketgan, yoki ish boshlanib bir soatda ISH KUNINI boshlamagan (mashina
    // olgani yoki biror amal qilgani yetmaydi — `isOnDuty`).
    const gone = [...presence.entries()]
      .filter(([, p]) => p.presence === 'left' || (!isOnDuty(p) && now >= absentCutoff))
      .map(([id]) => id);
    if (gone.length === 0) return 0;
    const held = await this.loadHeldBy(companyId, gone, now);
    let moved = 0;
    for (const cand of held) {
      const source = effectiveAssignSource(cand.driverId, cand.source);
      if (handBackBlock({ leg: cand.leg, pickupPending: cand.free, deliveryOnShelf: cand.free, source })) {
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
    const today = isDispatchDay(cand.window, new Date());
    const input: RouteStopInput = {
      id: cand.id,
      orderNumber: cand.orderNumber,
      window: routeWindow(cand.window),
      lat: cand.lat,
      lng: cand.lng,
      leg: cand.leg,
    };
    // Haydovchilar PARALLEL baholanadi — ketma-ket hisob oynani sekinlatardi.
    const evalOne = async (id: string): Promise<DriverOption> => {
      const open = ctx.open.get(id) ?? 0;
      const base: DriverOption = {
        driverId: id,
        skip: null,
        open,
        extraMinutes: null,
        extraKm: null,
        newLate: 0,
        newLateMinutes: 0,
      };
      const skip = this.skipReason(id, cand, ctx, declined);
      if (skip) {
        return { ...base, skip };
      }
      if (!hasLocation || !today) {
        return base;
      }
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
    const ret = ctx.returning.get(driverId);
    if (ret === 'day_end') return 'returning';
    if (cand.leg === 'pickup' && (ret === 'full' || ctx.vanFull.has(driverId))) return 'van_full';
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
    const notReady = new Set<string>();
    if (ids.length) {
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
        load.set(l.driver_id, { pickupsAhead: Number(l.ahead) || 0, deliveriesHeld: Number(l.held) || 0 });
      }
      const dayStart = atMinuteOf(workDateOf(now), 0);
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
      notReady,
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
  private async loadPool(companyId: string, now: Date): Promise<DispatchCandidate[]> {
    const pickups = await this.queryCandidates(
      companyId,
      `o.status = 'pending' AND o.driver_id IS NULL AND o.pickup_mode = 'driver'`,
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
      [...pickups, ...deliveries].filter((c) => isDispatchDay(c.window, now)),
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
      };
    });
  }
}

const EMPTY_LOAD: DriverLoad = { pickupsAhead: 0, deliveriesHeld: 0 };

export type BaseCost = { km: number; drive: number; late: string[]; lateMin: number };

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
  notReady: Set<string>;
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
