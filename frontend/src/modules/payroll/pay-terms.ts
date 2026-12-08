import type { CompensationPlan } from './types';
import { compensationPlanWorkItems, extraWorkItems } from './compensation-plan-lines';
import { resolvePayStructure, type PayStructure } from './pay-structure';
import { mergePayoutParts, payoutPartLabelKey } from './payout-rhythm';

type TFn = (key: string, params?: Record<string, string | number>) => string;

/**
 * «Maosh sharti» matni — hisob sahifasining boshida (web va mobil ulashadi).
 * Xodim NIMA uchun pul oladi: asosiy maosh (oylik/kunlik) va ish tariflari
 * (sexda — xizmat bo'yicha, haydovchi/operatorda — foiz). To'liq tarif
 * kartasi xodim sahifasida; bu uning bir-ikki qatorlik xulosasi.
 */
export function payTermsLines(
  plan: CompensationPlan,
  t: TFn,
  opts: {
    money: (v: number) => string;
    number: (v: number) => string;
    unitLabel: (unit: string) => string;
  },
): { structure: PayStructure | null; lines: string[] } {
  const r = plan.resolved;
  const workOn = (r.workRatesEnabled ?? plan.workRatesEnabled) !== false;
  const lines: string[] = [];

  if (r.wageType === 'daily_fixed' && r.dailyRate > 0) {
    lines.push(t('payroll.statement.terms.baseDailyFixed', { amount: opts.money(r.dailyRate) }));
  } else if (r.wageType === 'daily' && r.dailyRate > 0) {
    lines.push(t('payroll.statement.terms.baseDaily', { amount: opts.money(r.dailyRate) }));
  } else if (r.wageType === 'monthly' && r.baseMonthly > 0) {
    lines.push(t('payroll.statement.terms.baseMonthly', { amount: opts.money(r.baseMonthly) }));
  }

  if (workOn) {
    const role = plan.workerRole;
    const sexRole =
      role === 'washer' || role === 'packager' || role === 'on_site_washer';
    if (sexRole && plan.serviceRates?.length) {
      const rates = plan.serviceRates.filter((x) => x.rate > 0 || (x.packRate ?? 0) > 0);
      const shown = rates.slice(0, 3).map((x) => {
        const unit = opts.unitLabel(x.unitType);
        const parts = [
          x.rate > 0 ? `${opts.number(x.rate)}/${unit}` : null,
          (x.packRate ?? 0) > 0
            ? `${t('compensationPlan.sidePack')} ${opts.number(x.packRate ?? 0)}/${unit}`
            : null,
        ].filter(Boolean);
        return `${x.serviceName} ${parts.join(', ')}`;
      });
      if (shown.length) {
        lines.push(
          t('payroll.statement.terms.serviceRates', { list: shown.join(' · ') }) +
            (rates.length > 3
              ? ` ${t('payroll.statement.terms.more', { count: rates.length - 3 })}`
              : ''),
        );
      }
      for (const item of extraWorkItems(plan, t)) lines.push(item.text);
    } else {
      for (const item of compensationPlanWorkItems(plan, t)) {
        if (item.kind !== 'info') lines.push(item.text);
      }
    }
  }

  return {
    structure: resolvePayStructure({ wageType: r.wageType, workRatesEnabled: workOn }),
    lines,
  };
}

/** «Pul beriladi: oyda bir marta · keyingisi 5 oktabr · maosh turiga qarab» */
export function payoutLine(
  payout: {
    rhythm: string;
    nextDay: string | null;
    components?: {
      kind: 'base' | 'work';
      rhythm: string;
      wage?: 'monthly' | 'daily' | null;
      nextDay: string | null;
    }[];
  },
  t: TFn,
  formatDay: (dayKey: string) => string,
  /** Nisbiy sana («Bugun») gap o'rtasida kichik harf bilan; inglizcha oy nomi emas. */
  lowerDate = true,
): string {
  const lower = (v: string) => v.charAt(0).toLocaleLowerCase() + v.slice(1);
  const dateText = (day: string) =>
    lowerDate
      ? formatDay(day).replace(/^\p{Lu}/u, (c) => c.toLocaleLowerCase())
      : formatDay(day);
  // Oylik + ish xodimda IKKI jadval — web kartochkasi bilan bir xil:
  // «Oylik: oyda bir marta, keyingisi 5 oktabr · Ish haqi: har hafta, …».
  // Jadvali bir xil qismlar bitta («Kunlik va ish haqi: har hafta»).
  const parts = mergePayoutParts(payout.components ?? []);
  if (parts.length > 1) {
    return parts
      .map((p) => {
        const label = t(payoutPartLabelKey(p));
        const rhythm = lower(t(`compensationPlan.rhythm.${p.rhythm}`));
        const next =
          p.rhythm !== 'daily' && p.nextDay
            ? `, ${t('payroll.statement.terms.next', { date: dateText(p.nextDay) })}`
            : '';
        return `${label}: ${rhythm}${next}`;
      })
      .join(' · ');
  }
  const rhythm = t(`compensationPlan.rhythm.${payout.rhythm}`);
  return [
    t('payroll.statement.terms.payout', { rhythm: lower(rhythm) }),
    payout.nextDay
      ? t('payroll.statement.terms.next', { date: dateText(payout.nextDay) })
      : '',
  ]
    .filter(Boolean)
    .join(' | ');
}
