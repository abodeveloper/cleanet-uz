import { api } from '@/api';

export type PlatformDashboardPeriod = '30' | '90';

export type WorklistReason =
  | 'no_admin'
  | 'purge_ready'
  | 'expired'
  | 'grace'
  | 'suspended'
  | 'expiring';

export interface PlatformDashboardPrimaryAdmin {
  fullName: string;
  phone: string;
}

export interface PlatformDashboard {
  periodDays: number;
  attention: {
    expiringSoon: number;
    /** Muddati o'tgan, lekin imtiyozli muhlat hali tugamagan. */
    grace: number;
    expired: number;
    suspended: number;
    cancelled: number;
    archived: number;
    purgeReady: number;
    /** Faol rahbari yo'q — korxona umuman ishlay olmaydi. */
    noAdmin: number;
  };
  portfolio: {
    total: number;
    active: number;
    trial: number;
    unlimited: number;
    mrr: number;
    /** MRR ichidan muddati tugayotgan/muhlatdagi qism. */
    mrrAtRisk: number;
    paidThisPeriod: number;
    invoiceCountThisPeriod: number;
    /** Davr ichida qo'shilgan yangi korxonalar. */
    newThisPeriod: number;
  };
  trends: {
    companiesCreated: Array<{ date: string; count: number }>;
    paymentsReceived: Array<{ date: string; amount: number }>;
  };
  distribution: Array<{ state: string; count: number }>;
  worklist: Array<{
    companyId: string;
    name: string;
    state: string;
    reason: WorklistReason;
    expiresAt: string | null;
    monthlyFee: string | null;
    primaryAdmin: PlatformDashboardPrimaryAdmin | null;
  }>;
  recentCompanies: Array<{
    id: string;
    name: string;
    phone: string | null;
    state: string;
    subscriptionStatus: string;
    createdAt: string;
    primaryAdmin: PlatformDashboardPrimaryAdmin | null;
  }>;
  health: {
    telegramBotConfigured: boolean;
    aiConfigured: boolean;
    warnDays: number;
    graceDays: number;
    purgeAfterDays: number;
  };
}

export const platformDashboardApi = {
  get: (period: PlatformDashboardPeriod = '30') =>
    api
      .get<PlatformDashboard>('/platform/dashboard', { params: { period } })
      .then((r) => r.data),
};
