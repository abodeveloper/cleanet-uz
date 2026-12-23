export { insightsApi } from './api';
export {
  useAcknowledgeFinding,
  useHealthRules,
  useInsightFindings,
  useInsightsAreas,
  useInsightsForecast,
  useInsightsKpi,
  useSaveHealthRules,
  useWorkshopBrief,
} from './hooks';
export {
  findingAgeDays,
  insightsVerdict,
  metricChange,
  type InsightsVerdict,
  type MetricChange,
} from './insights-verdict';
export {
  HEALTH_RULE_GROUPS,
  HEALTH_RULE_KEYS,
  HEALTH_RULE_POINTS,
  type HealthRules,
  type InsightArea,
  type InsightFinding,
  type InsightSeverity,
  type InsightSummary,
  type InsightsForecast,
  type ForecastRange,
  type InsightsAreas,
  type InsightsKpi,
  type InsightDay,
  type ThresholdPair,
  type WorkshopAnalysis,
  type WorkshopBrief,
} from './types';
export {
  sparkSeries,
  trendPoints,
  TREND_FORECAST_DAYS,
  type SparkMetric,
  type TrendMetric,
  type TrendPoint,
} from './insights-trend';
export { workshopBriefText } from './workshop-brief';
export {
  areaOfFinding,
  buildAreas,
  canCompare,
  firstActions,
  INSIGHT_AREAS,
  insightsHeadline,
  type AreaCard,
  type AreaMetric,
  type AreaSentence,
  type AreaState,
  type AreaValue,
  type InsightAreaKey,
  type InsightsHeadline,
} from './areas';
