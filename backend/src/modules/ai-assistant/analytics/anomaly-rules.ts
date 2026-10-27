import type {
  HealthArea,
  HealthFinding,
} from '../health/business-health-rules';
import type { BusinessDay } from './business-stats-rules';

/**
 * G'ayrioddiy KUN — statistik qoida, model emas.
 *
 * Kecha (tugagan kun) haftaning O'SHA kuni bilan solishtiriladi (oxirgi 8
 * hafta): gilam yuvishda dushanba va yakshanba umuman boshqa kunlar,
 * shuning uchun «oxirgi 7 kun o'rtachasi» har dushanba yolg'on signal
 * berardi. O'rtacha va standart og'ish emas — MEDIANA va MAD: bitta
 * bayram yoki bitta katta buyurtma bazani buzmasin.
 *
 * Robust z = 0.6745 · (x − mediana) / MAD. |z| ≥ 3.5 — g'ayrioddiy
 * (Iglewicz–Hoaglin chegarasi). MAD 0 bo'lsa (har hafta bir xil son) —
 * mediana atrofida nisbiy farq va mutlaq farq bilan.
 *
 * Kichik namunada hukm yo'q: kamida 6 ta solishtiriladigan hafta va
 * kichik sonlar (mediana 3 dan kichik) e'tiborga olinmaydi — «odatda 1 ta,
 * kecha 3 ta» anomaliya emas.
 */
export type AnomalyMetric =
  | 'ordersCreated'
  | 'revenue'
  | 'itemsWashed'
  | 'ordersCancelled'
  | 'rewashItems';

type MetricDef = {
  area: HealthArea;
  /** Qaysi tomoni yomon: `drop` — kamayish, `spike` — oshish. */
  bad: 'drop' | 'spike';
  /** Hukm uchun eng kichik mediana (yoki shu kungi qiymat — spike'da). */
  minBase: number;
  href: string;
};

export const ANOMALY_METRICS: Record<AnomalyMetric, MetricDef> = {
  ordersCreated: { area: 'sales', bad: 'drop', minBase: 3, href: '/orders' },
  revenue: { area: 'money', bad: 'drop', minBase: 1, href: '/finance/income' },
  itemsWashed: {
    area: 'workshop',
    bad: 'drop',
    minBase: 3,
    href: '/workshop/wash',
  },
  ordersCancelled: { area: 'sales', bad: 'spike', minBase: 3, href: '/orders' },
  rewashItems: { area: 'quality', bad: 'spike', minBase: 3, href: '/rewash' },
};

export const ANOMALY_WEEKS = 8;
export const ANOMALY_MIN_WEEKS = 6;
export const ANOMALY_Z = 3.5;
/** MAD = 0 bo'lganda: shuncha nisbiy farq va kamida shuncha birlik. */
const FLAT_REL = 0.5;

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export type AnomalyResult = {
  metric: AnomalyMetric;
  value: number;
  baseline: number;
  /** Robust z; MAD = 0 bo'lsa `null`. */
  z: number | null;
  weeks: number;
  direction: 'drop' | 'spike';
};

/**
 * `days` — kun bo'yicha tartiblangan qatorlar, OXIRGISI tekshiriladigan
 * kun. Baza — undan 7, 14 … kun oldingi kunlar.
 */
