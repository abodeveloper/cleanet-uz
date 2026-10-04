/** Nima sanaladi — rol shundan chiqadi (backend `INCENTIVE_METRICS`). */
export type IncentiveMetric =
  | 'washed_area'
  | 'packed_area'
  | 'on_site_area'
  | 'driver_orders';
/** Jamoa rejasi yoki shaxsiy maqsad. */
export type IncentiveScope = 'team' | 'individual';
/** Davr — bir butun: kun, hafta (dushanba–yakshanba), oy. */
export type IncentivePeriod = 'day' | 'week' | 'month';
/** Birlik uchun qo'shimcha yoki maqsadga yetganda qat'iy summa. */
export type IncentiveRewardKind = 'per_unit' | 'fixed';
/** O'lchov birligi: m² yoki buyurtma soni. */
export type IncentiveUnit = 'sqm' | 'orders';

export interface IncentiveTier {
  threshold: number;
  reward: number;
}

/**
 * Pog'onalar pulga qanday aylanadi — backend `incentive-math.ts` ko'zgusi:
 * `bracket` pog'ona-pog'ona (default), `flat` butun kun bitta narxda,
 * `excess` faqat rejadan oshgan qismi.
 */
export type IncentiveRewardMode = 'bracket' | 'flat' | 'excess';

export interface IncentiveVersion {
  id: string;
  rewardMode: IncentiveRewardMode;
  /** `YYYY-MM-DD` — shu kundan amal qiladi. */
  effectiveFrom: string;
  active: boolean;
  tiers: IncentiveTier[];
  /** Shaxsiy minimum, m² — hamma pog'onaga bitta (0 = yuvgan har kim). */
  minMeasure: number;
  createdAt: string;
}

export interface IncentiveRule {
  id: string;
  name: string;
  roles: string[];
  metric: IncentiveMetric;
  scope: IncentiveScope;
  period: IncentivePeriod;
  rewardKind: IncentiveRewardKind;
  archivedAt: string | null;
  /** Arxivlangan qoida shu kungacha ishlaydi (davr oxiri); arxivlanmagan — `null`. */
  archiveEndsOn: string | null;
  createdAt: string;
  /** Bugun amaldagi versiya (`null` — hali boshlanmagan). */
  current: IncentiveVersion | null;
  /** Kuchga kirmagan versiyalar — eng yaqini birinchi. */
  upcoming: IncentiveVersion[];
  evaluatedDays: number;
  lastEvaluatedDay: string | null;
}

export interface IncentiveAwardRow {
  id: string;
  workerId: string;
  workerName: string | null;
  measure: number;
  qualified: boolean;
  rewardRate: number;
  amount: number;
  status: 'active' | 'cancelled';
  cancelledAt: string | null;
  cancelledByName: string | null;
  cancelReason: string | null;
}

export interface IncentiveDayRow {
  id: string;
  /** Davr boshi (kunlikda — kunning o'zi). */
  dayKey: string;
  /** Davr oxiri. */
  periodTo: string;
  status: 'evaluated' | 'skipped';
  teamTotal: number;
  contributors: number;
  average: number;
  minimum: number;
  rewardMode: IncentiveRewardMode;
  /** Jamoaning kunlik rag'bat puli. */
  pool: number;
  tierThreshold: number | null;
  rewardRate: number | null;
  awards: IncentiveAwardRow[];
}

/**
 * Pog'ona: chegara, uning minimumi (chegara ÷ yuvganlar soni × foiz) va
 * narxi. Xodim jamoa yetgan pog'onalardan O'ZI minimumiga yetgan eng
 * yuqorisining narxini oladi.
 */
export interface IncentiveStep extends IncentiveTier {
  minimum: number;
  rate: number;
  /** Jamoa shu chegaraga yetganmi. */
  reached: boolean;
}

export interface IncentiveProgress {
  ruleId: string;
  name: string;
  metric: IncentiveMetric;
  unit: IncentiveUnit;
  scope: IncentiveScope;
  period: IncentivePeriod;
  rewardKind: IncentiveRewardKind;
  /** Joriy davr (`YYYY-MM-DD`). */
  periodFrom: string;
  periodTo: string;
  /** Xodim davr shu holatda tugasa oladigan summa. */
  selfEstimate: number;
  dayKey: string;
  tiers: IncentiveTier[];
  /** Shaxsiy minimum, m² — hamma pog'onaga bitta (0 = yuvgan har kim). */
  minMeasure: number;
  rewardMode: IncentiveRewardMode;
  /** Eng yuqori yetilgan pog'ona narxi (so'm/m²); reja bajarilmagan bo'lsa 0. */
  rate: number;
  /** Pog'ona zinasi — har pog'onaning O'Z minimumi va narxi. */
  steps: IncentiveStep[];
  /** Hozirgi holatda xodimlarga yoziladigan jami. */
  pool: number;
  teamTotal: number;
  contributors: number;
  average: number;
  minimum: number;
  reached: IncentiveTier | null;
  next: IncentiveTier | null;
  remaining: number;
  /** Joriy xodim rag'bat oladigan roldami. */
  eligible: boolean;
  /** Joriy xodimning bugungi m² i. */
  self: number;
  /** Xodimning oxirgi hisoblangan kuni (kechagi natija), 7 kun ichida. */
  lastResult?: {
    dayKey: string;
    /** Davr oxiri (hafta / oy qoidasida). */
    periodTo?: string;
    measure: number;
    minimum: number;
    qualified: boolean;
    /** O'sha kuni jamoa rejaga yetganmi. */
    teamReached: boolean;
    amount: number;
    cancelled: boolean;
  } | null;
  /** Faqat rahbar/menejerga — bugun kim qancha yuvdi. */
  workers?: IncentiveProgressWorker[];
}

export interface IncentiveProgressWorker {
  workerId: string;
  name: string | null;
  measure: number;
  /** Rag'bat oladigan roldami (menejer jamiga kiradi, rag'bat olmaydi). */
  eligible: boolean;
  meets: boolean;
  /** Xodim yetgan pog'ona chegarasi (jamoa ham yetgan bo'lsa). */
  tier: number | null;
  /** Kun shu holatda yopilsa — taxmin (so'm). */
  estimate: number;
}

export interface IncentiveRuleInput {
  name?: string;
  /** Faqat yaratishda — keyin o'zgarmaydi (qoidaning «o'rni»). */
  metric?: IncentiveMetric;
  scope?: IncentiveScope;
  period?: IncentivePeriod;
  rewardKind?: IncentiveRewardKind;
  tiers?: IncentiveTier[];
  minMeasure?: number;
  rewardMode?: IncentiveRewardMode;
  /** `now` (= bugun) | `tomorrow` | `YYYY-MM-DD`. */
  effectiveFrom?: string;
}
