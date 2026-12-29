import type { TimeWindowKind } from '@/modules/orders/utils/time-window';
import type { ItemPathStep } from '@/modules/orders/types/order.types';
import type { SlotLayout } from '@/modules/orders/utils/slot-layouts';
import type { WorkshopAnalysis } from '@/modules/insights/types';
import { api } from '@/api';
import type { BoardVisit } from '@/modules/driver-tracking/utils/order-visit';

export type OpsUrgency = 'overdue' | 'today' | 'upcoming' | null;

export type LogisticsOrderCard = {
  id: string;
  orderNumber: number;
  status: string;
  orderType: string;
  isUrgent: boolean;
  urgentReason?: string | null;
  promisedAt?: string | null;
  deadlineAt?: string | null;
  customerName: string;
  customerPhone: string | null;
  address: string | null;
  addressDetails?: string | null;
  scheduledAt: string | null;
  /** Kelishilgan oraliq oxiri va turi (`time-window.ts`). */
  windowEnd?: string | null;
  windowKind?: TimeWindowKind | null;
  phase: 'pickup' | 'delivery';
  /** Eski uch bosqich — yangi ekran `step` ni o'qiydi. */
  stage: 'pool' | 'assigned' | 'en_route';
  /** Haydovchi ekranidagi qadam (server `logistics-rules.ts`). */
  step: LogisticsStep;
  driverId: string | null;
  urgency: OpsUrgency;
  /** Kelishilgan VAQT o'tgan — `urgency` esa kun bo'yicha. */
  late: boolean;
  orphan?: boolean;
  /** Joriy qadam boshlangan payt — «qancha vaqtdan beri». */
  since: string | null;
  customerId?: string | null;
  /** Buyurtmaning o'z manzili — nuqta ham mijozga emas, buyurtmaga yoziladi. */
  ownAddress?: boolean;
  customerLat: number | null;
  customerLng: number | null;
  /** Haydovchi mijoz oldida / «Joy mos emas» — joydan (server `boardVisit`). */
  visit?: BoardVisit | null;
  /** Haydovchi reysidagi o'rni (eski serverda yo'q). */
  stopRank?: number | null;
  /** Kim bergan: dispetcher / tizim / haydovchi o'zi. */
  assignSource?: 'manual' | 'auto' | 'claim' | null;
  /** Navbatda: avtomatik taqsimlash nega bera olmadi. */
  dispatchBlock?: string | null;
  /** Navbatda: bugun haydovchi qaytargan — kim va nega (eski serverda yo'q). */
  returned?: {
    driverId?: string;
    driverName: string | null;
    reason: string | null;
    note: string | null;
    at: string;
  } | null;
};

export type LogisticsStep =
  | 'pool'
  | 'assigned'
  | 'en_route'
  | 'in_van'
  | 'handed_over'
  | 'returning';

export type LogisticsAttentionKind =
  | 'vehicle_broken'
  | 'vehicle_rescue'
  | 'vehicle_unsafe'
  | 'unassigned_overdue'
  | 'absent_holds'
  | 'driver_overdue'
  | 'stuck_en_route'
  | 'stuck_in_van'
  | 'stuck_handover'
  | 'signal_lost'
  | 'pause_overrun'
  | 'missing_coords'
  | 'return_request'
  | 'pickup_imbalance';

/**
 * Muammo hozir kimda turibdi (server `problemHolder`, xabarlar bilan bir
 * qoida). `minutes: null` — hali aytilmagan; `me` — faqat o'zingizda.
 */
export type LogisticsProblemHolder = {
  party: 'driver' | 'workshop' | 'office' | 'owner';
  minutes: number | null;
  me: boolean;
  /** Qarayotgan odamga aytilgan (yuqoriga chiqqani ham ofisda qoladi). */
  yours: boolean;
};

/** Buyurtmani ochgan operator — faqat operator qaraganda. */
export type LogisticsOpener = 'me' | 'other' | null;

/** Mijoz topilmagan olib kelish — hal bo'lguncha logistikada turadi. */
export type LogisticsFailedVisit = {
  order: LogisticsOrderCard;
  reason: string;
  failedAt: string;
  driverName: string | null;
  note: string | null;
  holder?: LogisticsProblemHolder | null;
  opener?: LogisticsOpener;
};

