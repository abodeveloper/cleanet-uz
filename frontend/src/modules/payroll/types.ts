export type PayModel = 'per_unit' | 'percent';
export type WageType = 'monthly' | 'daily' | 'none';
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
  payModel: PayModel;
  percent: number;
  driverPickupPercent: number;
  driverDeliveryPercent: number;
  operatorCommissionPercent: number;
  operatorPerOrder: number;
  operatorMinOrderAmount: number;
  pendingBonus: number;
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
  baseMonthly: string;
  dailyRate: string;
  inheritRates: boolean;
  payModel: PayModel | null;
  percent: string;
  driverPickupPercent: string;
  driverDeliveryPercent: string;
  operatorCommissionPercent: string;
  operatorPerOrder: string;
  operatorMinOrderAmount: string;
  pendingBonus: string;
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
  penaltyAmount: string;
  rewashCount: string;
  earned: string;
}

export interface PayrollPreview {
  from: string;
  to: string;
  scope?: PayrollScope;
  workerId?: string | null;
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
}

export interface PayrollListItem {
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
  reimbursable: string;
  paid: string;
  balance: string;
}

export interface EmployeeAccounts {
  totalOwedToWorkers: string;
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
    | 'penalty';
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
}

export interface WorkerPayBreakdownApi {
  from: string;
  to: string;
  workerId: string;
  workerName: string;
  role: WorkRole;
  /** Faqat yuvuvchi/qadoqlovchi — qayta yuvish jarimasi tegishli. */
  rewashApplicable: boolean;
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

export interface EmployeeAccountDetail {
  workerId: string;
  workerName: string;
  role: WorkRole;
  accrued: string;
  reimbursable: string;
  paid: string;
  balance: string;
  unreimbursedExpenses: {
    id: string;
    amount: string;
    category: string;
    note: string | null;
    spentAt: string;
  }[];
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
