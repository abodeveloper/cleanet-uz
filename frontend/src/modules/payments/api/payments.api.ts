import { api } from '@/api';
import type { OrderDetail } from '@/modules/orders/types/order.types';

/** Kassir kam qabul qilgan pul: kim nima degani (faqat dalil, pulni ko'chirmaydi). */
export interface HandoverShort {
  id: string;
  expectedAmount: string;
  acceptedAmount: string;
  shortAmount: string;
  cashierName: string | null;
  cashierNote: string | null;
  createdAt: string;
  handedOverAt: string | null;
  answer: 'agreed' | 'disputed' | null;
  answerNote: string | null;
  decision: 'cashier' | 'worker' | null;
  decisionNote: string | null;
}

export interface PendingHandoverPayment {
  id: string;
  amount: string;
  paymentMethod: string;
  status: string;
  createdAt: string;
  receiptUrl?: string | null;
  /** Xodim «Topshirdim» bosgan payt. */
  handedOverAt?: string | null;
  short?: HandoverShort | null;
  /** Kartaga o'tkazmada — mijoz qaysi kartaga o'tkazgani (kassir o'shani tekshiradi). */
  placeId?: string | null;
  place?: { id: string; name: string | null } | null;
  collectedBy?: { id: string; fullName: string; role?: string } | null;
  order: {
    id: string;
    orderNumber: number;
    totalAmount: string;
    paidAmount: string;
    customer?: { fullName: string; phoneNumber?: string | null } | null;
  };
}

export interface DriverHandoverGroup {
  driverId: string;
  driverName: string;
  total: number;
  payments: PendingHandoverPayment[];
}

/** Naqd olingach qoldiqqa moslangan Click havolasi (`to: null` — yopildi). */
export type ClickLinkFit = { paymentId: string; from: string; to: string | null };

/** Avans yozilganda server ochiq havolalarni ham moslaydi — natija shu yerda. */
export type AdvanceResult = OrderDetail & { clickLinkFits?: ClickLinkFit[] };