export type LogisticsAttentionItem = {
  /** Eski serverda yo'q. */
  holder?: LogisticsProblemHolder | null;
  opener?: LogisticsOpener;
  /** `stuck_in_van`: gilam kechadan beri mashinada. */
  overnight?: boolean;
  kind: LogisticsAttentionKind;
  severity: 'bad' | 'warn';
  orderId?: string;
  orderNumber?: number;
  customerName?: string;
  phase?: 'pickup' | 'delivery';
  step?: LogisticsStep;
  driverId?: string;
  driverName?: string;
  driverPhone?: string;
  minutes?: number;
  orderNumbers?: number[];
  plannedMinutes?: number;
  pauseReason?: string;
  /** `return_request`: so'rov va haydovchi aytgan sabab. */
  requestId?: string;
  returnReason?: string | null;
  returnNote?: string | null;
  /** `pickup_imbalance`: ishda va bo'sh turgan haydovchilar. */
  idleDrivers?: string[];
  /** `vehicle_*`: nosozlik; `vehicle_rescue` da `driverId` — gilamni oladigan hamkasb. */
  faultId?: string;
  vehicleId?: string | null;
  vehicleName?: string | null;
  faultNote?: string | null;
  brokenDriverId?: string;
  brokenDriverName?: string;
  cargoCount?: number;
  aheadCount?: number;
  leftCount?: number;
  rescueStarted?: boolean;
};

export type DriverPresence = 'working' | 'left' | 'off';
export type DriverPresenceSource = 'attendance' | 'vehicle' | 'activity' | 'orders' | 'trip' | 'duty';

export type LogisticsDriverSteps = {
  pickupAssigned: number;
  pickupEnRoute: number;
  pickupInVan: number;
  pickupHandedOver: number;
  deliveryAssigned: number;
  deliveryInVan: number;
  deliveryEnRoute: number;
  deliveryReturning: number;
};

export type LogisticsDriver = {
  workerId: string;
  workerName: string;
  phone: string;
  /** Profil rasmi (eski serverda yo'q). */
  avatarUrl?: string | null;
  presence: DriverPresence;
  presenceSource: DriverPresenceSource | null;
  /**
   * Ish kunini boshlaganmi — auto taqsimlash shunga qaraydi. `presence`
   * «working» bo'lishi mumkin (mashina/faollik), lekin onDuty false.
   * Eski serverda yo'q — yo'qligi «noma'lum», ogohlantirish chiqmasin.
   */
  onDuty?: boolean;
  lastOrders?: boolean;
  checkedInAt: string | null;
  checkedOutAt: string | null;
  /** Bugun ishga kutilgan payt (eski serverda yo'q). */
  startsAt?: string;
  /**
   * Ketgan yoki ish boshlanib bir soatda kelmagan. `false` + `off` — hali
   * «kelmagan» emas, «hali kelmagan» (ish boshlanmagan). Eski serverda yo'q.
   */
  away?: boolean;
  vehicle: { id: string; name: string; plateNumber: string | null } | null;
  steps: LogisticsDriverSteps;
  /** Bugungi oxirgi joy — telefon yoki mashina trackeri (eng yangisi). */
  location: {
    lat: number;
    lng: number;
    at: string;
    source: 'phone' | 'web' | 'vehicle';
  } | null;
  /** Bugun olib kelgan / yetkazgan buyurtmalari. */
  doneToday: number;
  /** Gilam qo'lida (mashinada / yo'lda) bo'lgan buyurtmalar. */
  onHand: number;
  status: 'idle' | 'busy';
  /** Safardagi ochiq to'xtash (eski serverda yo'q). `overrun` — rejadan oshdi. */
  pause?: {
    reason: string;
    plannedMinutes: number;
    elapsed: number;
    status: 'active' | 'overrun';
  } | null;
  /** Sexga qaytyapti (eski serverda yo'q). */
  returning?: { reason: string | null; at: string } | null;
  /** Mashinasi buzilgan — yangi ish berilmaydi (eski serverda yo'q). */
  broken?: boolean;
  totalActive: number;
  overdue: number;
  pickup: {
    assigned: number;
    enRoute: number;
    orders: LogisticsOrderCard[];
  };
  delivery: {
    assigned: number;
    enRoute: number;
    overdue: number;
    orders: LogisticsOrderCard[];
  };
};

