import { CalendarClock } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useCountdown } from '@/hooks/useCountdown';
import { useNow } from '@/hooks/useNow';
import { useTranslation } from '@/i18n';
import {
  timeWindowDeadline,
  timeWindowState,
  type TimeWindowWire,
} from '@/modules/orders/utils/time-window';

const TONE = {
  info: 'bg-sky-50 text-sky-800 border border-sky-200/90 dark:border-sky-400/25 dark:bg-sky-400/15 dark:text-sky-300',
  open: 'bg-emerald-50 text-emerald-800 border border-emerald-200/90 dark:border-emerald-400/25 dark:bg-emerald-400/15 dark:text-emerald-300',
  soon: 'bg-amber-50 text-amber-700 border border-amber-200/90 dark:border-amber-400/25 dark:bg-amber-400/15 dark:text-amber-300',
  late: 'bg-destructive/10 text-destructive border border-destructive/30 dark:border-red-400/25 dark:bg-red-400/15 dark:text-red-300',
} as const;

/**
 * Kelishilgan ORALIQ hozir qanday holatda (`time-window.ts`):
 * hali erta — boshlanishigacha qancha; oraliq ichida — «hozir borish
 * mumkin»; oxiriga bir soat qolganda — «… ichida ulgurish kerak»; oxiri
 * o'tgach — «… kechikdi». `TimeCountdownBadge` aniq nuqtaga sanardi va
 * «kun davomida» deyilgan buyurtma ertalab «kechikdi» bo'lib chiqardi.
 */
export function TimeWindowBadge({
  window,
  purpose,
}: {
  window: TimeWindowWire;
  purpose: 'pickup' | 'delivery';
}) {
  const { t } = useTranslation();
  const now = useNow();
  const state = timeWindowState(window, new Date(now));
  const deadline = timeWindowDeadline(window);
  const target = state === 'later' ? window.at : deadline?.toISOString();
  const { duration } = useCountdown(target ?? new Date(now).toISOString());
  if (!state || !target) return null;

  let label: string;
  let tone: keyof typeof TONE;
  if (state === 'late') {
    label = t(
      purpose === 'pickup' ? 'tasks.timing.latePickup' : 'tasks.timing.lateDelivery',
      { time: duration ?? '' },
    );
    tone = 'late';
  } else if (state === 'closing') {
    label = duration
      ? t('timeWindow.state.closing', { left: duration })
      : t('followUps.timeUntil.now');
    tone = 'soon';
  } else if (state === 'open') {
    label = t('timeWindow.state.open');
    tone = 'open';
  } else {
    label = t(
      purpose === 'pickup' ? 'tasks.timing.untilPickup' : 'tasks.timing.untilDelivery',
      { time: duration ?? '' },
    );
    tone = 'info';
  }

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium',
        TONE[tone],
      )}
      title={label}
    >
      <CalendarClock className="size-3 shrink-0" />
      {label}
    </span>
  );
}
