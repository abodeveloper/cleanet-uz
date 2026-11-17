import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { api } from '@/api';
import type { AskLimitInfo } from './ask-error';

/** `GET /ai/assistant/usage/me` — server chegara tekshiruvi bilan bir hisob. */
export type AssistantQuota = {
  enabled: boolean;
  usedToday: number;
  /** `null` — cheklanmagan, 0 — lavozimga AI yo'q. */
  dailyLimit: number | null;
  scope: AskLimitInfo['scope'];
  block: AskLimitInfo['reason'] | null;
  isOwner: boolean;
};

const KEY = ['ai-assistant', 'quota'] as const;

/**
 * Xodimning bugungi AI chegarasi — chatda «Bugun yana 2 ta savol qoldi» va
 * tugagan bo'lsa yuborishdan OLDIN sababi. Faqat web (barrel'da emas).
 */
export function useAssistantQuota(enabled: boolean) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: KEY,
    queryFn: () =>
      api.get<AssistantQuota>('/ai/assistant/usage/me').then((r) => r.data),
    enabled,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    // To'silgan paytda xodim savol yubora olmaydi, ya'ni «har savoldan keyin»
    // yangilanish ham yo'q: chegara oshirilsa (yoki kun almashsa) ekran
    // o'zi bilsin — ilgari panel qayta ochilmaguncha «tugadi» turardi.
    refetchInterval: (q) => (q.state.data?.block != null ? 30_000 : false),
  });
  /** Har savoldan keyin — son yangilansin. */
  const refresh = useCallback(() => {
    void qc.invalidateQueries({ queryKey: KEY });
  }, [qc]);
  return { quota: query.data, refresh };
}
