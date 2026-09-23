import type { AccountsPeriod, PeriodSummary } from './period-summary';
export type PayModel = 'per_unit' | 'percent';
export type WageType = 'monthly' | 'daily' | 'none';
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
  payModel: PayModel;
  washerPercent: string;
  packagerPercent: string;
  onSiteWasherPercent: string;
  driverPickupPercent: string;
  driverDeliveryPercent: string;
  operatorCommissionPercent: string;
  operatorPerOrder: string;
  operatorMinOrderAmount: string;
  /** Haftalik ritm kuni: 1 = dushanba … 7 = yakshanba. */
  payoutWeekday: number;
  /** Oylik ritm kuni (qisqa oyda oxirgi kunga qisiladi). */
  payoutDay: number;
  /** «Faqat ish» xodimlariga pul qachon (maosh turiga qarab qoldirilganlar). */
  workOnlyPayoutRhythm: PayoutRhythm;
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
  payModel: PayModel;
  percent: number;
  driverPickupPercent: number;
  driverDeliveryPercent: number;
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
}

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
  payModel: PayModel | null;
  percent: string;
  driverPickupPercent: string;
  driverDeliveryPercent: string;
  operatorCommissionPercent: string;
  operatorPerOrder: string;
  operatorMinOrderAmount: string;
  resolved: CompensationPlanResolved;
  /** Yuvuvchi/qadoqlovchi uchun xizmat bo'yicha tariflar. Boshqa rollarda bo'sh. */
  serviceRates?: CompensationServiceRate[];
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

/** Xodimning birlashtirilgan jarima jurnalidagi bitta yozuv. */
export interface MyPenaltyItem {
  id: string;
  source: 'liability' | 'rewash' | 'manual' | 'discrepancy';
  penaltyType: string;
  amount: string;
  status: 'open' | 'settled' | 'recorded';
  note: string | null;
  orderId: string | null;
  orderNumber: number | null;
  customerName: string | null;
  serviceName: string | null;
  createdAt: string;
  settledAt: string | null;
  settlementMethod: string | null;
  /** Jarimani yozgan / rad etgan / qaytargan xodim. */
  recordedByName: string | null;
  recordedByRole: string | null;
  rejectReason: string | null;
  locked: boolean;
}

export interface MyPenaltiesResponse {
  workerId: string;
  workerName: string;
  role: WorkRole;
  summary: {
    openCount: number;
    openTotal: string;
    recordedTotal: string;
    settledTotal: string;
    total: string;
    liabilityCount: number;
    rewashCount: number;
    manualCount: number;
  };
  items: MyPenaltyItem[];
}

/** Ish qayd etilgan kun (davomat emas). */
export type WorkerActivityKind =
  | 'wash'
  | 'pack'
  | 'on_site'
  | 'pickup'
  | 'delivery'
  | 'operator'
  | 'calendar';

export interface WorkerActivityDay {
  date: string;
  kinds: WorkerActivityKind[];
  workLogCount: number;
  washCount: number;
  packCount: number;
  onSiteCount: number;
  pickupCount: number;
  deliveryCount: number;
  orderCount: number;
  /** Shu kun allaqachon yopilgan payrollda. */
  closed: boolean;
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
  openDayCount: number;
  days: WorkerActivityDay[];
}

/**
 * «Bugun kimga to'lash kerak» — ro'yxatni RITM tuzadi, yopish emas.
 * Qoldiq allaqachon jonli, ya'ni pul berish uchun davrni yopish shart
 * emas. Qoldig'i musbat bo'lmagan xodim ro'yxatga kirmaydi.
 */
export interface PaydayRow extends EmployeeAccountRow {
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
  /** Qaysi to'lov kuni o'tkazib yuborilgan (`overdue` bo'lsa). */
  missedDay: string | null;
  /**
   * Shu to'lov qaysi kungacha bo'lgan ish uchun (oylikda — o'tgan oy
   * oxiri, haftalikda — kecha). Kunlikda `null`.
   */
  periodEnd: string | null;
  /**
   * Qoldiqning O'SHA kundan KEYIN ishlab topilgan qismi. Kassir
   * «sentabr uchun to'ladim» deb o'ylab oktabr ulushini ham berib
   * yubormasin uchun ALOHIDA ko'rsatiladi.
   */
  earnedSincePeriodEnd: string;
}

export interface PaydayResult {
  /** `YYYY-MM-DD` — biznes kuni. */
  date: string;
  schedule: { weekday: number; dayOfMonth: number };
  rows: PaydayRow[];
  dueCount: number;
  total: string;
  /** To'lov kuni o'tib ketgan, hali to'lanmaganlar. */
  overdueCount: number;
  overdueTotal: string;
}
