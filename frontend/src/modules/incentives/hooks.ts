import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { appToast } from '@/lib/app-toast';
import { incentivesApi } from './api';
import type { IncentiveRuleInput } from './types';

const KEY = 'incentives';

export function useIncentiveRules(enabled = true) {
  return useQuery({
    queryKey: [KEY, 'rules'],
    queryFn: incentivesApi.rules,
    enabled,
  });
}

export function useIncentiveDays(ruleId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: [KEY, 'days', ruleId],
    queryFn: () => incentivesApi.days(ruleId!),
    enabled: enabled && !!ruleId,
  });
}

/**
 * Bugungi progress — kun davomida o'zgaradi, shuning uchun vaqti-vaqti
 * bilan yangilanadi (yuvish yakunlanishi bilan hisob o'sadi).
 */
export function useIncentiveProgress(enabled = true) {
  return useQuery({
    queryKey: [KEY, 'progress'],
    queryFn: incentivesApi.progress,
    enabled,
    refetchInterval: 60_000,
    staleTime: 30_000,
  });
}

function useRulesMutation<T>(
  fn: (input: T) => Promise<unknown>,
  toastKey: string,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [KEY] });
      appToast.success(toastKey);
    },
    onError: appToast.fromError,
  });
}

export function useCreateIncentiveRule() {
  return useRulesMutation(
    (data: IncentiveRuleInput) => incentivesApi.create(data),
    'incentives.toast.created',
  );
}

export function useUpdateIncentiveRule() {
  return useRulesMutation(
    ({ id, data }: { id: string; data: IncentiveRuleInput }) =>
      incentivesApi.update(id, data),
    'incentives.toast.saved',
  );
}

export function useToggleIncentiveRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      active,
      effectiveFrom,
    }: {
      id: string;
      active: boolean;
      effectiveFrom: string;
    }) =>
      active
        ? incentivesApi.resume(id, effectiveFrom)
        : incentivesApi.pause(id, effectiveFrom),
    onSuccess: (_d, v) => {
      qc.invalidateQueries({ queryKey: [KEY] });
      appToast.success(
        v.active ? 'incentives.toast.resumed' : 'incentives.toast.paused',
      );
    },
    onError: appToast.fromError,
  });
}

export function useArchiveIncentiveRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      archived,
      effectiveFrom,
    }: {
      id: string;
      archived: boolean;
      effectiveFrom?: string;
    }) => (archived ? incentivesApi.archive(id) : incentivesApi.restore(id, effectiveFrom)),
    onSuccess: (_d, v) => {
      qc.invalidateQueries({ queryKey: [KEY] });
      appToast.success(
        v.archived ? 'incentives.toast.archived' : 'incentives.toast.restored',
      );
    },
    onError: appToast.fromError,
  });
}

/**
 * O'chirish — server avval tugagan kunlarni hisoblaydi va hisoblangan
 * bo'lsa rad etadi. Rad etilganda ham ro'yxat yangilanadi: kartada
 * «O'chirish» o'rniga «Arxivlash» chiqsin.
 */
export function useDeleteIncentiveRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => incentivesApi.remove(id),
    onSuccess: () => appToast.success('incentives.toast.deleted'),
    onError: appToast.fromError,
    onSettled: () => qc.invalidateQueries({ queryKey: [KEY] }),
  });
}

export function useCancelIncentiveVersion() {
  return useRulesMutation(
    (id: string) => incentivesApi.cancelVersion(id),
    'incentives.toast.versionCancelled',
  );
}

/** Kun yoki bitta xodim rag'batini bekor qilish — hisob ham yangilanadi. */
export function useCancelIncentive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      kind,
      id,
      reason,
    }: {
      kind: 'award' | 'day';
      id: string;
      reason: string;
    }) =>
      kind === 'award'
        ? incentivesApi.cancelAward(id, reason)
        : incentivesApi.cancelDay(id, reason),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [KEY] });
      qc.invalidateQueries({ queryKey: ['payroll'] });
      appToast.success('incentives.toast.awardCancelled');
    },
    onError: appToast.fromError,
  });
}
