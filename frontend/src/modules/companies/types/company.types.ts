import type { SubscriptionStatus } from '../schemas/company.schema';

export interface PrimaryAdminContact {
  fullName: string;
  phone: string;
}

export interface Company {
  id: string;
  name: string;
  phone: string | null;
  logoUrl: string | null;
  subscriptionStatus: SubscriptionStatus;
  /**
   * Serverda hisoblangan holat (`SubscriptionState`): arxivlanganlik, muddat
   * va to'xtatilganlik shu yerda birlashtirilgan. Ro'yxat SHUNI ko'rsatadi.
   */
  state: string;
  isActive: boolean;
  /** To'lov qayergacha qilingan (cheksiz rejimda ham saqlanadi). */
  subscriptionExpiresAt: string | null;
  isUnlimited: boolean;
  monthlyFee: string | null;
  createdAt: string;
  /** Birinchi faol korxona rahbari. */
  primaryAdmin: PrimaryAdminContact | null;
  /** Ro‘yxatdagi mini-preview. */
  usagePreview?: {
    orders: number;
    users: number;
  };
}

/** Korxonada qancha ish ma'lumoti bor — o'chirish mumkinligini shu belgilaydi. */
export interface CompanyUsage {
  orders: number;
  customers: number;
  payments: number;
  expenses: number;
  users: number;
  /** Buyurtmadan tashqari pul/ish yozuvlari (kassa, oylik, obuna to'lovi). */
  otherRecords: number;
  /** Demo korxona — ma'lumotlari bilan istalgan payt o'chirish mumkin. */
  isDemo: boolean;
  hasBusinessData: boolean;
  archivedAt: string | null;
  /** Arxivda necha kundan beri turibdi. */
  daysArchived: number | null;
  purgeAfterDays: number;
  /** Ma'lumotlari bilan o'chirish mumkinmi (arxiv muddati o'tganmi). */
  canPurge: boolean;
  purgeBlockedReason: string | null;
}

/** Rahbar yaratilganda/paroli tiklanganda bir marta qaytariladigan ma'lumot. */
export interface CompanyAdminCredentials {
  id: string;
  fullName: string;
  phone: string;
  temporaryPassword: string;
}


/** Super admin korxona kartochkasi — faqat ko'rish. */
export type OverviewAlertSeverity = 'critical' | 'warning' | 'info';

export type OverviewAlertCode =
  | 'subscription_expired'
  | 'subscription_grace'
  | 'subscription_expiring'
  | 'subscription_suspended'
  | 'subscription_cancelled'
  | 'telegram_health'
  | 'telephony_incomplete'
  | 'archive_purge_ready'
  | 'archive_active';

export interface OverviewAlert {
  code: OverviewAlertCode;
  severity: OverviewAlertSeverity;
}

export interface CompanyOverview {
  profile: {
    id: string;
    name: string;
    logoUrl: string | null;
    phone: string | null;
    customerPhone: string | null;
    address: string | null;
    isActive: boolean;
    archivedAt: string | null;
    createdAt: string;
    updatedAt: string;
    primaryAdmin: PrimaryAdminContact | null;
    /** Yuz orqali kirish yoqilganmi — platforma uni faqat o'chira oladi. */
    faceLoginRequired?: boolean;
    /** Rahmat onlayn to'lovi: Cleanet ruxsati va rahbar yoqqani. */
    rahmatAllowed?: boolean;
    rahmatEnabled?: boolean;
    /** AI yordamchi yoqiqmi — platforma qarori. */
    aiEnabled?: boolean;
    /** Korxonaga alohida berilgan oylik AI hisobi ($); `null` — umumiy. */
    aiMonthlyUsd?: number | null;
    /** Tarif qiymati; alohida bo'sh bo'lsa shu ishlaydi. */
    aiPlanMonthlyUsd?: number | null;
    aiPlanDailyUserLimit?: number | null;
    /** Korxonaga alohida kunlik maksimum; `null` — umumiy. */
    aiDailyUserLimit?: number | null;
    aiTalkMinutes?: number;
    /** Korxona o'z AI kalitini ishlatadi — Cleanet chegaralari ishlamaydi. */
    aiOwnKey?: boolean;
  };
  usage: CompanyUsage;
  settings: {
    retention: {
      auditDays: number;
      orderHistoryDays: number;
      recordingDays: number;
    };
    workRules: {
      actionPermissions: Record<string, string[]>;
      fieldRules: Record<string, string>;
      timingRules: Record<string, number>;
      packagingRacks: { mode: string; rows: number; columns: number };
      dryingLocations: { rows: number; express: string[] };
      intakeLocations: { rows: number; express: string[] };
      warehouseLocations: { rows: number };
    };
    finance: {
      waiverMaxAmount: string;
      waiverCommentThreshold: string;
    };
    quality: {
      qualityCallEnabled: boolean;
    };
    notifications: {
      totalTopics: number;
      customizedTopicCount: number;
      disabledChannelCount: number;
      customizedTopics: string[];
    };
  };
  integrations: {
    telegram: {
      enabled: boolean;
      username: string | null;
      health: {
        status: string;
        detail: string | null;
        telegramUrl: string | null;
        lastErrorMessage: string | null;
      } | null;
      tokenConfigured: boolean;
      webhookConfigured: boolean;
    };
    telephony: {
      enabled: boolean;
      provider: string | null;
      credentialsConfigured: boolean;
      webhookConfigured: boolean;
      recordingRetentionDays: number;
    };
  };
  users: {
    total: number;
    active: number;
    byRole: Record<string, number>;
    telegramLinked: number;
  };
  alerts: OverviewAlert[];
  activity: {
    lastOrderAt: string | null;
    lastLoginAt: string | null;
  };
  recentSettingsChanges: Array<{
    id: string;
    entityType: string;
    entityId: string;
    action: string;
    actorName: string | null;
    actorRole: string | null;
    note: string | null;
    snapshot: Record<string, unknown> | null;
    createdAt: string;
  }>;
  platformDefaults: {
    graceDays: number;
  };
  companyGraceDays: number | null;
}

export interface CreateCompanyResponse {
  company: Company;
  initialAdmin: {
    fullName: string;
    phone: string;
    temporaryPassword: string;
  };
}
