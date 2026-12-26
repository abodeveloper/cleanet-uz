import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { queryKeys } from '@/api';
import { notificationsApi } from '../api/notifications.api';
import type {
  MyNotificationPreferences,
  NotificationPreferences,
  NotificationTab,
} from '../types/notification.types';

// O'qilmaganlar soni — qo'ng'iroq nishoni (badge) uchun. SSE uni real vaqtda yangilaydi,
// lekin dastlabki qiymat va zaxira (fallback) uchun so'rov ham qilamiz.
export function useUnreadCount() {
  return useQuery({
    queryKey: queryKeys.notifications.unreadCount,
    queryFn: () => notificationsApi.unreadCount(),
    staleTime: 30_000,
  });
}

// Bildirishnomalar ro'yxati (infinite scroll, kursorli).
export function useNotificationsList(enabled: boolean, view: 'all' | 'unread' | NotificationTab = 'all') {
  return useInfiniteQuery({
    // `list` bilan boshlanadi — yangi xabar kelganda ikkala ro'yxat ham yangilanadi.
    queryKey: [...queryKeys.notifications.list, view],
    queryFn: ({ pageParam }) =>
      notificationsApi.list({
        cursor: pageParam as string | undefined,
        limit: 20,
        unreadOnly: view === 'unread',
        tab: view === 'mine' || view === 'shared' ? view : undefined,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled,
  });
}

export function useMarkNotificationRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id),
    onSuccess: (result) => {
      queryClient.setQueryData(queryKeys.notifications.unreadCount, result.unreadCount);
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications.list });
    },
  });
}

export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => notificationsApi.markAllRead(),
    onSuccess: () => {
      queryClient.setQueryData(queryKeys.notifications.unreadCount, 0);
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications.list });
    },
  });
}

// ---- Sozlamalar (admin) ----

export function useNotificationSettings(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.notifications.settings,
    queryFn: () => notificationsApi.getSettings(),
    enabled,
  });
}

export function useUpdateNotificationSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (preferences: NotificationPreferences) =>
      notificationsApi.updateSettings(preferences),
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.notifications.settings, data);
    },
  });
}

// ---- Telegramsiz mijozga SMS (korxona o'chirgichi) ----

export function useCustomerSms(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.notifications.customerSms,
    queryFn: () => notificationsApi.getCustomerSms(),
    enabled,
  });
}

export function useUpdateCustomerSms() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: {
      enabled?: boolean;
      groups?: string[];
      alsoTelegram?: boolean;
      smsName?: string;
    }) =>
      notificationsApi.updateCustomerSms(data),
    onSuccess: (data, sent) => {
      queryClient.setQueryData(queryKeys.notifications.customerSms, data);
      // Xabarnoma matnlari shu nom bilan boshlanadi — ularning holati ham o'zgaradi.
      if (sent.smsName !== undefined) void queryClient.invalidateQueries({ queryKey: ['promo-sms'] });
    },
  });
}

// ---- Shaxsiy sozlama (har kim o'zi uchun) ----

export function useMyNotificationPreferences(enabled = true) {
  return useQuery({
    queryKey: queryKeys.notifications.myPreferences,
    queryFn: () => notificationsApi.getMyPreferences(),
    enabled,
  });
}

export function useUpdateMyNotificationPreferences() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (preferences: MyNotificationPreferences) =>
      notificationsApi.updateMyPreferences(preferences),
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.notifications.myPreferences, data);
    },
  });
}
