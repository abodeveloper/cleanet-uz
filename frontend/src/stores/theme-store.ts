import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ThemeMode = 'light' | 'dark' | 'system';

interface ThemeState {
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
}

export const useThemeStore = create<ThemeState>()(
  persist(
    (set) => ({
      theme: 'system',
      setTheme: (theme) => set({ theme }),
    }),
    // Kalit ataylab 'smartwash-' bo'lib qoladi: brend nomi o'zgargani bilan
    // uni almashtirish saqlangan holatni yo'qotadi (CLAUDE.md — «Brend nomi»).
    { name: 'smartwash-theme' },
  ),
);
