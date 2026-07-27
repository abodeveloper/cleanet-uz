import { useQuery } from '@tanstack/react-query';
import { operationsApi } from '../api/operations.api';

const KEY = 'operations';
const REFETCH_MS = 30_000;

export function useLogisticsOps(enabled = true) {
  return useQuery({
    queryKey: [KEY, 'logistics'],
    queryFn: () => operationsApi.logistics(),
    enabled,
    refetchInterval: REFETCH_MS,
  });
}

export function useWorkshopOps(enabled = true) {
  return useQuery({
    queryKey: [KEY, 'workshop'],
    queryFn: () => operationsApi.workshop(),
    enabled,
    refetchInterval: REFETCH_MS,
  });
}
