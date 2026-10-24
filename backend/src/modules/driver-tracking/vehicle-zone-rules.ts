/**
 * Hududlar (geozona) — sof qoidalar (Nest'siz, test qilinadi).
 *
 * Hudud — doira: markaz va radius. «Sex» hududining markazi korxonaning
 * YAGONA sex nuqtasidan olinadi (`attendance_rules.location`), shuning uchun
 * u nuqta o'zgarsa hudud ham o'zi siljiydi; faqat radius saqlanadi.
 *
 * GPS chegara yonida 20–30 m adashadi — darvoza oldida turgan mashina har
 * daqiqada «kirdi / chiqdi» bo'lib ketmasin:
 * - kirish — radius ICHIDA ketma-ket `ZONE_CONFIRM_POINTS` nuqta;
 * - chiqish — radiusdan `ZONE_EXIT_MARGIN_M` TASHQARIDA ketma-ket shuncha nuqta;
 * - oraliqdagi (chegara yonidagi) nuqta holatni o'zgartirmaydi.
 * Birinchi kuzatuv hodisa bermaydi — hudud yaratilganda ichida turgan
 * mashina «kirdi» deb yozilmasin.
 */
import { distanceM, type LatLng } from './order-visit-rules';

export const ZONE_RADIUS_MIN_M = 30;
export const ZONE_RADIUS_MAX_M = 1000;
export const WORKSHOP_ZONE_RADIUS_M = 150;
export const ZONE_NAME_MAX = 60;
/** Korxonada ko'pi bilan shuncha hudud — har nuqtada hammasi tekshiriladi. */
export const ZONES_MAX = 30;
export const ZONE_EXIT_MARGIN_M = 30;
export const ZONE_CONFIRM_POINTS = 2;

export type ZoneKind = 'workshop' | 'custom';

export interface ZoneShape extends LatLng {
  radiusM: number;
}

export interface ZoneState {
  /** `null` — hali kuzatilmagan. */
  inside: boolean | null;
  /** Ketma-ket «boshqa tomonda» turgan nuqtalar soni. */
  pending: number;
}

export interface ZoneStepResult extends ZoneState {
  change: 'enter' | 'exit' | null;
}

/** Bitta nuqta bo'yicha hudud holati va (bo'lsa) o'zgarish. */
export function zoneStep(
  state: ZoneState,
  zone: ZoneShape,
  point: LatLng,
): ZoneStepResult {
  const d = distanceM(point, zone);
  const isIn = d <= zone.radiusM;
  const isOut = d > zone.radiusM + ZONE_EXIT_MARGIN_M;
  if (state.inside === null) {
    // Chegara yonidagi birinchi nuqta — hali hech narsa aytilmaydi.
    if (!isIn && !isOut) return { inside: null, pending: 0, change: null };
    return { inside: isIn, pending: 0, change: null };
  }
  const crossing = state.inside ? isOut : isIn;
  if (!crossing) return { inside: state.inside, pending: 0, change: null };
  const pending = state.pending + 1;
  if (pending < ZONE_CONFIRM_POINTS)
    return { inside: state.inside, pending, change: null };
  return {
    inside: !state.inside,
    pending: 0,
    change: state.inside ? 'exit' : 'enter',
  };
}

/** Mijoz yuborgan hudud — tozalanadi; noto'g'ri bo'lsa sababi bilan `null`. */
export function sanitizeZoneInput(
  raw: unknown,
  kind: ZoneKind,
): {
  value: {
    name: string;
    lat: number | null;
    lng: number | null;
    radiusM: number;
    isBase: boolean;
  } | null;
  error: string | null;
} {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<
    string,
    unknown
  >;
  const name = (typeof r.name === 'string' ? r.name : '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, ZONE_NAME_MAX);
  if (!name) return { value: null, error: 'Hudud nomini kiriting' };
  const radius = Math.round(Number(r.radiusM));
  if (
    !Number.isFinite(radius) ||
    radius < ZONE_RADIUS_MIN_M ||
    radius > ZONE_RADIUS_MAX_M
  ) {
    return {
      value: null,
      error: `Radius ${ZONE_RADIUS_MIN_M}–${ZONE_RADIUS_MAX_M} m bo'lsin`,
    };
  }
  // Sex hududining markazi korxona sex nuqtasidan — bu yerda saqlanmaydi.
  if (kind === 'workshop') {
    return {
      value: { name, lat: null, lng: null, radiusM: radius, isBase: true },
      error: null,
    };
  }
  const lat = Number(r.lat);
  const lng = Number(r.lng);
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    Math.abs(lat) > 90 ||
    Math.abs(lng) > 180
  ) {
    return { value: null, error: 'Hudud joyini xaritada belgilang' };
  }
  return {
    value: {
      name,
      lat: Math.round(lat * 1e6) / 1e6,
      lng: Math.round(lng * 1e6) / 1e6,
      radiusM: radius,
      isBase: r.isBase === true,
    },
    error: null,
  };
}

/**
 * Kechqurun bazaga qaytmagan mashina — oxirgi joyi HECH BIR baza hududi
 * ichida emas (chegara zaxirasi bilan: darvoza oldida turgani «qaytgan»).
 * Bazasi yo'q korxonada hukm yo'q (`null`).
 */
export function awayFromBases(
  last: LatLng,
  bases: ZoneShape[],
): { awayM: number } | null {
  if (bases.length === 0) return null;
  let nearest = Infinity;
  for (const b of bases) {
    const d = distanceM(last, b) - b.radiusM;
    if (d <= ZONE_EXIT_MARGIN_M) return null;
    nearest = Math.min(nearest, d);
  }
  return { awayM: Math.round(nearest) };
}

/**
 * «Bazaga qaytmadi» tekshiruvi vaqti keldimi: sozlangan soatdan keyingi
 * 3 soat ichida (Toshkent daqiqasi). Kechroq ishga tushgan server ham bir
 * marta yuborsin, lekin ertalab eski kechning xabari kelmasin.
 */
export const RETURN_CHECK_WINDOW_MIN = 180;
export function isReturnCheckTime(minuteOfDay: number, time: string): boolean {
  const [h, m] = time.split(':').map(Number);
  const start = h * 60 + m;
  const end = start + RETURN_CHECK_WINDOW_MIN;
  if (end <= 24 * 60) return minuteOfDay >= start && minuteOfDay < end;
  return minuteOfDay >= start || minuteOfDay < end - 24 * 60;
}

/**
 * Tekshiruv QAYSI kechniki (`YYYY-MM-DD`, Toshkent) — yarim tundan o'tgan
 * oyna (23:00 + 3 soat) ham o'sha kechga yoziladi, ertangi kunga emas.
 */
export function returnCheckDay(now: Date, time: string): string {
  const local = new Date(now.getTime() + 5 * 3600_000);
  const minute = local.getUTCHours() * 60 + local.getUTCMinutes();
  const [h, m] = time.split(':').map(Number);
  if (minute < h * 60 + m) local.setUTCDate(local.getUTCDate() - 1);
  return local.toISOString().slice(0, 10);
}
