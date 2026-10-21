import { useQuery } from '@tanstack/react-query';
import { driverTrackingApi } from '../api/driver-tracking.api';

/** Telefon har 30 soniyada yuboradi — xarita ham shu ritmda yangilanadi. */
const LIVE_REFETCH_MS = 30_000;

export function useDriversLive(enabled = true) {
  return useQuery({
    queryKey: ['driver-tracking', 'live'],
    queryFn: driverTrackingApi.live,
    enabled,
    refetchInterval: LIVE_REFETCH_MS,
  });
}

export function useDriverDayHistory(userId: string | null, date: string) {
  return useQuery({
    queryKey: ['driver-tracking', 'history', userId, date],
    queryFn: () => driverTrackingApi.history(userId!, date),
    enabled: Boolean(userId),
    refetchInterval: LIVE_REFETCH_MS,
  });
}
