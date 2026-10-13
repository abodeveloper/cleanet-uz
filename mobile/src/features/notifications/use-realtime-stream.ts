import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import EventSource from 'react-native-sse';
import { useRenderNotification } from '@/modules/notifications/lib/render-notification';
import {
  isUrgentNotification,
  notificationIcon,
  notificationTone,
} from '@/modules/notifications/notification-icons';
import { AlertTriangle } from 'lucide-react-native';
import type {
  NotificationStreamEvent,
  OpsStreamTopic,
} from '@/modules/notifications/types/notification.types';
import { API_URL, queryKeys } from '~/api';
import { appToast } from '~/components/ui';
import { resolveNotificationHref } from '~/features/notifications/notification-href';
import { authApi } from '@/modules/auth/api/auth.api';
import { useAuthStore } from '~/stores/auth-store';

/**
 * Operatsiya signali kelganda qaysi so'rovlar eskirgan deb belgilanadi.
 * Server signalda ma'lumot yubormaydi — faqat topic; ma'lumot baribir REST
 * orqali, o'z rol filtri bilan qayta yuklanadi.
 * Ro'yxat web'dagi `useRealtimeStream` bilan bir xil bo'lishi shart.
 */
const OPS_QUERY_KEYS: Record<OpsStreamTopic, unknown[][]> = {
  workshop: [['operations', 'workshop']],
  logistics: [['operations', 'logistics']],
  queues: [
    ['orders', 'ops-counts'],
    ['orders', 'intake'],
    ['orders', 'intake-count'],
    ['orders', 'operator-ready'],
    ['orders', 'operator-ready-counts'],
    ['orders', 'warehouse'],
    ['orders', 'warehouse-counts'],
    ['orders', 'packaging-racks'],
    ['orders', 'drying-locations'],
    ['orders', 'intake-locations'],
    ['orders', 'workshop-locations'],
    ['orders', 'workshop-location-counts'],
  ],
};

/**
 * Real vaqt oqimi (SSE) — mobil varianti.
 *
 * Web'dagi `useRealtimeStream` brauzerning `EventSource` ini ishlatadi;
 * React Native'da u yo'q, shuning uchun `react-native-sse`.
 *
 * Mobilga xos ikki farq:
 *  - Ilova fonga o'tganda ulanish yopiladi. Ochiq SSE fonda batareyani va
 *    trafikni yeydi, OS esa uni baribir uzib qo'yadi.
 *  - Ilova qaytganda qayta ulanadi va faol so'rovlar yangilanadi —
 *    fon davomida o'tkazib yuborilgan o'zgarishlar shunda ko'rinadi.
 */
