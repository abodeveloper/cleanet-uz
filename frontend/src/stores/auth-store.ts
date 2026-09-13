import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { queryClient } from '@/lib/query-client';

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
  companyLogoUrl: string | null;
  avatarUrl: string | null;
  preferredLocale?: string | null;
  themeMode?: string | null;
  telegramLinked?: boolean;
  telegramUsername?: string | null;
}

interface AuthState {
  token: string | null;
  user: AuthUser | null;
  setAuth: (token: string, user: AuthUser) => void;
  updateUser: (user: AuthUser) => void;
  setToken: (token: string) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      user: null,
      setAuth: (token, user) => set({ token, user }),
      updateUser: (user) => set({ user }),
      setToken: (token) => set({ token }),
      logout: () => {
        void queryClient.cancelQueries();
        queryClient.clear();
        void import('@/stores/assistant-ui-store').then((mod) => {
          mod.useAssistantUiStore.getState().clearAll();
        });
        set({ token: null, user: null });
      },
    }),
    // Kalit ataylab 'smartwash-' bo'lib qoladi: brend nomi o'zgargani bilan
    // uni almashtirish saqlangan holatni yo'qotadi (CLAUDE.md — «Brend nomi»).
    { name: 'smartwash-auth' },
  ),
);
