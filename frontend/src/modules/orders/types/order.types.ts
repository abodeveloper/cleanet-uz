import type { PromiseRules } from '../utils/promise-preview';

export interface Order {
  id: string;
  orderNumber: number;
  status: string;
  fulfillmentMode: 'workshop' | 'on_site';
  pickupMode?: 'driver' | 'customer';
  deliveryMode?: 'driver' | 'customer';
  driverId?: string | null;
  deliveryDriverId?: string | null;
  onSiteWasherId?: string | null;
  onSiteWasher?: { id: string; fullName: string; phone?: string | null } | null;
  /** Sex oqimidagi tur. Joyida yuvishda `null` — u yerda tur yo'q. */
  orderType?: string | null;
  isUrgent?: boolean;
  urgentReason?: string | null;
  /**
   * Sexda — mijozga va'da qilingan topshirish muddati.
   * Joyida yuvishda — TASHRIF vaqti (`resolveOrderDeadline` shu farqni
   * `fulfillmentMode` bo'yicha ajratadi).
   */
  promisedAt?: string | null;
  /** Rejalashtirilgan yetkazish — muddat badge'i va'da bilan solishtiradi. */
  deliveryScheduledAt?: string | null;
  /** Joyida yuvishda — yuvuvchi yetib kelgan (tashrif bo'lgan) vaqt. */
  pickedUpAt?: string | null;
  deliveredAt?: string | null;
  completedAt?: string | null;
  intakeReason?: 'pickup' | 'rework' | 'not_accepted' | null;
  intakeDisposition?: 'storage' | 'rewash' | 'reschedule' | null;
  totalAmount: string;
  paidAmount: string;
  createdAt: string;
  hasPendingCash?: boolean;
  hasPendingConfirmation?: boolean;
  /** Kassada tasdiq kutayotgan naqd jami. */
  pendingCashAmount?: string;
  /** Kassada tasdiq kutayotgan Click jami. */
  pendingClickAmount?: string;
  /** Kassada tasdiq kutayotgan Terminal jami. */
  pendingTerminalAmount?: string;
  itemProgress?: {
    total: number;
    washing: number;
    washed: number;
    packaging: number;
    packaged: number;
  };
  /**
   * Ro'yxat javobida mijozning to'liq yozuvi keladi (`...order` spread).
   * Telefon/manzil tezkor amallar uchun kerak, shuning uchun tipda ham bor.
   */
  customer?: {
    id?: string;
    fullName: string;
    phoneNumber?: string;
    address?: string | null;
  };
}

export interface OrderItem {
  id: string;
  shortId: string;
  itemStatus: string;
  area: string | null;
  quantity?: number;
  width?: string | null;
  length?: string | null;
  rackNumber?: string | null;
  dryingLocation?: string | null;
  intakeLocation?: string | null;
  evidenceUrl?: string | null;
  evidenceNote?: string | null;
  defectPhotos?: string[] | null;
  defectNote?: string | null;
  serviceId?: string;
  serviceName?: string;
  unitType?: string | null;
  unitPrice?: string | null;
  service?: { name: string; unitType?: string; pricePerUnit?: string };
  worker?: { fullName: string } | null;
  washers?: {
    workerId: string;
    share: string;
    isLead?: boolean;
    approved?: boolean;
    worker?: { fullName: string } | null;
  }[];
  packager?: { fullName: string } | null;
  packagers?: {
    workerId: string;
    share: string;
    isLead?: boolean;
    approved?: boolean;
    worker?: { fullName: string } | null;
  }[];
  isRewash?: boolean;
  washedAt?: string | null;
  packagedAt?: string | null;
  queuedAt?: string | null;
  washingStartedAt?: string | null;
  packagingStartedAt?: string | null;
}

export interface DriverTaskItem {
  id: string;
  shortId: string;
  itemStatus: string;
  serviceId?: string;
  serviceName?: string;
  unitType?: string | null;
  servicePricePerUnit?: string | null;
  quantity?: number;
  area?: string | null;
  width?: string | null;
  length?: string | null;
  unitPrice?: string | null;
  rackNumber?: string | null;
  defectPhotos?: string[] | null;
  defectNote?: string | null;
  washedAt?: string | null;
  packagedAt?: string | null;
  queuedAt?: string | null;
  washingStartedAt?: string | null;
  packagingStartedAt?: string | null;
  processDurationMinutes?: number | null;
  processDurationKind?: 'wash' | 'pack' | 'queue' | null;
}

