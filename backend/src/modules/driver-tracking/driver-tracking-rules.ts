/**
 * Haydovchi joyini kuzatish — sof qoidalar (bazasiz, test qilinadi).
 *
 * QACHON kuzatiladi — bitta joyda: haydovchi YO'LDA bo'lsa
 * (`OrderQueryService.driverRoadOrders`). Bu «A variant» — foydalanuvchi bilan
 * kelishilgan: faqat ish bilan yo'lda bo'lganda, shaxsiy vaqt va buyurtmasiz
 * payt kuzatilmaydi. Butun smena («B variant») kerak bo'lsa faqat o'sha
 * qaror o'zgaradi, qolgan zanjir (telefon, jadval, xarita) shu bo'lib qoladi.
 */

/** Telefon shuncha soniyada yoki shuncha metr yurganda nuqta oladi. */
export const DRIVER_TRACK_INTERVAL_SEC = 30;
export const DRIVER_TRACK_DISTANCE_M = 50;

/** Nuqtalar shuncha kun saqlanadi, keyin o'chiriladi. */
export const DRIVER_TRACK_RETENTION_DAYS = 30;

/** Bitta so'rovdagi nuqtalar chegarasi (internet uzilganda yig'ilgani). */
export const DRIVER_TRACK_MAX_BATCH = 200;

/** Telefon shundan eski nuqtani yuborsa — rad etiladi (soat noto'g'ri yoki eski navbat). */
export const DRIVER_TRACK_MAX_POINT_AGE_MS = 12 * 60 * 60 * 1000;

/** Telefon soati server soatidan shuncha oldinda bo'lishi mumkin. */
export const DRIVER_TRACK_CLOCK_SKEW_MS = 5 * 60 * 1000;

/** Bundan yomon aniqlikdagi nuqta yozilmaydi (Wi-Fi/antenna bo'yicha taxmin). */
export const DRIVER_TRACK_MAX_ACCURACY_M = 1000;

/**
 * Yo'l tugagandan keyin kelgan nuqtalar shu oraliqda QABUL qilinadi.
 * Internet uzilganda telefon nuqtalarni yig'ib, keyin yuboradi — ular
 * haydovchi gilamni topshirib bo'lgach yetib kelishi mumkin. Bu oraliqsiz
 * safarning oxiri doim yo'qolardi.
 */
export const DRIVER_TRACK_CONTINUATION_MS = 20 * 60 * 1000;

/** Xaritada «hozir» deb ko'rsatiladigan eng eski nuqta. */
export const DRIVER_LIVE_FRESH_MS = 3 * 60 * 1000;

export interface RawTrackPoint {
  lat?: unknown;
  lng?: unknown;
  accuracy?: unknown;
  speed?: unknown;
  recordedAt?: unknown;
}

export interface TrackPoint {
  lat: number;
  lng: number;
  accuracy: number | null;
  speed: number | null;
  recordedAt: Date;
}

function finite(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
}

/**
 * Telefondan kelgan nuqtalarni tozalaydi: koordinata yaroqli, vaqt oqilona
 * oraliqda, aniqlik chidamli. Tartib vaqt bo'yicha, bir paytdagi takror
 * tashlanadi (qayta yuborilgan navbat).
 */
export function sanitizeTrackPoints(raw: RawTrackPoint[], now: Date): TrackPoint[] {
  const minAt = now.getTime() - DRIVER_TRACK_MAX_POINT_AGE_MS;
  const maxAt = now.getTime() + DRIVER_TRACK_CLOCK_SKEW_MS;
  const out: TrackPoint[] = [];
  for (const p of raw.slice(0, DRIVER_TRACK_MAX_BATCH)) {
    const lat = finite(p.lat);
    const lng = finite(p.lng);
    if (lat === null || lng === null) continue;
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) continue;
    // (0, 0) — okean; joy olinmaganda telefon shunday «nuqta» berib qo'yadi.
    if (lat === 0 && lng === 0) continue;
    const at = new Date(String(p.recordedAt ?? ''));
    if (Number.isNaN(at.getTime())) continue;
    if (at.getTime() < minAt || at.getTime() > maxAt) continue;
    const accuracy = finite(p.accuracy);
    if (accuracy !== null && accuracy > DRIVER_TRACK_MAX_ACCURACY_M) continue;
    const speed = finite(p.speed);
    out.push({
      lat,
      lng,
      accuracy: accuracy !== null && accuracy >= 0 ? accuracy : null,
      speed: speed !== null && speed >= 0 ? speed : null,
      recordedAt: at,
    });
  }
  out.sort((a, b) => a.recordedAt.getTime() - b.recordedAt.getTime());
  return out.filter(
    (p, i) => i === 0 || p.recordedAt.getTime() !== out[i - 1].recordedAt.getTime(),
  );
}

