/**
 * Yo'l bo'ylab masofa va vaqt (OSRM «table») — sof qoidalar.
 *
 * Dispetcher «mijozga qancha qoldi?» va «buyurtmaga eng yaqin bo'sh
 * haydovchi kim?» degan savolga javob oladi. To'g'ri chiziq shaharda
 * yolg'on gapiradi (daryo, temir yo'l, bir tomonlama ko'cha), shuning uchun
 * yo'l bo'ylab; xizmat javob bermasa — to'g'ri chiziq «≈» bilan
 * (`approx: true`), ekran buni ochiq aytadi.
 */
export type LatLng = { lat: number; lng: number };

export interface RouteLeg {
  km: number;
  minutes: number;
  /** `true` — yo'l xizmati javob bermadi, to'g'ri chiziq bo'yicha taxmin. */
  approx: boolean;
}

/** Kesh katagi — 0,0005° (~55 m): bir joyda turgan mashina qayta so'ramasin. */
const SNAP = 2000;
export const snap = (x: number) => Math.round(x * SNAP) / SNAP;
export const pairKey = (a: LatLng, b: LatLng) =>
  `${snap(a.lat)},${snap(a.lng)}>${snap(b.lat)},${snap(b.lng)}`;

const R = 6_371_000;
const rad = (d: number) => (d * Math.PI) / 180;
export function straightKm(a: LatLng, b: LatLng): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return (2 * R * Math.asin(Math.sqrt(h))) / 1000;
}

/**
 * Xizmat yo'q paytdagi taxmin: to'g'ri chiziq × 1,3 (shahar ko'chalari
 * egri) va o'rtacha 30 km/soat. Ekranda «≈».
 */
export function approxLeg(a: LatLng, b: LatLng): RouteLeg {
  const km = straightKm(a, b) * 1.3;
  return {
    km: round1(km),
    minutes: Math.max(1, Math.round((km / 30) * 60)),
    approx: true,
  };
}

const round1 = (x: number) => Math.round(x * 10) / 10;

/** OSRM `table` javobi → [manba][manzil] masofa/vaqt; yetib bo'lmaydigani `null`. */
export function parseOsrmTable(
  body: unknown,
  sources: number,
  dests: number,
): (RouteLeg | null)[][] | null {
  const b = body as {
    code?: string;
    distances?: (number | null)[][];
    durations?: (number | null)[][];
  };
  if (
    b?.code !== 'Ok' ||
    !Array.isArray(b.distances) ||
    !Array.isArray(b.durations)
  )
    return null;
  const out: (RouteLeg | null)[][] = [];
  for (let i = 0; i < sources; i++) {
    const row: (RouteLeg | null)[] = [];
    for (let j = 0; j < dests; j++) {
      const m = b.distances[i]?.[j];
      const s = b.durations[i]?.[j];
      row.push(
        m == null || s == null
          ? null
          : {
              km: round1(m / 1000),
              minutes: Math.max(1, Math.round(s / 60)),
              approx: false,
            },
      );
    }
    out.push(row);
  }
  return out;
}

/** OSRM manzili: `lng,lat;lng,lat…`, 5 xona (≈1 m). */
export function osrmCoords(points: LatLng[]): string {
  return points.map((p) => `${p.lng.toFixed(5)},${p.lat.toFixed(5)}`).join(';');
}

/**
 * Ochilgan TSP: start → manzillar (qaytish YO‘Q).
 * `cost[i][j]` — i→j daqiqa; `startCost[j]` — start→j (yo‘q = 0-indeksdan).
 * NN + 2-opt — gilam reysida N odatda ≤10.
 */
export function optimizeVisitOrder(
  cost: number[][],
  startCost?: number[] | null,
): number[] {
  const n = cost.length;
  if (n === 0) return [];
  if (n === 1) return [0];

  const remaining = new Set<number>();
  for (let i = 0; i < n; i++) remaining.add(i);

  let cur: number;
  if (startCost && startCost.length >= n) {
    cur = 0;
    let best = startCost[0] ?? Infinity;
    for (let i = 1; i < n; i++) {
      const c = startCost[i] ?? Infinity;
      if (c < best) {
        best = c;
        cur = i;
      }
    }
  } else {
    cur = 0;
  }

  const order: number[] = [cur];
  remaining.delete(cur);
  while (remaining.size > 0) {
    let next = -1;
    let best = Infinity;
    for (const j of remaining) {
      const c = cost[cur]?.[j] ?? Infinity;
      if (c < best) {
        best = c;
        next = j;
      }
    }
    if (next < 0) break;
    order.push(next);
    remaining.delete(next);
    cur = next;
  }

  return twoOptOpen(order, cost);
}