export interface DriverTask {
  id: string;
  orderNumber: number;
  status: string;
  orderType: string;
  isUrgent: boolean;
  /** Shoshilinch sababi — xodim nima uchun shoshilayotganini ko'radi. */
  urgentReason?: string | null;
  /** Mijozga berilgan va'da muddati — badge va navbat uchun. */
  promisedAt?: string | null;
  phase: 'pickup' | 'delivery' | 'pickup-done';
  notes: string | null;
  driverNote?: string | null;
  onSiteNote?: string | null;
  driverId: string | null;
  deliveryDriverId: string | null;
  isAssignedToMe: boolean;
  itemCount: number;
  createdAt?: string;
  updatedAt?: string;
  pickupScheduledAt?: string | null;
  onSiteScheduledAt?: string | null;
  deliveryScheduledAt?: string | null;
  deliveryNotes?: string | null;
  /** Sexdan berib yuborilgan vaqt — bo‘sh bo‘lsa «Yo‘lga chiqdim» yopiq. */
  workshopReleasedAt?: string | null;
  /** Sex berib yubordi (dual). */
  workshopDispatchStaffAt?: string | null;
  /** Haydovchi qabul qildi (dual). */
  workshopDispatchDriverAt?: string | null;
  totalAmount?: string;
  paidAmount?: string;
  subtotalAmount?: string;
  discountType?: string;
  discountPercent?: string | null;
  discountValue?: string | null;
  servicePriceOverrides?: { serviceId: string; unitPrice: string }[] | null;
  /** Kechirilgan (waiver) summa — haqiqiy mijoz qarzini hisoblashda ayriladi. */
  waivedAmount?: string;
  /** Haydovchi yig'ib, hali kassaga topshirmagan naqd pul. */
  pendingCashAmount?: string;
  /** Kassada tasdiq kutayotgan Click. */
  pendingClickAmount?: string;
  /** Kassada tasdiq kutayotgan Terminal. */
  pendingTerminalAmount?: string;
  /** Kassada tasdiq kutayotgan barcha yetkazish to'lovlari (naqd+click+terminal). */
  pendingConfirmationTotal?: string;
  /** Kutilayotgan (tasdiqlanmagan) avans — haydovchi tahrirlashi/bekor qilishi mumkin. */
  pendingAdvance?: {
    id: string;
    amount: string;
    paymentMethod: string;
    receiptUrl?: string | null;
  } | null;
  /** Buyurtmaga umuman avans olinganmi (tasdiqlangan yoki kutilayotgan). */
  hasAdvance?: boolean;
  /** Olingan avanslarning umumiy summasi. */
  advanceTotal?: string;
  /** Avans birinchi marta qabul qilingan vaqt. */
  advanceCollectedAt?: string | null;
  pickedUpAt?: string | null;
  deliveredAt?: string | null;
  completedAt?: string | null;
  collectedPayment?: {
    amount: string;
    paymentMethod: string;
    collectedAt: string;
    type?: string;
  } | null;
  customer: {
    id: string;
    fullName: string;
    phoneNumber: string | null;
    address: string | null;
    locationLat?: string | null;
    locationLng?: string | null;
  } | null;
  items: DriverTaskItem[];
  stageStartedAt?: string | null;
  stageElapsedMinutes?: number | null;
  completedDurationMinutes?: number | null;
  stageDurationKind?: 'pickup' | 'delivery' | 'wash' | 'pack' | 'queue' | null;
}

export interface OnSiteTaskItem extends DriverTaskItem {
  service?: {
    id: string;
    name: string;
    unitType: string;
    pricePerUnit: string;
  } | null;
  isRewash?: boolean;
  rewashCategory?: string | null;
  rewashReason?: string | null;
  washers?: WasherShare[];
  pendingWashers?: WasherShare[];
  leadWasherId?: string | null;
  isMyWash?: boolean;
  isMyPending?: boolean;
  isLead?: boolean;
}

