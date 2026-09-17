import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { PlatformPaymentsSummary } from './index';

export function usePlatformPaymentsSummary(
  params: Record<string, string | number | undefined>,
) {
  return useQuery<PlatformPaymentsSummary>({
    queryKey: ['platform', 'payments', 'summary', params],
    queryFn: async () => {
      const { data } = await api.get<PlatformPaymentsSummary>(
        '/platform/payments/summary',
        { params },
      );
      return data;
    },
  });
}
