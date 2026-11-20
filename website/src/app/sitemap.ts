import type { MetadataRoute } from 'next';
import { dirSlugs } from '@/content/dirs';
import { HOME_PATH, SITE_URL, homeAlternatesFor, homeHref, type HomeLocale } from '@/lib/site';

/** Har sahifa uch tilda (lotin, kirill, rus), `hreflang` bilan. Yangi sahifa — `PAGES` ga. */
const PAGES = ['/', '/imkoniyatlar', ...dirSlugs().map((s) => `/imkoniyatlar/${s}`)];
const LOCALES = Object.keys(HOME_PATH) as HomeLocale[];

export default function sitemap(): MetadataRoute.Sitemap {
  return PAGES.flatMap((path) =>
    LOCALES.map((locale) => ({
      url: `${SITE_URL}${homeHref(locale, path)}`,
      lastModified: new Date(),
      changeFrequency: 'weekly' as const,
      priority: path === '/' ? 1 : 0.7,
      alternates: { languages: homeAlternatesFor(path) },
    })),
  );
}
