import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { itemLabelsApi } from './api';
import type { LabelChecklistItem, LabelScanMethod, LabelStage } from './types';

const key = (orderId: string) => ['orders', 'labels', orderId];

export function useOrderLabels(orderId: string, enabled: boolean) {
  return useQuery({
    queryKey: key(orderId),
    queryFn: () => itemLabelsApi.checklist(orderId),
    enabled,
  });
}

export function usePrintLabels(orderId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => itemLabelsApi.print(orderId),
    onSuccess: () => client.invalidateQueries({ queryKey: key(orderId) }),
  });
}

export function useLabelScan(orderId: string, stage: LabelStage) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { code: string; method: LabelScanMethod }) =>
      itemLabelsApi.scan(orderId, stage, input.code, input.method),
    onSuccess: () => client.invalidateQueries({ queryKey: key(orderId) }),
  });
}

export function useSkipLabels(orderId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (reason: string) => itemLabelsApi.skip(orderId, reason),
    onSuccess: () => client.invalidateQueries({ queryKey: key(orderId) }),
  });
}

export function useReissueLabel(orderId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { itemId: string; reason?: string }) =>
      itemLabelsApi.reissue(input.itemId, input.reason),
    onSuccess: () => client.invalidateQueries({ queryKey: key(orderId) }),
  });
}

export function useLabelLookup() {
  return useMutation({
    mutationFn: (input: { code: string; method: LabelScanMethod }) =>
      itemLabelsApi.lookup(input.code, input.method),
  });
}

/** Buyum shu bosqichda hal bo'lganmi. Printer xatosi faqat mijoz uyida o'tkazadi. */
/**
 * Haydovchida «tayyor» = yorliq chop etilgan (yoki printer ishlamagan) —
 * u skanerlamaydi, isbot sexga qabuldagi skaner. Sexda — skanerlangan.
 */
export function labelItemDone(item: LabelChecklistItem, stage: LabelStage) {
  return stage === 'pickup' ? item.printed || item.skipped : item.scanned;
}
