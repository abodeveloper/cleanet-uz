/**
 * Mashina GPS trackeri — sof qoidalar (bazasiz, test qilinadi).
 *
 * Zanjir: tracker (SIM, 4G) → Traccar serveri (qurilma protokolini
 * tushunadi: SinoTrack — H02, port 5013) → `POST /vehicle-tracking/traccar`
 * (Traccar «position forwarding», JSON) → `vehicles` + `vehicle_location_points`.
 * Protokolni o'zimiz yozmaymiz: Traccar 200+ qurilmani tushunadi, boshqa
 * markadagi tracker olinsa ham kod o'zgarmaydi.
 */
import { DRIVER_TRACK_CLOCK_SKEW_MS, trackDistanceKm } from './driver-tracking-rules';

/** Traccar tezlikni UZEL (knot) da beradi. */
const KNOT_MS = 0.514444;

/** Tracker xotirasida yotib qolgan nuqta ham qabul qilinadi (internetsiz hudud). */
export const VEHICLE_MAX_POINT_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/** Tracker ID — yorliqdagi raqam (IMEI 15, SinoTrack ID 10 xona) yoki harf-raqam. */
const TRACKER_ID_RE = /^[A-Za-z0-9]{4,32}$/;

/** Kiritilgan tracker ID'ni tozalaydi: bo'shliq va chiziqlar olib tashlanadi. */
export function normalizeTrackerId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const id = raw.replace(/[\s-]/g, '');
  return TRACKER_ID_RE.test(id) ? id : null;
}

export interface TraccarForward {
  position?: {
    latitude?: unknown;
    longitude?: unknown;
    speed?: unknown;
    course?: unknown;
    fixTime?: unknown;
    valid?: unknown;
    attributes?: { ignition?: unknown } | null;
  } | null;
  device?: { uniqueId?: unknown } | null;
}

export interface VehicleFix {
  trackerId: string;
  lat: number;
  lng: number;
  speed: number | null;
  course: number | null;
  ignition: boolean | null;
  recordedAt: Date;
}

function num(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
}

/**
 * Traccar yuborgan pozitsiyani o'qiydi. `null` — yozilmaydi: GPS joy
 * topmagan (`valid: false` — tracker oxirgi eski joyni qayta yuboradi),
 * koordinata yoki vaqt yaroqsiz.
 */
export function parseTraccarForward(body: TraccarForward, now: Date): VehicleFix | null {
  const trackerId = normalizeTrackerId(
    typeof body?.device?.uniqueId === 'number'
      ? String(body.device.uniqueId)
      : body?.device?.uniqueId,
  );
  const p = body?.position;
  if (!trackerId || !p) return null;
  if (p.valid === false) return null;
  const lat = num(p.latitude);
  const lng = num(p.longitude);
  if (lat === null || lng === null) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) return null;
  const at = new Date(String(p.fixTime ?? ''));
  if (Number.isNaN(at.getTime())) return null;
  if (at.getTime() < now.getTime() - VEHICLE_MAX_POINT_AGE_MS) return null;
  if (at.getTime() > now.getTime() + DRIVER_TRACK_CLOCK_SKEW_MS) return null;
  const knots = num(p.speed);
  const course = num(p.course);
  const ignition = p.attributes?.ignition;
  return {
    trackerId,
    lat,
    lng,
    speed: knots !== null && knots >= 0 ? Math.round(knots * KNOT_MS * 10) / 10 : null,
    course: course !== null && course >= 0 && course <= 360 ? course : null,
    ignition: typeof ignition === 'boolean' ? ignition : null,
    recordedAt: at,
  };
}

/**
 * Yangi nuqta mashinaning «oxirgi joyi»ni almashtiradimi. Tracker
 * xotirasidan keyin kelgan ESKI nuqta tarixga yoziladi, lekin xaritadagi
 * joyni orqaga qaytarmaydi.
 */
export function isNewerFix(lastFixAt: Date | null, fix: Pick<VehicleFix, 'recordedAt'>): boolean {
  return !lastFixAt || fix.recordedAt.getTime() > lastFixAt.getTime();
}

export interface AssignmentSpan {
  driverId: string;
  startedAt: Date;
  /** Bo'sh — hozir ham haydayapti. */
  endedAt: Date | null;
}

export interface DriverSegment {
  driverId: string;
  from: Date;
  /** Bo'sh — hozir ham davom etmoqda. */
  to: Date | null;
  distanceKm: number;
}

