import { Briefcase } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CompensationPlanCard } from '@/pages/me/CompensationPlanCard';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import {
  payoutLine,
  type AccountStatement,
  type BaseRateHistoryRow,
  type CompensationPlan,
} from '@/modules/payroll';

/**
 * Hisob sahifasidagi «Maosh sharti» — xodim sahifasidagi AYNAN o'sha tarif
 * kartasi (`CompensationPlanCard`): asosiy oylik, ish bo'yicha tarif,
 * izohlar va xizmat tariflari. Foydalanuvchi ixcham xulosa o'rniga shuni
 * so'ragan — ikki sahifada ikki xil ko'rinish chalg'itardi. Sarlavha
 * ostida «pul qachon beriladi» (server hisoblaydi — `payout`).
 */
export function AccountPlanCard({
  plan,
  baseRates,
  role,
  payout,
  onEdit,
}: {
  plan: CompensationPlan | null | undefined;
  /** Tarif tarixi — «nimadan nimaga va qachondan». */
  baseRates?: BaseRateHistoryRow[] | null;
  role: string;
  payout: AccountStatement['payout'];
  onEdit?: () => void;
}) {
  const { t } = useTranslation();
  const { formatDate, locale } = useFormatDate();
  const { roles } = useLabels();
  return (
    <CompensationPlanCard
      plan={plan}
      baseRates={baseRates}
      roleLabel={(roles as Record<string, string>)[role] ?? role}
      title={t('payroll.statement.terms.title')}
      hint={payout ? payoutLine(payout, t, formatDate, locale !== 'en') : undefined}
      className="shadow-(--shadow-card)"
      actions={
        onEdit ? (
          <Button size="sm" className="w-full sm:w-auto" onClick={onEdit}>
            <Briefcase className="size-4" />
            {t('compensationPlan.edit')}
          </Button>
        ) : undefined
      }
    />
  );
}
