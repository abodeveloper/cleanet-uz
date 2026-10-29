import { BadRequestException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AuthUser } from '../../common/interfaces/auth.interface';
import { TenantService } from '../../common/services/tenant.service';
import { businessDayKeyOf } from '../../common/utils/business-time.util';
import { routeDayOf, windowDeadline } from '../../common/utils/time-window.util';
import { User } from '../../entities/user.entity';
import { findActiveStopRow } from './active-stop.query';
import { loadOrInferTripState } from './trip-state.query';
import { sameSpot } from './same-spot';
import { OrderDeliveryService } from './order-delivery.service';
import { OrderIntakeService } from './order-intake.service';
import { OrderStopRouteService, type RouteStopInput } from './order-stop-route.service';
import {
  DEFAULT_DRIVER_ROUTE_MODE,
  DRIVER_ROUTE_MODES,
  tripMode,
  WORKSHOP_HANDOVER_MINUTES,
  type DriverRouteMode,
} from './trip-rules';

/** Sex to'xtashi («gilamlarni olish») — reysda bitta, buyurtma emas. */
export const WORKSHOP_STOP_ID = 'workshop';

/** Manzil kaliti — bitta buyurtma bugun faqat BITTA turda reysda bo'ladi. */
const keyOf = (s: RouteStopInput) => (s.id === WORKSHOP_STOP_ID ? WORKSHOP_STOP_ID : `${s.leg}:${s.id}`);

interface RoutePref {
  mode: DriverRouteMode;
  /** Bugungi saqlangan navbat (`phase:orderId`); boshqa kunniki — bo'sh. */
  order: string[];
  manual: boolean;
  /**
   * Navbat qaysi holatda tuzilgan: hozirgi (faol) mijoz va reysdagi
   * manzillar to'plami. Biri o'zgarsa (boshqa mijozga yo'l oldi, yangi
   * buyurtma tushdi, biri yakunlandi) navbat O'ZI qayta tuziladi.
   */
  basis: string;
}

/** Navbat asosi — faol mijoz + manzillar (tartibsiz). */
const basisOf = (activeId: string | null, stops: RouteStopInput[]) =>
  `${activeId ?? '-'}|${stops.map((x) => `${keyOf(x)}@${x.segment ?? 0}`).sort().join(',')}`;

/**
 * «Bugungi reys» — olib kelish va yetkazish BITTA ro'yxatda. Haydovchi
 * tartibni o'zi tanlaydi (`DriverRouteMode`: avval yetkazish / aralash /
 * avval olib kelish) va istalgan payt almashtiradi — navbat shu tartib
 * bo'yicha qayta quriladi. Hozirgi (faol) mijoz reysda EMAS: reys u
 * tugagan joydan hisoblanadi (`OrderStopRouteService.activeLead`).
 * Turlarning o'z tablari (va o'z tartibi) o'zgarmaydi.
 */
