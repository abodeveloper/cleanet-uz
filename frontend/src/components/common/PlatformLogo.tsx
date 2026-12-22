import { cn } from '@/lib/utils';

/** Belgining yagona manbasi — `brand/mark.svg`. Favicon, mobil
 *  ikonkalar va bot avatari ham shu shakldan chizilgan; o'zgartirilsa
 *  `brand/` dagi fayllar ham qayta chiqarilishi kerak. */
const MARK_PATH =
  'M12 2.4C12 2.4 4.8 10.7 4.8 15.2C4.8 19.18 7.98 22.4 12 22.4C16.02 22.4 19.2 19.18 19.2 15.2C19.2 10.7 12 2.4 12 2.4ZM12 10.6L15.9 15.3L12 20L8.1 15.3Z';

/** Cleanet belgisi — «naqsh tomchisi»: suv tomchisi ichida gilam rombi.
 *  Rangi `currentColor` dan olinadi, o'lchami esa `className` dan. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="3 1.4 18 22"
      fill="currentColor"
      className={cn('size-6', className)}
      aria-hidden
      focusable="false"
    >
      <path fillRule="evenodd" clipRule="evenodd" d={MARK_PATH} />
    </svg>
  );
}

interface PlatformLogoProps {
  className?: string;
  iconClassName?: string;
  /**
   * `tile` — gradientli plitka ichida oq belgi. To'q yoki rasmli fonda,
   * hamda logo yolg'iz turadigan joyda (ilova ikonkasi, avatar) ishlatiladi.
   * `bare` — plitkasiz belgi. Toza fonda yengilroq ko'rinadi.
   */
  variant?: 'tile' | 'bare';
}

/** Cleanet platformasi logosi — statik, tenant tomonidan o'zgartirilmaydi.
 *  Ikkala variantda ham `className` TASHQI o'lchamni beradi, ya'ni
 *  `size-10` plitkali va plitkasiz holatda bir xil joy egallaydi. */
export function PlatformLogo({
  className,
  iconClassName,
  variant = 'tile',
}: PlatformLogoProps) {
  if (variant === 'bare') {
    return (
      <span
        className={cn('flex shrink-0 items-center justify-center', className)}
        aria-hidden
      >
        <BrandMark className={cn('size-full text-[var(--color-primary)]', iconClassName)} />
      </span>
    );
  }

  return (
    <div
      className={cn(
        'flex shrink-0 items-center justify-center rounded-md bg-linear-to-br from-primary to-success shadow-lg shadow-[rgb(0_42_48_/0.3)]',
        className,
      )}
      aria-hidden
    >
      <BrandMark className={cn('text-white', iconClassName ?? 'size-5')} />
    </div>
  );
}
