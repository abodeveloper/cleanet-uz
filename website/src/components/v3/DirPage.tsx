import Link from 'next/link';
import { dirPages, type DirPage } from '@/content/dirs';
import { getHome } from '@/content/home';
import { cyrillize } from '@/lib/cyrillic';
import { HOME_LANG, SITE_URL, homeHref, type HomeLocale } from '@/lib/site';
import { DemoSection, SiteFooter, SiteHeader } from './Chrome';
import { aiMock, platformMock } from './Home';
import { Reveal } from './Reveal';
import '@/styles/home.css';

const UZ = {
  home: 'Bosh sahifa',
  all: 'Imkoniyatlar',
  allTitle: 'Cleanet imkoniyatlari',
  allLead: "AI va tizimning hamma yo'nalishi — har biri o'z sahifasida.",
  ai: 'AI',
  platform: 'Platforma',
  demo: "Demo ko'rish",
  before: 'Oldin',
  after: 'Cleanet bilan',
  problemsTitle: "Nima o'zgaradi",
  features: 'Imkoniyatlar',
  featuresTitle: 'Bu yerda nima bor',
  faq: 'Savollar',
  others: "Boshqa yo'nalishlar",
};
const RU: typeof UZ = {
  home: 'Главная',
  all: 'Возможности',
  allTitle: 'Возможности Cleanet',
  allLead: 'AI и все направления системы — у каждого своя страница.',
  ai: 'AI',
  platform: 'Платформа',
  demo: 'Смотреть демо',
  before: 'Раньше',
  after: 'С Cleanet',
  problemsTitle: 'Что меняется',
  features: 'Возможности',
  featuresTitle: 'Что здесь есть',
  faq: 'Вопросы',
  others: 'Другие направления',
};
const LABELS: Record<HomeLocale, typeof UZ> = { uz: UZ, oz: cyrillize(UZ), ru: RU };

function Crumbs({ locale, here }: { locale: HomeLocale; here?: string }) {
  const t = LABELS[locale];
  return (
    <nav className="k-crumbs" aria-label="breadcrumb">
      <Link href={homeHref(locale)}>{t.home}</Link>
      <span>/</span>
      {here ? <Link href={homeHref(locale, '/imkoniyatlar')}>{t.all}</Link> : <b>{t.all}</b>}
      {here && <><span>/</span><b>{here}</b></>}
    </nav>
  );
}

function DirCard({ p, locale }: { p: DirPage; locale: HomeLocale }) {
  return (
    <Link className={`k-card k-dir-card${p.ai ? ' ai' : ''}`} href={homeHref(locale, `/imkoniyatlar/${p.slug}`)}>
      <span className={p.ai ? 'k-ai-tag' : 'k-eyebrow'}>{p.block.tag}</span>
      <b>{p.block.title}</b>
      <span className="k-dir-arrow" aria-hidden="true">→</span>
    </Link>
  );
}

