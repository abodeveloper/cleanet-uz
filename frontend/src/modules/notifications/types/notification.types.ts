export type NotificationCategory =
  | 'order'
  | 'task'
  | 'payment'
  | 'warehouse'
  | 'system';

export interface AppNotification {
  id: string;
  category: NotificationCategory;
  type: string;
  title: string;
  body: string | null;
  data: {
    orderId?: string;
    orderNumber?: number;
    url?: string;
    [key: string]: unknown;
  } | null;
  isRead: boolean;
  /** Operatorning «Umumiy» yorlig'i (boshqa rolda doim `false`). */
  shared?: boolean;
  createdAt: string;
}

/** Operator qo'ng'iroqchasining yorliqlari. */
export type NotificationTab = 'mine' | 'shared';

export interface NotificationsPage {
  items: AppNotification[];
  nextCursor: string | null;
  unreadCount: number;
}

// SSE oqimidan keladigan xabar shakllari.
/** «Ish jarayoni» doskalari uchun signal turlari (backend bilan bir xil). */
export type OpsStreamTopic = 'workshop' | 'logistics' | 'queues';

export type NotificationStreamEvent =
  /** `watch` — kuzatuvchi nusxasi: ishni boshqa odam qiladi; `quiet` — oynachasiz. */
  | { kind: 'notification'; notification: AppNotification; unreadCount: number; watch?: boolean; quiet?: boolean }
  | { kind: 'unread'; unreadCount: number }
  | { kind: 'ops'; topic: OpsStreamTopic }
  /** Shu qurilma chiqarildi (parol o'zgardi, rahbar chiqardi) — oqim uziladi. */
  /** Profil boshqa qurilmada o'zgardi — `/auth/me` ni qayta so'ra. */
  | { kind: 'profile' }
  /** Kiruvchi qo'ng'iroq bosqichi (`modules/telephony-call`). */
  | import('@/modules/telephony-call/incoming-call').IncomingCallEvent
  | { kind: 'session_revoked'; reason?: string };

// ---- Sozlamalar ----

export type NotificationChannelKey = 'in_app' | 'sms' | 'telegram';
export type NotificationAudience = 'staff' | 'customer';

export interface NotificationExample {
  /** Turg'un kalit — i18n tarjimasi uchun (`notificationSettings.examples.<id>`). */
  id?: string;
  text: string;
  who: string;
  when: string;
}

export interface NotificationTopicSetting {
  key: string;
  audience: NotificationAudience;
  channels: NotificationChannelKey[];
  examples: NotificationExample[];
  values: Record<string, boolean>;
}

export interface NotificationSettingsResponse {
  topics: NotificationTopicSetting[];
}

export type NotificationPreferences = Record<
  string,
  Partial<Record<NotificationChannelKey, boolean>>
>;

// ---- Shaxsiy sozlama: kuzatuvchi xabarlari (backend `notification-levels.ts`) ----

export type WatchLevelKey = 'problem' | 'workshop' | 'routine';

export interface WatchLevelSetting {
  key: WatchLevelKey;
  /** Ilovada (qo'ng'iroqcha). */
  inApp: boolean;
  /** Telefonga: push + Telegram. */
  phone: boolean;
  defaultInApp: boolean;
  defaultPhone: boolean;
}

export interface MyNotificationPreferencesResponse {
  levels: WatchLevelSetting[];
}

export type MyNotificationPreferences = Partial<
  Record<WatchLevelKey, { inApp: boolean; phone: boolean }>
>;
