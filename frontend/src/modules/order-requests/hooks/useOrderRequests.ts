import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { orderRequestsApi } from '../api/order-requests.api';
import { myTodoRows } from '../utils/my-todo';
import type {
  InboxChannel,
  InboxScope,
  InboxView,
  OrderRequest,
  QuickReply,
  OrderRequestOutcomeInput,
} from '../types/order-request.types';

/** Toshkent kuni — brauzer mintaqasiga bog'liq emas. */
const businessDay = (ms: number) => new Date(ms + 5 * 3_600_000).toISOString().slice(0, 10);

export const orderRequestKeys = {
  all: ['order-requests'] as const,
  /** Badge va bo'lim sonlari — ro'yxatdan mustaqil. */
  counts: ['order-requests', 'counts'] as const,
};

/** Odamning murojaatlari (mijoz kartasi). */
/** Kiruvchi qo'ng'iroq kartasi ma'lumoti. */
export function useIncomingCallContext(callId: string | null) {
  return useQuery({
    queryKey: [...orderRequestKeys.all, 'call-context', callId] as const,
    queryFn: () => orderRequestsApi.callContext(callId as string),
    enabled: !!callId,
    staleTime: 30_000,
  });
}

/** «Bosqichlar» ko'rinishi — har daqiqada yangilanadi. */
export function useInboxBoard(enabled = true, days = 7, mine = false) {
  return useQuery({
    queryKey: [...orderRequestKeys.all, 'board', days, mine] as const,
    queryFn: () => orderRequestsApi.board(days, mine),
    placeholderData: (prev) => prev,
    enabled,
    refetchInterval: 60_000,
  });
}

/** Operator bosh sahifasidagi bosqich kartalari. */
export function useMyStages() {
  return useQuery({
    queryKey: [...orderRequestKeys.all, 'my-stages'] as const,
    queryFn: orderRequestsApi.myStages,
    refetchInterval: 30_000,
  });
}

/** «Qo'ng'iroq keldi» — raqam to'liq yozilgandagina so'raladi. */
export function usePhoneLookup(phone: string | null) {
  return useQuery({
    queryKey: [...orderRequestKeys.all, 'phone-lookup', phone] as const,
    queryFn: () => orderRequestsApi.phoneLookup(phone as string),
    enabled: !!phone,
    staleTime: 10_000,
  });
}

export function useStartOrderRequestCall() {
  return useInvalidating((vars: { phone: string; requestId?: string }) =>
    orderRequestsApi.callStart(vars),
  );
}

export function useWinbackList(enabled = true) {
  return useQuery({
    queryKey: [...orderRequestKeys.all, 'winback'] as const,
    queryFn: orderRequestsApi.winback,
    enabled,
    placeholderData: (prev) => prev,
  });
}

export function usePlanCustomerCalls() {
  return useInvalidating((vars: { customerIds: string[]; ownerId?: string }) =>
    orderRequestsApi.planCalls(vars),
  );
}

export function usePlanCustomerCall() {
  return useInvalidating((customerId: string) => orderRequestsApi.planCall(customerId));
}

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

export function useClaimOrderRequest() {
  return useInvalidating((id: string) => orderRequestsApi.claim(id));
}

export function useAssignOrderRequest() {
  return useInvalidating((vars: { id: string; userId: string }) =>
    orderRequestsApi.assign(vars.id, vars.userId),
  );
}

export function useOrderRequestAssignees(enabled: boolean) {
  return useQuery({
    queryKey: [...orderRequestKeys.all, 'assignees'] as const,
    queryFn: () => orderRequestsApi.assignees(),
    enabled,
    staleTime: 60_000,
  });
}

