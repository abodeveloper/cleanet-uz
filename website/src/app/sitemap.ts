import type { MetadataRoute } from 'next';
import { moduleSlugs } from '@/content/modules';
import { SITE_URL, languageAlternates, localePath } from '@/lib/site';

/** Har sahifa ikki tilda, `hreflang` juftligi bilan. Yangi sahifa — `PAGES` ga. */
const PAGES = ['/', '/imkoniyatlar', ...moduleSlugs().map((s) => `/imkoniyatlar/${s}`)];

export default function sitemap(): MetadataRoute.Sitemap {
  return PAGES.flatMap((path) =>
    (['uz', 'ru'] as const).map((locale) => ({
      url: `${SITE_URL}${localePath(locale, path)}`,
      lastModified: new Date(),
      changeFrequency: 'weekly' as const,
      priority: path === '/' ? 1 : 0.7,
      alternates: { languages: languageAlternates(path) },
    })),
  );
}
