import { Coins } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { formatMoney, formatNumber } from '@/lib/utils';
import { itemPayOf, useMyCompensationPlan } from '@/modules/payroll';
import { useAuthStore } from '@/stores/auth-store';
import { InfoRow } from './taskCardParts';

type Props = {
  work: Parameters<typeof itemPayOf>[1];
  item: { unitType?: string | null; area?: string | null; quantity?: number | null };
  /** Jamoadagi ulush, 0–1. */
  share?: number;
};

/** Shu buyum uchun xodimga yoziladigan haq. Rahbar va operatorga chiqmaydi. */
export function ItemPayRow(props: Props) {
  const role = useAuthStore((s) => s.user?.role);
  return role === 'washer' || role === 'packager' ? <Row {...props} /> : null;
}

function Row({ work, item, share }: Props) {
  const { t } = useTranslation();
  const { serviceUnits } = useLabels();
  const { data: plan } = useMyCompensationPlan();
  const pay = plan ? itemPayOf(plan, work, { ...item, share }) : null;
  if (!pay || !item.unitType) return null;
  const unit = serviceUnits[item.unitType as keyof typeof serviceUnits] ?? item.unitType;
  const rate = formatMoney(pay.rate);
  if (!pay.measure) {
    return <InfoRow icon={Coins} iconTone="green" label={t('itemPay.label')} value={t('itemPay.perUnit', { unit, rate })} hint={t('itemPay.unmeasured')} />;
  }
  const params = { measure: formatNumber(pay.measure), unit, rate };
  return (
    <InfoRow
      icon={Coins}
      iconTone="green"
      label={t('itemPay.label')}
      value={formatMoney(pay.amount)}
      hint={pay.share < 1 ? t('itemPay.formulaShare', { ...params, percent: Math.round(pay.share * 100) }) : t('itemPay.formula', params)}
    />
  );
}