/** Ochilgan yo‘l uchun 2-opt — segmentni aylantirib qisqartirish. */
export function twoOptOpen(order: number[], cost: number[][]): number[] {
  const n = order.length;
  if (n < 4) return order.slice();
  let path = order.slice();
  let improved = true;
  while (improved) {
    improved = false;
    for (let i = 0; i < n - 2; i++) {
      for (let k = i + 2; k < n; k++) {
        const a = path[i];
        const b = path[i + 1];
        const c = path[k];
        const d = k + 1 < n ? path[k + 1] : null;
        const before =
          (cost[a]?.[b] ?? Infinity) +
          (d == null ? 0 : (cost[c]?.[d] ?? Infinity));
        const after =
          (cost[a]?.[c] ?? Infinity) +
          (d == null ? 0 : (cost[b]?.[d] ?? Infinity));
        if (after + 1e-9 < before) {
          const mid = path.slice(i + 1, k + 1).reverse();
          path = [...path.slice(0, i + 1), ...mid, ...path.slice(k + 1)];
          improved = true;
        }
      }
    }
  }
  return path;
}

/** Matritsa → daqiqalar (approx ham OK — tartib uchun yetarli). */
export function minutesCostMatrix(legs: RouteLeg[][]): number[][] {
  return legs.map((row) => row.map((leg) => leg.minutes));
}

/**
 * Har manzilda turish (o'lchash, yuklash, to'lov) — korxonada tashrif
 * ma'lumoti yetarli bo'lmaganda. Bo'lsa — `stopServiceMinutes`.
 */
export const STOP_SERVICE_MIN = 10;
/** Korxonaning o'z o'rtachasi uchun kamida shuncha tashrif. */
export const STOP_SERVICE_MIN_SAMPLES = 5;
const STOP_SERVICE_BOUNDS = { min: 3, max: 45 } as const;

/**
 * Bir manzilda turish — korxonaning HAQIQIY tashriflaridan (oxirgi 30 kun,
 * `order_visits`: yetib kelgan → ketgan). Median — bitta uzoq qolgan
 * tashrif (mijoz uyda yo'q edi) o'rtachani buzmasin. Kam namunada
 * qotirilgan `STOP_SERVICE_MIN`: ikki tashrifdan «o'rtacha» aytish yolg'on.
 */
export function stopServiceMinutes(samples: number[]): {
  minutes: number;
  fromData: boolean;
} {
  const clean = samples
    .filter((m) => Number.isFinite(m) && m > 0)
    .sort((a, b) => a - b);
  if (clean.length < STOP_SERVICE_MIN_SAMPLES) {
    return { minutes: STOP_SERVICE_MIN, fromData: false };
  }
  const mid = clean.length >> 1;
  const median =
    clean.length % 2 ? clean[mid] : (clean[mid - 1] + clean[mid]) / 2;
  return {
    minutes: Math.min(
      STOP_SERVICE_BOUNDS.max,
      Math.max(STOP_SERVICE_BOUNDS.min, Math.round(median)),
    ),
    fromData: true,
  };
}
/**
 * Manzilning kelishilgan ORALIG'I — hozirdan daqiqa (`time-window.util.ts`):
 * `open` — undan oldin borilmaydi (oraliq boshi; «kun davomida» va «… gacha»
 * da o'tmishda, ya'ni cheklov yo'q), `close` — KECHIKISH CHEGARASI
 * (`windowDeadline`: oraliq oxiri, aniq vaqtda muhlat bilan).
 */
export interface StopWindow {
  open: number;
  close: number;
  /**
   * Aniq vaqt — reja aynan shu daqiqaga qaratiladi. `close` dagi muhlat
   * (30 daqiqa) favqulodda holat uchun, rejada ataylab sarflanmaydi.
   */
  exact?: boolean;
}

export interface TimedRoutePlan {
  /** Manzillar tartibi (indekslar). */
  order: number[];
  /** Har manzilga yetib borish — hozirdan daqiqa, manzil indeksi bo'yicha. */
  arrival: number[];
  /** Kelishilgan vaqtga ulgurmaydigan manzillar (indekslar). */
  late: number[];
}

