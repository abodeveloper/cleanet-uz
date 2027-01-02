export enum UserRole {
  SUPER_ADMIN = 'super_admin',
  COMPANY_ADMIN = 'company_admin',
  /**
   * Kunlik ish jarayoni rahbari: operatsiya to‘liq, pul va sozlamalar yo‘q.
   * `company_admin` dan farqi — moliya/narx/xodim/korxona sozlamasiga tegmaydi.
   */
  MANAGER = 'manager',
  OPERATOR = 'operator',
  CASHIER = 'cashier',
  DRIVER = 'driver',
  WASHER = 'washer',
  PACKAGER = 'packager',
  /** Joyida (mijoz uyida) yuvish. */
  ON_SITE_WASHER = 'on_site_washer',
}

/**
 * Korxona ichida tayinlash mumkin bo'lgan rollar.
 *
 * `super_admin` ATAYLAB yo'q: u platforma roli va korxona ichidan
 * berilmasligi kerak. Aks holda korxona rahbari o'ziga super admin ochib,
 * boshqa korxonalarning ma'lumotiga va platforma sozlamalariga kirib olardi
 * (huquqni oshirish). Ro'yxat enum'dan chiqariladi — yangi rol qo'shilsa
 * o'zi qo'shiladi, super admin esa hech qachon kirmaydi.
 */
export const COMPANY_ASSIGNABLE_ROLES = Object.values(UserRole).filter(
  (role) => role !== UserRole.SUPER_ADMIN,
);

/** Buyurtma bajarilish joyi: sex yoki mijoz manzilida. */
export enum OrderFulfillmentMode {
  WORKSHOP = 'workshop',
  ON_SITE = 'on_site',
}

/**
 * Obunaning **ma'muriy niyati** — super admin qo'li bilan qo'yiladi
 * (`companies.subscription_status`). Haqiqiy kirish huquqi bundan emas,
 * niyat + `subscription_expires_at` dan hisoblanadi:
 * `common/subscription/subscription-access.ts`.
 */
export enum SubscriptionStatus {
  TRIAL = 'trial',
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  CANCELLED = 'cancelled',
}

/**
 * Obunaning **hisoblangan** holati — `SubscriptionStatus` va muddat sanasidan
 * chiqadi, bazada saqlanmaydi. Bitta manba: `resolveSubscription`.
 */
export enum SubscriptionState {
  /** Sinov muddati davom etmoqda. */
  TRIAL = 'trial',
  /** To'lovli obuna, muddat hali uzoq (yoki cheksiz). */
  ACTIVE = 'active',
  /** Muddat tugashiga ogohlantirish oynasi qadar kun qoldi. */
  EXPIRING_SOON = 'expiring_soon',
  /** Muddat o'tdi, lekin imtiyozli muhlat (grace) ichida — ish to'xtamaydi. */
  GRACE = 'grace',
  /** Muddat ham, imtiyozli muhlat ham tugadi. */
  EXPIRED = 'expired',
  /** Super admin qo'lda to'xtatgan. */
  SUSPENDED = 'suspended',
  /** Shartnoma bekor qilingan — terminal holat. */
  CANCELLED = 'cancelled',
  /**
   * Korxona arxivlangan: mijoz ishlashni to'xtatgan. Kirish yopiq, lekin
   * barcha ma'lumot saqlanadi va istalgan vaqtda qaytarish mumkin
   * (`companies.is_active = false`).
   */
  ARCHIVED = 'archived',
}

/**
 * Obuna holatining tizimga ta'siri. Enforcement (guard) **faqat** shunga
 * qaraydi — holat kodlarini guard ichida takror sanab chiqma.
 */
export enum SubscriptionAccessMode {
  /** Hamma narsa ochiq. */
  FULL = 'full',
  /** Faqat o'qish: GET ochiq, yozuv so'rovlari 402 bilan to'xtaydi. */
  READ_ONLY = 'read_only',
  /** Hamma so'rov yopiq (oq ro'yxatdan tashqari). */
  BLOCKED = 'blocked',
}

/** Ogohlantirish darajasi — UI banneri **faqat** shunga qaraydi. */
export enum SubscriptionSeverity {
  NONE = 'none',
  INFO = 'info',
  WARNING = 'warning',
  CRITICAL = 'critical',
}

/**
 * Obuna to'lovi usuli — pul **platforma** hisobiga tushadi. Korxona kassasidagi
 * `PaymentMethod` bilan aralashtirma: bu SaaS to'lovi, u mijoz to'lovi.
 */
export enum SubscriptionPaymentMethod {
  CASH = 'cash',
  CARD = 'card',
  BANK_TRANSFER = 'bank_transfer',
  PAYME = 'payme',
  CLICK = 'click',
  OTHER = 'other',
}

/** Obuna hisob-fakturasi holati. */
export enum SubscriptionInvoiceStatus {
  /** To'langan — davr kuchda. */
  PAID = 'paid',
  /** Hisob berilgan, pul hali kelmagan. */
  PENDING = 'pending',
  /** Bekor qilingan (xato kiritilgan yozuv). */
  CANCELLED = 'cancelled',
}

export enum OrderDiscountType {
  NONE = 'none',
  PERCENT = 'percent',
  AMOUNT = 'amount',
}

/**
 * Buyurtma turi — mijoz bilan tuzilgan shartnoma: buyum necha kunda
 * topshiriladi. Va'da muddati (`orders.promised_at`) shundan hisoblanadi
 * (`timing-rules.ts` → `standard_lead_days` / `express_lead_days`).
 *
 * Shoshilinchlik bu yerda EMAS — u alohida `orders.is_urgent` bayrog'i:
 * standart buyurtma ham, tezkor buyurtma ham shoshilinchga olinishi mumkin.
 *
 * **FAQAT SEX oqimida** (`OrderFulfillmentMode.WORKSHOP`). Joyida yuvishda
 * tur TUSHUNCHASI YO'Q: ish mijoz manzilida, tashrif kuni boshlanib o'sha
 * kuni tugaydi — «3 kunda yoki 1 kunda» degan tanlov ma'nosiz. Shuning
 * uchun u yerda `orders.order_type` = NULL bo'ladi, soxta `standard` emas
 * (aks holda hisobot va «Tezkor» filtri joyida yuvishni ham sanardi).
 */
export enum OrderType {
  /** Odatiy muddat (default 3 kun). */
  STANDARD = 'standard',
  /** Qisqartirilgan muddat (default 1 kun). */
  EXPRESS = 'express',
}

/** Olib kelish / yetkazish: haydovchi yoki mijozning o‘zi. */
export enum OrderLogisticsMode {
  DRIVER = 'driver',
  CUSTOMER = 'customer',
}

/** Buyum sexga qaysi sababdan kelgani — qabuldan keyin marshrutni belgilaydi. */
export enum OrderIntakeReason {
  /** Haydovchi mijozdan yangi olib keldi. */
  PICKUP = 'pickup',
  /** Yetkazishda qayta yuvishga qaytarildi. */
  REWORK = 'rework',
  /** Mijoz qabul qilmadi — haydovchi qaytarib keldi. */
  NOT_ACCEPTED = 'not_accepted',
}

