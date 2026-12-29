import type { TimeWindowKind } from '@/modules/orders/utils/time-window';
export interface DriverRoadOrder {
  id: string;
  orderNumber: number;
  phase: 'pickup' | 'delivery';
  stage: string;
  customerName: string | null;
  customerLat: number | null;
  customerLng: number | null;
  /** Haydovchi (yoki mashinasi) joyidan mijozgacha — yo'l bo'ylab; joy noma'lum bo'lsa `null`. */
  eta?: RouteLeg | null;
  /** Mijozga yetib kelgan payt (tugma yoki joydan); eski serverda yo'q. */
  arrivedAt?: string | null;
  /** Yetkazish reysidagi o'rin. */
  deliveryStopRank?: number | null;
}

/** Yo'l bo'ylab masofa/vaqt (OSRM). `approx` — xizmat javob bermadi, to'g'ri chiziq taxmini. */
export interface RouteLeg {
  km: number;
  minutes: number;
  approx: boolean;
}

/** Haydovchiga hali BERILMAGAN olib kelish / yetkazish — dispetcher navbati. */
export interface DispatchPoolOrder {
  id: string;
  orderNumber: number;
  phase: 'pickup' | 'delivery';
  isUrgent: boolean;
  scheduledAt: string | null;
  /** Kelishilgan oraliq oxiri va turi (`time-window.ts`). */
  windowEnd?: string | null;
  windowKind?: TimeWindowKind | null;
  customerName: string | null;
  address: string | null;
  customerLat: number | null;
  customerLng: number | null;
}

/** Navbatdagi buyurtmaga eng yaqin bo'sh haydovchilar (`GET /driver-tracking/pool/:id/nearest`). */
export interface NearestFreeDrivers {
  drivers: {
    id: string;
    fullName: string;
    phone: string;
    vehicle: { id: string; name: string; plateNumber: string | null } | null;
    eta: RouteLeg;
    /** Tayinlangan, hali boshlanmagan buyurtmalari (eski serverda yo'q). */
    queued?: number;
    /** Joy olingan payt; `stale` — 30 daqiqadan eski, vaqt taxminiy. */
    fixAt?: string;
    stale?: boolean;
  }[];
}

export interface DriverLastPoint {
  lat: number;
  lng: number;
  accuracy: number | null;
  speed: number | null;
  recordedAt: string;
}

export interface LiveDriver {
  id: string;
  fullName: string;
  phone: string;
  avatarUrl: string | null;
  /** Hozir yo'lda — joy faqat shu paytda yoziladi. */
  onRoad: boolean;
  orders: DriverRoadOrder[];
  /** Bugungi oxirgi nuqta (yo'q bo'lsa — bugun yo'lda bo'lmagan yoki telefon yubormagan). */
  last: DriverLastPoint | null;
}

export interface DriversLiveResponse {
  company: { name: string; location: { lat: number; lng: number } | null };
  drivers: LiveDriver[];
  /** GPS trackerli mashinalar — 24 soat kuzatiladi. */
  vehicles?: Vehicle[];
  /** Haydovchiga hali berilmagan buyurtmalar (eski serverda yo'q). */
  pool?: DispatchPoolOrder[];
}

export interface DriverDayHistory {
  driver: { id: string; fullName: string };
  date: string;
  distanceKm: number;
  firstAt: string | null;
  lastAt: string | null;
  points: { lat: number; lng: number; accuracy: number | null; recordedAt: string }[];
}

export interface DriverTrackStatus {
  track: boolean;
  intervalSec: number;
  distanceM: number;
}

/** Haydovchi o‘z xaritası (`GET /driver-tracking/my-map`). */
export interface DriverMapStop {
  id: string;
  orderNumber: number;
  phase: 'pickup' | 'delivery';
  stage: string;
  customerName: string | null;
  address: string | null;
  customerLat: number | null;
  customerLng: number | null;
}

export interface DriverMyMapResponse {
  company: { location: { lat: number; lng: number } | null };
  /** Hozir haydayotgan trackerli mashina (bo‘lmasa null). */
  vehicle: Vehicle | null;
  /** Mashina joyi yo‘q — bugungi telefon nuqtasi. */
  phone: { lat: number; lng: number; recordedAt: string } | null;
  /** Koordinatasi bor buyurtmalar. */
  stops: DriverMapStop[];
  /** Koordinatasi yo‘q ochiq vazifalar soni. */
  missingCoords: number;
}

