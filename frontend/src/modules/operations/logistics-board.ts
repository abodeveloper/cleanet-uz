import { joinLabels } from '@/modules/text/join-text';
import type {
  LogisticsAttentionItem,
  LogisticsDemand,
  LogisticsDriver,
  LogisticsOrderCard,
  LogisticsReport,
  LogisticsStep,
} from './api/operations.api';
import { distanceMeters } from '../customers/utils/customer-map';

/**
 * Logistika taxtasining sof qatlami — web va mobil bir xil o'qiydi.
 * Ekran bu yerdagi qarorlarni faqat chizadi: haydovchi hozir nima
 * qilyapti, keyingisi nima, buyurtmani kimga berish ma'qul.
 */

type T = (key: string, params?: Record<string, string | number>) => string;
type Duration = (minutes: number) => string;

const L = 'operations.logistics';

/** Haydovchi uchun qadamlar ahamiyati: yo'ldagisi hozirgi ishi. */
const STEP_RANK: Record<LogisticsStep, number> = {
  en_route: 0,
  in_van: 1,
  handed_over: 2,
  returning: 2,
  assigned: 3,
  pool: 4,
};

export function minutesSince(iso: string | null, now: number): number | null {
  if (!iso) return null;
  return Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
}

/** Haydovchining bugungi yo'li — hozirgi ishidan boshlab, tartib bilan. */
export function driverRoute(d: LogisticsDriver): LogisticsOrderCard[] {
  const time = (o: LogisticsOrderCard) =>
    new Date(o.deadlineAt ?? o.scheduledAt ?? 8.64e15).getTime();
  // Bir qadam ichida — haydovchining reys tartibi (o'zi qo'ygan yoki
  // «Optimal tartib»), tartiblanmaganlar kechikkan → shoshilinch → vaqt
  // (oraliq OXIRI). Shoshilinch haydovchi ilovasida ham tepada turadi —
  // dispetcher boshqa tartibni ko'rmasin.
  const rank = (o: LogisticsOrderCard) => o.stopRank ?? Number.MAX_SAFE_INTEGER;
  return [...d.pickup.orders, ...d.delivery.orders].sort(
    (a, b) =>
      STEP_RANK[a.step] - STEP_RANK[b.step] ||
      rank(a) - rank(b) ||
      Number(b.late) - Number(a.late) ||
      Number(b.isUrgent) - Number(a.isUrgent) ||
      time(a) - time(b),
  );
}

export type DriverNow = {
  /** Hozirgi ish — yo'q bo'lsa haydovchi bo'sh (yoki ishda emas). */
  current: LogisticsOrderCard | null;
  next: LogisticsOrderCard | null;
  /** Hozirgi qadam necha daqiqadan beri. */
  minutes: number | null;
  /** Gilam qo'lida — mashinada yoki yo'lda. */
  moving: boolean;
};

export function driverNow(d: LogisticsDriver, now: number): DriverNow {
  const route = driverRoute(d);
  const current = route[0] ?? null;
  return {
    current,
    next: route[1] ?? null,
    minutes: current ? minutesSince(current.since, now) : null,
    moving: !!current && current.step !== 'assigned',
  };
}

/** Qadam nomi haydovchi ekranidagi so'z bilan. */
export function stepLabel(t: T, o: Pick<LogisticsOrderCard, 'phase' | 'step'>): string {
  return o.step === 'pool'
    ? t('operations.stage.pool')
    : t(`${L}.step.${o.phase}.${o.step}`);
}

export type SignalState = 'fresh' | 'stale' | 'none';

export function signalState(
  d: LogisticsDriver,
  limitMinutes: number,
  now: number,
): SignalState {
  const m = minutesSince(d.location?.at ?? null, now);
  if (m == null) return 'none';
  return m >= limitMinutes ? 'stale' : 'fresh';
}

export type DriverCandidate = {
  driver: LogisticsDriver;
  /** Mijozgacha to'g'ri chiziq (km) — ikkala joy ham ma'lum bo'lsa. */
  distanceKm: number | null;
  /** 0 — ishda va bo'sh, 1 — ishda va band, 2 — bugun ishda emas. */
  tier: 0 | 1 | 2;
};