export enum OrderLifecycleStatus {
  PENDING = 'pending',
  IN_TRANSIT = 'in_transit',
  QUEUED = 'queued',
  WASHING = 'washing',
  WASHED = 'washed',
  PACKAGING = 'packaging',
  PACKAGED = 'packaged',
  /**
   * Sexga keldi — admin/qadoqlovchi jismonan qabul qilishi kutilmoqda.
   * Chiziqli oqimda emas — "hold" (olib kelish/qayta yuvish/qabul qilmadi kirish nuqtasi).
   */
  PENDING_INTAKE = 'pending_intake',
  /**
   * Omborga qo'yilishi kutilmoqda — buyum jismonan javonga joylashtirilishi
   * kerak. Kim joylashtirishi `WAREHOUSE_DISPATCH` sozlamasidan keladi,
   * shuning uchun bu holat matnida rol nomlanmaydi.
   */
  PENDING_STORAGE = 'pending_storage',
  /** Skladda vaqtincha saqlanmoqda (mijoz keyinroq so'ragan). */
  IN_STORAGE = 'in_storage',
  READY_FOR_DELIVERY = 'ready_for_delivery',
  OUT_FOR_DELIVERY = 'out_for_delivery',
  COMPLETED = 'completed',
  /** Buyurtma bekor qilingan (operator/admin) — terminal, bazadan o'chmaydi. */
  CANCELLED = 'cancelled',
  /**
   * Buyum yo'qolgan — TERMINAL va faqat BUYUM darajasida.
   *
   * Chiziqli oqimda emas (`ORDER_STATUS_FLOW` da yo'q): yo'qolish bosqich
   * emas, oqimdan chiqib ketish. Shu sababli u hisobga ham, yetkazishga ham
   * kirmaydi va ish navbatlarida o'z-o'zidan ko'rinmay qoladi (navbatlar
   * aniq holatlar bo'yicha filtrlanadi).
   *
   * Qaytarilishi mumkin: gilam omborda boshqa joydan chiqib qolsa
   * `lost_from_status` orqali oldingi bosqichiga tiklanadi.
   */
  LOST = 'lost',
}

/**
 * Buyurtmadan CHIQIB KETGAN buyum holatlari.
 *
 * Bunday buyum: mijozga yetkazilmaydi, hisobga qo'shilmaydi va buyurtmaning
 * yopilishini TO'SMAYDI. Ilgari bunday tushuncha yo'q edi — bitta buyum
 * bekor qilinsa buyurtma abadiy ochiq qolar, mijoz esa o'sha buyum uchun
 * ham to'lardi.
 */
export const TERMINAL_ITEM_STATUSES: OrderLifecycleStatus[] = [
  OrderLifecycleStatus.CANCELLED,
  OrderLifecycleStatus.LOST,
];

/**
 * Yopilgan BUYURTMA — «Buyurtmalar» ro'yxatidagi «ochiq» filtrining teskarisi.
 * «Ochiq» doim shu ro'yxatni INKOR qilib sanaladi: ochiq holatlarni qo'lda
 * yozish yangi bosqich qo'shilganda jim noto'g'ri son beradi (2026-12-25).
 */
export const CLOSED_ORDER_STATUSES: OrderLifecycleStatus[] = [
  OrderLifecycleStatus.COMPLETED,
  OrderLifecycleStatus.CANCELLED,
];

/** Buyum buyurtmadan chiqib ketganmi (bekor qilingan yoki yo'qolgan). */
export function isTerminalItemStatus(status: OrderLifecycleStatus): boolean {
  return TERMINAL_ITEM_STATUSES.includes(status);
}

export enum ServiceUnitType {
  SQ_METER = 'sq_meter',
  PIECE = 'piece',
  KG = 'kg',
}

/**
 * Xizmat qaysi bajarish turida tanlanishi mumkin.
 * `both` — sexda ham, joyida ham (default: eski katalog buzilmasin).
 */
export enum ServiceFulfillmentScope {
  WORKSHOP = 'workshop',
  ON_SITE = 'on_site',
  BOTH = 'both',
}

export enum PaymentMethod {
  CASH = 'cash',
  CLICK = 'click',
  /**
   * Rahmat (Multicard) — faqat ONLAYN: pul Rahmat hisobiga tushadi, xodim qo'lda
   * yozmaydi (`MANUAL_PAYMENT_METHODS`). Mijoz Payme/Click/kartani Rahmat
   * sahifasida tanlaydi, daftarda esa hammasi «Rahmat» — pul shu yerdan bankka keladi.
   */
  RAHMAT = 'rahmat',
}

/** Xodim qo'lda yoza oladigan usullar. Rahmat'ni faqat uning xabari yozadi. */
export const MANUAL_PAYMENT_METHODS: readonly PaymentMethod[] = [
  PaymentMethod.CASH,
  PaymentMethod.CLICK,
];

export enum CustomerSegment {
  NARX = 'narx',
  SIFAT = 'sifat',
  PREMIUM = 'premium',
}

export enum CustomerSource {
  INSTAGRAM = 'instagram',
  TELEGRAM = 'telegram',
  REFERRAL = 'referral',
  MANUAL = 'manual',
  /** O'zi qo'ng'iroq qilib kelgan (javobsiz qo'ng'iroq yoki operator qabul qildi). */
  PHONE = 'phone',
  /**
   * Operator so'radi, mijoz aytmadi yoki bilmaydi («Bilmayman»). Standart
   * qiymat EMAS — tanlanmagan manba saqlanmaydi (2026-11-20 kelishilgan).
   */
  UNKNOWN = 'unknown',
}

export enum CustomerFollowUpStatus {
  PENDING = 'pending',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  CONVERTED = 'converted',
}

export enum OperatorCallOutcome {
  ORDER = 'order',
  FOLLOW_UP = 'follow_up',
  DECLINED = 'declined',
}

export enum CustomerCallLogType {
  ORDER_CREATED = 'order_created',
  FOLLOW_UP_SCHEDULED = 'follow_up_scheduled',
  DECLINED = 'declined',
  FOLLOW_UP_COMPLETED = 'follow_up_completed',
  FOLLOW_UP_CANCELLED = 'follow_up_cancelled',
  FOLLOW_UP_RESCHEDULED = 'follow_up_rescheduled',
  FOLLOW_UP_NO_ORDER = 'follow_up_no_order',
  FOLLOW_UP_DECLINED_AFTER_CALL = 'follow_up_declined_after_call',
  FOLLOW_UP_UNREACHABLE = 'follow_up_unreachable',
  QUALITY_SATISFIED = 'quality_satisfied',
  QUALITY_NEUTRAL = 'quality_neutral',
  QUALITY_COMPLAINT = 'quality_complaint',
  QUALITY_UNREACHABLE = 'quality_unreachable',
}

export enum FollowUpCallResult {
  /** Mijoz bilan gaplashildi, buyurtma yo'q — yangi qo'ng'iroq rejalashtiriladi. */
  CALL_LATER = 'call_later',
  /** Mijoz xizmatdan voz kechdi. */
  DECLINED = 'declined',
  /** Bog'lana olmadi — vazifa navbatda qoladi, qayta urinish vaqti yangilanadi. */
  UNREACHABLE = 'unreachable',
}

/** Keyinroq qo'ng'iroq — nima uchun kechiktirilgan. */
export enum FollowUpDeferReason {
  COMPARING_PRICES = 'comparing_prices',
  THINKING = 'thinking',
  BUSY_LATER = 'busy_later',
  QUANTITY_PENDING = 'quantity_pending',
  NEEDED_LATER = 'needed_later',
  /** Eski yozuvlar — endi tanlovda yo‘q. */
  FAMILY_CONSULT = 'family_consult',
  OTHER = 'other',
}

export const FOLLOW_UP_DEFER_REASONS: FollowUpDeferReason[] = [
  FollowUpDeferReason.COMPARING_PRICES,
  FollowUpDeferReason.THINKING,
  FollowUpDeferReason.BUSY_LATER,
  FollowUpDeferReason.QUANTITY_PENDING,
  FollowUpDeferReason.NEEDED_LATER,
  FollowUpDeferReason.OTHER,
];

/** Qo'ng'iroq turi — sotuv (qo'lda) yoki sifat nazorati (yetkazishdan keyin avtomatik). */
export enum FollowUpKind {
  SALES = 'sales',
  QUALITY = 'quality',
}