export interface TrackPointInput {
  lat: number;
  lng: number;
  accuracy?: number;
  speed?: number;
  recordedAt: string;
}

/** Mashinaning oxirgi joyi (GPS tracker). */
export interface VehicleLastPoint {
  lat: number;
  lng: number;
  /** m/s */
  speed: number | null;
  course: number | null;
  /** O't oldirilganmi — ACC simi ulanmagan bo'lsa noma'lum. */
  ignition: boolean | null;
  recordedAt: string;
}

export interface Vehicle {
  id: string;
  name: string;
  plateNumber: string | null;
  /** Arxivga o'tkazilgan payt (sotildi, ishdan chiqdi); faol mashinada bo'sh. */
  archivedAt: string | null;
  /** Hozir o'rnatilgan tracker; bo'sh — trackersiz mashina (oddiy holat). */
  tracker: {
    uniqueId: string;
    simPhone: string | null;
    installedAt: string;
    /** Qurilmadan oxirgi xabar (joy yoki hodisa). */
    lastMessageAt: string | null;
    /** Traccar «oflayn» degan payt; bo'sh — onlayn. */
    offlineSince: string | null;
    /** Oxirgi «quvvat uzildi» signali. */
    powerCutAt: string | null;
    /** Zaxira batareya (%), qurilma bersa. */
    batteryLevel: number | null;
  } | null;
  /** HOZIR haydayotgan odam — jurnalning ochiq qatoridan; `since` — qachondan beri. */
  driver: {
    id: string;
    fullName: string;
    avatarUrl?: string | null;
    phone: string;
    since: string;
    /** Qanday olindi: o'zi / so'rov bilan / rahbar biriktirdi. */
    source?: 'self' | 'request' | 'manager' | null;
    /** Rahbar biriktirganda — sababi. */
    reason?: string | null;
  } | null;
  /** Doimiy haydovchi — mashinaning odatiy egasi. */
  defaultDriver?: { id: string; fullName: string } | null;
  /** Kechasi haydovchida qoladi (uyiga olib ketadi). */
  keepsOvernight?: boolean;
  last: VehicleLastPoint | null;
  /**
   * Joriy harakat holati (yurish ↔ to'xtash) qachondan — oxirgi GPS emas.
   * To'xtab turgan mashina ham yangi signal yuboradi; aks holda ro'yxat
   * «hozir» deb yolg'on aytardi.
   */
  motionSince?: string | null;
  /**
   * Tracker jim qolganda (15 daqiqadan ko'p) haydovchi telefonidagi oxirgi
   * nuqta — xaritada mashina shu yerda «telefon orqali» turadi.
   */
  phoneFallback?: { lat: number; lng: number; recordedAt: string } | null;
  /** Dvigatel holati (oxirgi bloklash / yoqish buyrug'idan); bo'sh — buyruq bo'lmagan. */
  engine?: VehicleEngine | null;
  /** Tuzalmagan nosozliklar, og'iri birinchi (eski serverda yo'q). */
  faults?: VehicleFault[];
}

export interface VehicleFault {
  id: string;
  kind: 'stuck' | 'unsafe' | 'minor';
  note: string | null;
  driverName: string | null;
  decision: 'stop' | 'return' | null;
  reportedAt: string;
}

/** Backenddagi `vehicle-engine-rules.ts` → `EngineState` bilan bir xil. */
export type VehicleEngineState =
  | 'normal'
  | 'stopPending'
  | 'stopNoReply'
  | 'blocked'
  | 'blockedSms'
  | 'resumePending'
  | 'resumeNoReply';

export type VehicleEngineAction = 'stop' | 'resume';
export type VehicleEngineChannel = 'gprs' | 'sms';
export type VehicleEngineStatus = 'sent' | 'confirmed' | 'manual' | 'failed';

export interface VehicleEngine {
  state: VehicleEngineState;
  last: {
    action: VehicleEngineAction;
    channel: VehicleEngineChannel;
    status: VehicleEngineStatus;
    requestedAt: string;
    byName: string | null;
    reason: string | null;
    confirmedAt: string | null;
    /** Trackerning o'z javob matni (Traccar `commandResult`). */
    result?: string | null;
  } | null;
}

export interface VehicleEngineCommandInput {
  action: VehicleEngineAction;
  channel: VehicleEngineChannel;
  reason: string | null;
  confirmMoving: boolean;
}

