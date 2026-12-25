import { orderPinSql } from '../../common/utils/order-service-address.util';
import { findActiveStopRow } from './active-stop.query';
import { sameSpot } from './same-spot';
import { loadOrInferTripState } from './trip-state.query';
import {
  pauseMinutesLeft,
  tripMode,
  WORKSHOP_HANDOVER_MINUTES,
  type DriverRouteMode,
  type TripMode,
} from './trip-rules';
import { BadRequestException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { resolveAttendanceRules } from '../../common/settings/attendance-rules';
import { Company } from '../../entities/company.entity';
import {
  windowDeadline,
  windowWire,
  type TimeWindow,
  type TimeWindowKind,
} from '../../common/utils/time-window.util';
import { RoutingService } from '../driver-tracking/routing.service';
import {
  minutesCostMatrix,
  planGroupedRoute,
  routeGain,
  simulateRoute,
  stopServiceMinutes,
  type LatLng,
  type RouteLeg,
} from '../driver-tracking/routing-rules';

/** Manzilda turish o'rtachasi shuncha vaqt keshlanadi (kunda sekin o'zgaradi). */
const STOP_SERVICE_CACHE_MS = 60 * 60_000;
/** O'rtacha uchun olinadigan tashriflar davri. */
const STOP_SERVICE_WINDOW_DAYS = 30;

export type RouteStopLeg = 'pickup' | 'delivery';
/** Bitta tur yoki «Bugungi reys» (ikkala tur bitta ro'yxatda). */
export type RouteScope = RouteStopLeg | 'mixed';

/** Reys optimallashtirishda haydovchi joyi shu yoshgacha ishonchli. */
const OPTIMIZE_DRIVER_FIX_MAX_AGE_MS = 4 * 60 * 60_000;

/** Tartiblanadigan manzil — buyurtma va uning xaritadagi nuqtasi. */
export interface RouteStopInput {
  id: string;
  orderNumber: number;
  /** Mijoz bilan kelishilgan ORALIQ (olib ketish yoki yetkazish). */
  window: TimeWindow;
  lat: string | number | null;
  lng: string | number | null;
  /** «Bugungi reys» da — manzil turi (turishi va guruhi shundan). */
  leg?: RouteStopLeg;
  /**
   * Bosqich (`0` dan): reys bosqichlar ketma-ketligida quriladi — masalan
   * «mashinadagilar → SEX (gilamlarni olish) → sexdan olinadiganlar».
   * Bosqich ichida eng qulay tartib, keyingisi oldingisining oxiridan.
   */
  segment?: number;
  /** Manzilda turish (daqiqa) — sex to'xtashi uchun (`WORKSHOP_HANDOVER_MINUTES`). */
  serviceMinutes?: number;
  /**
   * Nuqta TAXMINIY yoki yo'q (operator qidiruvdan / xaritadan qo'ygan,
   * `pinQuality` = `approx`). Bunday olib kelish reysga daqiqa bilan
   * kirmaydi — «Bugun olib kelinadi» ro'yxatida turadi.
   */
  approxPin?: boolean;
}

/** Chegaragacha shundan kam qolsa — «qisqa» (sariq). */
export const ROUTE_TIGHT_MINUTES = 30;

export interface RouteStopEstimate {
  orderId: string;
  /** Taxminiy yetib borish; pinsiz manzilda `null`. */
  etaAt: string | null;
  /** Oldingi manzildan (birinchisida — boshlanish nuqtasidan) masofa. */
  km: number | null;
  approx: boolean;
  /** Kelishilgan oraliqqa: ulguradi / qisqa / kechikadi; vaqtsizda `null`. */
  state: 'ok' | 'tight' | 'late' | null;
  lateMinutes: number | null;
}

export interface RouteEstimate {
  /** `active` — hozirgi mijozdan (u tugagach). */
  from: 'vehicle' | 'phone' | 'workshop' | 'active' | null;
  stops: RouteStopEstimate[];
  summary: {
    count: number;
    totalKm: number;
    /** Har manzilda turish hisobga olingan (daqiqa). */
    stopMinutes: number;
    /** `true` — korxonaning oxirgi 30 kundagi tashriflari o'rtachasi. */
    stopMinutesFromData: boolean;
    /** «Bugungi reys» da — har turning o'z turishi. */
    stopMinutesByLeg?: { pickup: number; delivery: number };
    /** Oxirgi manzilga yetib borish taxmini. */
    finishAt: string | null;
    lateCount: number;
    approx: boolean;
    /**
     * Shu tartib «Optimal tartib» tavsiyasi bilan solishtirilganda: tavsiya
     * qancha km / daqiqa / kechikish tejaydi. `null` — solishtirib bo'lmaydi
     * (xarita nuqtali manzil 2 tadan kam). Haydovchi tavsiyadan
     * foydalanmayotganini shundan biladi.
     */
    recommended: {
      better: boolean;
      kmSaved: number;
      minutesSaved: number;
      lateFewer: number;
      lateMinutesSaved: number;
    } | null;
    /**
     * «Bugungi reys»: BOSHQA reys tartibi kechikishni kamaytiradi — masalan
     * «Avval yetkazish» da kechikkan mijoz «Aralash» da o'z vaqtida. Tavsiya
     * faqat tanlangan tartib ICHIDA solishtirardi va buni yashirardi.
     */
    betterMode?: {
      mode: DriverRouteMode;
      lateFewer: number;
      lateMinutesSaved: number;
    } | null;
    /**
     * Hozir korxonaning ish vaqtidan (davomat sozlamasi) tashqari — ekran
     * buni aytadi. Taxmin baribir HOZIRDAN (haqiqat).
     */
    afterHours: boolean;
    /**
     * Hozir borayotgan mijoz — reys u TUGAGAN paytdan hisoblanadi.
     * `minutes` — tugashigacha (yo'l + qolgan turish); `null` — nuqtasi yo'q.
     */
    activeStop: { orderNumber: number; leg: RouteStopLeg; minutes: number | null } | null;
    /** Safar: `plan` — hali boshlanmagan (vaqtlar «hozir chiqsangiz»). */
    mode: TripMode;
    /** Ochiq to'xtash — vaqtlar qolgan daqiqaga surilgan. */
    pause: { reason: string; minutesLeft: number } | null;
    /** «Sexga qaytyapman» — sexga yetib borish. */
    workshopEta: string | null;
    /** Oxirgi mijozdan keyin sexga qaytish (topshirish uchun). */
    returnAt: string | null;
  };
}

export interface RouteLateStop {
  orderId: string;
  orderNumber: number;
  scheduledAt: string;
  /** Oraliq oxiri va turi — ekranda «Bugun, 14:00–17:00» deb yoziladi. */
  windowEnd: string | null;
  windowKind: TimeWindowKind | null;
  etaAt: string;
}

/**
 * Haydovchi reysining «Optimal tartib»i — olib kelish ham, yetkazish ham
 * SHU bitta qoidadan (`planTimedRoute`): yo'l bo'ylab vaqt (OSRM yoki
 * taxmin), boshlanish — haydovchining joyi, bo'lmasa sex; kelishilgan
 * ORALIQ qat'iy (boshidan oldin borilmaydi, oxiridan keyin — kechikish). Pinsiz manzillar oxirida avvalgi tartibda qoladi (ularni taxmin
 * qilib yolg'on yo'l qurmaslik).
 */
@Injectable()
export class OrderStopRouteService {
  private readonly serviceCache = new Map<
    string,
    { at: number; value: { minutes: number; fromData: boolean } }
  >();

  constructor(
    private readonly dataSource: DataSource,
    private readonly routing: RoutingService,
  ) {}

  /**
   * Bir manzilda turish — korxonaning haqiqiy tashriflaridan
   * (`stopServiceMinutes`). Olib kelish va yetkazish ALOHIDA: gilamni
   * o'lchab olish topshirishdan uzoqroq. Yetib kelish — joydan yoki «Yetib
   * keldim» tugmasidan, ketish — joydan yoki amal (olindi/topshirildi)
   * paytidan; 2 soatdan uzoq yozuv (unutilgan) olinmaydi.
   */
  async serviceMinutes(
    companyId: string,
    leg: RouteStopLeg,
  ): Promise<{ minutes: number; fromData: boolean }> {
    const key = `${companyId}:${leg}`;
    const hit = this.serviceCache.get(key);
    if (hit && Date.now() - hit.at < STOP_SERVICE_CACHE_MS) return hit.value;
    const rows: Array<{ m: string }> = await this.dataSource.query(
      `SELECT EXTRACT(EPOCH FROM COALESCE(left_at, action_at)
                                 - COALESCE(arrived_at, button_at)) / 60 AS m
         FROM order_visits
        WHERE company_id = $1 AND leg = $2
          AND COALESCE(arrived_at, button_at) >= now() - make_interval(days => ${STOP_SERVICE_WINDOW_DAYS})
          AND COALESCE(left_at, action_at) > COALESCE(arrived_at, button_at)
          AND COALESCE(left_at, action_at) - COALESCE(arrived_at, button_at) <= interval '2 hours'`,
      [companyId, leg],
    );
    const value = stopServiceMinutes(rows.map((r) => Number(r.m)));
    this.serviceCache.set(key, { at: Date.now(), value });
    return value;
  }

  /** `stops` — joriy tartibda; javob — yangi tartib va ulgurmaydiganlar. */
  async plan(
    companyId: string,
    driverId: string,
    stops: RouteStopInput[],
    leg: RouteScope,
    routeMode: DriverRouteMode = 'mixed',
  ): Promise<{ orderedIds: string[]; late: RouteLateStop[] }> {
    const ctx = await this.prepare(companyId, driverId, stops, leg);
    if (ctx.withPin.length < 2) {
      throw new BadRequestException(
        'Optimal tartib uchun kamida 2 ta manzilda xarita nuqtasi bo‘lishi kerak',
      );
    }
    const { withPin, withoutPin, now } = ctx;
    // Mijoz bilan kelishilgan oraliq — tartibning qat'iy qismi.
    const plan = bestRoute(ctx, routeMode);
    return {
      orderedIds: [...plan.order.map((i) => withPin[i].id), ...withoutPin],
      // Kelishilgan vaqtga ulgurmaydiganlar — haydovchi mijozga oldindan aytsin.
      late: plan.late.map((i) => ({
        orderId: withPin[i].id,
        orderNumber: withPin[i].orderNumber,
        scheduledAt: withPin[i].window.at!.toISOString(),
        ...windowWire(withPin[i].window),
        etaAt: new Date(now + plan.arrival[i] * 60_000).toISOString(),
      })),
    };
  }

  /**
   * HOZIRGI tartib bo'yicha reys taxmini — haydovchi ekrani har manzil
   * yonida «~19:35 · 4,2 km» va ulgurish holatini ko'rsatadi. Tartib
   * o'zgartirilmaydi; hisob «Optimal tartib» bilan bir xil
   * (`simulateRoute`). Pinsiz manzil uchun taxmin yo'q (yo'lini bilmaymiz)
   * va u keyingi manzil vaqtiga ham qo'shilmaydi.
   */
  async estimate(
    companyId: string,
    driverId: string,
    stops: RouteStopInput[],
    leg: RouteScope,
    routeMode: DriverRouteMode = 'mixed',
  ): Promise<RouteEstimate> {
    const ctx = await this.prepare(companyId, driverId, stops, leg);
    const { withPin, now } = ctx;
    const order = withPin.map((_, i) => i);
    const sim = simulateRoute(
      ctx.cost,
      ctx.startCost,
      ctx.windows,
      order,
      ctx.svc,
    );
    const byId = new Map<string, RouteStopEstimate>();
    let totalKm = 0;
    let approx = false;
    withPin.forEach((stop, i) => {
      const leg =
        i === 0 ? (ctx.startLegs?.[0]?.[0] ?? null) : (ctx.legs[i - 1]?.[i] ?? null);
      if (leg) {
        totalKm += leg.km;
        approx ||= leg.approx;
      }
      const w = ctx.windows[i];
      const arrival = sim.arrival[i];
      byId.set(stop.id, {
        orderId: stop.id,
        etaAt: new Date(now + arrival * 60_000).toISOString(),
        km: leg ? leg.km : null,
        approx: leg?.approx ?? false,
        state: w
          ? arrival > w.close
            ? 'late'
            : w.close - arrival <= ROUTE_TIGHT_MINUTES
              ? 'tight'
              : 'ok'
          : null,
        lateMinutes: w && arrival > w.close ? Math.round(arrival - w.close) : null,
      });
    });
    // Tizim tavsiyasi — o'sha matritsa ustida, qo'shimcha xarita so'rovisiz.
    let recommended: RouteEstimate['summary']['recommended'] = null;
    let betterMode: RouteEstimate['summary']['betterMode'] = null;
    if (withPin.length >= 2) {
      // Tavsiya — haydovchi tanlagan reys tartibi (guruhlar) ichida, «Optimal
      // tartib» bilan AYNAN bir funksiyadan (`bestRoute`).
      const best = bestRoute(ctx, routeMode);
      const bestSim = simulateRoute(
        ctx.cost,
        ctx.startCost,
        ctx.windows,
        best.order,
        ctx.svc,
      );
      recommended = routeGain(
        {
          km: orderKm(ctx, order),
          finish: sim.finish,
          late: sim.late.length,
          lateMin: sim.lateMin,
        },
        {
          km: orderKm(ctx, best.order),
          finish: bestSim.finish,
          late: bestSim.late.length,
          lateMin: bestSim.lateMin,
        },
      );
      // Reys tartibi endi bitta (avval yetkazish) — boshqa tartibga o'tish taklif qilinmaydi.
    }
    return {
      // Haydovchi qaysi joydan boshlashi — «sexdan» yoki «hozirgi joyingizdan».
      from: ctx.from,
      stops: stops.map(
        (s) =>
          byId.get(s.id) ?? {
            orderId: s.id,
            etaAt: null,
            km: null,
            approx: false,
            state: null,
            lateMinutes: null,
          },
      ),
      summary: {
        count: stops.length,
        totalKm: Math.round(totalKm * 10) / 10,
        stopMinutes: ctx.service.minutes,
        stopMinutesFromData: ctx.service.fromData,
        ...(ctx.byLeg ? { stopMinutesByLeg: ctx.byLeg } : {}),
        finishAt: withPin.length
          ? new Date(
              now + (sim.finish - (ctx.svc[order[order.length - 1]] ?? 0)) * 60_000,
            ).toISOString()
          : null,
        lateCount: sim.late.length,
        approx,
        recommended,
        ...(leg === 'mixed' ? { betterMode } : {}),
        afterHours: await this.isAfterHours(companyId, Date.now()),
        mode: ctx.mode,
        pause: ctx.pauseReason ? { reason: ctx.pauseReason, minutesLeft: ctx.pauseLeft } : null,
        workshopEta: ctx.workshopEta ? new Date(ctx.workshopEta).toISOString() : null,
        // Oxirgi mijozdan sexga qaytish — gilam sexga olib boriladi, «hammasini
        // tugatasiz» yolg'iz o'zi kunning oxirini aytmasdi.
        returnAt: await this.returnAt(ctx, order, sim.finish),
        activeStop: ctx.active,
      },
    };
  }

  /**
   * Yo'l matritsasini BITTA so'rovda oldindan keshlash: haydovchining
   * manzillari, nomzod, boshlanish nuqtasi va sex (hammasi hammasiga).
   * Taqsimlash har haydovchi uchun ikki-uch reys hisoblaydi va har biri
   * yangi nuqta qo'shgani uchun butun jadvalni qaytadan so'rardi — oyna
   * 10 soniyagacha kutardi. Kesh juftlik bo'yicha (`RoutingService`).
   */
  async warm(companyId: string, driverId: string, stops: RouteStopInput[]): Promise<void> {
    const pts: LatLng[] = [];
    for (const s of stops) {
      const lat = Number(s.lat);
      const lng = Number(s.lng);
      if (s.lat != null && s.lng != null && Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0)) {
        pts.push({ lat, lng });
      }
    }
    const start = await this.startPoint(companyId, driverId);
    if (start) pts.push(start.point);
    const ws = await this.workshopPoint(companyId);
    if (ws) pts.push(ws);
    // Jadval chegarasi (manba + manzil ≤ 60) — sig'masa oddiy yo'l bilan.
    if (pts.length >= 2 && pts.length <= 30) await this.routing.matrix(pts, pts);
  }

  /**
   * Reysning NARXI — tanlangan tartib ichidagi eng qulay navbat bo'yicha:
   * yo'l (km), oxirgi manzil tugashi (daqiqa, hozirdan) va kechikishlar.
   * Taqsimlash shu bilan «buyurtmani kimga bersak reys qanchaga uzayadi va
   * kim kechikadi» deb solishtiradi (`OrderDispatchService`). Xaritasiz
   * manzillar hisobga kirmaydi.
   */
  async routeCost(
    companyId: string,
    driverId: string,
    stops: RouteStopInput[],
    routeMode: DriverRouteMode,
  ): Promise<{ km: number; drive: number; late: string[]; lateMin: number; approx: boolean }> {
    const ctx = await this.prepare(companyId, driverId, stops, 'mixed');
    if (ctx.withPin.length === 0) return { km: 0, drive: 0, late: [], lateMin: 0, approx: false };
    const best = bestRoute(ctx, routeMode);
    const sim = simulateRoute(ctx.cost, ctx.startCost, ctx.windows, best.order, ctx.svc);
    // HAYDASH vaqti (kutish va turishsiz): reys tugashi bilan solishtirilsa
    // bo'sh haydovchi kechki buyurtmani «kutish» uchun hech qachon olmasdi.
    let drive = 0;
    // Yoqilgan yo'l xizmati javob bermay, masofa to'g'ri chiziqdan olindi.
    let approx = false;
    best.order.forEach((s, k) => {
      drive += k === 0 ? (ctx.startCost?.[s] ?? 0) : (ctx.cost[best.order[k - 1]]?.[s] ?? 0);
      const leg = k === 0 ? ctx.startLegs?.[0]?.[s] : ctx.legs[best.order[k - 1]]?.[s];
      approx ||= leg?.approx === true;
    });
    return {
      approx: approx && this.routing.enabled,
      km: Math.round(orderKm(ctx, best.order) * 10) / 10,
      drive: Math.round(drive),
      late: sim.late.map((i) => ctx.withPin[i].id),
      lateMin: Math.round(sim.lateMin),
    };
  }

  /**
   * Faol manzil (`findActiveStopRow` — «bir vaqtda bitta mijoz» to'sig'i
   * bilan BITTA so'rov) qachon tugaydi: yetib kelgan bo'lsa (tugma yoki
   * joydan) — qolgan turish vaqti; yo'q bo'lsa — u yergacha yo'l + turish.
   * Nuqtasi yo'q bo'lsa `minutes: null` — taxmin qilinmaydi, ekran aytadi.
   * Faol manzil hisoblanayotgan ro'yxatning o'zida bo'lsa — qo'shilmaydi.
   */
  private async activeLead(
    companyId: string,
    driverId: string,
    start: LatLng | null,
    stops: RouteStopInput[],
  ): Promise<{
    orderNumber: number;
    leg: RouteStopLeg;
    point: LatLng | null;
    minutes: number | null;
  } | null> {
    const active = await findActiveStopRow(this.dataSource.manager, companyId, driverId);
    if (!active || stops.some((x) => x.id === active.orderId)) return null;
    const rows: { lat: number | null; lng: number | null; arrived: Date | null }[] =
      await this.dataSource.query(
        `SELECT ${orderPinSql('lat')}::float AS lat,
                ${orderPinSql('lng')}::float AS lng,
                (SELECT COALESCE(v.button_at, v.arrived_at) FROM order_visits v
                  WHERE v.order_id = o.id AND v.leg = $3) AS arrived
           FROM orders o JOIN customers c ON c.id = o.customer_id
          WHERE o.company_id = $1 AND o.id = $2`,
        [companyId, active.orderId, active.leg],
      );
    const row = rows[0];
    const base = { orderNumber: active.orderNumber, leg: active.leg };
    const lat = Number(row?.lat);
    const lng = Number(row?.lng);
    if (!row || row.lat == null || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      return { ...base, point: null, minutes: null };
    }
    const point = { lat, lng };
    const service = (await this.serviceMinutes(companyId, active.leg)).minutes;
    if (row.arrived) {
      const spent = (Date.now() - new Date(row.arrived).getTime()) / 60_000;
      return { ...base, point, minutes: Math.max(0, Math.round(service - spent)) };
    }
    if (!start) return { ...base, point, minutes: service };
    const leg = (await this.routing.matrix([start], [point]))[0]?.[0];
    return { ...base, point, minutes: Math.round((leg?.minutes ?? 0) + service) };
  }

  /** Sex nuqtasi — korxonaning YAGONA joyi (davomat sozlamasidagi sex). */
  async workshopPoint(companyId: string): Promise<LatLng | null> {
    const company = await this.dataSource.getRepository(Company).findOne({
      where: { id: companyId },
      select: ['id', 'attendanceRules'],
    });
    const loc = company ? resolveAttendanceRules(company.attendanceRules).location : null;
    return loc ? { lat: loc.lat, lng: loc.lng } : null;
  }

  /** Oxirgi xaritali mijozdan sexga — reys tugagach qaytish payti. */
  private async returnAt(
    ctx: { workshop: LatLng | null; withPin: { point: LatLng }[]; now: number },
    order: number[],
    finish: number,
  ): Promise<string | null> {
    if (!ctx.workshop || order.length === 0) return null;
    const last = ctx.withPin[order[order.length - 1]].point;
    const leg = (await this.routing.matrix([last], [ctx.workshop]))[0]?.[0];
    if (!leg) return null;
    return new Date(ctx.now + (finish + leg.minutes) * 60_000).toISOString();
  }

  /** Hozir korxonaning ish vaqtidan TASHQARIMI (Toshkent, `attendanceRules`). */
  private async isAfterHours(companyId: string, now: number): Promise<boolean> {
    const company = await this.dataSource.getRepository(Company).findOne({
      where: { id: companyId },
      select: ['id', 'attendanceRules'],
    });
    const { workStart, workEnd } = resolveAttendanceRules(company?.attendanceRules);
    const tashkent = new Date(now + 5 * 3600_000);
    const minute = tashkent.getUTCHours() * 60 + tashkent.getUTCMinutes();
    // Ish tugagandan keyin HAM, yarim tundan ish boshlanguncha HAM.
    return minute >= workEnd || minute < workStart;
  }

  /** Pinli/pinsiz ajratish, yo'l matritsasi, boshlanish nuqtasi, oraliqlar. */
  private async prepare(
    companyId: string,
    driverId: string,
    stops: RouteStopInput[],
    leg: RouteScope,
  ) {
    // Har tur o'z turishi bilan: gilamni o'lchab olish topshirishdan uzoqroq.
    const pickupSvc = leg === 'delivery' ? null : await this.serviceMinutes(companyId, 'pickup');
    const deliverySvc = leg === 'pickup' ? null : await this.serviceMinutes(companyId, 'delivery');
    const service =
      leg === 'pickup'
        ? pickupSvc!
        : leg === 'delivery'
          ? deliverySvc!
          : {
              minutes: Math.round((pickupSvc!.minutes + deliverySvc!.minutes) / 2),
              fromData: pickupSvc!.fromData && deliverySvc!.fromData,
            };
    const byLeg =
      leg === 'mixed' ? { pickup: pickupSvc!.minutes, delivery: deliverySvc!.minutes } : null;
    const withPin: Array<{
      id: string;
      orderNumber: number;
      window: TimeWindow;
      point: LatLng;
      leg: RouteStopLeg;
      segment: number;
      serviceMinutes?: number;
    }> = [];
    const withoutPin: string[] = [];
    for (const s of stops) {
      const lat = Number(s.lat);
      const lng = Number(s.lng);
      if (
        s.lat != null &&
        s.lng != null &&
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        !(lat === 0 && lng === 0)
      ) {
        withPin.push({
          id: s.id,
          orderNumber: s.orderNumber,
          window: s.window,
          point: { lat, lng },
          leg: s.leg ?? (leg === 'mixed' ? 'pickup' : leg),
          segment: s.segment ?? 0,
          serviceMinutes: s.serviceMinutes,
        });
      } else {
        withoutPin.push(s.id);
      }
    }

    const points = withPin.map((s) => s.point);
    const legs = points.length ? await this.routing.matrix(points, points) : [];
    const cost = minutesCostMatrix(legs);

    const start = await this.startPoint(companyId, driverId);
    // Hozir borayotgan mijoz bo'lsa reys O'SHA YERDAN va u tugagan paytdan
    // boshlanadi — aks holda hamma vaqt «to'g'ridan-to'g'ri 1-mijozga»
    // deb hisoblanib, 20–40 daqiqa erta chiqardi.
    // SAFAR holati (`loadTripState`): reja / yo'lda / to'xtash / sexga qaytish.
    const trip = await loadOrInferTripState(this.dataSource.manager, companyId, driverId);
    const mode = tripMode(trip);
    const workshop = await this.workshopPoint(companyId);
    // Sexga qaytayotgan bo'lsa — qolganlari KEYINGI safar: sexgacha yo'l +
    // topshirish, keyin sexdan. Faol mijoz bu holatda hisobga olinmaydi.
    let workshopEta: number | null = null;
    let returnLead = 0;
    if (mode === 'returning' && workshop) {
      const toWs = start
        ? ((await this.routing.matrix([start.point], [workshop]))[0]?.[0]?.minutes ?? 0)
        : 0;
      workshopEta = Date.now() + toWs * 60_000;
      returnLead = toWs + WORKSHOP_HANDOVER_MINUTES;
    }
    const active =
      mode === 'returning'
        ? null
        : await this.activeLead(companyId, driverId, start?.point ?? null, stops);
    const useActive = !!active?.point && active.minutes != null;
    const origin =
      mode === 'returning' && workshop ? workshop : useActive ? active!.point! : start?.point;
    let startLegs: RouteLeg[][] | null = null;
    let startCost: number[] | null = null;
    if (origin && points.length) {
      startLegs = await this.routing.matrix([origin], points);
      startCost = (startLegs[0] ?? []).map((leg) => leg.minutes);
    }

    // Reys shu paytdan boshlanadi: faol mijoz tugashi yoki sexga qaytib
    // topshirish, ustiga to'xtashdan qolgan vaqt.
    const pauseLeft = pauseMinutesLeft(trip?.pause ?? null);
    const leadMinutes =
      (mode === 'returning' ? returnLead : useActive ? (active?.minutes ?? 0) : 0) + pauseLeft;
    const now = Date.now() + leadMinutes * 60_000;
    const minutes = (d: Date) => (d.getTime() - now) / 60_000;
    const windows = withPin.map(({ window }) => {
      const deadline = windowDeadline(window);
      return window.at && deadline
        ? {
            open: minutes(window.at),
            close: minutes(deadline),
            exact: window.kind === 'exact',
          }
        : null;
    });
    // Har manzilning turishi (aralash reysda turiga qarab).
    const svc = withPin.map((p) =>
      p.serviceMinutes ?? (byLeg ? byLeg[p.leg] : service.minutes),
    );
    return {
      withPin,
      withoutPin,
      svc,
      byLeg,
      legs,
      cost,
      startLegs,
      startCost,
      windows,
      now,
      service,
      from:
        mode === 'returning' && workshop
          ? ('workshop' as const)
          : useActive
            ? ('active' as const)
            : (start?.from ?? null),
      mode,
      pauseLeft,
      pauseReason: trip?.pause?.reason ?? null,
      workshop,
      workshopEta,
      active: active
        ? { orderNumber: active.orderNumber, leg: active.leg, minutes: active.minutes }
        : null,
    };
  }

  /**
   * Haydovchi qayerdan boshlaydi: hozir haydayotgan mashinaning trackeri →
   * telefoni → ishni boshlagan joyi / davomat joyi (hammasi 4 soatgacha) →
   * sex. Mashinasi uyida turadigan haydovchi sexga kelmaydi. Trackerli mashinada telefon
   * kuzatuvi jim (`vehicleCoversDriver`), shuning uchun mashina birinchi.
   */
  private async startPoint(
    companyId: string,
    driverId: string,
  ): Promise<{ point: LatLng; from: 'vehicle' | 'phone' | 'workshop' } | null> {
    const fixes: Array<{
      lat: number;
      lng: number;
      at: Date;
      src: 'vehicle' | 'phone';
    }> =
      await this.dataSource.query(
        `(SELECT v.last_lat AS lat, v.last_lng AS lng, v.last_fix_at AS at,
                 'vehicle' AS src
            FROM vehicle_assignments a
            JOIN vehicles v ON v.id = a.vehicle_id
           WHERE a.company_id = $1 AND a.driver_id = $2 AND a.ended_at IS NULL
             AND v.last_fix_at IS NOT NULL
           LIMIT 1)
         UNION ALL
         (SELECT lat, lng, recorded_at AS at, 'phone' AS src
            FROM driver_location_points
           WHERE company_id = $1 AND user_id = $2
           ORDER BY recorded_at DESC
           LIMIT 1)
         UNION ALL
         (SELECT d.start_lat, d.start_lng, d.started_at, 'phone'
            FROM driver_duty_days d
           WHERE d.company_id = $1 AND d.user_id = $2 AND d.start_lat IS NOT NULL
           ORDER BY d.started_at DESC
           LIMIT 1)
         UNION ALL
         (SELECT (r.check_in_meta->>'lat')::float, (r.check_in_meta->>'lng')::float,
                 r.check_in_at, 'phone'
            FROM attendance_records r
           WHERE r.company_id = $1 AND r.user_id = $2 AND r.check_in_meta ? 'lat'
           ORDER BY r.check_in_at DESC
           LIMIT 1)`,
        [companyId, driverId],
      );
    for (const fix of fixes) {
      const age = Date.now() - new Date(fix.at).getTime();
      const lat = Number(fix.lat);
      const lng = Number(fix.lng);
      if (
        age <= OPTIMIZE_DRIVER_FIX_MAX_AGE_MS &&
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        !(lat === 0 && lng === 0)
      ) {
        return { point: { lat, lng }, from: fix.src };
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
    return { point: { lat: loc.lat, lng: loc.lng }, from: 'workshop' };
  }
}

/** Berilgan tartibdagi yo'l (km): boshlanish nuqtasidan + manzillar orasi. */
function orderKm(
  ctx: { legs: RouteLeg[][]; startLegs: RouteLeg[][] | null },
  order: number[],
): number {
  let km = 0;
  order.forEach((s, k) => {
    const leg = k === 0 ? ctx.startLegs?.[0]?.[s] : ctx.legs[order[k - 1]]?.[s];
    km += leg?.km ?? 0;
  });
  return km;
}

/**
 * Haydovchi tanlagan reys tartibi → guruhlar (`planGroupedRoute`): «Avval
 * yetkazish» — yetkazishlar, keyin olib kelishlar; «Aralash» — bitta guruh.
 * Bitta turli reysda tartib ahamiyatsiz (hammasi bir guruh).
 */
function routeGroups(
  stops: { leg: RouteStopLeg; segment?: number }[],
  mode: DriverRouteMode,
): number[][] {
  // Bosqichlar (sex to'xtashi oldi / sex / keyin) — har biri ichida tartib turi.
  const segments = [...new Set(stops.map((s) => s.segment ?? 0))].sort((a, b) => a - b);
  return segments.flatMap((seg) => {
    const idx = stops.map((_, i) => i).filter((i) => (stops[i].segment ?? 0) === seg);
    if (mode === 'mixed') return [idx];
    const delivery = idx.filter((i) => stops[i].leg === 'delivery');
    const pickup = idx.filter((i) => stops[i].leg === 'pickup');
    return mode === 'delivery_first' ? [delivery, pickup] : [pickup, delivery];
  });
}

/** Tartibning sifati — avval kechikadiganlar soni, keyin jami kechikish, so'ng tugash. */
function routeCost(sim: { late: number[]; lateMin: number; finish: number }): number[] {
  return [sim.late.length, Math.round(sim.lateMin), Math.round(sim.finish)];
}
function cheaper(a: number[], b: number[]): boolean {
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return a[i] < b[i];
  }
  return false;
}

/**
 * Eng qulay tartib — BARQAROR. `planTimedRoute` tez, lekin taxminiy: natijasi
 * qaysi tartibdan boshlab qurilganiga bog'liq. Ilgari «Optimal tartib» A ni
 * berar, taxmin esa A dan boshlab B ni topib, «eng qulayi emas» derdi
 * (foydalanuvchi ko'rgan). Endi oldingi natijadan qayta quriladi, yaxshilanish
 * to'xtaguncha (ko'pi bilan 4 marta) — «Optimal tartib» ham, taxmindagi
 * tavsiya ham shu funksiyadan, ya'ni ikkalasi bir javob beradi.
 */
type RouteCtx = {
  cost: number[][];
  startCost: number[] | null;
  windows: ({ open: number; close: number; exact: boolean } | null)[];
  svc: number[];
  withPin: { leg: RouteStopLeg; point?: LatLng; segment?: number }[];
};

/**
 * Eng qulay tartib + «BITTA TASHRIF» (`sameSpot`): bir joydagi bir nechta
 * ish (tozasini topshirish va kirini olish) bitta to'xtash bo'lib rejalanadi
 * va ketma-ket turadi — qaysi reys tartibi tanlangan bo'lsa ham. Ilgari
 * «Avval yetkazish» ularni 1- va 5-o'ringa ajratib, haydovchini bir uyga
 * ikki marta yuborardi (foydalanuvchi ko'rgan). To'xtash ichida tartib
 * turiga qarab (avval yetkazish — yetkazish birinchi), turishlar
 * qo'shiladi, kelishilgan vaqt — eng qat'iysi.
 */
export function bestRoute(
  ctx: RouteCtx,
  mode: DriverRouteMode,
): { order: number[]; arrival: number[]; late: number[] } {
  const clusters: number[][] = [];
  ctx.withPin.forEach((stop, i) => {
    const home = clusters.find(
      (c) =>
        (ctx.withPin[c[0]].segment ?? 0) === (stop.segment ?? 0) &&
        sameSpot(ctx.withPin[c[0]].point, stop.point),
    );
    if (home) home.push(i);
    else clusters.push([i]);
  });
  if (clusters.length === ctx.withPin.length) return bestFlatRoute(ctx, mode);

  const firstLeg: RouteStopLeg = mode === 'pickup_first' ? 'pickup' : 'delivery';
  const members = clusters.map((c) =>
    [...c].sort(
      (a, b) =>
        Number(ctx.withPin[a].leg !== firstLeg) - Number(ctx.withPin[b].leg !== firstLeg) || a - b,
    ),
  );
  const rep = members.map((m) => m[0]);
  const mergeWindow = (m: number[]) => {
    const ws = m.map((i) => ctx.windows[i]).filter((w): w is NonNullable<typeof w> => !!w);
    if (ws.length === 0) return null;
    const open = Math.max(...ws.map((w) => w.open));
    const close = Math.min(...ws.map((w) => w.close));
    // Oraliqlar kesishmasa — eng erta tugaydigani (kechikish hisobi o'shanga).
    if (open > close) return [...ws].sort((a, b) => a.close - b.close)[0];
    return { open, close, exact: ws.some((w) => w.exact) };
  };
  const node: RouteCtx = {
    cost: rep.map((a) => rep.map((b) => ctx.cost[a]?.[b] ?? 0)),
    startCost: ctx.startCost ? rep.map((i) => ctx.startCost![i] ?? 0) : null,
    windows: members.map(mergeWindow),
    svc: members.map((m) => m.reduce((sum, i) => sum + (ctx.svc[i] ?? 0), 0)),
    withPin: members.map((m) => ({
      leg: m.some((i) => ctx.withPin[i].leg === firstLeg) ? firstLeg : ctx.withPin[m[0]].leg,
      segment: ctx.withPin[m[0]].segment,
    })),
  };
  const simOf = (order: number[]) =>
    simulateRoute(ctx.cost, ctx.startCost, ctx.windows, order, ctx.svc);
  const grouped = bestFlatRoute(node, mode).order.flatMap((k) => members[k]);
  const groupedSim = simOf(grouped);
  // Joriy tartib bir joydagilarni allaqachon birga tutsa va yomon bo'lmasa —
  // o'zgarmaydi (tavsiya barqaror bo'lsin).
  const identity = ctx.withPin.map((_, i) => i);
  const together = members.every((m) => {
    const at = m.map((i) => identity.indexOf(i)).sort((x, y) => x - y);
    return at[at.length - 1] - at[0] === m.length - 1;
  });
  const identitySim = simOf(identity);
  if (
    together &&
    segmentsInOrder(ctx, identity) &&
    !cheaper(routeCost(groupedSim), routeCost(identitySim))
  ) {
    return { order: identity, arrival: identitySim.arrival, late: identitySim.late };
  }
  return { order: grouped, arrival: groupedSim.arrival, late: groupedSim.late };
}

/** `bestRoute` — bir joydagi manzillarsiz (har nuqta alohida). */
function bestFlatRoute(
  ctx: RouteCtx,
  mode: DriverRouteMode,
): { order: number[]; arrival: number[]; late: number[] } {
  const groups = routeGroups(ctx.withPin, mode);
  const solveFrom = (perm: number[]) => {
    // perm[k] — k-o'rindagi asl indeks; masala shu tartibda qayta yoziladi.
    const back = new Map(perm.map((orig, k) => [orig, k]));
    const plan = planGroupedRoute(
      perm.map((a) => perm.map((b) => ctx.cost[a]?.[b] ?? 0)),
      ctx.startCost ? perm.map((i) => ctx.startCost![i] ?? 0) : null,
      perm.map((i) => ctx.windows[i]),
      perm.map((i) => ctx.svc[i]),
      groups.map((g) => g.map((i) => back.get(i)!)),
    );
    return plan.order.map((k) => perm[k]);
  };
  const simOf = (order: number[]) =>
    simulateRoute(ctx.cost, ctx.startCost, ctx.windows, order, ctx.svc);
  // Bir nechta boshlang'ich tartibdan (joriy, teskari, kelishilgan vaqt
  // chegarasi bo'yicha) quriladi va har biri yaxshilanish to'xtaguncha
  // takrorlanadi — bitta boshlanish mahalliy yechimda qolib ketardi
  // (sinovda 94 km ↔ 79 km). Natija joriy tartibdan faqat ANIQ yaxshiroq
  // bo'lsa olinadi: allaqachon eng qulay navbat «eng qulayi emas» bo'lmasin.
  const identity = ctx.withPin.map((_, i) => i);
  const close = (i: number) => ctx.windows[i]?.close ?? Number.POSITIVE_INFINITY;
  const starts = [
    identity,
    [...identity].reverse(),
    [...identity].sort((a, b) => close(a) - close(b) || a - b),
  ];
  // Joriy tartib bosqichlarni buzsa (sexdan olinadigan sexdan OLDIN) — u
  // nomzod emas: birinchi qurilgan tartib uni almashtiradi.
  const keepIdentity = segmentsInOrder(ctx, identity);
  let order = identity;
  let sim = simOf(order);
  let first = !keepIdentity;
  for (const start of starts) {
    let cand = solveFrom(start);
    let candSim = simOf(cand);
    for (let round = 0; round < 5; round += 1) {
      const next = solveFrom(cand);
      const nextSim = simOf(next);
      if (!cheaper(routeCost(nextSim), routeCost(candSim))) break;
      cand = next;
      candSim = nextSim;
    }
    if (first || cheaper(routeCost(candSim), routeCost(sim))) {
      order = cand;
      sim = candSim;
      first = false;
    }
  }
  return { order, arrival: sim.arrival, late: sim.late };
}

/** Tartib bosqichlar ketma-ketligini saqlaydimi (0 → 1 → 2, orqaga qaytmaydi). */
function segmentsInOrder(ctx: RouteCtx, order: number[]): boolean {
  let prev = -Infinity;
  for (const i of order) {
    const seg = ctx.withPin[i]?.segment ?? 0;
    if (seg < prev) return false;
    prev = seg;
  }
  return true;
}

/** Shundan kam kechikish kamayishi aytilmaydi (bir mijozdagi farq emas). */
const MODE_HINT_MIN_LATE_MINUTES = 20;

/**
 * Boshqa reys tartibi tanlangandan yaxshiroqmi — FAQAT kechikish bo'yicha
 * (km/vaqt farqi uchun haydovchining tanlovi buzilmaydi: u odatda ertalab
 * yetkazishni bilib tanlaydi). Kamroq mijozga kechikadi yoki shuncha
 * mijozga jami kamida 20 daqiqa kamroq kechikadi.
 */
function otherModeGain(
  ctx: RouteCtx,
  current: DriverRouteMode,
  currentBest: { late: number[]; lateMin: number },
): { mode: DriverRouteMode; lateFewer: number; lateMinutesSaved: number } | null {
  let pick: { mode: DriverRouteMode; lateFewer: number; lateMinutesSaved: number } | null = null;
  for (const mode of ['delivery_first', 'mixed', 'pickup_first'] as const) {
    if (mode === current) continue;
    const plan = bestRoute(ctx, mode);
    const sim = simulateRoute(ctx.cost, ctx.startCost, ctx.windows, plan.order, ctx.svc);
    const lateFewer = currentBest.late.length - sim.late.length;
    const lateMinutesSaved = Math.round(currentBest.lateMin - sim.lateMin);
    const better =
      lateFewer > 0 || (lateFewer === 0 && lateMinutesSaved >= MODE_HINT_MIN_LATE_MINUTES);
    if (!better) continue;
    if (
      !pick ||
      lateFewer > pick.lateFewer ||
      (lateFewer === pick.lateFewer && lateMinutesSaved > pick.lateMinutesSaved)
    ) {
      pick = { mode, lateFewer, lateMinutesSaved };
    }
  }
  return pick;
}
