/**
 * Hodisa navbati (outbox) — super admin ko'radigan yetkazish holati.
 *
 * Navbat hodisadan chiqadigan ishni (bildirishnoma, sifat qo'ng'irog'i,
 * sotuv konversiyasi) kafolatlaydi. Bajarilmagan qator bazada qoladi —
 * shu sahifa uni ko'rinadigan qiladi va qayta urinish imkonini beradi.
 */
export type OutboxStatus = 'pending' | 'processing' | 'delivered' | 'failed';

export type OutboxConsumer =
  | 'notifications'
  | 'quality_follow_up'
  | 'sales_follow_up';

export const OUTBOX_STATUSES: OutboxStatus[] = [
  'pending',
  'processing',
  'failed',
];

export const OUTBOX_CONSUMERS: OutboxConsumer[] = [
  'notifications',
  'quality_follow_up',
  'sales_follow_up',
];

export interface OutboxHealth {
  pending: number;
  processing: number;
  failed: number;
  /** Eng eski bajarilmagan qatorning yoshi (daqiqa). */
  oldestPendingMinutes: number | null;
}

export interface OutboxRow {
  id: string;
  companyId: string;
  activityLogId: string;
  consumer: OutboxConsumer;
  status: OutboxStatus;
  attempts: number;
  nextAttemptAt: string;
  lastError: string | null;
  deliveredAt: string | null;
  createdAt: string;
  activityLog?: {
    id: string;
    orderId: string;
    activityType: string;
  } | null;
}
