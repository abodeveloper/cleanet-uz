import { PackagePlus, RefreshCw, Inbox, Truck, HelpCircle } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import type { IntakeIntent } from './intake-intent';
import { resolveIntakeIntent } from './intake-intent';

type Reason = 'pickup' | 'rework' | 'not_accepted';
type Disposition = 'storage' | 'rewash' | 'reschedule';

const INTENT_STYLE: Record<IntakeIntent, string> = {
  pickup: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200',
  rework: 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-200',
  storage: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-200',
  reschedule: 'bg-primary/10 text-primary',
  customer: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200',
  unknown: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200',
};

const INTENT_ICON: Record<IntakeIntent, typeof PackagePlus> = {
  pickup: PackagePlus,
  rework: RefreshCw,
  storage: Inbox,
  reschedule: Truck,
  customer: PackagePlus,
  unknown: HelpCircle,
};

/**
 * Buyurtma sexga nega kelganini (qabul niyati) ko'rsatuvchi rangli badge:
 * yangi olib kelindi / qayta yuvish / omborga qo'yish / qayta yetkazish / sababsiz.
 */
export function IntakeIntentBadge({
  reason,
  disposition,
  status,
  pickupMode,
  className,
}: {
  reason?: Reason | string | null;
  disposition?: Disposition | string | null;
  status?: string | null;
  pickupMode?: string | null;
  className?: string;
}) {
  const { t } = useTranslation();
  const intent = resolveIntakeIntent(reason, disposition, { status, pickupMode });
  if (!intent) return null;
  const Icon = INTENT_ICON[intent];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium',
        INTENT_STYLE[intent],
        className,
      )}
    >
      <Icon className="size-3 shrink-0" />
      {t(`tasks.intake.intent.${intent}`)}
    </span>
  );
}
