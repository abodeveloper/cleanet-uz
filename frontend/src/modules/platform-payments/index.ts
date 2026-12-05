import type {
  SubscriptionInvoiceStatus,
  SubscriptionPaymentMethod,
} from '@/modules/subscription';

/** Pul nima uchun kelgan: obuna yoki SMS balansini to‘ldirish. */
export type PlatformPaymentKind = 'subscription' | 'sms';
export const PLATFORM_PAYMENT_KINDS: PlatformPaymentKind[] = ['subscription', 'sms'];

/** Cleanet'ga kelgan pul qatori — obuna yoki SMS to‘ldirish, barcha mijoz korxonalar. */
export interface PlatformPaymentRow {
  id: string;
  kind: PlatformPaymentKind;
  companyId: string;
  companyName: string | null;
  amount: string;
  status: SubscriptionInvoiceStatus;
  /** SMS to‘ldirishda `manual` ham bo‘ladi (super admin qo‘lda qo‘shgan). */
  method: SubscriptionPaymentMethod | 'manual';
  /** SMS to‘ldirishda davr yo‘q. */
  periodStart: string | null;
  periodEnd: string | null;
  paidAt: string | null;
  note: string | null;
  createdAt: string;
  createdByName: string | null;
  externalProvider: string | null;
  externalId: string | null;
}

export interface PlatformPaymentsSummary {
  paidAmount: string;
  paidCount: number;
  pendingAmount: string;
  pendingCount: number;
  cancelledCount: number;
  /** Kelgan pulning bo‘linishi (eski serverda yo‘q). */
  paidByKind?: Record<PlatformPaymentKind, string>;
}

export const PLATFORM_PAYMENT_STATUSES: SubscriptionInvoiceStatus[] = [
  'paid',
  'pending',
  'cancelled',
];

export const PLATFORM_PAYMENT_METHODS: SubscriptionPaymentMethod[] = [
  'cash',
  'card',
  'bank_transfer',
  'payme',
  'click',
  'other',
];