/**
 * Joyida yuvish vazifasi. `orderType` va `isUrgent` ATAYLAB olib tashlangan:
 * tur — sexga olib ketiladigan buyum uchun kelishilgan muddat, shoshilinch
 * esa navbatdagi o'rin. Joyida yuvishda ikkalasi ham yo'q — mijoz bilan
 * kelishiladigan yagona vaqt TASHRIF, ustuvorlik ham o'sha.
 */
export interface OnSiteTask
  extends Omit<
    DriverTask,
    'phase' | 'items' | 'orderType' | 'isUrgent' | 'urgentReason'
  > {
  phase: 'on_site';
  fulfillmentMode: 'on_site';
  onSiteWasherId: string | null;
  operatorName?: string | null;
  washers?: WasherShare[];
  pendingWashers?: WasherShare[];
  leadWasherId?: string | null;
  isMyWash?: boolean;
  isMyPending?: boolean;
  isLead?: boolean;
  /** Operator buyum tanlamagan — yuvuvchi joyida belgilashi kerak */
  rewashVisitPendingSelection?: boolean;
  items: OnSiteTaskItem[];
  payments?: OrderPayment[];
  servicePriceOverrides?: { serviceId: string; unitPrice: string }[] | null;
  subtotalAmount?: string;
  discountType?: string;
  discountPercent?: string | null;
  discountValue?: string | null;
}

export interface QueueItem {
  id: string;
  shortId: string;
  itemStatus: string;
  orderNumber: number;
  orderId: string;
  orderType?: string;
  orderIsUrgent?: boolean;
  orderUrgentReason?: string | null;
  orderPromisedAt?: string | null;
  orderNotes?: string | null;
  customerFullName: string;
  customerPhone?: string | null;
  customerAddress: string | null;
  serviceName: string;
  serviceId: string;
  unitType: string | null;
  quantity: number;
  area: string | null;
  width: string | null;
  length: string | null;
  rackNumber: string | null;
  dryingLocation?: string | null;
  /** Buyurtmaning sexdagi joyi (javon bo'lmaganda ko'rsatiladi). */
  intakeLocation?: string | null;
  workerName?: string | null;
  washers?: WasherShare[];
  pendingWashers?: WasherShare[];
  leadWasherId?: string | null;
  isMyWash?: boolean;
  isMyPending?: boolean;
  isLead?: boolean;
  packagerName?: string | null;
  packagers?: WasherShare[];
  pendingPackagers?: WasherShare[];
  leadPackagerId?: string | null;
  isMyPackaging?: boolean;
  isMyPendingPackaging?: boolean;
  isPackLead?: boolean;
  unitPrice?: string | null;
  catalogUnitPrice?: string | null;
  servicePriceOverrides?: { serviceId: string; unitPrice: string }[] | null;
  isRewash?: boolean;
  rewashRequestedByName?: string | null;
  rewashRequestedByRole?: string | null;
  rewashReason?: string | null;
  rewashCategory?: string | null;
  rewashExtraCategories?: string[];
  rewashPhotos?: string[] | null;
  defectPhotos?: string[] | null;
  defectNote?: string | null;
  createdAt?: string;
  updatedAt?: string;
  // Qayta yuvish statistikasi (ish jurnalidan):
  washCount?: number;
  rewashCount?: number;
  // "Bajarilgan" tarixidan (bajarilgan ish jurnali) kelgan yozuv maydonlari:
  orderItemId?: string;
  workLogStatus?: 'counted' | 'returned';
  workLogRole?: 'washer' | 'packager';
  workLogShare?: string;
  completedAt?: string;
  stageStartedAt?: string | null;
  stageElapsedMinutes?: number | null;
  completedDurationMinutes?: number | null;
  stageDurationKind?: 'pickup' | 'delivery' | 'wash' | 'pack' | 'queue' | null;
}

export interface WasherShare {
  workerId: string;
  workerName: string;
  share: string;
  isLead?: boolean;
}