/** `short` — yetmaydi, `enough` — yetadi, `surplus` — ortiqcha, `idle` — ish yo'q, `closed` — kun tugayapti. */
export type LogisticsDemand = {
  status: 'short' | 'enough' | 'surplus' | 'idle' | 'closed';
  stops: number;
  minutesPerStop: number;
  fromData: boolean;
  minutesLeft: number;
  dayEnd: string;
  needed: number | null;
  onDuty: number;
  finishing?: number;
  missing: number;
  callable: number;
};

export type LogisticsReport = {
  summary: {
    attendanceEnabled: boolean;
    driversWorking: number;
    driversLeft: number;
    driversOff: number;
    driversOnRoad: number;
    overdueWaiting: number;
    driversTotal: number;
    driversBusy: number;
    driversIdle: number;
    pickupPool: number;
    pickupAssigned: number;
    pickupEnRoute: number;
    deliveryPool: number;
    deliveryAssigned: number;
    deliveryEnRoute: number;
    overduePickup: number;
    overdueDelivery: number;
    overdue: number;
    orphanCount: number;
    busiestDriverName: string | null;
    busiestDriverOrders: number;
  };
  today: { done: number; pickedUp: number; delivered: number; planned: number };
  /** Korxona sozlamasi («Muddat va eslatma → Logistika»). */
  limits: { inVanMinutes: number; handoverMinutes: number; signalMinutes: number };
  /** «Diqqat talab qiladi» — server qoidasi (`logistics-rules.ts`). */
  attention: LogisticsAttentionItem[];
  /** Nechta haydovchi kerak — server qoidasi (`driverDemand`). Eski serverda yo'q. */
  demand?: LogisticsDemand;
  drivers: LogisticsDriver[];
  /** Eski serverda yo'q. */
  failedVisits?: LogisticsFailedVisit[];
  unassigned: {
    pickup: LogisticsOrderCard[];
    delivery: LogisticsOrderCard[];
  };
  refreshedAt: string;
};

/** Buyum hozir qayerda — server qoidasi (`item-step.util.ts`), bu yerda hisoblanmaydi. */
export type ItemStep = 'before_work' | 'wash_queue' | 'washing' | 'after_work' | 'drying' | 'pack_queue' | 'packaging';

export type WorkshopItemCard = {
  itemId: string;
  shortId: string;
  orderId: string;
  orderNumber: number;
  serviceName: string;
  /** Bo‘lim nomi (xizmatidan); bo‘limsiz — null. */
  washLineName?: string | null;
  customerName: string;
  itemStatus: string;
  isRewash: boolean;
  orderType: string;
  isUrgent: boolean;
  urgentReason?: string | null;
  promisedAt?: string | null;
  deliveryScheduledAt?: string | null;
  deadlineAt?: string | null;
  urgency?: 'overdue' | 'today' | 'upcoming' | null;
  updatedAt: string;
  durationMinutes: number;
  isStuck: boolean;
  /** Shu turdagi buyum shu ishda odatda qancha turadi; tarix kam bo‘lsa `null`. */
  usualMinutes?: number | null;
  /** Sexdagi joy, quritish joyi va javon raqami. */
  intakeLocation: string | null;
  dryingLocation: string | null;
  rackNumber: string | null;
  intakeAreaName?: string | null;
  dryingAreaName?: string | null;
  rackAreaName?: string | null;
  /** Quritish holati; eski serverda yo‘q bo‘lishi mumkin. */
  washedAt?: string | null;
  /** Hozirgi yoki quriganidan keyingi qo'shimcha ish («Dazmol»). */
  nextWork?: string | null;
  dryReadyAt?: string | null;
  /** Buyum turining odatdagi quritish vaqti (daqiqa). */
  dryingMinutes?: number | null;
  isLead?: boolean;
  share?: string | null;
  /** O'lchov — `formatItemMeasure` uchun. */
  area?: string | null;
  quantity?: number | null;
  unitType?: 'sq_meter' | 'piece' | 'kg' | null;
  workerIds?: string[];
  workerShares?: { workerId: string; share: string }[];
  leadWorkerId?: string | null;
};

