import type { PaidWork } from '@/lib/order-pricing';
import type { AddonPricing } from '@/modules/services/utils/addon-pricing';
import type { OrderServiceAddon, ServiceAddon } from '@/modules/services/utils/service-addons';
import type { OrderPromotionView } from '@/modules/promotions';
import type { TimeWindowDraft, TimeWindowKind } from '../utils/time-window';
import type { PromiseRules } from '../utils/promise-preview';
import type { ExpectedItem } from '../utils/expected-items';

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
  /** Muddat keyinga ko'chirilgan bo'lsa — birinchisi. */
  originalPromisedAt?: string | null;
  /** Buyurtma tayyor (qadoqlangan) bo'lgan payt — tayyor bo'lish muddati shu bilan o'lchanadi. */
  readyAt?: string | null;
  /** Rejalashtirilgan yetkazish — tayyor buyurtmada muddat shundan. */
  deliveryScheduledAt?: string | null;
  deliveryWindowEnd?: string | null;
  deliveryWindowKind?: TimeWindowKind | null;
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

/**
 * CHIQIB KETGAN buyumning izohi. Backend uni faqat `lost`/`cancelled`
 * buyumda yuboradi (`terminalItemFields`), `resolveTerminalItem` esa
 * shundan «kelmadi / yo'qolgan / bekor qilingan» degan javobni chiqaradi.
 *
 * Uchta maydon HAR BIR ro'yxatga kerak: ilgari javobda faqat `itemStatus`
 * bo'lgani uchun ekranda «nima bo'ldi?» degan savol javobsiz qolardi.
 */
export interface TerminalItemFields {
  /** Yo'qolishdan OLDINGI bosqich — «qayerda yo'qoldi» degan javob. */
  lostFromStatus?: string | null;
  lostReason?: string | null;
  cancelReason?: string | null;
}

export interface OrderItem extends TerminalItemFields {
  id: string;
  /** Buyumning o'z qo'shimcha ishlari; NULL — buyurtma kelishuviga ergashadi. */
  addons?: OrderServiceAddon[] | null;
  shortId: string;
  itemStatus: string;
  area: string | null;
  quantity?: number;
  width?: string | null;
  length?: string | null;
  rackNumber?: string | null;
  intakeAreaName?: string | null;
  dryingAreaName?: string | null;
  rackAreaName?: string | null;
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
  service?: {
    name: string;
    unitType?: string;
    pricePerUnit?: string;
    /** Joyida yuvish narxi — `catalogUnitPrice` buyurtma rejimi bo'yicha tanlaydi. */
    onSitePricePerUnit?: string | null;
    /** Tezkor (sexda) narxi — `catalogUnitPrice` buyurtma turi bo'yicha tanlaydi. */
    expressPricePerUnit?: string | null;
  };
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
  /** «Qurigan bo'lishi mumkin» vaqti va yuvishdan keyingi ishlar soni — vaqtlar bo'limi uchun. */
  dryReadyAt?: string | null;
  afterWorkCount?: number;
  packagedAt?: string | null;
  queuedAt?: string | null;
  washingStartedAt?: string | null;
  packagingStartedAt?: string | null;
}

