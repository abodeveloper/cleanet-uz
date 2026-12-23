/** Backend `ai/insights` shartnomasi (`ai-insights.controller.ts`). */
export type InsightSeverity = 'critical' | 'warning' | 'info';
export type InsightArea =
  | 'workshop'
  | 'quality'
  | 'sales'
  | 'money'
  | 'losses'
  | 'customers'
  | 'staff';

export interface InsightFinding {
  id: string;
  checkId: string;
  area: InsightArea;
  severity: InsightSeverity;
  status: 'open' | 'resolved';
  /** Server o'zbekcha yozadi (tahlil qoidalari matni). */
  title: string;
  facts: string[];
  action: string;
  href: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  resolvedAt: string | null;
  acknowledgedAt: string | null;
  acknowledgedByName: string | null;
}

/** Davr xulosasi; menejerda tushum va chiqim `null` (pul sohasi yo'q). */
export interface InsightSummary {
  days: number;
  revenue: number | null;
  expenses: number | null;
  ordersCreated: number;
  ordersCompleted: number;
  avgCheck: number | null;
  onTimePct: number | null;
  leadHoursAvg: number | null;
  rewashPct: number | null;
  cancelPct: number | null;
  returningPct: number | null;
  newCustomers: number;
  areaWashed: number;
  itemsWashed: number;
}

/** Bitta biznes kuni (`business_day_stats`); menejerda pul `null`. */
export interface InsightDay {
  day: string;
  revenue: number | null;
  ordersCreated: number;
  ordersCompleted: number;
  ordersCancelled: number;
  promisedCompleted: number;
  onTimeCompleted: number;
  itemsWashed: number;
  rewashItems: number;
}

export interface InsightsKpi {
  from: string;
  to: string;
  days: InsightDay[];
  summary: InsightSummary;
  previous: {
    from: string;
    to: string;
    days: InsightDay[];
    summary: InsightSummary;
  };
}

type LeadsPeriod = {
  requests: number;
  contacted: number;
  converted: number;
  lost: number;
  medianFirstContactMin: number | null;
};
type VisitsPeriod = { visits: number; onTime: number; late: number };
type StaffPeriod = {
  people: number;
  /** Davomat yuritilmasa `null`. */
  attendance: { late: number; absent: number } | null;
};

/** `GET /ai/insights/areas` — `kpi` da yo'q raqamlar; menejerda `money` yo'q. */
export interface InsightsAreas {
  leads: {
    cur: LeadsPeriod;
    prev: LeadsPeriod;
    slowest: { name: string; minutes: number; team: number } | null;
  };
  delivery: { cur: VisitsPeriod; prev: VisitsPeriod };
  staff: { cur: StaffPeriod; prev: StaffPeriod };
  /** `shortage` — kassa farqi (musbat — kamomad), foydadan ayriladi. */
  money: { shortage: { cur: number; prev: number }; debt: number } | null;
}

export type ThresholdPair = { warn: number; crit: number };

export interface HealthRules {
  latePct: ThresholdPair;
  rewashPct: ThresholdPair;
  cancelPct: ThresholdPair;
  salesDropPct: ThresholdPair;
  revenueDropPct: ThresholdPair;
  oldDebtPct: ThresholdPair;
  laborShareRisePp: ThresholdPair;
  expenseGrowthPct: ThresholdPair;
  netResultDropPct: ThresholdPair;
  driverLatePct: ThresholdPair;
}

export const HEALTH_RULE_KEYS = [
  'latePct',
  'rewashPct',
  'cancelPct',
  'salesDropPct',
  'revenueDropPct',
  'oldDebtPct',
  'laborShareRisePp',
  'expenseGrowthPct',
  'netResultDropPct',
  'driverLatePct',
] as const satisfies ReadonlyArray<keyof HealthRules>;

/**
 * «Chegaralar» oynasidagi guruhlar — o'n qator bitta ro'yxatda o'qilmasdi.
 * `money` — faqat rahbarga (server ham menejerga pul sohasini bermaydi).
 */
export const HEALTH_RULE_GROUPS: ReadonlyArray<{
  key: 'workshop' | 'sales' | 'money' | 'staff';
  money: boolean;
  rules: ReadonlyArray<(typeof HEALTH_RULE_KEYS)[number]>;
}> = [
  { key: 'workshop', money: false, rules: ['latePct', 'rewashPct'] },
  { key: 'sales', money: false, rules: ['cancelPct', 'salesDropPct'] },
  {
    key: 'money',
    money: true,
    rules: [
      'revenueDropPct',
      'oldDebtPct',
      'laborShareRisePp',
      'expenseGrowthPct',
      'netResultDropPct',
    ],
  },
  { key: 'staff', money: false, rules: ['driverLatePct'] },
];

/** Foiz emas, PUNKT bilan o'lchanadiganlar (ulushning o'zgarishi). */
export const HEALTH_RULE_POINTS: ReadonlyArray<keyof HealthRules> = [
  'laborShareRisePp',
];

export type ForecastRange = { value: number; low: number; high: number };

export interface InsightsForecast {
  historyDays: number;
  minDays: number;
  metrics: Array<{
    metric: 'ordersCreated' | 'revenue';
    week: ForecastRange;
    month: ForecastRange;
    lastWeek: number;
    lastMonth: number;
    /** Bugundan boshlab har kun, oraliq bilan. */
    daily: ForecastRange[];
  }>;
}

type BriefJob = { type: 'wash' | 'pack' | 'work'; workName: string | null };
type BriefKind = {
  kindName: string;
  count: number;
  totalMinutes: number;
  dryingMinutes: number;
  /** Quritish vaqti kiritilmagan: shu vaqt ichida navbat ham bor. */
  dryingUnknown: boolean;
};

/** Bo'lim tahlili — sabab serverdagi qoidalardan (`workshop-analysis.ts`). */
export type WorkshopAnalysis =
  | { status: 'thin' }
  | {
      status: 'ok' | 'queue' | 'unclear';
      days: number;
      workHoursOnly: boolean;
      main: BriefKind;
      queue: {
        job: BriefJob;
        waitMinutes: number;
        /** Navbat hammada emas: shu nechtasi turib qolgan. */
        few: { count: number; waitMinutes: number; usualMinutes: number } | null;
      } | null;
      absence: {
        worker: string;
        awayMinutes: number;
        otherMinutes: number;
      } | null;
      advice:
        | { type: 'grant'; only: string; worker: string }
        | { type: 'only'; only: string }
        | { type: 'set_drying' }
        | null;
    };

/** `text` — AI yozgan matn; `null` bo'lsa tahlilning o'zi so'z bilan aytiladi. */
export type WorkshopBrief = { analysis: WorkshopAnalysis; text: string | null };
