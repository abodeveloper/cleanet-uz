import { StatRow } from '~/components/ui';
import { useTranslation } from '~/i18n';
import { formatMoney } from '~/lib/format';
import { buildAccountReceipt } from '@/modules/payroll/account-receipt';

/**
 * Xodim hisobining kvitansiyasi — web `AccountReceipt` bilan BIR XIL
 * qatorlar va natija (`buildAccountReceipt`). Ilgari mobilda
 * «Hisoblangan / To'planmoqda / Qoplab beriladigan» qatorlari turardi —
 * buxgalteriya ichki ajratmasi, foydalanuvchi uni tushunmasdi.
 */
export function AccountReceiptRows({
  account,
}: {
  account: {
    earned: string;
    bonusTotal: string;
    penaltyTotal: string;
    pocketExpensesTotal?: string | null;
    paid: string;
    balance: string;
  };
}) {
  const { t } = useTranslation();
  const receipt = buildAccountReceipt(account);
  return (
    <>
      {receipt.lines.map((line) => (
        <StatRow
          key={line.key}
          label={t(`payroll.receipt.lines.${line.key}`)}
          value={`${line.sign < 0 ? '− ' : ''}${formatMoney(line.amount)}`}
          tone={line.sign < 0 ? 'destructive' : 'default'}
        />
      ))}
      <StatRow
        label={t(`payroll.receipt.total.${receipt.outcome}`)}
        value={formatMoney(Math.abs(receipt.balance))}
        tone={receipt.outcome === 'worker_owes' ? 'destructive' : 'primary'}
      />
    </>
  );
}
