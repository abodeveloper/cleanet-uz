import { create } from 'zustand';
import * as SecureStore from 'expo-secure-store';

export type UserRole =
  | 'driver'
  | 'washer'
  | 'packager'
  | 'operator'
  | 'cashier'
  | 'company_admin';

export interface AuthUser {
  id: string;
  fullName: string;
  phone: string;
  role: UserRole;
  companyId: string;
  companyName: string | null;
}

interface AuthState {
  token: string | null;
  user: AuthUser | null;
  hydrated: boolean;
  setAuth: (token: string, user: AuthUser) => Promise<void>;
  logout: () => Promise<void>;
  hydrate: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  token: null,
  user: null,
  hydrated: false,
  setAuth: async (token, user) => {
    await SecureStore.setItemAsync('token', token);
    await SecureStore.setItemAsync('user', JSON.stringify(user));
    set({ token, user });
  },
  logout: async () => {
    await SecureStore.deleteItemAsync('token');
    await SecureStore.deleteItemAsync('user');
    set({ token: null, user: null });
  },
  hydrate: async () => {
    const token = await SecureStore.getItemAsync('token');
    const userRaw = await SecureStore.getItemAsync('user');
    set({
      token,
      user: userRaw ? (JSON.parse(userRaw) as AuthUser) : null,
      hydrated: true,
    });
  },
}));
