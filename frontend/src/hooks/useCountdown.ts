import { useNow } from './useNow';
import { useTranslation } from '@/i18n';

/** "Yaqin" (sariq) holat chegarasi — standart 2 soat. */
const DEFAULT_SOON_MS = 2 * 3600000;

export function useCountdown(targetAt: string, soonThresholdMs = DEFAULT_SOON_MS) {
  const { t } = useTranslation();
  const now = useNow();
  const target = new Date(targetAt).getTime();
  const diffMs = target - now;
  const isOverdue = diffMs < 0;
  const absMs = Math.abs(diffMs);

  const totalMins = Math.floor(absMs / 60000);
  const totalHours = Math.floor(absMs / 3600000);
  const totalDays = Math.floor(absMs / 86400000);

  let duration: string | null;
  if (absMs < 60000) {
    duration = null;
  } else if (absMs < 3600000) {
    duration = t('followUps.timeUntil.mins', { n: String(totalMins) });
  } else if (absMs < 86400000) {
    const remMins = totalMins % 60;
    duration =
      remMins > 0
        ? t('followUps.timeUntil.hoursMin', {
            h: String(totalHours),
            m: String(remMins),
          })
        : t('followUps.timeUntil.hours', { n: String(totalHours) });
  } else {
    const remHours = totalHours % 24;
    duration =
      remHours > 0
        ? t('followUps.timeUntil.daysHours', {
            d: String(totalDays),
            h: String(remHours),
          })
        : t('followUps.timeUntil.days', { n: String(totalDays) });
  }

  const label =
    duration == null
      ? t('followUps.timeUntil.now')
      : isOverdue
        ? t('followUps.timeUntil.late', { time: duration })
        : t('followUps.timeUntil.remaining', { time: duration });

  const isSoon = !isOverdue && diffMs < soonThresholdMs;
  return { label, duration, isOverdue, isSoon };
}
