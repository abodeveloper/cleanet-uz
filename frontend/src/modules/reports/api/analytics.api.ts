import { api } from '@/api';

export interface DateRangeParams {
  period?: string;
  dateFrom?: string;
  dateTo?: string;
  fulfillmentMode?: 'workshop' | 'on_site' | '';
}

function toParams(r: DateRangeParams): Record<string, string> {
  const p: Record<string, string> = {};
  if (r.period) p.period = r.period;
  if (r.period === 'custom') {
    if (r.dateFrom) p.dateFrom = r.dateFrom;
    if (r.dateTo) p.dateTo = r.dateTo;
  }
  if (r.fulfillmentMode) p.fulfillmentMode = r.fulfillmentMode;
  return p;
}

// ─── Overview ─────────────────────────────────────────────────

export interface OverviewKpi {
  revenue: string;
  revenueGrowth: number | null;
  profit: string;
  profitGrowth: number | null;
  margin: string;
  expenses: string;
  orders: number;
  ordersGrowth: number | null;
  completed: number;
  completedGrowth: number | null;
  avgCheck: string;
  avgCheckGrowth: number | null;
  newCustomers: number;
  newCustomersGrowth: number | null;
  debt: string;
  totalItems: number;
  expressShare: string;
  repeatRate: string | null;
  unpaid: string;
  collectionRate: string | null;
  wipOpen: number;
}

export interface OverviewTrendPoint {
  day: string;
  revenue: string;
  orders: number;
}

export interface OverviewReport {
  /** Menejer: korxona puli serverdan chiqmaydi, summalar nol — ko'rsatilmaydi. */
  moneyHidden?: true;
  from: string;
  to: string;
  kpi: OverviewKpi;
  trend: OverviewTrendPoint[];
  topServices: { name: string; revenue: string }[];
  topWorkers: { name: string; earned: string }[];
  wipByStatus: { status: string; count: number }[];
  byFulfillmentMode?: {
    workshop: {
      created: number;
      completed: number;
      completedRevenue: string;
      paidRevenue?: string;
    };
    on_site: {
      created: number;
      completed: number;
      completedRevenue: string;
      paidRevenue?: string;
    };
  };
  fulfillmentMode?: 'workshop' | 'on_site' | null;
}

// ─── Orders ───────────────────────────────────────────────────

export interface OrdersReport {
  /** Menejer: korxona puli serverdan chiqmaydi, summalar nol — ko'rsatilmaydi. */
  moneyHidden?: true;
  from: string;
  to: string;
  statusCounts: { status: string; count: number }[];
  created: number;
  completed: number;
  cancelled: {
    count: number;
    value: string;
    reasons: { reason: string; count: number }[];
    fromStatuses?: { status: string; count: number }[];
  };
  rewash: {
    counted: number;
    returned: number;
    rate: string;
    reasons: { reason: string; count: number }[];
    bySource: { source: string; count: number }[];
  };
  stages: {
    pickupLag: string;
    wash: string;
    package: string;
    delivery: string;
  };
  /**
   * Tur bo'yicha (standart/tezkor). Shoshilinch — tur emas, dispetcherlik
   * bayrog'i: har ikkala turda uchraydi, shuning uchun alohida son.
   */
  byOrderType: {
    orderType: string;
    count: number;
    urgentCount: number;
    revenue: string;
    avgLeadTimeHours: string;
  }[];
  delivery: {
    deliveredCount: number;
    avgLeadTimeHours: string;
    onTime: number;
    late: number;
    scheduledCount: number;
    onTimeRate: string | null;
  };
  unpaid: string;
  collectionRate: string | null;
  wipOpen: number;
  wipByStatus: { status: string; count: number }[];
  byFulfillmentMode?: {
    workshop: {
      created: number;
      completed: number;
      completedRevenue: string;
      paidRevenue?: string;
    };
    on_site: {
      created: number;
      completed: number;
      completedRevenue: string;
      paidRevenue?: string;
    };
  };
  fulfillmentMode?: 'workshop' | 'on_site' | null;
}

// ─── Workforce ────────────────────────────────────────────────

export type EmployeeRole =
  | 'washer'
  | 'packager'
  | 'driver'
  | 'operator'
  | 'cashier'
  | 'manager'
  | 'on_site_washer';