export interface VehicleInput {
  name: string;
  plateNumber: string | null;
  /** Bo'sh — trackersiz. */
  trackerId: string | null;
  simPhone: string | null;
}

/** Tracker qayerga ulanadi — SMS buyrug'i shu bilan yoziladi. */
/**
 * Mashina qoidalari (korxona sozlamasi) — hammasi ixtiyoriy va
 * standartda o'chiq. Backend `common/settings/vehicle-rules.ts` bilan bir xil.
 */
export interface VehicleRules {
  /** Ish vaqtidan tashqari harakat — kuniga bir marta xabar. */
  afterHours: { enabled: boolean; from: string; to: string };
  /** Tezlik chegarasi, km/soat. */
  speedLimit: { enabled: boolean; kmh: number };
  /** Shu soatda «Baza» hududidan tashqarida qolganlar — kuniga bitta ro'yxat. */
  returnToBase: { enabled: boolean; time: string };
  /** Mashina olish: joy tekshiruvi masofasi (0 — o'chiq) va so'rov muddati. */
  assignment: { presenceRadiusM: number; requestTtlMin: number };
}

/**
 * Hudud (geozona) — doira. «Sex» (`workshop`) markazi korxonaning sex
 * nuqtasidan; uni bu yerda ko'chirib bo'lmaydi, faqat radius va nom.
 */
export interface VehicleZone {
  id: string;
  name: string;
  kind: 'workshop' | 'custom';
  lat: number;
  lng: number;
  radiusM: number;
  /** Mashina kechqurun shu yerda turishi kerak. */
  isBase: boolean;
}

export interface VehicleZones {
  zones: VehicleZone[];
  /** Sex nuqtasi belgilanmagan — «Sex» hududi yaratilmagan. */
  workshopMissing: boolean;
}

export interface VehicleZoneInput {
  name: string;
  lat?: number;
  lng?: number;
  radiusM: number;
  isBase?: boolean;
}

interface ReportTimes {
  distanceKm: number;
  movingMinutes: number;
  /** ACC ulanmagan trackerda `null` — noma'lum. */
  idleMinutes: number | null;
  engineMinutes: number | null;
}

/** Oylik mashinalar hisoboti (`GET /vehicles/report?month=`). */
export interface VehicleMonthReport {
  month: string;
  /** Hisob shu kundan boshlangan; `null` — umuman ma'lumot yo'q. */
  dataFrom: string | null;
  totals: ReportTimes & {
    unassignedKm: number;
    overspeed: number;
    afterHours: number;
    powerCut: number;
  };
  vehicles: (ReportTimes & {
    id: string;
    name: string;
    plateNumber: string | null;
    archived: boolean;
    unassignedKm: number;
    activeDays: number;
    events: { overspeed: number; afterHours: number; powerCut: number };
  })[];
  drivers: (ReportTimes & { id: string; name: string; activeDays: number; vehicles: string[] })[];
}

export interface VehicleTrackerSetup {
  /** Serverda Traccar ulanganmi. */
  configured: boolean;
  host: string | null;
  port: number;
  /** Dvigatel buyrug'ini serverdan yuborish mumkinmi; yo'q — faqat SMS. */
  engineGprs?: boolean;
}

