import Link from 'next/link';
import { getDict } from '@/content';
import { MODULES } from '@/content/modules';
import { SITE_URL, localePath, type Locale } from '@/lib/site';
import { Footer } from '../Footer';
import { Header } from '../Header';
import { Motion } from '../Motion';
import { ProductFrame } from './ProductFrame';
import { SmoothScroll } from './SmoothScroll';

const T = {
  uz: { title: 'Cleanet imkoniyatlari', lead: "Gilam yuvish sexining har bir bo'limi uchun — murojaatdan topshirishgacha. Har sahifada tizimning haqiqiy ekranlari.", home: 'Bosh sahifa', more: 'Batafsil' },
  ru: { title: 'Возможности Cleanet', lead: 'Для каждого участка цеха химчистки ковров — от заявки до выдачи. На каждой странице — реальные экраны системы.', home: 'Главная', more: 'Подробнее' },
};

export function ModulesIndex({ locale }: { locale: Locale }) {
  const dict = getDict(locale);
  const t = T[locale];
  const pages = MODULES.map((m) => m[locale]);
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: pages.map((p, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: p.crumb,
      url: `${SITE_URL}${localePath(locale, `/imkoniyatlar/${p.slug}`)}`,
    })),
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      <Header dict={dict} locale={locale} />
      <main>
        <section className="mp-hero" style={{ paddingBottom: 90 }}>
          <div className="h2-glow" aria-hidden="true"><span className="g1" /><span className="g2" /></div>
          <div className="in mp-copy">
            <nav className="crumbs" aria-label="breadcrumb"><Link href={localePath(locale)}>{t.home}</Link> <span>/</span> <b>{dict.nav.features}</b></nav>
            <h1>{t.title}</h1>
            <p className="sub">{t.lead}</p>
          </div>
        </section>
        <section className="mi-list">
          <div className="in mi-grid">
            {pages.map((p) => (
              <Link className="mi-card reveal" href={localePath(locale, `/imkoniyatlar/${p.slug}`)} key={p.slug}>
                <ProductFrame screen={p.screen} locale={locale} alt={p.screenAlt} />
                <div className="mi-body">
                  <h2>{p.crumb}</h2>
                  <p>{p.title}</p>
                  <span>{t.more} →</span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      </main>
      <Footer dict={dict} locale={locale} />
      <Motion />
      <SmoothScroll />
    </>
  );
}
