import type { ReactNode } from 'react';
import '@/styles/globals.css';
import { fontClasses } from '@/lib/fonts';

import type { Metadata } from 'next';
import { SITE_URL } from '@/lib/site';

export { viewport } from '@/lib/metadata';
export const metadata: Metadata = { metadataBase: new URL(SITE_URL) };

/** O'zbekcha ildiz layout — `/` va uning ostidagi sahifalar. */
export default function UzLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="uz" className={fontClasses}>
      <body>{children}</body>
    </html>
  );
}