export const paymentsApi = {
  getPendingHandovers: () =>
    api.get<PendingHandoverPayment[]>('/payments/pending-handover').then((r) => r.data),

  getMyPendingHandovers: () =>
    api
      .get<PendingHandoverPayment[]>('/payments/my-pending-handover')
      .then((r) => r.data),

  confirmHandover: (paymentId: string, amount?: number, note?: string) =>
    api
      .post(`/payments/${paymentId}/confirm-handover`, {
        ...(amount != null ? { amount } : {}),
        ...(note ? { note } : {}),
      })
      .then((r) => r.data),

  resolveDigitalHandover: (
    paymentId: string,
    data: {
      verifiedAmount: number;
      reason?: string;
      note?: string;
    },
  ) =>
    api
      .post(`/payments/${paymentId}/resolve-digital-handover`, data)
      .then((r) => r.data),

  /** `paymentIds` va `expectedTotal` — kassir ekranda ko'rgan pul, boshqasi qabul qilinmaydi. */
  confirmDriverHandover: (data: { driverId: string; paymentIds: string[]; expectedTotal: number }) =>
    api
      .post<{ confirmed: number; total: string }>('/payments/confirm-driver-handover', data)
      .then((r) => r.data),

  handOverCash: (amount: number) =>
    api.post<{ total: string }>('/payments/my-handover', { amount }).then((r) => r.data),

  undoHandOver: () => api.delete('/payments/my-handover').then((r) => r.data),

  answerShort: (id: string, data: { answer: 'agreed' | 'disputed'; note?: string }) =>
    api.post(`/payments/handover-shorts/${id}/answer`, data).then((r) => r.data),

  decideShort: (id: string, data: { holder: 'cashier' | 'worker'; note?: string }) =>
    api.post(`/payments/handover-shorts/${id}/decide`, data).then((r) => r.data),

  collectFromCustomer: (
    orderId: string,
    data: {
      paidAmount: number;
      paymentMethod: string;
      waiveAmount?: number;
      waiveReason?: string;
    },
  ) =>
    api.post<OrderDetail>(`/payments/orders/${orderId}/collect`, data).then((r) => r.data),

  collectAdvance: (
    orderId: string,
    data:
      | { amount: number; paymentMethod: string; receiptUrl?: string }
      | {
          lines: {
            paymentMethod: string;
            amount: number;
            receiptUrl?: string;
            placeId?: string;
          }[];
        },
  ) =>
    api
      .post<AdvanceResult>(`/payments/orders/${orderId}/collect-advance`, data)
      .then((r) => r.data),

  updateAdvance: (
    paymentId: string,
    data: { amount: number; paymentMethod: string; receiptUrl?: string; placeId?: string | null },
  ) =>
    api
      .patch<AdvanceResult>(`/payments/advance/${paymentId}`, data)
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

  cancelAdvance: (paymentId: string) =>
    api.delete<OrderDetail>(`/payments/advance/${paymentId}`).then((r) => r.data),

  listUnresolvedClick: () =>
    api
      .get<UnresolvedClickPayment[]>('/payments/click/unresolved')
      .then((r) => r.data),

  reconcileClick: (
    paymentId: string,
    action: 'auto' | 'confirm' | 'reject' = 'auto',
  ) =>
    api
      .post<ReconcileClickResult>(`/payments/${paymentId}/click/reconcile`, {
        action,
      })
      .then((r) => r.data),

  refundPayment: (
    paymentId: string,
    data: { amount?: number; reason: string },
  ) =>
    api
      .post<OrderDetail>(`/payments/${paymentId}/refund`, data)
      .then((r) => r.data),

  repayDebt: (
    customerId: string,
    data: {
      amount?: number;
      paymentMethod?: string;
      lines?: Array<{
        paymentMethod: string;
        amount: number;
        receiptUrl?: string | null;
      }>;
      waiveAmount?: number;
      waiveType?: string;
      waiveReason?: string;
    },
  ) =>
    api
      .post<{ customerId: string; paid: string; waived: string; debtBalance: string }>(
        `/payments/customers/${customerId}/repay-debt`,
        data,
      )
      .then((r) => r.data),

  getDebtPayments: (customerId: string) =>
    api.get<DebtPayment[]>(`/payments/customers/${customerId}/debt-payments`).then((r) => r.data),

  getCustomerPayments: (customerId: string) =>
    api
      .get<CustomerPayment[]>(`/payments/customers/${customerId}/payments`)
      .then((r) => r.data),

  getPendingWaiverRequests: () =>
    api.get<WaiverRequestRow[]>('/payments/waiver-requests/pending').then((r) => r.data),

  getPendingWaiverRequestsCount: () =>
    api
      .get<{ count: number }>('/payments/waiver-requests/pending/count')
      .then((r) => r.data.count),

  approveWaiverRequest: (id: string) =>
    api.patch<WaiverRequestRow>(`/payments/waiver-requests/${id}/approve`).then((r) => r.data),

  rejectWaiverRequest: (id: string, rejectReason: string) =>
    api
      .patch<{ request: WaiverRequestRow; liabilityId: string }>(
        `/payments/waiver-requests/${id}/reject`,
        { rejectReason },
      )
      .then((r) => r.data),

  getMyLiabilitiesSummary: () =>
    api
      .get<{ openCount: number; openTotal: number }>('/payments/my-liabilities/summary')
      .then((r) => r.data),

  getMyPendingWaivers: () =>
    api.get<WaiverRequestRow[]>('/payments/my-waivers/pending').then((r) => r.data),

  getMyWaiversPendingCount: () =>
    api
      .get<{ count: number }>('/payments/my-waivers/pending/count')
      .then((r) => r.data.count),

  getStaffLiabilitiesSummary: () =>
    api
      .get<{
        totalCount: number;
        totalAmount: number;
        openCount: number;
        openTotal: number;
      }>('/payments/staff-liabilities/summary')
      .then((r) => r.data),

  getStaffLiabilityWorkers: () =>
    api
      .get<{ id: string; fullName: string; role: string }[]>(
        '/payments/staff-liabilities/workers',
      )
      .then((r) => r.data),

  settleStaffLiability: (
    id: string,
    data: { method: 'cash' | 'payroll'; note?: string },
  ) =>
    api
      .patch<StaffLiabilityRow>(`/payments/staff-liabilities/${id}/settle`, data)
      .then((r) => r.data),
};

export interface DebtPayment {
  id: string;
  amount: string;
  paymentMethod: string;
  createdAt: string;
  orderId: string;
  confirmedBy?: { id: string; fullName: string } | null;
}

export interface CustomerPayment {
  id: string;
  amount: string;
  paymentMethod: string;
  status: string;
  type: 'order' | 'debt_repayment';
  createdAt: string;
  orderId: string;
  orderNumber: number | null;
  collectedByName: string | null;
  confirmedByName: string | null;
}

export interface WaiverRequestRow {
  id: string;
  orderId: string;
  orderNumber: number | null;
  customerName: string | null;
  customerId: string | null;
  amount: string;
  reason: string;
  waiveType: string | null;
  status: string;
  requestedById: string;
  requestedByName: string | null;
  requestedByRole: string;
  reviewedByName: string | null;
  reviewedAt: string | null;
  rejectReason: string | null;
  createdAt: string;
}

export interface StaffLiabilityRow {
  id: string;
  workerId: string;
  workerName: string | null;
  orderId: string;
  orderNumber: number | null;
  customerName: string | null;
  amount: string;
  status: string;
  settlementMethod: string | null;
  settledAt: string | null;
  settlementNote: string | null;
  waiverRequestId: string | null;
  reviewedByName: string | null;
  reviewedByRole: string | null;
  rejectReason: string | null;
  reviewedAt: string | null;
  penaltyType: string;
  createdAt: string;
}

export type UnresolvedClickPayment = {
  paymentId: string;
  orderId: string;
  orderNumber: number | null;
  companyId: string;
  amount: string;
  type: string;
  /** Click kabinetida/kvitansiyada ko'rinadigan `merchant_trans_id`. */
  clickTransParam: string;
  clickTransId: string | null;
  prepareId: string | null;
  createdAt: string;
  customerName: string | null;
};

export type ReconcileClickResult = {
  outcome: 'confirmed' | 'rejected' | 'unchanged';
  clickStatus: number | null;
};
