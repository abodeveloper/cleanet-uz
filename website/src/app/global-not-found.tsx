import type { Metadata } from 'next';
import '@/styles/globals.css';
import { fontClasses } from '@/lib/fonts';
import { SITE_URL } from '@/lib/site';

export const metadata: Metadata = { metadataBase: new URL(SITE_URL), title: '404 — Cleanet', robots: { index: false } };

export default function GlobalNotFound() {
  return (
    <html lang="uz" className={fontClasses}>
      <body>
        <main className="in" style={{ minHeight: '80vh', display: 'grid', placeContent: 'center', gap: 18, textAlign: 'center' }}>
          <div className="eyebrow">404</div>
          <h1 style={{ fontSize: 'clamp(28px,5vw,48px)' }}>Sahifa topilmadi</h1>
          <p style={{ color: 'var(--mist)' }}>Страница не найдена</p>
          <p><a className="btn btn-primary" href="/">Bosh sahifa</a></p>
        </main>
      </body>
    </html>
  );
}
