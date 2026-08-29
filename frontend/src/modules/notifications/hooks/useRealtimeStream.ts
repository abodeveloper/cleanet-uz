import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { queryKeys } from '@/api';
import { useAuthStore } from '@/stores/auth-store';
import { useRenderNotification } from '../lib/render-notification';
import type {
  NotificationStreamEvent,
  OpsStreamTopic,
} from '../types/notification.types';

const baseURL = import.meta.env.VITE_API_URL ?? '/api';

/**
 * Operatsiya signali kelganda qaysi so'rovlar eskirgan deb belgilanadi.
 * Server signalda ma'lumot yubormaydi — faqat topic; ma'lumot baribir REST
 * orqali, o'z rol filtri bilan qayta yuklanadi.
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
  ],
};

/**
 * Real vaqt oqimi (SSE) — bitta ulanish, ikki xil xabar:
 *
 *  - `notification` / `unread` — shaxsiy: o'qilmaganlar soni, ro'yxat, toast
 *    va vazifa ro'yxatlari;
 *  - `ops` — korxona bo'yicha: «Ish jarayoni» doskalari va navbatlari
 *    yangilanadi (admin/operator/qadoqlovchi). Doskalarning zaxira intervali
 *    saqlanadi — oqim uzilsa ular baribir tirik qoladi.
 */
export function useRealtimeStream() {
  const queryClient = useQueryClient();
  const token = useAuthStore((s) => s.token);
  // Toast'ni joriy tilda chizamiz. Ref orqali — til o'zgarganda SSE qayta ulanmaydi.
  const render = useRenderNotification();
  const renderRef = useRef(render);
  useEffect(() => {
    renderRef.current = render;
  });

  useEffect(() => {
    if (!token) return;

    const source = new EventSource(
      `${baseURL}/notifications/stream?token=${encodeURIComponent(token)}`,
    );

    source.onmessage = (message) => {
      let event: NotificationStreamEvent;
      try {
        event = JSON.parse(message.data) as NotificationStreamEvent;
      } catch {
        return;
      }

      if (event.kind === 'ops') {
        for (const key of OPS_QUERY_KEYS[event.topic] ?? []) {
          queryClient.invalidateQueries({ queryKey: key });
        }
        return;
      }

      if (event.kind === 'unread') {
        queryClient.setQueryData(queryKeys.notifications.unreadCount, event.unreadCount);
        return;
      }

      // kind === 'notification'
      queryClient.setQueryData(queryKeys.notifications.unreadCount, event.unreadCount);
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications.list });

      const rendered = renderRef.current(event.notification);
      toast(rendered.title, {
        description: rendered.body ?? undefined,
      });

      // Vazifa/buyurtma ro'yxatlarini yangilaymiz — jarayon real vaqtda ko'rinadi.
      queryClient.invalidateQueries({ queryKey: queryKeys.orders.tasksSummary });
      queryClient.invalidateQueries({ queryKey: ['orders', 'my-tasks'] });
      queryClient.invalidateQueries({ queryKey: ['orders', 'work-queue'] });
    };

    return () => {
      source.close();
    };
  }, [token, queryClient]);
}
