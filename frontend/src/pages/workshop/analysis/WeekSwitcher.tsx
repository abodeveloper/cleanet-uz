import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';

/** Hafta o'qlar bilan almashadi; keyingisi yo'q bo'lsa o'q o'chadi. */
export function WeekSwitcher({
  label,
  onPrev,
  onNext,
}: {
  label: string;
  onPrev: (() => void) | null;
  onNext: (() => void) | null;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex w-full items-center justify-between gap-1 rounded-lg border border-border bg-card p-1 shadow-[var(--shadow-card)] sm:w-auto">
      <Button variant="ghost" size="icon" className="size-9" disabled={!onPrev} onClick={() => onPrev?.()} aria-label={t('workshopWeek.prev')}>
        <ChevronLeft className="size-4.5" />
      </Button>
      <span className="px-1 text-center text-sm font-medium" aria-live="polite">
        {label}
      </span>
      <Button variant="ghost" size="icon" className="size-9" disabled={!onNext} onClick={() => onNext?.()} aria-label={t('workshopWeek.next')}>
        <ChevronRight className="size-4.5" />
      </Button>
    </div>
  );
}
