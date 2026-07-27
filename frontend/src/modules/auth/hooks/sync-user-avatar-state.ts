import { useAuthStore, type AuthUser } from '@/stores/auth-store';

export function syncUserAvatarState(accessToken: string, user: AuthUser) {
  useAuthStore.getState().setAuth(accessToken, user);
}