/** Sifat qo'ng'irog'ida mijoz bahosi. */
export enum CustomerSatisfaction {
  SATISFIED = 'satisfied',
  NEUTRAL = 'neutral',
  DISSATISFIED = 'dissatisfied',
}

/** Sifat qo'ng'irog'i natijasi (operator kiritadi). */
export enum QualityCallResult {
  SATISFIED = 'satisfied',
  NEUTRAL = 'neutral',
  DISSATISFIED = 'dissatisfied',
  UNREACHABLE = 'unreachable',
}

export enum PaymentStatus {
  PENDING = 'pending',
  COMPLETED = 'completed',
  FAILED = 'failed',
  REFUNDED = 'refunded',
  /** Kassir qo‘lda Click ni rad etgan (firibgarlik yoki xato). */
  REJECTED = 'rejected',
}

export enum PaymentType {
  /** Buyurtma yopilishida qabul qilingan to'lov. */
  ORDER = 'order',
  /** Olib kelish paytida mijozdan olingan avans (buyurtma yopilmaydi). */
  ADVANCE = 'advance',
  /** Keyinchalik qarzni yopish uchun to'lov. */
  DEBT_REPAYMENT = 'debt_repayment',
}

/**
 * Kechish (write-off) sababi turi — hisobot va audit uchun.
 * - threshold: izohsiz limit ichidagi kichik kechish (tizim)
 * - uncollectible: mijozdan pul olib bo‘lmadi
 * - goodwill: ixtiyoriy / mijoz uchun kechish
 * - quality: sifat / shikoyat
 * - error: xato hisob
 * - other: boshqa (izoh majburiy)
 */
export enum WaiverType {
  THRESHOLD = 'threshold',
  UNCOLLECTIBLE = 'uncollectible',
  GOODWILL = 'goodwill',
  QUALITY = 'quality',
  ERROR = 'error',
  OTHER = 'other',
}

/** Haydovchi so‘ragan kechish holati. */
export enum WaiverRequestStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
}

/** Xodim majburiyati (rad etilgan kechish). */
export enum StaffLiabilityStatus {
  OPEN = 'open',
  SETTLED = 'settled',
}

export enum StaffLiabilitySettlementMethod {
  CASH = 'cash',
  PAYROLL = 'payroll',
  /** Xodim hisobiga darhol jarima sifatida yozildi. */
  ACCOUNT = 'account',
}

/** Xodim jarimasi turi — tizim avtomatik yoki qo'lda kiritiladi. */
export enum StaffPenaltyType {
  /** Kechish jarimasi (so‘rov rad etilganda). */
  WAIVER_REJECTED = 'waiver_rejected',
  /** Qayta yuvish (yuvuvchi / qadoqlovchi). */
  REWASH = 'rewash',
  /** Kassa farqi / naqd nomuvofiqlik. */
  CASH_SHORTAGE = 'cash_shortage',
  /** Click/terminal yozuvi bilan haqiqiy chek farqi (tizim). */
  PAYMENT_DISCREPANCY = 'payment_discrepancy',
  /** Kechikkan yetkazish yoki olib kelish. */
  LATE_LOGISTICS = 'late_logistics',
  /** Buyum yo'qolgan yoki yetkazilmagan. */
  LOST_ITEM = 'lost_item',
  /** Sifat buzilishi. */
  QUALITY = 'quality',
  /** Intizom / tartib buzilishi. */
  DISCIPLINE = 'discipline',
  /** Boshqa. */
  OTHER = 'other',
  /**
   * Rag'bat BEKOR qilindi (tizim) — buyurtmasi allaqachon yopilgan ish
   * uchun tushgan rag'batning teskari yozuvi (`IncentivesService`).
   */
  INCENTIVE_REVOKED = 'incentive_revoked',
  /**
   * Qayta yuvishga QAYTGAN buyum uchun ALLAQACHON hisobga tushgan ish
   * haqining teskari yozuvi (tizim). Sex ishi ish tugagan kuni hisobga
   * tushadi, shuning uchun sifatsiz chiqqan ishning puli qaytgan kuni
   * ayiriladi (`PayrollService.reverseWorkPayForReturn`). Qat'iy qayta
   * yuvish jarimasidan (`REWASH`, sozlanadigan) ALOHIDA.
   */
  REWASH_PAY_BACK = 'rewash_pay_back',
}

export const STAFF_PENALTY_TYPE_VALUES = Object.values(
  StaffPenaltyType,
) as StaffPenaltyType[];

/**
 * Yo'qotish ISHI — buyum holatidan ALOHIDA o'q.
 *
 * `item_status = 'lost'` gilam qayerdaligini aytadi, bu yerdagi holat esa
 * QARORNI: yo'qotish yopildimi. Ilgari «hal qilingan» degan tushuncha
 * PULDAN hisoblanardi (tovon ham, jarima ham 0 bo'lsa — «hal qilinmagan»),
 * ya'ni «hali hech kim qaramagan» bilan «tekshirildi, hech kim aybdor
 * emas, korxona zarariga yozildi» bir xil ko'rinardi.
 *
 * Holat IKKITA va bu ataylab: «tergovda» degan uchinchi qiymat ish
 * kimgadir biriktirilganda qo'yilardi, biriktirish esa hech narsani
 * harakatga keltirmasdi — gilamni baribir o'sha odam izlar, qaror esa
 * o'sha huquqdagi hamma odamda qolardi. Ya'ni holat ishning haqiqiy
 * bosqichini emas, tugma bosilganini ko'rsatardi.
 */
export enum LossCaseStatus {
  /** Ish ochiq — qaror hali chiqmagan. */
  OPEN = 'open',
  /** Qaror chiqdi (natija majburiy). */
  RESOLVED = 'resolved',
}

/**
 * Ish qanday ochilgani. `not_arrived` — qabulda aniqlangan NOMUVOFIQLIK,
 * `missing_at_dispatch` — sexdan berish/ombordan olishda javonda topilmadi,
 * `lost` — oqimning boshqa bosqichidan yo'qolish. Auditoriyasi va matni
 * boshqacha, shuning uchun bitta ish ostida aralashmaydi.
 */
export enum LossCaseKind {
  NOT_ARRIVED = 'not_arrived',
  MISSING_AT_DISPATCH = 'missing_at_dispatch',
  LOST = 'lost',
}

/**
 * Sexdan berish / omborda kutish bosqichlari — gilam JAVONDA bo'lishi
 * kerak. Shu yerda «topilmadi» deyish mumkin (`WAREHOUSE_DISPATCH`).
 */
export const DISPATCH_MISSING_STATUSES: readonly OrderLifecycleStatus[] = [
  OrderLifecycleStatus.PACKAGED,
  OrderLifecycleStatus.PENDING_STORAGE,
  OrderLifecycleStatus.IN_STORAGE,
  OrderLifecycleStatus.READY_FOR_DELIVERY,
];

/**
 * Ish nima bilan tugadi. Yopishda MAJBURIY — pul esa hech qachon majburiy
 * emas: tovon summasi mijoz bilan kelishiladi, aybdor ko'pincha darrov
 * ma'lum bo'lmaydi. «Tovon berilmadi, chunki mijoz voz kechdi» ham to'liq
 * qaror va u `written_off` bo'lib yoziladi.
 */
export enum LossCaseOutcome {
  /** Buyum topildi va oqimga qaytdi. */
  FOUND = 'found',
  /** Mijozga tovon to'landi (chiqim yozuvi bilan bog'lanadi). */
  COMPENSATED = 'compensated',
  /** Korxona zarariga yozildi — tovon ham, jarima ham yo'q. */
  WRITTEN_OFF = 'written_off',
  /** Bunday buyum umuman bo'lmagan — xato yozuv (buyum bekor qilinadi). */
  ENTRY_ERROR = 'entry_error',
}