export type WorkshopWorker = {
  workerId: string;
  workerName: string;
  phone: string;
  /** Bloklangan yoki ruxsati olingan xodim: buyum hali uning nomida. */
  inactive?: 'blocked' | 'no_access' | null;
  status: 'idle' | 'working';
  activeCount: number;
  items: WorkshopItemCard[];
};

export type WorkshopKindRow = {
  key: string;
  name: string;
  itemKind: string | null;
  steps: Partial<Record<ItemStep, number>>;
  /** Hozir qaysi qo‘shimcha ishda yoki shuni kutyapti. */
  works: string[];
  /** Nechtasida ish boshlangan; 0 — hammasi kutyapti. */
  workActive: number;
  /** Shu turda bunday bosqich umuman bormi: yo‘q bo‘lsa chiziqcha. */
  hasWork: boolean;
  hasDrying: boolean;
  doneToday: number;
};

export type SignalJob = { job: 'wash' | 'pack' | 'dry' | 'work'; workName: string | null; stepKey: string };

export type SignalStaff = {
  absent: string[];
  busy: { name: string; doing: string; workName: string | null }[];
  free: string[];
};

/** «E’tibor kerak» — server qoidasi (`workshop-signals.ts`), matn ekranda. */
export type LineSignal =
  | (SignalJob & { type: 'waiting'; kindName: string; count: number; oldestMinutes: number; usualMinutes: number | null; staff: SignalStaff })
  | (SignalJob & { type: 'active'; kindName: string; shortId: string; orderId: string; minutes: number; usualMinutes: number | null; workers: string[] })
  | { type: 'unheld'; job: 'wash' | 'pack'; shortIds: string[] }
  | { type: 'inactive'; job: 'wash' | 'pack'; worker: string; reason: 'blocked' | 'no_access'; count: number };

export type OrderPartState =
  | { type: 'step'; step: ItemStep; workName: string | null; started: boolean; late: boolean; dryUntil: string | null }
  | { type: 'ready'; place: string | null }
  | { type: 'status'; status: string };

export type OrderSignal =
  | {
      type: 'partial';
      ready: { kindName: string; count: number }[];
      readySince: string;
      waiting: { kindName: string; count: number; step: ItemStep | null; workName: string | null }[];
      overdue: boolean;
      readyAt: string | null;
    }
  | {
      type: 'overdue' | 'risk';
      deadline: string;
      kindName: string;
      step: ItemStep | null;
      workName: string | null;
      readyAt: string | null;
    };

/** Buyurtma holati — server qoidasi (`workshop-order-state.ts`). */
export type OrderState = {
  type:
    | 'overdue'
    | 'risk'
    | 'start_now'
    | 'start_by'
    | 'start_today'
    | 'start_tomorrow'
    | 'on_time'
    | 'in_work'
    | 'queued'
    | 'not_accepted'
    | 'no_deadline';
  startBy: string | null;
};

/** Bir joyda turgan bir xil buyumlar. */
export type OrderPart = { lineId: string; kindName: string; itemKind: string | null; count: number; state: OrderPartState };

/** Ish boshlanishini kutayotgan buyum — unga xodim tayinlasa bo'ladi. */
export type ItemToStart = {
  itemId: string;
  shortId: string;
  kindName: string;
  itemKind: string | null;
  serviceName: string;
  job: 'wash' | 'pack' | 'work';
  workId: string | null;
  workName: string | null;
  lineId: string;
  free: string[];
};

