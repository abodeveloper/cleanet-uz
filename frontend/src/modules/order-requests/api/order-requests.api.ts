import { api } from '@/api';
import type {
  BotChatMessage,
  WinbackList,
  PhoneLookup,
  InboxBoard,
  MyStages,
  OrderRequestReminder,
  OrderRequestDuplicate,
  AiDraft,
  TelegramThread,
  InboxChannel,
  InboxCounts,
  InboxList,
  InboxTeam,
  LeadHolders,
  InboxScope,
  InboxView,
  OrderRequestNote,
  QuickReply,
  QuickReplyVars,
  OrderRequest,
  OrderRequestOutcomeInput,
  InstagramThread,
  IncomingCallContext,
} from '../types/order-request.types';

export const orderRequestsApi = {
  /** Kiruvchi qo'ng'iroq kartasi: kim, ochiq murojaat, oxirgi buyurtma. */
  callContext: (callId: string) =>
    api
      .get<IncomingCallContext>(`/order-requests/call-context/${callId}`)
      .then((r) => r.data),

  /** «Qo'ng'iroq keldi» — raqam kimniki, ochiq murojaati, raqamsiz yozganlar. */
  phoneLookup: (phone: string) =>
    api
      .get<PhoneLookup>('/order-requests/phone-lookup', { params: { phone } })
      .then((r) => r.data),

  /** Qo'ng'iroqni boshlash — ochiladigan murojaat id si. */
  callStart: (data: { phone: string; requestId?: string }) =>
    api
      .post<{ id: string }>('/order-requests/call-start', data)
      .then((r) => r.data),

  /** «Mijozlar → Yo'qotilgan» ro'yxati va qaytarish holati. */
  winback: () =>
    api.get<WinbackList>('/order-requests/winback').then((r) => r.data),

  /** Bir nechta qaytmagan mijozga qaytarish qo'ng'irog'i. */
  planCalls: (data: { customerIds: string[]; ownerId?: string }) =>
    api
      .post<{ created: number; existing: number; requestIds: string[] }>(
        '/order-requests/plan-calls',
        data,
      )
      .then((r) => r.data),

  /** Qaytmagan mijozga qo'ng'iroq rejalashtirish («Natijalar»). */
  planCall: (customerId: string) =>
    api
      .post<{ requestId: string; created: boolean }>('/order-requests/plan-call', {
        customerId,
      })
      .then((r) => r.data),

  /** Odamning hamma murojaati — mijoz kartasi. */
  forCustomer: (customerId: string) =>
    api
      .get<OrderRequest[]>(`/order-requests/customer/${customerId}`)
      .then((r) => r.data),

  /** Manba bo'yicha soni — joriy bo'lim ichida (chiplar uchun). */
  sourceCounts: (view: string) =>
    api
      .get<Record<string, number>>('/order-requests/source-counts', {
        params: { view },
      })
      .then((r) => r.data),

  claim: (id: string) =>
    api.post<OrderRequest>(`/order-requests/${id}/claim`).then((r) => r.data),
  release: (id: string) =>
    api.post<OrderRequest>(`/order-requests/${id}/release`).then((r) => r.data),
  /** Boshqa xodimga berish (smena oxiri, ta'til). */
  assign: (id: string, userId: string) =>
    api
      .post<OrderRequest>(`/order-requests/${id}/assign`, { userId })
      .then((r) => r.data),
  /** Murojaat berish mumkin bo'lgan xodimlar. */
  assignees: () =>
    api
      .get<
        { id: string; fullName: string; role: string; avatarUrl?: string | null; online?: boolean }[]
      >('/order-requests/assignees')
      .then((r) => r.data),
  confirmMatch: (id: string, confirm: boolean) =>
    api
      .post<OrderRequest>(`/order-requests/${id}/match`, { confirm })
      .then((r) => r.data),

  /** Bitta so'rov — buyurtma formasidagi ma'lumotnoma uchun. */
  get: (id: string) =>
    api.get<OrderRequest>(`/order-requests/${id}`).then((r) => r.data),

  /** «Hozir qo'ng'iroq qilyapman» — boshqa operatorlar ko'radi. */
  calling: (id: string) =>
    api.post<{ ok: true }>(`/order-requests/${id}/calling`).then((r) => r.data),
  /** Natijasiz yopildi — «qo'ng'iroq qilyapti» belgisini olish. */
  releaseCalling: (id: string) =>
    api.delete<{ ok: true }>(`/order-requests/${id}/calling`).then((r) => r.data),

  outcome: (id: string, data: OrderRequestOutcomeInput) =>
    api
      .post<{ ok: true; status: string }>(`/order-requests/${id}/outcome`, data)
      .then((r) => r.data),

  /** Telefonsiz murojaatga (Instagram) raqam — odam bazaga bog'lanadi. */
  attachPhone: (id: string, phone: string) =>
    api
      .post<OrderRequest>(`/order-requests/${id}/phone`, { phone })
      .then((r) => r.data),

  instagramThread: (id: string) =>
    api
      .get<InstagramThread>(`/order-requests/${id}/instagram`)
      .then((r) => r.data),

  instagramSend: (id: string, text: string) =>
    api
      .post<InstagramThread>(`/order-requests/${id}/instagram`, { text })
      .then((r) => r.data),

  instagramAiMode: (id: string, active: boolean) =>
    api
      .post<InstagramThread>(`/order-requests/${id}/instagram/ai`, { active })
      .then((r) => r.data),

  /** «Murojaatlar» ish joyi — hamma kanal bitta ro'yxatda. */
  inbox: (params: {
    view: InboxView | 'active';
    scope?: InboxScope;
    channel?: InboxChannel;
    q?: string;
    /** Xodim id si yoki `none` — mas'ulsiz. */
    owner?: string;
    page?: number;
    limit?: number;
  }) =>
    api.get<InboxList>('/order-requests/inbox', { params }).then((r) => r.data),

  /** «Bosqichlar»; `mine` — o'ziniki va hech kim olmagan yangilari. */
  board: (days = 7, mine = false) =>
    api
      .get<InboxBoard>('/order-requests/board', { params: { days, scope: mine ? 'mine' : 'all' } })
      .then((r) => r.data),

  myStages: () => api.get<MyStages>('/order-requests/my-stages').then((r) => r.data),

  inboxTeam: () =>
    api.get<InboxTeam>('/order-requests/inbox/team').then((r) => r.data),

  inboxHolders: () =>
    api.get<LeadHolders>('/order-requests/inbox/holders').then((r) => r.data),

  inboxCounts: () =>
    api.get<InboxCounts>('/order-requests/inbox/counts').then((r) => r.data),

  telegramThread: (id: string) =>
    api.get<TelegramThread>(`/order-requests/${id}/telegram`).then((r) => r.data),

  telegramMedia: (id: string, messageId: string) =>
    api
      .get<Blob>(`/order-requests/${id}/telegram/media/${messageId}`, { responseType: 'blob' })
      .then((r) => r.data),

  aiDraft: (id: string, channel: 'telegram' | 'instagram') =>
    api.post<AiDraft>(`/order-requests/${id}/${channel}/ai-draft`).then((r) => r.data),

  refreshBrief: (id: string, locale: string) =>
    api
      .post<{ updated: boolean }>(`/order-requests/${id}/ai-brief`, { locale })
      .then((r) => r.data),

  telegramSend: (id: string, text: string) =>
    api
      .post<TelegramThread>(`/order-requests/${id}/telegram`, { text })
      .then((r) => r.data),

  telegramAiMode: (id: string, active: boolean) =>
    api
      .post<TelegramThread>(`/order-requests/${id}/telegram/ai`, { active })
      .then((r) => r.data),

  duplicates: (id: string) =>
    api
      .get<OrderRequestDuplicate[]>(`/order-requests/${id}/duplicates`)
      .then((r) => r.data),

  merge: (id: string, otherId: string) =>
    api
      .post<OrderRequest>(`/order-requests/${id}/merge`, { otherId })
      .then((r) => r.data),

  reminders: (id: string) =>
    api
      .get<OrderRequestReminder[]>(`/order-requests/${id}/reminders`)
      .then((r) => r.data),

  addReminder: (id: string, data: { text: string; dueAt: string }) =>
    api
      .post<OrderRequestReminder[]>(`/order-requests/${id}/reminders`, data)
      .then((r) => r.data),

  cancelReminder: (id: string, reminderId: string) =>
    api
      .delete<OrderRequestReminder[]>(`/order-requests/${id}/reminders/${reminderId}`)
      .then((r) => r.data),

  botChat: (id: string) =>
    api
      .get<BotChatMessage[]>(`/order-requests/${id}/bot-chat`)
      .then((r) => r.data),

  notes: (id: string) =>
    api.get<OrderRequestNote[]>(`/order-requests/${id}/notes`).then((r) => r.data),

  addNote: (id: string, text: string) =>
    api
      .post<OrderRequestNote[]>(`/order-requests/${id}/notes`, { text })
      .then((r) => r.data),

  quickReplies: () =>
    api.get<QuickReply[]>('/instagram/quick-replies').then((r) => r.data),

  quickReplyVars: () =>
    api.get<QuickReplyVars>('/instagram/quick-replies/vars').then((r) => r.data),

  saveQuickReplies: (items: QuickReply[]) =>
    api
      .put<QuickReply[]>('/instagram/quick-replies', { items })
      .then((r) => r.data),

  unblock: (id: string) =>
    api.patch<{ ok: true }>(`/order-requests/${id}/unblock`).then((r) => r.data),
};