export interface DriverTaskItem extends TerminalItemFields {
  id: string;
  /** Buyumning o'z qo'shimcha ishlari; NULL — kelishuvga ergashadi. */
  addons?: OrderServiceAddon[] | null;
  /** O'z qo'shimcha ishi bor buyumda kelishilgan narxga tuzatish (server `itemAddonShift`). */
  addonShift?: number | null;
  /** Pullik qo'shimcha ishlar — narx tarkibi uchun (server `itemAddonsOf`). */
  works?: PaidWork[];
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
  intakeAreaName?: string | null;
  dryingAreaName?: string | null;
  rackAreaName?: string | null;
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
  /** Buyurtma tayyor bo'lgan payt — tayyor bo'lish muddati bajarilgan. */
  readyAt?: string | null;
  /**
   * Haydovchi sexga qaytardi, sex hali TASDIQLAMADI. Gilam mashinada
   * bo'lishi mumkin, shuning uchun vazifa haydovchida turadi va u bekor
   * qila oladi.
   */
  returnHandedAt?: string | null;
  /** Haydovchi shu bosqichda «Yetib keldim» bosgan payt (eski serverda yo'q). */
  arrivedAt?: string | null;
  phase: 'pickup' | 'delivery' | 'pickup-done';
  /** Kelishilgan qo'shimcha xizmatlar — narxi birlik narxi ichida. Eski serverda yo'q. */
  serviceAddons?: OrderServiceAddon[] | null;
  /** `false` — operator qo'shimcha ishni so'ramagan; eski serverda yo'q. */
  addonsAgreed?: boolean;
  notes: string | null;
  /** Mijoz telefonda aytgani, taxmin (`expected-items.ts`). */
  expectedItems?: ExpectedItem[] | null;
  driverNote?: string | null;
  onSiteNote?: string | null;
  driverId: string | null;
  deliveryDriverId: string | null;
  isAssignedToMe: boolean;
  itemCount: number;
  createdAt?: string;
  updatedAt?: string;
  pickupScheduledAt?: string | null;
  pickupWindowEnd?: string | null;
  pickupWindowKind?: TimeWindowKind | null;
  onSiteScheduledAt?: string | null;
  deliveryScheduledAt?: string | null;
  deliveryWindowEnd?: string | null;
  deliveryWindowKind?: TimeWindowKind | null;
  deliveryNotes?: string | null;
  /** Sexdan berib yuborilgan vaqt — bo‘sh bo‘lsa «Yo‘lga chiqdim» yopiq. */
  workshopReleasedAt?: string | null;
  /** Sex berib yubordi (dual). */
  workshopDispatchStaffAt?: string | null;
  /** Haydovchi qabul qildi (dual). */
  workshopDispatchDriverAt?: string | null;
  /** Yetkazish reysidagi manzil tartibi (1 = birinchi). */
  deliveryStopRank?: number | null;
  /** Olib kelish reysidagi tartib («Menda», 1 = birinchi). */
  pickupStopRank?: number | null;
  /** Kim bergan: dispetcher / tizim / haydovchi o'zi (`dispatch-rules.ts`). */
  assignSource?: 'manual' | 'auto' | 'claim' | null;
  totalAmount?: string;
  paidAmount?: string;
  subtotalAmount?: string;
  /** Qo'shimcha ishlar hisobi (buyurtmaga muzlatilgan) va ishlar puli. */
  addonPricing?: AddonPricing | null;
  addonsAmount?: string;
  discountType?: string;
  discountPercent?: string | null;
  discountValue?: string | null;
  servicePriceOverrides?: { serviceId: string; unitPrice: string }[] | null;
  /** Kechirilgan (waiver) summa — haqiqiy mijoz qarzini hisoblashda ayriladi. */
  waivedAmount?: string;
  /** Mijoz bonusidan to'langan qism — `totalAmount` dan allaqachon ayrilgan. */
  bonusAmount?: string;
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
    /** Kartaga o'tkazmada — qaysi karta. */
    placeId?: string | null;
  } | null;
  /** Onlayn Click avans havolasi — hali to‘lanmagan (hisobga kirmaydi). */
  pendingOnlineAdvance?: {
    id: string;
    amount: string;
    /** my.click.uz havolasi — QR/nusxa uchun. */
    paymentUrl?: string | null;
    /** Havola ochilgan vaqt — muddat hisobi uchun. */
    createdAt?: string | null;
    /** Mijoz hozir Click orqali to'layapti (Prepare o'tgan). */
    inProgress?: boolean;
    /** Havolani mijozning o'zi botdan ochgan. */
    byCustomer?: boolean;
  } | null;
  /** Yakuniy (yetkazish/yopish) Click havolasi — hali to‘lanmagan. */
  pendingOnlinePayment?: {
    id: string;
    amount: string;
    paymentUrl?: string | null;
    createdAt?: string | null;
    /** Mijoz hozir Click orqali to'layapti (Prepare o'tgan). */
    inProgress?: boolean;
    /** Havolani mijozning o'zi botdan ochgan. */
    byCustomer?: boolean;
  } | null;
  /** Buyurtmaga umuman avans olinganmi (tasdiqlangan yoki qo‘lda kutilayotgan). */
  hasAdvance?: boolean;
  /** Olingan avanslarning umumiy summasi. */
  advanceTotal?: string;
  /** paidAmount ichidagi naqd (0 bo‘lmasa kartada alohida). */
  paidCashAmount?: string;
  /** paidAmount ichidagi Click (0 bo‘lmasa kartada alohida). */
  paidClickAmount?: string;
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
    addressDetails?: string | null;
    locationLat?: string | null;
    locationLng?: string | null;
    /** Nuqta manbasi (`modules/customers/pin-source.ts`). */
    locationSource?: string | null;
    /** Nuqta qidiruvdan olingan — taxminiy (ko'cha/mahalla o'rtasi). */
    locationApprox?: boolean;
    /** Shu buyurtma manzili kartadan farq qiladi — pin buyurtmaga yoziladi. */
    serviceAddressOverride?: boolean;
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
  /** Qo'shimcha ishlar hisobi (buyurtmaga muzlatilgan) va ishlar puli. */
  addonPricing?: AddonPricing | null;
  addonsAmount?: string;
  discountType?: string;
  discountPercent?: string | null;
  discountValue?: string | null;
}

/** Kartadagi yo'l qatorining bosqichi (`itemPathOf`). `name` — qo'shimcha ish nomi. */
export type ItemPathStep = {
  kind: 'wash' | 'dry' | 'work' | 'pack';
  name: string | null;
  state: 'done' | 'now' | 'next';
};

/** Hozirgi ish tugagach keladigan ish. `mine` — shu odam davom ettira oladi. */
export type NextJob = {
  kind: 'work' | 'pack';
  workId: string | null;
  name: string | null;
  mine: boolean;
};