export function DirPageView({ page, locale }: { page: DirPage; locale: HomeLocale }) {
  const c = getHome(locale);
  const t = LABELS[locale];
  const b = page.block;
  const path = `/imkoniyatlar/${page.slug}`;
  const url = `${SITE_URL}${homeHref(locale, path)}`;
  const others = dirPages(locale).filter((p) => p.slug !== page.slug);
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: t.home, item: `${SITE_URL}${homeHref(locale)}` },
          { '@type': 'ListItem', position: 2, name: t.all, item: `${SITE_URL}${homeHref(locale, '/imkoniyatlar')}` },
          { '@type': 'ListItem', position: 3, name: b.tag, item: url },
        ],
      },
      {
        '@type': 'FAQPage',
        '@id': `${url}#faq`,
        inLanguage: HOME_LANG[locale],
        mainEntity: page.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
      },
    ],
  };

  return (
    <div className="v3">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      <SiteHeader c={c} locale={locale} path={path} />
      <main id="main">
        <section className={`k-dir-hero${page.ai ? ' k-dark' : ''}`}>
          <div className="k-wrap">
            <Crumbs locale={locale} here={b.tag} />
            <div className="k-row">
              <div className="k-col-t">
                {page.ai ? <span className="k-ai-tag">{b.tag}</span> : <span className="k-eyebrow">{b.tag}</span>}
                <h1 className="k-dir-h1">{b.title}</h1>
                <p className="k-lead">{b.text}</p>
                <ul className="k-list">{b.points.map((x) => <li key={x}>{x}</li>)}</ul>
                <div><a className="k-btn k-btn-p k-btn-lg" href="#demo">{t.demo}</a></div>
              </div>
              <div className="k-col-m">{page.ai ? aiMock(b.id, c) : platformMock(b.id, c)}</div>
            </div>
          </div>
        </section>

        {page.problems.length > 0 && (
          <section className="k-sec k-alt">
            <div className="k-wrap">
              <div className="k-head reveal"><span className="k-eyebrow">{t.before} → {t.after}</span><h2 className="k-h2 k-h2-sm">{t.problemsTitle}</h2></div>
              <div className="k-grid3 k-probs">
                {page.problems.map((p) => (
                  <div className="k-card k-prob-card reveal" key={p.before}>
                    <span className="k-tiny">{t.before}</span>
                    <p className="k-prob-old">{p.before}</p>
                    <span className="k-tiny k-prob-new-l">{t.after}</span>
                    <p className="k-prob-new">{p.after}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        <section className="k-sec">
          <div className="k-wrap">
            <div className="k-head reveal"><span className="k-eyebrow">{t.features}</span><h2 className="k-h2 k-h2-sm">{t.featuresTitle}</h2></div>
            <div className="k-feat-grid">
              {page.features.map((f) => (
                <div className="k-card k-feat-card reveal" key={f.title}><b>{f.title}</b><p>{f.text}</p></div>
              ))}
            </div>
            {b.ai && <div className="k-ai-line k-dir-ai reveal"><b>{c.platform.aiLabel}</b><span>{b.ai}</span></div>}
          </div>
        </section>

        {page.faq.length > 0 && (
          <section className="k-sec k-alt">
            <div className="k-wrap k-dir-faq">
              <div className="k-head reveal"><span className="k-eyebrow">{t.faq}</span><h2 className="k-h2 k-h2-sm">{c.faq.title}</h2></div>
              <div className="k-faq reveal">
                {page.faq.map((f, i) => (
                  <details className="k-card" key={f.q} open={i === 0}><summary>{f.q}</summary><p>{f.a}</p></details>
                ))}
              </div>
            </div>
          </section>
        )}

        <section className="k-sec">
          <div className="k-wrap">
            <div className="k-head reveal"><h2 className="k-h2 k-h2-sm">{t.others}</h2></div>
            <div className="k-dir-grid">{others.map((p) => <DirCard key={p.slug} p={p} locale={locale} />)}</div>
          </div>
        </section>

        <DemoSection c={c} locale={locale} />
      </main>
      <SiteFooter c={c} locale={locale} />
      <Reveal />
    </div>
  );
}

export function DirIndexView({ locale }: { locale: HomeLocale }) {
  const c = getHome(locale);
  const t = LABELS[locale];
  const pages = dirPages(locale);
  const url = `${SITE_URL}${homeHref(locale, '/imkoniyatlar')}`;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    url,
    itemListElement: pages.map((p, i) => ({ '@type': 'ListItem', position: i + 1, name: p.block.tag, url: `${SITE_URL}${homeHref(locale, `/imkoniyatlar/${p.slug}`)}` })),
  };
  return (
    <div className="v3">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      <SiteHeader c={c} locale={locale} path="/imkoniyatlar" />
      <main id="main">
        <section className="k-dir-hero">
          <div className="k-wrap">
            <Crumbs locale={locale} />
            <h1 className="k-dir-h1">{t.allTitle}</h1>
            <p className="k-lead k-dir-index-lead">{t.allLead}</p>
          </div>
        </section>
        <section className="k-sec k-sec-top0">
          <div className="k-wrap k-stack k-gap-l">
            <span className="k-eyebrow">{t.ai}</span>
            <div className="k-dir-grid">{pages.filter((p) => p.ai).map((p) => <DirCard key={p.slug} p={p} locale={locale} />)}</div>
            <span className="k-eyebrow k-mt">{t.platform}</span>
            <div className="k-dir-grid">{pages.filter((p) => !p.ai).map((p) => <DirCard key={p.slug} p={p} locale={locale} />)}</div>
          </div>
        </section>
        <DemoSection c={c} locale={locale} />
      </main>
      <SiteFooter c={c} locale={locale} />
      <Reveal />
    </div>
  );
}