export interface VehicleDayHistory {
  vehicle: { id: string; name: string; plateNumber: string | null };
  date: string;
  /** Shu kuni kim qachondan qachongacha haydagan va qancha yurgan. */
  drivers: {
    driverId: string;
    driverName: string;
    from: string;
    /** Bo'sh — hozir ham haydayapti. */
    to: string | null;
    distanceKm: number;
    /** Iz (eski serverda yo'q): qanday olingan va olish paytidagi joy tekshiruvi. */
    source?: 'self' | 'request' | 'manager' | null;
    startCheck?: VehiclePresence | null;
    startDistanceM?: number | null;
    /** Haydovchi o'zi topshirganda: joy manbai va bazadan masofa (0 — baza ichida). */
    endSource?: 'tracker' | 'phone' | 'none' | null;
    endAwayM?: number | null;
    endLat?: number | null;
    endLng?: number | null;
  }[];
  /** Hech kim belgilanmagan paytda yurilgan masofa. */
  unassignedKm: number;
  /** Daqiqa: yurgan, salt turgan (dvigatel yoniq, turibdi), dvigatel jami; ACC yo'q bo'lsa `null`. */
  stats: { movingMinutes: number; idleMinutes: number | null; engineMinutes: number | null };
  /** To'xtashlar orasidagi safarlar. */
  trips: { from: string; to: string; distanceKm: number; maxSpeedKmh: number }[];
  /** Kamida 5 daqiqalik to'xtashlar. */
  stops: { from: string; to: string; minutes: number; lat: number; lng: number; engineOn: boolean }[];
  /** Tracker hodisalari: signallar va oflayn/onlayn. */
  events: {
    kind: VehicleEventKind;
    at: string;
    lat: number | null;
    lng: number | null;
    speed: number | null;
    /** Hudud hodisasida — hudud nomi. */
    detail?: string | null;
  }[];
  /** Dvigatel bloklash / yoqish urinishlari (yiqilgani ham). */
  engineCommands?: {
    action: VehicleEngineAction;
    channel: VehicleEngineChannel;
    status: VehicleEngineStatus;
    at: string;
    byName: string | null;
    reason: string | null;
    result: string | null;
  }[];
  distanceKm: number;
  /** Korxonaning tezlik chegarasi (yoqilgan bo'lsa) — yo'l qizil shundan. */
  speedLimitKmh?: number | null;
  firstAt: string | null;
  lastAt: string | null;
  /** `speed` (m/s) va `course` — tracker nuqtalarida bor (yo'lni qayta o'ynatish). */
  points: {
    lat: number;
    lng: number;
    accuracy: number | null;
    speed?: number | null;
    course?: number | null;
    recordedAt: string;
  }[];
}

/** Haydovchining mijozga tashrifi (`GET /vehicles/visits/order/:id`). */
export interface OrderVisitView {
  id: string;
  leg: 'pickup' | 'delivery';
  vehicleId: string | null;
  source: 'tracker' | 'phone' | null;
  /** Tasdiqlangan tashrif (2 daqiqa turdi); bo'sh — aniqlanmagan. */
  arrivedAt: string | null;
  /** Haydovchi «Yetib keldim» bosgan payt (eski serverda yo'q). */
  buttonAt?: string | null;
  /** Tugma paytida mijoz nuqtasidan masofa; joy yoki nuqta yo'q — `null`. */
  buttonDistanceM?: number | null;
  leftAt: string | null;
  minDistanceM: number | null;
  /** «Mashinaga oldim» / «Yetkazildi» bosilgan payt. */
  actionAt: string | null;
  actionDistanceM: number | null;
  /** Yakuniy hisob qilingan (bosqich tugaganiga 30 daqiqa o'tgan). */
  finalized: boolean;
  /** «Oldim» paytida mijozdan uzoqda va tashrif yo'q — dalil, hukm emas. */
  mismatch: boolean;
  /** Mijoz joyi kiritilmagan — haydovchi turgan joy (operator tasdiqlaydi). */
  suggest: { lat: number; lng: number } | null;
}

export interface OrderVisits {
  customerId: string;
  /** Tashrif dalili bo'ladigan (TASDIQLANGAN) mijoz nuqtasi bor. */
  customerHasLocation: boolean;
  /** Haydovchi eshikda qo'ygan, hali tasdiqlanmagan nuqta (eski serverda yo'q). */
  unverifiedPin?: {
    lat: number;
    lng: number;
    byName: string | null;
    /** `search` — qidiruvdan olingan taxminiy nuqta, `field` — haydovchi qo'ygan. */
    reason?: "field" | "search";
  } | null;
  /** Nuqta qayerga saqlanadi: buyurtmaning o'z manziliga yoki mijoz kartasiga. */
  pinTarget?: "order" | "customer";
  /**
   * Kartadagi aniq nuqta bir necha buyurtmada «mos emas» chiqqan va
   * haydovchi har safar bir joyda ish qilgan — nuqtani ko'chirish taklifi.
   */
  relocate?: { lat: number; lng: number; orders: number } | null;
  visits: OrderVisitView[];
}

/** Haydovchining o'zi: «Bugun qaysi mashinadasiz?» (web va telefon bir xil). */
/** Mashina so'rovi (band / begona mashinaga yoki joyi tasdiqlanmagan). */
export interface VehicleHandoverRequest {
  id: string;
  vehicleId: string;
  vehicleName: string;
  plateNumber: string | null;
  requester: { id: string; name: string };
  /** Nega o'zi ololmadi. */
  block: VehiclePickBlock;
  presence: VehiclePresence;
  distanceM: number | null;
  note: string | null;
  createdAt: string;
  expiresAt: string;
  /** Mashinani beradigan haydovchida yo'ldagi buyurtmalar — tasdiqda ogohlantirish. */
  holderRoadOrders: number;
}

