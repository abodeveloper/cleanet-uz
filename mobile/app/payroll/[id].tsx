import { useLocalSearchParams } from 'expo-router';
import { Users, Wallet } from 'lucide-react-native';
import { View } from 'react-native';
import { usePayroll } from '@/modules/payroll';
import {
  Badge,
  Callout,
  Card,
  CardHeader,
  Divider,
  EmptyState,
  Screen,
  ScreenHeader,
  SkeletonList,
  StatRow,
  Text,
} from '~/components/ui';
import { useFormatDate, useLabels, useTranslation } from '~/i18n';
import { formatMoney } from '~/lib/format';

/**
 * Yopilgan ish haqi davri tafsiloti.
 *
 * Web'da bu dialog: kim qancha ishlagani (varaqa o'zgarmas arxiv —
 * bekor qilish yo'q, tuzatish mukofot/jarima bilan).
 * Mobilda ham kerak — rahbar xodim bilan gaplashayotganda telefonda
 * «senga qancha yozilgan» degan savolga javob shu yerdan chiqadi.
 */
export default function PayrollDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const labels = useLabels();
  const { formatDate } = useFormatDate();
  const { data, isLoading, refetch, isRefetching } = usePayroll(id);

  return (
    <>
      <ScreenHeader
        title={t('payroll.history.period')}
        subtitle={
          data
            ? `${formatDate(data.periodFrom)} — ${formatDate(data.periodTo)}`
            : undefined
        }
      />

      <Screen
        onRefresh={() => void refetch()}
        refreshing={isRefetching}
      >
        {isLoading ? (
          <SkeletonList count={4} />
        ) : !data ? (
          <EmptyState icon={Wallet} title={t('common.error.generic')} />
        ) : (
          <>
            {data.status === 'voided' ? (
              <Callout
                tone="destructive"
                title={t('payroll.void.banner')}
                description={t('payroll.void.reason', {
                  reason: data.voidReason || t('payroll.void.reasonMissing'),
                })}
              />
            ) : null}

            <Card>
              <CardHeader title={t('payroll.summary.total')} icon={Wallet} />
              <StatRow
                label={t('payroll.summary.total')}
                value={formatMoney(data.totalAmount)}
              />
              <StatRow
                label={t('payroll.summary.workers')}
                value={String(data.workerCount)}
              />
              <StatRow
                label={t('payroll.history.scope')}
                value={
                  data.scope === 'worker'
                    ? t('payroll.history.scopeWorker')
                    : t('payroll.history.scopePeriod')
                }
              />
              {data.createdByName ? (
                <StatRow
                  label={t('payroll.history.by')}
                  value={data.createdByName}
                />
              ) : null}
              <View className="flex-row">
                <Badge
                  label={
                    data.status === 'finalized'
                      ? t('payroll.history.finalized')
                      : t('payroll.history.voided')
                  }
                  tone={data.status === 'finalized' ? 'success' : 'destructive'}
                />
              </View>
            </Card>

            <Card padded={false}>
              <View className="p-4 pb-2">
                <CardHeader title={t('payroll.table.worker')} icon={Users} />
              </View>
              {data.entries.map((entry, index) => (
                <View key={`${entry.workerId}-${entry.role}`}>
                  {index > 0 ? <Divider /> : null}
                  <View className="gap-1 px-4 py-3">
                    <View className="flex-row items-center justify-between gap-2">
                      <Text variant="bodyStrong" className="flex-1" numberOfLines={1}>
                        {entry.workerName}
                      </Text>
                      <Text variant="bodyStrong">
                        {formatMoney(entry.earnedAmount)}
                      </Text>
                    </View>
                    <Text variant="caption" tone="muted">
                      {labels.roles[entry.role] ?? entry.role}
                    </Text>
                    <View className="flex-row flex-wrap gap-x-3">
                      <Text variant="caption" tone="muted">
                        {t('payroll.table.base')}: {formatMoney(entry.baseAmount)}
                      </Text>
                      <Text variant="caption" tone="muted">
                        {t('payroll.table.variable')}:{' '}
                        {formatMoney(entry.variableAmount)}
                      </Text>
                      {Number(entry.bonusAmount) > 0 ? (
                        <Text variant="caption" tone="success">
                          {t('payroll.table.bonus')}: +
                          {formatMoney(entry.bonusAmount)}
                        </Text>
                      ) : null}
                      {Number(entry.penaltyAmount) > 0 ? (
                        <Text variant="caption" tone="destructive">
                          {t('payroll.table.penalty')}: −
                          {formatMoney(entry.penaltyAmount)}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                </View>
              ))}
              {data.entries.length === 0 ? (
                <View className="p-4">
                  <Text variant="body" tone="muted">
                    {t('payroll.close.empty')}
                  </Text>
                </View>
              ) : null}
            </Card>
          </>
        )}
      </Screen>

    </>
  );
}
