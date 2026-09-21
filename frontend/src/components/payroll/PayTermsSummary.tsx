import { Settings2 } from 'lucide-react';
import { PayStructureBadge } from '@/components/payroll/PayStructureBadge';
import { Button } from '@/components/ui/button';
import { formatMoney, formatNumber } from '@/lib/utils';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import {
  payTermsLines,
  payoutLine,
  type AccountStatement,
  type CompensationPlan,
} from '@/modules/payroll';

/**
 * «Maosh sharti» — hisob sahifasiga kirgan odam birinchi bilishi kerak
 * bo'lgan narsa: bu xodim NIMA uchun pul oladi va pul QACHON beriladi.
 * Ilgari sahifada faqat raqamlar turardi va «bu odam oylikdami,
 * ishbaymi?» degan savolga javob uchun xodim kartasiga o'tish kerak edi.
 * Matn `modules/payroll/pay-terms.ts` da (mobil ham shuni ishlatadi).
 */
export function PayTermsSummary({
  plan,
  payout,
  onEdit,
}: {
  plan: CompensationPlan | null | undefined;
  payout: AccountStatement['payout'];
  /** Rahbar: maosh shartini o'zgartirish oynasi. */
  onEdit?: () => void;
}) {
  const { t } = useTranslation();
  const { formatDate, locale } = useFormatDate();
  const { serviceUnits } = useLabels();
  const terms = plan
    ? payTermsLines(plan, t, {
        money: (v) => formatMoney(v),
        number: (v) => formatNumber(v),
        unitLabel: (u) => (serviceUnits as Record<string, string>)[u] ?? u,
      })
    : null;

  return (
    <div className="mt-4 space-y-1.5 border-t border-border/50 pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {t('payroll.statement.terms.title')}
          </p>
          {terms?.structure ? <PayStructureBadge structure={terms.structure} size="sm" /> : null}
        </div>
        {onEdit ? (
          <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={onEdit}>
            <Settings2 className="size-3.5" />
            {t('payroll.statement.terms.edit')}
          </Button>
        ) : null}
      </div>
      {terms && terms.lines.length > 0 ? (
        <ul className="space-y-0.5 text-sm">
          {terms.lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{t('payroll.statement.terms.unset')}</p>
      )}
      {payout ? (
        // Nisbiy sana («Bugun», «Ertaga») — «keyingisi 21 sentabr 2026» bugun
        // ekanini o'qigan odam hisoblashi kerak edi.
        <p className="text-xs text-muted-foreground">{payoutLine(payout, t, formatDate, locale !== 'en')}</p>
      ) : null}
    </div>
  );
}
