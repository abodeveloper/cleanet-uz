import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/api/query-keys';
import { sessionsApi } from './sessions.api';

/**
 * Kimning qurilmalari: o'ziniki (`/auth/sessions`) yoki rahbar ko'rayotgan
 * xodimniki (`/users/:id/sessions`). Bitta hook — ekran ikkala holatda bir
 * xil chiziladi, faqat manzil farq qiladi.
 */
export type SessionsOwner = { kind: 'me' } | { kind: 'user'; userId: string };

function keyOf(owner: SessionsOwner) {
  return owner.kind === 'me'
    ? queryKeys.sessions.mine
    : queryKeys.sessions.user(owner.userId);
}

export function useActiveSessions(owner: SessionsOwner, enabled = true) {
  return useQuery({
    queryKey: keyOf(owner),
    queryFn: () =>
      owner.kind === 'me' ? sessionsApi.mine() : sessionsApi.ofUser(owner.userId),
    enabled,
    // Ro'yxat «hozir kim kirgan» savoliga javob — eskirgani yolg'on bo'ladi.
    refetchOnWindowFocus: true,
  });
}

export function useRevokeSession(owner: SessionsOwner) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (sessionId: string) =>
      owner.kind === 'me'
        ? sessionsApi.revokeMine(sessionId)
        : sessionsApi.revokeOfUser(owner.userId, sessionId),
    onSettled: () => queryClient.invalidateQueries({ queryKey: keyOf(owner) }),
  });
}

/** O'zinikida joriy qurilma qoladi; rahbar xodimnikida — hammasi chiqadi. */
export function useRevokeAllSessions(owner: SessionsOwner) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      owner.kind === 'me'
        ? sessionsApi.revokeMyOthers()
        : sessionsApi.revokeAllOfUser(owner.userId),
    onSettled: () => queryClient.invalidateQueries({ queryKey: keyOf(owner) }),
  });
}
