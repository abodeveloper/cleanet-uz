import Link from 'next/link';
import type { HomeContent } from '@/content/home';
import { APP_URL, HOME_LANG, HOME_PATH, homeHref, type HomeLocale } from '@/lib/site';
import { DemoForm } from '../DemoForm';
import { BrandMark } from '../Logo';

/** Telegram manzili muhitdan; berilmasa tugma chizilmaydi (o'ylab topilgan havola bo'lmasin). */
export const TELEGRAM_URL = process.env.NEXT_PUBLIC_TELEGRAM_URL ?? '';

const LANG_LABEL: Record<HomeLocale, string> = { uz: 'UZ', oz: 'ЎЗ', ru: 'RU' };
const LOCALES = Object.keys(HOME_PATH) as HomeLocale[];

/**
 * Bosh sahifa va yo'nalish sahifalarining umumiy sarlavhasi.
 * `path` — joriy sahifa (til almashtirgich o'sha sahifaning boshqa tiliga olib boradi).
 */
export function SiteHeader({ c, locale, path = '/' }: { c: HomeContent; locale: HomeLocale; path?: string }) {
  const home = homeHref(locale);
  const at = (hash: string) => (path === '/' ? hash : `${home === '/' ? '' : home}/${hash}`);
  return (
    <header className="k-hd">
      <div className="k-wrap k-hd-in">
        <Link className="k-logo" href={home} aria-label="Cleanet"><BrandMark /> Cleanet</Link>
        <nav aria-label={c.nav.menu}>
          <a href={at('#ai')}>{c.nav.ai}</a>
          <Link href={homeHref(locale, '/imkoniyatlar')}>{c.nav.platform}</Link>
          <a href={at('#narx')}>{c.nav.pricing}</a>
          <a href={at('#savollar')}>{c.nav.faq}</a>
        </nav>
        <div className="k-hd-cta">
          <span className="k-lang" role="group" aria-label={c.nav.lang}>
            {LOCALES.map((l) => (
              <Link key={l} href={homeHref(l, path)} hrefLang={HOME_LANG[l]} aria-current={l === locale ? 'page' : undefined}>{LANG_LABEL[l]}</Link>
            ))}
          </span>
          <a className="k-login" href={APP_URL}>{c.nav.login}</a>
          <a className="k-btn k-btn-p k-btn-hd" href="#demo">{c.nav.demo}</a>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter({ c, locale }: { c: HomeContent; locale: HomeLocale }) {
  const dir = (href: string) => homeHref(locale, href);
  const home = homeHref(locale);
  const hash = (h: string) => `${home === '/' ? '' : home}/${h}`;
  return (
    <footer className="k-ft">
      <div className="k-wrap k-ft-in">
        <div className="k-stack">
          <Link className="k-logo" href={home}><BrandMark size={18} /> Cleanet</Link>
          <span>{c.footer.tagline}</span>
        </div>
        <div className="k-ft-col"><b>{c.footer.ai}</b>{c.ai.blocks.map((b) => <Link key={b.id} href={dir(b.href)}>{b.tag}</Link>)}</div>
        <div className="k-ft-col"><b>{c.footer.platform}</b>{c.platform.blocks.slice(0, 4).map((b) => <Link key={b.id} href={dir(b.href)}>{b.tag}</Link>)}</div>
        <div className="k-ft-col"><b aria-hidden="true">&nbsp;</b>{c.platform.blocks.slice(4).map((b) => <Link key={b.id} href={dir(b.href)}>{b.tag}</Link>)}</div>
        <div className="k-ft-col"><b>{c.footer.contact}</b><a href="#demo">{c.footer.contactItems[0]}</a><a href={hash('#narx')}>{c.nav.pricing}</a><a href={hash('#savollar')}>{c.nav.faq}</a></div>
        <div className="k-ft-copy">© {new Date().getFullYear()} Cleanet · {c.footer.rights}</div>
      </div>
    </footer>
  );
}

export function DemoSection({ c, locale }: { c: HomeContent; locale: HomeLocale }) {
  return (
    <section id="demo" className="k-demo-sec">
      <div className="k-wrap">
        <div className="k-demo">
          <div className="k-stack">
            <h2 className="k-h2">{c.final.title}</h2>
            <p className="k-demo-text">{c.final.text}</p>
            {TELEGRAM_URL && <p className="k-demo-alt">{c.final.alt}: <a href={TELEGRAM_URL} target="_blank" rel="noopener">Telegram</a></p>}
          </div>
          <div className="k-demo-form"><DemoForm f={c.final} locale={locale} /></div>
        </div>
      </div>
    </section>
  );
}
