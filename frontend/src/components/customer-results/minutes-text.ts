import type { useTranslation } from '@/i18n';

type T = ReturnType<typeof useTranslation>['t'];

/** «12 daq», «1 soat 5 daq». */
export function minutesText(min: number | null, t: T): string {
  if (min == null) return '—';
  const m = Math.round(min);
  if (m < 60) return t('reports.leadFunnel.minutes', { count: m });
  // Sutkadan oshsa — kun bilan («71 soat» emas, «2 kun 23 soat»).
  if (m >= 1440) {
    // Avval soatga yaxlitlanadi: «2 kun 24 soat» chiqmasin.
    const total = Math.round(m / 60);
    const days = Math.floor(total / 24);
    const hours = total % 24;
    return hours
      ? t(`customerResults.time.daysHours`, { days, hours })
      : t(`customerResults.time.days`, { count: days });
  }
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest
    ? t('reports.leadFunnel.hoursMinutes', { hours: h, minutes: rest })
    : t('reports.leadFunnel.hours', { count: h });
}

