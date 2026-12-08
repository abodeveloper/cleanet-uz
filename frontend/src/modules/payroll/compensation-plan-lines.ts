import type { CompensationPlan } from '@/modules/payroll';
import { formatMoney } from '@/lib/utils';

type TFn = (key: string, params?: Record<string, string | number>) => string;

export type PlanWorkKind = 'percent' | 'fixed' | 'service' | 'info';

export interface PlanWorkHighlight {
  /** Asosiy qiymat (masalan «10» yoki «5 000»). */
  value: string;
  /** Qiymat yonidagi birlik («%», «so‘m»). */
  unit?: string;
  /** Qisqa sarlavha («Olib kelish»). */
  caption: string;
  /** Kichik izoh («buyurtmadan»). */
  note?: string;
}

export interface PlanWorkItem {
  text: string;
  kind: PlanWorkKind;
  highlight?: PlanWorkHighlight;
}

/** Xodim ish haqi rejasi — oddiy matn qatorlari (asosiy + ish). */
export function compensationPlanLines(plan: CompensationPlan, t: TFn): string[] {
  const r = plan.resolved;
  const lines: string[] = [];

  if (r.wageType === 'none') {
    lines.push(t('myReports.planWorkOnly'));
  } else if (r.wageType === 'daily') {
    lines.push(
      r.dailyRate > 0
        ? t('myReports.planDaily', { rate: formatMoney(r.dailyRate) })
        : t('myReports.planNoBase'),
    );
  } else if (r.baseMonthly > 0) {
    lines.push(
      t('myReports.planMonthly', { amount: formatMoney(r.baseMonthly) }),
    );
  } else {
    lines.push(t('myReports.planNoBase'));
  }

  for (const item of compensationPlanWorkItems(plan, t)) {
    lines.push(item.text);
  }

  const hasBase =
    r.wageType === 'daily' ? r.dailyRate > 0 : r.baseMonthly > 0;
  if (r.wageType !== 'none' && !hasBase && lines.length <= 1) {
    lines.push(t('myReports.planAskAdmin'));
  }

  return lines;
}

/** Qo‘shimcha ishlar: «Dazmol: Parda — 3 000 so‘m/dona». */
export const extraWorkItems = (plan: CompensationPlan, t: TFn): PlanWorkItem[] =>
  (plan.workRates ?? []).map((w) => ({
    text: `${w.name} — ${formatMoney(w.rate)}/${t(`services.units.${w.unitType}`)}`,
    kind: 'fixed' as const,
  }));

/** Faqat ish bo‘yicha tariflar — ikon turi bilan. */
export function compensationPlanWorkItems(
  plan: CompensationPlan,
  t: TFn,
): PlanWorkItem[] {
  const r = plan.resolved;
  const role = plan.workerRole;
  const items: PlanWorkItem[] = [];

  if (
    r.workRatesEnabled === false ||
    plan.workRatesEnabled === false
  ) {
    items.push({
      text: t('myReports.planBaseOnly'),
      kind: 'info',
    });
    return items;
  }

  if (
    role === 'washer' ||
    role === 'packager' ||
    role === 'on_site_washer'
  ) {
    // Sex ishi — faqat xizmat bo'yicha birlik tarifi («narx ulushi» yo'q).
    if (plan.serviceRates?.length) {
      items.push({
        text:
          plan.inheritRates === false
            ? t('myReports.planByServiceCustom')
            : t('myReports.planByService'),
        kind: 'service',
      });
    }
  } else if (role === 'driver') {
    if (r.driverPickupPercent > 0) {
      items.push({
        text: t('myReports.planPickupPct', { pct: r.driverPickupPercent }),
        kind: 'percent',
        highlight: {
          value: String(r.driverPickupPercent),
          unit: '%',
          caption: t('myReports.planPickupShort'),
          note: t('myReports.planFromOrder'),
        },
      });
    }
    if (r.driverDeliveryPercent > 0) {
      items.push({
        text: t('myReports.planDeliveryPct', { pct: r.driverDeliveryPercent }),
        kind: 'percent',
        highlight: {
          value: String(r.driverDeliveryPercent),
          unit: '%',
          caption: t('myReports.planDeliveryShort'),
          note: t('myReports.planFromOrder'),
        },
      });
    }
    // Safar summasi — foizdan alohida qator: u safar kuni yoziladi.
    if (r.driverPickupFee > 0) {
      items.push({
        text: t('myReports.planPickupFee', {
          amount: formatMoney(r.driverPickupFee),
        }),
        kind: 'fixed',
        highlight: {
          value: formatMoney(r.driverPickupFee),
          caption: t('myReports.planPickupFeeShort'),
        },
      });
    }
    if (r.driverDeliveryFee > 0) {
      items.push({
        text: t('myReports.planDeliveryFee', {
          amount: formatMoney(r.driverDeliveryFee),
        }),
        kind: 'fixed',
        highlight: {
          value: formatMoney(r.driverDeliveryFee),
          caption: t('myReports.planDeliveryFeeShort'),
        },
      });
    }
  } else if (role === 'operator') {
    if (r.operatorCommissionPercent > 0) {
      items.push({
        text: t('myReports.planOpCommission', {
          pct: r.operatorCommissionPercent,
        }),
        kind: 'percent',
        highlight: {
          value: String(r.operatorCommissionPercent),
          unit: '%',
          caption: t('myReports.planOpCommissionShort'),
          note: t('myReports.planFromOrder'),
        },
      });
    }
    if (r.operatorPerOrder > 0) {
      items.push({
        text: t('myReports.planOpPerOrder', {
          amount: formatMoney(r.operatorPerOrder),
        }),
        kind: 'fixed',
        highlight: {
          value: formatMoney(r.operatorPerOrder),
          caption: t('myReports.planOpPerOrderShort'),
        },
      });
    }
  }

  items.push(...extraWorkItems(plan, t));

  if (items.length === 0 && r.baseMonthly <= 0 && r.dailyRate <= 0) {
    items.push({
      text: t('myReports.planAskAdmin'),
      kind: 'info',
    });
  }

  return items;
}