export interface WorkforceRow {
  workerId: string;
  workerName: string;
  avatarUrl?: string | null;
  role: EmployeeRole;
  workCount: string;
  totalMeasure: string;
  measureSqm: string;
  measureKg: string;
  baseAmount: string;
  variableAmount: string;
  earned: string;
  rewashRate: string;
  itemsCounted: number;
  itemsReturned: number;
  pickupCount: number;
  deliveryCount: number;
  deliveryScheduled: number;
  deliveryOnTime: number;
  orderCount: number;
  ordersCancelled: number;
  revenueGenerated: string;
  revenueDelivered: string;
  onTimeRate: string | null;
  pickupOnTimeRate: string | null;
  cashCollected: string;
  paymentsRecorded: number;
  paymentsAmount: string;
  ordersStored: number;
}

export interface WorkforceRoleSummaries {
  washer: {
    workerCount: number;
    totalPay: string;
    workShare: string;
    itemsParticipated: number;
    measureSqm: string;
    measureKg: string;
    avgRewashRate: string;
  };
  on_site_washer: {
    workerCount: number;
    totalPay: string;
    workShare: string;
    itemsParticipated: number;
    measureSqm: string;
    measureKg: string;
    avgRewashRate: string;
  };
  packager: {
    workerCount: number;
    totalPay: string;
    workShare: string;
    itemsParticipated: number;
    measureSqm: string;
    measureKg: string;
    avgRewashRate: string;
    ordersStored: number;
  };
  driver: {
    workerCount: number;
    totalPay: string;
    pickups: number;
    deliveries: number;
    onTimeRate: string | null;
    cashCollected: string;
    revenueDelivered: string;
  };
  operator: {
    workerCount: number;
    totalPay: string;
    ordersCreated: number;
    ordersCancelled: number;
    cancelRate: string;
    revenue: string;
  };
  cashier: {
    workerCount: number;
    totalPay: string;
    paymentsRecorded: number;
    amount: string;
  };
}

export interface WorkforceReport {
  from: string;
  to: string;
  totalPay: string;
  workerCount: number;
  /** Rejim filtri yoqilganda haq ko‘rsatilmaydi (kompaniya darajasi). */
  payCompanyWide?: boolean;
  rows: WorkforceRow[];
  roleSummaries: WorkforceRoleSummaries;
  /** «Ish turi bo'yicha» — ixtiyoriy: eski server javobida yo'q. */
  jobRows?: WorkforceJobRow[];
}

/** Ish yozuvining turi — xodim lavozimi emas (kichik tsexda bittasi ko'p ish qiladi). */
export type WorkforceJob = 'washer' | 'packager' | 'on_site_washer' | 'extra';

/** Bir xodimning bitta ish turidagi natijasi (pulsiz). */
export interface WorkforceJobRow {
  workerId: string;
  workerName: string;
  avatarUrl?: string | null;
  job: WorkforceJob;
  /** Faqat `extra`: katalogdagi ish («Dazmol»). */
  workId: string | null;
  workName: string | null;
  itemsCounted: number;
  itemsReturned: number;
  measureSqm: string;
  activeDays: number;
  /** Ishlagan kunlari bo'yicha o'rtacha. */
  perDay: string | null;
  rewashRate: string | null;
}

export interface WorkerServiceRow {
  serviceId: string;
  serviceName: string;
  unitType: string;
  workCount: string;
  itemCount: number;
  measure: string;
  rewashCount: number;
  rewashRate: string;
  earned: string;
  payModel?: 'per_unit' | 'percent';
  unitRate?: string | null;
  percent?: number | null;
  /** Davr ichida tarif o'zgargan — ko'paytma yashiriladi. */
  rateMixed?: boolean;
}

/** Kunlik multi-line chart: xizmat seriyalari. */
export interface DailyMeasureByServiceBlock {
  series: { key: string; name: string }[];
  points: { day: string; [key: string]: string | number }[];
}