export function detectAnomaly(
  days: BusinessDay[],
  metric: AnomalyMetric,
): AnomalyResult | null {
  if (days.length === 0) return null;
  const def = ANOMALY_METRICS[metric];
  const target = days[days.length - 1];
  const value = Number(target[metric]) || 0;
  const base: number[] = [];
  for (let w = 1; w <= ANOMALY_WEEKS; w += 1) {
    const row = days[days.length - 1 - w * 7];
    if (row) base.push(Number(row[metric]) || 0);
  }
  if (base.length < ANOMALY_MIN_WEEKS) return null;

  const med = median(base);
  const mad = median(base.map((v) => Math.abs(v - med)));
  const direction = value < med ? 'drop' : 'spike';
  if (direction !== def.bad || value === med) return null;
  // Kichik sonlar: kamayishda baza, oshishda shu kun kichik bo'lsa — jim.
  if ((def.bad === 'drop' ? med : value) < def.minBase) return null;

  if (mad > 0) {
    const z = (0.6745 * (value - med)) / mad;
    if (Math.abs(z) < ANOMALY_Z) return null;
    return {
      metric,
      value,
      baseline: med,
      z: round1(z),
      weeks: base.length,
      direction,
    };
  }
  const diff = Math.abs(value - med);
  const rel = med > 0 ? diff / med : Infinity;
  if (rel < FLAT_REL || diff < def.minBase) return null;
  return {
    metric,
    value,
    baseline: med,
    z: null,
    weeks: base.length,
    direction,
  };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

const WEEKDAY_UZ = [
  'yakshanba',
  'dushanba',
  'seshanba',
  'chorshanba',
  'payshanba',
  'juma',
  'shanba',
];

export function weekdayUz(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return WEEKDAY_UZ[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

const METRIC_TEXT: Record<
  AnomalyMetric,
  { name: string; unit: (n: number) => string }
> = {
  ordersCreated: { name: 'yangi buyurtmalar', unit: (n) => `${fmt(n)} ta` },
  revenue: { name: 'tushum', unit: (n) => `${fmt(n)} so‘m` },
  itemsWashed: { name: 'yuvilgan buyumlar', unit: (n) => `${fmt(n)} ta` },
  ordersCancelled: {
    name: 'bekor qilingan buyurtmalar',
    unit: (n) => `${fmt(n)} ta`,
  },
  rewashItems: {
    name: 'qayta yuvishga qaytganlar',
    unit: (n) => `${fmt(n)} ta`,
  },
};

function fmt(n: number): string {
  return Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

const MONTHS_UZ = [
  'yanvar',
  'fevral',
  'mart',
  'aprel',
  'may',
  'iyun',
  'iyul',
  'avgust',
  'sentabr',
  'oktabr',
  'noyabr',
  'dekabr',
];

/** «2026-10-26» → «26-oktabr, dushanba». */
export function dayLabelUz(day: string): string {
  const [, m, d] = day.split('-').map(Number);
  return `${d}-${MONTHS_UZ[m - 1]}, ${weekdayUz(day)}`;
}

/** Topilma — `business_findings` ga boshqa tekshiruvlar bilan bir xil yo'l. */
export function anomalyFinding(r: AnomalyResult, day: string): HealthFinding {
  const def = ANOMALY_METRICS[r.metric];
  const text = METRIC_TEXT[r.metric];
  const weekday = weekdayUz(day);
  const strong = r.z == null ? false : Math.abs(r.z) >= 5;
  const verb =
    r.direction === 'drop' ? 'odatdagidan ancha kam' : 'odatdagidan ancha ko‘p';
  return {
    id: `anomaly_${r.metric}`,
    area: def.area,
    severity: strong ? 'critical' : 'warning',
    title: `Kecha ${text.name} ${verb}: ${text.unit(r.value)}`,
    facts: [
      // «mediana» — statistika atamasi; rahbarga «odatda» yetarli.
      `Odatda ${weekday} kunlari ${text.unit(r.baseline)} bo‘ladi (oxirgi ${r.weeks} haftadagi ${weekday}lar bo‘yicha)`,
      `Sana: ${dayLabelUz(day)}`,
    ],
    action:
      r.direction === 'drop'
        ? 'Sababini aniqlang: dam olish, xodim yetishmasligi, texnik nosozlik yoki mijozlar kamaygani. Bir martalik bo‘lsa — e’tibor bermasangiz ham bo‘ladi.'
        : 'Shu kungi yozuvlarni ko‘rib chiqing: bitta sabab (xodim, mijoz, xizmat) takrorlanayotgan bo‘lsa — o‘sha joydan boshlang.',
    href: def.href,
  };
}
