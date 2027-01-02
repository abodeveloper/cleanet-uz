import type { AccountsPeriod, PeriodSummary } from './period-summary';
/**
 * Sex ishi endi FAQAT `per_unit`. `percent` — ESKI (foizli) ish yozuvlari
 * va hisobotlardagi tarix uchun qoladi; yangi sozlama bo'lmaydi.
 */
export type PayModel = 'per_unit' | 'percent';
/**
 * `daily_fixed` — kunlik stavka HAR KUNI; `daily` — faqat ish qilingan kuni;
 * `none` — faqat ish haqi; `monthly` — eski oklad (faqat tarix).
 */
export type WageType = 'daily_fixed' | 'daily' | 'none' | 'monthly';
/**
 * Pul QACHON beriladi. Default maosh turidan kelib chiqadi, qo'lda tanlov
 * faqat istisno uchun. Hisob-kitobga tegmaydi: ritm faqat «bugun kimga
 * to'lash kerak» ro'yxatini tuzadi. `on_demand` — eski qiymat, tanlanmaydi.
 */
export type PayoutRhythm =
  | 'daily'
  | 'weekly'
  | 'semi_monthly'
  | 'monthly'
  | 'on_demand';
export type PayrollScope = 'period' | 'worker';
export type RewashPenaltyMode =
  | 'per_return'
  | 'free_quota'
  | 'rate_threshold'
  | 'flat_if_any';
export type WorkRole =
  | 'washer'
  | 'packager'
  | 'on_site_washer'
  | 'driver'
  | 'operator'
  | 'manager'
  | 'cashier'
  | 'company_admin';

export interface PayrollSettings {
  driverPickupPercent: string;
  driverDeliveryPercent: string;
  /** Safar uchun qat'iy summa (so'm) — safar kuni yoziladi. */
  driverPickupFee: string;
  driverDeliveryFee: string;
  operatorCommissionPercent: string;
  operatorPerOrder: string;
  operatorMinOrderAmount: string;
  /** Haftalik ritm kuni: 1 = dushanba … 7 = yakshanba. */
  payoutWeekday: number;
  /** Oylik ritm kuni (qisqa oyda oxirgi kunga qisiladi). */
  payoutDay: number;
  /**
   * ISH BO'YICHA HAQ qachon beriladi — HAMMA xodim uchun (asosiy maosh
   * o'z turiga qarab: kunlik — istalgan kuni, oylik — oyda bir marta).
   */
  workPayoutRhythm: PayoutRhythm;
  rewashPenaltyMode: RewashPenaltyMode;
  rewashPenaltyEnabled: boolean;
  rewashPenaltyFixed: string;
  rewashFreeQuota: number;
  rewashRateThresholdPercent: string;
  /** Sexda topilgan: yuvuvchi ulushi % (qadoqlovchi = 100 − bu). */
  rewashSplitInternalWasherPercent: string;
  /** Mijozdan qaytgan: yuvuvchi ulushi % (qadoqlovchi = 100 − bu). */
  rewashSplitClientWasherPercent: string;
}

export interface CompensationPlanResolved {
  wageType: WageType;
  baseMonthly: number;
  dailyRate: number;
  workRatesEnabled: boolean;
  driverPickupPercent: number;
  driverDeliveryPercent: number;
  driverPickupFee: number;
  driverDeliveryFee: number;
  operatorCommissionPercent: number;
  operatorPerOrder: number;
  operatorMinOrderAmount: number;
}

/** Xodim ko'radigan xizmat tarifi. */
export interface CompensationServiceRate {
  serviceId: string;
  serviceName: string;
  unitType: 'sq_meter' | 'piece' | 'kg';
  rate: number;
  /** Kompaniya katalogidagi stavka (solishtirish uchun). */
  companyRate?: number;
  /** Shu xodim uchun alohida belgilangan. */
  overridden?: boolean;
  /** Menejer: qadoqlash stavkasi. */
  packRate?: number;
  companyPackRate?: number;
  packOverridden?: boolean;
  /** Buyum turi, turi nomi va bo'limi — ro'yxatni guruhlash uchun. Eski serverda yo'q. */
  kindKey?: string;
  kindName?: string;
  itemKind?: string;
  variantName?: string | null;
  washLineId?: string | null;
}

/** Yuvish bo'limi; `own` — xodim shu yerda yuvadi yoki qadoqlaydi. */
export type RateLine = { id: string; name: string | null; own: boolean };

