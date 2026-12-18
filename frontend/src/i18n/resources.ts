import type { Locale } from './types';
import type { TranslationSchema } from './locales/uz-latn';
import { loadChunk } from '@/lib/load-chunk';

/**
 * Til lug'atlari — har biri ALOHIDA bo'lak, faqat kerak bo'lgani yuklanadi.
 * To'rttasi birga asosiy faylning 40% i edi (gzip ~980 KB), xodim esa bittasini
 * o'qiydi.
 *
 * `t()` sinxron qoladi: `main.tsx` birinchi chizishdan OLDIN tanlangan tilni
 * kutadi, `setLocale` esa tilni faqat lug'ati kelgach almashtiradi. Ya'ni
 * do'kondagi `locale` doim yuklangan tilni ko'rsatadi. Boshqa tilda matn
 * chiqaradigan joy (chek, Kabinet) avval `ensureLocale` ni chaqiradi.
 */
const loaders: Record<Locale, () => Promise<TranslationSchema>> = {
  'uz-Latn': () => import('./locales/uz-latn').then((m) => m.uzLatn),
  'uz-New': async () => {
    const [latin, { toNewAlphabet }] = await Promise.all([
      ensureLocale('uz-Latn'),
      import('./new-alphabet'),
    ]);
    return toNewAlphabet(latin);
  },
  'uz-Cyrl': () => import('./locales/uz-cyrl').then((m) => m.uzCyrl),
  ru: () => import('./locales/ru').then((m) => m.ru),
  en: () => import('./locales/en').then((m) => m.en),
};

export const LOCALES = Object.keys(loaders) as Locale[];

/** Hozirgacha YUKLANGAN tillar — hammasi emas. Bitta til uchun `dictFor`. */
export const resources: Partial<Record<Locale, TranslationSchema>> = {};

const pending = new Map<Locale, Promise<TranslationSchema>>();
const listeners = new Set<() => void>();

/** Tilni yuklaydi; yuklangan bo'lsa darhol qaytadi. Xatodan keyin qayta urinsa bo'ladi. */
export function ensureLocale(locale: Locale): Promise<TranslationSchema> {
  const ready = resources[locale];
  if (ready) return Promise.resolve(ready);
  let job = pending.get(locale);
  if (!job) {
    job = loadChunk(loaders[locale]).then(
      (dict) => {
        resources[locale] = dict;
        listeners.forEach((notify) => notify());
        return dict;
      },
      (error: unknown) => {
        pending.delete(locale);
        throw error;
      },
    );
    pending.set(locale, job);
  }
  return job;
}

/**
 * Sinxron lug'at. So'ralgan til hali kelmagan bo'lsa — birinchi yuklangani
 * (ilova ochilgan til): matn boshqa tilda chiqqani xom kalit yoki xatodan yaxshi.
 */
export function dictFor(locale: Locale): TranslationSchema {
  const dict = resources[locale] ?? Object.values(resources)[0];
  if (!dict) throw new Error(`Til yuklanmagan: ${locale}`);
  return dict;
}

/** Yangi til kelganda xabar beradi (`useLocaleLoaded`). */
export function onLocaleLoaded(notify: () => void): () => void {
  listeners.add(notify);
  return () => listeners.delete(notify);
}
