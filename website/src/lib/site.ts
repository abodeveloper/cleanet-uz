/**
 * Saytning umumiy sozlamalari. Manzil muhitdan keladi — test serverida
 * `SITE_URL=https://staging.cleanet.uz` qo'yilsa kanonik havolalar va
 * sitemap o'sha domenni ko'rsatadi.
 */
export const SITE_URL = (process.env.SITE_URL ?? 'https://cleanet.uz').replace(/\/$/, '');

/** Xodimlar ilovasi (kirish tugmasi shu yerga olib boradi). */
export const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'https://app.cleanet.uz';

export const LOCALES = ['uz', 'ru'] as const;
export type Locale = (typeof LOCALES)[number];

/** O'zbekcha — ildizda (`/`), ruscha — `/ru`. */
export const localePath = (locale: Locale, path = '/'): string => {
  const clean = path === '/' ? '' : path;
  return locale === 'uz' ? clean || '/' : `/ru${clean}`;
};

export const OG_LOCALE: Record<Locale, string> = { uz: 'uz_UZ', ru: 'ru_RU' };

/** `hreflang` uchun til xaritasi (Next `alternates.languages`). */
export const languageAlternates = (path = '/') => ({
  uz: `${SITE_URL}${localePath('uz', path)}`,
  ru: `${SITE_URL}${localePath('ru', path)}`,
  'x-default': `${SITE_URL}${localePath('uz', path)}`,
});
