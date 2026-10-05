import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import {
  describeMovement,
  moneyPlaceLabel,
  usePlaceStatement,
  type PlaceStatementPeriod,
} from '@/modules/money';
import {
  Card,
  Screen,
  ScreenHeader,
  SegmentedControl,
  SkeletonList,
  StatRow,
  Text,
} from '~/components/ui';
import { useFormatDate, useLabels, useTranslation } from '~/i18n';
import { formatMoney } from '~/lib/format';

/**
 * Kassa tarixi — web `CashboxDetailPage` ning mobil aksi, o'sha
 * `usePlaceStatement` va `describeMovement` ustida (matn ikki platformada
 * bir xil). Telefonda faqat O'QISH: kassaga oid sozlash amallari web'da.
 */
export default function CashboxDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { formatDate, formatDateTime } = useFormatDate();
  const labels = useLabels();
  const [period, setPeriod] = useState<PlaceStatementPeriod>('thisMonth');
  const q = usePlaceStatement(id, period);
  const data = q.data;
  const title = data
    ? (() => {
        const l = moneyPlaceLabel(data.place);
        return t(l.key, l.params);
      })()
    : t('cashboxes.title');

  return (
    <>
      <ScreenHeader title={title} subtitle={t('cashboxes.detail.title')} />
      <Screen onRefresh={() => void q.refetch()} refreshing={q.isRefetching}>
        {q.isLoading || !data ? (
          <SkeletonList count={4} />
        ) : (
          <>
            <Card tone="primary">
              <Text variant="caption" tone="muted">{t('cashboxes.detail.balance')}</Text>
              <Text variant="title" tone={Number(data.balance) < 0 ? 'destructive' : 'default'}>
                {formatMoney(Number(data.balance))}
              </Text>
            </Card>

            <SegmentedControl<PlaceStatementPeriod>
              value={period}
              onChange={setPeriod}
              options={(['today', 'last7', 'thisMonth', 'thisYear'] as const).map((p) => ({
                value: p,
                label: t(`cashboxes.detail.period.${p}`),
              }))}
            />

            <Card>
              <StatRow label={t('cashboxes.detail.opening')} value={formatMoney(Number(data.opening))} />
              <StatRow
                label={t('cashboxes.detail.totalIn')}
                value={Number(data.totalIn) > 0 ? `+ ${formatMoney(Number(data.totalIn))}` : formatMoney(0)}
                tone="success"
              />
              <StatRow
                label={t('cashboxes.detail.totalOut')}
                value={Number(data.totalOut) > 0 ? `− ${formatMoney(Number(data.totalOut))}` : formatMoney(0)}
                tone="destructive"
              />
              <StatRow
                label={t('cashboxes.detail.closing')}
                value={formatMoney(Number(data.closing))}
                tone="primary"
              />
            </Card>

            {data.rows.length ? (
              data.rows.map((m) => {
                const d = describeMovement(m, t, {
                  categoryLabel: (c) =>
                    labels.expenseCategories.find((x) => x.value === c)?.label ?? c,
                  formatDate,
                });
                const n = Number(m.amount);
                return (
                  <Card key={m.key}>
                    <View className="flex-row items-start justify-between gap-3">
                      <View className="flex-1 gap-0.5">
                        <Text variant="bodyStrong">{d.title}</Text>
                        {d.lines.length ? (
                          <Text variant="caption" tone="muted">{d.lines.join(' · ')}</Text>
                        ) : null}
                        <Text variant="caption" tone="muted">
                          {[formatDateTime(m.at), m.actorName].filter(Boolean).join(' · ')}
                        </Text>
                      </View>
                      <View className="items-end gap-0.5">
                        <Text variant="bodyStrong" tone={n > 0 ? 'success' : 'destructive'}>
                          {`${n > 0 ? '+' : '−'}${formatMoney(Math.abs(n))}`}
                        </Text>
                        <Text variant="caption" tone="muted">
                          {formatMoney(Number(m.balanceAfter))}
                        </Text>
                      </View>
                    </View>
                  </Card>
                );
              })
            ) : (
              <Text variant="caption" tone="muted" className="py-4 text-center">
                {t('cashboxes.detail.empty')}
              </Text>
            )}
          </>
        )}
      </Screen>
    </>
  );
}