export type WorkshopOrderRow = {
  orderId: string;
  orderNumber: number;
  customerName: string;
  orderType: string;
  isUrgent: boolean;
  deadlineAt: string | null;
  due: 'overdue' | 'today' | 'tomorrow' | 'later' | null;
  state: OrderState;
  /** Bir qismi tayyor, qolgani hali sexda. */
  partial: boolean;
  lineCount: number;
  parts: OrderPart[];
  signal: OrderSignal | null;
  /** Faqat signali bor buyurtmada. */
  solve: {
    canSplit: boolean;
    byDelivery: boolean;
    /** Bundan oldin tayyor bo‘lolmaydi (pastki chegara). */
    notBefore: string | null;
    toStart: ItemToStart[];
  } | null;
};

/** «Keyingi kunlar» (`workshop-forecast.ts`): bo'limning kunlik hajmi. */
export type ForecastLine = {
  id: string;
  name: string | null;
  /** Odatda kuniga nechta tayyor bo'ladi; tarix kam bo'lsa `null`. */
  usual: number | null;
  daysKnown: number;
  /** `forecast.days` bilan bir tartibda. */
  counts: number[];
  warning: {
    day: number;
    count: number;
    excess: number;
    kindName: string | null;
    advice: 'today' | 'earlier' | 'full' | 'start';
  } | null;
};
export type WorkshopForecast = {
  /** `YYYY-MM-DD`; birinchisi — bugun. */
  days: string[];
  /** Ikkinchi ustun ertangi kunmi (juma kuni keyingisi — dushanba). */
  tomorrow: boolean;
  minDays: number;
  lines: ForecastLine[];
};

export type LateJob = 'wash' | 'pack' | 'work' | 'dry';
export type LateReasonRow = {
  type: 'arrived_late' | 'rewash' | 'wait' | 'slow' | 'short' | 'unknown';
  job: LateJob | null;
  workName: string | null;
  kindName: string | null;
  minutes: number | null;
  usual: number | null;
  orders: {
    orderId: string;
    orderNumber: string;
    customerName: string;
    lateMinutes: number;
    /** Hali tayyor emas. */
    open: boolean;
    kindName: string | null;
    shortId: string | null;
    minutes: number | null;
  }[];
};
/** «Tahlil» tabi (`workshop-flow.ts`): bir hafta yakuni. */
export type WorkshopWeek = {
  week: string;
  /** Oxirgi ish kuni: sarlavha uchun. */
  to: string;
  current: boolean;
  last: boolean;
  prev: string | null;
  next: string | null;
  flow: {
    days: { date: string; arrived: number; finished: number }[];
    before: number;
    after: number;
    arrived: number;
    finished: number;
    removed: number;
  };
  /** Eskisidan yangisiga; oxirgisi — tanlangan hafta. */
  onTime: { week: string; to: string; total: number; onTime: number }[];
  reasons: { ready: false; since: string | null; from: string | null } | { ready: true; rows: LateReasonRow[] };
  lines: { id: string; name: string | null; analysis: WorkshopAnalysis }[];
  refreshedAt: string;
};

export type WorkshopOverview = {
  lines: { id: string; name: string | null; steps: Record<ItemStep, number>; hasWork: boolean; signals: number }[];
  orders: WorkshopOrderRow[];
  forecast: WorkshopForecast;
  refreshedAt: string;
};

export type WorkshopReport = {
  summary: {
    washersTotal: number;
    washersWorking: number;
    washersIdle: number;
    packagersTotal: number;
    packagersWorking: number;
    packagersIdle: number;
    washQueued: number;
    washing: number;
    packQueued: number;
    packaging: number;
    rewashCount: number;
    stuckCount: number;
    busiestWasherName: string | null;
    busiestWasherItems: number;
    busiestPackagerName: string | null;
    busiestPackagerItems: number;
  };
  /** Bo'limdagi hamma buyum bosqichi bo'yicha — ro'yxat cheklovidan mustaqil. */
  steps: Record<ItemStep, number>;
  byKind: WorkshopKindRow[];
  signals: LineSignal[];
  /** Ishda emas (kelmagan, dam olishda, ketgan) va hozir bo‘sh odamlar. */
  people: { free: string[]; away: { name: string; jobs: ('wash' | 'pack')[]; works: string[] }[] };
  /** Bosqichdagi eng uzoq turgani (daqiqa) va uzoq turib qolganlari soni. */
  oldest: Partial<Record<ItemStep, number>>;
  late: Partial<Record<ItemStep, number>>;
  drying: { soon: number; nextMinutes: number | null };
  doneToday: { wash: number; pack: number };
  hasWork: boolean;
  washers: WorkshopWorker[];
  packagers: WorkshopWorker[];
  /** Ishda turgan, lekin xodimi yozilmagan buyumlar. */
  unheld: { wash: WorkshopItemCard[]; pack: WorkshopItemCard[] };
  queues: {
    wash: WorkshopItemCard[];
    pack: WorkshopItemCard[];
    drying: WorkshopItemCard[];
    extra: WorkshopItemCard[];
  };
  /** Korxona bo‘limlari — filtr uchun; bo‘sh bo‘lsa filtr ko‘rinmaydi. */
  washLines?: { id: string; name: string }[];
  /** Server qo‘llagan filtr: bo‘lim id'si, `none` yoki null. */
  washLine?: string | null;
  refreshedAt: string;
};

