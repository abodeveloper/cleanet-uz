import { formatDurationMinutes } from '../../lib/stage-duration';
import type { ForecastLine, LateReasonRow, WorkshopForecast, WorkshopWeek } from './api/operations.api';

/**
 * «KEYINGI KUNLAR» va «TAHLIL» matnlari (egasi, 2026-12-23). Hisob va sabab —
 * serverda (`workshop-forecast.ts`, `workshop-flow.ts`); bu yerda faqat so'z.
 */

type T = (key: string, params?: Record<string, string | number>) => string;

const F = 'workshopOverview.forecast';
const W = 'workshopWeek';
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** `day` — ogohlantirish kuni: «Ertaga» yoki «24-dekabr kuni». */
export function forecastWarningText(
  line: ForecastLine,
  opts: { lineName: string | null; day: string; tomorrow: boolean },
  t: T,
): { title: string; detail: string } | null {
  const { warning, usual } = line;
  if (!warning || usual === null) return null;
  const item = warning.kindName?.toLowerCase() ?? t(`${F}.item`);
  const params = { day: opts.day, line: opts.lineName ?? '', count: warning.count, item, usual, excess: warning.excess };
  // «Ertaga» deb faqat ertangi kun: juma kuni keyingi ustun — dushanba.
  const advice = warning.advice === 'today' && !opts.tomorrow ? 'todayLater' : warning.advice;
  return {
    title: upper(t(`${F}.${opts.lineName ? 'title' : 'titleAll'}`, params)),
    detail: t(`${F}.advice.${advice}`, params),
  };
}

/**
 * Keyingi kunlar bo'sh, lekin BUGUN ortiqcha bo'lsa — ikkalasi ham aytiladi.
 * Yashil belgili «oshmaydi» gapi «22 ta, 16 tasi ortiqcha» ustida turardi (2026-12-23).
 */
export function forecastCalmText(forecast: WorkshopForecast, t: T): { text: string; calm: boolean } {
  const count = forecast.lines.reduce((sum, l) => sum + (l.usual === null ? 0 : Math.max(0, (l.counts[0] ?? 0) - l.usual)), 0);
  return count ? { text: t(`${F}.calmButToday`, { count }), calm: false } : { text: t(`${F}.calm`), calm: true };
}

/** Hamma bo'limda «odatda» noma'lum bo'lsa — necha kun yig'ilgani; aks holda `null`. */
export function forecastProgress(forecast: WorkshopForecast): { known: number; left: number } | null {
  if (forecast.lines.some((l) => l.usual !== null)) return null;
  const known = Math.max(0, ...forecast.lines.map((l) => l.daysKnown));
  return { known, left: forecast.minDays - known };
}

/** 199 tadan 198 tasi — «99 foiz»: bittasi kechikkan bo'lsa «100» yozilmaydi. */
export function onTimePercent(w: { total: number; onTime: number }): number | null {
  if (!w.total) return null;
  const percent = Math.round((w.onTime / w.total) * 100);
  return w.onTime < w.total ? Math.min(99, percent) : percent;
}

/** `name` — «O‘tgan hafta», «Bu hafta» yoki «7–12-dekabr haftasida». */
export function weekVerdict(data: WorkshopWeek, name: string, t: T): { title: string; text: string } {
  const { flow, onTime } = data;
  const V = `${W}.verdict`;
  const [prev, now] = onTime.slice(-2);
  const grew = flow.after - flow.before;
  if (!flow.arrived && !flow.finished && !now?.total) {
    return { title: t(`${V}.empty`, { week: name }), text: '' };
  }
  const percent = now ? onTimePercent(now) : null;
  const before = prev ? onTimePercent(prev) : null;
  const parts = [
    t(`${V}.flow`, { arrived: flow.arrived, finished: flow.finished }),
    flow.removed ? t(`${V}.removed`, { count: flow.removed }) : null,
    percent === null
      ? null
      : before === null
        ? t(`${V}.onTime`, { percent })
        : t(`${V}.${before === percent ? 'onTimeSame' : 'onTimeBefore'}`, { percent, before }),
  ];
  return {
    title: t(`${V}.${grew > 0 ? 'grew' : grew < 0 ? 'fell' : 'even'}`, { week: name, count: Math.abs(grew) }),
    text: parts.filter(Boolean).join(' '),
  };
}

const reasonKey = (row: Pick<LateReasonRow, 'type' | 'job'>) =>
  row.type === 'wait' || row.type === 'slow' ? `${row.type}.${row.job}` : row.type;

export function lateReasonText(row: LateReasonRow, t: T): { title: string; detail: string } {
  const R = `${W}.reasons`;
  const time = (m: number) => formatDurationMinutes(m, t);
  const title = upper(t(`${R}.title.${reasonKey(row)}`, { work: row.workName ?? '' }));
  if (row.minutes === null) return { title, detail: t(`${R}.detail.${row.type}`) };
  // Bitta buyurtmada «o‘rtacha» deyilmaydi: bu aniq son.
  const avg = row.orders.length > 1 ? 'Avg' : '';
  const params = {
    time: time(row.minutes),
    usual: row.usual === null ? '' : time(row.usual),
    item: row.kindName?.toLowerCase() ?? t(`${F}.item`),
  };
  return { title, detail: upper(t(`${R}.detail.${row.type}${avg}${row.usual === null ? 'Plain' : ''}`, params)) };
}

/** Qator ostidagi gap: qaysi buyum, qancha turgan. */
export function lateOrderText(
  row: Pick<LateReasonRow, 'type' | 'job'>,
  order: LateReasonRow['orders'][number],
  t: T,
): { item: string | null; late: string } {
  const R = `${W}.reasons`;
  const name = order.kindName ? `${order.kindName} ${order.shortId ?? ''}`.trim() : null;
  const time = order.minutes === null ? null : formatDurationMinutes(order.minutes, t);
  const verb = row.type === 'wait' ? (row.job === 'dry' ? 'dry' : 'wait') : row.type === 'slow' ? 'slow' : 'short';
  return {
    item: name && time ? t(`${R}.item.${verb}`, { item: name, time }) : name,
    late: t(`${R}.${order.open ? 'lateOpen' : 'late'}`, { time: formatDurationMinutes(order.lateMinutes, t) }),
  };
}
