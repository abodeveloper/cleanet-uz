import { api } from '@/api';

export interface CompanyClickSettings {
  enabled: boolean;
  merchantId: string | null;
  serviceId: string | null;
  merchantUserId: string | null;
  hasSecretKey: boolean;
  configured: boolean;
  ready: boolean;
  webhookUrl: string | null;
}

export type UpdateCompanyClickSettingsPayload = {
  enabled?: boolean;
  merchantId?: string;
  serviceId?: string;
  merchantUserId?: string;
  secretKey?: string;
  clearSecret?: boolean;
};

export const companyClickApi = {
  getSettings: () =>
    api.get<CompanyClickSettings>('/company-click/settings').then((r) => r.data),
  updateSettings: (data: UpdateCompanyClickSettingsPayload) =>
    api
      .patch<CompanyClickSettings>('/company-click/settings', data)
      .then((r) => r.data),
};

export type OrderClickCheckout = {
  paymentId: string;
  orderId: string;
  amount: string;
  paymentUrl: string;
};

export const orderClickApi = {
  checkout: (orderId: string, amount?: number, asAdvance?: boolean) =>
    api
      .post<OrderClickCheckout>(`/payments/orders/${orderId}/click/checkout`, {
        ...(amount != null ? { amount } : {}),
        ...(asAdvance ? { asAdvance: true } : {}),
      })
      .then((r) => r.data),
};

/** Havolani mijozga KORXONA botida yuborish mumkinmi (`reason` — nega yo'q). */
export type ClickBotShareStatus = {
  available: boolean;
  reason: 'no_bot' | 'not_linked' | 'not_pending' | null;
};

export const clickBotShareApi = {
  status: (paymentId: string) =>
    api
      .get<ClickBotShareStatus>(`/payments/${paymentId}/click/bot-share`)
      .then((r) => r.data),
  send: (paymentId: string) =>
    api
      .post<{ sent: true }>(`/payments/${paymentId}/click/bot-share`)
      .then((r) => r.data),
};
