import { useEffect, useSyncExternalStore } from 'react';
import { ensureLocale, onLocaleLoaded, resources } from './resources';
import type { Locale } from './types';

/**
 * Interfeys tilidan BOSHQA til kerak joy uchun (chek tili, Kabinet): tilni
 * yuklaydi va kelgach qayta chizadi. Yuklanmasa `false` qoladi — `dictFor`
 * ochiq tilda matn beradi.
 */
export function useLocaleLoaded(locale: Locale): boolean {
  const loaded = useSyncExternalStore(onLocaleLoaded, () => resources[locale] !== undefined);
  useEffect(() => {
    if (!loaded) ensureLocale(locale).catch(() => undefined);
  }, [locale, loaded]);
  return loaded;
}
