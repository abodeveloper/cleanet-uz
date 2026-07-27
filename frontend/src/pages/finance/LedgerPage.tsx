import { BookOpen, RefreshCw, CheckCircle2, AlertTriangle } from 'lucide-react';
import {
  useLedgerBalances,
  useLedgerReconcile,
  useLedgerRebuild,
  type LedgerAccount,
  type LedgerBalance,
} from '@/modules/reports';
import { PageHeader, LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { cn, formatMoney } from '@/lib/utils';
import { useTranslation } from '@/i18n';

const GROUPS: { key: string; accounts: LedgerAccount[] }[] = [
  { key: 'assets', accounts: ['cash', 'click', 'terminal', 'bank'] },
  { key: 'income', accounts: ['revenue'] },
  { key: 'expense', accounts: ['operating_expense', 'salary_expense'] },
  { key: 'liability', accounts: ['employee_payable'] },
];

export function LedgerPage() {
  const { t } = useTranslation();
  const { data: balances, isLoading } = useLedgerBalances();
  const { data: reconcile } = useLedgerReconcile();
  const rebuild = useLedgerRebuild();

  const byAccount = new Map<LedgerAccount, LedgerBalance>(
    (balances ?? []).map((b) => [b.account, b]),
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('finance.ledger.title')}
        description={t('finance.ledger.description')}
        icon={BookOpen}
        action={
          <Button
            type="button"
            variant="outline"
            onClick={() => rebuild.mutate()}
            disabled={rebuild.isPending}
          >
            <RefreshCw
              className={cn('size-4', rebuild.isPending && 'animate-spin')}
            />
            {t('finance.ledger.rebuild')}
          </Button>
        }
      />

      {reconcile && (
        <div
          className={cn(
            'flex items-center gap-2 rounded-xl px-4 py-3 text-sm',
            reconcile.ok
              ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200'
              : 'bg-red-100 text-red-900 dark:bg-red-950/50 dark:text-red-200',
          )}
        >
          {reconcile.ok ? (
            <CheckCircle2 className="size-4 shrink-0" />
          ) : (
            <AlertTriangle className="size-4 shrink-0" />
          )}
          <span className="font-medium">
            {reconcile.ok
              ? t('finance.ledger.reconcileOk')
              : t('finance.ledger.reconcileDrift')}
          </span>
        </div>
      )}

      {isLoading ? (
        <LoadingState />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {GROUPS.map((group) => (
            <Card key={group.key}>
              <CardContent className="p-4">
                <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t(`finance.ledger.group.${group.key}`)}
                </p>
                <div className="space-y-2">
                  {group.accounts.map((acc) => {
                    const row = byAccount.get(acc);
                    return (
                      <div
                        key={acc}
                        className="flex items-center justify-between gap-3"
                      >
                        <span className="text-sm text-foreground/80">
                          {t(`finance.ledger.account.${acc}`)}
                        </span>
                        <span className="font-semibold tabular-nums">
                          {formatMoney(row?.balance ?? '0')}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Rekonsilyatsiya tafsiloti — nomuvofiqlik bo'lsa */}
      {reconcile && !reconcile.ok && (
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="px-4 py-2 font-medium">
                    {t('finance.ledger.colAccount')}
                  </th>
                  <th className="px-4 py-2 text-right font-medium">
                    {t('finance.ledger.colLedger')}
                  </th>
                  <th className="px-4 py-2 text-right font-medium">
                    {t('finance.ledger.colLegacy')}
                  </th>
                  <th className="px-4 py-2 text-right font-medium">
                    {t('finance.ledger.colDiff')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {reconcile.checks.map((c) => (
                  <tr key={c.label} className="border-b last:border-0">
                    <td className="px-4 py-2.5">{c.label}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {formatMoney(c.ledger)}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {formatMoney(c.legacy)}
                    </td>
                    <td
                      className={cn(
                        'px-4 py-2.5 text-right font-semibold tabular-nums',
                        Number(c.diff) === 0
                          ? 'text-muted-foreground'
                          : 'text-red-600 dark:text-red-400',
                      )}
                    >
                      {formatMoney(c.diff)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
