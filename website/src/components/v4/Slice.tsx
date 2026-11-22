import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { getHome } from '@/content/home';
import { homeHref, type HomeLocale } from '@/lib/site';
import { SiteHeader } from '../v3/Chrome';
import { Animator, PlatformTabs } from './Client';
import {
  AssistantTile,
  AuditScreen,
  CabinetScreen,
  CashScreen,
  CustomersScreen,
  ForecastTile,
  InboxTile,
  InsightsScreen,
  LogisticsScreen,
  MapScreen,
  MorningPhone,
  OrderScreen,
  SellerTile,
  TeamScreen,
} from './Screens';
import '@/styles/home.css';
import '@/styles/v4.css';

/** Yangi dizayn bo'lagi (Stripe uslubi): birinchi ekran, AI bento, platforma. */
export function V4Slice({ locale }: { locale: HomeLocale }) {
  const c = getHome(locale);
  const h = c.hero;
  const [t, s, a, r] = c.ai.blocks;
  const more = (href: string, label: string) => <Link className="s-more" href={homeHref(locale, href)}>{label} <ArrowRight size={14} /></Link>;
  const panelFor = (id: string) => {
    switch (id) {
      case 'sex': return <OrderScreen c={c} />;
      case 'logistika': return <LogisticsScreen />;
      case 'mashinalar': return <MapScreen c={c} />;
      case 'mijozlar': return <CustomersScreen c={c} />;
      case 'mijoz-kabineti': return <CabinetScreen c={c} />;
      case 'moliya': return <CashScreen c={c} />;
      case 'jamoa': return <TeamScreen c={c} />;
      default: return <AuditScreen c={c} />;
    }
  };

  return (
    <div className="v3 v4">
      <SiteHeader c={c} locale={locale} />
      <main id="main">
        {/* 1. Birinchi ekran */}
        <section className="s-hero" data-anim>
          <div className="s-hero-bg" aria-hidden="true"><span /></div>
          <div className="k-wrap s-hero-in">
            <div className="s-hero-text">
              <span className="s-badge">{h.badge}</span>
              <h1>{h.title}</h1>
              <p>{h.sub}</p>
              <div className="s-ctas">
                <a className="s-btn s-btn-dark" href="#demo">{h.cta} <ArrowRight size={16} /></a>
                <a className="s-btn s-btn-ghost" href="#ai">{c.nav.ai}</a>
              </div>
              <span className="s-note">{h.note}</span>
            </div>
            <div className="s-hero-vis">
              <div className="s-hero-app s-enter"><InsightsScreen c={c} /></div>
              <div className="s-hero-phone s-enter2"><MorningPhone c={c} /></div>
              <div className="s-toast s-pop" style={{ ['--d' as string]: '2.6s' }}>
                <span className="s-toast-i">AI</span>
                <div><b>{c.aiMocks.seller.notes[0].title}</b><span>{c.aiMocks.seller.notes[0].meta}</span></div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. AI — bento */}
        <section id="ai" className="s-ai">
          <div className="s-ai-glow" aria-hidden="true" />
          <div className="k-wrap">
            <div className="s-head s-head-dark">
              <span className="s-eyebrow">{c.ai.tag}</span>
              <h2>{c.ai.title}</h2>
              <p>{c.ai.text}</p>
            </div>
            <div className="s-bento">
              <article className="s-tile s-t-wide" data-anim>
                <div className="s-tile-t"><span className="s-tile-tag">{t.tag}</span><h3>{t.title}</h3><p>{t.text}</p>{more(t.href, t.more)}</div>
                <ForecastTile c={c} />
              </article>
              <article className="s-tile s-t-tall" data-anim>
                <div className="s-tile-t"><span className="s-tile-tag">{s.tag}</span><h3>{s.title}</h3><p>{s.points[0]}. {s.points[1]}.</p>{more(s.href, s.more)}</div>
                <SellerTile c={c} />
              </article>
              <article className="s-tile" data-anim>
                <div className="s-tile-t"><span className="s-tile-tag">{a.tag}</span><h3>{a.title}</h3>{more(a.href, a.more)}</div>
                <AssistantTile c={c} />
              </article>
              <article className="s-tile" data-anim>
                <div className="s-tile-t"><span className="s-tile-tag">{r.tag}</span><h3>{r.title}</h3>{more(r.href, r.more)}</div>
                <InboxTile c={c} />
              </article>
            </div>
          </div>
        </section>

        {/* 3. Platforma — 8 yo'nalish */}
        <section id="platforma" className="s-platform">
          <div className="k-wrap">
            <div className="s-head">
              <span className="s-eyebrow">{c.platform.tag}</span>
              <h2>{c.platform.title}</h2>
            </div>
            <PlatformTabs
              items={c.platform.blocks.map((b) => ({ id: b.id, tag: b.tag, title: b.title, text: b.text, points: b.points, ai: b.ai, aiLabel: c.platform.aiLabel, more: more(b.href, b.more) }))}
              panels={c.platform.blocks.map((b) => panelFor(b.id))}
            />
          </div>
        </section>

        <section id="demo" className="s-end">
          <div className="k-wrap"><p>Bu — yangi dizayn bo&apos;lagi: birinchi ekran, AI va platforma. Qolgan bo&apos;limlar tasdiqdan keyin.</p></div>
        </section>
      </main>
      <Animator />
    </div>
  );
}
