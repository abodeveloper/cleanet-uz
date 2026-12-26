import { api } from '@/api';
import type {
  NotificationsPage,
  NotificationTab,
  NotificationSettingsResponse,
  NotificationPreferences,
  MyNotificationPreferences,
  MyNotificationPreferencesResponse,
} from '../types/notification.types';

export const notificationsApi = {
  list: (params?: { cursor?: string; limit?: number; unreadOnly?: boolean; tab?: NotificationTab }) =>
    api
      .get<NotificationsPage>('/notifications', {
        params: {
          cursor: params?.cursor,
          limit: params?.limit,
          unreadOnly: params?.unreadOnly ? 'true' : undefined,
          tab: params?.tab,
        },
      })
      .then((r) => r.data),

  unreadCount: () =>
    api
      .get<{ unreadCount: number }>('/notifications/unread-count')
      .then((r) => r.data.unreadCount),

  markRead: (id: string) =>
    api
      .patch<{ unreadCount: number }>(`/notifications/${id}/read`)
      .then((r) => r.data),

  markAllRead: () =>
    api
      .patch<{ unreadCount: number }>('/notifications/read-all')
      .then((r) => r.data),

  getSettings: () =>
    api
      .get<NotificationSettingsResponse>('/notifications/settings')
      .then((r) => r.data),

  updateSettings: (preferences: NotificationPreferences) =>
    api
      .put<NotificationSettingsResponse>('/notifications/settings', { preferences })
      .then((r) => r.data),

  getCustomerSms: () =>
    api
      .get<CustomerSmsOverview>('/notifications/settings/sms')
      .then((r) => r.data),

  updateCustomerSms: (data: {
    enabled?: boolean;
    groups?: string[];
    alsoTelegram?: boolean;
    smsName?: string;
  }) =>
    api
      .put<CustomerSmsOverview>('/notifications/settings/sms', data)
      .then((r) => r.data),

  getMyPreferences: () =>
    api
      .get<MyNotificationPreferencesResponse>('/notifications/my-preferences')
      .then((r) => r.data),

  updateMyPreferences: (preferences: MyNotificationPreferences) =>
    api
      .put<MyNotificationPreferencesResponse>('/notifications/my-preferences', {
        preferences,
      })
      .then((r) => r.data),
};

/** Telegramsiz mijozga SMS — korxona o'chirgichi va shu oy sarfi. */
export type CustomerSmsOverview = {
  enabled: boolean;
  /** Platforma Eskiz hisobi sozlanganmi. */
  platformReady: boolean;
  /** Oylik SMS qismlari chegarasi; 0 — cheklanmagan. */
  limit: number;
  used: number;
  /** Shu oy yuborilmagan (xato, chegara, sozlanmagan). */
  notSent: number;
  /** Aksiya SMS'iga rozi mijozlar soni. Eski serverda yo'q. */
  promoConsents?: number;
  /** Rozilar qayerdan kelgani (eski serverda yo'q). */
  promoConsentsBySource?: { bot: number; kabinet: number; staff: number };
  /**
   * Nega ketmaydi: `platform` — Cleanet SMS'ni hammaga o'chirgan,
   * `not_allowed` — bu korxonaga ruxsat yo'q, `company` — o'zi o'chirgan.
   */
  off?: 'platform' | 'not_allowed' | 'company' | null;
  /** Tanlangan SMS guruhlari va hammasi (tartib bilan). */
  groups?: string[];
  allGroups?: string[];
  /** Chegara korxonaga alohida berilganmi. */
  limitOwn?: boolean;
  /** Telegramdagi mijozga ham SMS (aks holda faqat Telegramsizga). */
  alsoTelegram?: boolean;
  /** Kod SMS'ining korxona nomi bilan Eskiz shablonlari va holati. */
  /** SMS'dagi qisqa nom (bo'sh — asosiy nom), amalda chiqadigan nom va chegara. */
  smsName?: string | null;
  smsNameShown?: string;
  companyName?: string | null;
  smsNameMax?: number;
  allowed?: boolean;
  ownLimit?: number | null;
  platformLimit?: number;
  /** `at_cost` — hamma SMS balansdan tannarxda, chegarasiz. Eski serverda yo'q. */
  billing?: 'included' | 'at_cost';
  /** Korxona SMS balansi (tekin qism tugagach xizmat SMS'i ham shundan). */
  balance?: number | null;
  /** Shu oy balans yetmagani uchun ketmaganlar. */
  noBalance?: number;
  /** Shu oy kim hisobidan ketgani, qismlar: tekin / balans / Cleanet. */
  paidBy?: { quota: number; balance: number; cleanet: number };
  /** Shu oy ketmaganlar — holat bo'yicha soni (`opted_out`, `failed`, …). */
  notSentBy?: Partial<Record<'opted_out' | 'failed' | 'no_balance' | 'limit' | 'not_configured', number>>;
  /** Mijoz boti va unga ulangan faol mijozlar (eski serverda yo'q). */
  telegram?: { botConnected: boolean; botUsername: string | null; customers: number; inBot: number };
  /** Mijoz mavzusi kaliti → haqiqiy SMS matni namunasi (eski serverda yo'q). */
  samples?: Record<string, string>;
};
