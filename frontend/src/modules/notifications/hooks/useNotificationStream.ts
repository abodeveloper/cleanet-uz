import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { queryKeys } from '@/api';
import { useAuthStore } from '@/stores/auth-store';
import { useRenderNotification } from '../lib/render-notification';
import type { NotificationStreamEvent } from '../types/notification.types';

const baseURL = import.meta.env.VITE_API_URL ?? '/api';

// Real vaqt bildirishnoma oqimi (SSE). Yangi xabar kelganda:
//  - o'qilmaganlar sonini yangilaydi,
//  - ro'yxatni (dropdown) yangilaydi,
//  - toast ko'rsatadi,
//  - vazifa ro'yxatlarini (/tasks) yangilaydi — xodim yangilamasdan ko'radi.
export function useNotificationStream() {
  const queryClient = useQueryClient();
  const token = useAuthStore((s) => s.token);
  // Toast'ni joriy tilda chizamiz. Ref orqali — til o'zgarganda SSE qayta ulanmaydi.
  const render = useRenderNotification();
  const renderRef = useRef(render);
  renderRef.current = render;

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
