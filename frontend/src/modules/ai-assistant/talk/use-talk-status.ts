import { useQuery } from '@tanstack/react-query';
import { talkApi } from './talk-api';
import { talkSupported } from './talk-connection';

export const TALK_STATUS_KEY = ['ai-assistant', 'talk'] as const;

/** «Suhbat» tugmasi ko'rinsinmi — qaror serverda, brauzer faqat so'raydi. */
export function useTalkStatus(enabled: boolean) {
  return useQuery({
    queryKey: TALK_STATUS_KEY,
    queryFn: talkApi.status,
    enabled: enabled && talkSupported(),
    staleTime: 60_000,
  }).data;
}
