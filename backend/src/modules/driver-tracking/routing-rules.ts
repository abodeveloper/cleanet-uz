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

/** Har manzilda turish (tushirish, to'lov) — keyingi manzilga vaqt shundan keyin. */
export const STOP_SERVICE_MIN = 10;
/** Kelishilgan vaqtdan shuncha kechikish — hali «ulgurdi». */
export const ARRIVAL_GRACE_MIN = 30;

export interface TimedRoutePlan {
  /** Manzillar tartibi (indekslar). */
  order: number[];
  /** Har manzilga yetib borish — hozirdan daqiqa, manzil indeksi bo'yicha. */
  arrival: number[];
  /** Kelishilgan vaqtga ulgurmaydigan manzillar (indekslar). */
  late: number[];
}

/**
 * Reys tartibi KELISHILGAN VAQT bilan. Mijozga «14:00 da boramiz» deyilgan
 * bo'lsa, faqat yo'l bo'yicha tartib uni 17:00 dagidan keyinga qo'yib
 * yuborardi. Qoida:
 *  - vaqti kelishilganlar o'z vaqti tartibida (bu mijoz bilan kelishuv);
 *  - vaqtsizlari ular orasiga eng arzon joyga — avval kechikadiganlar
 *    soni, keyin jami kechikish, keyin yo'l;
 *  - vaqtli manzil yo'q bo'lsa — oddiy eng qisqa yo'l (`optimizeVisitOrder`).
 * Erta yetib borishda kutish modellashtirilmaydi; `due` — hozirdan daqiqa
 * (o'tib ketgan vaqt manfiy), `null` — vaqt kelishilmagan.
 */
export function planTimedRoute(
  cost: number[][],
  startCost: number[] | null,
  due: (number | null)[],
): TimedRoutePlan {
  const n = cost.length;
  const simulate = (order: number[]) => {
    const arrival: number[] = new Array<number>(n).fill(0);
    let t = 0;
    let prev: number | null = null;
    for (const s of order) {
      t += prev == null ? (startCost?.[s] ?? 0) : (cost[prev]?.[s] ?? 0);
      arrival[s] = t;
      t += STOP_SERVICE_MIN;
      prev = s;
    }
    let lateMin = 0;
    const late = order.filter((s) => {
      const d = due[s];
      if (d == null || arrival[s] <= d + ARRIVAL_GRACE_MIN) return false;
      lateMin += arrival[s] - (d + ARRIVAL_GRACE_MIN);
      return true;
    });
    return {
      arrival,
      late,
      lateMin,
      travel: t - order.length * STOP_SERVICE_MIN,
    };
  };

  const timed = due
    .map((d, i) => ({ d, i }))
    .filter((x): x is { d: number; i: number } => x.d != null)
    .sort((a, b) => a.d - b.d || (startCost?.[a.i] ?? 0) - (startCost?.[b.i] ?? 0))
    .map((x) => x.i);

  let order: number[];
  if (timed.length === 0) {
    order = optimizeVisitOrder(cost, startCost);
  } else {
    order = timed;
    for (let u = 0; u < n; u++) {
      if (due[u] != null) continue;
      // Solishtirish: kechikadiganlar soni → jami kechikish → yo'l.
      let best: number[] | null = null;
      let bestKey = [Infinity, Infinity, Infinity];
      for (let p = 0; p <= order.length; p++) {
        const cand = [...order.slice(0, p), u, ...order.slice(p)];
        const r = simulate(cand);
        const key = [r.late.length, r.lateMin, r.travel];
        const better =
          key[0] - bestKey[0] || key[1] - bestKey[1] || key[2] - bestKey[2];
        if (better < 0) {
          best = cand;
          bestKey = key;
        }
      }
      order = best!;
    }
  }
  const { arrival, late } = simulate(order);
  return { order, arrival, late };
}
