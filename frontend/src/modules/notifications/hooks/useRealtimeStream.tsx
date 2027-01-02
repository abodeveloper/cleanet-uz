import { useEffect, useRef } from 'react';
import { useIncomingCallStore } from '@/modules/telephony-call/incoming-call-store';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { queryKeys } from '@/api';
import { useAuthStore } from '@/stores/auth-store';
import { translate } from '@/i18n/translate';
import { NotificationToast } from '@/components/notifications/NotificationToast';
import { authApi } from '@/modules/auth/api/auth.api';
import { orderRequestKeys } from '@/modules/order-requests/hooks/useOrderRequests';
import { lookingAt, ringOnce } from '../lead-signal';
import { leadSignalOf } from '../lead-signal-rules';
import { useRenderNotification } from '../lib/render-notification';
import {
  ASSISTANT_ASK_PROMPT_KEY,
  notificationAssistantAsk,
  resolveNotificationHref,
} from '../notification-href';
import { useAssistantUiStore } from '@/stores/assistant-ui-store';
import type {
  NotificationStreamEvent,
  OpsStreamTopic,
} from '../types/notification.types';

const baseURL = import.meta.env.VITE_API_URL ?? '/api';

/** Oyna qayta ochilganda profil shundan tez-tez so'ralmaydi. */
const PROFILE_REFRESH_MS = 60_000;
let profileRefreshedAt = 0;

/**
 * Profilni serverdan qayta o'qiydi. Mijoz uni token bilan birga O'Z
 * xotirasida saqlaydi, shuning uchun boshqa qurilmada o'zgargan rasm yoki
 * ism bu yerda keyingi kirishgacha eski turardi. Xato yutiladi: bu fon
 * yangilanishi, sessiya tugagan bo'lsa buni oddiy so'rovlar hal qiladi.
 */
function refreshProfile(): void {
  profileRefreshedAt = Date.now();
  authApi
    .me()
    .then((user) => {
      if (useAuthStore.getState().token) useAuthStore.getState().updateUser(user);
    })
    .catch(() => undefined);
}

/**
 * Operatsiya signali kelganda qaysi so'rovlar eskirgan deb belgilanadi.
 * Server signalda ma'lumot yubormaydi — faqat topic; ma'lumot baribir REST
 * orqali, o'z rol filtri bilan qayta yuklanadi.
 */
