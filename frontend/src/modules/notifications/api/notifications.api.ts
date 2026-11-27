import { api } from '@/api';
import type {
  NotificationsPage,
  NotificationSettingsResponse,
  NotificationPreferences,
  MyNotificationPreferences,
  MyNotificationPreferencesResponse,
} from '../types/notification.types';

export const notificationsApi = {
  list: (params?: { cursor?: string; limit?: number; unreadOnly?: boolean }) =>
    api
      .get<NotificationsPage>('/notifications', {
        params: {
          cursor: params?.cursor,
          limit: params?.limit,
          unreadOnly: params?.unreadOnly ? 'true' : undefined,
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

/** Korxonaning o'z kod shabloni (nom qotirilgan) — Eskiz holati. */
export type CompanyCodeTemplate = {
  kind: 'login_code' | 'family_code';
  /** `pending` — hali yuborilmagan; `missing` — yuborilgan, Eskiz'da yo'q; qolgani Eskiz holati. */
  state:
    | 'pending'
    | 'moderation'
    | 'in_process'
    | 'approved'
    | 'rejected'
    | 'unknown'
    | 'missing';
  /** SMS ketadimi. */
  open: boolean;
  submittedAt: string | null;
  error: string | null;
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
  codeTemplates?: CompanyCodeTemplate[];
  /** SMS'dagi qisqa nom (bo'sh — asosiy nom), amalda chiqadigan nom va chegara. */
  smsName?: string | null;
  smsNameShown?: string;
  companyName?: string | null;
  smsNameMax?: number;
  allowed?: boolean;
  ownLimit?: number | null;
  platformLimit?: number;
};
