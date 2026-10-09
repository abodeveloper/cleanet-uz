import { api } from '@/api';
import type { ActiveSession } from './types';

export const sessionsApi = {
  /** Shu qurilmadan chiqish — xato chiqishni to'smaydi (chaqiruvchi yutadi). */
  logout: (token?: string | null) =>
    api
      .post(
        '/auth/logout',
        undefined,
        // Store allaqachon tozalangan bo'lishi mumkin — token qo'lda uzatiladi.
        token ? { headers: { Authorization: `Bearer ${token}` } } : undefined,
      )
      .then(() => undefined),

  mine: () => api.get<ActiveSession[]>('/auth/sessions').then((r) => r.data),

  revokeMine: (id: string) =>
    api.delete(`/auth/sessions/${id}`).then(() => undefined),

  revokeMyOthers: () =>
    api
      .post<{ revoked: number }>('/auth/sessions/revoke-others')
      .then((r) => r.data),

  ofUser: (userId: string) =>
    api
      .get<ActiveSession[]>(`/users/${userId}/sessions`)
      .then((r) => r.data),

  revokeOfUser: (userId: string, sessionId: string) =>
    api
      .delete(`/users/${userId}/sessions/${sessionId}`)
      .then(() => undefined),

  revokeAllOfUser: (userId: string) =>
    api
      .post<{ revoked: number }>(`/users/${userId}/sessions/revoke-all`)
      .then((r) => r.data),
};