/**
 * Buyurtmani kimga berish ma'qul: avval ishda va bo'sh, keyin ishda va
 * band, oxirida ishda emaslar. Guruh ichida — mijozga yaqini, so'ng
 * yuklamasi kami. Bu TAVSIYA tartibi, tanlov operatorniki.
 */
export function rankDrivers(
  order: Pick<LogisticsOrderCard, 'customerLat' | 'customerLng' | 'driverId'>,
  drivers: LogisticsDriver[],
): DriverCandidate[] {
  const target =
    order.customerLat != null && order.customerLng != null
      ? { lat: order.customerLat, lng: order.customerLng }
      : null;
  return drivers
    .map((driver): DriverCandidate => {
      const tier =
        driver.presence !== 'working' ? 2 : driver.totalActive === 0 ? 0 : 1;
      const distanceKm =
        target && driver.location
          ? Math.round(distanceMeters(driver.location, target) / 100) / 10
          : null;
      return { driver, tier, distanceKm };
    })
    .sort(
      (a, b) =>
        a.tier - b.tier ||
        (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity) ||
        a.driver.totalActive - b.driver.totalActive ||
        a.driver.workerName.localeCompare(b.driver.workerName),
    );
}

export function todayProgress(r: LogisticsReport): {
  done: number;
  planned: number;
  percent: number;
} {
  const { done, planned } = r.today;
  return {
    done,
    planned,
    percent: planned > 0 ? Math.min(100, Math.round((done / planned) * 100)) : 0,
  };
}

/**
 * «Nechta haydovchi kerak» — avval XULOSA so'z bilan, ostida isboti
 * (manzillar, bitta manzil vaqti, qolgan vaqt, ishdagilar). Ortiqcha
 * haydovchi — xavotir emas (ish haqi asosan buyurtma soniga), sokin ohang.
 */
export function demandText(
  d: LogisticsDemand,
  t: T,
  duration: Duration,
): { title: string; detail: string; tone: 'warn' | 'ok' | 'muted' } {
  const K = `${L}.demand`;
  const proof = joinLabels([
    t(`${K}.stops`, { count: d.stops }),
    t(d.fromData ? `${K}.perStop` : `${K}.perStopGuess`, { minutes: d.minutesPerStop }),
    t(`${K}.left`, { time: d.dayEnd, duration: duration(d.minutesLeft) }),
    t(`${K}.onDuty`, { count: d.onDuty }),
    ...(d.finishing ? [t(`${K}.finishing`, { count: d.finishing })] : []),
  ]);
  switch (d.status) {
    case 'short':
      return { title: t(`${K}.short`, { count: d.missing, needed: d.needed ?? 0 }), detail: proof, tone: 'warn' };
    case 'enough':
      return { title: t(`${K}.enough`, { count: d.onDuty }), detail: proof, tone: 'ok' };
    case 'surplus':
      return {
        title: t(`${K}.surplus`, { needed: d.needed ?? 0, count: d.onDuty - (d.needed ?? 0) }),
        detail: proof,
        tone: 'muted',
      };
    case 'closed':
      return { title: t(`${K}.closed`, { count: d.stops, time: d.dayEnd }), detail: '', tone: 'muted' };
    default:
      return { title: t(`${K}.idle`), detail: '', tone: 'muted' };
  }
}

