import { api } from '@/api';
import type {
  ClickCheckoutResult,
  CompanySubscription,
  SubscriptionInvoice,
  SubscriptionStatusView,
} from '../types/subscription.types';
import type {
  EditInvoiceFormData,
  RenewSubscriptionFormData,
  UpdateSubscriptionPayload,
} from '../schemas/subscription.schema';

export const subscriptionApi = {
  // ===== Korxona tarafi =====
  getStatus: () =>
    api.get<SubscriptionStatusView>('/subscription/status').then((r) => r.data),

  getMyInvoices: () =>
    api
      .get<SubscriptionInvoice[]>('/subscription/invoices')
      .then((r) => r.data),

  clickCheckout: (data: { months?: number }) =>
    api
      .post<ClickCheckoutResult>('/subscription/click/checkout', data)
      .then((r) => r.data),

  // ===== Super admin tarafi =====
  getCompany: (companyId: string) =>
    api
      .get<CompanySubscription>(`/companies/${companyId}/subscription`)
      .then((r) => r.data),

  renew: (companyId: string, data: RenewSubscriptionFormData) =>
    api
      .post<CompanySubscription>(`/companies/${companyId}/subscription/renew`, {
        unit: data.mode === 'period' ? data.unit : undefined,
        count: data.mode === 'period' ? Number(data.count) : undefined,
        expiresAt: data.mode === 'date' ? data.expiresAt : undefined,
        amount: Number(data.amount),
        method: data.method,
        note: data.note?.trim() || undefined,
      })
      .then((r) => r.data),

  update: (companyId: string, data: UpdateSubscriptionPayload) =>
    api
      .patch<CompanySubscription>(`/companies/${companyId}/subscription`, data)
      .then((r) => r.data),

  suspend: (companyId: string, reason?: string) =>
    api
      .post<CompanySubscription>(`/companies/${companyId}/subscription/suspend`, {
        reason,
      })
      .then((r) => r.data),

  resume: (companyId: string) =>
    api
      .post<CompanySubscription>(`/companies/${companyId}/subscription/resume`, {})
      .then((r) => r.data),

  updateInvoice: (
    companyId: string,
    invoiceId: string,
    data: EditInvoiceFormData,
  ) =>
    api
      .patch<CompanySubscription>(
        `/companies/${companyId}/subscription/invoices/${invoiceId}`,
        {
          amount: Number(data.amount),
          method: data.method,
          paidAt: data.paidAt || undefined,
          note: data.note?.trim() ?? '',
        },
      )
      .then((r) => r.data),

  cancelInvoice: (companyId: string, invoiceId: string, reason?: string) =>
    api
      .post<CompanySubscription>(
        `/companies/${companyId}/subscription/invoices/${invoiceId}/cancel`,
        { reason },
      )
      .then((r) => r.data),

  cancel: (companyId: string, reason?: string) =>
    api
      .post<CompanySubscription>(`/companies/${companyId}/subscription/cancel`, {
        reason,
      })
      .then((r) => r.data),
};