export const LOSS_CASE_OUTCOME_VALUES = Object.values(
  LossCaseOutcome,
) as LossCaseOutcome[];

/** Chiqim (xarajat) turlari. */
export enum ExpenseCategory {
  WATER = 'water',
  ELECTRICITY = 'electricity',
  GAS = 'gas',
  RENT = 'rent',
  SALARY = 'salary',
  CHEMICALS = 'chemicals',
  FUEL = 'fuel',
  TRANSPORT = 'transport',
  EQUIPMENT = 'equipment',
  TAX = 'tax',
  /** Xodim / jamoa ovqatlanishi (oshxona, yetkazib berish va hokazo). */
  FOOD = 'food',
  /**
   * Mijozga TOVON — yo'qolgan yoki shikastlangan buyum uchun.
   *
   * Alohida tur, «boshqa» emas: tovon miqdori korxona uchun sifat
   * ko'rsatkichi va uni hisobotda ko'rish kerak. Xodimdan undirish esa
   * alohida — `StaffLiability` (jarima) orqali.
   */
  COMPENSATION = 'compensation',
  /**
   * Bank va to'lov tizimi komissiyasi (Click tushumidan ushlangan foiz,
   * bank xizmati). Alohida tur: Click qancha «yeyayotgani» hisobotda
   * ko'rinsin — «boshqa» ichida yo'qolib ketardi.
   */
  BANK_FEE = 'bank_fee',
  OTHER = 'other',
}

/** Chiqim tasdiqlash holati. Faqat approved moliyaga hisobga olinadi. */
export enum ExpenseStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
}

/**
 * Chiqimni kim to'lagan:
 * - COMPANY_CASH — korxona kassasidan (darhol kassa chiqimi).
 * - EMPLOYEE — xodim cho'ntaktan; tasdiqdan keyin korxona unga qarzdor (qaytarish).
 */
export enum ExpensePaidBy {
  COMPANY_CASH = 'company_cash',
  EMPLOYEE = 'employee',
}

export enum OrderActivityType {
  ORDER_CREATED = 'order_created',
  /**
   * Buyurtmaning umumiy holati o'zgardi (buyumlardan avtomatik hisoblanadi).
   * Buyum darajasidagi ITEM_STATUS_CHANGED dan alohida: bu «buyurtma endi
   * qaysi bosqichda» degan savolga javob beradi.
   */
  ORDER_STATUS_CHANGED = 'order_status_changed',
  PICKUP_DRIVER_ASSIGNED = 'pickup_driver_assigned',
  DELIVERY_DRIVER_ASSIGNED = 'delivery_driver_assigned',
  ITEM_STATUS_CHANGED = 'item_status_changed',
  WASHER_JOINED = 'washer_joined',
  WASHER_JOIN_REQUESTED = 'washer_join_requested',
  WASHER_REMOVED = 'washer_removed',
  PACKAGER_JOINED = 'packager_joined',
  PACKAGER_JOIN_REQUESTED = 'packager_join_requested',
  PACKAGER_REMOVED = 'packager_removed',
  PAYMENT_RECEIVED = 'payment_received',
  PAYMENT_REFUNDED = 'payment_refunded',
  AMOUNT_WAIVED = 'amount_waived',
  WAIVER_REQUESTED = 'waiver_requested',
  WAIVER_APPROVED = 'waiver_approved',
  WAIVER_REJECTED = 'waiver_rejected',
  STAFF_LIABILITY_CREATED = 'staff_liability_created',
  STAFF_LIABILITY_SETTLED = 'staff_liability_settled',
  DEBT_REPAID = 'debt_repaid',
  PAYMENT_COLLECTED_BY_DRIVER = 'payment_collected_by_driver',
  PAYMENT_HANDOVER_CONFIRMED = 'payment_handover_confirmed',
  /** Click/terminal qisman/to‘liq rad — farq jarima yoki mijoz qarzi. */
  PAYMENT_HANDOVER_REJECTED = 'payment_handover_rejected',
  ORDER_CLOSED = 'order_closed',
  /** Mijoz botda buyurtmaga baho qo'ydi (1–5, past bahoda izoh). */
  CUSTOMER_RATED = 'customer_rated',
  ORDER_CANCELLED = 'order_cancelled',
  ORDER_SPLIT = 'order_split',
  ORDER_CLAIMED = 'order_claimed',
  EN_ROUTE_CONFIRMED = 'en_route_confirmed',
  PICKUP_ITEMS_RECORDED = 'pickup_items_recorded',
  DELIVERY_STARTED = 'delivery_started',
  DELIVERY_COMPLETED = 'delivery_completed',
  ORDER_ITEM_CORRECTED = 'order_item_corrected',
  ORDER_UPDATED = 'order_updated',
  /**
   * @deprecated TARIXIY — tur va shoshilinch bitta `priority` ustunida
   * bo‘lgan davr yozuvlari. Yangi kod HECH QACHON yozmaydi, lekin bazadagi
   * eski jurnal qatorlari shu qiymatda: enumdan olib tashlansa
   * `order_activity_logs` ni o‘qib bo‘lmay qoladi (va TypeORM sinxronizatsiyasi
   * «invalid input value for enum» bilan yiqiladi). Frontend uni
   * `orderDetail.activity.priorityChangedLegacy` bilan chizadi.
   */
  PRIORITY_CHANGED = 'priority_changed',
  /**
   * Buyurtma turi o‘zgardi (standart ↔ tezkor) — ya'ni mijozga berilgan
   * MUDDAT o‘zgardi. Alohida tur: bildirishnoma ORDER_UPDATED shovqiniga
   * aralashmasin, joriy bosqich xodimlari bilishi kerak.
   */
  ORDER_TYPE_CHANGED = 'order_type_changed',
  /** Buyurtma shoshilinchga olindi — navbatning eng tepasiga chiqdi. */
  ORDER_MARKED_URGENT = 'order_marked_urgent',
  /** Shoshilinch bayrog‘i olib tashlandi — odatiy navbatga qaytdi. */
  ORDER_URGENT_CLEARED = 'order_urgent_cleared',
  /**
   * Va'da muddati avtomatik qayta hisoblandi (buyum qo‘lga tekkanda yoki tur
   * o‘zgarganda). Operator bilishi kerak — mijozga aytilgan sana suriladi.
   */
  PROMISE_RECALCULATED = 'promise_recalculated',
  ORDER_ITEMS_ADDED = 'order_items_added',
  ORDER_ITEM_REMOVED = 'order_item_removed',
  /** Buyum buyurtmadan chiqarildi (bekor qilindi) — tarixda qoladi. */
  ORDER_ITEM_CANCELLED = 'order_item_cancelled',
  /** Buyum yo'qolgan deb belgilandi. */
  ORDER_ITEM_LOST = 'order_item_lost',
  /**
   * Buyum sexga YETIB KELMADI — qabulda aniqlandi.
   *
   * `ORDER_ITEM_LOST` dan ATAYLAB alohida: bu yo'qotish emas, NOMUVOFIQLIK
   * — haydovchi yozgan bilan sexga kelgan mos kelmadi. Aybdor ham, sabab
   * ham hali noma'lum, shuning uchun xabar birinchi navbatda HAYDOVCHIGA
   * ketadi: u hali yaqin va mashinasida bo'lishi mumkin.
   */
  ORDER_ITEM_NOT_ARRIVED = 'order_item_not_arrived',
  /**
   * Qabulda ORTIQCHA buyum chiqdi — haydovchi yozganidan ko'p keldi.
   *
   * `ORDER_ITEM_NOT_ARRIVED` ning ko'zgusi va shu sababdan `ORDER_ITEMS_ADDED`
   * dan ATAYLAB alohida: operator buyurtmani to'ldirgani emas, IKKI ODAM
   * o'rtasidagi nomuvofiqlik. Xabar yana birinchi navbatda haydovchiga —
   * ro'yxatini tekshirsin, chunki qaysi buyurtmaniki ekani noaniq bo'lishi
   * mumkin.
   */
  ORDER_ITEM_EXTRA_ARRIVED = 'order_item_extra_arrived',
  /** Yo'qolgan buyum topildi va oqimga qaytarildi. */
  ORDER_ITEM_FOUND = 'order_item_found',
  /**
   * Yo'qotish ishi yopildi — natija bilan.
   *
   * Buyum holatidan ATAYLAB alohida hodisa: «topildi» buyumni qaytaradi,
   * ish esa natijasi bilan tarixda qoladi. Aks holda «bu oyda nechta gilam
   * yo'qoldi va nechtasi topildi?» degan savolga javob bo'lmasdi.
   */
  LOSS_CASE_RESOLVED = 'loss_case_resolved',
  /**
   * Qo'lda yopilgan ish qayta ochildi (tovon/jarima tuzatish uchun).
   * «Topildi» / «xato yozuv» natijalari bu yo'ldan ochilmaydi.
   */
  LOSS_CASE_REOPENED = 'loss_case_reopened',
  STORAGE_REQUESTED = 'storage_requested',
  RETURNED_FROM_DELIVERY = 'returned_from_delivery',
  RETURNED_FOR_REWASH = 'returned_for_rewash',
  /**
   * Qayta yuvish uchun xodimlardan ushlangan pul (jarima + qaytarilgan ish
   * haqi) va limit holati. Bildirishnoma shu hodisadan — commit bo'lmagan
   * jarima qatorini tinglovchi ko'rmaydi, raqamlar metadata'da.
   */
  REWASH_CHARGED = 'rewash_charged',
  /** Sexdagi qo'shimcha ish: `metadata.step` — start | done | undo. */
  ITEM_WORK = 'item_work',
  INTAKE_PENDING = 'intake_pending',
  /**
   * Haydovchi «sexga topshirdim» ni bekor qildi — qabul qiluvchi hali
   * tasdiqlamagan edi, gilam mashinada qoladi.
   */
  PICKUP_HANDOVER_UNDONE = 'pickup_handover_undone',
  /** Haydovchi mijoz imzolagan shartnoma rasmini biriktirdi. */
  CONTRACT_ATTACHED = 'contract_attached',
  /** Shartnoma imzolanmadi — sababi bilan, gilam baribir olindi. */
  CONTRACT_SKIPPED = 'contract_skipped',
  INTAKE_CONFIRMED = 'intake_confirmed',
  /** Sex xodimi berib yubordi — dualning birinchi tomoni. */
  DISPATCH_STAFF_HANDED = 'dispatch_staff_handed',
  /** Haydovchi qabul qildi — dualning ikkinchi tomoni. */
  DISPATCH_DRIVER_RECEIVED = 'dispatch_driver_received',
  /** Ikkalasi tasdiqladi — jismonan topshirish yakunlandi. */
  DISPATCH_CONFIRMED = 'dispatch_confirmed',
  /** Dualning bir tomoni bekor qilindi (hali to‘liq yopilmagan). */
  DISPATCH_UNDONE = 'dispatch_undone',
  /**
   * Haydovchi «sexga qaytardim» ni bekor qildi — sex hali tasdiqlamagan
   * edi, gilam mashinada qoladi va u yana urinib ko'radi.
   */
  RETURN_HANDOVER_UNDONE = 'return_handover_undone',
  STORAGE_CONFIRMED = 'storage_confirmed',
  STORAGE_UPDATED = 'storage_updated',
  RETRIEVED_FROM_STORAGE = 'retrieved_from_storage',
  CUSTOMER_DROPOFF_CONFIRMED = 'customer_dropoff_confirmed',
  CUSTOMER_COLLECTED = 'customer_collected',
  LOGISTICS_MODE_CHANGED = 'logistics_mode_changed',
  /** Joyida yuvuvchi tayinlandi / o‘zgartirildi. */
  ON_SITE_WASHER_ASSIGNED = 'on_site_washer_assigned',
  /** Joyida yuvuvchi mijozga yo‘lga chiqdi. */
  ON_SITE_EN_ROUTE = 'on_site_en_route',
  /** Joyida yuvish yakunlandi. */
  ON_SITE_COMPLETED = 'on_site_completed',
  /** Joyida yakunlangan buyurtma qayta yuvishga ochildi. */
  ON_SITE_REWASH_REQUESTED = 'on_site_rewash_requested',
  /** Joyida yuvuvchi mijozdan to‘lov oldi (kassa tasdig‘i kutadi). */
  PAYMENT_COLLECTED_BY_ON_SITE_WASHER = 'payment_collected_by_on_site_washer',
  /**
   * Haydovchi mijozga YETIB KELDI — tracker yoki telefon joyi mijoz
   * nuqtasidan 150 m ichida kamida 2 daqiqa turdi (`OrderVisitService`).
   * Tizim yozadi (tugma emas), shuning uchun nizoda dalil: «haydovchi
   * 14:20 da kelgan». Yetkazishda mijozga «yetib keldi» xabari shundan.
   */
  DRIVER_ARRIVED = 'driver_arrived',
}