/** Admin ko'rinishi: xizmat va rollar uchun tariflar. */
export interface ServiceRateRow {
  serviceId: string;
  serviceName: string;
  unitType: 'sq_meter' | 'piece' | 'kg';
  fulfillmentScope?: 'workshop' | 'on_site' | 'both';
  washerRate: number;
  packagerRate: number;
  onSiteWasherRate: number;
}

export interface ServiceRatesResult {
  rows: ServiceRateRow[];
  /** Tarifi to'liq belgilanmagan xizmatlar soni. */
  missing: number;
}

export interface CompensationPlan {
  id?: string;
  workerId: string;
  workerName: string;
  workerRole: WorkRole;
  wageType: WageType;
  /** `null` — «Maosh turiga qarab» (default); qiymat faqat istisno uchun. */
  payoutRhythm: PayoutRhythm | null;
  baseMonthly: string;
  dailyRate: string;
  inheritRates: boolean;
  /** false — faqat asosiy maosh; ish bo‘yicha haq yo‘q. */
  workRatesEnabled: boolean;
  driverPickupPercent: string;
  driverDeliveryPercent: string;
  /** Safar uchun qat'iy summa (so'm) — safar kuni yoziladi. */
  driverPickupFee: string;
  driverDeliveryFee: string;
  operatorCommissionPercent: string;
  operatorPerOrder: string;
  operatorMinOrderAmount: string;
  resolved: CompensationPlanResolved;
  /**
   * Rahbar rejani saqlagan payt. Bo'sh — reja tizim yaratgan nol stavkali
   * qator, xodim ishga qo'yilmaydi.
   */
  configuredAt?: string | null;
  /** Yuvuvchi/qadoqlovchi uchun xizmat bo'yicha tariflar. Boshqa rollarda bo'sh. */
  /** Ikkala sex ishi: `rate` — yuvish, `packRate` — qadoqlash. Eski serverda yo'q. */
  dualLabor?: boolean;
  serviceRates?: CompensationServiceRate[];
  /** Bo'limlar (bo'sh — bo'lim ochilmagan yoki tsex xodimi emas). */
  rateLines?: RateLine[];
  /** Qo'shimcha ishlar haqi: «Dazmol: Parda». Haydovchida — uydagilari, donaga. */
  workRates?: { id: string; name: string; unitType: string; rate: number }[];
}

export interface PayrollPenaltyLine {
  workLogId: string;
  orderId: string;
  orderNumber: number;
  serviceName: string;
  reason: string | null;
  /** Asosiy qayta yuvish turi (stain, odor, …). */
  category?: string | null;
  extraCategories?: string[];
  returnedAt: string;
  share: string;
  amount: string;
  workerId: string;
  workerName: string;
  /** Qaysi sozlama rejimi bo‘yicha hisoblangan. */
  ruleMode?: RewashPenaltyMode | null;
  ruleFixedAmount?: string | null;
  workerRewashRate?: number | null;
  ruleThresholdPercent?: number | null;
  ruleFreeQuota?: number | null;
  returnedByRole?: string | null;
  returnedByName?: string | null;
  returnSource?: 'client' | 'shop' | null;
  /** Yopilgan oylikdan qotgan summa. */
  locked?: boolean;
  /** Yopilgan oylik id (ochiqda null). */
  payrollId?: string | null;
  periodFrom?: string | null;
  periodTo?: string | null;
}

export interface PayrollPreviewRow {
  workerId: string;
  workerName: string;
  role: WorkRole;
  workCount: string;
  totalMeasure: string;
  workDays?: number;
  baseAmount: string;
  variableAmount: string;
  bonusAmount: string;
  /** Jami jarima — quyidagi ikkitasining yig'indisi. */
  penaltyAmount: string;
  /** Shundan: qayta yuvish jarimasi. */
  rewashPenaltyAmount?: string;
  /** Shundan: kechish (waiver) jarimasi. */
  waiverPenaltyAmount?: string;
  rewashCount: string;
  earned: string;
}

/**
 * To'lov guruhi — bir xil jadval bilan yopiladigan xodimlar.
 * `monthly` (oklad) faqat to'liq oy bo'yicha; `daily` va `work_only`
 * istalgan oraliqda. Oxirgi ikkisining hisob qoidasi bir xil, lekin
 * ular alohida kunlarda yopilishi mumkin.
 */