export type RoleScorecard =
  | {
      kind: 'washer';
      itemsCounted: number;
      itemsReturned: number;
      rewashRate: string;
      workShare: string;
      avgShare?: string;
      teamWorkPct?: string;
      measureSqm: string;
      measureKg: string;
      measurePiece?: string;
      avgSqmPerDay?: string;
      avgKgPerDay?: string;
      avgPiecePerDay?: string;
      activeDays: number;
      avgPerDay: string;
      topRewashService?: {
        serviceId: string;
        serviceName: string;
        count: number;
      } | null;
      topWorkService?: {
        serviceId: string;
        serviceName: string;
        count: number;
      } | null;
    }
  | {
      kind: 'packager';
      itemsCounted: number;
      itemsReturned: number;
      rewashRate: string;
      workShare: string;
      avgShare?: string;
      teamWorkPct?: string;
      measureSqm: string;
      measureKg: string;
      measurePiece?: string;
      avgSqmPerDay?: string;
      avgKgPerDay?: string;
      avgPiecePerDay?: string;
      activeDays: number;
      avgPerDay: string;
      ordersStored: number;
      returnsInitiated: number;
      topRewashService?: {
        serviceId: string;
        serviceName: string;
        count: number;
      } | null;
      topWorkService?: {
        serviceId: string;
        serviceName: string;
        count: number;
      } | null;
    }
  | {
      kind: 'operator';
      ordersCreated: number;
      ordersCancelled: number;
      cancelRate: string;
      revenue: string;
      avgCheck: string;
      followUps: number;
      conversions: number;
      conversionRate: string | null;
      activeDays: number;
      avgPerDay: string;
      callsTotal: number;
      callOutcomes: { type: string; count: number }[];
    }
  | {
      kind: 'cashier';
      paymentsRecorded: number;
      amount: string;
      confirmed: number;
      confirmedAmount: string;
      byMethod: { cash: string; click: string; rahmat?: string };
    }
  | {
      kind: 'driver';
      pickups: number;
      deliveries: number;
      onTime: number;
      onTimeRate: string | null;
      pickupOnTimeRate: string | null;
      revenueDelivered: string;
      cashCollected: string;
      cashPayments: number;
      activeDays: number;
      avgPerDay: string;
    }
  | { kind: 'worker' };

export interface WorkforceDetail {
  from: string;
  to: string;
  workerId: string;
  workerName: string | null;
  role: EmployeeRole | '';
  monthlySalary: string;
  earned: string;
  baseAmount: string;
  variableAmount: string;
  bonusAmount?: string;
  penaltyAmount?: string;
  workCount: string;
  totalMeasure: string;
  rewashRate: string;
  returnedCount: number;
  pickupCount: number;
  deliveryCount: number;
  activeDays: number;
  avgPerDay: string;
  /** Taqqoslash bazasi — oldingi teng uzunlikdagi davr. */
  prevFrom?: string;
  prevTo?: string;
  earnedGrowth?: number | null;
  workCountGrowth?: number | null;
  totalMeasureGrowth?: number | null;
  activeDaysGrowth?: number | null;
  avgPerDayGrowth?: number | null;
  /** O'sishi yaxshi emas — UI'da teskari rangda ko'rsatiladi. */
  rewashRateGrowth?: number | null;
  pickupCountGrowth?: number | null;
  deliveryCountGrowth?: number | null;
  /** Operator — ochilgan buyurtmalar o‘sishi. */
  ordersCreatedGrowth?: number | null;
  /** Operator — buyurtmalar summasi o‘sishi. */
  revenueGrowth?: number | null;
  /** Operator — sotuv konversiyasi o‘sishi. */
  conversionRateGrowth?: number | null;
  /** Operator — bekor foizi o‘sishi (past bo‘lishi yaxshi). */
  cancelRateGrowth?: number | null;
  cashCollectedGrowth?: number | null;
  onTimeRateGrowth?: number | null;
  tripsGrowth?: number | null;
  serviceBreakdown: WorkerServiceRow[];
  dailyTrend: {
    day: string;
    count: number;
    measureSqm?: number;
    measureKg?: number;
    measurePiece?: number;
    /** Operator — kunlik ochilgan buyurtmalar summasi (grafik). */
    revenue?: number;
    /** Operator — shu kuni yetkazilgan buyurtmalar soni. */
    completedCount?: number;
    /** Operator — shu kuni yetkazilgan buyurtmalar summasi (haq bilan bir xil sana). */
    completedRevenue?: number;
    /** Haydovchi — kunlik olib kelish / yetkazish. */
    pickups?: number;
    deliveries?: number;
    /** Kunlik ish bo‘yicha haq (variable) — yetkazilgan kun. */
    earned?: number;
  }[];
  /** m² / kg / dona xizmatlar: kunlik multi-line chart. */
  dailyMeasureByService?: {
    sq_meter: DailyMeasureByServiceBlock;
    kg: DailyMeasureByServiceBlock;
    piece: DailyMeasureByServiceBlock;
  };
  /** @deprecated dailyMeasureByService.sq_meter */
  dailySqmByService?: DailyMeasureByServiceBlock;
  rewashReasons: { reason: string; count: number }[];
  scorecard: RoleScorecard;
  sourceOrders: {
    totalEarned: string;
    orders: SourceOrder[];
  };
  payBreakdown?: import('@/modules/payroll').WorkerPayBreakdownApi;
}

