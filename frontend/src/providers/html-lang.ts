import { useLocaleStore } from '@/stores/locale-store';
import type { Locale } from '@/i18n/types';

const HTML_LANG: Record<Locale, string> = {
  'uz-Latn': 'uz',
  'uz-New': 'uz-Latn',
  'uz-Cyrl': 'uz-Cyrl',
  ru: 'ru',
  en: 'en',
};

/** `<html lang>` ni tanlangan tilga moslaydi (skrinreader va brauzer uchun). */
export function applyHtmlLang(locale: Locale) {
  document.documentElement.lang = HTML_LANG[locale];
}

/** Ilova ko'tarilishida — saqlangan tildan darhol qo'yiladi. */
export function initLocaleFromStorage() {
  applyHtmlLang(useLocaleStore.getState().locale);
}
