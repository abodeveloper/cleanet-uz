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
    attributes?: { ignition?: unknown; batteryLevel?: unknown } | null;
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
  /** Zaxira batareya (%), qurilma bersa. */
  batteryLevel: number | null;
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
  const battery = num(p.attributes?.batteryLevel);
  return {
    trackerId,
    lat,
    lng,
    speed: knots !== null && knots >= 0 ? Math.round(knots * KNOT_MS * 10) / 10 : null,
    course: course !== null && course >= 0 && course <= 360 ? course : null,
    ignition: typeof ignition === 'boolean' ? ignition : null,
    batteryLevel: battery !== null && battery >= 0 && battery <= 100 ? battery : null,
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

/**
 * Harakat chegarasi — frontend `VEHICLE_MOVING_KMH` va kunlik statistikadagi
 * `STOP_SPEED_KMH` bilan BIR XIL. GPS tebranishi 2–3 km/soat beradi.
 */
export const VEHICLE_MOVING_KMH = 5;

/** Tezlik m/s — yuryaptimi (ro'yxatdagi «Harakatda» / «To'xtab turibdi»). */
export function isVehicleMoving(speedMs: number | null | undefined): boolean {
  return (speedMs ?? 0) * 3.6 >= VEHICLE_MOVING_KMH;
}

/**
 * Joriy harakat holati QACHON boshlangani. Tezlik chegarasidan o'tganda
 * yangilanadi; xuddi shu holatda yangi nuqta kelsa — eski vaqt saqlanadi.
 * Shuning uchun ro'yxatda «hozir» (oxirgi signal) emas, «2 soatdan beri
 * to'xtab turibdi» chiqadi.
 *
 * `prevMotionSince` bo'sh bo'lsa — `null`. Ro'yxat va sahifa baribir
 * nuqtalardan hisoblaydi (`applyMotionSince`), bu ustun — faqat zaxira.
 */
export function nextMotionSince(input: {
  prevSpeedMs: number | null;
  prevFixAt: Date | null;
  prevMotionSince: Date | null;
  nextSpeedMs: number | null;
  nextFixAt: Date;
}): Date | null {
  if (!input.prevFixAt) return input.nextFixAt;
  if (isVehicleMoving(input.prevSpeedMs) !== isVehicleMoving(input.nextSpeedMs)) {
    return input.nextFixAt;
  }
  return input.prevMotionSince;
}

export interface AssignmentSpan {
  driverId: string;
  startedAt: Date;
  /** Bo'sh — hozir ham haydayapti. */
  endedAt: Date | null;
}

export interface DriverSegment<S extends AssignmentSpan = AssignmentSpan> {
  driverId: string;
  from: Date;
  /** Bo'sh — hozir ham davom etmoqda. */
  to: Date | null;
  distanceKm: number;
  /** Bo'lak qaysi navbat qatoridan (iz: qanday olingan, qayerda topshirilgan). */
  span: S;
}

/**
 * Kunlik yo'lni HAYDOVCHILAR bo'yicha bo'ladi: har haydash oralig'i kun
 * chegarasiga qisiladi va faqat o'sha oraliqdagi nuqtalardan km sanaladi.
 * `unassignedKm` — hech kim belgilanmagan paytda yurilgan masofa
 * (haydovchi belgilanmagan yoki mashinani kimdir ruxsatsiz olgan) —
 * yashirilmaydi, rahbar ko'rishi kerak.
 */
export function splitRouteByDrivers<S extends AssignmentSpan>(
  points: { lat: number; lng: number; recordedAt: Date }[],
  spans: S[],
  dayFrom: Date,
  dayTo: Date,
): { segments: DriverSegment<S>[]; unassignedKm: number } {
  const km = (ps: typeof points) =>
    trackDistanceKm(ps.map((p) => ({ ...p, accuracy: null })));
  const segments: DriverSegment<S>[] = [];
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
      span,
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

// ── Hodisalar (Traccar `event.forward`) ─────────────────────────────

/**
 * Biz saqlaydigan hodisa turlari. Qolganlari (o't oldirish, harakat,
 * geozona …) ATAYLAB tashlanadi — nuqtalardan hisoblanadi yoki kerak emas.
 */
export const VEHICLE_EVENT_KINDS = [
  'powerCut',
  'sos',
  'overspeed',
  'vibration',
  'lowBattery',
  'offline',
  'online',
  // Tracker yubormaydi — Cleanet o'zi yozadi (korxona ish vaqti sozlamasi).
  'afterHours',
  // Hudud (geozona) — Cleanet o'zi yozadi, `detail` — hudud nomi.
  'zoneEnter',
  'zoneExit',
] as const;
export type VehicleEventKind = (typeof VEHICLE_EVENT_KINDS)[number];

const ALARM_KIND: Record<string, VehicleEventKind> = {
  powerCut: 'powerCut',
  powerOff: 'powerCut',
  sos: 'sos',
  overspeed: 'overspeed',
  vibration: 'vibration',
  lowBattery: 'lowBattery',
  lowPower: 'lowBattery',
};

export interface TraccarEventForward {
  event?: {
    type?: unknown;
    eventTime?: unknown;
    attributes?: { alarm?: unknown } | null;
  } | null;
  position?: {
    latitude?: unknown;
    longitude?: unknown;
    speed?: unknown;
    fixTime?: unknown;
    /** `commandResult` hodisasida tracker javobi — `result`. */
    attributes?: { result?: unknown } | null;
  } | null;
  device?: { uniqueId?: unknown } | null;
}

export interface VehicleEventFix {
  trackerId: string;
  kind: VehicleEventKind;
  at: Date;
  lat: number | null;
  lng: number | null;
  speed: number | null;
}

/**
 * Traccar hodisasini o'qiydi. `alarm` hodisasida signal turi
 * `attributes.alarm` da (bir nechta bo'lsa vergul bilan — birinchi tanish
 * signal olinadi). Tanimagan tur — `null` (yozilmaydi).
 */
export function parseTraccarEvent(body: TraccarEventForward, now: Date): VehicleEventFix | null {
  const trackerId = normalizeTrackerId(
    typeof body?.device?.uniqueId === 'number'
      ? String(body.device.uniqueId)
      : body?.device?.uniqueId,
  );
  const type = body?.event?.type;
  if (!trackerId || typeof type !== 'string') return null;
  let kind: VehicleEventKind | null = null;
  if (type === 'deviceOffline') kind = 'offline';
  else if (type === 'deviceOnline') kind = 'online';
  else if (type === 'deviceOverspeed') kind = 'overspeed';
  else if (type === 'alarm') {
    const alarms = String(body.event?.attributes?.alarm ?? '').split(',');
    kind = alarms.map((a) => ALARM_KIND[a.trim()]).find(Boolean) ?? null;
  }
  if (!kind) return null;
  const rawAt = new Date(String(body.event?.eventTime ?? body.position?.fixTime ?? ''));
  const at = Number.isNaN(rawAt.getTime()) || rawAt.getTime() > now.getTime() + DRIVER_TRACK_CLOCK_SKEW_MS
    ? now
    : rawAt;
  const lat = num(body.position?.latitude);
  const lng = num(body.position?.longitude);
  const knots = num(body.position?.speed);
  const hasPlace = lat !== null && lng !== null && !(lat === 0 && lng === 0);
  return {
    trackerId,
    kind,
    at,
    lat: hasPlace ? lat : null,
    lng: hasPlace ? lng : null,
    speed: knots !== null && knots >= 0 ? Math.round(knots * KNOT_MS * 10) / 10 : null,
  };
}

// ── Nuqtalardan hisob: harakat, salt turish, to'xtashlar ─────────────

/** Ikki nuqta orasidagi bo'shliq shundan katta bo'lsa — vaqt sanalmaydi (noma'lum). */
const MAX_SAMPLE_GAP_MS = 10 * 60 * 1000;
/** Shundan qisqa to'xtash — svetofor/tirbandlik, ro'yxatga kirmaydi. */
export const MIN_STOP_MINUTES = 5;

type StatPoint = { lat: number; lng: number; speed: number | null; ignition: boolean | null; recordedAt: Date };

const isSlow = (p: StatPoint) => !isVehicleMoving(p.speed);

/**
 * Kunlik vaqt taqsimoti (daqiqa): yurgan, SALT turgan (dvigatel yoniq,
 * mashina turibdi — yoqilg'i isrofi) va dvigatel ishlagan jami. Ikki
 * nuqta orasidagi bo'shliq 10 daqiqadan katta bo'lsa o'sha oraliq
 * sanalmaydi — u yerda nima bo'lgani noma'lum, taxmin qilinmaydi.
 * ACC ulanmagan trackerda (`ignition` bo'sh) salt turish va dvigatel
 * vaqti `null` — «0 daqiqa» yolg'on bo'lardi.
 */
export function drivingStats(points: StatPoint[]): {
  movingMinutes: number;
  idleMinutes: number | null;
  engineMinutes: number | null;
} {
  let moving = 0;
  let idle = 0;
  let engine = 0;
  let hasIgnition = false;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const gap = points[i].recordedAt.getTime() - a.recordedAt.getTime();
    if (gap <= 0 || gap > MAX_SAMPLE_GAP_MS) continue;
    if (a.ignition !== null) hasIgnition = true;
    if (!isSlow(a)) moving += gap;
    if (a.ignition) {
      engine += gap;
      if (isSlow(a)) idle += gap;
    }
  }
  const min = (ms: number) => Math.round(ms / 60_000);
  return {
    movingMinutes: min(moving),
    idleMinutes: hasIgnition ? min(idle) : null,
    engineMinutes: hasIgnition ? min(engine) : null,
  };
}

export interface VehicleStop {
  from: Date;
  to: Date;
  minutes: number;
  lat: number;
  lng: number;
  /** To'xtash davomida dvigatel yoniq turgan (salt turish). */
  engineOn: boolean;
}

/**
 * To'xtashlar — kamida `MIN_STOP_MINUTES` davom etgan sekin bo'laklar.
 * To'xtab turgan tracker kam yuboradi, shuning uchun nuqtalar orasidagi
 * katta bo'shliq ham to'xtash ichida qoladi (ikkala chetida mashina
 * turgan bo'lsa).
 */
export function findStops(points: StatPoint[]): VehicleStop[] {
  const stops: VehicleStop[] = [];
  let start = -1;
  const close = (end: number) => {
    if (start < 0) return;
    const a = points[start];
    const b = points[end];
    const minutes = Math.round((b.recordedAt.getTime() - a.recordedAt.getTime()) / 60_000);
    if (minutes >= MIN_STOP_MINUTES) {
      const slice = points.slice(start, end + 1);
      stops.push({
        from: a.recordedAt,
        to: b.recordedAt,
        minutes,
        lat: a.lat,
        lng: a.lng,
        engineOn: slice.filter((p) => p.ignition).length > slice.length / 2,
      });
    }
    start = -1;
  };
  points.forEach((p, i) => {
    if (isSlow(p)) {
      if (start < 0) start = i;
    } else {
      close(i - 1 >= 0 ? i - 1 : i);
    }
  });
  close(points.length - 1);
  return stops;
}

export interface VehicleTrip {
  from: Date;
  to: Date;
  distanceKm: number;
  maxSpeedKmh: number;
}

/** Shundan qisqa «safar» — joyida burilish yoki GPS tebranishi, ro'yxatga kirmaydi. */
const MIN_TRIP_KM = 0.3;

/**
 * Safarlar — to'xtashlar ORASIDAGI bo'laklar (birinchi to'xtashgacha va
 * oxirgisidan keyingi qism ham). Xronologiyada to'xtash bilan navbatma-
 * navbat turadi: «09:10–09:45 · 12 km» → «45 daqiqa to'xtash» → …
 */
export function findTrips(points: StatPoint[], stops: Pick<VehicleStop, 'from' | 'to'>[]): VehicleTrip[] {
  if (points.length < 2) return [];
  const bounds: { from: number; to: number }[] = [];
  let cursor = points[0].recordedAt.getTime();
  for (const st of stops) {
    bounds.push({ from: cursor, to: st.from.getTime() });
    cursor = st.to.getTime();
  }
  bounds.push({ from: cursor, to: points[points.length - 1].recordedAt.getTime() });
  const trips: VehicleTrip[] = [];
  for (const b of bounds) {
    if (b.to <= b.from) continue;
    const inside = points.filter((p) => {
      const t = p.recordedAt.getTime();
      return t >= b.from && t <= b.to;
    });
    if (inside.length < 2) continue;
    const distanceKm = trackDistanceKm(inside.map((p) => ({ ...p, accuracy: null })));
    if (distanceKm < MIN_TRIP_KM) continue;
    trips.push({
      from: new Date(b.from),
      to: new Date(b.to),
      distanceKm,
      maxSpeedKmh: Math.round(Math.max(...inside.map((p) => (p.speed ?? 0) * 3.6))),
    });
  }
  return trips;
}

export interface DayDriverSummary {
  /** `null` — hech kim belgilanmagan paytdagi yurish (yashirilmaydi). */
  driverId: string | null;
  distanceKm: number;
  movingMinutes: number;
  /** ACC ulanmagan trackerda `null` — noma'lum, «0» emas. */
  idleMinutes: number | null;
  engineMinutes: number | null;
}

const addNullable = (a: number | null, b: number | null) =>
  a == null ? b : b == null ? a : a + b;

/**
 * Kunning yig'indisi HAYDOVCHI bo'yicha — oylik hisobot uchun saqlanadigan
 * qatorlar (`vehicle_day_stats`): joy nuqtalari 30 kun saqlanadi, oyning
 * raqami esa undan uzoq kerak. Har nuqta o'sha paytda haydagan odamga
 * yoziladi; ketma-ket bir xil egali nuqtalar bitta bo'lak, km va vaqt
 * bo'lak ICHIDA sanaladi — ikki haydovchi orasidagi «sakrash» hech kimga
 * qo'shilmaydi. Yurish bo'lmagan kunda (faqat to'xtab turgan) ham qator
 * chiqadi — kun «hisoblangan» deb belgilanadi.
 */
export function summarizeDayByDriver(
  points: StatPoint[],
  spans: AssignmentSpan[],
  dayFrom: Date,
  dayTo: Date,
): DayDriverSummary[] {
  const sorted = [...spans].sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime());
  const ownerOf = (t: number): string | null => {
    for (const s of sorted) {
      const from = Math.max(s.startedAt.getTime(), dayFrom.getTime());
      const to = s.endedAt ? Math.min(s.endedAt.getTime(), dayTo.getTime()) : dayTo.getTime();
      if (t >= from && t <= to) return s.driverId;
    }
    return null;
  };
  const totals = new Map<string | null, DayDriverSummary>();
  const flush = (owner: string | null, run: StatPoint[]) => {
    if (run.length === 0) return;
    const row = totals.get(owner) ?? {
      driverId: owner,
      distanceKm: 0,
      movingMinutes: 0,
      idleMinutes: null,
      engineMinutes: null,
    };
    const stats = drivingStats(run);
    row.distanceKm += trackDistanceKm(run.map((p) => ({ ...p, accuracy: null })));
    row.movingMinutes += stats.movingMinutes;
    row.idleMinutes = addNullable(row.idleMinutes, stats.idleMinutes);
    row.engineMinutes = addNullable(row.engineMinutes, stats.engineMinutes);
    totals.set(owner, row);
  };
  let owner: string | null | undefined;
  let run: StatPoint[] = [];
  for (const p of points) {
    const o = ownerOf(p.recordedAt.getTime());
    if (o !== owner) {
      flush(owner ?? null, run);
      run = [];
      owner = o;
    }
    run.push(p);
  }
  flush(owner ?? null, run);
  return [...totals.values()].map((r) => ({ ...r, distanceKm: Math.round(r.distanceKm * 10) / 10 }));
}