export type PayGroup = 'monthly' | 'daily' | 'work_only';

/**
 * Asosiy haqning bir xil tarifli BO'LAGI — «1–9 sentabr · 100 000 × 9 kun».
 * Bo'lak chegarasi: tarif o'zgarishi, haq turining o'zgarishi va oylikda
 * OY chegarasi.
 */
export interface BaseRateSegment {
  from: string;
  to: string;
  wageType: WageType;
  /** Kunlikda — kunlik tarif; oylikda — oylik oklad. */
  rate: string;
  /** Kunlikda — ISHLANGAN kun; oylikda — davrdagi kun. */
  days: number;
  amount: string;
}

/** Asosiy tarifning bitta yozuvi — qaysi kundan qancha. */
export interface BaseRateHistoryRow {
  id: string;
  wageType: WageType;
  baseMonthly: string;
  dailyRate: string;
  /** `YYYY-MM-DD` — shu kundan amal qiladi. */
  effectiveFrom: string;
  note: string | null;
  createdByName: string | null;
  createdAt: string;
}

export interface BaseRateHistory {
  /**
   * Oxirgi yopilgan davr oxiri (`YYYY-MM-DD`) yoki `null`.
   * Tanlangan sana shundan oldin bo'lsa, o'sha hujjatlar O'ZGARMAYDI.
   */
  lastClosedPeriodTo: string | null;
  rates: BaseRateHistoryRow[];
}

export interface PayrollPreview {
  from: string;
  to: string;
  scope?: PayrollScope;
  workerId?: string | null;
  payGroup?: PayGroup | null;
  /**
   * Har guruhda nechta faol xodim — tanlov faqat ikkalasi bo'lsa chiqadi.
   * `work` guruhi ichida tarkib ham keladi: kunlik va «faqat ish».
   */
  payGroupCounts?: {
    monthly: number;
    daily: number;
    workOnly: number;
  };
  total: string;
  workerCount: number;
  /** Yetkazilmagan buyurtmalardagi ochiq ish — bu yopishga kirmaydi. */
  pendingCompletion?: {
    orderCount: number;
    workLogCount: number;
    pickupOrderCount: number;
    deliveryOrderCount: number;
    operatorOrderCount: number;
  };
  rewashPenaltyMode?: RewashPenaltyMode;
  rewashPenaltyFixed?: string;
  rewashSplitInternalWasherPercent?: string;
  rewashSplitClientWasherPercent?: string;
  penaltyLines?: PayrollPenaltyLine[];
  rows: PayrollPreviewRow[];
  /**
   * Davrda yozilgan jarimalar — yopishga KIRMAYDI, faqat kontekst
   * (ular hisobdan yuzaga kelgan paytda ayirilgan).
   */
  periodPenalties?: { count: number; total: string };
}

export interface PayrollListItem {
  /**
   * Qaysi to'lov guruhi yopilgan. `null` — guruh tanlanmagan eski yozuv
   * (hamma xodim bitta yopishda edi); u HAMMA guruh bilan kesishadi.
   * `'work'` — eski birlashgan guruh (kunlik + faqat ish).
   */
  payGroup?: PayGroup | 'work' | null;
  id: string;
  periodFrom: string;
  periodTo: string;
  scope: PayrollScope;
  status: 'draft' | 'finalized' | 'voided';
  totalAmount: string;
  workLogCount: number;
  workerCount: number;
  workerIds?: string[];
  workerNames?: string[];
  createdByName: string | null;
  voidedAt: string | null;
  voidedByName: string | null;
  voidReason: string | null;
  createdAt: string;
}

export interface PayrollEntry {
  workerId: string;
  workerName: string;
  role: WorkRole;
  workCount: string;
  totalMeasure: string;
  baseAmount: string;
  variableAmount: string;
  bonusAmount: string;
  penaltyAmount: string;
  rewashCount: string;
  earnedAmount: string;
}

export interface PayrollDetail extends PayrollListItem {
  entries: PayrollEntry[];
  rewashPenaltyMode?: RewashPenaltyMode;
  rewashPenaltyFixed?: string;
  rewashSplitInternalWasherPercent?: string;
  rewashSplitClientWasherPercent?: string;
  penaltyLines?: PayrollPenaltyLine[];
}

