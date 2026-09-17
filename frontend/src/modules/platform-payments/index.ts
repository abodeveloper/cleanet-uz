import type {
  SubscriptionInvoiceStatus,
  SubscriptionPaymentMethod,
} from '@/modules/subscription';

/** Platforma obuna to‘lovi qatori — barcha mijoz korxonalar. */
export interface PlatformPaymentRow {
  id: string;
  companyId: string;
  companyName: string | null;
  amount: string;
  status: SubscriptionInvoiceStatus;
  method: SubscriptionPaymentMethod;
  periodStart: string;
  periodEnd: string;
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
