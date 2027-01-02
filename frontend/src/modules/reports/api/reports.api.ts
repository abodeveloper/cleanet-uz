import { api } from '@/api';

export interface DashboardStats {
  totalOrders: number;
  completedOrders: number;
  pendingOrders: number;
  pendingWorkshop?: number;
  pendingOnSite?: number;
  totalCustomers: number;
  totalRevenue: string;
  totalDebt: string;
  totalWaived: string;
  washerKpiItems: number;
  todayOrders: number;
  todayCompleted: number;
  todayNewCustomers: number;
  todayRevenue: string;
  /** Bugun yuvib bo'lingan buyumlar (`washerKpiItems` — boshidan beri hammasi). */
  todayWashed?: number;
  /** Kecha SHU VAQTGACHA (eski serverda yo'q). */
  yesterday?: { orders: number; completed: number; washed: number; todayRevenue: string };
}

export interface FinanceSummary {
  totalRevenue: string;
  totalWaived: string;
  totalDebt: string;
  waiverCount: number;
  revenueByMethod: {
    cash: string;
    click: string;
    rahmat?: string;
  };
  totalExpenses: string;
  netProfit: string;
}

export interface WaiverRecord {
  id: string;
  orderId: string;
  orderNumber: number;
  fulfillmentMode?: 'workshop' | 'on_site';
  customerName: string | null;
  amount: string;
  reason: string | null;
  waiveType: string | null;
  performedByName: string | null;
  performedByRole: string | null;
  createdAt: string;
}

export interface WaiverCharts {
  byType: { type: string; total: string; count: number }[];
  byMonth: { month: string; total: string; count: number }[];
}

export interface IncomeRecord {
  id: string;
  orderId: string;
  orderNumber: number;
  fulfillmentMode?: 'workshop' | 'on_site';
  customerName: string | null;
  amount: string;
  paymentMethod: string;
  status: string;
  collectedByName: string | null;
  recordedByName: string | null;
  confirmedByName: string | null;
  confirmedAt: string | null;
  createdAt: string;
}

export interface IncomeRecorder {
  id: string;
  fullName: string;
  role: string;
}

export interface CashCloseRecordView {
  id: string;
  /** Qayta ochilgan kunda `null` — kun yangidan sanaladi. */
  countedCash: string | null;
  openingBalance: string | null;
  expectedCash: string | null;
  cashIn: string | null;
  expensesTotal: string | null;
  salaryPaid: string | null;
  difference: string | null;
  note: string | null;
  closedAt: string | null;
  closedByName: string | null;
  /** Kim yopgani — kamomadni javobgarlikka yozish uchun. */
  closedById?: string | null;
  closedByRole?: string | null;
  /** Shu kamomad uchun yozilgan (bekor qilinmagan) jarimalar. */
  penaltyTotal?: string;
  /**
   * «Yopilgan kunni tuzatish» (kassa-model.md, 4-qoida): naqdga tegmaydi,
   * farqni izohlaydi. `out` — kechroq yozilgan chiqim/oylik (kamomadni),
   * `in` — bekor qilingan xato chiqim (ortiqchani); `remaining` — qolgani.
   */
  corrections?: {
    out: string;
    in: string;
    remaining: string;
    items: { kind: 'expense' | 'salary' | 'void' | 'opening'; id: string; amount: string; label: string | null; note: string | null }[];
  };
  isClosed: boolean;
  /** Yopishda topshirilgan pul — holati bilan. */
  handover: {
    amount: string;
    status: 'pending' | 'confirmed' | 'rejected' | 'cancelled';
    to: { id: string; kind: import('@/modules/money').MoneyPlaceKind; name: string | null; userName: string | null };
  } | null;
}

/** Kunlik yopishdagi kassa (tanlov ro'yxati va sahifa sarlavhasi). */
export interface CashClosePlace {
  id: string;
  kind: 'cash_drawer' | 'owner_cash';
  userId: string | null;
  userName: string | null;
  mine?: boolean;
  canClose?: boolean;
}

