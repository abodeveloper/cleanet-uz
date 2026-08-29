import axios from 'axios';
import Constants from 'expo-constants';
import { translate } from '~/i18n';
import { queryClient } from '~/lib/query-client';
import { useAuthStore } from '~/stores/auth-store';
import { useSubscriptionBlockStore } from '~/stores/subscription-store';

/**
 * API manzili. Dev'da telefon `localhost` ni o'zi deb tushunadi, shuning uchun
 * Metro xosti (kompyuter IP) dan avtomatik yig'iladi — `.env` shart emas.
 */
function resolveBaseUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) return fromEnv;

  const hostUri =
    Constants.expoConfig?.hostUri ??
    (Constants.expoGoConfig as { debuggerHost?: string } | undefined)
      ?.debuggerHost;
  const host = hostUri?.split(':')[0];
  if (host) return `http://${host}:3000`;

  return 'http://127.0.0.1:3000';
}

export const API_URL = resolveBaseUrl();

export const api = axios.create({ baseURL: API_URL, timeout: 20_000 });

const PUBLIC_AUTH_PATHS = ['/auth/login', '/auth/password-reset'];

function isPublicAuth(url: string): boolean {
  return PUBLIC_AUTH_PATHS.some((path) => url.includes(path));
}

api.interceptors.request.use((config) => {
  const url = String(config.url ?? '');
  const token = useAuthStore.getState().token;
  if (token && !isPublicAuth(url)) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (error) => {
    if (!error.response) {
      return Promise.reject(new Error(translate('toast.error.network')));
    }

    const status = error.response.status as number;
    const url = String(error.config?.url ?? '');

    // Obuna tugagan — yozuv so'rovi to'xtatildi. Alohida oyna ochiladi.
    if (status === 402) {
      const data = error.response.data as
        | {
            code?: string;
            message?: string;
            state?: string;
            mode?: string;
            expiresAt?: string | null;
            contacts?: Record<string, string | null>;
          }
        | undefined;

      if (data?.code === 'SUBSCRIPTION_BLOCKED') {
        useSubscriptionBlockStore.getState().setBlock({
          message: data.message ?? '',
          state: data.state ?? 'expired',
          mode: data.mode ?? 'read_only',
          expiresAt: data.expiresAt ?? null,
          contacts: data.contacts ?? {},
        });
        void queryClient.invalidateQueries({
          queryKey: ['subscription', 'status'],
        });
        return Promise.reject(new Error(data.message ?? ''));
      }
    }

    const skipLogout = isPublicAuth(url) || url.includes('/auth/password');
    if (status === 401 && !skipLogout && useAuthStore.getState().token) {
      void useAuthStore.getState().logout();
    }

    const message = error.response.data?.message;
    const text = Array.isArray(message) ? message.join(', ') : message;
    return Promise.reject(new Error(text || translate('toast.error.generic')));
  },
);

/** Backend static fayllari (rasm, audio) uchun to'liq URL. */
export function mediaUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  return `${API_URL}${path.startsWith('/') ? path : `/${path}`}`;
}
