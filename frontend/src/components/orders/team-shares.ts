/** Jamoa ish ulushi (foiz) yordamchilari. */

export type PercentMap = Record<string, number>;

export type TeamShareRow = {
  workerId: string;
  fullName: string;
  isLead?: boolean;
};

export function equalPercents(ids: string[]): PercentMap {
  const n = ids.length;
  if (n === 0) return {};
  const base = Math.floor(10000 / n) / 100;
  const map: PercentMap = {};
  let sum = 0;
  ids.forEach((id, i) => {
    if (i === n - 1) {
      map[id] = Math.round((100 - sum) * 100) / 100;
    } else {
      map[id] = base;
      sum += base;
    }
  });
  return map;
}

export function parsePercentInput(raw: string): number | null {
  const cleaned = raw.replace(',', '.').replace(/[^\d.]/g, '');
  if (cleaned === '') return 0;
  const n = Number(cleaned);
  if (Number.isNaN(n)) return null;
  return Math.min(100, Math.max(0, Math.round(n * 10) / 10));
}

export function percentSum(ids: string[], percents: PercentMap): number {
  return (
    Math.round(
      ids.reduce((acc, id) => acc + (percents[id] ?? 0), 0) * 100,
    ) / 100
  );
}

export function sharesSumOk(sum: number): boolean {
  return Math.abs(sum - 100) <= 0.05;
}

export function toSharePayload(
  ids: string[],
  percents: PercentMap,
): { workerId: string; percent: number }[] {
  return ids.map((workerId) => ({
    workerId,
    percent: percents[workerId] ?? 0,
  }));
}