export interface CashCloseTransfer {
  id: string;
  amount: string;
  direction: 'in' | 'out';
  from: { id: string; kind: 'cash_drawer' | 'owner_cash' | 'bank' | 'card'; name?: string | null; userName: string | null };
  to: { id: string; kind: 'cash_drawer' | 'owner_cash' | 'bank' | 'card'; name?: string | null; userName: string | null };
  note: string | null;
  resolvedAt: string | null;
  createdByName: string | null;
  resolvedByName: string | null;
}

/**
 * Kunlik yopish — BITTA KASSA bo'yicha. Raqamlar va ro'yxatlar shu
 * kassaning daftar qatorlaridan; `pending*` va `incomeByMethod` esa
 * korxona bo'yicha (hali hech qaysi kassada bo'lmagan pul).
 */
/** Yopishlar tarixidagi bir qator: kun × kassa. */
export interface CashCloseHistoryRow {
  /** Yopish yozuvi; yopilmagan kunda `null`. */
  id: string | null;
  date: string;
  status: 'closed' | 'unclosed';
  place: { id: string; kind: MoneyPlaceKindCode; name: string | null; userName: string | null };
  expected: string | null;
  counted: string | null;
  difference: string | null;
  note: string | null;
  closedAt: string | null;
  closedByName: string | null;
  penaltyTotal: string;
  /** Tuzatishlardan keyin izohlanmay qolgan farq (yopilmagan kunda `null`). */
  remaining?: string | null;
}

export interface CashCloseHistory {
  from: string;
  to: string;
  rows: CashCloseHistoryRow[];
  totals: {
    shortage: string;
    surplus: string;
    penalized: string;
    closedDays: number;
    unclosedDays: number;
  };
}

type MoneyPlaceKindCode = 'cash_drawer' | 'owner_cash' | 'bank' | 'card' | 'click' | 'rahmat';

export interface CashCloseReport {
  date: string;
  from: string;
  to: string;
  place: CashClosePlace;
  /** Shu kassani yopa oladi (egasi). Rahbar kassir kassasini faqat ko'radi. */
  canClose: boolean;
  /** Undan keyingi yopilgan kun — bo'lsa, bu kunni na yopib, na qayta ochib bo'ladi. */
  laterClosedDate?: string | null;
  /** Faqat oxirgi yopilgan kun qayta ochiladi (rahbar). */
  canReopen?: boolean;
  places: CashClosePlace[];
  incomeByMethod: { cash: string; click: string; rahmat?: string };
  incomeCountByMethod: { cash: number; click: number; rahmat?: number };
  totalIncome: string;
  openingBalance: string;
  cashIn: string;
  /** «Naqd kirim» ichidan — xodim yig'ib, shu kassada tasdiqlangan pul. */
  staffCashIn?: string;
  refunds: string;
  expensesTotal: string;
  salaryPaid: string;
  transfersIn: string;
  transfersOut: string;
  /** Rahbar kiritgan / olgan pul — xarajat ham, kirim ham emas. */
  ownerIn: string;
  ownerOut: string;
  /** Smena topshirishlardagi sof farq (kamomad manfiy). */
  shiftDiff?: string;
  /** «Kim qancha»: har xodim shu kassaga qabul qilgan va undan bergan pul. */
  byPerson?: {
    userId: string | null;
    name: string | null;
    role: string | null;
    cashIn: string;
    cashOut: string;
    count: number;
  }[];
  /**
   * «Kassadan berilishi kutilmoqda» chiqimlar soni (pul hali berilmagan,
   * hisobdan ayirilmagan) — hal qilinmaguncha kun yopilmaydi.
   */
  cashAckCount?: number;
  /** Shu kassadan «Pul topshirish» mumkinmi (kassir ishlaydigan kassada rahbarga — yo'q). */
  canSendFrom?: boolean;
  otherNet: string;
  /** Eski mijozlar uchun: kassadan sof chiqib ketgan o'tkazma. */
  encashmentTotal: string;
  netCashExpected: string;
  transfers: CashCloseTransfer[];
  pending: {
    count: number;
    total: string;
    byMethod: { cash: string; click: string; rahmat?: string };
  };
  payments: {
    id: string;
    orderNumber: number;
    customerName: string | null;
    amount: string;
    paymentMethod: string;
    type: string;
    createdAt: string;
    confirmedAt: string | null;
    recordedByName: string | null;
    confirmedByName: string | null;
  }[];
  expenses: {
    id: string;
    amount: string;
    category: string;
    note: string | null;
    spentAt: string;
    createdByName: string | null;
  }[];
  /**
   * Tasdiqlanmagan naqd chiqimlar — pul kassadan chiqib ketgan, lekin
   * kutilayotgan qoldiqqa hali kirmagan. Kun yopilgach ularni tasdiqlab
   * bo'lmaydi (davr qulfi), shuning uchun yopishdan OLDIN ko'rsatiladi.
   */
  pendingExpenses: {
    count: number;
    total: string;
    items: {
      id: string;
      amount: string;
      category: string;
      note: string | null;
      spentAt: string;
      createdByName: string | null;
    }[];
  };
  salaryPayments: {
    id: string;
    amount: string;
    type: string;
    paidAt: string;
    note: string | null;
    workerName: string;
    recordedByName: string | null;
  }[];
  pendingPayments: {
    id: string;
    orderNumber: number;
    customerName: string | null;
    amount: string;
    paymentMethod: string;
    createdAt: string;
    collectedByName: string | null;
  }[];
  record: CashCloseRecordView | null;
}

