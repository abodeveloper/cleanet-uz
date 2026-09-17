/** Backend `resolveSubscription` qaytaradigan holat kodlari (bir xil nomlar). */
export type SubscriptionState =
  | 'trial'
  | 'active'
  | 'expiring_soon'
  | 'grace'
  | 'expired'
  | 'suspended'
  | 'cancelled'
  | 'disabled';

/** Tizimga ta'siri — yozuv/o'qish ruxsati shunga qarab hal qilinadi. */
export type SubscriptionAccessMode = 'full' | 'read_only' | 'blocked';

/** Banner rangi shunga qarab tanlanadi. */
export type SubscriptionSeverity = 'none' | 'info' | 'warning' | 'critical';

export type SubscriptionPaymentMethod =
  | 'cash'
  | 'card'
  | 'bank_transfer'
  | 'payme'
  | 'click'
  | 'other';

export type SubscriptionInvoiceStatus = 'paid' | 'pending' | 'cancelled';

export interface PrimaryAdminContact {
  fullName: string;
  phone: string;
}

export interface SubscriptionSnapshot {
  state: SubscriptionState;
  mode: SubscriptionAccessMode;
  severity: SubscriptionSeverity;
  expiresAt: string | null;
  graceEndsAt: string | null;
  daysLeft: number | null;
  message: string | null;
  /** Cheksiz rejim yoqilganmi (muddat saqlangan bo'lsa ham). */
  isUnlimited: boolean;
  /** To'xtatilgan obunada muzlatilgan qolgan kunlar. */
  frozenDaysLeft: number | null;
}

export interface SubscriptionSupportContacts {
  supportPhone: string | null;
  salesPhone: string | null;
  contactTelegram: string | null;
}

export interface SubscriptionStatusView extends SubscriptionSnapshot {
  status: 'trial' | 'active' | 'suspended' | 'cancelled';
  startedAt: string | null;
  contacts: SubscriptionSupportContacts;
  /** Oylik narx — Click checkout uchun. */
  monthlyFee: string | null;
  /** Click yoqilgan va oylik narx bor. */
  clickCheckoutAvailable: boolean;
}

export interface ClickCheckoutResult {
  invoiceId: string;
  amount: string;
  months: number;
  periodStart: string;
  periodEnd: string;
  paymentUrl: string;
}

export interface SubscriptionInvoice {
  id: string;
  periodStart: string;
  periodEnd: string;
  amount: string;
  status: SubscriptionInvoiceStatus;
  method: SubscriptionPaymentMethod;
  paidAt: string | null;
  note: string | null;
  createdAt: string;
}

/** Super admin korxona kartasi uchun to'liq ko'rinish. */
export interface CompanySubscription {
  companyId: string;
  companyName: string;
  phone: string | null;
  customerPhone: string | null;
  address: string | null;
  createdAt: string;
  primaryAdmin: PrimaryAdminContact | null;
  status: 'trial' | 'active' | 'suspended' | 'cancelled';
  isActive: boolean;
  startedAt: string | null;
  /** To'lov qayergacha qilingan — cheksiz rejimda ham saqlanadi. */
  expiresAt: string | null;
  /**
   * Cheksizlik bekor qilinsa qaysi sanaga qaytiladi. Ustun bo'sh bo'lsa
   * to'lovlar jurnalidagi oxirgi davrdan olinadi.
   */
  paidThroughAt: string | null;
  isUnlimited: boolean;
  suspendedAt: string | null;
  graceDays: number | null;
  monthlyFee: string | null;
  billingNote: string | null;
  snapshot: SubscriptionSnapshot;
  invoices: SubscriptionInvoice[];
  totalPaid: number;
}