export interface SourceOrder {
  orderId: string;
  orderNumber: number;
  date: string;
  kind: 'service' | 'pickup' | 'delivery' | 'operator';
  count: number;
  earned: string;
  measure?: string | null;
  unitType?: string | null;
  unitRate?: string | null;
  baseAmount?: string | null;
  percent?: number | null;
  perOrder?: string | null;
}

/** Kun yoki xizmat modalidagi bitta ish qatori. */
export interface WorkerWorkLine {
  orderId: string;
  orderNumber: number;
  orderItemId: string;
  shortId: string;
  date: string;
  serviceId: string;
  serviceName: string;
  unitType: string;
  quantity: number;
  width: string | null;
  length: string | null;
  area: string | null;
  /** To‘liq buyum o‘lchami (ulushsiz). */
  itemMeasure: string;
  share: string;
  sharePercent: number;
  measure: string;
  unitRate: string | null;
  percent: number | null;
  earned: string;
  /** RETURNED yozuvlarda sabab kodi. */
  rewashCategory?: string | null;
  returnedByRole?: string | null;
  returnedByName?: string | null;
  /** client = mijozdan; shop = sexda topilgan. */
  returnSource?: 'client' | 'shop' | null;
}

export interface WorkerWorkLines {
  title: string;
  day: string | null;
  serviceId: string | null;
  orderId?: string | null;
  rewash?: boolean;
  payModel: 'per_unit' | 'percent';
  lines: WorkerWorkLine[];
  totalEarned: string;
  totalMeasure: string;
}

/** Operator — kunlik ochilgan buyurtmalar (modal). */
export interface OperatorDayOrder {
  orderId: string;
  orderNumber: number;
  date: string;
  status: string;
  totalAmount: string;
  earned?: string;
  percent?: number | null;
  perOrder?: string | null;
  customerName: string | null;
  customerPhone: string | null;
}

export interface OperatorDayOrders {
  day: string;
  count: number;
  openedCount?: number;
  deliveredCount?: number;
  totalAmount: string;
  openedAmount?: string;
  totalEarned?: string;
  /** Asosiy ro‘yxat (yetkazilgan; yo‘q bo‘lsa ochilgan). */
  orders: OperatorDayOrder[];
  opened?: OperatorDayOrder[];
  delivered?: OperatorDayOrder[];
}

/** Haydovchi — kunlik reys. */
export interface DriverDayTrip {
  orderId: string;
  orderNumber: number;
  date: string;
  status: string;
  kind: 'pickup' | 'delivery';
  totalAmount: string;
  earned?: string;
  percent?: number | null;
  customerName: string | null;
  customerPhone: string | null;
}

export interface DriverDayTrips {
  day: string;
  count: number;
  pickups: number;
  deliveries: number;
  totalEarned: string;
  trips: DriverDayTrip[];
}

// ─── Services ─────────────────────────────────────────────────

export interface ServiceRow {
  serviceId: string;
  name: string;
  unitType: string;
  itemCount: number;
  volume: string;
  orderAmount: string;
  revenue: string;
  avgPrice: string;
  share: string;
  rewashRate: string;
}

export interface ServicesReport {
  /** Menejer: korxona puli serverdan chiqmaydi, summalar nol — ko'rsatilmaydi. */
  moneyHidden?: true;
  from: string;
  to: string;
  totalRevenue: string;
  totalOrderAmount: string;
  serviceCount: number;
  rows: ServiceRow[];
}

// ─── Customers & Quality ──────────────────────────────────────

