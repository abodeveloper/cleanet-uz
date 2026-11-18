import { useEffect, useRef } from 'react';
import { useAuthStore } from '@/stores/auth-store';
import { useLocaleStore } from '@/stores/locale-store';
import { useThemeStore, type ThemeMode } from '@/stores/theme-store';
import type { Locale } from '@/i18n/types';

const LOCALES: Locale[] = ['uz-Latn', 'uz-New', 'uz-Cyrl', 'ru', 'en'];
const THEMES: ThemeMode[] = ['light', 'dark', 'system'];

/**
 * Foydalanuvchi tizimga kirganda uning akkauntdagi til/mavzu sozlamasini qo'llaydi.
 * Shu tufayli sozlama akkauntga ergashadi (boshqa qurilma/brauzerda ham, bir
 * kompyuterda turli foydalanuvchilar o'ziniki). Har bir foydalanuvchi uchun bir marta.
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
