import { api } from '@/api';
import { useAuthStore } from '@/stores/auth-store';
import type { AssistantTurn } from '../api';
import type { TalkUsage } from './talk-events';

export type TalkStatus = {
  ready: boolean;
  secondsLeft: number;
  /** Google chegarasi tugagan — shu paytda ochiladi (ISO). */
  busyUntil?: string | null;
  /** Jonli suhbat bormi; yo'q bo'lsa — faqat zaxira zanjir. */
  live?: boolean;
  /** Zaxira zanjir (matnga aylantirish va o'qish) sozlangan. */
  steps?: boolean;
};
export type TalkTicket = {
  id: string;
  interactionId: string;
  token: string;
  secondsLeft: number;
  beatSeconds: number;
};
export type TalkBeat = {
  ended: boolean;
  reason: 'limit' | 'replaced' | 'closed' | null;
  secondsLeft: number;
};

const ROOT = '/ai/assistant/talk';

export const talkApi = {
  status: () => api.get<TalkStatus>(ROOT).then((r) => r.data),
  start: (body: { locale: string; voice?: string; history: AssistantTurn[] }) =>
    api.post<TalkTicket>(ROOT, body).then((r) => r.data),
  beat: (id: string, usage: TalkUsage | null) =>
    api
      .post<TalkBeat>(`${ROOT}/${id}/beat`, usage ? { usage } : {})
      .then((r) => r.data),
  reconnect: (id: string) =>
    api.post<{ token: string }>(`${ROOT}/${id}/reconnect`).then((r) => r.data),
  /**
   * Tugash belgisi: sahifa yopilayotganda ham yetib borsin (`keepalive`) —
   * aks holda server yana bir yarim daqiqa hisoblab turadi. Token oldindan
   * olinadi: chiqish (logout) paytida do'konda u allaqachon yo'q.
   */
  end: (id: string, usage: TalkUsage | null, token: string | null) => {
    const base = import.meta.env.VITE_API_URL ?? '/api';
    return fetch(`${base}${ROOT}/${id}/beat`, {
      method: 'POST',
      keepalive: true,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ end: true, ...(usage ? { usage } : {}) }),
    }).then(
      () => undefined,
      () => undefined,
    );
  },
  token: () => useAuthStore.getState().token,
};