/** Olish paytidagi joy tekshiruvi; `skipped` — trackersiz, `stale` — tracker jim. */
export type VehiclePresence = 'ok' | 'far' | 'unknown' | 'skipped' | 'stale';

/**
 * `occupied` — boshqada; `foreign` — doimiy haydovchisi boshqa; `far` /
 * `noLocation` — joy; `trackerStale` — tracker jim; `roadOrders` — yo'ldagi
 * buyurtma bilan hozirgi mashinani qoldirib bo'lmaydi.
 */
export type VehiclePickBlock = 'broken' | 'occupied' | 'foreign' | 'far' | 'noLocation' | 'trackerStale' | 'roadOrders';

export type VehiclePickOutcome =
  | { status: 'taken' | 'released' | 'requested' }
  | {
      status: 'blocked';
      block: VehiclePickBlock;
      distanceM: number | null;
      holderName: string | null;
      defaultDriverName: string | null;
      roadOrders?: number;
    };

export interface MyVehicleState {
  /** Savol berilsinmi (serverda hal qilinadi). */
  ask: boolean;
  current: {
    vehicleId: string;
    name: string;
    plateNumber: string | null;
    since: string;
    /** Kechasi haydovchida qoladi — navbat kun oxirida yopilmaydi. */
    keepsOvernight?: boolean;
    /** Tracker oxirgi joyi — haydovchi xaritasida «men». */
    last?: VehicleLastPoint | null;
    /** Trackeri o‘rnatilganmi (joy yo‘qligi sababini ajratish). */
    hasTracker?: boolean;
  } | null;
  /** Doimiy mashinasi, bo'lmasa oxirgi haydagani — oldindan tanlanadi. */
  suggestedId: string | null;
  /** Joy tekshiruvi masofasi (0 — tekshirilmaydi). */
  presenceRadiusM?: number;
  vehicles: {
    id: string;
    name: string;
    plateNumber: string | null;
    /** Eski maydon — boshqa haydovchida bo'lsa kimda. */
    takenBy: string | null;
    /** Hozir boshqa haydovchida — olish so'rov orqali. */
    holder?: { id: string; name: string } | null;
    /** Doimiy haydovchisi boshqa odam — «begona», so'rov orqali. */
    defaultDriver?: { id: string; name: string } | null;
    /** Buzilgan yoki xavfli — hozir olinmaydi. */
    broken?: boolean;
    /** Mening doimiy mashinam. */
    mine?: boolean;
    /** Olishda telefon joyi so'raladi (tracker bor, sozlama yoniq). */
    checksPresence?: boolean;
  }[];
  /** Men yuborgan, javob kutayotgan so'rov. */
  outgoing?: VehicleHandoverRequest | null;
  /** Menga kelgan so'rovlar (men haydayotgan yoki doimiy mashinamga). */
  incoming?: VehicleHandoverRequest[];
}

export type MyVehiclePickResult = MyVehicleState & { outcome?: VehiclePickOutcome };

/** Haydovchi telefoni joyi — mashina yonida ekanini tekshirish uchun. */
export interface DriverLocation {
  lat: number;
  lng: number;
  accuracy: number | null;
}

/** Backenddagi `VEHICLE_EVENT_KINDS` bilan bir xil. */
export type VehicleEventKind =
  | 'powerCut'
  | 'sos'
  | 'overspeed'
  | 'vibration'
  | 'lowBattery'
  | 'offline'
  | 'online'
  | 'afterHours'
  | 'zoneEnter'
  | 'zoneExit';

/** Nuqtaning joy nomi («Qalqonota, Karmana tumani») — `POST /vehicles/places`. */
export interface PlaceNamesResult {
  places: { lat: number; lng: number; name: string | null }[];
  /** Hali so'ralmagan nuqtalar bor — biroz keyin qayta so'raladi. */
  pending: boolean;
}

/** «Yetib keldim» natijasi (`POST /driver-tracking/orders/:id/arrived`). */
export interface DriverArrivedResult {
  leg: 'pickup' | 'delivery';
  buttonAt: string;
  /** Bosilgan joydan mijoz nuqtasigacha; joy yoki nuqta yo'q — `null`. */
  distanceM: number | null;
  /** Mijoz nuqtasidan uzoqda bosildi — dalil, to'siq emas. */
  far: boolean;
}
