import Link from 'next/link';
import type { Dict } from '@/content';
import { localePath, type Locale } from '@/lib/site';
import { BrandMark } from './Logo';

export function Footer({ dict, locale }: { dict: Dict; locale: Locale }) {
  const f = dict.footer;
  const n = dict.nav;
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
            <li><a href="#imkoniyatlar">{n.features}</a></li>
            <li><a href="#narx">{n.pricing}</a></li>
            <li><a href="#yol">{n.how}</a></li>
          </ul>
        </div>
        <div>
          <h5>{f.resources}</h5>
          <ul>
            <li><a href="#savollar">{n.faq}</a></li>
            <li><Link href={localePath(locale === 'uz' ? 'ru' : 'uz')}>{dict.lang.other}</Link></li>
          </ul>
        </div>
        <div>
          <h5>{f.company}</h5>
          <ul>
            <li><a href="#demo">{f.contact}</a></li>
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
