import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import type { PayReceiptState } from '@/modules/payroll';

const TONE: Record<PayReceiptState, string> = {
  waiting: 'bg-muted text-muted-foreground',
  received: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  given: 'bg-muted text-muted-foreground',
  not_received: 'bg-red-500/10 text-red-700 dark:text-red-300',
  to_give: 'bg-red-500/10 text-red-700 dark:text-red-300',
};

/** To'lov qatorida: xodim pulni olganini tasdiqlaganmi. */
export function PayReceiptChip({ state }: { state: PayReceiptState }) {
  const { t } = useTranslation();
  return (
    <span className={cn('max-w-full truncate rounded-full px-2 py-0.5 text-[11px] font-medium', TONE[state])}>
      {t(`payReceipt.state.${state}`)}
    </span>
  );
}
