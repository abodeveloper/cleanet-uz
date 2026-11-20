import Image from 'next/image';
import type { ReactNode } from 'react';
import { screenOf, type ScreenKey } from '@/lib/screens';
import type { Locale } from '@/lib/site';

/**
 * Brauzer oynasi ichidagi HAQIQIY ERP ekrani. `children` — rasm ustidagi
 * qatlam (izohlar, kamera), rasm koordinatalarida (%).
 */
export function ProductFrame({
  screen,
  locale,
  alt,
  priority,
  className,
  imgClassName,
  children,
}: {
  screen: ScreenKey;
  locale: Locale;
  alt: string;
  priority?: boolean;
  className?: string;
  imgClassName?: string;
  children?: ReactNode;
}) {
  const s = screenOf(locale, screen);
  return (
    <div className={`pf ${className ?? ''}`}>
      <div className="pf-bar" aria-hidden="true">
        <span className="pf-dots"><i /><i /><i /></span>
        <span className="pf-url">app.cleanet.uz{s.path === '/' ? '' : s.path}</span>
      </div>
      <div className="pf-view">
        <div className={`pf-cam ${imgClassName ?? ''}`}>
          <Image
            src={s.img}
            alt={alt}
            priority={priority}
            placeholder="blur"
            sizes="(max-width: 960px) 100vw, 1100px"
            quality={88}
          />
          {children}
        </div>
      </div>
    </div>
  );
}
