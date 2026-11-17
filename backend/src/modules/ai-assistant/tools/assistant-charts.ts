/**
 * Javob ostidagi GRAFIK — tool natijasidan, model matnidan EMAS: model raqam
 * to'qiy olmasin, grafik esa sahifadagi hisobot bilan bir xil bo'lsin.
 * Faqat ko'rsatishga arziydigan joyda: kunlik trend (≥ 3 kun), xizmatlar va
 * xodimlar solishtirmasi (≥ 2 qator). Sof.
 */
import type { BusinessDay } from '../analytics/business-stats-rules';

export type AssistantChartUnit = 'som' | 'count';

export type AssistantChart = {
  kind: 'line' | 'bar';
  title: string;
  unit: AssistantChartUnit;
  points: Array<{ label: string; value: number }>;
};

const MIN_TREND_DAYS = 3;
const MAX_BARS = 8;

/** `2026-11-14` → `14.11`. */
const dayLabel = (day: string) => `${day.slice(8, 10)}.${day.slice(5, 7)}`;

/**
 * Kunlik trend: rahbarga tushum, menejerga yangi buyurtmalar. Tushum
 * davr bo'yi nol bo'lsa — buyurtmalar; ikkalasi ham nol bo'lsa grafik YO'Q
 * (nol chiziq hech narsa aytmaydi, matn «0» deydi).
 */
export function trendChart(
  days: BusinessDay[],
  money: boolean,
): AssistantChart | null {
  if (days.length < MIN_TREND_DAYS) return null;
  const hasRevenue = money && days.some((d) => d.revenue > 0);
  if (!hasRevenue && !days.some((d) => d.ordersCreated > 0)) return null;
  return {
    kind: 'line',
    title: hasRevenue ? 'Kunlik tushum' : 'Kunlik yangi buyurtmalar',
    unit: hasRevenue ? 'som' : 'count',
    points: days.map((d) => ({
      label: dayLabel(d.day),
      value: hasRevenue ? d.revenue : d.ordersCreated,
    })),
  };
}

export function servicesChart(
  rows: Array<{ name: string; revenue: number | string }>,
): AssistantChart | null {
  const points = rows
    .map((r) => ({ label: r.name, value: Number(r.revenue) || 0 }))
    .filter((p) => p.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, MAX_BARS);
  if (points.length < 2) return null;
  return {
    kind: 'bar',
    title: 'Xizmatlar bo‘yicha tushum',
    unit: 'som',
    points,
  };
}

export function staffChart(
  rows: Array<{ workerName: string; workCount: number | string }>,
): AssistantChart | null {
  const points = rows
    .map((r) => ({ label: r.workerName, value: Number(r.workCount) || 0 }))
    .filter((p) => p.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, MAX_BARS);
  if (points.length < 2) return null;
  return {
    kind: 'bar',
    title: 'Xodimlar bajargan ish (KPI)',
    unit: 'count',
    points,
  };
}

/**
 * Grafik YO'Q javobda modelning «Grafik pastda: …» kabi gapini olib
 * tashlaydi. Model buni oldingi javob naqshidan ko'chirardi (suhbatda
 * oldingi javob ostida grafik bo'lgan), ekranda esa hech narsa chiqmasdi.
 * Faqat grafik haqidagi BUTUN qator yoki gap — boshqa matnga tegilmaydi.
 */
const PHANTOM_CHART_LINE =
  /^\s*(?:[-*•]\s+)?[^\n]*\b(?:grafik|diagramma)\w*\b[^\n]*\b(?:pastda|quyida|ostida)\b[^\n]*$/i;

export function dropPhantomChartLines(text: string, hasCharts: boolean): string {
  if (hasCharts) return text;
  return text
    .split('\n')
    .filter((line) => !PHANTOM_CHART_LINE.test(line))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
