import type { MetadataRoute } from 'next';
import { moduleSlugs } from '@/content/modules';
import { SITE_URL, homeAlternates, languageAlternates, localePath } from '@/lib/site';

/** Har sahifa ikki tilda, `hreflang` juftligi bilan. Yangi sahifa — `PAGES` ga. */
const PAGES = ['/imkoniyatlar', ...moduleSlugs().map((s) => `/imkoniyatlar/${s}`)];

export default function sitemap(): MetadataRoute.Sitemap {
  const home = (['/', '/oz', '/ru'] as const).map((path) => ({
    url: `${SITE_URL}${path}`,
    lastModified: new Date(),
    changeFrequency: 'weekly' as const,
    priority: 1,
    alternates: { languages: homeAlternates() },
  }));
  return [...home, ...PAGES.flatMap((path) =>
    (['uz', 'ru'] as const).map((locale) => ({
      url: `${SITE_URL}${localePath(locale, path)}`,
      lastModified: new Date(),
      changeFrequency: 'weekly' as const,
      priority: 0.7,
      alternates: { languages: languageAlternates(path) },
    })),
  )];
}