/** Buyumning bitta yuvish/qadoqlash urinishi (ish jurnali yozuvi). */
export interface ItemWorkLogEntry {
  role: 'washer' | 'packager';
  workerName: string;
  status: 'counted' | 'returned';
  share: string;
  completedAt: string | null;
  returnedAt: string | null;
  returnedByName: string | null;
  returnedByRole: string | null;
  rewashReason: string | null;
  rewashCategory: string | null;
  rewashExtraCategories: string[];
}

/** Buyumning to'liq ma'lumoti va tarixi (admin buyum sahifasi uchun). */
export interface ItemDetail {
  id: string;
  shortId: string;
  itemStatus: string;
  orderId: string;
  orderNumber: number | null;
  orderStatus: string | null;
  customerFullName: string;
  customerPhone: string | null;
  serviceName: string;
  unitType: string | null;
  catalogUnitPrice: string | null;
  quantity: number;
  area: string | null;
  width: string | null;
  length: string | null;
  unitPrice: string | null;
  rackNumber: string | null;
  dryingLocation?: string | null;
  /** Buyurtmaning sexdagi joyi. */
  intakeLocation?: string | null;
  /** Yo'qolgan buyum tafsilotlari (`itemStatus === 'lost'` bo'lganda). */
  lostReason?: string | null;
  lostFromStatus?: string | null;
  lostAt?: string | null;
  /**
   * Yo'qotish bo'yicha MOLIYAVIY yechim. `null` — buyum yo'qolmagan.
   * Tovon va jarima ataylab avtomatik emas: summa mijoz bilan kelishiladi,
   * aybdor esa darrov ma'lum bo'lmaydi. Shuning uchun bu yerda faqat
   * HOLAT ko'rsatiladi, majburlanmaydi.
   */
  lossResolution?: {
    compensatedAmount: string;
    penaltyAmount: string;
    /** Mijozga to'langan minus xodimdan undirilgan — korxona zarari. */
    netLoss: string;
    unresolved: boolean;
  } | null;
  isRewash: boolean;
  rewashReason: string | null;
  rewashCategory: string | null;
  rewashExtraCategories: string[];
  rewashPhotos: string[];
  rewashRequestedByName: string | null;
  rewashRequestedByRole: string | null;
  defectNote: string | null;
  defectPhotos: string[];
  evidenceUrl: string | null;
  evidenceNote: string | null;
  washCount: number;
  rewashCount: number;
  queuedAt?: string | null;
  washingStartedAt?: string | null;
  washedAt: string | null;
  packagingStartedAt?: string | null;
  packagedAt: string | null;
  createdAt: string;
  updatedAt: string;
  workerName: string | null;
  packagerName: string | null;
  washers: WasherShare[];
  packagers: WasherShare[];
  workLog: ItemWorkLogEntry[];
  activityLogs: OrderActivityLog[];
}

/** Buyumning bir marta qayta yuvishga qaytarilishi (tarix modali uchun). */
export interface RewashHistoryEntry {
  returnedAt: string | null;
  washedAt: string | null;
  rewashReason: string | null;
  rewashCategory: string | null;
  rewashExtraCategories: string[];
  returnedByRole: string | null;
  returnedByName: string | null;
  /** O'sha urinishni yuvgan yuvuvchi(lar) ismi. */
  washers: string[];
}

export interface OperatorReadyOrder {
  id: string;
  orderNumber: number;
  status: string;
  orderType: string;
  isUrgent: boolean;
  urgentReason?: string | null;
  promisedAt?: string | null;
  totalAmount: string;
  subtotalAmount?: string;
  discountType?: string;
  discountPercent?: string | null;
  discountValue?: string | null;
  paidAmount?: string;
  waivedAmount?: string;
  hasAdvance?: boolean;
  advanceTotal?: string;
  itemCount: number;
  servicePriceOverrides?: { serviceId: string; unitPrice: string }[] | null;
  notes?: string | null;
  deliveryScheduledAt?: string | null;
  deliveryNotes?: string | null;
  deliveryMode?: 'driver' | 'customer';
  deliveryDriverId?: string | null;
  deliveryDriverName?: string | null;
  workshopReleasedAt?: string | null;
  workshopDispatchStaffAt?: string | null;
  workshopDispatchDriverAt?: string | null;
  items?: {
    id: string;
    shortId: string;
    serviceId?: string;
    itemStatus: string;
    serviceName: string;
    unitType?: string | null;
    servicePricePerUnit?: string | null;
    unitPrice?: string | null;
    quantity: number;
    area: string | null;
    width?: string | null;
    length?: string | null;
    rackNumber: string | null;
    dryingLocation?: string | null;
    intakeLocation?: string | null;
  }[];
  customer: {
    fullName: string;
    phoneNumber: string | null;
    address: string | null;
    locationLat?: string | null;
    locationLng?: string | null;
  } | null;
}