export type PaymentType = 'advance' | 'settlement' | 'reimbursement';
export type AdjustmentType = 'bonus' | 'penalty';

export interface EmployeeAccountRow {
  workerId: string;
  workerName: string;
  role: WorkRole;
  /**
   * Ishdan ketgan kun (oxirgi ish kuni) — ochiq ish davri bo'lmasa.
   * Qator ro'yxatda QOLADI: qoldiq yakuniy hisob, uni berish kerak.
   */
  leftOn?: string | null;
  accrued: string;
  /** Hali YOPILMAGAN oraliqda to'plangan haq — qoldiqqa kiradi. */
  pending: string;
  /** Ishlab topgani: muhrlangan + hali muhrlanmagan (kvitansiya uchun). */
  earned: string;
  /** Mukofotlar jami. */
  bonusTotal: string;
  /** Jarimalar jami (musbat son). */
  penaltyTotal: string;
  /** Xodim o'z cho'ntagidan to'lagan xarajatlar jami — qoldiqqa kiradi. */
  pocketExpensesTotal: string;
  reimbursable: string;
  paid: string;
  /** HAR DOIM bugungi qoldiq — davr tanlovidan qat'i nazar. */
  balance: string;
  /** Tanlangan davr (oy yoki «Hammasi») tenglamasi. */
  period: PeriodSummary | null;
}

export interface EmployeeAccounts {
  totalOwedToWorkers: string;
  period: AccountsPeriod | null;
  rows: EmployeeAccountRow[];
}

export interface AccountTransaction {
  id: string;
  kind:
    | 'accrual'
    | 'advance'
    | 'settlement'
    | 'reimbursement'
    | 'expense_due'
    | 'bonus'
    | 'penalty'
    /**
     * Naqd berilgan mukofotning to'lovi. Saqlashda u «hisob-kitob»,
     * lekin qarz yopilmagan — shuning uchun ekranda alohida.
     */
    | 'bonus_payout';
  amount: string;
  date: string;
  note: string | null;
  payrollId?: string | null;
  periodFrom?: string | null;
  periodTo?: string | null;
  baseAmount?: string | null;
  variableAmount?: string | null;
  bonusAmount?: string | null;
  penaltyAmount?: string | null;
  rewashCount?: string | null;
  /** Jarima yozuvi bo'lsa — turi. */
  penaltyType?: string | null;
  /** Mukofot yozuvi bo'lsa — naqd berilganmi (to'lov qatori bor). */
  paidInCash?: boolean;
}

export interface WorkerPayBreakdownApi {
  from: string;
  to: string;
  workerId: string;
  workerName: string;
  role: WorkRole;
  /** Faqat yuvuvchi/qadoqlovchi — qayta yuvish jarimasi tegishli. */
  rewashApplicable: boolean;
  /**
   * Asosiy haq bo'laklari — tarif davr o'rtasida o'zgargan yoki davr bir
   * necha oyga cho'zilgan bo'lsa bir nechta.
   */
  baseSegments?: BaseRateSegment[];
  composition: {
    baseAmount: string;
    variableAmount: string;
    payrollBonus: string;
    rewashPenalty: string;
    earned: string;
    adjustmentBonus: string;
    adjustmentPenalty: string;
    paidAdvance: string;
    paidSettlement: string;
    paidReimbursement: string;
  };
  base: {
    wageType: WageType;
    baseMonthly: string;
    dailyRate: string;
    workDays: number;
    periodDays: number;
    daysInMonth: number;
    prorateRatio: string | null;
  };
  rewashPenaltyMode: RewashPenaltyMode | null;
  rewashPenaltyFixed: string | null;
  rewashFreeQuota?: number | null;
  rewashRateThresholdPercent?: string | null;
  rewashSplitInternalWasherPercent?: string | null;
  rewashSplitClientWasherPercent?: string | null;
  rewashCount: string;
  penaltyLines: PayrollPenaltyLine[];
  adjustments: {
    id: string;
    type: AdjustmentType;
    amount: string;
    note: string | null;
    penaltyType: string | null;
    recordedAt: string;
    paidInCash: boolean;
  }[];
  payments: {
    id: string;
    type: PaymentType;
    amount: string;
    note: string | null;
    paidAt: string;
  }[];
}

