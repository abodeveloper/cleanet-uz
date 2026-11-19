import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { orderRequestsApi } from '../api/order-requests.api';
import type {
  ConversationView,
  LeadTemperature,
  QuickReply,
  OrderRequestOutcomeInput,
} from '../types/order-request.types';

export const orderRequestKeys = {
  all: ['order-requests'] as const,
  /** Badge va bo'lim sonlari — ro'yxatdan mustaqil. */
  counts: ['order-requests', 'counts'] as const,
};

export function useOrderRequestCounts(enabled = true) {
  return useQuery({
    queryKey: orderRequestKeys.counts,
    queryFn: orderRequestsApi.counts,
    enabled,
    refetchInterval: 60_000,
  });
}

/** Odamning murojaatlari (mijoz kartasi). */
export function useCustomerOrderRequests(customerId: string | undefined) {
  return useQuery({
    queryKey: [...orderRequestKeys.all, 'customer', customerId] as const,
    queryFn: () => orderRequestsApi.forCustomer(customerId as string),
    enabled: !!customerId,
  });
}

/** Manba chiplari soni (bot, javobsiz qo'ng'iroq, operator, reja). */
export function useOrderRequestSourceCounts(view: string) {
  return useQuery({
    queryKey: [...orderRequestKeys.all, 'source-counts', view] as const,
    queryFn: () => orderRequestsApi.sourceCounts(view),
    refetchInterval: view === 'open' ? 30_000 : false,
  });
}

/** Lead bosqichlari soni (tablar). */
export function useOrderRequestStageCounts(source: string) {
  return useQuery({
    queryKey: [...orderRequestKeys.all, 'stage-counts', source] as const,
    queryFn: () => orderRequestsApi.stageCounts(source),
    refetchInterval: 30_000,
  });
}

export function useClaimOrderRequest() {
  return useInvalidating((id: string) => orderRequestsApi.claim(id));
}

export function useReleaseOrderRequest() {
  return useInvalidating((id: string) => orderRequestsApi.release(id));
}

export function useSetOrderRequestTemperature() {
  return useInvalidating(
    (vars: { id: string; temperature: LeadTemperature | null }) =>
      orderRequestsApi.setTemperature(vars.id, vars.temperature),
  );
}

export function useConfirmOrderRequestMatch() {
  return useInvalidating((vars: { id: string; confirm: boolean }) =>
    orderRequestsApi.confirmMatch(vars.id, vars.confirm),
  );
}

/** Buyurtma formasida — operator mijoz bilan nima kelishganini ko'rib turadi. */
export function useOrderRequest(id: string | null) {
  return useQuery({
    queryKey: [...orderRequestKeys.all, 'one', id] as const,
    queryFn: () => orderRequestsApi.get(id as string),
    enabled: !!id,
  });
}

function useInvalidating<TVars, TData = unknown>(
  fn: (vars: TVars) => Promise<TData>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: orderRequestKeys.all }),
  });
}

export function useMarkOrderRequestCalling() {
  return useInvalidating((id: string) => orderRequestsApi.calling(id));
}

export function useReleaseOrderRequestCalling() {
  return useInvalidating((id: string) => orderRequestsApi.releaseCalling(id));
}

export function useOrderRequestOutcome() {
  return useInvalidating((vars: { id: string; data: OrderRequestOutcomeInput }) =>
    orderRequestsApi.outcome(vars.id, vars.data),
  );
}

export function useAttachOrderRequestPhone() {
  return useInvalidating((vars: { id: string; phone: string }) =>
    orderRequestsApi.attachPhone(vars.id, vars.phone),
  );
}

/** Instagram suhbati — ochiq turganda yangi xabarlar uchun har 15 soniyada. */
export function useInstagramThread(id: string | null) {
  return useQuery({
    queryKey: [...orderRequestKeys.all, 'instagram', id] as const,
    queryFn: () => orderRequestsApi.instagramThread(id as string),
    enabled: !!id,
    // AI suhbatni olib borayotganda javobi tezroq ko'rinsin.
    refetchInterval: (query) => (query.state.data?.aiActive ? 3_000 : 15_000),
  });
}

export function useSendInstagramMessage() {
  return useInvalidating((vars: { id: string; text: string }) =>
    orderRequestsApi.instagramSend(vars.id, vars.text),
  );
}

/** Suhbatda AI'ni to'xtatish (`active: false`) yoki AI'ga qaytarish. */
export function useInstagramAiMode() {
  return useInvalidating((vars: { id: string; active: boolean }) =>
    orderRequestsApi.instagramAiMode(vars.id, vars.active),
  );
}

export function useUnblockOrderRequest() {
  return useInvalidating((id: string) => orderRequestsApi.unblock(id));
}

/** «Yozishmalar» ro'yxati — yangi xabar tez ko'rinsin (10 s). */
export function useConversations(view: ConversationView, q: string) {
  return useQuery({
    queryKey: [...orderRequestKeys.all, 'conversations', view, q] as const,
    queryFn: () => orderRequestsApi.conversations({ view, ...(q ? { q } : {}) }),
    refetchInterval: 10_000,
  });
}

export function useOrderRequestNotes(id: string | null) {
  return useQuery({
    queryKey: [...orderRequestKeys.all, 'notes', id] as const,
    queryFn: () => orderRequestsApi.notes(id as string),
    enabled: !!id,
    refetchInterval: 15_000,
  });
}

export function useAddOrderRequestNote() {
  return useInvalidating((vars: { id: string; text: string }) =>
    orderRequestsApi.addNote(vars.id, vars.text),
  );
}

export function useQuickReplies() {
  return useQuery({
    queryKey: [...orderRequestKeys.all, 'quick-replies'] as const,
    queryFn: orderRequestsApi.quickReplies,
    staleTime: 60_000,
  });
}

export function useSaveQuickReplies() {
  return useInvalidating((items: QuickReply[]) =>
    orderRequestsApi.saveQuickReplies(items),
  );
}

/** Menyu belgisi — javob kutayotgan suhbatlar. */
export function useConversationCounts(enabled: boolean) {
  return useQuery({
    queryKey: [...orderRequestKeys.all, 'conversations', 'counts'] as const,
    queryFn: orderRequestsApi.conversationCounts,
    enabled,
    refetchInterval: 30_000,
  });
}
