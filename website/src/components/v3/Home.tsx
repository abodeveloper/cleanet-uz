import Link from 'next/link';
import type { ReactNode } from 'react';
import { getHome, type Block, type HomeContent } from '@/content/home';
import { HOME_LANG, HOME_PATH, SITE_URL, homeHref, type HomeLocale } from '@/lib/site';
import { BrandMark } from '../Logo';
import { DemoSection, SiteFooter, SiteHeader } from './Chrome';
import {
  AssistantMock,
  AuditMock,
  CabinetMock,
  CashMock,
  CustomersMock,
  ForecastMock,
  HeroDash,
  InboxMock,
  MapMock,
  OrderMock,
  RouteMock,
  SellerMock,
  TeamMock,
} from './Mocks';
import { Reveal } from './Reveal';
import '@/styles/home.css';

import { TELEGRAM_URL } from './Chrome';

export function aiMock(id: string, c: HomeContent): ReactNode {
  const m = c.aiMocks;
  if (id === 'ai-tahlil') return <ForecastMock m={m.forecast} />;
  if (id === 'ai-sotuvchi') return <SellerMock m={m.seller} />;
  if (id === 'ai-yordamchi') return <AssistantMock m={m.assistant} />;
  return <InboxMock m={m.inbox} />;
}

export function platformMock(id: string, c: HomeContent): ReactNode {
  const m = c.mocks;
  switch (id) {
    case 'sex': return <OrderMock m={m.order} />;
    case 'logistika': return <RouteMock m={m.route} />;
    case 'mashinalar': return <MapMock m={m.map} />;
    case 'mijozlar': return <CustomersMock m={m.customers} />;
    case 'mijoz-kabineti': return <CabinetMock m={m.cabinet} />;
    case 'moliya': return <CashMock m={m.cash} />;
    case 'jamoa': return <TeamMock m={m.team} />;
    default: return <AuditMock m={m.audit} />;
  }
}

function Feature({ b, locale, dark, flip, aiLabel, mock }: { b: Block; locale: HomeLocale; dark?: boolean; flip?: boolean; aiLabel?: string; mock: ReactNode }) {
  return (
    <section id={b.id} className={`k-feat${dark ? ' k-dark' : ''}${flip ? ' k-flip' : ''}`}>
      <div className="k-wrap k-row">
        <div className="k-col-t reveal">
          {dark ? <span className="k-ai-tag">{b.tag}</span> : <span className="k-eyebrow">{b.tag}</span>}
          <h3 className="k-h3">{b.title}</h3>
          <p className="k-lead">{b.text}</p>
          <ul className="k-list">{b.points.map((p) => <li key={p}>{p}</li>)}</ul>
          {b.ai && aiLabel && <div className="k-ai-line"><b>{aiLabel}</b><span>{b.ai}</span></div>}
          <Link className="k-more" href={homeHref(locale, b.href)}>{b.more} →</Link>
        </div>
        <div className="k-col-m reveal">{mock}</div>
      </div>
    </section>
  );
}

