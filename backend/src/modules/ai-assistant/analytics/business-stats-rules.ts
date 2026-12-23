/**
 * Kunlik ko'rsatkichlardan DAVR xulosasi — sof funksiyalar (SQL yo'q).
 *
 * Nisbatlar (o'rtacha chek, vaqtida %, qayta yuvish %) kun nisbatlarining
 * o'rtachasi EMAS, davr yig'indilaridan hisoblanadi: 1 buyurtmali kunning
 * «100%» i 40 buyurtmali kun bilan teng og'irlikda turmasin. Namuna kichik
 * bo'lsa foiz `null` — «1 tadan 1 tasi = 100%» hukm emas (business-health
 * qoidasi bilan bir xil).
 */
export type BusinessDay = {
  day: string;
  revenue: number;
  expenses: number;
  ordersCreated: number;
  ordersCancelled: number;
  ordersReturning: number;
  ordersCompleted: number;
  completedAmount: number;
  /** Muddati shu kuni kelgan buyurtmalar va ulardan vaqtida tayyor bo'lgani. */
  promisedCompleted: number;
  onTimeCompleted: number;
  leadHoursSum: number;
  leadCount: number;
  leadHoursMedian: number | null;
  itemsWashed: number;
  rewashItems: number;
  areaWashed: number;
  newCustomers: number;
};

/** Foiz hukm qilinadigan eng kichik namuna. */
export const MIN_RATE_SAMPLE = 5;

export function emptyDay(day: string): BusinessDay {
  return {
    day,
    revenue: 0,
    expenses: 0,
    ordersCreated: 0,
    ordersCancelled: 0,
    ordersReturning: 0,
    ordersCompleted: 0,
    completedAmount: 0,
    promisedCompleted: 0,
    onTimeCompleted: 0,
    leadHoursSum: 0,
    leadCount: 0,
    leadHoursMedian: null,
    itemsWashed: 0,
    rewashItems: 0,
    areaWashed: 0,
    newCustomers: 0,
  };
}

/** `from` … `to` (ikkalasi ham kiradi), `YYYY-MM-DD`. */
export function enumerateDays(from: string, to: string): string[] {
  const out: string[] = [];
  const end = Date.parse(`${to}T00:00:00Z`);
  for (
    let t = Date.parse(`${from}T00:00:00Z`);
    t <= end && out.length < 1000;
    t += 86_400_000
  ) {
    out.push(new Date(t).toISOString().slice(0, 10));
  }
  return out;
}

export function shiftDay(day: string, delta: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + delta * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

/** Bir nechta so'rov natijasini kunlar bo'yicha birlashtiradi (bo'sh kun — nol). */
export function mergeDays(
  days: string[],
  parts: Array<Array<Partial<BusinessDay> & { day: string }>>,
): BusinessDay[] {
  const map = new Map(days.map((d) => [d, emptyDay(d)]));
  for (const part of parts) {
    for (const row of part) {
      const target = map.get(row.day);
      if (target) Object.assign(target, row);
    }
  }
  return days.map((d) => map.get(d) as BusinessDay);
}

const rate = (part: number, whole: number, min = MIN_RATE_SAMPLE) =>
  whole >= min ? Math.round((part / whole) * 1000) / 10 : null;

export type PeriodSummary = {
  days: number;
  revenue: number;
  expenses: number;
  ordersCreated: number;
  ordersCompleted: number;
  /** O'rtacha chek — yopilgan buyurtmalar bo'yicha. */
  avgCheck: number | null;
  /** Muddatida tayyor bo'lgan %, muddati shu davrda kelganlardan (`due-orders.util`). */
  onTimePct: number | null;
  /** O'rtacha bajarilish vaqti, soat. */
  leadHoursAvg: number | null;
  rewashPct: number | null;
  cancelPct: number | null;
  /** Qaytgan mijozlar ulushi — shu davrda ochilgan, bekor qilinmagan buyurtmalardan. */
  returningPct: number | null;
  newCustomers: number;
  areaWashed: number;
  itemsWashed: number;
};

export function summarizePeriod(rows: BusinessDay[]): PeriodSummary {
  const sum = (key: keyof BusinessDay) =>
    rows.reduce((acc, r) => acc + (Number(r[key]) || 0), 0);
  const ordersCompleted = sum('ordersCompleted');
  const ordersCreated = sum('ordersCreated');
  const leadCount = sum('leadCount');
  const itemsWashed = sum('itemsWashed');
  return {
    days: rows.length,
    revenue: round2(sum('revenue')),
    expenses: round2(sum('expenses')),
    ordersCreated,
    ordersCompleted,
    avgCheck:
      ordersCompleted > 0
        ? Math.round(sum('completedAmount') / ordersCompleted)
        : null,
    onTimePct: rate(sum('onTimeCompleted'), sum('promisedCompleted')),
    leadHoursAvg:
      leadCount >= MIN_RATE_SAMPLE
        ? Math.round((sum('leadHoursSum') / leadCount) * 10) / 10
        : null,
    rewashPct: rate(sum('rewashItems'), itemsWashed, 10),
    cancelPct: rate(sum('ordersCancelled'), ordersCreated),
    // Bekor qilingani suratda yo'q — maxrajda ham bo'lmasin («Hisobotlar»
    // dagi `repeatRate` bilan bir xil: ilgari 89% va 94,5% chiqardi).
    returningPct: rate(
      sum('ordersReturning'),
      ordersCreated - sum('ordersCancelled'),
    ),
    newCustomers: sum('newCustomers'),
    areaWashed: round2(sum('areaWashed')),
    itemsWashed,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
