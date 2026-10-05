import { Wallet } from 'lucide-react-native';
import { View } from 'react-native';
import { useCashFlowReport } from '@/modules/reports';
import { Card, CardHeader, SkeletonMetrics, StatRow, Text } from '~/components/ui';
import { ReportShell, useReportPeriod } from '~/features/reports/ReportShell';
import { useLabels, useTranslation } from '~/i18n';
import { formatMoney } from '~/lib/format';

/**
 * «Pul harakati» — web `ReportsCashFlowPage` ning mobil aksi: pul qayerdan
 * keldi, nimaga ketdi (toifalar) va hisoblarda qancha qoldi. «Foyda va
 * zarar»dan alohida — ikki xil savol.
 */
export default function ReportsCashFlowScreen() {
  const { t } = useTranslation();
  const labels = useLabels();
  const { range, setRange, params } = useReportPeriod();
  const { data, isLoading, refetch, isRefetching } = useCashFlowReport(params);
  const label = (key: string) =>
    key.startsWith('expense:')
      ? (labels.expenseCategories.find((c) => c.value === key.slice(8))?.label ?? key.slice(8))
      : t(`reports.finance.cashFlowCat.flow.${key}`);
  const column = (title: string, rows: { key: string; amount: string }[], tone: 'success' | 'destructive') => {
    const total = rows.reduce((sum, r) => sum + Number(r.amount), 0);
    return (
      <Card>
        <CardHeader title={title} />
        {rows.length ? (
          rows.map((r) => <StatRow key={r.key} label={label(r.key)} value={formatMoney(r.amount)} />)
        ) : (
          <Text variant="caption" tone="muted">{t('reports.finance.cashFlowCat.empty')}</Text>
        )}
        <View className="mt-1 border-t border-divider pt-2">
          <StatRow label={t('common.fields.total')} value={formatMoney(total)} tone={tone} />
        </View>
      </Card>
    );
  };

  return (
    <ReportShell
      title={t('nav.reportsCashFlow')}
      range={range}
      onRangeChange={setRange}
      onRefresh={() => void refetch()}
      refreshing={isRefetching}
    >
      {isLoading || !data ? (
        <SkeletonMetrics count={2} />
      ) : (
        <>
          {column(t('reports.finance.cashFlowCat.inTitle'), data.inflows, 'success')}
          {column(t('reports.finance.cashFlowCat.outTitle'), data.outflows, 'destructive')}
          <Card>
            <CardHeader title={t('reports.finance.cashFlowTitle')} subtitle={t('reports.finance.cashFlowNote')} icon={Wallet} />
            {data.accounts.map((account) => (
              <View key={account.account} className="gap-1 py-2">
                <View className="flex-row items-center justify-between gap-2">
                  <Text variant="bodyStrong">{t(`finance.ledger.account.${account.account}`)}</Text>
                  <Text variant="bodyStrong">{formatMoney(account.closing)}</Text>
                </View>
                <View className="flex-row flex-wrap gap-x-3">
                  <Text variant="caption" tone="muted">
                    {t('reports.finance.cashFlowOpening')}: {formatMoney(account.opening)}
                  </Text>
                  <Text variant="caption" tone="success">
                    {t('reports.finance.cashFlowInflow')}: +{formatMoney(account.inflow)}
                  </Text>
                  <Text variant="caption" tone="destructive">
                    {t('reports.finance.cashFlowOutflow')}: −{formatMoney(account.outflow)}
                  </Text>
                </View>
              </View>
            ))}
            <View className="mt-1 border-t border-divider pt-2">
              <StatRow label={t('common.fields.total')} value={formatMoney(data.totals.closing)} tone="primary" />
            </View>
          </Card>
        </>
      )}
    </ReportShell>
  );
}