/**
 * Berilgan TARTIB bo'yicha reysni yurib chiqadi: har manzilga yetib borish
 * (hozirdan daqiqa), oraliq boshidan oldin kelinsa kutish, kechikkanlar.
 * «Optimal tartib» ham, haydovchi ekranidagi taxminiy vaqtlar ham SHU
 * hisobdan — ikkalasi bir xil raqam aytsin.
 */
export function simulateRoute(
  cost: number[][],
  startCost: number[] | null,
  windows: (StopWindow | null)[],
  order: number[],
  /** Bitta raqam — hammasiga; massiv — har manzilning o'z turishi (aralash reys). */
  serviceMin: number | number[] = STOP_SERVICE_MIN,
): {
  arrival: number[];
  late: number[];
  lateMin: number;
  drift: number;
  finish: number;
} {
  const arrival: number[] = new Array<number>(cost.length).fill(0);
  let t = 0;
  let prev: number | null = null;
  let lateMin = 0;
  let drift = 0;
  const late: number[] = [];
  for (const s of order) {
    t += prev == null ? (startCost?.[s] ?? 0) : (cost[prev]?.[s] ?? 0);
    const w = windows[s];
    // Erta yetib borilsa — oraliq boshigacha kutiladi.
    if (w && t < w.open) t = w.open;
    arrival[s] = t;
    if (w?.exact) drift += t - w.open;
    if (w && t > w.close) {
      late.push(s);
      lateMin += t - w.close;
    }
    t += typeof serviceMin === 'number' ? serviceMin : (serviceMin[s] ?? STOP_SERVICE_MIN);
    prev = s;
  }
  return { arrival, late, lateMin, drift, finish: t };
}

/**
 * Reys tartibi KELISHILGAN ORALIQ bilan. Ilgari har vaqt NUQTA edi va
 * vaqtlilar o'sha nuqta tartibida qotirilardi: «kun davomida» deyilgan
 * (boshi yarim tun) manzil yonginada bo'lsa ham hamma vaqtlilardan oldin
 * yoki keyin turar, «14–17» ga esa 10:00 da yuborilardi. Qoida:
 *  - manzillar chegarasi (`close`) tartibida birma-bir ENG ARZON joyga
 *    qo'yiladi — avval kechikadiganlar soni, keyin jami kechikish, keyin
 *    aniq vaqtli manzillarda soatidan surilish, keyin reys tugash vaqti
 *    (kutish ham, yo'l ham);
 *  - oraliq boshidan oldin yetib borilsa — KUTILADI (mijoz «2 dan keyin»
 *    degan), shuning uchun algoritm u yerga ertaroq bormaydi;
 *  - vaqtsiz manzillar (`null`) oxirida, xuddi shu qoida bilan;
 *  - hech kimda vaqt yo'q — oddiy eng qisqa yo'l (`optimizeVisitOrder`).
 */
export function planTimedRoute(
  cost: number[][],
  startCost: number[] | null,
  windows: (StopWindow | null)[],
  serviceMin: number | number[] = STOP_SERVICE_MIN,
): TimedRoutePlan {
  const simulate = (order: number[]) =>
    simulateRoute(cost, startCost, windows, order, serviceMin);

  if (windows.every((w) => w == null)) {
    const order = optimizeVisitOrder(cost, startCost);
    const { arrival, late } = simulate(order);
    return { order, arrival, late };
  }

  // Tor chegaralisi birinchi joylashadi — keng oraliq («kun davomida»)
  // va vaqtsizlar keyin, qolgan bo'shliqlarga eng arzon joyga.
  const queue = windows
    .map((w, i) => ({ i, close: w?.close ?? Infinity }))
    .sort((a, b) => a.close - b.close || (startCost?.[a.i] ?? 0) - (startCost?.[b.i] ?? 0))
    .map((x) => x.i);

  let order: number[] = [];
  for (const u of queue) {
    let best: number[] = [...order, u];
    let bestKey = [Infinity, Infinity, Infinity, Infinity];
    for (let p = 0; p <= order.length; p++) {
      const cand = [...order.slice(0, p), u, ...order.slice(p)];
      const r = simulate(cand);
      const key = [r.late.length, r.lateMin, r.drift, r.finish];
      const better =
        key[0] - bestKey[0] ||
        key[1] - bestKey[1] ||
        key[2] - bestKey[2] ||
        key[3] - bestKey[3];
      if (better < 0) {
        best = cand;
        bestKey = key;
      }
    }
    order = best;
  }
  const { arrival, late } = simulate(order);
  return { order, arrival, late };
}

