/**
 * Haydovchining mijozga tashrifi — sof qoidalar (Nest'siz, test qilinadi).
 *
 * Tashrif = joy (mashina trackeri yoki haydovchi telefoni) mijoz nuqtasidan
 * `VISIT_RADIUS_M` ichida kamida `VISIT_MIN_DWELL_MS` turgan payt. Bir
 * martalik o'tib ketish (svetofor, qo'shni ko'cha) tashrif emas. Taxmin
 * qilinmaydi: joy yoki mijoz nuqtasi bo'lmasa — natija ham yo'q.
 */

export const VISIT_LEGS = ['pickup', 'delivery'] as const;
export type VisitLeg = (typeof VISIT_LEGS)[number];

/** Mijoz nuqtasidan shuncha ichida — «yetib keldi» (GPS + kiraverishdagi to'xtash joyi). */
export const VISIT_RADIUS_M = 150;
/** Shuncha turmasa tashrif emas — yonidan o'tib ketdi. */
export const VISIT_MIN_DWELL_MS = 2 * 60_000;
/** «Oldim» / «Topshirdim» paytida shundan uzoq va tashrif yo'q — «Joy mos emas». */
export const VISIT_MISMATCH_M = 500;
/** Amal paytidagi joy — shu oraliqdagi eng yaqin nuqtadan (tracker 30 s da yuboradi). */
export const ACTION_POINT_WINDOW_MS = 3 * 60_000;
/** Amal paytida turgan joy (mijoz joyi taklifi) — shu oraliqdagi sekin nuqtalar. */
const SUGGEST_WINDOW_MS = 5 * 60_000;
const STOPPED_KMH = 5;

export interface VisitPoint {
  lat: number;
  lng: number;
  /** m/s */
  speed: number | null;
  recordedAt: Date;
}

export interface LatLng {
  lat: number;
  lng: number;
}

