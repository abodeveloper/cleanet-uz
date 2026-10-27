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

export type ThresholdPair = { warn: number; crit: number };

export interface HealthRules {
  latePct: ThresholdPair;
  rewashPct: ThresholdPair;
  cancelPct: ThresholdPair;
  salesDropPct: ThresholdPair;
  revenueDropPct: ThresholdPair;
  oldDebtPct: ThresholdPair;
}

export const HEALTH_RULE_KEYS = [
  'latePct',
  'rewashPct',
  'cancelPct',
  'salesDropPct',
  'revenueDropPct',
  'oldDebtPct',
] as const satisfies ReadonlyArray<keyof HealthRules>;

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
