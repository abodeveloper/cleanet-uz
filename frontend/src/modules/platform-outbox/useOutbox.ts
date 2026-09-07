import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { OutboxHealth } from './index';

export function useOutboxHealth() {
  return useQuery<OutboxHealth>({
    queryKey: ['platform', 'outbox', 'health'],
    queryFn: async () => {
      const { data } = await api.get<OutboxHealth>('/platform/outbox/health');
      return data;
    },
    // Navbat fon ishida o'zgaradi — sahifa ochiq turganda yangilanib tursin.
    refetchInterval: 30_000,
  });
}

export function useRetryOutbox() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (ids: string[]) => {
      const { data } = await api.post<{ retried: number }>(
        '/platform/outbox/retry',
        { ids },
      );
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['platform', 'outbox'] });
    },
  });
}
