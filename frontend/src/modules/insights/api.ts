import { api } from '@/api';
import type {
  HealthRules,
  InsightFinding,
  InsightsAreas,
  InsightsForecast,
  InsightsKpi,
  WorkshopBrief,
} from './types';

export const insightsApi = {
  findings: (status: 'open' | 'resolved') =>
    api
      .get<InsightFinding[]>('/ai/insights/findings', { params: { status } })
      .then((r) => r.data),

  acknowledge: (id: string) =>
    api
      .patch<InsightFinding>(`/ai/insights/findings/${id}/ack`)
      .then((r) => r.data),

  kpi: (from: string, to: string) =>
    api
      .get<InsightsKpi>('/ai/insights/kpi', { params: { from, to } })
      .then((r) => r.data),

  areas: (from: string, to: string) =>
    api
      .get<InsightsAreas>('/ai/insights/areas', { params: { from, to } })
      .then((r) => r.data),

  forecast: () =>
    api.get<InsightsForecast>('/ai/insights/forecast').then((r) => r.data),

  workshop: (washLine: string, locale: string) =>
    api
      .get<WorkshopBrief>('/ai/insights/workshop', {
        params: { washLine, locale },
      })
      .then((r) => r.data),

  rules: () => api.get<HealthRules>('/ai/insights/rules').then((r) => r.data),

  saveRules: (rules: HealthRules) =>
    api.put<HealthRules>('/ai/insights/rules', rules).then((r) => r.data),
};
