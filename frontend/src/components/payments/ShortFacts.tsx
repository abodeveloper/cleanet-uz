import { FactLines } from '@/components/common/FactLines';
import { useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/utils';
import type { HandoverShort } from '@/modules/payments';

/** Kam qabul qilingan pul: xodimda ham, kassir va rahbarda ham bir xil faktlar. */
export function ShortFacts({ short, withDifference }: { short: HandoverShort; withDifference?: boolean }) {
  const { t } = useTranslation();
  return (
    <FactLines
      facts={[
        [t('driverCash.short.expected'), formatMoney(short.expectedAmount)],
        [t('driverCash.short.accepted'), formatMoney(short.acceptedAmount)],
        [t('cashHandover.disputes.difference'), withDifference ? formatMoney(short.shortAmount) : null],
        [t('driverCash.short.cashier'), short.cashierName],
        [t('driverCash.short.reason'), short.cashierNote],
        [t('cashHandover.disputes.workerNote'), short.answerNote],
        [t('cashHandover.disputes.ownerNote'), short.decisionNote],
      ]}
    />
  );
}