export function HomeV3({ locale }: { locale: HomeLocale }) {
  const c = getHome(locale);
  const h = c.hero;
  const url = `${SITE_URL}${HOME_PATH[locale] === '/' ? '/' : HOME_PATH[locale]}`;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'Organization', '@id': `${SITE_URL}/#org`, name: 'Cleanet', url: SITE_URL, logo: `${SITE_URL}/apple-icon.png`, slogan: c.footer.tagline },
      { '@type': 'WebSite', '@id': `${SITE_URL}/#site`, url: SITE_URL, name: 'Cleanet', inLanguage: ['uz', 'uz-Cyrl', 'ru'], publisher: { '@id': `${SITE_URL}/#org` } },
      {
        '@type': 'SoftwareApplication',
        '@id': `${SITE_URL}/#app`,
        name: 'Cleanet',
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Web',
        description: c.meta.description,
        url,
        inLanguage: HOME_LANG[locale],
        publisher: { '@id': `${SITE_URL}/#org` },
        featureList: [...c.ai.blocks, ...c.platform.blocks].map((b) => b.title),
      },
      {
        '@type': 'FAQPage',
        '@id': `${url}#faq`,
        inLanguage: HOME_LANG[locale],
        mainEntity: c.faq.items.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
      },
    ],
  };

  return (
    <div className="v3">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />

      <SiteHeader c={c} locale={locale} />

      <main id="main">
        {/* 1 */}
        <section className="k-hero">
          <div className="k-wrap k-hero-text">
            <span className="k-chip k-ok k-badge">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="#0a6b26" aria-hidden="true"><path d="M12 2l2.2 6.3L20.5 10.5l-6.3 2.2L12 19l-2.2-6.3L3.5 10.5l6.3-2.2z" /></svg>
              {h.badge}
            </span>
            <h1>{h.title}</h1>
            <p className="k-lead k-hero-sub">{h.sub}</p>
            <div className="k-ctas">
              <a className="k-btn k-btn-p k-btn-lg" href="#demo">{h.cta}</a>
              {TELEGRAM_URL && <a className="k-btn k-btn-s k-btn-lg" href={TELEGRAM_URL} target="_blank" rel="noopener">{h.cta2}</a>}
            </div>
            <p className="k-tiny k-hero-note">{h.note}</p>
          </div>
          <div className="k-wrap">
            <HeroDash d={h.dash} phone={h.phone} />
          </div>
        </section>

        {/* 2 */}
        <section className="k-sec k-alt">
          <div className="k-wrap k-diff">
            <div className="k-head reveal">
              <span className="k-eyebrow">{c.diff.tag}</span>
              <h2 className="k-h2">{c.diff.title}</h2>
              <p className="k-lead">{c.diff.text}</p>
            </div>
            <div className="k-diff-grid reveal">
              <div className="k-card k-diff-old">
                <b>{c.diff.oldTitle}</b>
                {c.diff.old.map((t) => <p key={t}>{t}</p>)}
              </div>
              <div className="k-diff-new">
                <b><BrandMark size={16} /> Cleanet</b>
                {c.diff.neu.map((t) => <p key={t}>{t}</p>)}
              </div>
            </div>
          </div>
        </section>

        {/* 3–6 AI */}
        <section id="ai" className="k-dark k-ai-intro">
          <div className="k-wrap k-center-text reveal">
            <span className="k-eyebrow">{c.ai.tag}</span>
            <h2 className="k-h2">{c.ai.title}</h2>
            <p className="k-lead">{c.ai.text}</p>
          </div>
        </section>
        {c.ai.blocks.map((b, i) => (
          <Feature key={b.id} b={b} locale={locale} dark flip={i % 2 === 1} mock={aiMock(b.id, c)} />
        ))}

        {/* 7–14 platforma */}
        <section id="platforma" className="k-sec k-plat-intro">
          <div className="k-wrap k-center-text reveal">
            <span className="k-eyebrow">{c.platform.tag}</span>
            <h2 className="k-h2">{c.platform.title}</h2>
            <div className="k-chips k-chips-c">
              {c.platform.blocks.map((b) => <a key={b.id} className="k-chip k-mute k-chip-lg" href={`#${b.id}`}>{b.tag}</a>)}
            </div>
          </div>
        </section>
        {c.platform.blocks.map((b, i) => (
          <Feature key={b.id} b={b} locale={locale} flip={i % 2 === 1} aiLabel={c.platform.aiLabel} mock={platformMock(b.id, c)} />
        ))}

        {/* 15 */}
        <section className="k-sec">
          <div className="k-wrap k-one">
            <div className="k-head reveal">
              <span className="k-eyebrow">{c.oneSystem.tag}</span>
              <h2 className="k-h2 k-h2-sm">{c.oneSystem.title}</h2>
              <p className="k-lead">{c.oneSystem.text}</p>
            </div>
            <div className="k-card k-one-table reveal" role="table">
              <div className="k-one-row k-one-hd" role="row"><span role="columnheader">{c.oneSystem.before}</span><span role="columnheader">{c.oneSystem.after}</span></div>
              {c.oneSystem.rows.map(([a, b]) => (
                <div className="k-one-row" role="row" key={a}><s role="cell">{a}</s><b role="cell">{b}</b></div>
              ))}
            </div>
          </div>
        </section>

        {/* 16 */}
        <section className="k-sec k-alt">
          <div className="k-wrap">
            <div className="k-head reveal"><span className="k-eyebrow">{c.start.tag}</span><h2 className="k-h2 k-h2-sm">{c.start.title}</h2></div>
            <div className="k-grid3 k-steps3">
              {c.start.steps.map((s, i) => (
                <div className="k-card k-step reveal" key={s.title}><b className="k-step-n">{i + 1}</b><b className="k-step-t">{s.title}</b><p>{s.text}</p></div>
              ))}
            </div>
          </div>
        </section>

        <section className="k-sec">
          <div className="k-wrap k-price-faq">
            <div id="narx" className="k-stack reveal">
              <span className="k-eyebrow">{c.pricing.tag}</span>
              <h2 className="k-h2 k-h2-sm">{c.pricing.title}</h2>
              <div className="k-price">
                <b>{c.pricing.name}</b>
                <b className="k-price-v">{c.pricing.price}</b>
                <p>{c.pricing.includes}</p>
                <a className="k-btn k-btn-p" href="#demo">{c.pricing.cta}</a>
              </div>
            </div>
            <div id="savollar" className="k-stack reveal">
              <span className="k-eyebrow">{c.faq.tag}</span>
              <h2 className="k-h2 k-h2-sm">{c.faq.title}</h2>
              <div className="k-faq">
                {c.faq.items.map((f, i) => (
                  <details className="k-card" key={f.q} open={i === 0}>
                    <summary>{f.q}</summary>
                    <p>{f.a}</p>
                  </details>
                ))}
              </div>
            </div>
          </div>
        </section>

        <DemoSection c={c} locale={locale} />
      </main>

      <SiteFooter c={c} locale={locale} />
      <Reveal />
    </div>
  );
}
