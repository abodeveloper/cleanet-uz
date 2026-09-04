import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/api';
import { appToast } from '@/lib/app-toast';
import {
  reportsApi,
  type EncashmentPayload,
  type SaveCashClosePayload,
} from '../api/reports.api';

export function useDashboardStats(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.reports.dashboard,
    queryFn: reportsApi.getDashboard,
    enabled,
  });
}

export function useFinanceSummary() {
  return useQuery({
    queryKey: queryKeys.reports.financeSummary,
    queryFn: reportsApi.getFinanceSummary,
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

export function useCashClose(date: string) {
  return useQuery({
    queryKey: ['reports', 'finance', 'cash-close', date],
    queryFn: () => reportsApi.getCashClose(date),
    enabled: !!date,
  });
}

export function useSaveCashClose() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: SaveCashClosePayload) =>
      reportsApi.saveCashClose(payload),
    onSuccess: (data, vars) => {
      queryClient.setQueryData(
        ['reports', 'finance', 'cash-close', vars.date],
        data,
      );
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
    mutationFn: (date: string) => reportsApi.reopenCashClose(date),
    onSuccess: (data, date) => {
      queryClient.setQueryData(
        ['reports', 'finance', 'cash-close', date],
        data,
      );
      appToast.success('finance.cashClose.toastReopened');
    },
    onError: appToast.fromError,
  });
}

export function useRecordEncashment(date: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: EncashmentPayload) =>
      reportsApi.recordEncashment(payload),
    onSuccess: (data) => {
      queryClient.setQueryData(
        ['reports', 'finance', 'cash-close', date],
        data,
      );
      appToast.success('finance.cashClose.toastEncashed');
    },
    onError: appToast.fromError,
  });
}

