import type { Dict } from '@/content';
import { SITE_URL, localePath, type Locale } from '@/lib/site';

/**
 * Qidiruv tizimlari uchun tuzilgan ma'lumot (schema.org). Narx yozilmagan:
 * tarif har korxonaga alohida, soxta raqam qo'yish xato bo'lardi.
 */
export function JsonLd({ dict, locale }: { dict: Dict; locale: Locale }) {
  const url = `${SITE_URL}${localePath(locale)}`;
  const graph = [
    {
      '@type': 'Organization',
      '@id': `${SITE_URL}/#org`,
      name: 'Cleanet',
      url: SITE_URL,
      logo: `${SITE_URL}/apple-icon.png`,
      slogan: dict.footer.tagline,
    },
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#site`,
      url: SITE_URL,
      name: 'Cleanet',
      inLanguage: ['uz', 'ru'],
      publisher: { '@id': `${SITE_URL}/#org` },
    },
    {
      '@type': 'SoftwareApplication',
      '@id': `${SITE_URL}/#app`,
      name: 'Cleanet',
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Web',
      description: dict.meta.description,
      url,
      inLanguage: locale,
      publisher: { '@id': `${SITE_URL}/#org` },
      featureList: dict.modules.items.map((m) => m.title),
    },
    {
      '@type': 'FAQPage',
      '@id': `${url}#faq`,
      inLanguage: locale,
      mainEntity: dict.faq.items.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a },
      })),
    },
  ];
  const json = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}
