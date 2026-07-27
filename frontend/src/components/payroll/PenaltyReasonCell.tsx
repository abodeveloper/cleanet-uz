import type { PayrollPenaltyLine } from '@/modules/payroll';
import { formatRewashDisplay } from '@/modules/orders/format-rewash';
import { RewashReasonBadge } from '@/components/reports/WorkLineCells';
import { formatMoney } from '@/lib/utils';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';

/** Jadval qatori — qayta yuvish sababi + tizim jarima qoidasi. */
export function PenaltyReasonCell({
  line,
  showLocked = true,
}: {
  line: PayrollPenaltyLine;
  /** Guruhlangan UI da sarlavha yetarli — belgini yashirish. */
  showLocked?: boolean;
}) {
  const { t } = useTranslation();
  const { rewashCategories } = useLabels();

  const categoryText = formatRewashDisplay(rewashCategories, {
    category: line.category,
    extraCategories: line.extraCategories,
    note: line.reason,
  });

  const ruleText = formatPenaltyRule(line, t);
  const locked = showLocked && line.locked;

  return (
    <div className="min-w-0 space-y-1">
      {categoryText ? (
        <RewashReasonBadge label={categoryText} />
      ) : (
        <span className="text-xs text-muted-foreground">
          {t('payroll.penalties.noReason')}
        </span>
      )}
      {ruleText ? (
        <p className="text-[11px] leading-snug text-muted-foreground">
          {ruleText}
          {locked ? (
            <span className="ml-1 text-[10px] font-medium uppercase tracking-wide">
              · {t('payroll.penalties.locked')}
            </span>
          ) : null}
        </p>
      ) : locked ? (
        <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
          {t('payroll.penalties.locked')}
        </p>
      ) : null}
    </div>
  );
}

function formatPenaltyRule(
  line: PayrollPenaltyLine,
  t: (key: string, params?: Record<string, string | number>) => string,
): string | null {
  const mode = line.ruleMode;
  if (!mode) return null;

  const modeLabel = t(`payrollSettings.rewashModes.${mode}`);
  const amount =
    line.ruleFixedAmount != null && Number(line.ruleFixedAmount) > 0
      ? formatMoney(line.ruleFixedAmount)
      : null;

  if (mode === 'rate_threshold') {
    const thr = line.ruleThresholdPercent;
    const rate = line.workerRewashRate;
    if (thr != null && rate != null) {
      return t('payroll.penalties.ruleRateDetail', {
        mode: modeLabel,
        amount: amount ?? '—',
        rate,
        threshold: thr,
      });
    }
    return t('payroll.penalties.ruleRateSimple', {
      mode: modeLabel,
      amount: amount ?? '—',
      threshold: thr ?? '—',
    });
  }

  if (mode === 'free_quota') {
    return t('payroll.penalties.ruleFreeDetail', {
      mode: modeLabel,
      amount: amount ?? '—',
      free: line.ruleFreeQuota ?? 0,
    });
  }

  if (mode === 'flat_if_any') {
    return t('payroll.penalties.ruleFlatDetail', {
      mode: modeLabel,
      amount: amount ?? '—',
      min: line.ruleFreeQuota ?? 1,
    });
  }

  return t('payroll.penalties.rulePerReturnDetail', {
    mode: modeLabel,
    amount: amount ?? '—',
  });
}