/** Qachongacha boshlash kerak (server `startView`). */
export type StartGroup = 'urgent' | 'overdue' | 'today' | 'later';
export type ItemStart = {
  group: StartGroup;
  deadlineAt: string | null;
  /** Faqat ishonchli bo'lsa: aks holda «bugun» deyiladi, soat emas. */
  startBy: string | null;
  /** Shu vaqt o'tib ketgan. */
  passed: boolean;
  /** Tayyor bo'lish muddatining o'zi o'tgan (shoshilinchda ham). */
  late: boolean;
  dryingMinutes: number | null;
};

export interface QueueItem {
  /** Faqat kutayotgan buyumda (yuvish va qadoqlash navbati). */
  start?: ItemStart;
  id: string;
  /** O'z qo'shimcha ishi bor buyumda kelishilgan narxga tuzatish (server `itemAddonShift`). */
  addonShift?: number | null;
  /** Pullik qo'shimcha ishlar — narx tarkibi uchun (server `itemAddonsOf`). */
  works?: PaidWork[];
  shortId: string;
  itemStatus: string;
  /** Yuvish bo'limi nomi; `null` — bo'limsiz. */
  washLineName?: string | null;
  /** Buyum nomi turi bilan («Ko‘rpa (2 kishilik)») va rasmi. */
  itemName?: string;
  itemKind?: string | null;
  /** Bosqichda haddan ortiq turib qolgan (server `itemDelay`). */
  isStuck?: boolean;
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
  intakeAreaName?: string | null;
  dryingAreaName?: string | null;
  rackAreaName?: string | null;
  /**
   * Shu buyurtmaning BOSHQA buyumlari turgan javonlar (joy → nechta
   * buyum). Katta buyurtma bir javonga sig'maydi, shuning uchun ro'yxat
   * to'liq beriladi — aks holda buyurtmaning yarmi qayerdaligi
   * ko'rinmay qolardi.
   */
  /** `areaId` — qaysi javonda (bo'lim bir nechta javon ishlatsa kod takrorlanadi). */
  orderRacks?: Array<{ code: string; itemCount: number; areaId?: string }>;
  /**
   * Keyingi buyumga TAKLIF — buyurtmaning OXIRGI qo'yilgan javoni.
   * Majburiy emas: joy to'lib qolgan bo'lishi mumkin.
   */
  orderRackNumber?: string | null;
  orderRackNumberAreaId?: string | null;
  dryingLocation?: string | null;
  /** Shu buyurtmaning boshqa buyumlari quriyotgan joylar (joy → nechta). */
  orderDryingSlots?: Array<{ code: string; itemCount: number; areaId?: string }>;
  /**
   * Buyum bo‘limining joy hududi (quritish / javon): rejimi va sxemasi
   * o‘shaniki. `null` — bo‘limda bu bosqichda joy so‘ralmaydi; yo‘q — eski
   * javob, korxona sozlamasi amal qiladi.
   */
  dryingArea?: PlaceAreaRef | null;
  rackArea?: PlaceAreaRef | null;
  /**
   * Bo'limning shu bosqichdagi HAMMA joyi, taklif tartibida (o'chirib
   * qo'yilgani yo'q). Bo'sh — joy so'ralmaydi; yo'q — eski javob.
   */
  dryingAreas?: PlaceAreaRef[];
  rackAreas?: PlaceAreaRef[];
  /** Buyum hozir turgan joy hududi (`default` — «Umumiy»). */
  dryingAreaId?: string;
  rackAreaId?: string;
  /**
   * Yuvilgan payt va «qurigan bo'lishi mumkin» vaqti (buyum turidan, yuvishda
   * muzlatilgan). `null` — quritish kutilmaydi. Taqiq emas — kartada ko'rinadi.
   */
  washedAt?: string | null;
  dryReadyAt?: string | null;
  /** Yuvish navbatida: turi odatda qancha quriydi (bo'sh — quritilmaydi). */
  dryingMinutes?: number | null;
  /** Shu buyumning yo'li (ishlangan tarix yozuvida yo'q). */
  path?: ItemPathStep[];
  /** Yuvilayotgan buyumda: tugagach qaysi ish va uni shu odam qila oladimi. */
  nextJob?: NextJob | null;
  /** Yuvish navbatida: yuvishdan keyingi ish («Dazmol»); `null` — qadoqlash. */
  nextWorkName?: string | null;
  /** Quritish joyi taklifi — buyurtmaning OXIRGI qo'yilgan joyi. */
  orderDryingLocation?: string | null;
  orderDryingLocationAreaId?: string | null;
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
  /**
   * Shu buyurtmadagi tirik buyumlar progressi — sex kartasida
   * «2/5 yuvildi» / «3/5 qadoqlandi» deb ko'rsatiladi. Bitta buyumli
   * buyurtmada UI yashiradi (shovqin).
   */
  orderItemProgress?: {
    total: number;
    washing: number;
    washed: number;
    packaging: number;
    packaged: number;
  };
}

export interface WasherShare {
  workerId: string;
  workerName: string;
  avatarUrl?: string | null;
  share: string;
  isLead?: boolean;
}

