import { useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/utils';
import type { HandoverShort } from '@/modules/payments';

/** Kam qabul qilingan pul: har fakt o'z qatorida, xodimda ham, kassir va rahbarda ham bir xil. */
export function ShortFacts({ short, withDifference }: { short: HandoverShort; withDifference?: boolean }) {
  const { t } = useTranslation();
  const rows: [string, string | null][] = [
    [t('driverCash.short.expected'), formatMoney(short.expectedAmount)],
    [t('driverCash.short.accepted'), formatMoney(short.acceptedAmount)],
    ...(withDifference
      ? ([[t('cashHandover.disputes.difference'), formatMoney(short.shortAmount)]] as [string, string][])
      : []),
    [t('driverCash.short.cashier'), short.cashierName],
    [t('driverCash.short.reason'), short.cashierNote],
    [t('cashHandover.disputes.workerNote'), short.answerNote],
    [t('cashHandover.disputes.ownerNote'), short.decisionNote],
  ];
  return (
    <dl className="space-y-1 text-sm">
      {rows.map(([label, value]) =>
        value ? (
          <div key={label} className="flex flex-wrap gap-x-1.5">
            <dt className="text-muted-foreground">{label}:</dt>
            <dd className="min-w-0 break-words font-medium tabular-nums">{value}</dd>
          </div>
        ) : null,
      )}
    </dl>
  );
}
