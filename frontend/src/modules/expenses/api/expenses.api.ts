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
  createdByRole: string | null;
  createdByName: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  createdAt: string;
  canModify: boolean;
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
