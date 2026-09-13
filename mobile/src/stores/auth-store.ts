import {
  deleteSecureItem,
  getSecureItem,
  setSecureItem,
} from '~/lib/secure-storage';
import { create } from 'zustand';
import { queryClient } from '~/lib/query-client';

export type UserRole =
  | 'super_admin'
  | 'company_admin'
  | 'manager'
  | 'operator'
  | 'cashier'
  | 'driver'
  | 'on_site_washer'
  | 'washer'
  | 'packager';

export interface AuthUser {
  id: string;
  fullName: string;
  phone: string;
  role: UserRole;
  companyId: string;
  companyName: string | null;
  companyLogoUrl?: string | null;
  avatarUrl?: string | null;
  preferredLocale?: string | null;
  themeMode?: string | null;
  telegramLinked?: boolean;
  telegramUsername?: string | null;
}

const TOKEN_KEY = 'token';
const USER_KEY = 'user';

interface AuthState {
  token: string | null;
  user: AuthUser | null;
  hydrated: boolean;
  setAuth: (token: string, user: AuthUser) => Promise<void>;
  updateUser: (user: AuthUser) => Promise<void>;
  logout: () => Promise<void>;
  hydrate: () => Promise<void>;
}

/**
 * Token telefonda SecureStore'da (Keychain / Keystore) saqlanadi — oddiy
 * AsyncStorage shifrlanmagan, sessiya kaliti u yerga tushmasligi kerak
 * (`lib/secure-storage.ts` platformani hal qiladi).
 */
export const useAuthStore = create<AuthState>((set) => ({
  token: null,
  user: null,
  hydrated: false,

  setAuth: async (token, user) => {
    await setSecureItem(TOKEN_KEY, token);
    await setSecureItem(USER_KEY, JSON.stringify(user));
    set({ token, user });
  },

  updateUser: async (user) => {
    await setSecureItem(USER_KEY, JSON.stringify(user));
    set({ user });
  },

  logout: async () => {
    // Avval xotiradagi sessiya — ekran darhol login'ga o'tsin.
    // SecureStore sekin/xato bersa ham foydalanuvchi qolib ketmasin.
    set({ token: null, user: null });
    void queryClient.cancelQueries();
    queryClient.clear();
    await Promise.all([
      deleteSecureItem(TOKEN_KEY).catch(() => undefined),
      deleteSecureItem(USER_KEY).catch(() => undefined),
    ]);
  },

  hydrate: async () => {
    const [token, userRaw] = await Promise.all([
      getSecureItem(TOKEN_KEY),
      getSecureItem(USER_KEY),
    ]);

    let user: AuthUser | null = null;
    if (userRaw) {
      try {
        user = JSON.parse(userRaw) as AuthUser;
      } catch {
        user = null;
      }
    }

    set({ token, user, hydrated: true });
  },
}));

export function useCurrentUser(): AuthUser | null {
  return useAuthStore((s) => s.user);
}

export function useCurrentRole(): UserRole | undefined {
  return useAuthStore((s) => s.user?.role);
}