/** Xodimning o'z bo'limlari: bosh sahifa va bo'limning «Asosiy»si. Narx, telefon va hamkasb vaqti serverdan kelmaydi. */
export type MyWorkshopLine = {
  id: string;
  name: string | null;
  /** Shu xodimga berilgan bosqichlar. */
  mine: ItemStep[];
  /** Aynan shu xodimni kutayotgan ishlar: «4 ta yuvish, 1 ta dazmol». */
  todo: { job: SignalJob['job']; stepKey: string; workName: string | null; count: number }[];
  steps: Record<ItemStep, number>;
  oldest: Partial<Record<ItemStep, number>>;
  late: Partial<Record<ItemStep, number>>;
  drying: { soon: number; nextMinutes: number | null };
  doneToday: { wash: number; pack: number };
  works: { name: string; stepKey: string; beforeWash: boolean; mine: boolean; kinds: string[]; waiting: number; active: number }[];
  waiting: { job: SignalJob['job']; workName: string | null; kindName: string; count: number }[];
};

export type MyWorkshopItem = {
  itemId: string;
  lineId: string;
  lineName: string | null;
  kindName: string;
  itemKind: string | null;
  ready: boolean;
  status: string;
  step: ItemStep | null;
  workName: string | null;
  started: boolean;
  /** `todo` — shu xodimni kutyapti, `hand` — uning qo'lida. */
  mine: 'todo' | 'hand' | null;
};

export type MyWorkshopOrder = {
  orderId: string;
  orderNumber: number;
  customerName: string | null;
  isUrgent: boolean;
  deadlineAt: string | null;
  urgency: OpsUrgency;
  ready: number;
  items: MyWorkshopItem[];
};

export type MyWorkshop = {
  lines: MyWorkshopLine[];
  orders: MyWorkshopOrder[];
  team: {
    id: string;
    name: string;
    avatarUrl: string | null;
    /** Shu xodimning qaysi bo'limlarida hamkasb. */
    lineIds: string[];
    /** Bo'lim bo'yicha; bo'sh ro'yxat — hozir bo'sh. */
    jobs: {
      lineId: string;
      job: 'wash' | 'pack' | 'work';
      workName: string | null;
      kindName: string;
      shortId: string;
      lineName: string | null;
      count: number;
    }[];
  }[];
};

/** Buyum turadigan joy: bosqichi (`place-areas.ts`) yoki ombor. */
export type PlaceStage = 'intake' | 'drying' | 'rack';
export type ItemPlaceStage = PlaceStage | 'warehouse';