/** Ikki nuqta orasidagi masofa, metr (haversine). */
export function distanceM(a: LatLng, b: LatLng): number {
  const R = 6_371_000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export interface DetectedVisit {
  arrivedAt: Date;
  leftAt: Date | null;
  minDistanceM: number;
}

/**
 * Nuqtalardagi tashrif — mijoz radiusi ichidagi uzluksiz bo'laklardan ENG
 * UZUNI (kamida 2 daqiqa). Haydovchi ikki marta kelib ketgan bo'lsa ham
 * asosiy tashrif olinadi. Oxirgi nuqta hali ichkarida bo'lsa — `leftAt` bo'sh.
 */
export function detectVisit(points: VisitPoint[], target: LatLng): DetectedVisit | null {
  let best: DetectedVisit | null = null;
  let bestMs = 0;
  let start: VisitPoint | null = null;
  let min = Infinity;
  const close = (end: VisitPoint | null, lastInside: VisitPoint) => {
    if (!start) return;
    const ms = lastInside.recordedAt.getTime() - start.recordedAt.getTime();
    if (ms >= VISIT_MIN_DWELL_MS && ms > bestMs) {
      bestMs = ms;
      best = { arrivedAt: start.recordedAt, leftAt: end ? end.recordedAt : null, minDistanceM: Math.round(min) };
    }
  };
  let lastInside: VisitPoint | null = null;
  for (const p of points) {
    const d = distanceM(p, target);
    if (d <= VISIT_RADIUS_M) {
      if (!start) {
        start = p;
        min = d;
      }
      min = Math.min(min, d);
      lastInside = p;
    } else if (start && lastInside) {
      close(p, lastInside);
      start = null;
      lastInside = null;
      min = Infinity;
    }
  }
  if (start && lastInside) close(null, lastInside);
  return best;
}

/** Vaqtga eng yaqin nuqta (± oraliq ichida) — amal paytidagi joy. */
export function pointAt(points: VisitPoint[], at: Date, windowMs = ACTION_POINT_WINDOW_MS): VisitPoint | null {
  let best: VisitPoint | null = null;
  let bestGap = Infinity;
  for (const p of points) {
    const gap = Math.abs(p.recordedAt.getTime() - at.getTime());
    if (gap <= windowMs && gap < bestGap) {
      best = p;
      bestGap = gap;
    }
  }
  return best;
}

/**
 * Mijoz joyi taklifi — amal paytida haydovchi TURGAN joy: shu oraliqdagi
 * sekin nuqtalarning o'rtachasi (kamida ikkita). Harakatda bosilgan bo'lsa
 * taklif yo'q — yo'l ustidagi nuqta mijoz joyi emas.
 */
export function suggestStop(points: VisitPoint[], at: Date): LatLng | null {
  const near = points.filter(
    (p) =>
      Math.abs(p.recordedAt.getTime() - at.getTime()) <= SUGGEST_WINDOW_MS &&
      (p.speed ?? 0) * 3.6 < STOPPED_KMH,
  );
  if (near.length < 2) return null;
  const lat = near.reduce((s, p) => s + p.lat, 0) / near.length;
  const lng = near.reduce((s, p) => s + p.lng, 0) / near.length;
  return { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 };
}

/**
 * Jonli holat bitta qadamda: hozirgi joy radius ichidami va qancha vaqtdan
 * beri. Qaror: `arrive` — ichkariga kirdi (vaqt belgilanadi), `confirm` —
 * 2 daqiqa turdi (hodisa yoziladi), `leave` — tasdiqlangan tashrifdan
 * chiqib ketdi, `reset` — tasdiqlanmasdan chiqib ketdi (o'tib ketgan),
 * `none` — o'zgarish yo'q.
 */
export function liveVisitStep(input: {
  inside: boolean;
  arrivedAt: Date | null;
  confirmedAt: Date | null;
  leftAt: Date | null;
  at: Date;
}): 'arrive' | 'confirm' | 'leave' | 'reset' | 'none' {
  const { inside, arrivedAt, confirmedAt, leftAt, at } = input;
  if (inside) {
    if (!arrivedAt) return 'arrive';
    if (!confirmedAt && at.getTime() - arrivedAt.getTime() >= VISIT_MIN_DWELL_MS) return 'confirm';
    return 'none';
  }
  if (confirmedAt && !leftAt) return 'leave';
  if (arrivedAt && !confirmedAt) return 'reset';
  return 'none';
}

/**
 * Dispetcher taxtasidagi belgi — FAKTDAN, o'sha qoida bilan (buyurtma sahifasi
 * ham shu `isVisitMismatch` ni o'qiydi). `atCustomerSince` — tasdiqlangan
 * tashrif va haydovchi hali chiqib ketmagan; `mismatchM` — amal paytida
 * mijozdan uzoqda va tashrif topilmagan (xabar yuborilmaydi — GPS adashadi).
 */
export interface BoardVisit {
  atCustomerSince: string | null;
  mismatchM: number | null;
}

interface VisitFacts {
  arrivedAt: Date | null;
  confirmedAt: Date | null;
  leftAt: Date | null;
  finalizedAt: Date | null;
  actionDistanceM: number | null;
  /** Haydovchi «Yetib keldim» bosgan payt. */
  buttonAt?: Date | null;
}

/**
 * Haydovchi mijozga YETIB KELGANI — BITTA qoida (haydovchi kartasi, taxta,
 * «Diqqat» ro'yxati shuni o'qiydi): «Yetib keldim» bosilgan, aks holda
 * joydan tasdiqlangan tashrif (2 daqiqa turdi). Tookan'dagi «Arrived» kabi:
 * tugma yoki avtomatik — qaysi biri oldin bo'lsa.
 */
export function visitArrivedAt(
  v: Pick<VisitFacts, 'arrivedAt' | 'confirmedAt' | 'buttonAt'>,
): Date | null {
  return v.buttonAt ?? (v.confirmedAt ? v.arrivedAt : null);
}

export function isVisitMismatch(v: VisitFacts): boolean {
  return Boolean(v.finalizedAt) && !v.confirmedAt && v.actionDistanceM != null && v.actionDistanceM > VISIT_MISMATCH_M;
}

export function boardVisit(v: VisitFacts): BoardVisit | null {
  // Yetib kelgan va joydan chiqib ketgani ko'rinmagan — hozir mijoz oldida.
  const arrived = visitArrivedAt(v);
  const atCustomerSince = arrived && !v.leftAt ? arrived.toISOString() : null;
  const mismatchM = isVisitMismatch(v) ? Math.round(v.actionDistanceM as number) : null;
  return atCustomerSince || mismatchM != null ? { atCustomerSince, mismatchM } : null;
}

/**
 * TASHRIFDAN O'RGANISH — mijoz nuqtasi noto'g'ri bo'lishi mumkin.
 *
 * Bitta «joy mos emas» dalil emas: haydovchi do'konga to'xtagan yoki GPS
 * adashgan bo'lishi mumkin. Lekin BIR NECHTA turli buyurtmada haydovchi
 * nuqtadan uzoqda, lekin har safar BIR joyda ish qilgan bo'lsa — mijoz
 * aslida o'sha yerda yashaydi (Veho «learned geocodes» naqshi). Nuqta
 * AVTOMATIK ko'chirilmaydi: operatorga taklif, u xaritada ko'rib tasdiqlaydi.
 */
export const LEARN_MIN_ORDERS = 2;
/** Shu masofadagi to'xtashlar — bitta joy (kiraverish, hovli). */
export const LEARN_CLUSTER_M = 100;

export type LearnSample = LatLng & { orderId: string };

/**
 * `samples` — eng yangisi BIRINCHI, faqat «joy mos emas» tashriflarning
 * amal paytidagi joyi. Eng yangisi atrofidagi to'plam kamida
 * `LEARN_MIN_ORDERS` ta TURLI buyurtmadan bo'lsa va uning markazi hozirgi
 * nuqtadan `VISIT_MISMATCH_M` dan uzoq bo'lsa — taklif.
 */
export function learnedSpot(
  samples: LearnSample[],
  pin: LatLng,
): (LatLng & { orders: number }) | null {
  const anchor = samples[0];
  if (!anchor) return null;
  const cluster = samples.filter((s) => distanceM(s, anchor) <= LEARN_CLUSTER_M);
  const orders = new Set(cluster.map((s) => s.orderId)).size;
  if (orders < LEARN_MIN_ORDERS) return null;
  const lat = cluster.reduce((a, s) => a + s.lat, 0) / cluster.length;
  const lng = cluster.reduce((a, s) => a + s.lng, 0) / cluster.length;
  const center = { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 };
  // Nuqta allaqachon shu joyda (operator ko'chirgan) — taklif o'zi tushadi.
  if (distanceM(center, pin) <= VISIT_MISMATCH_M) return null;
  return { ...center, orders };
}
