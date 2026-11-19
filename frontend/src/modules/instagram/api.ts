import { api } from '@/api';

export interface InstagramAccountView {
  id: string;
  username: string | null;
  igAccountId: string;
  /** Webhook obunasi — xabarlar shu hisobdan keladimi. */
  subscribed: boolean;
  lastError: string | null;
  connectedAt: string;
}

export interface InstagramStatus {
  /** Platforma Meta ilovasini sozlaganmi (super admin). */
  available: boolean;
  /** Instagram AI agenti yoqilgan (Telegram AI'dan alohida). */
  aiEnabled: boolean;
  accounts: InstagramAccountView[];
}

export interface InstagramConnectResult extends InstagramStatus {
  connected: string[];
  /** Boshqa korxonaga ulangan, shuning uchun o'tkazib yuborilgan hisoblar. */
  skipped: string[];
}

export const instagramApi = {
  status: () =>
    api.get<InstagramStatus>('/instagram/accounts').then((r) => r.data),
  connectUrl: () =>
    api.post<{ url: string }>('/instagram/connect-url').then((r) => r.data),
  connect: (data: { code: string; state: string }) =>
    api
      .post<InstagramConnectResult>('/instagram/connect', data)
      .then((r) => r.data),
  setAi: (enabled: boolean) =>
    api.patch<InstagramStatus>('/instagram/ai', { enabled }).then((r) => r.data),
  disconnect: (id: string) =>
    api.delete<InstagramStatus>(`/instagram/accounts/${id}`).then((r) => r.data),
};