export function useReleaseOrderRequest() {
  return useInvalidating((id: string) => orderRequestsApi.release(id));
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

/** «Murojaatlar» ro'yxati — yangi xabar tez ko'rinsin (10 s). */
export function useInbox({
  view,
  channel,
  q,
  owner,
  scope,
  limit,
}: {
  view: InboxView | 'active';
  channel: InboxChannel | '';
  q: string;
  owner: string;
  scope: InboxScope;
  limit: number;
}) {
  return useQuery({
    queryKey: [...orderRequestKeys.all, 'inbox', scope, view, channel, q, owner, limit] as const,
    queryFn: () =>
      orderRequestsApi.inbox({
        view,
        scope,
        limit,
        ...(channel ? { channel } : {}),
        ...(q ? { q } : {}),
        ...(owner ? { owner } : {}),
      }),
    // Tab yoki doira almashganda oldingi javob turadi — sonlar va tablar
    // yo'qolib, sahifa siljimasin (ro'yxatning o'zi skelet bilan).
    placeholderData: (prev) => prev,
    refetchInterval: 10_000,
  });
}

/** Bosh sahifadagi ro'yxat: ish tartibida, kutayotganlar doim tepada. */
function useTodoInbox(scope: InboxScope) {
  return useQuery({
    queryKey: [...orderRequestKeys.all, 'inbox', scope, 'todo'] as const,
    queryFn: () => orderRequestsApi.inbox({ view: 'active', scope, limit: 60 }),
    refetchInterval: 30_000,
  });
}

/**
 * Operatorning bosh sahifasi: javob kerak bo'lgan mijozlar — avval o'ziniki, keyin
 * hech kim olmagani. Sonlar serverdan (`counts.todo`), menyudagi bilan bitta. `now` —
 * oxirgi javob kelgan payt: kutish vaqti shu paytga nisbatan aytiladi.
 */
export function useMyTodo() {
  const mine = useTodoInbox('mine');
  const unowned = useTodoInbox('unowned');
  const now = Math.max(mine.dataUpdatedAt, unowned.dataUpdatedAt);
  const today = businessDay(now);
  const isToday = (iso: string) => businessDay(new Date(iso).getTime()) === today;
  const own = myTodoRows(mine.data?.items ?? [], isToday);
  return {
    mine: own.filter((r) => r.kind !== 'later'),
    unowned: myTodoRows(unowned.data?.items ?? [], isToday).filter((r) => r.kind !== 'later'),
    /** Bugunga va'da qilingan, vaqti hali kelmagan qo'ng'iroqlar. */
    today: own.filter((r) => r.kind === 'later'),
    todo: mine.data?.counts.todo ?? { mine: 0, unowned: 0, all: 0 },
    now,
    isLoading: mine.isLoading || unowned.isLoading,
  };
}

/** Bo'sh ro'yxat o'rnida va bosh sahifada: murojaatlar hozir kimda. */
export function useLeadHolders(enabled: boolean) {
  return useQuery({
    queryKey: [...orderRequestKeys.all, 'inbox', 'holders'] as const,
    queryFn: orderRequestsApi.inboxHolders,
    enabled,
    refetchInterval: 30_000,
  });
}

/** «Umumiy holat» — ochiq murojaatlar mas'ul bo'yicha (rahbar, menejer). */
export function useInboxTeam(enabled: boolean) {
  return useQuery({
    queryKey: [...orderRequestKeys.all, 'inbox', 'team'] as const,
    queryFn: orderRequestsApi.inboxTeam,
    enabled,
    refetchInterval: 15_000,
  });
}

/** Telegram botdagi AI suhbati — faqat o'qish. */
export function useBotChat(id: string | null) {
  return useQuery({
    queryKey: [...orderRequestKeys.all, 'bot-chat', id] as const,
    queryFn: () => orderRequestsApi.botChat(id as string),
    enabled: !!id,
    refetchInterval: 15_000,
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

/** Korxona nomi, telefoni va ish vaqti — tez javobdagi so'zlar uchun. */
export function useQuickReplyVars() {
  return useQuery({
    queryKey: [...orderRequestKeys.all, 'quick-replies', 'vars'] as const,
    queryFn: orderRequestsApi.quickReplyVars,
    staleTime: 5 * 60_000,
  });
}

export function useSaveQuickReplies() {
  return useInvalidating((items: QuickReply[]) =>
    orderRequestsApi.saveQuickReplies(items),
  );
}

/** Menyu belgisi — javob kutayotgan murojaatlar. */
export function useInboxCounts(enabled: boolean) {
  return useQuery({
    queryKey: [...orderRequestKeys.all, 'inbox', 'counts'] as const,
    queryFn: orderRequestsApi.inboxCounts,
    enabled,
    refetchInterval: 30_000,
    // Brauzer yorlig'idagi son boshqa oynada ishlayotganda ham to'g'ri tursin.
    refetchIntervalInBackground: true,
  });
}

/** Botdagi yozishma — AI olib borayotganda tezroq yangilanadi. */
export function useTelegramThread(id: string | null) {
  return useQuery({
    queryKey: [...orderRequestKeys.all, 'telegram', id] as const,
    queryFn: () => orderRequestsApi.telegramThread(id as string),
    enabled: !!id,
    refetchInterval: (query) => (query.state.data?.aiActive ? 4_000 : 10_000),
  });
}

/** Mijoz yuborgan fayl. Rasm darrov, ovoz va video — bosilganda (`enabled`). */
export function useTelegramMedia(id: string, messageId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['order-request-media', id, messageId] as const,
    queryFn: () => orderRequestsApi.telegramMedia(id, messageId),
    enabled,
    staleTime: Infinity,
    gcTime: 5 * 60_000,
    retry: false,
  });
}

/**
 * AI yozishmani o'qib «Nima xohlaydi» ni to'ldiradi va qisqacha mazmun yozadi.
 * Operator murojaatni OCHGANDA va o'qilmagan xabar bo'lsa so'raladi; qolgan
 * shartlar (AI yoqilganmi, pul, takror) serverda. Xato ko'rsatilmaydi: bu yordam,
 * ish busiz ham davom etadi.
 */
export function useLeadBrief(
  request: Pick<OrderRequest, 'id' | 'status' | 'brief'>,
  lastMessageAt: string | null,
  enabled: boolean,
  /** Mazmun operator tilida yoziladi. */
  locale: string,
) {
  const queryClient = useQueryClient();
  const { mutate, isPending } = useMutation({
    mutationFn: (id: string) => orderRequestsApi.refreshBrief(id, locale),
    onSuccess: (r, id) => {
      if (r.updated)
        void queryClient.invalidateQueries({ queryKey: [...orderRequestKeys.all, 'one', id] });
    },
  });
  const covers = request.brief?.covers ?? null;
  const stale =
    enabled &&
    request.status === 'pending' &&
    !!lastMessageAt &&
    (!covers || Date.parse(covers) < Date.parse(lastMessageAt));
  useEffect(() => {
    if (!stale) return;
    // Ketma-ket yozilgan xabarlar bitta so'rov bo'lsin.
    const timer = setTimeout(() => mutate(request.id), 1200);
    return () => clearTimeout(timer);
  }, [stale, lastMessageAt, request.id, mutate]);
  return { reading: isPending };
}

/** «AI javob yozsin» — matn maydonga tushadi, hech narsa yuborilmaydi. */
export function useAiDraft(channel: 'telegram' | 'instagram') {
  return useMutation({
    mutationFn: (id: string) => orderRequestsApi.aiDraft(id, channel),
  });
}

export function useSendTelegramMessage() {
  return useInvalidating((vars: { id: string; text: string }) =>
    orderRequestsApi.telegramSend(vars.id, vars.text),
  );
}

export function useTelegramAiMode() {
  return useInvalidating((vars: { id: string; active: boolean }) =>
    orderRequestsApi.telegramAiMode(vars.id, vars.active),
  );
}

export function useOrderRequestDuplicates(id: string | null, enabled = true) {
  return useQuery({
    queryKey: [...orderRequestKeys.all, 'duplicates', id] as const,
    queryFn: () => orderRequestsApi.duplicates(id as string),
    enabled: !!id && enabled,
  });
}

export function useMergeOrderRequest() {
  return useInvalidating((vars: { id: string; otherId: string }) =>
    orderRequestsApi.merge(vars.id, vars.otherId),
  );
}

export function useOrderRequestReminders(id: string | null) {
  return useQuery({
    queryKey: [...orderRequestKeys.all, 'reminders', id] as const,
    queryFn: () => orderRequestsApi.reminders(id as string),
    enabled: !!id,
  });
}

export function useAddOrderRequestReminder() {
  return useInvalidating((vars: { id: string; text: string; dueAt: string }) =>
    orderRequestsApi.addReminder(vars.id, { text: vars.text, dueAt: vars.dueAt }),
  );
}

export function useCancelOrderRequestReminder() {
  return useInvalidating((vars: { id: string; reminderId: string }) =>
    orderRequestsApi.cancelReminder(vars.id, vars.reminderId),
  );
}
