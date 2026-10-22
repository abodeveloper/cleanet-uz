import type { VehicleMonthReport } from '../types';

export type VehicleReportTone = 'ok' | 'warn' | 'muted';

/** Xulosa ostidagi qator — kalit va parametr (matn ekranda, tilda). */
export interface VehicleReportIssue {
  key: 'overspeed' | 'afterHours' | 'powerCut' | 'unassigned';
  count: number;
}

/**
 * Oy xulosasi — avval SO'Z, raqamlar uning isboti. Muammo: qoida
 * buzilishlari va hech kim belgilanmagan paytdagi yurish (ruxsatsiz
 * foydalanish bo'lishi mumkin — yashirilmaydi). Web va mobil ulashadi.
 */
export function vehicleReportVerdict(r: VehicleMonthReport): {
  tone: VehicleReportTone;
  empty: boolean;
  activeVehicles: number;
  issues: VehicleReportIssue[];
} {
  const activeVehicles = r.vehicles.filter((v) => v.distanceKm > 0).length;
  const issues: VehicleReportIssue[] = (
    [
      { key: 'overspeed', count: r.totals.overspeed },
      { key: 'afterHours', count: r.totals.afterHours },
      { key: 'powerCut', count: r.totals.powerCut },
      { key: 'unassigned', count: r.totals.unassignedKm },
    ] as VehicleReportIssue[]
  ).filter((i) => i.count > 0);
  const empty = activeVehicles === 0;
  return { tone: empty ? 'muted' : issues.length ? 'warn' : 'ok', empty, activeVehicles, issues };
}

/** `YYYY-MM` ga oy qo'shadi. */
export function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}