/** Buyumning bitta yuvish/qadoqlash urinishi (ish jurnali yozuvi). */
export interface ItemWorkLogEntry {
  role: 'washer' | 'packager';
  workerName: string;
  avatarUrl?: string | null;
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
/** Buyum turgan joyni aniqlash uchun buyurtma maydonlari. */
export interface ItemWhereaboutsOrder {
  fulfillmentMode: 'workshop' | 'on_site';
  pickupMode: 'driver' | 'customer' | null;
  deliveryMode: 'driver' | 'customer' | null;
  pickupInVanAt: string | null;
  pickedUpAt: string | null;
  workshopReleasedAt: string | null;
  storedAt: string | null;
  warehouseLocation: string | null;
  deliveredAt: string | null;
  completedAt: string | null;
  returnHandedAt: string | null;
  driverName: string | null;
  deliveryDriverName: string | null;
  onSiteWasherName: string | null;
}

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
  itemName?: string | null;
  unitType: string | null;
  catalogUnitPrice: string | null;
  quantity: number;
  area: string | null;
  width: string | null;
  length: string | null;
  unitPrice: string | null;
  rackNumber: string | null;
  intakeAreaName?: string | null;
  dryingAreaName?: string | null;
  rackAreaName?: string | null;
  dryingLocation?: string | null;
  /** Buyurtmaning sexdagi joyi. */
  intakeLocation?: string | null;
  /** «Buyum hozir qayerda» uchun buyurtma maydonlari (`item-whereabouts.ts`). */
  whereabouts?: ItemWhereaboutsOrder | null;
  /** Yo'qolgan buyum tafsilotlari (`itemStatus === 'lost'` bo'lganda). */
  lostReason?: string | null;
  lostFromStatus?: string | null;
  lostAt?: string | null;
  /** Bekor qilingan buyumning sababi (`itemStatus === 'cancelled'`). */
  cancelReason?: string | null;
  /**
   * Yo'qotish bo'yicha MOLIYAVIY yechim. `null` — buyum yo'qolmagan.
   * Tovon va jarima ataylab avtomatik emas: summa mijoz bilan kelishiladi,
   * aybdor esa darrov ma'lum bo'lmaydi. Shuning uchun bu yerda faqat
   * HOLAT ko'rsatiladi, majburlanmaydi.
   */
  lossResolution?: {
    /** Yo'qotish ishi ID — `/losses/:id` ga o'tish uchun. */
    caseId?: string;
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
  dryReadyAt?: string | null;
  afterWorkCount?: number;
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
  /** Buyurtma tayyor bo'lgan payt — tayyor bo'lish muddati bajarilgan. */
  readyAt?: string | null;
  totalAmount: string;
  subtotalAmount?: string;
  /** Qo'shimcha ishlar hisobi (buyurtmaga muzlatilgan) va ishlar puli. */
  addonPricing?: AddonPricing | null;
  addonsAmount?: string;
  discountType?: string;
  discountPercent?: string | null;
  discountValue?: string | null;
  paidAmount?: string;
  waivedAmount?: string;
  hasAdvance?: boolean;
  advanceTotal?: string;
  paidCashAmount?: string;
  paidClickAmount?: string;
  pendingOnlinePayment?: {
    id: string;
    amount: string;
    paymentUrl?: string | null;
    createdAt?: string | null;
    /** Mijoz hozir Click orqali to'layapti (Prepare o'tgan). */
    inProgress?: boolean;
    /** Havolani mijozning o'zi botdan ochgan. */
    byCustomer?: boolean;
  } | null;
  itemCount: number;
  servicePriceOverrides?: { serviceId: string; unitPrice: string }[] | null;
  notes?: string | null;
  deliveryScheduledAt?: string | null;
  deliveryWindowEnd?: string | null;
  deliveryWindowKind?: TimeWindowKind | null;
  deliveryNotes?: string | null;
  deliveryMode?: 'driver' | 'customer';
  deliveryDriverId?: string | null;
  deliveryDriverName?: string | null;
  /**
   * Ombordagi javon raqami — buyum SHU YERDA turibdi.
   * Sexdan berilguncha tozalanmaydi: buyumni javondan olib keladigan
   * odamga joy kerak. Bo'sh bo'lsa buyurtma ombordan chiqmayapti.
   */
  warehouseLocation?: string | null;
  /**
   * Omborga qo'yilgan vaqt — ombordaligining ASOSIY belgisi (joy maydoni
   * sozlamada o'chirilgan bo'lsa joy bo'sh keladi).
   */
  storedAt?: string | null;
  /** Ombordan olib berish uchun kelishilgan sana. */
  expectedRetrievalAt?: string | null;
  workshopReleasedAt?: string | null;
  workshopDispatchStaffAt?: string | null;
  workshopDispatchDriverAt?: string | null;
  items?: (TerminalItemFields & {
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
    intakeAreaName?: string | null;
    dryingAreaName?: string | null;
    rackAreaName?: string | null;
    dryingLocation?: string | null;
    intakeLocation?: string | null;
  })[];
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
  /** Mijozga chiqib qaytganlar: `rework` + `returned`. */
  cameBack: number;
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
  /** Buyurtma tayyor bo'lgan payt — tayyor bo'lish muddati bajarilgan. */
  readyAt?: string | null;
  /** Mijoz kutilayotganda 'customer'; haydovchi keltirganda odatda 'driver'. */
  pickupMode?: 'driver' | 'customer' | null;
  deliveryMode?: 'driver' | 'customer' | null;
  intakeReason: 'pickup' | 'rework' | 'not_accepted' | null;
  intakeDisposition: 'storage' | 'rewash' | 'reschedule' | null;
  /**
   * Buyum sexdan chiqqanda OMBORNING qaysi joyidan olingan edi.
   * To'lgan bo'lsa — u ombordan chiqqan, ya'ni odatda omborga qaytadi va
   * qabulda o'sha joy taklif qilinadi.
   */
  previousWarehouseLocation?: string | null;
  /** Haydovchi qaytardi, qabul hali tasdiqlanmagan. */
  returnHandedAt?: string | null;
  itemCount: number;
  servicePriceOverrides?: { serviceId: string; unitPrice: string }[] | null;
  totalAmount?: string | null;
  paidAmount?: string | null;
  waivedAmount?: string | null;
  hasAdvance?: boolean;
  advanceTotal?: string;
  paidCashAmount?: string;
  paidClickAmount?: string;
  pendingAdvance?: {
    id: string;
    amount: string;
    paymentMethod: string;
    receiptUrl?: string | null;
    /** Kartaga o'tkazmada — qaysi karta. */
    placeId?: string | null;
  } | null;
  pendingOnlineAdvance?: {
    id: string;
    amount: string;
    paymentUrl?: string | null;
    createdAt?: string | null;
    /** Mijoz hozir Click orqali to'layapti (Prepare o'tgan). */
    inProgress?: boolean;
    /** Havolani mijozning o'zi botdan ochgan. */
    byCustomer?: boolean;
  } | null;
  pendingOnlinePayment?: {
    id: string;
    amount: string;
    paymentUrl?: string | null;
    createdAt?: string | null;
    /** Mijoz hozir Click orqali to'layapti (Prepare o'tgan). */
    inProgress?: boolean;
    /** Havolani mijozning o'zi botdan ochgan. */
    byCustomer?: boolean;
  } | null;
  discountType?: string | null;
  addonPricing?: AddonPricing | null;
  addonsAmount?: string;
  discountPercent?: string | null;
  discountValue?: string | null;
  /** Mijoz telefonda aytgani, taxmin (`expected-items.ts`). */
  expectedItems?: ExpectedItem[] | null;
  notes?: string | null;
  storageReason?: string | null;
  expectedRetrievalAt?: string | null;
  createdAt?: string | null;
  driverName?: string | null;
  /** Kelishilgan qo'shimcha ishlar (har doim bajariladiganlari bilan). */
  serviceAddons?: OrderServiceAddon[] | null;
  /** `false` — operator qo'shimcha ishni so'ramagan; eski serverda yo'q. */
  addonsAgreed?: boolean;
  items?: (TerminalItemFields & {
    id: string;
    shortId: string;
    serviceId?: string;
    itemStatus: string;
    serviceName: string;
    /** Buyumning o'z ishlari; NULL — kelishuvga ergashadi. */
    addons?: OrderServiceAddon[] | null;
    /** Bo‘lim (xizmatidan); bo‘limsiz — null. */
    washLineId?: string | null;
    washLineName?: string | null;
    /** Qabul hududi: `null` — joy so‘ralmaydi; yo‘q — eski javob. */
    intakeArea?: PlaceAreaRef | null;
    unitType?: string | null;
    servicePricePerUnit?: string | null;
    unitPrice?: string | null;
    quantity: number;
    area: string | null;
    width: string | null;
    length: string | null;
    isRewash: boolean;
    /** Oldingi qadoqlash javoni — qaytganda «oldingi joyga?» taklifi. */
    rackNumber?: string | null;
    intakeAreaName?: string | null;
    dryingAreaName?: string | null;
    rackAreaName?: string | null;
    defectNote: string | null;
    defectPhotos: string[];
    rewashReason: string | null;
    rewashCategory: string | null;
    rewashExtraCategories: string[];
    rewashPhotos: string[];
  })[];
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
  /** Buyurtma tayyor bo'lgan payt — tayyor bo'lish muddati bajarilgan. */
  readyAt?: string | null;
  /** Mijoz bilan kelishilgan yetkazish vaqti — taxminiy sanadan ustun. */
  deliveryScheduledAt?: string | null;
  deliveryWindowEnd?: string | null;
  deliveryWindowKind?: TimeWindowKind | null;
  /** Yaratishda yoki oldin tanlangan yetkazish haydovchisi — rejalashtirishda taklif. */
  deliveryDriverId?: string | null;
  deliveryDriverName?: string | null;
  totalAmount: string;
  itemCount: number;
  servicePriceOverrides?: { serviceId: string; unitPrice: string }[] | null;
  notes?: string | null;
  /**
   * Buyum ombordan chiqib qaytgan bo'lsa — oldingi joyi. Joylashtirishda
   * taklif qilinadi («oldingi joyga qaytaramizmi?»).
   */
  previousWarehouseLocation?: string | null;
  warehouseLocation?: string | null;
  storageReason?: string | null;
  storedAt?: string | null;
  expectedRetrievalAt?: string | null;
  storedByName?: string | null;
  items?: (TerminalItemFields & {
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
    intakeAreaName?: string | null;
    dryingAreaName?: string | null;
    rackAreaName?: string | null;
    dryingLocation?: string | null;
    intakeLocation?: string | null;
  })[];
  customer: {
    id: string;
    fullName: string;
    phoneNumber: string | null;
    address: string | null;
  } | null;
}

export interface WarehouseCounts {
  /** Olib berish muddati bo'yicha — tanlangan BO'LIM ichida. */
  overdue: number;
  today: number;
  upcoming: number;
  total: number;
  /**
   * Bo'lim sonlari — holat filtridan MUSTAQIL. Ombor sahifasida ikki xil
   * ish bor: «omborga qo'yish» (bajariladigan navbat) va «omborda»
   * (turgan zaxira); ularning sonlari bir-birini o'zgartirmasligi kerak.
   */
  pendingStorage: number;
  inStorage: number;
}

/** Sex joylari bo‘limlari — ombor «Omborda» jufti. */
export type WorkshopLocationSection =
  | 'drying'
  | 'packaging_rack'
  | 'intake';

/** Bosqichning bitta joy hududi va undagi buyumlar soni (`default` — «Umumiy»). */
export interface WorkshopLocationArea {
  id: string;
  name: string;
  active: boolean;
  itemCount: number;
}

export interface WorkshopLocationCounts {
  drying: number;
  packagingRack: number;
  intake: number;
  areas: {
    drying: WorkshopLocationArea[];
    packagingRack: WorkshopLocationArea[];
    intake: WorkshopLocationArea[];
  };
}

/** Sex joylaridagi bitta buyum (zaxira kartasi). */
export interface WorkshopLocationItem {
  id: string;
  shortId: string;
  itemStatus: string;
  orderNumber: number;
  orderId: string;
  orderType?: string | null;
  orderIsUrgent?: boolean;
  orderUrgentReason?: string | null;
  orderPromisedAt?: string | null;
  customerFullName: string;
  customerPhone?: string | null;
  serviceName: string;
  serviceId: string;
  unitType: string | null;
  quantity: number;
  area: string | null;
  width: string | null;
  length: string | null;
  rackNumber: string | null;
  intakeAreaName?: string | null;
  dryingAreaName?: string | null;
  rackAreaName?: string | null;
  dryingLocation: string | null;
  intakeLocation: string | null;
  /** Joriy bo‘limdagi joy kodi. */
  slotCode: string | null;
  isRewash?: boolean;
  createdAt?: string;
  washedAt?: string | null;
  /** Quritish eslatmasi — washedAt + tur vaqti; taqiq emas. */
  dryReadyAt?: string | null;
  packagedAt?: string | null;
}

/** «Ish jarayoni» menyusidagi navbat badge'lari. */
/**
 * Buyurtmalar ro'yxati ustidagi chiplar uchun sonlar — uch o'q bo'yicha
 * (bosqich → tur → diqqat). Har son o'zidan YUQORIDAGI o'qlarni hisobga
 * oladi, shuning uchun chipdagi raqam bosilgandan keyingi ro'yxat uzunligi
 * bilan bir xil bo'ladi.
 */
export interface OrderViewCounts {
  /** Jarayonda (yopilmagan). */
  open: number;
  /** Yopilgan (completed/cancelled) — arxiv. */
  closed: number;
  /** Joriy bosqichdagi sex buyurtmalari. */
  workshop: number;
  /** Joriy bosqichdagi joyida yuvish buyurtmalari. */
  onSite: number;
  /** Joriy bosqich va turdagi: muddati o'tgan. */
  overdue: number;
  /** Joriy bosqich va turdagi: muddati bugun. */
  today: number;
  /** Joriy bosqich va turdagi: shoshilinch. */
  urgent: number;
  /** Joriy bosqich va turdagi: tezkor. */
  express: number;
}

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
  /** Sexga qabul kutayotgan buyurtmalar (PENDING_INTAKE), qaytganlarsiz. */
  intake: number;
  /** Yetkazishdan qaytgan, qabul kutayotganlar. Ruxsatsizda kelmaydi. */
  returned?: number;
  /** Mijoz topilmagan, hal qilinmagan olib kelishlar. */
  failedVisits?: number;
  /** Yetkazishi rejalashtirilmagan tayyor buyurtmalar (PACKAGED). */
  ready: number;
  /** Rejalashtirilgan, lekin muddati o'tgan yetkazishlar. */
  readyOverdue: number;
  /** Omborga joylashtirish kutayotganlar (PENDING_STORAGE). */
  warehouse: number;
  /** Ombordan olib berish muddati o'tganlar. */
  warehouseOverdue: number;
  /**
   * Yopilmagan yo'qotish ishlari. Ruxsati bo'lmagan xodimda kelmaydi —
   * shuning uchun ixtiyoriy.
   */
  losses?: number;
  /** Tergov muddati o'tgan ishlar — badge'ni qizil qiladi. */
  lossesOverdue?: number;
}

