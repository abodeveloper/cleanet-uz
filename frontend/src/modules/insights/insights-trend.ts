import type { InsightDay, InsightsForecast } from './types';

/**
 * «Tahlil» grafiklari uchun sof hisob (web va mobil). Raqamlarni server
 * beradi, bu yerda faqat chizish shakliga keltiriladi.
 */
export type TrendMetric = 'ordersCreated' | 'revenue';

export type TrendPoint = {
  day: string;
  /** Shu davr haqiqati (tugagan kunlar). */
  actual: number | null;
  /** O'tgan teng davrning o'sha tartibdagi kuni (punktir). */
  previous: number | null;
  /** Prognoz chizig'i va uning 80% oralig'i. */
  forecast: number | null;
  band: [number, number] | null;
};

/** Grafikda ko'rsatiladigan prognoz kunlari. */
export const TREND_FORECAST_DAYS = 7;

function shiftYmd(day: string, delta: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

/**
 * Bugun hali tugamagan: uning yarim raqami grafikda «keskin tushish»
 * bo'lib ko'rinardi. Shuning uchun haqiqat KECHA bilan tugaydi, bugundan
 * prognoz boshlanadi (server ham prognozni bugundan beradi).
 */
export function trendPoints(
  // Eski server `days` / `previous.days` / `daily` ni yubormaydi — grafik
  // bo'sh qoladi, sahifa yiqilmaydi.
  days: InsightDay[] | undefined,
  previousDays: InsightDay[] | undefined,
  metric: TrendMetric,
  today: string,
  forecast?: InsightsForecast['metrics'][number],
): TrendPoint[] {
  const value = (d: InsightDay | undefined) =>
    d == null ? null : (d[metric] ?? null);
  const done = (days ?? []).filter((d) => d.day < today);
  const points: TrendPoint[] = done.map((d, i) => ({
    day: d.day,
    actual: value(d),
    previous: value(previousDays?.[i]),
    forecast: null,
    band: null,
  }));
  if (!forecast?.daily?.length) return points;

  // Prognoz chizig'i haqiqatning oxirgi nuqtasidan uzilmasin.
  const last = points[points.length - 1];
  if (last && last.actual != null) {
    last.forecast = last.actual;
    last.band = [last.actual, last.actual];
  }
  forecast.daily.slice(0, TREND_FORECAST_DAYS).forEach((r, i) => {
    points.push({
      day: shiftYmd(today, i),
      actual: null,
      previous: null,
      forecast: r.value,
      band: [r.low, r.high],
    });
  });
  return points;
}

export type SparkMetric =
  | 'revenue'
  | 'ordersCompleted'
  | 'onTime'
  | 'rewash'
  | 'cancel'
  | 'ordersCreated';

/**
 * Kartadagi kichik chiziq uchun kunlik qatorlar. Foizda namuna yo'q kun
 * (`null`) chizilmaydi — 0 bo'lib ko'rinsa yolg'on tushish bo'lardi.
 */
export function sparkSeries(
  days: InsightDay[] | undefined,
  metric: SparkMetric,
  today: string,
): Array<number | null> {
  return (days ?? [])
    .filter((d) => d.day < today)
    .map((d) => {
      switch (metric) {
        case 'revenue':
          return d.revenue;
        case 'ordersCompleted':
          return d.ordersCompleted;
        case 'ordersCreated':
          return d.ordersCreated;
        case 'onTime':
          return d.promisedCompleted > 0
            ? (d.onTimeCompleted / d.promisedCompleted) * 100
            : null;
        case 'rewash':
          return d.itemsWashed > 0
            ? (d.rewashItems / d.itemsWashed) * 100
            : null;
        case 'cancel':
          return d.ordersCreated > 0
            ? (d.ordersCancelled / d.ordersCreated) * 100
            : null;
      }
    });
}
