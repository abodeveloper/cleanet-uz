import { useEffect, useRef } from 'react';
import { useLocaleStore } from '~/i18n/locale-store';
import type { Locale } from '~/i18n/types';
import { useAuthStore } from '~/stores/auth-store';
import { useThemeStore, type ThemeMode } from '~/theme/theme-store';

const LOCALES: Locale[] = ['uz-Latn', 'uz-Cyrl', 'ru', 'en'];
const THEMES: ThemeMode[] = ['light', 'dark', 'system'];

/**
 * Kirgan foydalanuvchining hisobidagi til/mavzu sozlamasini qo'llaydi.
 *
 * Bittа telefonda smena almashadi: oldingi xodim rus tiliga o'tkazgan
 * bo'lsa, keyingisi o'z tilida ochilishi kerak. Web'dagi `PreferenceSync`
 * bilan bir xil — har foydalanuvchi uchun bir marta.
 */
export function PreferenceSync() {
  const userId = useAuthStore((s) => s.user?.id);
  const preferredLocale = useAuthStore((s) => s.user?.preferredLocale);
  const themeMode = useAuthStore((s) => s.user?.themeMode);
  const setLocale = useLocaleStore((s) => s.setLocale);
  const setTheme = useThemeStore((s) => s.setTheme);
  const appliedFor = useRef<string | null>(null);

  useEffect(() => {
    if (!userId || appliedFor.current === userId) return;
    appliedFor.current = userId;

    if (preferredLocale && LOCALES.includes(preferredLocale as Locale)) {
      setLocale(preferredLocale as Locale);
    }
    if (themeMode && THEMES.includes(themeMode as ThemeMode)) {
      setTheme(themeMode as ThemeMode);
    }
  }, [userId, preferredLocale, themeMode, setLocale, setTheme]);

  return null;
}
