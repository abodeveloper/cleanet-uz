import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  announcementsApi,
  type AnnouncementAudience,
  type AnnouncementInput,
} from './announcements.api';

const KEY = ['announcements'] as const;

/** `enabled` — boshqa sahifadan (aksiya) chaqirilganda: e'lonlar faqat rahbarga ochiq. */
export function useAnnouncements(enabled = true) {
  return useQuery({
    queryKey: KEY,
    queryFn: announcementsApi.list,
    enabled,
    // Botga yuborilayotganda raqamlar o'sib boradi.
    refetchInterval: (q) =>
      q.state.data?.items.some((a) => a.bot.status === 'sending') ? 10_000 : false,
  });
}

export function useAnnouncement(id: string | null) {
  return useQuery({
    queryKey: [...KEY, id],
    queryFn: () => announcementsApi.get(id!),
    enabled: !!id,
  });
}

export function useAnnouncementAudience(audience: AnnouncementAudience) {
  return useQuery({
    queryKey: [...KEY, 'audience', audience],
    queryFn: () => announcementsApi.audience(audience),
    staleTime: 60_000,
  });
}

export function useSaveAnnouncement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string | null; input: AnnouncementInput }) =>
      id ? announcementsApi.update(id, input) : announcementsApi.create(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useAnnouncementAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'end' | 'cancelBot' | 'remove' }) =>
      action === 'end'
        ? announcementsApi.end(id)
        : action === 'cancelBot'
          ? announcementsApi.cancelBot(id)
          : announcementsApi.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}
