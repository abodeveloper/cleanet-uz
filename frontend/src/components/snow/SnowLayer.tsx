import type { CSSProperties } from 'react';
import { cn } from '@/lib/utils';

/** Joy balandligi har xil: past qatorda tez, butun sahifada sekin tushadi (soniya). */
const PLACES = {
  bar: { count: 26, seconds: 9 },
  hero: { count: 22, seconds: 13 },
  page: { count: 34, seconds: 22 },
} as const;

/** Tasodif emas, qat'iy sochilish: har chizilganda qorchalar sakrab ketmasin. */
const spread = (i: number, step: number) => (i * step) % 1;

/**
 * Bayram qori. Faqat bezak: bosilmaydi, ekran o'qigichdan yashirin, matn va
 * tugmalar ORTIDA turadi (`-z-10`). Ona element `relative isolate` bo'lishi kerak.
 *
 * Harakat CSS'da (`.snow-fall`): brauzer yashirin sahifada o'zi to'xtatadi,
 * «kamroq harakat» da esa qatlam umuman ko'rinmaydi. Kanvas yoki har kadrda
 * ishlaydigan JS rad etilgan — xodimning eski telefonini qizdirardi.
 */
export function SnowLayer({
  place,
  className,
}: {
  place: keyof typeof PLACES;
  className?: string;
}) {
  const { count, seconds } = PLACES[place];
  return (
    <div
      aria-hidden
      data-snow={place}
      className={cn(
        'snow-layer pointer-events-none absolute inset-0 -z-10 overflow-hidden text-sky-400/70 motion-reduce:hidden dark:text-white/55',
        className,
      )}
    >
      {Array.from({ length: count }, (_, i) => {
        // Har uchinchisi — naqshli qorcha, qolgani mayda dona.
        const crystal = i % 3 === 0;
        const size = crystal ? 9 + Math.round(spread(i, 0.37) * 5) : 3 + Math.round(spread(i, 0.53) * 2);
        const duration = seconds * (0.8 + spread(i, 0.29) * 0.7);
        return (
          <span
            key={i}
            // Telefonda yarmi: ekran tor, batareya ham tejaladi.
            className={cn('snow-fall flex items-end', i % 2 === 1 && 'max-sm:hidden')}
            style={
              {
                left: `${(spread(i, 0.618) * 100).toFixed(1)}%`,
                width: size,
                '--snow-sway': `${i % 4 < 2 ? 10 : -10}px`,
                animationDuration: `${duration.toFixed(1)}s`,
                animationDelay: `-${(spread(i, 0.71) * duration).toFixed(1)}s`,
              } as CSSProperties
            }
          >
            {crystal ? (
              <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round">
                <path d="M12 2v20M3.3 7l17.4 10M20.7 7 3.3 17M9.5 3.8 12 6l2.5-2.2M9.5 20.2 12 18l2.5 2.2" />
              </svg>
            ) : (
              <i style={{ width: size, height: size }} />
            )}
          </span>
        );
      })}
    </div>
  );
}
