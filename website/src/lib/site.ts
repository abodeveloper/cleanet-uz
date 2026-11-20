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

/**
 * Bosh sahifa uch tilda: o'zbekcha lotin (`/`), o'zbekcha kirill (`/oz`),
 * ruscha (`/ru`). Modul sahifalari hozircha lotin va ruschada.
 */
export const HOME_LOCALES = ['uz', 'oz', 'ru'] as const;
export type HomeLocale = (typeof HOME_LOCALES)[number];

export const HOME_PATH: Record<HomeLocale, string> = { uz: '/', oz: '/oz', ru: '/ru' };
export const HOME_LANG: Record<HomeLocale, string> = { uz: 'uz', oz: 'uz-Cyrl', ru: 'ru' };
export const HOME_OG_LOCALE: Record<HomeLocale, string> = { uz: 'uz_UZ', oz: 'uz_UZ', ru: 'ru_RU' };

/** Uch tilli sahifa manzili: `homeHref('oz', '/imkoniyatlar/sex')` → `/oz/imkoniyatlar/sex`. */
export const homeHref = (locale: HomeLocale, path = '/') => {
  const base = HOME_PATH[locale] === '/' ? '' : HOME_PATH[locale];
  return path === '/' ? HOME_PATH[locale] : `${base}${path}`;
};

/** Sahifaning uch tildagi manzillari (hreflang uchun). */
export const homeAlternatesFor = (path: string) => ({
  uz: `${SITE_URL}${homeHref('uz', path)}`,
  'uz-Cyrl': `${SITE_URL}${homeHref('oz', path)}`,
  ru: `${SITE_URL}${homeHref('ru', path)}`,
  'x-default': `${SITE_URL}${homeHref('uz', path)}`,
});

export const homeAlternates = () => ({
  uz: `${SITE_URL}/`,
  'uz-Cyrl': `${SITE_URL}/oz`,
  ru: `${SITE_URL}/ru`,
  'x-default': `${SITE_URL}/`,
});
