import axios from 'axios';
import * as SecureStore from 'expo-secure-store';
import { useAuthStore } from '../stores/auth-store';

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://127.0.0.1:3000';

export const api = axios.create({ baseURL: API_URL });

export async function getToken() {
  return SecureStore.getItemAsync('token');
}

api.interceptors.request.use(async (config) => {
  const token = await getToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const status = error.response?.status as number | undefined;
    const requestUrl = String(error.config?.url ?? '');
    const token = await getToken();

    if (
      token &&
      !requestUrl.includes('/auth/login') &&
      (status === 401 || status === 403)
    ) {
      await useAuthStore.getState().logout();
    }

    return Promise.reject(error);
  },
);

export function mediaUrl(path: string | null) {
  if (!path) return null;
  if (path.startsWith('http')) return path;
  return `${API_URL}${path}`;
}