/**
 * Nuqtalar qabul qilinadimi. Hozir yo'lda bo'lsa — ha. Yo'q bo'lsa faqat
 * davom etayotgan safarning kechikkan qismi (oxirgi saqlangan nuqtadan
 * `DRIVER_TRACK_CONTINUATION_MS` ichida olingan). Boshqa holatda yo'q — aks
 * holda haydovchining shaxsiy vaqti yozilardi.
 */
export function acceptTrackBatch(input: {
  onRoad: boolean;
  lastStoredAt: Date | null;
  firstPointAt: Date | null;
}): boolean {
  if (input.onRoad) return true;
  if (!input.lastStoredAt || !input.firstPointAt) return false;
  const gap = input.firstPointAt.getTime() - input.lastStoredAt.getTime();
  return gap >= 0 && gap <= DRIVER_TRACK_CONTINUATION_MS;
}

/** Ikki nuqta orasidagi masofa (metr, haversine). */
export function metersBetween(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const R = 6_371_000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Shaharda mashina bundan tez yurmaydi — undan katta «sakrash» GPS xatosi. */
const MAX_PLAUSIBLE_SPEED_MS = 150 / 3.6;
/** Bundan yomon aniqlikdagi nuqta masofaga qo'shilmaydi (chizig'ini «titratadi»). */
const DISTANCE_ACCURACY_M = 100;

/**
 * Yurilgan masofa (km). Noaniq nuqtalar va jismonan mumkin bo'lmagan
 * sakrashlar tashlanadi — aks holda turgan mashina ham kilometr «yurardi».
 */
export function trackDistanceKm(
  points: { lat: number; lng: number; accuracy: number | null; recordedAt: Date }[],
): number {
  let total = 0;
  let prev: (typeof points)[number] | null = null;
  for (const p of points) {
    if (p.accuracy !== null && p.accuracy > DISTANCE_ACCURACY_M) continue;
    if (prev) {
      const m = metersBetween(prev, p);
      const sec = (p.recordedAt.getTime() - prev.recordedAt.getTime()) / 1000;
      if (sec > 0 && m / sec <= MAX_PLAUSIBLE_SPEED_MS) total += m;
    }
    prev = p;
  }
  return Math.round(total / 100) / 10;
}

/**
 * «Eng yaqin bo'sh haydovchi» uchun joy shundan yangi bo'lsa ishonchli.
 * Telefon faqat YO'LDA kuzatadi, ya'ni bo'sh haydovchining telefon nuqtasi
 * — oxirgi reysi tugagan joy va u soatlab eski bo'lishi mumkin.
 */
export const FREE_DRIVER_FRESH_MS = 30 * 60_000;

export interface FreeDriverCandidate {
  /** Joy olingan payt (mashina trackeri yoki telefon). */
  fixAt: Date;
  /** Yo'l bo'ylab daqiqa va km. */
  eta: { minutes: number; km: number };
}

/**
 * Dispetcherga ko'rsatish tartibi: avval joyi YANGI haydovchilar (yo'l
 * vaqti bo'yicha), keyin joyi eskilari — eski joydan hisoblangan «7 daqiqa»
 * yangi joydan hisoblangan «12 daqiqa» dan oldinga chiqmasin.
 */
export function rankFreeDrivers<T extends FreeDriverCandidate>(
  rows: T[],
  now: Date,
): Array<T & { stale: boolean }> {
  return rows
    .map((r) => ({
      ...r,
      stale: now.getTime() - r.fixAt.getTime() > FREE_DRIVER_FRESH_MS,
    }))
    .sort(
      (a, b) =>
        Number(a.stale) - Number(b.stale) ||
        a.eta.minutes - b.eta.minutes ||
        a.eta.km - b.eta.km,
    );
}