export interface PocketExpenseRow {
  id: string;
  amount: string;
  reimbursedAmount: string;
  remainingDue: string;
  category: string;
  note: string | null;
  spentAt: string;
  reimbursedAt: string | null;
  status: 'open' | 'partial' | 'reimbursed';
}

export interface AccountBonusRow {
  id: string;
  amount: string;
  note: string | null;
  recordedAt: string;
  paidInCash: boolean;
}

export interface EmployeeAccountDetail {
  workerId: string;
  workerName: string;
  role: WorkRole;
  accrued: string;
  /** Hali YOPILMAGAN oraliqda to'plangan haq — qoldiqqa kiradi. */
  pending: string;
  /** Ishlab topgani: muhrlangan + hali muhrlanmagan (kvitansiya uchun). */
  earned: string;
  /** Mukofotlar jami. */
  bonusTotal: string;
  /** Jarimalar jami (musbat son). */
  penaltyTotal: string;
  reimbursable: string;
  /** Cho'ntak chiqimlarining JAMI — qoldiq formulasidagi had. */
  pocketExpensesTotal: string;
  paid: string;
  balance: string;
  unreimbursedExpenses: {
    id: string;
    amount: string;
    category: string;
    note: string | null;
    spentAt: string;
  }[];
  /** Tasdiqlangan cho‘ntak chiqimlari (to‘liq ro‘yxat). */
  pocketExpenses?: PocketExpenseRow[];
  /** Qo‘lda mukofotlar (to‘liq ro‘yxat). */
  bonuses?: AccountBonusRow[];
  transactions: AccountTransaction[];
}

export interface WorkerSelfSummary {
  from: string;
  to: string;
  role: 'worker' | 'driver';
  workCount: string;
  totalMeasure: string;
  measureSqm: string;
  measureKg: string;
  measurePiece: string;
  earned: string;
  baseAmount: string;
  variableAmount: string;
  bonusAmount: string;
  penaltyAmount: string;
  rewashRate: string;
  pickupCount: number;
  deliveryCount: number;
  orderCount: number;
}

/** Ish qayd etilgan kun (davomat emas). */
export type WorkerActivityKind =
  | 'wash'
  | 'pack'
  | 'on_site'
  | 'extra'
  | 'pickup'
  | 'delivery'
  | 'operator'
  /** «Faqat ishlagan kuni»: tizimda amal bajargan kun (ofis lavozimi). */
  | 'office'
  /** «Faqat ishlagan kuni»: davomat bilan kelgan kun (korxona yoqqan bo'lsa). */
  | 'attendance'
  /** Haq to'lanadigan ta'til kuni. */
  | 'leave'
  | 'calendar';

export interface WorkerActivityDay {
  date: string;
  kinds: WorkerActivityKind[];
  workLogCount: number;
  washCount: number;
  packCount: number;
  onSiteCount: number;
  /** Eski javobda yo'q. */
  extraCount?: number;
  pickupCount: number;
  deliveryCount: number;
  orderCount: number;
}

export interface WorkerActivityDaysResult {
  workerId: string;
  workerName: string;
  role: WorkRole;
  from: string;
  to: string;
  mode: 'activity' | 'calendar';
  wageType: WageType;
  dailyRate: string;
  dayCount: number;
  days: WorkerActivityDay[];
}

/**
 * «Bugun kimga to'lash kerak» — ro'yxatni RITM tuzadi, yopish emas.
 * Qoldiq allaqachon jonli, ya'ni pul berish uchun davrni yopish shart
 * emas. Qoldig'i musbat bo'lmagan xodim ro'yxatga kirmaydi.
 */