/** «Siz ochgan buyurtmalar»: nega e'tibor kerak (`GET /orders/my-attention`). */
export type OwnOrderKind = 'late' | 'delivery' | 'pickup' | 'visit' | 'complaint' | 'unscheduled';
export type OwnOrder = {
  id: string;
  orderNumber: number;
  kind: OwnOrderKind;
  status: string;
  dueAt: string | null;
  customerName: string | null;
  customerPhone: string | null;
  rating: number | null;
  reason: string | null;
  complaint: boolean;
  unscheduled: boolean;
};
export type OwnOrders = {
  total: number;
  items: OwnOrder[];
  counts: { open: number; late: number; unscheduled: number; complaint: number };
};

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
  /**
   * Mashinada. Olib kelishda — buyumlar yozilgan, hali sexga
   * topshirilmagan; yetkazishda — sexdan olingan, hali yo'lga chiqilmagan.
   */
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
  /** Qadoqlash: joy/vaqt bilan quriyotganlar (`stage=drying`). */
  dryingItems?: number;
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
  /** Boshqa haydovchilardagi bugungi buyurtmalar soni (faqat son). */
  otherDriversToday?: number;
  /**
   * Haydovchi hozir yo'lda turgan manzil (bir vaqtda bitta). Boshqa kartada
   * «Yo'ldaman» o'rniga «Avval #N ni …» ko'rsatiladi.
   */
  activeStop?: {
    orderId: string;
    orderNumber: number;
    leg: 'pickup' | 'delivery';
    /** Mijoz nuqtasi — bir joydagi ikkinchi ish to'silmasin (`sameSpot`). */
    lat?: number | null;
    lng?: number | null;
  } | null;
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
  /** Mijoz bonusidan to'langan qism — `totalAmount` dan allaqachon ayrilgan. */
  bonusAmount?: string;
  /** Bog'langan aksiya (promokod / kanal bonusi); yo'q bo'lsa null. */
  promotion?: OrderPromotionView | null;
  /**
   * Qolgan nomzodlar (kod + kanal bonusi bo'lsa): kattasi `promotion`da,
   * bu yerdagisi sababi bilan («boshqasi kattaroq»).
   */
  otherPromotions?: OrderPromotionView[];
  orderNumber: number;
  /** Buyurtma «Murojaatlar» dan ochilgan bo'lsa — manba belgisi. */
  fromOrderRequest?: { id: string; createdAt: string; source?: string } | null;
  /** Mijozning botdagi bahosi (1–5) va izohi — buyurtma yopilgach. */
  customerRating?: number | null;
  customerRatingComment?: string | null;
  customerRatedAt?: string | null;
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
  /** Muddat keyinga ko'chirilgan bo'lsa — birinchisi. */
  originalPromisedAt?: string | null;
  /** Buyurtma tayyor (qadoqlangan) bo'lgan payt. */
  readyAt?: string | null;
  intakeReason?: 'pickup' | 'rework' | 'not_accepted' | null;
  intakeDisposition?: 'storage' | 'rewash' | 'reschedule' | null;
  /** Sexdagi joy — qabulda kiritiladi (rejimi korxona sozlamasidan). */
  intakeLocation?: string | null;
  /**
   * Ombordagi javon raqami — buyum SHU YERDA turibdi. Sexdan
   * berilguncha tozalanmaydi: uni javondan olib keladigan odamga joy kerak.
   */
  warehouseLocation?: string | null;
  /**
   * Omborga jismonan qo'yilgan vaqt — buyum ombordaligining ASOSIY
   * belgisi. Joy maydoni sozlamada o'chirilgan korxonada `warehouseLocation`
   * bo'sh bo'ladi-yu, gilam baribir javonda turadi.
   */
  storedAt?: string | null;
  /** Omborga qo'yish sababi (mijoz ta'mir qilyapti va h.k.). */
  storageReason?: string | null;
  /** Omborga qo'yishda kiritilgan TAXMINIY olib berish sanasi. */
  expectedRetrievalAt?: string | null;
  /** Sexdan berib yuborilgan vaqt — buyum javondan aynan o'shanda olinadi. */
  workshopReleasedAt?: string | null;
  cancelReasonCategory?: string | null;
  cancelReason?: string | null;
  cancelledFromStatus?: string | null;
  cancelledAt?: string | null;
  subtotalAmount?: string;
  /** Qo'shimcha ishlar hisobi (buyurtmaga muzlatilgan) va ishlar puli. */
  addonPricing?: AddonPricing | null;
  addonsAmount?: string;
  totalAmount: string;
  paidAmount: string;
  waivedAmount?: string;
  waiveReason?: string | null;
  pendingOnlineAdvance?: {
    id: string;
    amount: string;
    paymentUrl?: string | null;
    createdAt?: string | null;
    /** Mijoz hozir Click orqali to'layapti (Prepare o'tgan). */
    inProgress?: boolean;
    /** Havolani mijozning o'zi botdan ochgan. */
    byCustomer?: boolean;
  } | null;
  pendingOnlinePayment?: {
    id: string;
    amount: string;
    paymentUrl?: string | null;
    createdAt?: string | null;
    /** Mijoz hozir Click orqali to'layapti (Prepare o'tgan). */
    inProgress?: boolean;
    /** Havolani mijozning o'zi botdan ochgan. */
    byCustomer?: boolean;
  } | null;
  discountType?: string;
  discountPercent?: string;
  discountValue?: string;
  /** HOZIR amaldagi kelishilgan narxlar (qoidadan server chiqaradi). */
  servicePriceOverrides?: { serviceId: string; unitPrice: string; serviceName?: string | null }[] | null;
  /**
   * Operator kelishgan QOIDALAR — shartli bo'lishi mumkin («50 m² dan»).
   * Tahrir formasi va «kelishilgan shartlar» ko'rinishi shuni o'qiydi.
   */
  servicePriceRules?: {
    serviceId: string;
    unitPrice: string;
    minQuantity?: string | null;
    serviceName?: string | null;
  }[] | null;
  /** Kelishilgan qo'shimcha xizmatlar — narxi birlik narxi ichida. Eski serverda yo'q. */
  serviceAddons?: OrderServiceAddon[] | null;
  notes: string | null;
  /** Mijoz telefonda aytgani, taxmin (`expected-items.ts`). */
  expectedItems?: ExpectedItem[] | null;
  driverNote?: string | null;
  onSiteNote?: string | null;
  pickupMode?: 'driver' | 'customer';
  deliveryMode?: 'driver' | 'customer';
  pickupScheduledAt: string | null;
  pickupWindowEnd: string | null;
  pickupWindowKind: TimeWindowKind | null;
  onSiteScheduledAt?: string | null;
  deliveryScheduledAt: string | null;
  deliveryWindowEnd: string | null;
  deliveryWindowKind: TimeWindowKind | null;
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
    locationSource?: string | null;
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
  /** Joyida yuvish narxi; `null` = sex narxi. `catalogForFulfillment` tanlaydi. */
  onSitePricePerUnit?: string | null;
  /** Tezkor (sexda) narxi; `null` = standart narx. `catalogForFulfillment` tanlaydi. */
  expressPricePerUnit?: string | null;
  /** Sex / joyida / ikkalasi — forma bajarish turiga qarab filtrlaydi. */
  fulfillmentScope?: 'workshop' | 'on_site' | 'both';
  /** Qo'shimcha xizmatlar (sexda). Eski serverda yo'q. */
  addons?: ServiceAddon[] | null;
  /** Buyum toifasi (rasm), buyum va turi — haydovchining plitkali tanlovi. */
  itemKind?: string | null;
  itemName?: string | null;
  variantName?: string | null;
  sizeName?: string | null;
  typeName?: string | null;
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
  /** Bitta buyum vazni, kg — ixtiyoriy (kg xizmat). */
  weight?: number;
}

