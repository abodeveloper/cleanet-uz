import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/api/query-keys';
import { useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { insightsApi } from './api';
import type { HealthRules } from './types';

export function useInsightFindings(status: 'open' | 'resolved', enabled = true) {
  return useQuery({
    queryKey: [...queryKeys.insights.findings, status],
    queryFn: () => insightsApi.findings(status),
    enabled,
  });
}

export function useAcknowledgeFinding() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => insightsApi.acknowledge(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.insights.findings }),
    onError: appToast.fromError,
  });
}

export function useInsightsKpi(from: string, to: string) {
  return useQuery({
    queryKey: [...queryKeys.insights.kpi, from, to],
    queryFn: () => insightsApi.kpi(from, to),
  });
}

export function useInsightsAreas(from: string, to: string) {
  return useQuery({
    queryKey: [...queryKeys.insights.areas, from, to],
    queryFn: () => insightsApi.areas(from, to),
  });
}

export function useInsightsForecast() {
  return useQuery({
    queryKey: queryKeys.insights.forecast,
    queryFn: insightsApi.forecast,
    // Prognoz kunlik ma'lumotdan — kun ichida o'zgarmaydi.
    staleTime: 30 * 60 * 1000,
  });
}

/** «AI xulosasi»: faktlar kunlik, shuning uchun jonli yangilanish kerak emas. */
export function useWorkshopBrief(washLine: string) {
  const { locale } = useTranslation();
  return useQuery({
    queryKey: queryKeys.insights.workshop(washLine, locale),
    queryFn: () => insightsApi.workshop(washLine, locale),
    staleTime: 5 * 60 * 1000,
  });
}

export function useHealthRules(enabled = true) {
  return useQuery({
    queryKey: queryKeys.insights.rules,
    queryFn: insightsApi.rules,
    enabled,
  });
}

export function useSaveHealthRules() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (rules: HealthRules) => insightsApi.saveRules(rules),
    onSuccess: () => {
      // Chegara o'zgargach topilmalar server tomonida qayta hisoblangan.
      void qc.invalidateQueries({ queryKey: queryKeys.insights.all });
      appToast.success('insights.rules.saved');
    },
    onError: appToast.fromError,
  });
}