export enum NotificationCategory {
  ORDER = 'order',
  TASK = 'task',
  PAYMENT = 'payment',
  WAREHOUSE = 'warehouse',
  SYSTEM = 'system',
}

export enum NotificationChannel {
  IN_APP = 'in_app',
  /** Mobil ilova push xabari (Expo). Faqat xodimlarga. */
  PUSH = 'push',
  SMS = 'sms',
  TELEGRAM = 'telegram',
}

/** Bajarilgan ish jurnalidagi rol — yuvuvchi yoki qadoqlovchi. */
export enum WorkLogRole {
  WASHER = 'washer',
  PACKAGER = 'packager',
  ON_SITE_WASHER = 'on_site_washer',
  /** Sexdagi qo'shimcha ish («Dazmol») — nomi `work_name` da. */
  EXTRA = 'extra',
}

/**
 * Xodimga berilgan pul turi (buxgalteriya):
 * - ADVANCE — avans (davr yopilishidan oldin berilgan).
 * - SETTLEMENT — hisob-kitob (davr yopilgandan keyin qoldiqni to'lash).
 * - REIMBURSEMENT — xodim cho'ntaktan to'lagan chiqimni qaytarish.
 * Hammasi xodim hisobidan (qoldiqdan) ayiriladi; xarajat sifatida qayta
 * yozilmaydi (SALARY xarajati faqat davr yopilganda hisoblanadi).
 */
export enum PayrollPaymentType {
  ADVANCE = 'advance',
  SETTLEMENT = 'settlement',
  REIMBURSEMENT = 'reimbursement',
}

/**
 * Xodimga pul QACHON beriladi — haq turidan (`WageType`) va hisob
 * davridan MUSTAQIL uchinchi o'q.
 *
 * Nega alohida: bitta sexda kunlik tarif olib kechqurun pulini oladigan
 * yuvuvchi ham, kunlik tarif olib oyda bir marta yig'ib oladigan xodim
 * ham bo'ladi. Ilgari bu ikkisini farqlab bo'lmasdi — `PayGroup` haq
 * TURINI va yopish jadvalini bitta tushunchaga qamab qo'ygan edi, ya'ni
 * «qachon to'lanadi» degan savolga javob beradigan joy umuman yo'q edi.
 *
 * Ritm hisob-kitobga TEGMAYDI: qoldiq baribir jonli (`pending`), ritm
 * faqat «bugun kimga to'lash kerak» ro'yxatini tuzadi. Shuning uchun uni
 * o'zgartirish birorta summani qayta hisoblamaydi.
 */
