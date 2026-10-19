import { Star } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Mijozning botdagi bahosi (1–5 yulduz). Buyurtma tafsiloti, mijoz sahifasi
 * va sifat qo'ng'irog'i kartasi shu bitta ko'rinishni ishlatadi.
 */
export function RatingStars({
  rating,
  className,
}: {
  rating: number;
  className?: string;
}) {
  const value = Math.max(0, Math.min(5, Math.round(rating)));
  return (
    <span
      className={cn('inline-flex items-center gap-0.5', className)}
      role="img"
      aria-label={`${rating}/5`}
    >
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          className={cn(
            'size-3.5',
            i <= value
              ? 'fill-amber-400 text-amber-400'
              : 'text-muted-foreground/30',
          )}
        />
      ))}
    </span>
  );
}
