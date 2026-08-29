import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type ThemeMode = 'light' | 'dark' | 'system';

interface ThemeState {
  theme: ThemeMode;
  hydrated: boolean;
  setTheme: (theme: ThemeMode) => void;
}

/** Nomi web bilan bir xil — bitta hisob, bitta odat. */
export const useThemeStore = create<ThemeState>()(
  persist(
    (set) => ({
      theme: 'system',
      hydrated: false,
      setTheme: (theme) => set({ theme }),
    }),
    {
      name: 'smartwash-theme',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ theme: state.theme }),
      onRehydrateStorage: () => (state) => {
        state?.setTheme(state.theme);
        useThemeStore.setState({ hydrated: true });
      },
    },
  ),
);
