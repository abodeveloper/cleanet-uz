import axios from 'axios';
import {
  announceCheckInRequired,
  CHECK_IN_REQUIRED_CODE,
  type CheckInBlockReason,
} from '@/modules/attendance/work-start-nudge';
import { useAuthStore } from '@/stores/auth-store';
import { translate } from '@/i18n/translate';
import type {
  SubscriptionAccessMode,
  SubscriptionState,
  SubscriptionSupportContacts,
} from '@/modules/subscription';

/**
 * Backend `code` si bor xato UI tiliga tarjima qilinadi (`aiErrors.<code>`);
 * kalit topilmasa backend matni (o'zbekcha) qoladi.
 */
function localizeByCode(code: unknown, fallback: string): string {
  if (typeof code === 'string' && code) {
    const key = `aiErrors.${code}`;
    const value = translate(key);
    if (value !== key) return value;
  }
  return fallback;
}

/** Backend `SubscriptionBlockedException` javob tanasi. */
type SubscriptionBlockedBody = {
  code: 'SUBSCRIPTION_BLOCKED';
  message: string;
  state: SubscriptionState;
  mode: SubscriptionAccessMode;
  expiresAt: string | null;
  contacts: SubscriptionSupportContacts;
};

const baseURL = import.meta.env.VITE_API_URL ?? '/api';

export const api = axios.create({
  baseURL,
  withCredentials: false,
});

api.interceptors.request.use((config) => {
  const requestUrl = String(config.url ?? '');
  const isPublicAuth =
    requestUrl.includes('/auth/login') ||
    requestUrl.includes('/auth/password-reset');
  const token = useAuthStore.getState().token;
  if (token && !isPublicAuth) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (error) => {
    if (!error.response) {
      return Promise.reject(
        new Error(
          "Server bilan bog'lanib bo'lmadi. Backend ishlayotganini tekshiring (cd backend && npm run start:dev)",
        ),
      );
    }

    const status = error.response.status as number;
    const requestUrl = String(error.config?.url ?? '');
    const isPublicAuth =
      requestUrl.includes('/auth/login') ||
      requestUrl.includes('/auth/password-reset');
    const skipLogoutOn401 =
      isPublicAuth || requestUrl.includes('/auth/password');
    const hasSession = Boolean(useAuthStore.getState().token);

    // Obuna tufayli to'xtatilgan yozuv so'rovi. Oddiy xatodan farqli — nima
    // bo'lganini va kimga murojaat qilishni ko'rsatuvchi oyna ochiladi.
    if (status === 402) {
      const data = error.response.data as SubscriptionBlockedBody | undefined;
      if (data?.code === 'SUBSCRIPTION_BLOCKED') {
        void import('@/stores/subscription-store').then((mod) => {
          mod.useSubscriptionBlockStore.getState().setBlock({
            message: data.message,
            state: data.state,
            mode: data.mode,
            expiresAt: data.expiresAt,
            contacts: data.contacts,
          });
        });
        // Banner ham darhol yangilansin (kesh eskirgan bo'lishi mumkin).
        void import('@/lib/query-client').then((mod) => {
          void mod.queryClient.invalidateQueries({
            queryKey: ['subscription', 'status'],
          });
        });
        return Promise.reject(new Error(data.message));
      }
    }

    // Davomat to'sig'i: kelgani belgilanmagan xodim ish boshlay olmaydi.
    // Xato toast'i o'rniga belgilash oynasi ochiladi (`AttendanceWorkNudge`).
    const body = error.response.data as
      | { code?: string; message?: string; reason?: CheckInBlockReason }
      | undefined;
    if (body?.code === CHECK_IN_REQUIRED_CODE) {
      announceCheckInRequired(body.reason ?? 'not_checked_in');
      return Promise.reject(
        Object.assign(new Error(body.message ?? ''), { code: CHECK_IN_REQUIRED_CODE }),
      );
    }

    if (hasSession && !skipLogoutOn401 && status === 401) {
      useAuthStore.getState().logout();
      if (!window.location.pathname.startsWith('/login')) {
        window.location.href = '/login';
      }
    }

    // `responseType: 'blob'` (masalan TTS speak): server xato matni Blob ichida
    // qoladi va `.message` o'qib bo'lmaydi — umumiy «So'rov bajarilmadi» chiqardi.
    // Blob'dan JSON o'qib haqiqiy sababni (masalan kvota) olamiz.
    const respData: unknown = error.response.data;
    if (respData instanceof Blob) {
      return respData.text().then((text: string) => {
        let msg = "So'rov bajarilmadi";
        let code: unknown;
        try {
          const parsed = JSON.parse(text) as {
            message?: unknown;
            code?: unknown;
          };
          code = parsed.code;
          const m = Array.isArray(parsed.message)
            ? parsed.message.join(', ')
            : parsed.message;
          if (typeof m === 'string' && m) msg = m;
        } catch {
          /* Javob JSON emas — umumiy xabar */
        }
        return Promise.reject(new Error(localizeByCode(code, msg)));
      });
    }

    const data = error.response.data as
      | { message?: unknown; code?: unknown }
      | undefined;
    const message = data?.message;
    const raw =
      typeof message === 'string'
        ? message
        : Array.isArray(message)
          ? (message as string[]).join(', ')
          : "So'rov bajarilmadi";
    // `status` — «topilmadi» bilan tarmoq xatosini ajratish kerak bo'lgan joylar uchun.
    return Promise.reject(
      // `apiCode` va `body` — matn tarjima qilingan, qaror esa kod bo'yicha.
      Object.assign(new Error(localizeByCode(data?.code, raw)), {
        status,
        apiCode: data?.code,
        body: data,
      }),
    );
  },
);