/**
 * Kunlik yo'lni HAYDOVCHILAR bo'yicha bo'ladi: har haydash oralig'i kun
 * chegarasiga qisiladi va faqat o'sha oraliqdagi nuqtalardan km sanaladi.
 * `unassignedKm` — hech kim belgilanmagan paytda yurilgan masofa
 * (haydovchi belgilanmagan yoki mashinani kimdir ruxsatsiz olgan) —
 * yashirilmaydi, rahbar ko'rishi kerak.
 */
export function splitRouteByDrivers(
  points: { lat: number; lng: number; recordedAt: Date }[],
  spans: AssignmentSpan[],
  dayFrom: Date,
  dayTo: Date,
): { segments: DriverSegment[]; unassignedKm: number } {
  const km = (ps: typeof points) =>
    trackDistanceKm(ps.map((p) => ({ ...p, accuracy: null })));
  const segments: DriverSegment[] = [];
  const covered = new Set<number>();
  for (const span of [...spans].sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime())) {
    const from = new Date(Math.max(span.startedAt.getTime(), dayFrom.getTime()));
    const end = span.endedAt ? Math.min(span.endedAt.getTime(), dayTo.getTime()) : dayTo.getTime();
    if (end <= from.getTime()) continue;
    const inside: typeof points = [];
    points.forEach((p, i) => {
      const t = p.recordedAt.getTime();
      if (t >= from.getTime() && t <= end) {
        inside.push(p);
        covered.add(i);
      }
    });
    segments.push({
      driverId: span.driverId,
      from,
      to: span.endedAt ? new Date(end) : null,
      distanceKm: km(inside),
    });
  }
  // Belgilanmagan paytdagi nuqtalar ketma-ket bo'laklarga bo'linadi —
  // aks holda bir haydovchining yo'li orqali «sakrash» km'ga qo'shilardi.
  let unassigned = 0;
  let run: typeof points = [];
  points.forEach((p, i) => {
    if (covered.has(i)) {
      unassigned += km(run);
      run = [];
    } else run.push(p);
  });
  unassigned += km(run);
  return { segments, unassignedKm: Math.round(unassigned * 10) / 10 };
}

/**
 * Haydovchidan «Bugun qaysi mashinadasiz?» so'raladimi. Korxonada mashina
 * bo'lmasa — yo'q; hozir mashinasi bor (o'zi tanlagan yoki operator
 * belgilagan) — yo'q; bugun allaqachon javob bergan (shu jumladan
 * «Mashinasiz») — yo'q. Savol ishni TO'SMAYDI — faqat so'raydi.
 */
export function shouldAskVehicle(input: {
  vehicleCount: number;
  hasOpenAssignment: boolean;
  answeredOn: string | null;
  today: string;
}): boolean {
  if (input.vehicleCount === 0) return false;
  if (input.hasOpenAssignment) return false;
  return input.answeredOn !== input.today;
}

/**
 * Taklif qilinadigan mashina — haydovchi OXIRGI marta haydagan mashina
 * (odatda yana o'sha). Band bo'lsa ham taklif qilinadi: ekranda kimda
 * ekani yoziladi va tanlansa unga o'tadi.
 */
export function suggestVehicleId(
  lastAssignment: { vehicleId: string } | null,
  vehicleIds: string[],
): string | null {
  if (lastAssignment && vehicleIds.includes(lastAssignment.vehicleId)) {
    return lastAssignment.vehicleId;
  }
  return vehicleIds.length === 1 ? vehicleIds[0] : null;
}

/**
 * Tracker shuncha vaqt jim qolsa haydovchi telefoni ZAXIRA bo'lib yoqiladi
 * (qurilma buzilgan, simi uzilgan) — haydovchi xaritadan yo'qolmasin.
 */
export const TRACKER_SILENCE_FALLBACK_MS = 15 * 60 * 1000;

/**
 * Haydovchining joyini mashina trackeri qoplayaptimi — qoplasa telefon joy
 * YUBORMAYDI. Bitta odamga bitta manba: ikkalasi birga ishlasa xaritada
 * ikki nuqta, ikki xil km va bekorga o'tirgan telefon bo'lardi. Tracker
 * ishonchliroq (mashina tokidan, o'chirib bo'lmaydi), telefon — mashinasiz
 * haydovchi yoki jim qolgan tracker uchun zaxira.
 */
export function vehicleCoversDriver(
  vehicle: { trackerId: string | null; lastFixAt: Date | null } | null,
  now: Date,
): boolean {
  if (!vehicle?.trackerId || !vehicle.lastFixAt) return false;
  return now.getTime() - vehicle.lastFixAt.getTime() <= TRACKER_SILENCE_FALLBACK_MS;
}