export enum PayoutRhythm {
  /** Har ish kuni. */
  DAILY = 'daily',
  /** Haftada bir — korxona tanlagan kunda (`payout_weekday`). */
  WEEKLY = 'weekly',
  /**
   * @deprecated Tanlanmaydi. «Oyda ikki marta» olib tashlandi: oylikchiga
   * pul oyda BIR marta beriladi, undan oldingisi — avans (alohida
   * tushuncha), ya'ni «15-kun avans» ritm emas. Qiymat Postgres enum'ida
   * qoladi va o'qishda «oyda bir marta» deb talqin qilinadi.
   */
  SEMI_MONTHLY = 'semi_monthly',
  /** Oyda bir — korxona tanlagan kunda (`payout_day`). */
  MONTHLY = 'monthly',
  /**
   * @deprecated Tanlanmaydi. «So'raganda» alohida ritm emas edi: istalgan
   * xodimga istalgan kuni pul berish HAR DOIM mumkin (hisob sahifasida
   * «To'lov berish»), ya'ni bu variant aslida «ro'yxatda chiqmasin»
   * degani edi va nomi chalg'itardi. Qiymat Postgres enum'ida qoladi
   * (olib tashlash eski qatorlarni o'qilmas qilardi) va o'qishda
   * «Maosh turiga qarab» deb talqin qilinadi.
   */
  ON_DEMAND = 'on_demand',
}

/**
 * Korxona sozlamasida («ish bo'yicha haq oluvchilar» jadvali) tanlash
 * mumkin bo'lgan ritmlar. Xodimga alohida ritm tanlanmaydi.
 */
export const SELECTABLE_PAYOUT_RHYTHMS: PayoutRhythm[] = [
  PayoutRhythm.DAILY,
  PayoutRhythm.WEEKLY,
  PayoutRhythm.MONTHLY,
];

/**
 * Payroll qatoridagi rol — buyum ishchilariga (washer/packager) qo'shimcha
 * haydovchi (driver) ham kiradi. Haydovchi haqi buyurtma summasidan foiz.
 */
export enum PayrollRole {
  WASHER = 'washer',
  PACKAGER = 'packager',
  ON_SITE_WASHER = 'on_site_washer',
  MANAGER = 'manager',
  DRIVER = 'driver',
  OPERATOR = 'operator',
  CASHIER = 'cashier',
  COMPANY_ADMIN = 'company_admin',
}

/**
 * Bajarilgan ish yozuvining holati:
 * - COUNTED — ish yakunlandi va KPI'ga hisoblanadi.
 * - RETURNED — buyum qayta yuvishga qaytdi; ish "Bajarilgan"da ko'rinadi, lekin
 *   KPI'ga hisoblanmaydi.
 */
export enum WorkLogStatus {
  COUNTED = 'counted',
  RETURNED = 'returned',
}

/**
 * Qayta yuvish asosiy sababi (chart/KPI uchun).
 * Erkin matn (`rewash_reason`) — qo‘shimcha izoh.
 */
export enum RewashCategory {
  STAIN = 'stain',
  /** Qoqilganda chang yoki qum chiqadi. */
  DUST = 'dust',
  ODOR = 'odor',
  /** Shampun / ko'pik qoldig'i — yopishqoq, oq iz. */
  RESIDUE = 'residue',
  /** Rang yuqqan — bo'yoq oqqan yoki dog'langan. */
  COLOR = 'color',
  OTHER = 'other',
  // ─── ESKI — faqat tarixdagi yozuvlarni o'qish uchun, tanlanmaydi ───
  /** @deprecated «To'liq tozalanmagan» — noaniq edi, «Chang / qum» va boshqalarga bo'lindi. */
  INCOMPLETE = 'incomplete',
  /** @deprecated Shikast — qayta yuvish emas, zarar hodisasi. */
  DAMAGE = 'damage',
  /** @deprecated Noto'g'ri o'lcham — ma'lumot xatosi, o'lchamni tuzatish kerak. */
  MEASURE = 'measure',
  /** @deprecated Qadoq — qayta qadoqlash kerak, yuvish emas. */
  PACKAGING = 'packaging',
}

/**
 * Tanlanadigan sabablar — FAQAT yuvish sifati (qayta yuvish uni tuzatadi).
 *
 * Ilgari ro'yxatda «Noto'g'ri o'lcham», «Qadoq» va «Shikast» ham bor edi:
 * qaysi biri tanlansa ham buyum yuvish navbatiga qaytar, yuvuvchidan jarima
 * va ish haqi ushlanardi — o'lcham xato yozilgani yoki qadoq yomonligi
 * uchun, toza gilam esa qaytadan yuvilardi. Bular qayta yuvish sababi
 * emas: o'lcham buyurtmada tuzatiladi, qadoq qayta qadoqlanadi, shikast —
 * alohida masala. «To'liq tozalanmagan» esa noaniq edi (rahbar nimani
 * tuzatishni bilmasdi).
 *
 * Eski qiymatlar enumda qoladi (`LEGACY_REWASH_CATEGORIES`): tarix,
 * hisobot va jarima qatorlari ularni o'z nomi bilan o'qiydi.
 */
export const REWASH_CATEGORIES: RewashCategory[] = [
  RewashCategory.STAIN,
  RewashCategory.DUST,
  RewashCategory.ODOR,
  RewashCategory.RESIDUE,
  RewashCategory.COLOR,
  RewashCategory.OTHER,
];

export const LEGACY_REWASH_CATEGORIES: RewashCategory[] = [
  RewashCategory.INCOMPLETE,
  RewashCategory.DAMAGE,
  RewashCategory.MEASURE,
  RewashCategory.PACKAGING,
];

/**
 * Buyurtmani bekor qilish sababi (hisobot/KPI).
 * Erkin matn (`cancel_reason`) — qo‘shimcha izoh (har doim majburiy).
 */
export enum CancelReasonCategory {
  /** Mijoz kerak emas dedi / o‘ylab ko‘rdi (har qanday bosqich). */
  CUSTOMER_REFUSED = 'customer_refused',
  /** Narx, o‘lchovdan keyin yoki topshirishda kelishmovchilik. */
  PRICE = 'price',
  /** Muddat, kun yoki shoshilinchlik mos kelmadi. */
  SCHEDULE = 'schedule',
  /** Telefon / uyda yo‘q — olib kelish yoki yetkazishda. */
  NO_CONTACT = 'no_contact',
  /** Noto‘g‘ri kiritilgan yoki dublikat. */
  ENTRY_ERROR = 'entry_error',
  /** Manzil, zona, kirish — olib kelish/yetkazish imkonsiz. */
  LOGISTICS = 'logistics',
  /** Natijadan norozi (ko‘pincha topshirishda: dog‘, hid, shikast). */
  QUALITY = 'quality',
  OTHER = 'other',
}

export const CANCEL_REASON_CATEGORIES: CancelReasonCategory[] = [
  CancelReasonCategory.CUSTOMER_REFUSED,
  CancelReasonCategory.PRICE,
  CancelReasonCategory.SCHEDULE,
  CancelReasonCategory.NO_CONTACT,
  CancelReasonCategory.ENTRY_ERROR,
  CancelReasonCategory.LOGISTICS,
  CancelReasonCategory.QUALITY,
  CancelReasonCategory.OTHER,
];

/**
 * Buxgalteriya defteri (general ledger) hisoblari.
 * Har pul harakati ikki tomonlama (debit/credit) yoziladi; hisob balansi
 * shu hisobga tegishli debit − credit (yoki teskarisi, hisob turiga qarab).
 *
 * Faza 1 — cash-basis bilan mos (mavjud hisobotlar o'zgarmaydi):
 * pul (cash/click) + daromad + chiqim + xodim majburiyati.
 * Debitor (mijoz qarzi) memo sifatida `customers.debt_balance` da qoladi.
 */
