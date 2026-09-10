import { api } from '@/api';
import type {
  RuleSectionInput,
  RulesEditorResponse,
  RulesResponse,
} from '../types/rules.types';

export const rulesApi = {
  list: () => api.get<RulesResponse>('/rules').then((r) => r.data),

  manage: () =>
    api.get<RulesEditorResponse>('/rules/manage').then((r) => r.data),

  update: (key: string, data: RuleSectionInput) =>
    api
      .patch<RulesEditorResponse>(`/rules/${encodeURIComponent(key)}`, data)
      .then((r) => r.data),

  create: (data: Required<Pick<RuleSectionInput, 'title' | 'body'>> &
    RuleSectionInput) =>
    api.post<RulesEditorResponse>('/rules', data).then((r) => r.data),

  remove: (key: string) =>
    api
      .delete<RulesEditorResponse>(`/rules/${encodeURIComponent(key)}`)
      .then((r) => r.data),

  reset: (key: string) =>
    api
      .post<RulesEditorResponse>(`/rules/${encodeURIComponent(key)}/reset`, {})
      .then((r) => r.data),

  resetAll: () =>
    api.post<RulesEditorResponse>('/rules/reset', {}).then((r) => r.data),

  reorder: (items: { key: string; sortOrder: number }[]) =>
    api
      .post<RulesEditorResponse>('/rules/reorder', { items })
      .then((r) => r.data),

  announce: (note?: string) =>
    api
      .post<{ notified: number }>('/rules/announce', { note })
      .then((r) => r.data),
};
