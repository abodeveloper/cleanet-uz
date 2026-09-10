import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Locale } from '@/i18n/types';

interface LocaleState {
  locale: Locale;
  setLocale: (locale: Locale) => void;
}

export const useLocaleStore = create<LocaleState>()(
  persist(
    (set) => ({
      locale: 'uz-Latn',
      setLocale: (locale) => set({ locale }),
    }),
    // Kalit ataylab 'smartwash-' bo'lib qoladi: brend nomi o'zgargani bilan
    // uni almashtirish saqlangan holatni yo'qotadi (CLAUDE.md — «Brend nomi»).
    { name: 'smartwash-locale' },
  ),
);
