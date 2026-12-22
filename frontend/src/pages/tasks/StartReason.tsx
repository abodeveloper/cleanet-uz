import { CalendarClock } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { formatDateTimeShort, formatTimeOfDay } from '@/lib/format-date';
import { formatHours } from '@/modules/notifications/lib/notification-format';
import type { ItemStart } from '@/modules/orders';
import { startReason } from './start-reason';

/** Kartadagi bitta qator: nega shu buyum oldinda turibdi. */
export function StartReason({ start }: { start: ItemStart | undefined }) {
  const { t, locale } = useTranslation();
  if (!start) return null;
  return (
    <p className="flex items-start gap-2 text-sm font-medium leading-snug text-foreground">
      <CalendarClock className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
      <span>
        {startReason(start, t, {
          day: (iso) => formatDateTimeShort(iso, locale),
          time: (iso) => formatTimeOfDay(iso, locale),
          duration: (minutes) => formatHours(minutes, t),
        })}
      </span>
    </p>
  );
}