export enum LedgerAccount {
  /** Naqd sandiq (aktiv). */
  CASH = 'cash',
  /** Click/e-wallet qoldig'i (aktiv). */
  CLICK = 'click',
  /** Rahmat (Multicard) hisobidagi, hali bankka o'tmagan pul (aktiv). */
  RAHMAT = 'rahmat',
  /** Bank/seyf: kassadan inkassatsiya qilingan naqd (aktiv). */
  BANK = 'bank',
  /** Xizmat daromadi (kirim) — cash-basis: to'lov tushganda tan olinadi. */
  REVENUE = 'revenue',
  /** Operatsion chiqim (suv, elektr, ijara, kimyo va h.k.) — xarajat. */
  OPERATING_EXPENSE = 'operating_expense',
  /** Ish haqi xarajati (accrual — payroll yopilganda) — xarajat. */
  SALARY_EXPENSE = 'salary_expense',
  /** Xodim oldidagi majburiyat (passiv): hisoblangan − berilgan. */
  EMPLOYEE_PAYABLE = 'employee_payable',
  /**
   * Kassa farqi — kun yopilganda sanalgan naqd bilan tizim hisobi orasidagi
   * farq (debit = kamomad, credit = ortiqcha). Daromad yoki chiqimga
   * aralashtirilmaydi: «Tushum» to'lovlar yig'indisiga teng qolishi kerak.
   */
  CASH_OVER_SHORT = 'cash_over_short',
  /**
   * Bank kartalari (aktiv). Qaysi karta ekani qatordagi `place_id` da —
   * har karta alohida pul joyi. Mijoz kartaga o'tkazgan pul va kartadan
   * berilgan oylik/chiqim shu yerda.
   */
  CARD = 'card',
  /**
   * Boshlang'ich qoldiq manbasi (passiv/kapital): korxona tizimni
   * ishlata boshlaganda kassa, karta va bankda ALLAQACHON bo'lgan pul.
   * Daromad EMAS — aks holda birinchi kun «tushum» soxta ko'payardi.
   */
  OPENING_EQUITY = 'opening_equity',
  /**
   * Rahbar (ta'sischi) bilan hisob (kapital): rahbar korxonadan olgan pul
   * (debit) va korxonaga kiritgan pul (credit). Xarajat ham, daromad ham
   * EMAS — aks holda rahbar o'ziga pul olgan oyda korxona «zarar ko'rgan»,
   * pul kiritgan oyda esa «foyda qilgan» bo'lib chiqardi.
   */
  OWNER_EQUITY = 'owner_equity',
}

/** Hisobning normal tomoni — balansni to'g'ri ishorada hisoblash uchun. */
export enum LedgerNormalSide {
  DEBIT = 'debit',
  CREDIT = 'credit',
}

/** Har bir hisobning normal tomoni (aktiv/xarajat = debit; passiv/daromad = credit). */
export const LEDGER_ACCOUNT_NORMAL_SIDE: Record<
  LedgerAccount,
  LedgerNormalSide
> = {
  [LedgerAccount.CASH]: LedgerNormalSide.DEBIT,
  [LedgerAccount.CLICK]: LedgerNormalSide.DEBIT,
  [LedgerAccount.RAHMAT]: LedgerNormalSide.DEBIT,
  [LedgerAccount.BANK]: LedgerNormalSide.DEBIT,
  [LedgerAccount.OPERATING_EXPENSE]: LedgerNormalSide.DEBIT,
  [LedgerAccount.SALARY_EXPENSE]: LedgerNormalSide.DEBIT,
  [LedgerAccount.REVENUE]: LedgerNormalSide.CREDIT,
  [LedgerAccount.EMPLOYEE_PAYABLE]: LedgerNormalSide.CREDIT,
  // Kamomad (debit) — xarajatga o'xshash, shuning uchun debit-normal.
  [LedgerAccount.CASH_OVER_SHORT]: LedgerNormalSide.DEBIT,
  [LedgerAccount.CARD]: LedgerNormalSide.DEBIT,
  [LedgerAccount.OPENING_EQUITY]: LedgerNormalSide.CREDIT,
  [LedgerAccount.OWNER_EQUITY]: LedgerNormalSide.CREDIT,
};

/** To'lov usulini pul hisobiga bog'laydi. */
export const PAYMENT_METHOD_LEDGER_ACCOUNT: Record<
  PaymentMethod,
  LedgerAccount
> = {
  [PaymentMethod.CASH]: LedgerAccount.CASH,
  [PaymentMethod.CLICK]: LedgerAccount.CLICK,
  [PaymentMethod.RAHMAT]: LedgerAccount.RAHMAT,
};

/** Defter yozuvining moliyaviy hodisa turi (audit/filtr uchun). */
export enum LedgerEntryType {
  /** Buyurtma/avans/qarz to'lovi tasdiqlandi (pul tushdi). */
  PAYMENT = 'payment',
  /** To'lov qaytarildi (refund). */
  REFUND = 'refund',
  /** Operatsion chiqim tasdiqlandi. */
  EXPENSE = 'expense',
  /** Ish haqi hisoblandi (payroll yopildi). */
  SALARY_ACCRUAL = 'salary_accrual',
  /** Xodimga pul berildi (avans/hisob-kitob/qaytarish). */
  EMPLOYEE_PAYMENT = 'employee_payment',
  /** Bonus (qo'lda tuzatish). */
  ADJUSTMENT = 'adjustment',
  /** Inkassatsiya — kassadan naqd bank/seyfga o'tkazildi. */
  ENCASHMENT = 'encashment',
  /** Kun yopilganda sanalgan naqd ≠ tizim hisobi (kamomad/ortiqcha). */
  CASH_DIFFERENCE = 'cash_difference',
  /** Pul joylari orasidagi o'tkazma (kassir → rahbar, kassa → bank …). */
  TRANSFER = 'transfer',
  /** Boshlang'ich qoldiq — tizimga kirishdan oldin joyda bo'lgan pul. */
  OPENING = 'opening',
  /** Rahbar korxonadan pul oldi (foydadan ulush). */
  OWNER_DRAW = 'owner_draw',
  /** Rahbar korxonaga o'z pulini kiritdi. */
  OWNER_CONTRIBUTION = 'owner_contribution',
  /** Qo'lda tuzatish/ochilish qoldig'i. */
  MANUAL = 'manual',
}

/** Defter yozuvi qaysi manba jadvalga bog'langani. */
export enum LedgerRefType {
  PAYMENT = 'payment',
  EXPENSE = 'expense',
  PAYROLL = 'payroll',
  EMPLOYEE_PAYMENT = 'employee_payment',
  PAYROLL_ADJUSTMENT = 'payroll_adjustment',
  ORDER = 'order',
  CASH_CLOSE = 'cash_close',
  MONEY_TRANSFER = 'money_transfer',
  /** Pul joyining o'zi — boshlang'ich qoldiq yozuvi. */
  MONEY_PLACE = 'money_place',
  /** Rahbar pul oldi / kiritdi (`owner_movements`). */
  OWNER_MOVEMENT = 'owner_movement',
  /** Smena topshirishdagi sanoq farqi (`cash_shift_counts`). */
  CASH_SHIFT = 'cash_shift',
  MANUAL = 'manual',
}

/**
 * Pul joyi — pul JISMONAN qayerda turgani. Daftardagi «Naqd» hisobi
 * bitta, lekin uning har qatori qaysi kassada ekani (`place_id`) bilan
 * yoziladi: «qaysi pul kimda?» degan savolga shu javob beradi.
 */
