import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/api/query-keys';
import { readinessApi } from './api';
import type { ReadinessKey } from './types';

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

export function useReviewReadiness() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { key: ReadinessKey; reviewed: boolean }) =>
      readinessApi.review(vars.key, vars.reviewed),
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.readiness, data);
    },
  });
}
