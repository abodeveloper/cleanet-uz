import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { ensureLocale, LOCALES } from '@/i18n/resources';
import type { Locale } from '@/i18n/types';

interface LocaleState {
  /** Lug'ati YUKLANGAN til — `t()` shunga tayanadi (`i18n/resources.ts`). */
  locale: Locale;
  /** Tilni yuklab, keyin almashtiradi; yuklanmasa eski til qoladi va xato otiladi. */
  setLocale: (locale: Locale) => Promise<void>;
}

/** Oxirgi tanlov yutadi: sekin kelgan oldingi til uni bosib ketmasin. */
let latest: Locale | null = null;

export const useLocaleStore = create<LocaleState>()(
  persist(
    (set) => ({
      locale: 'uz-Latn',
      setLocale: async (locale) => {
        latest = locale;
        await ensureLocale(locale);
        if (latest === locale) set({ locale });
      },
    }),
    { name: 'cleanet-locale' },
  ),
);

/** Birinchi chizishdan oldin: eslab qolingan til (noma'lum bo'lsa — lotin). */
export async function initLocale(): Promise<void> {
  const { locale } = useLocaleStore.getState();
  const known = LOCALES.includes(locale) ? locale : 'uz-Latn';
  await ensureLocale(known);
  if (known !== locale) useLocaleStore.setState({ locale: known });
}