export interface IntakeCounts {
  count: number;
  pickup: number;
  rework: number;
  returned: number;
  /** Mijoz o‘zi olib kelishi kutilayotganlar. */
  customer: number;
}

export interface IntakeOrder {
  id: string;
  orderNumber: number;
  status: string;
  orderType: string;
  isUrgent: boolean;
  /** Shoshilinch sababi — xodim nima uchun shoshilayotganini ko'radi. */
  urgentReason?: string | null;
  promisedAt?: string | null;
  /** Mijoz kutilayotganda 'customer'; haydovchi keltirganda odatda 'driver'. */
  pickupMode?: 'driver' | 'customer' | null;
  intakeReason: 'pickup' | 'rework' | 'not_accepted' | null;
  intakeDisposition: 'storage' | 'rewash' | 'reschedule' | null;
  itemCount: number;
  servicePriceOverrides?: { serviceId: string; unitPrice: string }[] | null;
  totalAmount?: string | null;
  paidAmount?: string | null;
  waivedAmount?: string | null;
  hasAdvance?: boolean;
  advanceTotal?: string;
  pendingAdvance?: {
    id: string;
    amount: string;
    paymentMethod: string;
    receiptUrl?: string | null;
  } | null;
  discountType?: string | null;
  discountPercent?: string | null;
  discountValue?: string | null;
  notes?: string | null;
  storageReason?: string | null;
  expectedRetrievalAt?: string | null;
  createdAt?: string | null;
  driverName?: string | null;
  items?: {
    id: string;
    shortId: string;
    serviceId?: string;
    itemStatus: string;
    serviceName: string;
    unitType?: string | null;
    servicePricePerUnit?: string | null;
    unitPrice?: string | null;
    quantity: number;
    area: string | null;
    width: string | null;
    length: string | null;
    isRewash: boolean;
    defectNote: string | null;
    defectPhotos: string[];
    rewashReason: string | null;
    rewashCategory: string | null;
    rewashExtraCategories: string[];
    rewashPhotos: string[];
  }[];
  customer: {
    id: string;
    fullName: string;
    phoneNumber: string | null;
    address: string | null;
  } | null;
}

export interface WarehouseOrder {
  id: string;
  orderNumber: number;
  status: string;
  orderType: string;
  isUrgent: boolean;
  /** Shoshilinch sababi — xodim nima uchun shoshilayotganini ko'radi. */
  urgentReason?: string | null;
  promisedAt?: string | null;
  deliveryScheduledAt?: string | null;
  totalAmount: string;
  itemCount: number;
  servicePriceOverrides?: { serviceId: string; unitPrice: string }[] | null;
  notes?: string | null;
  warehouseLocation?: string | null;
  storageReason?: string | null;
  storedAt?: string | null;
  expectedRetrievalAt?: string | null;
  storedByName?: string | null;
  items?: {
    id: string;
    shortId: string;
    serviceId?: string;
    itemStatus: string;
    serviceName: string;
    unitType?: string | null;
    servicePricePerUnit?: string | null;
    unitPrice?: string | null;
    quantity: number;
    area: string | null;
    width?: string | null;
    length?: string | null;
    rackNumber: string | null;
    dryingLocation?: string | null;
    intakeLocation?: string | null;
  }[];
  customer: {
    id: string;
    fullName: string;
    phoneNumber: string | null;
    address: string | null;
  } | null;
}

export interface WarehouseCounts {
  overdue: number;
  today: number;
  upcoming: number;
  total: number;
}

