import { mediaUrl } from '@/lib/media-url';
import { cn } from '@/lib/utils';

interface CompanyLogoProps {
  logoUrl?: string | null;
  alt: string;
  /** Logo yo'q bo'lganda fallback bosh harfi uchun */
  name?: string;
  className?: string;
  imageClassName?: string;
  fallbackClassName?: string;
}

export function CompanyLogo({
  logoUrl,
  alt,
  name,
  className,
  imageClassName,
  fallbackClassName,
}: CompanyLogoProps) {
  const src = mediaUrl(logoUrl);
  const initial = (name ?? alt).charAt(0).toUpperCase() || '?';

  if (src) {
    return (
      <div
        className={cn(
          'flex shrink-0 items-center justify-center overflow-hidden rounded-md bg-card',
          className,
        )}
      >
        <img
          key={src}
          src={src}
          alt={alt}
          className={cn('size-full object-contain', imageClassName)}
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        'flex shrink-0 items-center justify-center rounded-md bg-sidebar-accent text-sm font-bold text-sidebar-muted',
        className,
        fallbackClassName,
      )}
      aria-hidden
    >
      {initial}
    </div>
  );
}
