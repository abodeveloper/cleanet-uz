import type { TranslationParams } from '@/i18n/types';

// O'zbekiston vaqti (UTC+5) — backend bilan bir xil.
const BUSINESS_OFFSET_MS = 5 * 60 * 60 * 1000;

type TFn = (key: string, params?: TranslationParams) => string;

function pad(v: number): string {
  return String(v).padStart(2, '0');
}

/**
 * Qolgan/o'tgan vaqt tilga mos matnda: «45 daqiqa», «1 soat 20 daqiqa»,
 * «1 kun 15 soat».
 *
 * Sutkadan oshganda soatlab sanash o'qilmaydi («39 soat 25 daqiqa»), shuning
 * uchun kun birligi qo'shiladi va eng katta ikkita birlik ko'rsatiladi.
 */
export function formatRemaining(minutes: number, t: TFn): string {
  const m = Math.max(1, Math.round(minutes));
  if (m < 60) return t('notif.fmt.minutes', { n: m });
  const totalHours = Math.floor(m / 60);
  if (totalHours < 24) {
    const rem = m % 60;
    return rem === 0
      ? t('notif.fmt.hours', { n: totalHours })
      : t('notif.fmt.hoursMinutes', { h: totalHours, m: rem });
  }
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  return hours === 0
    ? t('notif.fmt.days', { n: days })
    : t('notif.fmt.daysHours', { d: days, h: hours });
}

/** Soat va daqiqa, kunga aylantirmasdan: «24 soat», «1 soat 30 daqiqa». */
export function formatHours(minutes: number, t: TFn): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return t('notif.fmt.minutes', { n: m });
  return m
    ? t('notif.fmt.hoursMinutes', { h, m })
    : t('notif.fmt.hours', { n: h });
}

// Belgilangan vaqt: "Bugun 21:00" / "Ertaga 09:00" / to'liq sana+vaqt.
export function whenLabel(
  iso: string,
  t: TFn,
  formatDateTime: (v: string) => string,
): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;

  const bd = new Date(date.getTime() + BUSINESS_OFFSET_MS);
  const now = new Date(Date.now() + BUSINESS_OFFSET_MS);
  const key = (d: Date) =>
    `${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}`;
  const tomorrow = new Date(now.getTime() + 24 * 3600_000);
  const time = `${pad(bd.getUTCHours())}:${pad(bd.getUTCMinutes())}`;

  if (key(bd) === key(now)) return `${t('notif.fmt.today')} ${time}`;
  if (key(bd) === key(tomorrow)) return `${t('notif.fmt.tomorrow')} ${time}`;
  return formatDateTime(iso);
}