export interface CustomersReport {
  from: string;
  to: string;
  newCustomers: number;
  totalCustomers: number;
  repeatRate: string | null;
  newOrders: number;
  returningOrders: number;
  segments: { segment: string | null; count: number }[];
  /**
   * `reliable` — manbasi haqiqatan so'ralgan yoki reklamadan aniqlangan
   * mijozlar; qolgani eski «Instagram» standarti bilan yozilgan bo'lishi mumkin.
   */
  sources: { source: string; count: number; reliable?: number }[];
  topCustomers: {
    customerId: string;
    name: string;
    orders: number;
    revenue: string;
  }[];
  debtAging: { current: string; d7: string; d30: string; d30plus: string };
  topDebtors: {
    customerId: string;
    name: string;
    phone: string | null;
    balance: string;
    dueAt: string | null;
    bucket: 'current' | 'd7' | 'd30' | 'd30plus';
  }[];
  quality: {
    total: number;
    satisfied: number;
    neutral: number;
    dissatisfied: number;
    complaints: number;
    complaintRate: string | null;
    satisfactionRate: string | null;
  };
  salesConversion: {
    converted: number;
    total: number;
    rate: string | null;
  };
}

// ─── Finance / P&L ────────────────────────────────────────────

export interface PnlReport {
  from: string;
  to: string;
  revenue: string;
  totalExpenses: string;
  /** Kun yopishdagi sof kamomad / ortiqcha (foydaga kiritilgan). */
  cashShortage?: string;
  cashSurplus?: string;
  profit: string;
  margin: string;
  expensesByCategory: {
    category: string;
    total: string;
    percentOfRevenue?: string;
  }[];
  incomeByMethod: { cash: string; click: string; rahmat?: string };
  incomeByType: { type: string; total: string }[];
  revenueByService: { name: string; revenue: string }[];
  /** To‘lov daromadi — Sex / Joyida taqqoslash (foyda emas). */
  revenueByFulfillmentMode?: { workshop: string; on_site: string };
  discounts: string;
  debt: string;
  cancelLoss: string;
  /** Tanlangan davrda kechilgan summa (yo‘qotilgan daromad). */
  totalWaived: string;
  completed: {
    count: number;
    amount: string;
  };
  /**
   * Ish jarayoni: yetkazilgan summa = 100%.
   * Tarif ulushi (haydovchi/yuvuvchi/…) + operatsion chiqim + qolgan.
   */
  structure: {
    base: string;
    byRole: {
      driver: { amount: string; percent: string };
      washer: { amount: string; percent: string };
      packager: { amount: string; percent: string };
      operator: { amount: string; percent: string };
      on_site_washer?: { amount: string; percent: string };
    };
    labor: string;
    laborPercent: string;
    operating: string;
    operatingPercent: string;
    remaining: string;
    remainingPercent: string;
  };
}

export type CashFlowAccount =
  | 'cash'
  | 'click'
  | 'rahmat'
  | 'bank'
  | 'card';

export interface CashFlowReport {
  from: string;
  to: string;
  accounts: {
    account: CashFlowAccount;
    opening: string;
    inflow: string;
    outflow: string;
    closing: string;
  }[];
  totals: {
    opening: string;
    inflow: string;
    outflow: string;
    closing: string;
  };
  /**
   * Toifalar bo'yicha (ДДС): `payment_order`, `payment_advance`,
   * `payment_debt`, `owner_contribution`, `refund`, `salary`, `owner_draw`,
   * `cash_difference`, `other` yoki `expense:<toifa>`. Ichki o'tkazmalar
   * kirmaydi.
   */
  inflows: { key: string; amount: string }[];
  outflows: { key: string; amount: string }[];
}

/** Yo'qotishlar hisoboti: yo'qolgan buyum, tovon, jarima va sof zarar. */
export interface LossItem {
  /** Ish id'si — bitta buyum ikki marta yo'qolsa ikki qator bo'ladi. */
  caseId: string;
  itemId: string;
  shortId: string;
  orderId: string;
  orderNumber: number;
  customerName: string;
  serviceName: string | null;
  lostAt: string | null;
  lostReason: string | null;
  lostFromStatus: string | null;
  markedBy: string | null;
  compensatedAmount: string;
  penaltyAmount: string;
  /** Mijozga to'langan minus xodimdan undirilgan. */
  netLoss: string;
  /** Tovon ham, jarima ham yozilmagan — e'tibor talab qiladi. */
  unresolved: boolean;
}

export interface LossesReport {
  items: LossItem[];
  totals: {
    count: number;
    unresolvedCount: number;
    compensatedAmount: string;
    penaltyAmount: string;
    netLoss: string;
  };
}