@Injectable()
export class DriverRouteService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly tenantService: TenantService,
    private readonly intake: OrderIntakeService,
    private readonly delivery: OrderDeliveryService,
    private readonly stopRoute: OrderStopRouteService,
  ) {}

  /**
   * Bugungi reys: tartib, navbat (`phase:orderId`) va qo'lda surilganmi.
   * Navbat asosi o'zgargan bo'lsa (haydovchi navbatdan chetlab boshqa
   * mijozga yo'l oldi, yangi buyurtma tushdi) va haydovchi navbatni qo'lda
   * surmagan bo'lsa — SHU YERDA qayta tuziladi. Ilgari buni faqat ochiq
   * «Bugungi reys» ekrani qilardi: tur tabidan yoki boshqa qurilmadan
   * «Yo'ldaman» bosilsa navbat eski joydan qolardi.
   */
  async get(user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const pref = await this.loadPref(user.userId);
    const { stops, activeId } = await this.todayStops(companyId, user.userId);
    if (!pref.manual && pref.basis !== basisOf(activeId, stops) && stops.length >= 2) {
      try {
        return await this.optimize(user);
      } catch (err) {
        // Xaritali manzil 2 tadan kam — tartiblab bo'lmaydi, shunchaki o'qiladi.
        if (!(err instanceof BadRequestException)) throw err;
      }
    }
    return {
      mode: pref.mode,
      manual: pref.manual,
      order: this.ordered(stops, pref).map(keyOf),
    };
  }

  /**
   * Tartibni almashtirish — navbat O'ZI qayta quriladi (haydovchi «avval
   * yetkazaman» desa, yetkazishlar tepaga chiqadi). Qo'lda surilgani ham
   * bekor bo'ladi: yangi tartib — yangi qaror.
   */
  async setMode(user: AuthUser, mode: DriverRouteMode) {
    if (!DRIVER_ROUTE_MODES.includes(mode)) {
      throw new BadRequestException('Noma’lum reys tartibi');
    }
    await this.savePref(user.userId, { mode, order: [], manual: false, basis: '' });
    return this.optimizeOrGet(user);
  }

  /** Haydovchi o'zi surdi — saqlanadi, tizim keyin o'zicha qayta tartiblamaydi. */
  async reorder(user: AuthUser, keys: string[]) {
    const companyId = this.tenantService.requireCompanyId();
    const { stops } = await this.todayStops(companyId, user.userId);
    const known = new Set(stops.map(keyOf));
    const order = keys.filter((k) => known.has(k));
    await this.savePref(user.userId, { order, manual: true });
    return this.get(user);
  }

  /** «Optimal tartib» — tanlangan tartib (guruhlar) ichida eng qulayi. */
  async optimize(user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const pref = await this.loadPref(user.userId);
    const today = await this.todayStops(companyId, user.userId);
    const stops = this.ordered(today.stops, pref);
    if (stops.length < 2) {
      throw new BadRequestException(
        'Optimal tartib uchun bugungi reysda kamida 2 ta manzil bo‘lishi kerak',
      );
    }
    const plan = await this.stopRoute.plan(companyId, user.userId, stops, 'mixed', pref.mode);
    const byId = new Map(stops.map((s) => [s.id, s]));
    const order = plan.orderedIds.map((id) => keyOf(byId.get(id)!));
    await this.savePref(user.userId, {
      order,
      manual: false,
      basis: basisOf(today.activeId, today.stops),
    });
    return { mode: pref.mode, manual: false, order, late: plan.late };
  }

  /** Ekrandagi tartib bo'yicha taxmin (sudrab hali saqlanmagani ham). */
  async plan(user: AuthUser, keys: string[]) {
    const companyId = this.tenantService.requireCompanyId();
    const pref = await this.loadPref(user.userId);
    const { stops } = await this.todayStops(companyId, user.userId);
    const byKey = new Map(stops.map((s) => [keyOf(s), s]));
    const ordered = keys
      .map((k) => byKey.get(k))
      .filter((s): s is RouteStopInput => Boolean(s));
    return this.stopRoute.estimate(companyId, user.userId, ordered, 'mixed', pref.mode);
  }

  /** Ikki va undan ko'p xaritali manzil bo'lsa optimallab, aks holda shunchaki o'qiydi. */
  private async optimizeOrGet(user: AuthUser) {
    try {
      return await this.optimize(user);
    } catch (err) {
      if (err instanceof BadRequestException) return this.get(user);
      throw err;
    }
  }

  /**
   * Bugungi reys manzillari (ikkala tur), hozirgi faol mijozsiz. Gilami
   * hali SEXDA turgan bugungi yetkazishlar («Menda») — SEX to'xtashidan
   * keyin (bosqichlar, `RouteStopInput.segment`):
   * - safar boshlanmagan: SEX → hamma manzillar;
   * - safarda: mashinadagilar va olib kelishlar → SEX → sexdan olinadiganlar;
   * - «Sexga qaytyapman»: hisob baribir sexdan boshlanadi, alohida
   *   to'xtash kerak emas — olinadiganlar shu safarga qo'shiladi.
   * Sex nuqtasi sozlanmagan bo'lsa to'xtash ham yo'q (yolg'on yo'l qurilmaydi).
   */
  private async todayStops(
    companyId: string,
    driverId: string,
    /**
     * Taqsimlash «agar shu haydovchiga bersak» deb so'raydi: nomzod olib
     * kelish yoki (gilami sexda turgan) yetkazish reysga QO'SHIB hisoblanadi.
     */
    extra: { pickups?: RouteStopInput[]; held?: RouteStopInput[] } = {},
  ): Promise<{ stops: RouteStopInput[]; activeId: string | null }> {
    const now = new Date();
    const active = await findActiveStopRow(this.dataSource.manager, companyId, driverId);
    const today = (x: RouteStopInput) =>
      x.id !== active?.orderId && routeDayOf(x.window, now) === 'today';
    const loaded = (await this.delivery.deliveryRouteStops(companyId, driverId)).filter(today);
    const pickups = [
      ...(await this.intake.pickupRouteStops(companyId, driverId)).filter(today),
      ...(extra.pickups ?? []),
    ];
    const held = [
      ...(await this.delivery.heldDeliveryRouteStops(companyId, driverId)).filter(today),
      ...(extra.held ?? []),
    ];
    const activeId = active?.orderId ?? null;
    if (held.length === 0) return { stops: [...loaded, ...pickups], activeId };

    const trip = tripMode(
      await loadOrInferTripState(this.dataSource.manager, companyId, driverId),
    );
    const workshop = trip === 'returning' ? null : await this.stopRoute.workshopPoint(companyId);
    if (!workshop) {
      // Sexga qaytyapti (hisob sexdan) yoki sex nuqtasi yo'q — bosqichsiz.
      return { stops: [...loaded, ...pickups, ...held], activeId };
    }
    const started = trip !== 'plan';
    const stop: RouteStopInput = {
      id: WORKSHOP_STOP_ID,
      orderNumber: 0,
      window: { at: null, end: null, kind: null },
      lat: workshop.lat,
      lng: workshop.lng,
      leg: 'delivery',
      serviceMinutes: WORKSHOP_HANDOVER_MINUTES,
    };
    // Sexdan olinadigan yetkazish bilan BIR JOYDAGI ish (kirini olish) ham
    // sexdan keyin — bitta tashrif bo'ladi. Aks holda haydovchi bir uyga
    // ikki marta borardi: kirini olib sexga, keyin tozasini olib qaytib.
    const pt = (x: RouteStopInput) => ({ lat: x.lat, lng: x.lng });
    const joinsHeld = (x: RouteStopInput) => held.some((h) => sameSpot(pt(h), pt(x)));
    const before = (x: RouteStopInput) => (started ? (joinsHeld(x) ? 2 : 0) : 1);
    return {
      stops: [
        ...loaded.map((x) => ({ ...x, segment: before(x) })),
        ...pickups.map((x) => ({ ...x, segment: before(x) })),
        { ...stop, segment: started ? 1 : 0 },
        ...held.map((x) => ({ ...x, segment: started ? 2 : 1 })),
      ],
      activeId,
    };
  }

  /**
   * Saqlangan navbat (bugungi) birinchi, qolganlari — tartib qoidasi
   * bo'yicha: guruhlar (avval yetkazish …), aralashda — kelishilgan vaqt
   * chegarasi bo'yicha. Har tur ichida o'z reys tartibi saqlanadi.
   */
  private ordered(stops: RouteStopInput[], pref: RoutePref): RouteStopInput[] {
    const byKey = new Map(stops.map((s) => [keyOf(s), s]));
    const saved = pref.order.map((k) => byKey.get(k)).filter((s): s is RouteStopInput => !!s);
    const savedSet = new Set(saved);
    const rest = stops.filter((s) => !savedSet.has(s));
    const deadline = (s: RouteStopInput) =>
      windowDeadline(s.window)?.getTime() ?? Number.POSITIVE_INFINITY;
    let tail: RouteStopInput[];
    if (pref.mode === 'mixed') {
      tail = [...rest].sort((a, b) => deadline(a) - deadline(b));
    } else {
      const first = pref.mode === 'delivery_first' ? 'delivery' : 'pickup';
      tail = [...rest.filter((s) => s.leg === first), ...rest.filter((s) => s.leg !== first)];
    }
    // Bosqichlar buzilmasin (sexdan olinadigan sexdan OLDIN turmasin) —
    // barqaror saralash: bosqich ichidagi tartib saqlanadi.
    return [...saved, ...tail]
      .map((x, i) => ({ x, i }))
      .sort((a, b) => (a.x.segment ?? 0) - (b.x.segment ?? 0) || a.i - b.i)
      .map(({ x }) => x);
  }

  /**
   * Haydovchining bugungi reys manzillari (hozirgi mijozsiz) va tanlagan
   * reys tartibi — taqsimlash nomzodni shu reysga qo'shib baholaydi.
   */
  async stopsFor(
    companyId: string,
    driverId: string,
    extra: { pickups?: RouteStopInput[]; held?: RouteStopInput[] } = {},
  ): Promise<{ stops: RouteStopInput[]; mode: DriverRouteMode }> {
    const [{ stops }, pref] = await Promise.all([
      this.todayStops(companyId, driverId, extra),
      this.loadPref(driverId),
    ]);
    return { stops, mode: pref.mode };
  }

  private async loadPref(userId: string): Promise<RoutePref> {
    const row = await this.dataSource.getRepository(User).findOne({
      where: { id: userId },
      select: ['id', 'driverRoute'],
    });
    const raw = row?.driverRoute ?? null;
    const mode = DRIVER_ROUTE_MODES.includes(raw?.mode as DriverRouteMode)
      ? (raw!.mode as DriverRouteMode)
      : DEFAULT_DRIVER_ROUTE_MODE;
    // Navbat faqat O'SHA kuni amal qiladi — ertalab yangi reys.
    const today = businessDayKeyOf(new Date());
    const fresh = raw?.day === today;
    return {
      mode,
      order: fresh && Array.isArray(raw?.order) ? raw!.order! : [],
      manual: fresh ? Boolean(raw?.manual) : false,
      basis: fresh && typeof raw?.basis === 'string' ? raw.basis : '',
    };
  }

  private async savePref(userId: string, patch: Partial<RoutePref>) {
    const cur = await this.loadPref(userId);
    const next = { ...cur, ...patch, day: businessDayKeyOf(new Date()) };
    await this.dataSource.getRepository(User).update({ id: userId }, { driverRoute: next });
  }
}
