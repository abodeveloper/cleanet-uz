import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api';
import type { AlertKind, AssistantAlert } from './alerts';

/** Faqat web (barrel'da emas). */
export const ASSISTANT_ALERTS_KEY = ['ai-assistant', 'alerts'] as const;

export type ReminderInput = { text: string; dueAt: string };

export const alertsApi = {
  list: () => api.get<AssistantAlert[]>('/ai/assistant/alerts').then((r) => r.data),
  addReminder: (input: ReminderInput) =>
    api.post('/ai/assistant/alerts/reminder', input).then(() => undefined),
  updateReminder: (id: string, input: ReminderInput) =>
    api.patch(`/ai/assistant/alerts/reminder/${id}`, input).then(() => undefined),
  remove: (kind: AlertKind, id: string) =>
    api.delete(`/ai/assistant/alerts/${kind}/${id}`).then(() => undefined),
};

export function useAssistantAlerts(enabled: boolean) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ASSISTANT_ALERTS_KEY,
    queryFn: alertsApi.list,
    enabled,
    staleTime: 30_000,
  });
  const refresh = useCallback(() => {
    void qc.invalidateQueries({ queryKey: ASSISTANT_ALERTS_KEY });
  }, [qc]);
  return {
    alerts: query.data,
    loading: query.isLoading,
    failed: query.isError && !query.data,
    refresh,
  };
}
