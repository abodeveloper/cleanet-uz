import type { QualityStats } from '../types/follow-up.types';

export const QUALITY_HISTORY_SATISFACTION_FILTERS = [
  'all',
  'satisfied',
  'neutral',
  'dissatisfied',
  'unreachable',
] as const;

export type QualityHistorySatisfactionFilter =
  (typeof QUALITY_HISTORY_SATISFACTION_FILTERS)[number];

export function buildQualityHistoryParams(
  filters: {
    satisfaction?: string;
    fulfillmentMode?: string;
    period?: string;
    dateFrom?: string;
    dateTo?: string;
  },
  search?: string,
): Record<string, string | undefined> {
  const satisfaction = filters.satisfaction?.trim();
  const result: Record<string, string | undefined> = {
    kind: 'quality',
    status: 'completed',
    search: search?.trim() || undefined,
    fulfillmentMode: filters.fulfillmentMode?.trim() || undefined,
    period: filters.period?.trim() || undefined,
    dateFrom: filters.dateFrom?.trim() || undefined,
    dateTo: filters.dateTo?.trim() || undefined,
  };

  if (satisfaction === 'unreachable') {
    result.unreachable = 'true';
  } else if (satisfaction) {
    result.satisfaction = satisfaction;
  }

  return result;
}

export function qualityHistoryFilterCounts(
  stats: QualityStats | undefined,
): Partial<Record<QualityHistorySatisfactionFilter, number>> {
  if (!stats) return {};
  const total = stats.rated + stats.unreachable;
  return {
    all: total,
    satisfied: stats.satisfied,
    neutral: stats.neutral,
    dissatisfied: stats.dissatisfied,
    unreachable: stats.unreachable,
  };
}