/** «Ish jarayoni» menyusidagi navbat badge'lari. */
export interface OpsQueueCounts {
  /**
   * Shoshilinch, hali yopilmagan buyurtmalar. Sidebar «Buyurtmalar»
   * badge'i va ro'yxatdagi tez-filtr shu songa tayanadi — ruxsatga bog'liq
   * emas, chunki buyurtmalar ro'yxati hamma rolga ochiq.
   */
  urgent: number;
  /** Jarayonda (completed/cancelled emas) — tez-filtr chipi. */
  open: number;
  /** Tezkor, hali yopilmagan — tez-filtr chipi. */
  express: number;
  /** Kechikkan (yopilmagan + muddat o'tgan) — tez-filtr chipi. */
  overdue: number;
  /** Sexga qabul kutayotgan buyurtmalar (PENDING_INTAKE). */
  intake: number;
  /** Yetkazishi rejalashtirilmagan tayyor buyurtmalar (PACKAGED). */
  ready: number;
  /** Rejalashtirilgan, lekin muddati o'tgan yetkazishlar. */
  readyOverdue: number;
  /** Omborga joylashtirish kutayotganlar (PENDING_STORAGE). */
  warehouse: number;
  /** Ombordan olib berish muddati o'tganlar. */
  warehouseOverdue: number;
}

export interface OperatorReadyCounts {
  unscheduled: number;
  scheduled: number;
  /** Sexdan berish jami (haydovchi + mijoz). */
  dispatch: number;
  /** Haydovchiga berish kutilmoqda. */
  dispatchDriver: number;
  /** Mijoz o‘zi olib ketishi kutilmoqda. */
  dispatchCustomer: number;
  urgency: WarehouseCounts;
}

export interface DriverPhaseStagesSummary {
  pool: number;
  assigned: number;
  en_route: number;
  /** Olib kelish: haydovchi buyumlarni yozgan, hali sexga topshirmagan. */
  in_van?: number;
}

export interface DriverTaskStagesSummary {
  pickup: DriverPhaseStagesSummary & { picked_up: number };
  delivery: DriverPhaseStagesSummary & { delivered: number };
}

export interface TasksSummary {
  pickupTasks: number;
  pickupDoneTasks?: number;
  deliveryTasks: number;
  queueItems: number;
  queuedItems?: number;
  washingItems?: number;
  packagingItems?: number;
  doneItems?: number;
  /** Bugun bajarilgan (washer/packager throughput). */
  doneToday?: number;
  /** Bugun yetkazilgan (driver). */
  deliveredToday?: number;
  /** Haydovchi yig'ib, kassaga hali topshirmagan naqd buyurtmalar soni. */
  pendingCashCount?: number;
  /** Haydovchi kassaga topshirishi kerak bo'lgan naqd jami. */
  pendingCashAmount?: string;
  driverStages?: DriverTaskStagesSummary;
  onSiteTasks?: number;
  onSiteStages?: {
    pool: number;
    assigned: number;
    en_route: number;
    working: number;
    done: number;
  };
}

export interface OrderActivityLog {
  id: string;
  activityType: string;
  shortId: string | null;
  fromStatus: string | null;
  toStatus: string | null;
  createdAt: string;
  performedBy?: { fullName: string } | null;
  performedByRole: string | null;
  metadata: Record<string, unknown> | null;
}

export interface OrderPayment {
  id: string;
  amount: string;
  paymentMethod: string;
  status: string;
  type?: string;
  createdAt: string;
  receiptUrl?: string | null;
  collectedBy?: { fullName: string } | null;
  confirmedBy?: { fullName: string } | null;
  confirmedAt?: string | null;
}