export interface PaydayRow extends EmployeeAccountRow {
  avatarUrl?: string | null;
  rhythm: PayoutRhythm;
  /** Oklad (oylik) xodimmi — avans faqat unda bor. */
  salaried?: boolean;
  /** Bugun to'lov kuni. */
  due: boolean;
  /**
   * To'lov kuni O'TIB KETGAN va o'shandan beri pul berilmagan.
   * Kunlik ritmda hech qachon `true` bo'lmaydi — u yerda har kun to'lov
   * kuni, ya'ni «kechikish» tushunchasi yo'q.
   */
  overdue: boolean;
  /** Eng eski o'tkazib yuborilgan to'lov kuni (`overdue` bo'lsa). */
  missedDay: string | null;
  /** Nechta to'lov kuni o'tkazib yuborilgan (bugun kirmaydi). */
  missedCount?: number;
  /** Oxirgi to'lov — kun va summa. */
  lastPayment?: { day: string; amount: string } | null;
  /**
   * BUGUN beriladigan summa — qoldiqdan hali muddati kelmagan qismlar
   * (joriy oy okladi, joriy hafta ish haqi) ayirilgan. Qoldiq (`balance`)
   * bilan farqi — keyingi to'lov kunlarida beriladigan pul.
   */
  payable: string;
  /** Oylikchida AVANS chegarasi — «Oylik» dan ortig'i avans (server). */
  salaryDue?: number | null;
  /**
   * Pul QISMLARI va har birining jadvali: asosiy maosh (o'z turiga
   * qarab) va ish haqi (korxona jadvali). Qator nima uchun to'lanayotganini
   * shu aytadi — «Ish haqi — 22–28 sentabr», «Oylik — sentabr».
   */
  parts: PaydayPart[];
}

export interface PaydayPart {
  kind: 'base' | 'work';
  rhythm: PayoutRhythm;
  /** Asosiy maosh qismida — maosh turi (kunlik + ish ham haftalik bo'ladi). */
  wage?: 'monthly' | 'daily' | null;
  due: boolean;
  overdue: boolean;
  missedDay: string | null;
  /** Shu qism qaysi kungacha bo'lgan ish uchun (kunlikda `null`). */
  periodEnd: string | null;
  /** Davr oxiridan KEYIN ishlangani — keyingi to'lov kunida beriladi. */
  later?: string;
  /** Keyingi to'lov kuni (bugundan keyin; kunlikda `null`). */
  nextDay?: string | null;
  /** Shu qism bo'yicha o'tkazib yuborilgan to'lov kunlari (bugun kirmaydi). */
  missedCount?: number;
  /** Birinchi o'tkazib yuborilgan to'lov kuni. */
  firstMissedDay?: string | null;
  /** `false` — hech qachon olmagan ish haqi: boshi noma'lum. */
  sinceKnown?: boolean;
}

/** Bugun berilgan to'lov — «Bugun berildi» bo'limi. */
export interface PaydayPaidRow {
  id: string;
  workerId: string;
  workerName: string;
  avatarUrl?: string | null;
  role: string | null;
  amount: string;
  type: PaymentType;
  paidAt: string;
  recordedByName: string | null;
  /** `null` — eski to'lov yoki o'ziga yozilgan: so'ralmagan. */
  receipt?: PayReceiptState | null;
}

export interface PaydayResult {
  /** `YYYY-MM-DD` — biznes kuni. */
  date: string;
  schedule: { weekday: number; dayOfMonth: number };
  /** Korxonaning ish haqi jadvali. */
  workRhythm: PayoutRhythm;
  rows: PaydayRow[];
  dueCount: number;
  total: string;
  /** To'lov kuni o'tib ketgan, hali to'lanmaganlar. */
  overdueCount: number;
  overdueTotal: string;
  /** Jami beriladigan — har qator bir marta. */
  grandTotal?: string;
  paidToday?: PaydayPaidRow[];
  paidTodayTotal?: string;
}

/** Xodim pulni olganini tasdiqlashi: `to_give` — rahbar «berilmagan» degan, `given` — «berilgan». */
export type PayReceiptState = 'waiting' | 'received' | 'not_received' | 'to_give' | 'given';

export interface PayReceipt {
  id: string;
  workerId: string;
  workerName: string;
  role: string;
  avatarUrl: string | null;
  giverName: string | null;
  amount: number;
  paidAt: string;
  isBonus: boolean;
  note: string | null;
  answerNote: string | null;
  decisionNote: string | null;
  state: PayReceiptState;
}

/** Kassirning o'ziga pul so'rovi — rahbar tasdiqlaguncha to'lov emas. */
export interface SelfPayoutRequest {
  id: string;
  workerId: string;
  workerName: string;
  role: string;
  avatarUrl: string | null;
  /** Boshqa kassir so'ragan bo'lsa — uning ismi. */
  requestedBy: string | null;
  kind: 'payment' | 'bonus';
  amount: number;
  paymentType: PaymentType | null;
  paidInCash: boolean;
  closedDay: boolean;
  sourcePlaceId: string | null;
  note: string | null;
  createdAt: string;
  /** Hozirgi qoldig'i — so'ralgan summa bilan solishtirish uchun. */
  balance: number;
}