/** «Buyumlar» qatori. Narx va mijoz telefoni serverdan kelmaydi: tsex xodimi ham o'qiydi. */
export type WorkshopItemRow = {
  itemId: string;
  shortId: string;
  orderId: string;
  orderNumber: number;
  customerName: string | null;
  kindName: string;
  itemKind: string | null;
  lineId: string;
  group: 'waiting' | 'active' | 'drying' | 'ready';
  step: ItemStep | null;
  workName: string | null;
  started: boolean;
  dryUntil: string | null;
  status: string;
  placeStage: ItemPlaceStage | null;
  place: { stage: ItemPlaceStage; areaId: string; areaName: string | null; code: string } | null;
  /** Joyi yozilmagan: qaysi joylardan tanlasa bo'ladi. */
  askPlace: { id: string; name: string; mode: 'off' | 'optional' | 'required' }[] | null;
  who: {
    kind: 'active' | 'washed' | 'packed';
    people: { name: string; avatarUrl: string | null }[];
    /** `null` — hamkasb qancha ushlab turgani xodimga aytilmaydi. */
    since: string | null;
  } | null;
  waitingSince: string | null;
  isUrgent: boolean;
  deadlineAt: string | null;
  due: WorkshopOrderRow['due'];
  state: OrderState;
};

export type WorkshopItems = {
  items: WorkshopItemRow[];
  lines: { id: string; name: string }[];
  refreshedAt: string;
};

export type WorkshopItemPage = WorkshopItemRow & {
  path: ItemPathStep[];
  measure: {
    unitType: 'sq_meter' | 'piece' | 'kg' | null;
    quantity: number | null;
    area: string | null;
    width: string | null;
    length: string | null;
  };
  isRewash: boolean;
  washers: string[];
  washedAt: string | null;
  packagers: string[];
  packagedAt: string | null;
  trace: {
    intakeLocation: string | null;
    dryingLocation: string | null;
    rackNumber: string | null;
    intakeAreaName: string | null;
    dryingAreaName: string | null;
    rackAreaName: string | null;
  };
  siblings: { kindName: string; count: number }[];
};

export type PlaceMapArea = {
  id: string;
  /** `null` — «Umumiy»: nomi ekranda tarjima qilinadi. */
  name: string | null;
  mode: 'off' | 'optional' | 'required';
  active: boolean;
  layout: SlotLayout & { names: string[]; express: string[] };
  lines: string[];
};
export type WorkshopPlaceMap = { stages: { stage: ItemPlaceStage; areas: PlaceMapArea[] }[] };

/** «Bo'lim haqida» (xodimga). Narx, haq va telefon yo'q. */
export type WorkshopAboutStep = {
  job: 'work' | 'wash' | 'dry' | 'pack';
  workName: string | null;
  when: 'usual' | 'asked' | null;
  mine: boolean;
  minutes: { from: number; to: number } | null;
};
type AboutJobs = { jobs: ('wash' | 'pack')[]; works: string[] };
export type WorkshopAbout = {
  id: string;
  name: string | null;
  kinds: { key: string; name: string; itemKind: string; sizes: string[]; types: string[]; path: WorkshopAboutStep[] }[];
  /** Nomi `null` — «Umumiy» joy; bo'sh ro'yxat — joy so'ralmaydi. */
  places: Record<PlaceStage, { name: string | null; optional: boolean }[]>;
  me: AboutJobs;
  people: ({ id: string; name: string; avatarUrl: string | null } & AboutJobs)[];
};

export const operationsApi = {
  workshopAbout: (lineId: string) =>
    api.get<WorkshopAbout>(`/operations/workshop/mine/${encodeURIComponent(lineId)}/about`).then((r) => r.data),
  workshopItems: () => api.get<WorkshopItems>('/operations/workshop/items').then((r) => r.data),
  workshopItem: (id: string) => api.get<WorkshopItemPage>(`/operations/workshop/items/${id}`).then((r) => r.data),
  workshopPlaces: () => api.get<WorkshopPlaceMap>('/operations/workshop/places').then((r) => r.data),
  myWorkshop: () => api.get<MyWorkshop>('/operations/workshop/mine').then((r) => r.data),
  workshopOverview: () => api.get<WorkshopOverview>('/operations/workshop/overview').then((r) => r.data),
  workshopWeek: (week?: string | null) =>
    api.get<WorkshopWeek>('/operations/workshop/week', { params: week ? { week } : undefined }).then((r) => r.data),
  logistics: () => api.get<LogisticsReport>('/operations/logistics').then((r) => r.data),
  workshop: (washLine?: string | null) =>
    api
      .get<WorkshopReport>('/operations/workshop', {
        params: washLine ? { washLine } : undefined,
      })
      .then((r) => r.data),
};
