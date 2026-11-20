import Link from 'next/link';
import { getDict } from '@/content';
import type { ModulePage } from '@/content/modules';
import { SITE_URL, localePath, type Locale } from '@/lib/site';
import { Footer } from '../Footer';
import { Header } from '../Header';
import { Motion } from '../Motion';
import { FeatureStory } from './FeatureStory';
import { ProductFrame } from './ProductFrame';
import { SmoothScroll } from './SmoothScroll';
import { TiltFrame } from './TiltFrame';

const LABELS = {
  uz: { home: 'Bosh sahifa', features: 'Imkoniyatlar', before: 'Hozir', after: 'Cleanet bilan', what: 'Nimalar qila oladi', faq: "Ko'p so'raladigan savollar", cta: "Sexingizda qanday ishlashini ko'ring", ctaText: "Demo ko'rsatuvda tizimni sizning ish tartibingiz bo'yicha ochib beramiz.", demo: "Demo so'rash", more: 'Yana ekranlar' },
  ru: { home: 'Главная', features: 'Возможности', before: 'Сейчас', after: 'С Cleanet', what: 'Что умеет', faq: 'Частые вопросы', cta: 'Посмотрите, как это работает в вашем цехе', ctaText: 'На демо откроем систему под ваш порядок работы.', demo: 'Запросить демо', more: 'Ещё экраны' },
};

export function ModulePageView({ page, locale }: { page: ModulePage; locale: Locale }) {
  const dict = getDict(locale);
  const t = LABELS[locale];
  const home = localePath(locale);
  const url = `${SITE_URL}${localePath(locale, `/imkoniyatlar/${page.slug}`)}`;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: t.home, item: `${SITE_URL}${home}` },
          { '@type': 'ListItem', position: 2, name: page.crumb, item: url },
        ],
      },
      {
        '@type': 'FAQPage',
        inLanguage: locale,
        mainEntity: page.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
      },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      <Header dict={dict} locale={locale} />
      <main>
        <section className="mp-hero">
          <div className="h2-glow" aria-hidden="true"><span className="g1" /><span className="g2" /></div>
          <div className="in mp-copy">
            <nav className="crumbs" aria-label="breadcrumb">
              <Link href={home}>{t.home}</Link> <span>/</span> <Link href={localePath(locale, '/imkoniyatlar')}>{t.features}</Link> <span>/</span> <b>{page.crumb}</b>
            </nav>
            <h1>{page.title}</h1>
            <p className="sub">{page.lead}</p>
            <div className="ctas">
              <Link className="btn btn-primary" href={`${home === '/' ? '' : home}/#demo`}>{t.demo} →</Link>
            </div>
          </div>
          <div className="h2-scene">
            <TiltFrame>
              <ProductFrame screen={page.screen} locale={locale} alt={page.screenAlt} priority />
            </TiltFrame>
          </div>
        </section>

        <section className="mp-problems">
          <div className="in">
            <div className="mp-pb-grid">
              {page.problems.map((p) => (
                <div className="mp-pb reveal" key={p.before}>
                  <small>{t.before}</small>
                  <p className="was">{p.before}</p>
                  <small className="now">{t.after}</small>
                  <p className="is">{p.after}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {page.story && <FeatureStory story={page.story} locale={locale} />}

        <section className="mp-features">
          <div className="in">
            <div className="eyebrow">{page.crumb}</div>
            <h2>{t.what}</h2>
            <div className="mp-feat-grid">
              {page.features.map((f) => (
                <div className="mp-feat reveal" key={f.title}>
                  <h3>{f.title}</h3>
                  <p>{f.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {page.gallery && (
          <section className="mp-gallery">
            <div className="in">
              <h2>{t.more}</h2>
              <div className="mp-gal-grid">
                {page.gallery.map((g) => (
                  <figure className="reveal" key={g.title}>
                    <ProductFrame screen={g.screen} locale={locale} alt={g.title} />
                    <figcaption><b>{g.title}</b> {g.text}</figcaption>
                  </figure>
                ))}
              </div>
            </div>
          </section>
        )}

        <section className="light band" style={{ paddingTop: 40 }}>
          <div className="in">
            <h2>{t.faq}</h2>
            <div className="faq">
              {page.faq.map((f, i) => (
                <details key={f.q} open={i === 0}>
                  <summary>{f.q}</summary>
                  <p>{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="final">
          <div className="glow" />
          <div className="in" style={{ display: 'block', textAlign: 'center' }}>
            <h2>{t.cta}</h2>
            <p style={{ marginInline: 'auto' }}>{t.ctaText}</p>
            <Link className="btn btn-primary" href={`${home === '/' ? '' : home}/#demo`} style={{ marginTop: 28 }}>{t.demo} →</Link>
          </div>
        </section>
      </main>
      <Footer dict={dict} locale={locale} />
      <Motion />
      <SmoothScroll />
    </>
  );
}
