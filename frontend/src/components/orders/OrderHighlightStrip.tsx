import { AlertTriangle, Ban, Zap } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import {
  surfaceDestructive,
  surfaceWarning,
} from '@/lib/semantic-surfaces';
import { resolveOrderHighlightTone } from '@/modules/orders/utils/order-highlight';

const surfaceCritical = (className?: string) =>
  cn(
    'rounded-md border border-red-200/80 bg-red-50 text-red-900 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-100',
    className,
  );

/** Ustuvor yoki bekor qilingan buyurtmani kartada ajratib ko'rsatadi. */
export function OrderHighlightStrip({
  orderType,
  isUrgent,
  status,
  urgentReason,
  omitExpress = false,
  className,
}: {
  orderType?: string | null;
  isUrgent?: boolean | null;
  status?: string | null;
  urgentReason?: string | null;
  /** Tezkor alohida badge bo'lganda sariq stripni takrorlamaslik. */
  omitExpress?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  const tone = resolveOrderHighlightTone({ orderType, isUrgent, status });
  const reason = urgentReason?.trim();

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

  if (tone === 'critical') {
    return (
      <div
        className={cn(
          surfaceCritical('flex items-center gap-2 px-3 py-2 text-sm font-medium'),
          className,
        )}
      >
        <AlertTriangle className="size-4 shrink-0" aria-hidden />
        <span>
          {t('orderHighlight.urgent')}
          {reason ? ` — ${reason}` : ''}
        </span>
      </div>
    );
  }

  if (tone === 'warning' && !omitExpress) {
    return (
      <div
        className={cn(
          surfaceWarning('flex items-center gap-2 px-3 py-2 text-sm font-medium'),
          className,
        )}
      >
        <Zap className="size-4 shrink-0" aria-hidden />
        <span>{t('orderHighlight.express')}</span>
      </div>
    );
  }

  return null;
}
