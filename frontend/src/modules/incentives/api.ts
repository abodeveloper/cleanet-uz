import { api } from '@/api';
import type {
  IncentiveDayRow,
  IncentiveProgress,
  IncentiveRule,
  IncentiveRuleInput,
} from './types';

export const incentivesApi = {
  rules: () => api.get<IncentiveRule[]>('/incentives/rules').then((r) => r.data),
  create: (data: IncentiveRuleInput) =>
    api.post<IncentiveRule>('/incentives/rules', data).then((r) => r.data),
  update: (id: string, data: IncentiveRuleInput) =>
    api.patch<IncentiveRule>(`/incentives/rules/${id}`, data).then((r) => r.data),
  pause: (id: string, effectiveFrom: string) =>
    api
      .post<IncentiveRule>(`/incentives/rules/${id}/pause`, { effectiveFrom })
      .then((r) => r.data),
  resume: (id: string, effectiveFrom: string) =>
    api
      .post<IncentiveRule>(`/incentives/rules/${id}/resume`, { effectiveFrom })
      .then((r) => r.data),
  archive: (id: string) =>
    api.post<IncentiveRule>(`/incentives/rules/${id}/archive`).then((r) => r.data),
  /** Davr tugamagan bo'lsa — arxivlashni bekor qilish; tugagan — `effectiveFrom` dan. */
  restore: (id: string, effectiveFrom?: string) =>
    api
      .post<IncentiveRule>(`/incentives/rules/${id}/restore`, { effectiveFrom })
      .then((r) => r.data),
  remove: (id: string) => api.delete(`/incentives/rules/${id}`).then((r) => r.data),
  cancelVersion: (id: string) =>
    api.delete(`/incentives/versions/${id}`).then((r) => r.data),
  days: (ruleId: string, limit = 30) =>
    api
      .get<IncentiveDayRow[]>(`/incentives/rules/${ruleId}/days`, {
        params: { limit },
      })
      .then((r) => r.data),
  cancelAward: (id: string, reason: string) =>
    api.post(`/incentives/awards/${id}/cancel`, { reason }).then((r) => r.data),
  cancelDay: (id: string, reason: string) =>
    api.post(`/incentives/days/${id}/cancel`, { reason }).then((r) => r.data),
  progress: () =>
    api.get<IncentiveProgress[]>('/incentives/progress').then((r) => r.data),
};