/** Murojaatlar voronkasi (`GET /reports/lead-funnel`). */
export interface LeadFunnelReport {
  from: string;
  to: string;
  sources: {
    source: string;
    total: number;
    contacted: number;
    converted: number;
    lost: number;
    notOrder: number;
    open: number;
    /** Birinchi javobgacha (mediana, daqiqa); operator yozgani va rejada — null. */
    medianFirstContactMin: number | null;
  }[];
  declineReasons: { reason: string; count: number }[];
  operators: {
    id: string;
    name: string;
    contacted: number;
    converted: number;
    medianFirstContactMin: number | null;
  }[];
  newPeople: { total: number; converted: number };
  returningPeople: { total: number; converted: number };
}

/** «Mijozlar → Natijalar» (`GET /reports/lead-results`). */
export interface LeadResultsTotals {
  requests: number;
  contacted: number;
  converted: number;
  lost: number;
  newCustomers: number;
  medianFirstContactMin: number | null;
}
/** «Natijalar → Operatorlar → <xodim>». */
export interface LeadOperatorReport {
  /** Menejerga korxona tushumi chiqmaydi. */
  moneyHidden?: true;
  from: string;
  to: string;
  person: { id: string; name: string; role: string; avatarUrl: string | null };
  kpi: {
    took: number;
    contacted: number;
    converted: number;
    medianFirstContactMin: number | null;
    revenue: number;
    orders: number;
    missedCallbacks: number;
    /** 30 daqiqadan kech javob, to'liq soni (`attention` 30 ta bilan cheklangan). */
    slowReplies: number;
    slowConverted: number;
  };
  team: {
    contacted: number;
    converted: number;
    medianFirstContactMin: number | null;
    people: number;
  };
  weekly: { week: string; mine: number | null; team: number | null }[];
  declineReasons: { reason: string; count: number }[];
  attention: {
    id: string;
    kind: 'slow' | 'missed';
    name: string | null;
    channel: string;
    createdAt: string;
    status: string;
    declineReason: string | null;
    firstContactMin: number | null;
    callbackAt: string | null;
  }[];
}

type LeadOperatorKpi = LeadOperatorReport['kpi'];

/** «Natijalarim» — operatorning o'zi uchun; `team` — ismsiz o'rtacha, yolg'iz bo'lsa `null`. */
export interface MyLeadReport {
  from: string;
  to: string;
  prevFrom: string;
  prevTo: string;
  kpi: LeadOperatorKpi;
  previous: LeadOperatorKpi;
  team: LeadOperatorReport['team'] | null;
  weekly: LeadOperatorReport['weekly'];
  declineReasons: LeadOperatorReport['declineReasons'];
}

export interface LeadResultsReport {
  /** Menejerga korxona tushumi chiqmaydi. */
  moneyHidden?: true;
  from: string;
  to: string;
  prevFrom: string;
  prevTo: string;
  summary: LeadResultsTotals;
  previous: LeadResultsTotals;
  newPeople: { total: number; converted: number };
  returningPeople: { total: number; converted: number };
  /** «Boshqa masala» bilan yopilganlar — savdo hisobiga kirmaydi. */
  otherMatters: number;
  sources: (LeadFunnelReport['sources'][number] & { revenue: number })[];
  declineReasons: { reason: string; count: number }[];
  speed: { bucket: 'fast' | 'mid' | 'slow'; total: number; converted: number }[];
  operators: {
    id: string;
    name: string;
    role: string | null;
    avatarUrl: string | null;
    took: number;
    contacted: number;
    converted: number;
    medianFirstContactMin: number | null;
    missedCallbacks: number;
  }[];
  /** Qaytarish ishi — ro'yxati «Mijozlar → Yo'qotilgan» da. */
  lapsed: {
    total: number;
    planned: number;
    talked: number;
    returned: number;
    revenue: number;
  };
  /** Murojaatlardan ochilgan buyurtmalar summasi (joriy va o'tgan davr). */
  revenue: { current: number; previous: number };
  daily: {
    day: string;
    requests: number;
    converted: number;
    revenue: number;
    firstContactMin: number | null;
  }[];
  weekly: { week: string; requests: number; converted: number }[];
  /** Birinchi buyurtma oyi → 30/90/180 kunda ikkinchisi; `null` — hali erta. */
  cohorts: {
    month: string;
    customers: number;
    d30: number | null;
    d90: number | null;
    d180: number | null;
  }[];
  ratings: {
    count: number;
    average: number | null;
    distribution: { star: number; count: number }[];
    /** Past baho sabablari (botdagi tugma), ko'pi tepada. */
    reasons: { reason: string; count: number }[];
    low: {
      orderId: string;
      orderNumber: number;
      rating: number;
      comment: string | null;
      reason: string | null;
      at: string;
    }[];
  };
}