export interface PickupLinePayload {
  serviceId: string;
  quantity: number;
  width?: number;
  length?: number;
  /** Bitta buyum vazni, kg — ixtiyoriy (kg xizmat). */
  weight?: number;
  unitPrice?: number;
  /** Qoralama tahriri (haydovchi, sex qabuli): saqlanadigan buyum. */
  itemId?: string;
  /** Qo'shimcha ish buyum bo'yicha: birinchi `count` ta buyumga. */
  addons?: { addonId: string; count: number }[];
  /** Joyida: shu qator buyumlari asosiy yuvuvchisi */
  leadWasherId?: string;
  /** Joyida: shu qator yordamchilari */
  additionalWasherIds?: string[];
  shares?: { workerId: string; percent: number }[];
}

export interface AssignDeliveryPayload {
  deliveryDriverId?: string;
  /** Eski shakl (`datetime-local`) — mobil hali shuni yuboradi. */
  deliveryScheduledAt?: string;
  /**
   * Kelishilgan oraliq (`time-window.ts`). `undefined` — o'zgarmaydi,
   * `null` — vaqt olib tashlandi.
   */
  deliveryWindow?: TimeWindowDraft | null;
  deliveryNotes?: string;
}

/** Faqat frontend toast uchun — API ga yuborilmaydi. */
export type AssignDeliveryMutationInput = AssignDeliveryPayload & {
  toastIntent?: 'schedule' | 'update';
};

/** Joy hududi — navbat kartasida tanlagich va majburiylik uchun. */
export interface PlaceAreaRef {
  id: string;
  name: string;
  mode: 'off' | 'optional' | 'required';
}
