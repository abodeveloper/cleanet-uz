import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/api';
import {
  platformDashboardApi,
  type PlatformDashboardPeriod,
} from './api';

export function usePlatformDashboard(
  period: PlatformDashboardPeriod = '30',
  enabled = true,
) {
  return useQuery({
    queryKey: queryKeys.platform.dashboard(period),
    queryFn: () => platformDashboardApi.get(period),
    enabled,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
}
