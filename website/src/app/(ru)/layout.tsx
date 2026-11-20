import type { ReactNode } from 'react';
import '@/styles/globals.css';
import { fontClasses } from '@/lib/fonts';

import type { Metadata } from 'next';
import { SITE_URL } from '@/lib/site';

export { viewport } from '@/lib/metadata';
export const metadata: Metadata = { metadataBase: new URL(SITE_URL) };

/** Ruscha ildiz layout — `/ru` ostidagi sahifalar (`<html lang="ru">`). */
export default function RuLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru" className={fontClasses}>
      <body>{children}</body>
    </html>
  );
}
