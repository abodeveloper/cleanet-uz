import { api } from '@/api';

export type ExpenseStatus = 'pending' | 'approved' | 'rejected';
export type ExpensePaidBy = 'company_cash' | 'employee';

export interface Expense {
  id: string;
  amount: string;
  category: string;
  note: string | null;
  receiptUrl: string | null;
  spentAt: string;
  status: ExpenseStatus;
  paidBy: ExpensePaidBy;
  payerId: string | null;
  /** Korxona puli qayerdan to'landi (kassa/karta/bank); bo'sh — tasdiqlovchining kassasi. */
  sourcePlaceId?: string | null;
  /**
   * Korxona puli, «kassadan berilishi kutilmoqda»: yozgan odam pulni o'zi
   * ushlab turmaydi — beruvchi «Pul berildi» deydi (kassa-model.md, 2-qoida).
   */
  awaitingCash?: boolean;
  /** O'tgan, rahbar hali ko'rib chiqmagan (kassa hisobiga ta'sir qilmaydi). */
  needsCheck?: boolean;
  checkResult?: 'ok' | 'error' | 'unjustified' | null;
  checkNote?: string | null;
  /** «Yopilgan kunni tuzatish» bilan yozilgan (naqdga tegmaydi). */
  cashCloseId?: string | null;
  /** Yopilgan kunda «Xato yozuv» deb bekor qilingan. */
  voidedCloseId?: string | null;
  payerName: string | null;
  reimbursedAt: string | null;
  /** Qaytarilgan qismi — qolgani «Qaytarish» da taklif qilinadi. */
  reimbursedAmount?: string;
  /**
   * Shu xarajatni YOPISH uchun beriladigan summa: qaytarish eng eskisidan
   * taqsimlanadi, ya'ni undan oldingi qaytarilmaganlar ham kiradi.
   */
  reimburseToClose?: string | null;
  rejectReason: string | null;
  createdById?: string | null;
  createdByRole: string | null;
  createdByName: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  createdAt: string;
  canModify: boolean;
}

/** Kassir tasdig'ini kutayotgan, rahbar kassadan yozgan chiqim. */
export interface CashAckExpense {
  id: string;
  amount: string;
  category: string;
  note: string | null;
  spentAt: string;
  sourcePlaceId: string | null;
  createdByName: string | null;
  /** Men tasdiqlay olamanmi (shu kassaning kassiri, yozgan odam emas). */
  canAck: boolean;
}

export interface ExpenseSummary {
  totalApproved: string;
  pendingAmount: string;
  pendingCount: number;
  unreimbursedAmount: string;
  unreimbursedCount: number;
  byCategory: { category: string; total: string }[];
}

export interface CreateExpenseInput {
  amount: number;
  category: string;
  paidBy?: ExpensePaidBy;
  payerId?: string;
  sourcePlaceId?: string | null;
  note?: string;
  receiptUrl?: string;
  spentAt?: string;
  /** Chiqim qaysi buyumga tegishli (yo'qolgan gilam uchun tovon). */
  orderItemId?: string;
  /** «Yopilgan kunni tuzatish» — shu yopilgan kunga, naqdga tegmaydi. */
  cashCloseId?: string;
}

export interface ExpensePayerOption {
  id: string;
  fullName: string;
  role: string;
}

/** Jamlanma faqat sana oralig'ini oladi — kartalar davr bo'yicha. */
export interface ExpenseSummaryParams {
  period?: string;
  dateFrom?: string;
  dateTo?: string;
}

export const expensesApi = {
  /** Sidebar badge — yengil COUNT, jamlanmadan alohida. */
  getPendingCount: () =>
    api
      .get<{ count: number }>('/expenses/pending/count')
      .then((r) => r.data.count),
  getSummary: (params?: ExpenseSummaryParams) =>
    api
      .get<ExpenseSummary>('/expenses/summary', { params })
      .then((r) => r.data),
  listPayers: () =>
    api.get<ExpensePayerOption[]>('/expenses/payers').then((r) => r.data),
  create: (input: CreateExpenseInput) =>
    api.post<Expense>('/expenses', input).then((r) => r.data),
  update: (id: string, input: CreateExpenseInput) =>
    api.patch<Expense>(`/expenses/${id}`, input).then((r) => r.data),
  remove: (id: string) =>
    api.delete<{ id: string }>(`/expenses/${id}`).then((r) => r.data),
  approve: (id: string) =>
    api.patch<Expense>(`/expenses/${id}/approve`).then((r) => r.data),
  reject: (id: string, reason?: string) =>
    api.patch<Expense>(`/expenses/${id}/reject`, { reason }).then((r) => r.data),
  getCheckCount: () =>
    api.get<{ count: number }>('/expenses/check/count').then((r) => r.data.count),
  check: (id: string, result: 'ok' | 'error' | 'unjustified', note?: string) =>
    api
      .patch<Expense>(`/expenses/${id}/check`, { result, ...(note ? { note } : {}) })
      .then((r) => r.data),
  listCashAcks: () =>
    api.get<CashAckExpense[]>('/expenses/cash-ack').then((r) => r.data),
  cashAck: (id: string, accept: boolean, reason?: string) =>
    api
      .patch<Expense>(`/expenses/${id}/cash-ack`, { accept, ...(reason ? { reason } : {}) })
      .then((r) => r.data),
  uploadReceipt: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return api
      .post<{ url: string }>('/uploads/evidence', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data.url);
  },
};
