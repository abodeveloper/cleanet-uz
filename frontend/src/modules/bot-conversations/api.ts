import { api } from '@/api';

export type BotAiOutcome = 'answered' | 'rejected' | 'failed' | 'limit' | 'skipped';

/** Mijoz (chat) bo'yicha suhbat — «AI suhbatlar» ro'yxatidagi qator. */
export interface BotConversationRow {
  chatId: string;
  customerId: string | null;
  customerName: string | null;
  customerPhone: string | null;
  total: number;
  /** AI javob bera olmagan xabarlar soni. */
  unanswered: number;
  lastAt: string;
  lastQuestion: string;
  lastOutcome: BotAiOutcome;
}

export interface BotConversationMessage {
  id: string;
  question: string;
  answer: string | null;
  outcome: BotAiOutcome;
  /** Texnik sabab — faqat rahbarga keladi. */
  detail: string | null;
  createdAt: string;
}

export const botConversationsApi = {
  list: (params: { unanswered?: boolean; search?: string }) =>
    api
      .get<BotConversationRow[]>('/customer-bot-ai/conversations', {
        params: {
          unanswered: params.unanswered ? 'true' : undefined,
          search: params.search?.trim() || undefined,
        },
      })
      .then((r) => r.data),
  messages: (chatId: string) =>
    api
      .get<BotConversationMessage[]>(
        `/customer-bot-ai/conversations/${encodeURIComponent(chatId)}`,
      )
      .then((r) => r.data),
};
