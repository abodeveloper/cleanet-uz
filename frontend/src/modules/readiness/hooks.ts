import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/api/query-keys';
import { readinessApi } from './api';

/** Faqat rahbar so'raydi — endpoint boshqa rolga yopiq. */
export function useReadiness(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.readiness,
    queryFn: readinessApi.get,
    enabled,
    // Rahbar «Sozlash» bilan boshqa sahifaga o'tib, tuzatib qaytadi —
    // karta darrov yangilansin (umumiy 30 s kesh eskirgan bandni ko'rsatardi).
    staleTime: 0,
  });
}