const OPS_QUERY_KEYS: Record<OpsStreamTopic, unknown[][]> = {
  workshop: [
    ['operations', 'workshop'],
    // Ofisning bo'lim sahifasi va menyudagi sonlar.
    ['orders', 'work-queue'],
    ['orders', 'item-works'],
    ['orders', 'tasks-summary'],
  ],
  logistics: [['operations', 'logistics']],
  queues: [
    ['orders', 'ops-counts'],
    ['orders', 'intake'],
    ['orders', 'intake-count'],
    ['orders', 'operator-ready'],
    ['orders', 'operator-ready-counts'],
    ['orders', 'my-attention'],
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
  const navigate = useNavigate();
  const token = useAuthStore((s) => s.token);
  // Toast'ni joriy tilda chizamiz. Ref orqali — til o'zgarganda SSE qayta ulanmaydi.
  const render = useRenderNotification();
  const renderRef = useRef(render);
  const navigateRef = useRef(navigate);
  useEffect(() => {
    renderRef.current = render;
  });
  useEffect(() => {
    navigateRef.current = navigate;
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

      // Qurilma chiqarildi — keyingi so'rovni kutmasdan login'ga.
      if (event.kind === 'session_revoked') {
        source.close();
        useAuthStore.getState().logout();
        navigateRef.current('/login');
        toast.info(translate('sessions.revokedHere'));
        return;
      }

      // Profil boshqa qurilmada o'zgardi (rasm, ism, telefon).
      if (event.kind === 'profile') {
        refreshProfile();
        return;
      }

      if (event.kind === 'call') {
        useIncomingCallStore.getState().push(event);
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

      // Kechish navbati va haydovchi «Kechishlar» tabi real vaqtda yangilansin.
      const waiverType = event.notification.type;
      // Kassalar: pul topshirildi/qabul qilindi/rad etildi — balans va
      // «Kassalar» badge'i darhol yangilansin (sahifa ochiq bo'lmasa ham).
      if (waiverType.startsWith('money_transfer_')) {
        void queryClient.invalidateQueries({ queryKey: ['money'] });
      }
      // Kassirning o'ziga pul so'rovi: ro'yxat, hisob va kassa balansi.
      if (waiverType.startsWith('self_payout_')) {
        void queryClient.invalidateQueries({ queryKey: ['payroll'] });
        void queryClient.invalidateQueries({ queryKey: ['money'] });
      }
      // Yozilgan pul: xodimda savol, rahbarda «olmadim» darhol ko'rinsin.
      if (['pay_given', 'pay_not_received', 'pay_receipt_decided'].includes(waiverType)) {
        void queryClient.invalidateQueries({ queryKey: ['payroll'] });
      }
      // Naqd topshirish: kassir, xodim va rahbar ro'yxati darhol yangilansin.
      if (waiverType.startsWith('cash_hand')) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.payments.pendingHandover });
        void queryClient.invalidateQueries({ queryKey: queryKeys.payments.myPendingHandover });
      }
      if (waiverType === 'waiver_requested') {
        queryClient.invalidateQueries({
          queryKey: queryKeys.payments.waiverRequestsCount,
        });
        queryClient.invalidateQueries({
          queryKey: queryKeys.payments.waiverRequests,
        });
      } else if (
        waiverType === 'waiver_approved' ||
        waiverType === 'waiver_rejected'
      ) {
        queryClient.invalidateQueries({
          queryKey: queryKeys.payments.myWaiversPending,
        });
        queryClient.invalidateQueries({
          queryKey: queryKeys.payments.myWaiversPendingCount,
        });
        queryClient.invalidateQueries({
          queryKey: queryKeys.payments.myWaiversHistory,
        });
        queryClient.invalidateQueries({
          queryKey: queryKeys.payments.myLiabilities,
        });
        queryClient.invalidateQueries({
          queryKey: queryKeys.payments.myLiabilitiesSummary,
        });
        queryClient.invalidateQueries({
          queryKey: ['payroll', 'me-penalties'],
        });
        queryClient.invalidateQueries({
          queryKey: queryKeys.payments.waiverRequestHistory,
        });
        queryClient.invalidateQueries({
          queryKey: queryKeys.payments.waiverRequestsCount,
        });
        queryClient.invalidateQueries({
          queryKey: queryKeys.payments.waiverRequests,
        });
      } else if (
        waiverType === 'payment_handover_confirmed' ||
        waiverType === 'payment_handover_rejected'
      ) {
        queryClient.invalidateQueries({
          queryKey: queryKeys.payments.pendingHandover,
        });
        queryClient.invalidateQueries({
          queryKey: queryKeys.payments.myPendingHandover,
        });
        if (waiverType === 'payment_handover_rejected') {
          queryClient.invalidateQueries({
            queryKey: ['payroll', 'me-penalties'],
          });
          queryClient.invalidateQueries({
            queryKey: ['payroll', 'me-account'],
          });
        }
      }

      const notification = event.notification;
      // Mijoz yozdi yoki muddat tugayapti: ro'yxat, menyu va yorliqdagi son shu
      // zahoti; ovoz va uzoqroq turadigan oynacha — ishni o'zi qiladigan odamga.
      const signal = leadSignalOf(notification.type, event.watch === true, notification.data);
      if (signal) {
        void queryClient.invalidateQueries({ queryKey: orderRequestKeys.all });
        if (event.quiet || lookingAt(notification.data?.url)) return;
        if (signal.ring) ringOnce(notification.id);
      }
      // «Umumiy» va yangilangan xabar jim: qo'ng'iroqchada turadi, oynacha chiqmaydi.
      if (event.quiet) return;
      const rendered = renderRef.current(notification);
      const href = resolveNotificationHref(notification.data);
      const ask = notificationAssistantAsk(notification.data);
      const open = ask
        ? () =>
            useAssistantUiStore
              .getState()
              .openChat(translate(ASSISTANT_ASK_PROMPT_KEY[ask]))
        : href
          ? () => navigateRef.current(href)
          : undefined;

      toast.custom(
        (id) => (
          <NotificationToast
            title={rendered.title}
            lines={rendered.lines}
            type={notification.type}
            category={notification.category}
            msg={
              typeof notification.data?.msg === 'string'
                ? notification.data.msg
                : null
            }
            onDismiss={() => toast.dismiss(id)}
            onOpen={open}
            actionLabel={
              signal?.ring && open ? translate(`operatorHome.todo.${signal.action}`) : undefined
            }
          />
        ),
        {
          duration: signal?.ring ? 15_000 : 5500,
          unstyled: true,
        },
      );

      // Vazifa/buyurtma ro'yxatlarini yangilaymiz — jarayon real vaqtda ko'rinadi.
      queryClient.invalidateQueries({ queryKey: queryKeys.orders.tasksSummary });
      queryClient.invalidateQueries({ queryKey: ['orders', 'my-tasks'] });
      queryClient.invalidateQueries({ queryKey: ['orders', 'work-queue'] });
    };

    return () => {
      source.close();
    };
  }, [token, queryClient]);

  // Zaxira yo'l: oqim uzilgan paytda o'zgargan profil (yoki korxona logotipi)
  // sahifa ochilganda va oynaga qaytilganda ushlab olinadi.
  useEffect(() => {
    if (!token) return;
    const onVisible = () => {
      if (
        document.visibilityState === 'visible' &&
        Date.now() - profileRefreshedAt > PROFILE_REFRESH_MS
      ) {
        refreshProfile();
      }
    };
    onVisible();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [token]);
}