/** «Diqqat» bandining matni: sarlavha (kim / qaysi buyurtma) va nima bo'lgani. */
export function attentionText(
  item: LogisticsAttentionItem,
  t: T,
  duration: Duration,
): { title: string; detail: string } {
  const A = `${L}.attention.${item.kind}`;
  const order =
    item.orderNumber != null
      ? t(`${L}.attention.orderTitle`, {
          number: item.orderNumber,
          customer: item.customerName ?? '',
        })
      : '';
  const phase = item.phase
    ? item.phase === 'pickup'
      ? t(`${L}.phasePickup`)
      : t(`${L}.phaseDelivery`)
    : '';
  const params = {
    driver: item.driverName ?? '',
    duration: duration(item.minutes ?? 0),
    phase,
  };
  switch (item.kind) {
    case 'absent_holds':
      return {
        title: t(`${A}.title`, params),
        detail: t(`${A}.detail`, {
          orders: (item.orderNumbers ?? []).map((n) => `№ ${n}`).join(', '),
        }),
      };
    case 'vehicle_broken':
    case 'vehicle_unsafe':
      return {
        title: t(`${A}.title`, params),
        detail:
          item.kind === 'vehicle_unsafe'
            ? t(`${A}.detail`)
            : item.leftCount
              ? t(`${A}.left`, { count: item.leftCount })
              : item.cargoCount
                ? t(`${A}.detail`, { count: item.cargoCount })
                : t(`${A}.aheadOnly`, { count: item.aheadCount ?? 0 }),
      };
    case 'vehicle_rescue':
      return {
        title: t(`${A}.title`, { driver: item.brokenDriverName ?? '' }),
        detail: t(item.rescueStarted ? `${A}.started` : `${A}.detail`, params),
      };
    case 'signal_lost':
      return { title: t(`${A}.title`, params), detail: t(`${A}.detail`, params) };
    case 'pickup_imbalance':
      return {
        title: t(`${A}.title`, { driver: item.driverName ?? '', count: item.orderNumbers?.length ?? 0 }),
        detail: t(`${A}.detail`, {
          idle: (item.idleDrivers ?? []).join(', '),
          orders: (item.orderNumbers ?? []).map((n) => `№ ${n}`).join(', '),
        }),
      };
    case 'pause_overrun':
      return {
        title: t(`${A}.title`, params),
        detail: t(`${A}.detail`, {
          ...params,
          reason: t(`tasks.driver.trip.reason.${item.pauseReason ?? 'other'}`),
          planned: duration(item.plannedMinutes ?? 0),
        }),
      };
    case 'return_request':
      return {
        title: t(`${A}.title`, { driver: item.driverName ?? '', number: item.orderNumber ?? '' }),
        detail: [
          item.returnReason ? t(`dispatch.returnReason.${item.returnReason}`) : null,
          item.returnNote ? `«${item.returnNote}»` : null,
          t(`${A}.since`, { duration: duration(Math.max(1, item.minutes ?? 0)) }),
        ]
          .filter(Boolean)
          .join(', '),
      };
    case 'stuck_in_van':
      return {
        title: order,
        detail: t(
          item.phase === 'pickup' ? `${A}.detailPickup` : `${A}.detailDelivery`,
          params,
        ),
      };
    case 'stuck_handover':
      return {
        title: order,
        detail: t(
          item.step === 'returning' ? `${A}.detailReturning` : `${A}.detailHandedOver`,
          params,
        ),
      };
    default:
      return { title: order, detail: t(`${A}.detail`, params) };
  }
}

/** Bandning amali: kimga qo'ng'iroq, nimani tayinlash yoki qaysi buyurtmani ochish. */
export type AttentionAction = 'assign' | 'reassign' | 'reject' | 'call' | 'open';

export function attentionActions(item: LogisticsAttentionItem): AttentionAction[] {
  switch (item.kind) {
    case 'unassigned_overdue':
      return ['assign'];
    case 'absent_holds':
      return ['reassign', 'call'];
    // Tizim olib kelishni o'zi ko'chirmaydi — dispetcher haydovchi panelidan.
    case 'pickup_imbalance':
      return ['reassign'];
    // Qaror dispetcherniki: boshqaga berish yoki haydovchida qoldirish.
    case 'return_request':
      return ['reject', 'reassign'];
    case 'stuck_handover':
    case 'missing_coords':
      return ['open'];
    default:
      return ['call'];
  }
}

/**
 * «Ishda» ko'rinadi, lekin ish kunini boshlamagan — auto bermaydi.
 * Eski serverda `onDuty` yo'q — ogohlantirmaymiz (`undefined`).
 */
export function driverDutyPending(d: LogisticsDriver): boolean {
  return d.presence === 'working' && d.onDuty === false;
}

/**
 * Haydovchi nega «ishda» / «ishda emas» deb sanalgani («Keldi: 08:55»,
 * «Mashina olgan»). Vaqt (`time`) ekranda formatlanadi.
 */
