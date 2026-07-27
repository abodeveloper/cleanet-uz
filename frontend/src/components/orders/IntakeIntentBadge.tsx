import { PackagePlus, RefreshCw, Inbox, Truck, HelpCircle } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';

type Reason = 'pickup' | 'rework' | 'not_accepted';
type Disposition = 'storage' | 'rewash' | 'reschedule';
export type IntakeIntent = 'pickup' | 'rework' | 'storage' | 'reschedule' | 'unknown';

/** Qabul sababi + haydovchi taqdiridan yagona "niyat"ni aniqlaydi. */
export function resolveIntakeIntent(
  reason?: string | null,
  disposition?: string | null,
): IntakeIntent | null {
  if (reason === 'pickup') return 'pickup';
  if (reason === 'rework') return 'rework';
  if (reason === 'not_accepted') {
    if (disposition === 'storage') return 'storage';
    if (disposition === 'rewash') return 'rework';
    if (disposition === 'reschedule') return 'reschedule';
    return 'unknown';
  }
  return null;
}

/**
 * `pending_intake` — mahsulot bosqichi emas, eshikdagi qabul shlyuzi.
 * Holat ustunida ko'rsatiladigan asl (mahsulot) bosqichni qaytaradi.
 *
 * - pickup → hali yuvilmagan → queued
 * - storage / reschedule / unknown → allaqachon tayyor → packaged
 * - rework → qayta yuvishga qaytadi → queued
 */
export function resolveProductStatus(
  status: string,
  reason?: string | null,
  disposition?: string | null,
): string {
  if (status !== 'pending_intake') return status;
  const intent = resolveIntakeIntent(reason, disposition);
  if (intent === 'pickup' || intent === 'rework') return 'queued';
  return 'packaged';
}

const INTENT_STYLE: Record<IntakeIntent, string> = {
  pickup: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200',
  rework: 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-200',
  storage: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-200',
  reschedule: 'bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-200',
  unknown: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200',
};

const INTENT_ICON: Record<IntakeIntent, typeof PackagePlus> = {
  pickup: PackagePlus,
  rework: RefreshCw,
  storage: Inbox,
  reschedule: Truck,
  unknown: HelpCircle,
};

/**
 * Buyurtma sexga nega kelganini (qabul niyati) ko'rsatuvchi rangli badge:
 * yangi olib kelindi / qayta yuvish / omborga qo'yish / qayta yetkazish / sababsiz.
 */
export function IntakeIntentBadge({
  reason,
  disposition,
  className,
}: {
  reason?: Reason | string | null;
  disposition?: Disposition | string | null;
  className?: string;
}) {
  const { t } = useTranslation();
  const intent = resolveIntakeIntent(reason, disposition);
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
