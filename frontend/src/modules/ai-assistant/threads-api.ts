import { api } from '@/api';

/**
 * AI suhbatlari — serverda (`/ai/assistant/threads`), xodimning hamma
 * qurilmasida bir xil, 30 kun. Brauzer xotirasi faqat tez ochilish uchun
 * kesh. Faqat web (barrel'da emas).
 */
export type RemoteThreadItem = {
  id: string;
  title: string | null;
  firstQuestion: string;
  messageCount: number;
  updatedAt: string;
  /** Qidiruvda: so'z suhbatning qayerida uchragani. */
  snippet?: string | null;
};

export type RemoteThread = {
  id: string;
  title: string | null;
  messages: unknown[];
  updatedAt: string;
};

/** Xatoning HTTP kodi; server javob bermagan bo'lsa — yo'q. */
export const statusOf = (err: unknown): number | undefined =>
  (err as { status?: number } | null)?.status;

export const threadsApi = {
  list: (q?: string) =>
    api
      .get<RemoteThreadItem[]>('/ai/assistant/threads', {
        params: q?.trim() ? { q: q.trim() } : undefined,
      })
      .then((r) => r.data),
  get: (id: string) =>
    api.get<RemoteThread>(`/ai/assistant/threads/${id}`).then((r) => r.data),
  save: (id: string, messages: unknown[], updatedAt: number) =>
    api
      .put<{ updatedAt: string }>(`/ai/assistant/threads/${id}`, {
        messages,
        updatedAt: new Date(updatedAt).toISOString(),
      })
      .then((r) => r.data),
  rename: (id: string, title: string | null) =>
    api
      .patch<{ title: string | null }>(`/ai/assistant/threads/${id}`, { title })
      .then((r) => r.data),
  remove: (id: string) => api.delete(`/ai/assistant/threads/${id}`),
  restore: (id: string) => api.post(`/ai/assistant/threads/${id}/restore`),
};
