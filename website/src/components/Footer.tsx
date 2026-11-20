import Link from 'next/link';
import type { Dict } from '@/content';
import { localePath, type Locale } from '@/lib/site';
import { BrandMark } from './Logo';

export function Footer({ dict, locale }: { dict: Dict; locale: Locale }) {
  const f = dict.footer;
  const n = dict.nav;
  const h = locale === 'uz' ? '' : '/ru';
  return (
    <footer>
      <div className="in">
        <div>
          <Link className="logo" href={localePath(locale)}>
            <BrandMark size={20} />
            Cleanet
          </Link>
          <p style={{ marginTop: 12, maxWidth: '30ch' }}>{f.tagline}</p>
        </div>
        <div>
          <h5>{f.product}</h5>
          <ul>
            <li><Link href={localePath(locale, '/imkoniyatlar')}>{n.features}</Link></li>
            <li><Link href={`${h}/#narx`}>{n.pricing}</Link></li>
            <li><Link href={`${h}/#logistika`}>{n.how}</Link></li>
          </ul>
        </div>
        <div>
          <h5>{f.resources}</h5>
          <ul>
            <li><Link href={`${h}/#savollar`}>{n.faq}</Link></li>
            <li><Link href={localePath(locale === 'uz' ? 'ru' : 'uz')}>{dict.lang.other}</Link></li>
          </ul>
        </div>
        <div>
          <h5>{f.company}</h5>
          <ul>
            <li><Link href={`${h}/#demo`}>{f.contact}</Link></li>
          </ul>
        </div>
        <div className="copy">
          <span>© {new Date().getFullYear()} Cleanet · {f.rights}</span>
          <span>cleanet.uz</span>
        </div>
      </div>
    </footer>
  );
}