export const analyticsApi = {
  leadResults: (r: DateRangeParams) =>
    api
      .get<LeadResultsReport>('/reports/lead-results', { params: toParams(r) })
      .then((res) => res.data),
  leadOperator: (userId: string, r: DateRangeParams) =>
    api
      .get<LeadOperatorReport>(`/reports/lead-results/operator/${userId}`, {
        params: toParams(r),
      })
      .then((res) => res.data),
  leadFunnel: (r: DateRangeParams) =>
    api
      .get<LeadFunnelReport>('/reports/lead-funnel', { params: toParams(r) })
      .then((res) => res.data),
  losses: (r: DateRangeParams) =>
    api
      .get<LossesReport>('/reports/losses', { params: toParams(r) })
      .then((res) => res.data),
  cashFlow: (r: DateRangeParams) =>
    api
      .get<CashFlowReport>('/reports/finance/cash-flow', { params: toParams(r) })
      .then((res) => res.data),
  overview: (r: DateRangeParams) =>
    api
      .get<OverviewReport>('/reports/overview', { params: toParams(r) })
      .then((res) => res.data),
  orders: (r: DateRangeParams) =>
    api
      .get<OrdersReport>('/reports/orders', { params: toParams(r) })
      .then((res) => res.data),
  services: (r: DateRangeParams) =>
    api
      .get<ServicesReport>('/reports/services', { params: toParams(r) })
      .then((res) => res.data),
  customers: (r: DateRangeParams) =>
    api
      .get<CustomersReport>('/reports/customers', { params: toParams(r) })
      .then((res) => res.data),
  workforce: (r: DateRangeParams) =>
    api
      .get<WorkforceReport>('/reports/workforce', { params: toParams(r) })
      .then((res) => res.data),
  workforceDetail: (workerId: string, r: DateRangeParams) =>
    api
      .get<WorkforceDetail>(`/reports/workforce/${workerId}`, {
        params: toParams(r),
      })
      .then((res) => res.data),
  myLeadResults: (r: DateRangeParams) =>
    api
      .get<MyLeadReport>('/reports/me/lead-results', { params: toParams(r) })
      .then((res) => res.data),
  myWorkforce: (r: DateRangeParams) =>
    api
      .get<WorkforceDetail>('/reports/me/workforce', { params: toParams(r) })
      .then((res) => res.data),
  workforceLines: (
    workerId: string | 'me',
    r: DateRangeParams & {
      day?: string;
      serviceId?: string;
      orderId?: string;
      rewash?: boolean;
    },
  ) => {
    const params: Record<string, string> = { ...toParams(r) };
    if (r.day) params.day = r.day;
    if (r.serviceId) params.serviceId = r.serviceId;
    if (r.orderId) params.orderId = r.orderId;
    if (r.rewash) params.rewash = 'true';
    const url =
      workerId === 'me'
        ? '/reports/me/workforce/lines'
        : `/reports/workforce/${workerId}/lines`;
    return api.get<WorkerWorkLines>(url, { params }).then((res) => res.data);
  },
  operatorDayOrders: (
    workerId: string | 'me',
    r: DateRangeParams & { day: string },
  ) => {
    const params: Record<string, string> = { ...toParams(r), day: r.day };
    const url =
      workerId === 'me'
        ? '/reports/me/workforce/orders'
        : `/reports/workforce/${workerId}/orders`;
    return api
      .get<OperatorDayOrders>(url, { params })
      .then((res) => res.data);
  },
  driverDayTrips: (
    workerId: string | 'me',
    r: DateRangeParams & { day: string },
  ) => {
    const params: Record<string, string> = { ...toParams(r), day: r.day };
    const url =
      workerId === 'me'
        ? '/reports/me/workforce/trips'
        : `/reports/workforce/${workerId}/trips`;
    return api.get<DriverDayTrips>(url, { params }).then((res) => res.data);
  },
  pnl: (r: DateRangeParams) =>
    api
      .get<PnlReport>('/reports/finance/pnl', { params: toParams(r) })
      .then((res) => res.data),
};
