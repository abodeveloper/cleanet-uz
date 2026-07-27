import type { CompensationPlan } from '@/modules/payroll';
import { formatMoney } from '@/lib/utils';

type TFn = (key: string, params?: Record<string, string | number>) => string;

/** Xodim ish haqi rejasi — oddiy matn qatorlari. */
export function compensationPlanLines(plan: CompensationPlan, t: TFn): string[] {
  const r = plan.resolved;
  const role = plan.workerRole;
  const lines: string[] = [];

  if (r.wageType === 'daily') {
    lines.push(t('myReports.planDaily', { rate: formatMoney(r.dailyRate) }));
  } else if (r.baseMonthly > 0) {
    lines.push(
      t('myReports.planMonthly', { amount: formatMoney(r.baseMonthly) }),
    );
  } else {
    lines.push(t('myReports.planNoBase'));
  }

  if (role === 'washer' || role === 'packager') {
    if (r.payModel === 'percent' && r.percent > 0) {
      lines.push(t('myReports.planPercent', { pct: r.percent }));
    } else if (plan.serviceRates?.length) {
      // Tarif har xizmatda alohida — quyidagi ro'yxatda ko'rsatiladi.
      lines.push(t('myReports.planByService'));
    }
  } else if (role === 'driver') {
    if (r.driverPickupPercent > 0)
      lines.push(
        t('myReports.planPickupPct', { pct: r.driverPickupPercent }),
      );
    if (r.driverDeliveryPercent > 0)
      lines.push(
        t('myReports.planDeliveryPct', { pct: r.driverDeliveryPercent }),
      );
  } else if (role === 'operator') {
    if (r.operatorCommissionPercent > 0)
      lines.push(
        t('myReports.planOpCommission', {
          pct: r.operatorCommissionPercent,
        }),
      );
    if (r.operatorPerOrder > 0)
      lines.push(
        t('myReports.planOpPerOrder', {
          amount: formatMoney(r.operatorPerOrder),
        }),
      );
  }

  if (lines.length <= 1 && r.baseMonthly <= 0 && r.dailyRate <= 0) {
    lines.push(t('myReports.planAskAdmin'));
  }

  return lines;
}
