import type { CustomerSegment, CustomerSource, CustomerStage } from '../constants';

export interface Customer {
  id: string;
  fullName: string;
  phoneNumber: string;
  phoneNumber2: string | null;
  address: string | null;
  addressDetails: string | null;
  locationLat: string | null;
  locationLng: string | null;
  /** Nuqta manbasi (`pin-source.ts`); `search` — taxminiy. */
  locationSource?: string | null;
  segment: CustomerSegment | null;
  source: CustomerSource;
  sourceNote: string | null;
  debtBalance: string;
  debtDueAt: string | null;
  isActive: boolean;
  isBlacklisted: boolean;
  /** SMS olishdan voz kechgan (Eskiz shartnomasi 2.6). */
  smsOptOut?: boolean;
  /** Aksiya SMS'iga rozilik (alohida, `promo-sms-rules.ts`). Eski serverda yo'q. */
  promoSmsConsentAt?: string | null;
  /** `kabinet` — mijozning o'zi, `staff` — xodim yozgan. */
  promoSmsConsentSource?: 'kabinet' | 'staff' | null;
  /** Shaxsiy ma'lumotlarga rozilik — mijozning o'zi, Kabinetda. Eski serverda yo'q. */
  pdConsentAt?: string | null;
  /** Javobsiz qo'ng'iroqdan saqlangan — ism o'rnida raqam turadi. */
  nameUnknown?: boolean;
  /** Bosqich (ro'yxat va kartada). */
  stage?: CustomerStage;
  telegramChatId?: string | null;
  telegramUsername?: string | null;
  telegramLinkedPhone?: string | null;
  lastLocationSource?: 'erp' | 'telegram_staff' | 'telegram_customer' | null;
  lastLocationAt?: string | null;
  /** Botdagi baholar: o'rtacha, soni, oxirgi 5 tasi (izoh bilan). */
  ratings?: CustomerRatingSummary | null;
  /** Bekor qilinganlarsiz (faqat bitta mijoz javobida). */
  ordersCount?: number;
  /** Hozir ochiq buyurtmalari, yangisi birinchi. */
  openOrders?: { id: string; orderNumber: number; status: string }[];
  createdAt: string;
  updatedAt: string;
}

export interface Debtor {
  id: string;
  fullName: string;
  phoneNumber: string;
  phoneNumber2: string | null;
  debtBalance: string;
  debtDueAt: string | null;
  overdue: boolean;
  unpaidOrders: number;
}

export interface DebtorsSummary {
  totalDebt: string;
  debtorCount: number;
  overdueCount: number;
  overdueAmount: string;
}

export type CustomerRatingSummary = {
  average: number;
  count: number;
  recent: {
    orderId: string;
    orderNumber: number;
    rating: number;
    comment: string | null;
    ratedAt: string | null;
  }[];
};

export type CustomerStageCounts = Record<'all' | CustomerStage, number>;

/** Gaplashayotganda kerak bo'lgan pul (backend `customerPerks`). */
export interface CustomerPerks {
  bonus: number;
  bonusExpiry: { amount: number; at: string } | null;
  bonusMaxPercent: number;
  gifts: {
    id: string;
    rewardType: string;
    rewardValue: number;
    /** Shaxsiy promokod — mijoz o'zi aytadi; `null` — o'zi qo'llanadi. */
    code: string | null;
    expiresAt: string | null;
  }[];
  debt: number;
  debtDueAt: string | null;
}
