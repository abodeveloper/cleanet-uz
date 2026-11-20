import type { ReactNode } from 'react';
import '@/styles/globals.css';
import { fontClasses } from '@/lib/fonts';

import type { Metadata } from 'next';
import { SITE_URL } from '@/lib/site';

export { viewport } from '@/lib/metadata';
export const metadata: Metadata = { metadataBase: new URL(SITE_URL) };

/** O'zbekcha kirill ildiz layout — `/oz` (`<html lang="uz-Cyrl">`). */
export default function OzLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="uz-Cyrl" className={fontClasses}>
      <body>{children}</body>
    </html>
  );
}
