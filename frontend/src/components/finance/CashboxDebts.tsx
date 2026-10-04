import { HandCoins, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/utils';
import { FinanceSummaryCard } from '@/pages/finance/FinanceSummaryCard';
import { SectionHeading } from '@/pages/dashboard/_components';
import { useFinanceSummary, useLedgerBalances } from '@/modules/reports';

/**
 * «Qarzlar» qatori (rahbar): kassalardagi pulning yonida turishi kerak
 * bo'lgan ikki raqam — xodimlarga to'lanadigan va mijozlardan olinadigan.
 * Ilgari ular alohida «Pul qoldiqlari» sahifasida edi; o'sha sahifa jami
 * pulni takrorlagani uchun olib tashlandi.
 *
 * Xodimlar qoldig'i MANFIY bo'lishi ham mumkin (avans ishlab topilgandan
 * ko'p) — u yashirilmaydi, boshqa nom bilan ko'rsatiladi: ilgari bunday
 * holat ekranda umuman ko'rinmasdi.
 */
export function CashboxDebts() {
  const { t } = useTranslation();
  const { data: balances } = useLedgerBalances();
  const { data: summary } = useFinanceSummary();
  const payable = Number(balances?.find((b) => b.account === 'employee_payable')?.balance ?? 0);
  const customerDebt = Number(summary?.totalDebt ?? 0);
  const showPayable = Math.abs(payable) >= 0.005;
  if (!showPayable && customerDebt <= 0) return null;

  return (
    <section className="space-y-3">
      <div>
        <SectionHeading>{t('cashboxes.debts.title')}</SectionHeading>
        <p className="text-xs text-muted-foreground">{t('cashboxes.debts.note')}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {showPayable ? (
          <Link to="/payroll/accounts" className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <FinanceSummaryCard
              icon={HandCoins}
              label={payable > 0 ? t('cashboxes.debts.toWorkers') : t('cashboxes.debts.workersOverpaid')}
              value={formatMoney(Math.abs(payable))}
              tone="amber"
            />
          </Link>
        ) : null}
        {customerDebt > 0 ? (
          <Link to="/debtors" className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <FinanceSummaryCard
              icon={Users}
              label={t('cashboxes.debts.fromCustomers')}
              value={formatMoney(customerDebt)}
              tone="blue"
            />
          </Link>
        ) : null}
      </div>
    </section>
  );
}
