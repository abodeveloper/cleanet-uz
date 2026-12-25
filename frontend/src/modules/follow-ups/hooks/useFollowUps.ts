import { orderRequestKeys } from '@/modules/order-requests/hooks/useOrderRequests';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/api';
import { appToast } from '@/lib/app-toast';
import { promoRejectionOf } from '@/modules/promotions';
import { followUpsApi } from '../api/follow-ups.api';
import type {
  CompleteFollowUpInput,
  QualityCallResult,
} from '../types/follow-up.types';
import type { OperatorCallFormData } from '../schemas/operator-call.schema';

export function useFollowUpCounts(enabled = true) {
  return useQuery({
    queryKey: queryKeys.followUps.counts,
    queryFn: () => followUpsApi.getQueue({ page: 1, limit: 1 }),
    select: (response) => response.counts,
    enabled,
    staleTime: 30_000,
    refetchInterval: enabled ? 120_000 : false,
  });
}

export function useQualityStats(enabled = true) {
  return useQuery({
    queryKey: queryKeys.followUps.qualityStats,
    queryFn: () => followUpsApi.getQualityStats(),
    enabled,
    staleTime: 30_000,
    refetchInterval: enabled ? 120_000 : false,
  });
}

export function useCallLogsCounts() {
  return useQuery({
    queryKey: queryKeys.followUps.logsCounts,
    queryFn: () => followUpsApi.getAllLogs({ page: 1, limit: 1 }),
    select: (response) => response.counts?.total ?? response.meta.total,
  });
}

export function useFollowUpHistoryTotal() {
  return useQuery({
    queryKey: queryKeys.followUps.historyTotal,
    queryFn: () => followUpsApi.getHistory({ page: 1, limit: 1 }),
    select: (response) => response.counts?.total ?? response.meta.total,
  });
}

export function useFollowUpHistoryCounts() {
  return useQuery({
    queryKey: queryKeys.followUps.historyCounts,
    queryFn: () => followUpsApi.getHistory({ page: 1, limit: 1 }),
    select: (response) => response.counts,
  });
}

export function useCustomerCallLogs(
  customerId: string | undefined,
  params?: Record<string, string | number | undefined>,
) {
  return useQuery({
    queryKey: queryKeys.followUps.customerLogs(customerId ?? '', params),
    queryFn: () => followUpsApi.getCustomerLogs(customerId!, params),
    enabled: Boolean(customerId),
  });
}

export function usePendingSalesFollowUp(customerId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.followUps.pendingSales(customerId ?? ''),
    queryFn: () => followUpsApi.getPendingSalesForCustomer(customerId!),
    enabled: Boolean(customerId),
  });
}

/** `promoInPage` — promokod rad etilishini sahifa o'zi oynada aytadi. */
export function useHandleOperatorCall({ promoInPage = false } = {}) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: OperatorCallFormData) => followUpsApi.handleCall(data),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.followUps.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.customers.all });
      // Har natija murojaat bo'lib yoziladi («Murojaatlar» soni o'zgaradi).
      queryClient.invalidateQueries({ queryKey: orderRequestKeys.all });
      if (result.customerId) {
        queryClient.invalidateQueries({
          queryKey: queryKeys.followUps.customerLogs(result.customerId),
        });
        queryClient.invalidateQueries({
          queryKey: queryKeys.followUps.pendingSales(result.customerId),
        });
      }

      if (result.outcome === 'order') {
        appToast.success('toast.orders.created');
      } else if (result.outcome === 'follow_up') {
        appToast.success('toast.followUps.scheduled');
      } else {
        appToast.success('toast.followUps.declined');
      }
    },
    onError: (error) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.followUps.all });
      if (promoInPage && promoRejectionOf(error)) return;
      appToast.fromError(error);
    },
  });
}

export function useCompleteFollowUp() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      ...input
    }: CompleteFollowUpInput & { id: string }) =>
      followUpsApi.complete(id, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.followUps.all });
      appToast.success('toast.followUps.completed');
    },
    onError: appToast.fromError,
  });
}

export function useCompleteQualityCall() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      result,
      note,
      reason,
      rating,
      itemIds,
    }: {
      id: string;
      result: QualityCallResult;
      note?: string;
      reason?: string;
      rating?: number;
      itemIds?: string[];
    }) => followUpsApi.completeQuality(id, result, note, reason, { rating, itemIds }),
    onSuccess: (data: { status?: string } | undefined) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.followUps.all });
      queryClient.invalidateQueries({ queryKey: ['quality-complaints'] });
      // Birinchi «javob bermadi» — yopilmaydi, ertaga yana qo'ng'iroq.
      appToast.success(
        data?.status === 'pending'
          ? 'toast.followUps.retryTomorrow'
          : 'toast.followUps.completed',
      );
    },
    onError: appToast.fromError,
  });
}

export function useCancelFollowUp() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, note }: { id: string; note?: string }) =>
      followUpsApi.cancel(id, note),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.followUps.all });
      appToast.success('toast.followUps.cancelled');
    },
    onError: appToast.fromError,
  });
}

export function useRescheduleFollowUp() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      scheduledAt,
      notes,
    }: {
      id: string;
      scheduledAt: string;
      notes?: string;
    }) => followUpsApi.reschedule(id, scheduledAt, notes),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.followUps.all });
      appToast.success('toast.followUps.rescheduled');
    },
    onError: appToast.fromError,
  });
}
