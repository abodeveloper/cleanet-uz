import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api';

/** Server chegarasi (`memory-rules.ts`). */
export const MEMORY_MAX = 20;
export const MEMORY_CHARS = 200;

export type AssistantMemory = { id: string; text: string; createdAt: string };

const KEY = ['ai-assistant', 'memories'] as const;

export const memoryApi = {
  list: () => api.get<AssistantMemory[]>('/ai/assistant/memories').then((r) => r.data),
  add: (text: string) => api.post('/ai/assistant/memories', { text }).then(() => undefined),
  remove: (id: string) => api.delete(`/ai/assistant/memories/${id}`).then(() => undefined),
};

/** AI men haqimda nimani eslab turadi. Suhbatda ham qo'shiladi — har ochilganda yangisi. */
export function useAssistantMemories() {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: KEY, queryFn: memoryApi.list, staleTime: 0 });
  const refresh = useCallback(() => {
    void qc.invalidateQueries({ queryKey: KEY });
  }, [qc]);
  return {
    memories: query.data,
    loading: query.isLoading,
    failed: query.isError && !query.data,
    refresh,
  };
}