export function useRealtimeStream() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const token = useAuthStore((s) => s.token);

  // Toast joriy tilda chizilsin, lekin til o'zgarganda SSE qayta ulanmasin.
  const render = useRenderNotification();
  const renderRef = useRef(render);
  const routerRef = useRef(router);
  useEffect(() => {
    renderRef.current = render;
  });
  useEffect(() => {
    routerRef.current = router;
  });

  useEffect(() => {
    if (!token) return;

    let source: EventSource | null = null;

    const handleEvent = (raw: string) => {
      let event: NotificationStreamEvent;
      try {
        event = JSON.parse(raw) as NotificationStreamEvent;
      } catch {
        return;
      }

      // Qurilma chiqarildi — keyingi so'rovni kutmasdan login'ga.
      if (event.kind === 'session_revoked') {
        source?.close();
        void useAuthStore.getState().logout();
        routerRef.current.replace('/login');
        appToast.info('sessions.revokedHere');
        return;
      }

      // Profil boshqa qurilmada o'zgardi (rasm, ism) — qayta o'qiymiz.
      if (event.kind === 'profile') {
        authApi
          .me()
          .then((user) => useAuthStore.getState().updateUser(user))
          .catch(() => undefined);
        return;
      }

      if (event.kind === 'ops') {
        for (const key of OPS_QUERY_KEYS[event.topic] ?? []) {
          void queryClient.invalidateQueries({ queryKey: key });
        }
        return;
      }

      if (event.kind === 'unread') {
        queryClient.setQueryData(
          queryKeys.notifications.unreadCount,
          event.unreadCount,
        );
        return;
      }

      queryClient.setQueryData(
        queryKeys.notifications.unreadCount,
        event.unreadCount,
      );
      void queryClient.invalidateQueries({
        queryKey: queryKeys.notifications.list,
      });

      const waiverType = event.notification.type;
      // Kassalar: pul topshirildi/qabul qilindi/rad etildi — balans va
      // «Kassalar» badge'i darhol yangilansin (sahifa ochiq bo'lmasa ham).
      if (waiverType.startsWith('money_transfer_')) {
        void queryClient.invalidateQueries({ queryKey: ['money'] });
      }
      if (waiverType === 'waiver_requested') {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.payments.waiverRequestsCount,
        });
        void queryClient.invalidateQueries({
          queryKey: queryKeys.payments.waiverRequests,
        });
      } else if (
        waiverType === 'waiver_approved' ||
        waiverType === 'waiver_rejected'
      ) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.payments.myWaiversPending,
        });
        void queryClient.invalidateQueries({
          queryKey: queryKeys.payments.myWaiversPendingCount,
        });
        void queryClient.invalidateQueries({
          queryKey: queryKeys.payments.myWaiversHistory,
        });
        void queryClient.invalidateQueries({
          queryKey: queryKeys.payments.myLiabilities,
        });
        void queryClient.invalidateQueries({
          queryKey: queryKeys.payments.myLiabilitiesSummary,
        });
        void queryClient.invalidateQueries({
          queryKey: ['payroll', 'me-penalties'],
        });
        void queryClient.invalidateQueries({
          queryKey: queryKeys.payments.waiverRequestHistory,
        });
        void queryClient.invalidateQueries({
          queryKey: queryKeys.payments.waiverRequestsCount,
        });
        void queryClient.invalidateQueries({
          queryKey: queryKeys.payments.waiverRequests,
        });
      }

      const notification = event.notification;
      const rendered = renderRef.current(notification);
      const href = resolveNotificationHref(notification.data);
      const msg =
        typeof notification.data?.msg === 'string'
          ? notification.data.msg
          : null;
      const urgent = isUrgentNotification(notification.type, msg);
      const tone = notificationTone(
        notification.type,
        notification.category,
        msg,
      );
      appToast.notification({
        title: rendered.title,
        lines: rendered.lines,
        icon: notificationIcon(notification.type, notification.category),
        tone:
          tone === 'danger'
            ? 'error'
            : tone === 'warning'
              ? 'warning'
              : tone === 'success'
                ? 'success'
                : 'info',
        titleIcon: urgent ? AlertTriangle : undefined,
        onPress: href
          ? () => routerRef.current.push(href as never)
          : () => routerRef.current.push('/notifications'),
      });

      // Vazifa/buyurtma ro'yxatlari — jarayon real vaqtda ko'rinsin.
      void queryClient.invalidateQueries({
        queryKey: queryKeys.orders.tasksSummary,
      });
      void queryClient.invalidateQueries({ queryKey: ['orders', 'my-tasks'] });
      void queryClient.invalidateQueries({ queryKey: ['orders', 'work-queue'] });
    };

    const connect = () => {
      if (source) return;
      source = new EventSource(
        `${API_URL}/notifications/stream?token=${encodeURIComponent(token)}`,
        // Sarlavha o'rniga token URL'da: SSE so'rovi maxsus sarlavha
        // qo'ya olmaydi (backend ham shu sxemani kutadi).
        { pollingInterval: 0 },
      );
      source.addEventListener('message', (message) => {
        if (message.data) handleEvent(message.data);
      });
    };

    const disconnect = () => {
      source?.removeAllEventListeners();
      source?.close();
      source = null;
    };

    connect();

    const onAppStateChange = (state: AppStateStatus) => {
      if (state === 'active') {
        connect();
        void queryClient.refetchQueries({ type: 'active' });
      } else {
        disconnect();
      }
    };

    const subscription = AppState.addEventListener('change', onAppStateChange);

    return () => {
      subscription.remove();
      disconnect();
    };
  }, [token, queryClient]);
}