/** Joriy tartib tizim tavsiyasidan qanchalik yomon. */
export interface RouteGain {
  /** Tavsiya SEZILARLI yaxshiroq — haydovchiga aytishga arziydi. */
  better: boolean;
  kmSaved: number;
  minutesSaved: number;
  lateFewer: number;
  /** Kelishilgan vaqtdan jami kechikish qancha kamayadi (daqiqa). */
  lateMinutesSaved: number;
}

/**
 * Shundan kichik farq «bir xil» — haydovchini bekorga bezovta qilmaymiz
 * (0,6 km uchun «eng qulayi emas» deyish shovqin edi).
 */
export const ROUTE_GAIN_MIN_KM = 2;
export const ROUTE_GAIN_MIN_MINUTES = 10;

/**
 * Haydovchi ekranidagi tartib ↔ «Optimal tartib» tavsiyasi. Avval
 * kechikish: kechikadigan mijozlar soni, keyin jami kechikish daqiqasi
 * (soni bir xil bo'lsa ham mijozga bir soat kech borish muhim). Tavsiya
 * kechikishni ko'paytirsa hech qachon «yaxshiroq» emas (evristika qo'lda
 * qo'yilgan tartibdan yomonroq chiqishi mumkin). Arzimas farq — «bir xil».
 */
export function routeGain(
  current: { km: number; finish: number; late: number; lateMin?: number },
  recommended: { km: number; finish: number; late: number; lateMin?: number },
): RouteGain {
  const lateFewer = current.late - recommended.late;
  const lateMinutesSaved = Math.round((current.lateMin ?? 0) - (recommended.lateMin ?? 0));
  const kmSaved = Math.round((current.km - recommended.km) * 10) / 10;
  const minutesSaved = Math.round(current.finish - recommended.finish);
  const notWorseOnLate = lateFewer > 0 || (lateFewer === 0 && lateMinutesSaved > -ROUTE_GAIN_MIN_MINUTES);
  const better =
    lateFewer > 0 ||
    (lateFewer === 0 && lateMinutesSaved >= ROUTE_GAIN_MIN_MINUTES) ||
    (notWorseOnLate &&
      (kmSaved >= ROUTE_GAIN_MIN_KM || minutesSaved >= ROUTE_GAIN_MIN_MINUTES) &&
      kmSaved > -ROUTE_GAIN_MIN_KM &&
      minutesSaved > -ROUTE_GAIN_MIN_MINUTES);
  return {
    better,
    kmSaved: Math.max(0, kmSaved),
    minutesSaved: Math.max(0, minutesSaved),
    lateFewer: Math.max(0, lateFewer),
    lateMinutesSaved: Math.max(0, lateMinutesSaved),
  };
}

/**
 * Reys GURUHLAR ketma-ketligida («Avval yetkazish» / «Avval olib kelish»):
 * har guruh o'z ichida `planTimedRoute` bilan, keyingisi oldingisining
 * OXIRGI manzilidan va o'sha paytdan boshlanadi. Bitta guruh (yoki
 * «Aralash») — oddiy `planTimedRoute`. Bo'sh guruhlar o'tkazib yuboriladi.
 */
export function planGroupedRoute(
  cost: number[][],
  startCost: number[] | null,
  windows: (StopWindow | null)[],
  serviceMin: number | number[],
  groups: number[][],
): TimedRoutePlan {
  const svc = (i: number) =>
    typeof serviceMin === 'number' ? serviceMin : (serviceMin[i] ?? STOP_SERVICE_MIN);
  const order: number[] = [];
  let t = 0;
  let prev: number | null = null;
  for (const g of groups) {
    if (g.length === 0) continue;
    const subCost = g.map((a) => g.map((b) => cost[a]?.[b] ?? 0));
    const subStart =
      prev == null
        ? startCost
          ? g.map((i) => startCost[i] ?? 0)
          : null
        : g.map((i) => cost[prev!]?.[i] ?? 0);
    const offset = t;
    const subWindows = g.map((i) => {
      const w = windows[i];
      return w ? { ...w, open: w.open - offset, close: w.close - offset } : null;
    });
    const subSvc = g.map(svc);
    const sub = planTimedRoute(subCost, subStart, subWindows, subSvc);
    const sim = simulateRoute(subCost, subStart, subWindows, sub.order, subSvc);
    for (const k of sub.order) order.push(g[k]);
    t += sim.finish;
    prev = g[sub.order[sub.order.length - 1]];
  }
  const sim = simulateRoute(cost, startCost, windows, order, serviceMin);
  return { order, arrival: sim.arrival, late: sim.late };
}
