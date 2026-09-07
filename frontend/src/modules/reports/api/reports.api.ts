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
}

export interface FinanceSummary {
  totalRevenue: string;
  totalWaived: string;
  totalDebt: string;
  waiverCount: number;
  revenueByMethod: {
    cash: string;
    click: string;
    terminal: string;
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
  countedCash: string;
  openingBalance: string | null;
  expectedCash: string | null;
  cashIn: string | null;
  expensesTotal: string | null;
  salaryPaid: string | null;
  difference: string | null;
  note: string | null;
  closedAt: string | null;
  closedByName: string | null;
  isClosed: boolean;
}

export interface CashCloseReport {
  date: string;
  from: string;
  to: string;
  incomeByMethod: { cash: string; click: string; terminal: string };
  incomeCountByMethod: { cash: number; click: number; terminal: number };
  incomeByType: { type: string; total: string }[];
  totalIncome: string;
  openingBalance: string;
  cashIn: string;
  expensesTotal: string;
  salaryPaid: string;
  salaryByType: { advance: string; settlement: string };
  encashmentTotal: string;
  netCashExpected: string;
  pending: {
    count: number;
    total: string;
    byMethod: { cash: string; click: string; terminal: string };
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
  countedCash: number;
  note?: string;
  close?: boolean;
};

export type EncashmentPayload = {
  amount: number;
  note?: string;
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
  getCashClose: (date: string) =>
    api
      .get<CashCloseReport>('/reports/finance/cash-close', {
        params: date ? { date } : undefined,
      })
      .then((r) => r.data),
  saveCashClose: (payload: SaveCashClosePayload) =>
    api
      .put<CashCloseReport>('/reports/finance/cash-close', payload)
      .then((r) => r.data),
  reopenCashClose: (date: string) =>
    api
      .post<CashCloseReport>(`/reports/finance/cash-close/${date}/reopen`)
      .then((r) => r.data),
  recordEncashment: (payload: EncashmentPayload) =>
    api
      .post<CashCloseReport>('/reports/finance/cash-close/encashment', payload)
      .then((r) => r.data),
};
