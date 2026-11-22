import {
  Clock3,
  Droplets,
  MessageCircleWarning,
  MoreHorizontal,
  Scissors,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { RATING_REASONS, type RatingReason } from '@/modules/quality-complaints';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';

const ICON: Record<RatingReason, LucideIcon> = {
  late: Clock3,
  stain: Droplets,
  damaged: Scissors,
  service: MessageCircleWarning,
  price: Wallet,
  other: MoreHorizontal,
};

/**
 * Norozilik sababi — botdagi tugmalar bilan BITTA ro'yxat (`RATING_REASONS`).
 * Ikonkali, bir xil o'lchamdagi kataklar: kichik chiplar tartibsiz
 * o'ralib, tanlangani bilinmasdi (rahbar: «sabablarni chiroyli ko'rsat»).
 */
export function RatingReasonPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (reason: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div role="radiogroup" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {RATING_REASONS.map((r) => {
        const Icon = ICON[r];
        const active = value === r;
        return (
          <button
            key={r}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(active ? '' : r)}
            className={cn(
              'flex min-h-11 items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-[13px] leading-tight transition-colors',
              active
                ? 'border-red-300 bg-red-50 font-medium text-red-700 ring-1 ring-red-200 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300'
                : 'border-border bg-background text-foreground/80 hover:border-muted-foreground/40 hover:bg-muted/40',
            )}
          >
            <Icon className={cn('size-4 shrink-0', active ? 'text-red-600' : 'text-muted-foreground')} />
            <span>{t(`ratingReasons.${r}`)}</span>
          </button>
        );
      })}
    </div>
  );
}
