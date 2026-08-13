import { api } from '@/api';
import type { OrderDetail } from '@/modules/orders/types/order.types';

export interface PendingHandoverPayment {
  id: string;
  amount: string;
  paymentMethod: string;
  status: string;
  createdAt: string;
  receiptUrl?: string | null;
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

export const paymentsApi = {
  getPendingHandovers: () =>
    api.get<PendingHandoverPayment[]>('/payments/pending-handover').then((r) => r.data),

  getMyPendingHandovers: () =>
    api
      .get<PendingHandoverPayment[]>('/payments/my-pending-handover')
      .then((r) => r.data),

  confirmHandover: (paymentId: string, amount?: number) =>
    api
      .post(`/payments/${paymentId}/confirm-handover`, amount != null ? { amount } : {})
      .then((r) => r.data),

  confirmDriverHandover: (driverId: string) =>
    api.post<{ confirmed: number; total: string }>('/payments/confirm-driver-handover', { driverId }).then((r) => r.data),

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
    data: { amount: number; paymentMethod: string; receiptUrl?: string },
  ) =>
    api
      .post<OrderDetail>(`/payments/orders/${orderId}/collect-advance`, data)
      .then((r) => r.data),

  updateAdvance: (
    paymentId: string,
    data: { amount: number; paymentMethod: string; receiptUrl?: string },
  ) =>
    api
      .patch<OrderDetail>(`/payments/advance/${paymentId}`, data)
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
      amount: number;
      paymentMethod?: string;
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
