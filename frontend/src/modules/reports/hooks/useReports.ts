import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/api';
import { appToast } from '@/lib/app-toast';
import {
  reportsApi,
  type SaveCashClosePayload,
} from '../api/reports.api';

export function useDashboardStats(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.reports.dashboard,
    queryFn: reportsApi.getDashboard,
    enabled,
  });
}

export function useFinanceSummary(enabled = true) {
  return useQuery({
    queryKey: queryKeys.reports.financeSummary,
    queryFn: reportsApi.getFinanceSummary,
    enabled,
  });
}

export function useWaiverCharts(params: Record<string, string>) {
  return useQuery({
    queryKey: [...queryKeys.reports.waivers, 'charts', params],
    queryFn: () => reportsApi.getWaiverCharts(params),
  });
}

export function useIncomeRecorders() {
  return useQuery({
    queryKey: ['reports', 'finance', 'income', 'recorders'],
    queryFn: reportsApi.getIncomeRecorders,
    staleTime: 5 * 60 * 1000,
  });
}

export function useWaiverPerformers() {
  return useQuery({
    queryKey: ['reports', 'finance', 'waivers', 'performers'],
    queryFn: reportsApi.getWaiverPerformers,
    staleTime: 5 * 60 * 1000,
  });
}

/**
 * Kunlik yopish — kassa bo'yicha. `placeId` bo'sh = o'z kassasi (server
 * tanlaydi); kesh kaliti ikkalasini ham oladi.
 */
export function useCashClose(date: string, placeId?: string) {
  return useQuery({
    queryKey: ['reports', 'finance', 'cash-close', date, placeId ?? 'mine'],
    queryFn: () => reportsApi.getCashClose(date, placeId),
    enabled: !!date,
  });
}

/** Yopishlar tarixi — davr bo'yicha (kamomad, ortiqcha, yopilmagan kunlar). */
export function useCashCloseHistory(
  params: { from?: string; to?: string; placeId?: string },
  enabled = true,
) {
  return useQuery({
    queryKey: ['reports', 'finance', 'cash-close', 'history', params],
    queryFn: () => reportsApi.getCashCloseHistory(params),
    enabled,
  });
}

export function useSaveCashClose() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: SaveCashClosePayload) =>
      reportsApi.saveCashClose(payload),
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: ['reports', 'finance', 'cash-close'] });
      // Farq daftarga yozildi — kassalar balansi o'zgaradi.
      queryClient.invalidateQueries({ queryKey: ['money'] });
      queryClient.invalidateQueries({ queryKey: ['ledger'] });
      appToast.success(
        vars.close
          ? 'finance.cashClose.toastClosed'
          : 'finance.cashClose.toastSaved',
      );
    },
    onError: appToast.fromError,
  });
}

export function useReopenCashClose() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (v: { date: string; placeId?: string }) =>
      reportsApi.reopenCashClose(v.date, v.placeId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['reports', 'finance', 'cash-close'] });
      queryClient.invalidateQueries({ queryKey: ['money'] });
      queryClient.invalidateQueries({ queryKey: ['ledger'] });
      appToast.success('finance.cashClose.toastReopened');
    },
    onError: appToast.fromError,
  });
}