export enum MoneyPlaceKind {
  /** Kassir kassasi (`user_id` — egasi) yoki umumiy «Asosiy kassa» (egasiz). */
  CASH_DRAWER = 'cash_drawer',
  /** Rahbar kassasi — rahbarga topshirilgan naqd. Tizimda QOLADI. */
  OWNER_CASH = 'owner_cash',
  /** Bank hisobi (daftarda `bank`). */
  BANK = 'bank',
  /**
   * Bank kartasi (daftarda `card` + `place_id`). Qo'lda qo'shiladi (nomi
   * bilan: «Humo •1234»), egasi ixtiyoriy — karta kimning qo'lida.
   */
  CARD = 'card',
  /**
   * Click merchant hisobi (daftarda `click`) — onlayn to'lovlar shu yerga
   * tushadi va Click uni komissiyani ushlab bankka o'tkazadi. Korxonada
   * bitta, o'zi ochiladi.
   */
  CLICK = 'click',
  /** Rahmat hisobi (daftarda `rahmat`) — Click bilan bir xil qoidada. */
  RAHMAT = 'rahmat',
}

/**
 * Rahbarning korxona puli bilan harakati. Ikkalasi ham foyda-zararga
 * TA'SIR QILMAYDI — faqat pul joyidagi qoldiqni o'zgartiradi.
 */
export enum OwnerMovementKind {
  /** Rahbar korxonadan pul oldi. */
  DRAW = 'draw',
  /** Rahbar korxonaga pul kiritdi. */
  CONTRIBUTION = 'contribution',
}

/** Pul joylari orasidagi o'tkazma holati — oluvchi tasdiqlaguncha `pending`. */
export enum MoneyTransferStatus {
  PENDING = 'pending',
  CONFIRMED = 'confirmed',
  REJECTED = 'rejected',
  CANCELLED = 'cancelled',
}

/**
 * Smena topshirish holati: ketayotgan kassir sanadi (`pending`), kelayotgani
 * qabul qildi / rad etdi; sanagan odam o'zi bekor qilishi mumkin.
 */
export enum CashShiftStatus {
  PENDING = 'pending',
  ACCEPTED = 'accepted',
  REJECTED = 'rejected',
  CANCELLED = 'cancelled',
}

/** Moliyaviy audit jurnalidagi yozuv turi (qaysi jadval). */
export enum FinancialAuditEntityType {
  EXPENSE = 'expense',
  EMPLOYEE_PAYMENT = 'employee_payment',
  PAYROLL_ADJUSTMENT = 'payroll_adjustment',
  PAYMENT = 'payment',
}

/** Moliyaviy audit jurnalidagi amal turi. */
export enum FinancialAuditAction {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  APPROVE = 'approve',
  REJECT = 'reject',
  REFUND = 'refund',
}

/** Konfiguratsiya / mijoz auditi (domain) — qaysi obyekt. */
export enum DomainAuditEntityType {
  COMPANY = 'company',
  SUBSCRIPTION = 'subscription',
  SERVICE = 'service',
  PAYROLL_SETTINGS = 'payroll_settings',
  COMPENSATION_PLAN = 'compensation_plan',
  CUSTOMER = 'customer',
  /** Ichki tartib-qoidalar matni (kim, qaysi bo'limni, nimadan nimaga). */
  COMPANY_RULES = 'company_rules',
}

/** Domain audit amali. */
export enum DomainAuditAction {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
}

/**
 * Xavfsizlik auditi hodisalari: autentifikatsiya, parol, xodim boshqaruvi.
 * Append-only jurnal — kim, qachon, qayerdan (IP/UA).
 */
export enum SecurityAuditEvent {
  LOGIN_SUCCESS = 'login_success',
  LOGIN_FAILURE = 'login_failure',
  PASSWORD_CHANGE = 'password_change',
  PASSWORD_RESET_REQUEST = 'password_reset_request',
  PASSWORD_RESET_SUCCESS = 'password_reset_success',
  PASSWORD_RESET_FAILURE = 'password_reset_failure',
  USER_CREATED = 'user_created',
  USER_UPDATED = 'user_updated',
  USER_DELETED = 'user_deleted',
  USER_PASSWORD_RESET = 'user_password_reset',
  /** Rahbar xodimning yuz izini kiritdi yoki almashtirdi. */
  FACE_ENROLLED = 'face_enrolled',
  /** Rahbar xodimning yuz izini o'chirdi. */
  FACE_REMOVED = 'face_removed',
  /**
   * Qurilma sessiyasi qo'lda yopildi (o'zi yoki rahbar «Chiqarish» bosdi).
   * Parol o'zgarganda yopilganlar bu yerga alohida yozilmaydi — ularning
   * soni parol hodisasining o'z `metadata.revokedSessions` ida turadi.
   */
  SESSION_REVOKED = 'session_revoked',
}

/**
 * Qurilma sessiyasi nega yopildi (`user_sessions.revoked_reason`).
 * Bazada `varchar` — ro'yxat kengayganda migratsiya kerak bo'lmasin.
 */
export enum SessionRevokeReason {
  /** Odam shu qurilmada «Chiqish» bosdi. */
  LOGOUT = 'logout',
  /** Odam boshqa qurilmasini o'z ro'yxatidan chiqardi. */
  SELF = 'self',
  /** Rahbar xodimning qurilmasini chiqardi. */
  ADMIN = 'admin',
  /** Odam parolini o'zgartirdi — joriy qurilmadan boshqasi yopiladi. */
  PASSWORD_CHANGE = 'password_change',
  /** Parol SMS orqali tiklandi — hammasi yopiladi. */
  PASSWORD_RESET = 'password_reset',
  /** Rahbar (yoki platforma) xodimga yangi parol berdi. */
  ADMIN_PASSWORD_RESET = 'admin_password_reset',
  /** Hisob bloklandi yoki xodim ishdan bo'shatildi. */
  DEACTIVATED = 'deactivated',
  /** Lavozimi o'zgardi — eski ruxsatli token ishlamasin. */
  ROLE_CHANGED = 'role_changed',
}

/**
 * IP telefoniya provayderi. Har korxona o'zinikini tanlaydi — yadro kod
 * provayderdan mustaqil, farq faqat adapterda (`modules/telephony/providers`).
 */
export enum TelephonyProviderKind {
  ZADARMA = 'zadarma',
}

/** Qo'ng'iroq yo'nalishi. */
export enum CallDirection {
  /** Tashqaridan korxonaga. */
  INCOMING = 'incoming',
  /** Korxonadan tashqariga. */
  OUTGOING = 'outgoing',
  /** Xodimdan xodimga (ichki raqamlar orasida). */
  INTERNAL = 'internal',
}

/** Qo'ng'iroq holati. `RINGING` — hali tugamagan. */
export enum CallStatus {
  RINGING = 'ringing',
  ANSWERED = 'answered',
  MISSED = 'missed',
  BUSY = 'busy',
  CANCELLED = 'cancelled',
  FAILED = 'failed',
}

export const ORDER_STATUS_FLOW: OrderLifecycleStatus[] = [
  OrderLifecycleStatus.PENDING,
  OrderLifecycleStatus.IN_TRANSIT,
  OrderLifecycleStatus.QUEUED,
  OrderLifecycleStatus.WASHING,
  OrderLifecycleStatus.WASHED,
  OrderLifecycleStatus.PACKAGING,
  OrderLifecycleStatus.PACKAGED,
  OrderLifecycleStatus.READY_FOR_DELIVERY,
  OrderLifecycleStatus.OUT_FOR_DELIVERY,
  OrderLifecycleStatus.COMPLETED,
];

/**
 * Hodisa navbati (outbox) qatorining holati.
 * `processing` — kimdir egallab ishlayapti; qotib qolgani zaxira yo'lda
 * `next_attempt_at` o'tgach qayta olinadi.
 */
export enum OutboxStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  DELIVERED = 'delivered',
  /** Urinishlar tugadi — qo'lda ko'rib chiqish uchun qoladi (dead letter). */
  FAILED = 'failed',
}
