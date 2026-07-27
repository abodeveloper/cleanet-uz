import axios from 'axios';
import { useAuthStore } from '@/stores/auth-store';

const baseURL = import.meta.env.VITE_API_URL ?? '/api';

export const api = axios.create({
  baseURL,
  withCredentials: false,
});

api.interceptors.request.use((config) => {
  const requestUrl = String(config.url ?? '');
  const isLoginRequest = requestUrl.includes('/auth/login');
  const token = useAuthStore.getState().token;
  if (token && !isLoginRequest) {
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
    const isLoginRequest = requestUrl.includes('/auth/login');
    const hasSession = Boolean(useAuthStore.getState().token);

    if (hasSession && !isLoginRequest && status === 401) {
      useAuthStore.getState().logout();
      if (!window.location.pathname.startsWith('/login')) {
        window.location.href = '/login';
      }
    }

    const message = error.response.data?.message ?? "So'rov bajarilmadi";
    return Promise.reject(
      new Error(Array.isArray(message) ? message.join(', ') : message),
    );
  },
);
