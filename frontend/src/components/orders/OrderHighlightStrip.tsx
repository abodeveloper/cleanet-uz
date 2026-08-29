import { Ban, Zap } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import {
  surfaceDestructive,
  surfaceWarning,
} from '@/lib/semantic-surfaces';
import { resolveOrderHighlightTone } from '@/modules/orders/utils/order-highlight';

/** Tezkor yoki bekor qilingan buyurtmani kartada darhol ajratib ko'rsatadi. */
export function OrderHighlightStrip({
  priority,
  status,
  priorityReason,
  className,
}: {
  priority?: string | null;
  status?: string | null;
  priorityReason?: string | null;
  className?: string;
}) {
  const { t } = useTranslation();
  const tone = resolveOrderHighlightTone({ priority, status });

  if (tone === 'destructive') {
    return (
      <div
        className={cn(
          surfaceDestructive('flex items-center gap-2 px-3 py-2 text-sm font-medium'),
          className,
        )}
      >
        <Ban className="size-4 shrink-0" aria-hidden />
        <span>{t('orderHighlight.cancelled')}</span>
      </div>
    );
  }

  if (tone === 'warning') {
    const reason = priorityReason?.trim();
    return (
      <div
        className={cn(
          surfaceWarning('flex items-center gap-2 px-3 py-2 text-sm font-medium'),
          className,
        )}
      >
        <Zap className="size-4 shrink-0" aria-hidden />
        <span>
          {t('orderHighlight.express')}
          {reason ? ` — ${reason}` : ''}
        </span>
      </div>
    );
  }

  return null;
}
