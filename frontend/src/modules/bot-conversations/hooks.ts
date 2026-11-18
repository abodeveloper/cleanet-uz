import { useQuery } from '@tanstack/react-query';
import { botConversationsApi } from './api';

export function useBotConversations(params: {
  unanswered?: boolean;
  search?: string;
}) {
  return useQuery({
    queryKey: ['bot-conversations', 'list', params],
    queryFn: () => botConversationsApi.list(params),
    refetchInterval: 20_000,
  });
}

export function useBotConversation(chatId: string | null) {
  return useQuery({
    queryKey: ['bot-conversations', 'messages', chatId],
    queryFn: () => botConversationsApi.messages(chatId!),
    enabled: !!chatId,
    refetchInterval: 15_000,
  });
}
