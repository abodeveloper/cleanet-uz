import Link from 'next/link';
import type { Dict } from '@/content';
import { APP_URL, localePath, type Locale } from '@/lib/site';
import { BrandMark } from './Logo';

export function Header({ dict, locale }: { dict: Dict; locale: Locale }) {
  const home = localePath(locale);
  return (
    <header>
      <div className="in">
        <Link className="logo" href={home} aria-label="Cleanet">
          <BrandMark />
          Cleanet
        </Link>
        <nav aria-label={dict.nav.menu}>
          <Link href={`${home === '/' ? '' : home}/#logistika`}>{dict.nav.how}</Link>
          <Link href={localePath(locale, '/imkoniyatlar')}>{dict.nav.features}</Link>
          <Link href={`${home === '/' ? '' : home}/#narx`}>{dict.nav.pricing}</Link>
          <Link href={`${home === '/' ? '' : home}/#savollar`}>{dict.nav.faq}</Link>
        </nav>
        <div className="hd-cta">
          <span className="lang" aria-label={dict.lang.label}>
            <Link href={localePath('uz')} hrefLang="uz" aria-current={locale === 'uz'}>
              UZ
            </Link>
            <Link href="/oz" hrefLang="uz-Cyrl">
              ЎЗ
            </Link>
            <Link href={localePath('ru')} hrefLang="ru" aria-current={locale === 'ru'}>
              RU
            </Link>
          </span>
          <a className="login" href={APP_URL}>
            {dict.nav.login}
          </a>
          <a className="btn btn-primary" href={`${home === '/' ? '' : home}/#demo`}>
            {dict.nav.demo}
          </a>
        </div>
      </div>
    </header>
  );
}