export type SaveCashClosePayload = {
  date: string;
  placeId?: string;
  countedCash: number;
  note?: string;
  close?: boolean;
  /** Yopishda topshiriladigan summa; qolgani kassada (razmen) qoladi. */
  handoverAmount?: number;
  handoverToPlaceId?: string;
};

export type FinancialAuditEntityType =
  | 'expense'
  | 'employee_payment'
  | 'payroll_adjustment'
  | 'payment';

export interface FinancialAuditRow {
  id: string;
  entityType: FinancialAuditEntityType;
  entityId: string;
  action: 'create' | 'update' | 'delete' | 'approve' | 'reject' | 'refund';
  actorId: string | null;
  actorName: string | null;
  actorRole: string | null;
  note: string | null;
  snapshot: Record<string, unknown> | null;
  createdAt: string;
}

export const reportsApi = {
  getDashboard: () =>
    api.get<DashboardStats>('/reports/dashboard').then((r) => r.data),
  getFinanceSummary: () =>
    api.get<FinanceSummary>('/reports/finance/summary').then((r) => r.data),
  getWaiverCharts: (params?: Record<string, string>) =>
    api
      .get<WaiverCharts>('/reports/finance/waivers/charts', { params })
      .then((r) => r.data),
  getIncomeRecorders: () =>
    api
      .get<IncomeRecorder[]>('/reports/finance/income/recorders')
      .then((r) => r.data),
  getWaiverPerformers: () =>
    api
      .get<IncomeRecorder[]>('/reports/finance/waivers/performers')
      .then((r) => r.data),
  getCashCloseHistory: (params: { from?: string; to?: string; placeId?: string }) =>
    api
      .get<CashCloseHistory>('/reports/finance/cash-close/history', { params })
      .then((r) => r.data),
  getCashClose: (date: string, placeId?: string) =>
    api
      .get<CashCloseReport>('/reports/finance/cash-close', {
        params: { date: date || undefined, placeId: placeId || undefined },
      })
      .then((r) => r.data),
  saveCashClose: (payload: SaveCashClosePayload) =>
    api
      .put<CashCloseReport>('/reports/finance/cash-close', payload)
      .then((r) => r.data),
  reopenCashClose: (date: string, placeId?: string) =>
    api
      .post<CashCloseReport>(`/reports/finance/cash-close/${date}/reopen`, undefined, {
        params: { placeId: placeId || undefined },
      })
      .then((r) => r.data),
};
