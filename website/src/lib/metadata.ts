import type { Metadata, Viewport } from 'next';
import { getDict } from '@/content';
import type { DirPage } from '@/content/dirs';
import { getHome } from '@/content/home';
import { HOME_OG_LOCALE, HOME_PATH, OG_LOCALE, SITE_URL, homeAlternates, homeAlternatesFor, homeHref, languageAlternates, localePath, type HomeLocale, type Locale } from './site';

export const viewport: Viewport = {
  themeColor: '#002a30',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

/** Bosh sahifa metadata'si — har til o'z sarlavhasi, kanonik va hreflang bilan. */
export const homeMetadata = (locale: Locale): Metadata => {
  const d = getDict(locale).meta;
  const url = `${SITE_URL}${localePath(locale)}`;
  return {
    metadataBase: new URL(SITE_URL),
    title: { absolute: d.title },
    description: d.description,
    keywords: d.keywords,
    applicationName: 'Cleanet',
    alternates: { canonical: url, languages: languageAlternates() },
    openGraph: {
      type: 'website',
      url,
      siteName: 'Cleanet',
      title: d.ogTitle,
      description: d.description,
      locale: OG_LOCALE[locale],
      alternateLocale: Object.values(OG_LOCALE).filter((l) => l !== OG_LOCALE[locale]),
    },
    twitter: { card: 'summary_large_image', title: d.ogTitle, description: d.description },
    robots: { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large' } },
    formatDetection: { telephone: false },
  };
};

/** Modul sahifasi — o'z sarlavhasi, kanonik va ikki tilli hreflang bilan. */
export const moduleMetadata = (locale: Locale, page: { slug: string; meta: { title: string; description: string } }): Metadata => {
  const path = `/imkoniyatlar/${page.slug}`;
  const url = `${SITE_URL}${localePath(locale, path)}`;
  return {
    title: { absolute: page.meta.title },
    description: page.meta.description,
    alternates: { canonical: url, languages: languageAlternates(path) },
    openGraph: { type: 'website', url, siteName: 'Cleanet', title: page.meta.title, description: page.meta.description, locale: OG_LOCALE[locale] },
    twitter: { card: 'summary_large_image', title: page.meta.title, description: page.meta.description },
  };
};

/** Yangi bosh sahifa (uch til) — sarlavha, kanonik va hreflang `uz` / `uz-Cyrl` / `ru`. */
export const homeMetadataV3 = (locale: HomeLocale): Metadata => {
  const d = getHome(locale).meta;
  const url = `${SITE_URL}${HOME_PATH[locale]}`;
  return {
    metadataBase: new URL(SITE_URL),
    title: { absolute: d.title },
    description: d.description,
    keywords: d.keywords,
    applicationName: 'Cleanet',
    alternates: { canonical: url, languages: homeAlternates() },
    openGraph: {
      type: 'website',
      url,
      siteName: 'Cleanet',
      title: d.ogTitle,
      description: d.description,
      locale: HOME_OG_LOCALE[locale],
    },
    twitter: { card: 'summary_large_image', title: d.ogTitle, description: d.description },
    robots: { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large' } },
    formatDetection: { telephone: false },
  };
};

/** Yo'nalish sahifasi va «Imkoniyatlar» ro'yxati — uch tilli hreflang bilan. */
export const dirMetadata = (locale: HomeLocale, path: string, meta: { title: string; description: string }): Metadata => {
  const url = `${SITE_URL}${homeHref(locale, path)}`;
  return {
    title: { absolute: meta.title },
    description: meta.description,
    alternates: { canonical: url, languages: homeAlternatesFor(path) },
    openGraph: { type: 'website', url, siteName: 'Cleanet', title: meta.title, description: meta.description, locale: HOME_OG_LOCALE[locale] },
    twitter: { card: 'summary_large_image', title: meta.title, description: meta.description },
  };
};

export const dirPageMetadata = (locale: HomeLocale, page: DirPage) => dirMetadata(locale, `/imkoniyatlar/${page.slug}`, page.meta);