export interface OrderDetail {
  id: string;
  orderNumber: number;
  status: string;
  fulfillmentMode?: 'workshop' | 'on_site';
  onSiteWasherId?: string | null;
  onSiteWasher?: { id: string; fullName: string; phone?: string | null } | null;
  /** Buyurtma turi — mijozga beriladigan muddat (standart/tezkor). */
  orderType: string;
  /** Shoshilinch bayrog'i — turdan mustaqil, navbatda eng tepada. */
  isUrgent: boolean;
  urgentReason?: string | null;
  /** Va'da qo'lda kiritilganmi (avtomatik hisoblash uni bosmaydi). */
  promiseManual?: boolean;
  /** Mijozga va’da qilingan muddat. */
  promisedAt?: string | null;
  intakeReason?: 'pickup' | 'rework' | 'not_accepted' | null;
  intakeDisposition?: 'storage' | 'rewash' | 'reschedule' | null;
  /** Sexdagi joy — qabulda kiritiladi (rejimi korxona sozlamasidan). */
  intakeLocation?: string | null;
  cancelReasonCategory?: string | null;
  cancelReason?: string | null;
  cancelledFromStatus?: string | null;
  cancelledAt?: string | null;
  subtotalAmount?: string;
  totalAmount: string;
  paidAmount: string;
  waivedAmount?: string;
  waiveReason?: string | null;
  discountType?: string;
  discountPercent?: string;
  discountValue?: string;
  servicePriceOverrides?: { serviceId: string; unitPrice: string; serviceName?: string | null }[] | null;
  notes: string | null;
  driverNote?: string | null;
  onSiteNote?: string | null;
  pickupMode?: 'driver' | 'customer';
  deliveryMode?: 'driver' | 'customer';
  pickupScheduledAt: string | null;
  onSiteScheduledAt?: string | null;
  deliveryScheduledAt: string | null;
  deliveryNotes: string | null;
  createdAt: string;
  pickedUpAt?: string | null;
  deliveredAt?: string | null;
  completedAt?: string | null;
  pickupEnRouteAt?: string | null;
  deliveryEnRouteAt?: string | null;
  deliveryDriverAssignedAt?: string | null;
  customer?: {
    id: string;
    fullName: string;
    phoneNumber: string;
    debtBalance: string;
    address?: string | null;
    locationLat?: string | null;
    locationLng?: string | null;
  };
  operator?: { fullName: string };
  driverId?: string | null;
  driver?: { fullName: string };
  deliveryDriverId?: string | null;
  deliveryDriver?: { fullName: string };
  items: OrderItem[];
  payments?: OrderPayment[];
  activityLogs?: OrderActivityLog[];
  subOrders?: { id: string; orderNumber: number }[];
}

export interface OrderFormService {
  id: string;
  name: string;
  unitType: 'sq_meter' | 'piece' | 'kg';
  pricePerUnit: string;
}

export interface OrderFormOption {
  id: string;
  fullName: string;
  phoneNumber?: string;
  phone?: string;
}

export interface OrderFormData {
  customers: OrderFormOption[];
  services: OrderFormService[];
  drivers: OrderFormOption[];
  washers: OrderFormOption[];
  packagers: OrderFormOption[];
  onSiteWashers: OrderFormOption[];
  /**
   * Va'da qoidasi — qabul formasi turdan chiqadigan sanani KO'RSATADI
   * (operator uni qo'lda kiritmaydi). Faqat operator/admin uchun keladi.
   */
  promiseRules?: PromiseRules;
}

/**
 * Qabulda qo'shiladigan ortiqcha buyum qatori.
 *
 * `PickupLinePayload` dan ATAYLAB tor: narx yo'q — u tijorat qarori va
 * server katalogdan oladi.
 */
export interface IntakeExtraLinePayload {
  serviceId: string;
  quantity: number;
  width?: number;
  length?: number;
}

export interface PickupLinePayload {
  serviceId: string;
  quantity: number;
  width?: number;
  length?: number;
  unitPrice?: number;
  /** Joyida: shu qator buyumlari asosiy yuvuvchisi */
  leadWasherId?: string;
  /** Joyida: shu qator yordamchilari */
  additionalWasherIds?: string[];
  shares?: { workerId: string; percent: number }[];
}

export interface AssignDeliveryPayload {
  deliveryDriverId?: string;
  deliveryScheduledAt?: string;
  deliveryNotes?: string;
}

/** Faqat frontend toast uchun — API ga yuborilmaydi. */
export type AssignDeliveryMutationInput = AssignDeliveryPayload & {
  toastIntent?: 'schedule' | 'update';
};