export function driverPresenceLabel(d: LogisticsDriver): {
  key: string;
  time: string | null;
} {
  const P = `${L}.presenceSource`;
  if (d.presence === 'left') return { key: `${P}.left`, time: d.checkedOutAt };
  if (d.presence === 'off') {
    return d.away === false
      ? { key: d.startsAt ? `${P}.notYetAt` : `${P}.notYet`, time: d.startsAt ?? null }
      : { key: `${P}.off`, time: null };
  }
  switch (d.presenceSource) {
    case 'duty':
      return { key: `${P}.duty`, time: d.checkedInAt };
    case 'attendance':
      return { key: `${P}.attendance`, time: d.checkedInAt };
    case 'vehicle':
      return { key: `${P}.vehicle`, time: null };
    case 'activity':
      return { key: `${P}.activity`, time: null };
    default:
      return { key: `${P}.orders`, time: null };
  }
}

/**
 * Kanban taxtasi uchun: «Diqqat» bandlari alohida ro'yxat EMAS — buyurtma
 * bandi o'sha kartaga, haydovchi bandi (signal, ishda emas) ustun
 * sarlavhasiga tushadi. Ilgari ular alohida ro'yxatda turib, navbat va
 * haydovchi qatorlarini takrorlardi.
 */
export function attentionIndex(items: LogisticsAttentionItem[]): {
  byOrder: Map<string, LogisticsAttentionItem>;
  byDriver: Map<string, LogisticsAttentionItem[]>;
} {
  const byOrder = new Map<string, LogisticsAttentionItem>();
  const byDriver = new Map<string, LogisticsAttentionItem[]>();
  for (const item of items) {
    if (item.orderId) {
      if (!byOrder.has(item.orderId)) byOrder.set(item.orderId, item);
    } else if (item.driverId) {
      byDriver.set(item.driverId, [...(byDriver.get(item.driverId) ?? []), item]);
    }
  }
  return { byOrder, byDriver };
}

/**
 * Kartani shu haydovchiga tashlash mumkinmi. Faqat hali yo'lga chiqmagan
 * ish ko'chadi (navbatdagi, tayinlangan yoki haydovchisi topilmagan):
 * mashinadagi gilamni boshqa haydovchiga «tashlash» jismoniy ma'nosiz.
 */
export function canMoveTo(
  order: Pick<LogisticsOrderCard, 'step' | 'orphan' | 'driverId'>,
  driverId: string,
): boolean {
  const movable = order.step === 'pool' || order.step === 'assigned' || order.orphan === true;
  return movable && order.driverId !== driverId;
}

/**
 * Boshqa haydovchiga BERISH mumkinmi (tayinlangan, navbatdagi, yoki olib
 * kelishda «Yo'lda» — gilam hali mijozda). Mashinadagi gilam bu yo'l bilan
 * berilmaydi: u JISMONAN shu mashinada (mashina buzilsa — `breakdownSplit`). «Yo'lda»
 * buyurtmada eshikda buyum yozilgan bo'lsa server rad etadi — sababi aytiladi.
 */
export function canHandOff(
  order: Pick<LogisticsOrderCard, 'step' | 'orphan' | 'driverId' | 'phase'>,
): boolean {
  return canMoveTo(order, '') || (order.phase === 'pickup' && order.step === 'en_route');
}

/**
 * Kartadagi QISQA izoh. Karta haydovchi ustunida turadi va qadam hamda
 * vaqtni o'zi ko'rsatadi, shuning uchun izoh faqat NIMA noto'g'riligini
 * aytadi — haydovchi nomi va vaqt takrorlanmaydi. Navbatdagi kechikkan
 * kartada izoh yo'q: vaqt qatori allaqachon qizil «… kechikdi».
 */
export function attentionCardNote(
  item: LogisticsAttentionItem,
  t: T,
  duration: Duration,
): string | null {
  const C = `${L}.attention.card`;
  switch (item.kind) {
    case 'driver_overdue':
      return t(`${C}.overdue`, { duration: duration(item.minutes ?? 0) });
    case 'stuck_en_route':
      return t(`${C}.enRoute`, { duration: duration(item.minutes ?? 0) });
    case 'stuck_in_van':
      if (item.overnight) return t(`${C}.inVanOvernight`);
      return t(item.phase === 'pickup' ? `${C}.inVanPickup` : `${C}.inVanDelivery`);
    case 'stuck_handover':
      return t(item.step === 'returning' ? `${C}.returning` : `${C}.handedOver`);
    case 'missing_coords':
      return t(`${C}.missingCoords`);
    default:
      return null;
  }
}
