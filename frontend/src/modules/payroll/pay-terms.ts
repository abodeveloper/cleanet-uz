import type { CompensationPlan } from './types';
import { compensationPlanWorkItems } from './compensation-plan-lines';
import { resolvePayStructure, type PayStructure } from './pay-structure';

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

  if (r.wageType === 'daily' && r.dailyRate > 0) {
    lines.push(t('payroll.statement.terms.baseDaily', { amount: opts.money(r.dailyRate) }));
  } else if (r.wageType === 'monthly' && r.baseMonthly > 0) {
    lines.push(t('payroll.statement.terms.baseMonthly', { amount: opts.money(r.baseMonthly) }));
  }

  if (workOn) {
    const role = plan.workerRole;
    const sexRole =
      role === 'washer' || role === 'packager' || role === 'on_site_washer' || role === 'manager';
    if (sexRole && r.payModel !== 'percent' && plan.serviceRates?.length) {
      const rates = plan.serviceRates.filter((x) => x.rate > 0 || (x.packRate ?? 0) > 0);
      const shown = rates.slice(0, 3).map((x) => {
        const unit = opts.unitLabel(x.unitType);
        const parts = [
          x.rate > 0 ? `${opts.number(x.rate)}/${unit}` : null,
          role === 'manager' && (x.packRate ?? 0) > 0
            ? t('payroll.statement.terms.packRate', { rate: opts.number(x.packRate!), unit })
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
  payout: { rhythm: string; auto: boolean; nextDay: string | null },
  t: TFn,
  formatDay: (dayKey: string) => string,
  /** Nisbiy sana («Bugun») gap o'rtasida kichik harf bilan; inglizcha oy nomi emas. */
  lowerDate = true,
): string {
  const rhythm = t(`compensationPlan.rhythm.${payout.rhythm}`);
  return [
    t('payroll.statement.terms.payout', {
      rhythm: rhythm.charAt(0).toLocaleLowerCase() + rhythm.slice(1),
    }),
    payout.nextDay
      ? t('payroll.statement.terms.next', {
          date: lowerDate
            ? formatDay(payout.nextDay).replace(/^\p{Lu}/u, (c) => c.toLocaleLowerCase())
            : formatDay(payout.nextDay),
        })
      : '',
    payout.auto ? t('payroll.statement.terms.auto') : '',
  ]
    .filter(Boolean)
    .join(' · ');
}
