import {
  Wallet,
  Banknote,
  Smartphone,
  Landmark,
  CreditCard,
  HandCoins,
  Users,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import {
  useLedgerBalances,
  useLedgerReconcile,
  useLedgerRebuild,
  useFinanceSummary,
  type LedgerAccount,
} from '@/modules/reports';
import { PageHeader, LoadingState } from '@/components/common';
import { FinanceSummaryCard } from '@/pages/finance/FinanceSummaryCard';
import { SectionHeading } from '@/pages/dashboard/_components';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { cn, formatMoney } from '@/lib/utils';
import { useTranslation } from '@/i18n';

const MONEY_ACCOUNTS: {
  account: Exclude<LedgerAccount, 'revenue' | 'operating_expense' | 'salary_expense' | 'employee_payable' | 'cash_over_short'>;
  icon: typeof Banknote;
  tone: 'green' | 'blue' | 'teal' | 'violet';
}[] = [
  { account: 'cash', icon: Banknote, tone: 'green' },
  { account: 'click', icon: Smartphone, tone: 'blue' },
  { account: 'bank', icon: Landmark, tone: 'teal' },
  // Kartalar ham korxona puli — «Jami pul» ga kiradi (tafsiloti «Kassalar» da).
  { account: 'card', icon: CreditCard, tone: 'violet' },
];

export function LedgerPage() {
  const { t } = useTranslation();
  const { data: balances, isLoading } = useLedgerBalances();
  const { data: reconcile } = useLedgerReconcile();
  const { data: summary } = useFinanceSummary();
  const rebuild = useLedgerRebuild();

  const balanceOf = (account: LedgerAccount) =>
    Number(balances?.find((b) => b.account === account)?.balance ?? 0);

  const totalMoney = MONEY_ACCOUNTS.reduce(
    (sum, m) => sum + balanceOf(m.account),
    0,
  );
  const owedToWorkers = balanceOf('employee_payable');
  const owedByCustomers = Number(summary?.totalDebt ?? 0);
  const hasDebts = owedToWorkers > 0 || owedByCustomers > 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('finance.ledger.title')}
        description={t('finance.ledger.description')}
        icon={Wallet}
      />

      {isLoading ? (
        <LoadingState />
      ) : (
        <>
          {/* Jami pul — asosiy karta */}
          <Card className="overflow-hidden border-primary/25 bg-gradient-to-br from-primary/10 to-primary/5 dark:border-primary/30 dark:from-primary/15 dark:to-primary/5">
            <CardContent className="flex items-center gap-4 p-5 sm:p-6">
              <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#002a30] text-white shadow-sm dark:bg-primary dark:text-primary-foreground">
                <Wallet className="size-6" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground/70">
                  {t('finance.ledger.total')}
                </p>
                <p className="mt-0.5 text-2xl font-bold tabular-nums tracking-tight text-foreground sm:text-3xl">
                  {formatMoney(totalMoney)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {t('finance.ledger.totalHint')}
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Pul hisoblari */}
          <div className="space-y-3">
            <SectionHeading>{t('finance.ledger.moneyTitle')}</SectionHeading>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {MONEY_ACCOUNTS.map((m) => (
                <FinanceSummaryCard
                  key={m.account}
                  icon={m.icon}
                  label={t(`finance.ledger.account.${m.account}`)}
                  value={formatMoney(balanceOf(m.account))}
                  tone={m.tone}
                />
              ))}
            </div>
          </div>

          {/* Qarzlar — faqat bor bo'lsa */}
          {hasDebts && (
            <div className="space-y-3">
              <SectionHeading>{t('finance.ledger.owedTitle')}</SectionHeading>
              <p className="text-xs text-muted-foreground">
                {t('finance.ledger.owedNote')}
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                {owedToWorkers > 0 && (
                  <FinanceSummaryCard
                    icon={HandCoins}
                    label={t('finance.ledger.account.employee_payable')}
                    value={formatMoney(owedToWorkers)}
                    tone="amber"
                  />
                )}
                {owedByCustomers > 0 && (
                  <FinanceSummaryCard
                    icon={Users}
                    label={t('finance.ledger.customerDebt')}
                    value={formatMoney(owedByCustomers)}
                    tone="blue"
                  />
                )}
              </div>
            </div>
          )}

          {/* Hisobotlarga yo'naltirish */}
          <p className="text-xs text-muted-foreground">
            {t('finance.ledger.reportsHint')}
          </p>

          {/* Admin: hisob to'g'riligi + qayta hisoblash (kichik, pastda) */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
            {reconcile && (
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 text-xs font-medium',
                  reconcile.ok
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400',
                )}
              >
                {reconcile.ok ? (
                  <CheckCircle2 className="size-3.5" />
                ) : (
                  <AlertTriangle className="size-3.5" />
                )}
                {reconcile.ok
                  ? t('finance.ledger.reconcileOk')
                  : t('finance.ledger.reconcileDrift')}
              </span>
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-muted-foreground"
              onClick={() => rebuild.mutate()}
              disabled={rebuild.isPending}
            >
              <RefreshCw
                className={cn('size-3.5', rebuild.isPending && 'animate-spin')}
              />
              {t('finance.ledger.rebuild')}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
