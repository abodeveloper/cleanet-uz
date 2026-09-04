import { useLocalSearchParams, useRouter } from 'expo-router';
import { Banknote, CreditCard, Eraser, Scale, Smartphone } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import {
  useMyLiabilitiesSummary,
  useMyPendingHandovers,
  useMyPendingWaivers,
  useMyWaiversPendingCount,
  type StaffLiabilityRow,
  type WaiverRequestRow,
} from '@/modules/payments';
import { queryKeys } from '~/api';
import { AppTopBar } from '~/components/app/AppTopBar';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  MetricCard,
  MetricGrid,
  Screen,
  SegmentedControl,
  SkeletonList,
  StatRow,
  Text,
} from '~/components/ui';
import { useFormatDate, useLabels, useTranslation } from '~/i18n';
import { formatMoney } from '~/lib/format';
import { formatWaiverReason } from '~/lib/waiver-types';
import { useInfiniteList } from '~/lib/use-infinite-list';

type CashTab = 'handover' | 'waivers';

/**
 * «Kassaga topshirish» — topshirish + kechishlar (web bilan bir xil tablar).
 */
export default function MyCashScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const labels = useLabels();
  const { formatDateTime } = useFormatDate();
  const params = useLocalSearchParams<{ tab?: string }>();
  const initialTab: CashTab =
    params.tab === 'waivers' ? 'waivers' : 'handover';
  const [tab, setTab] = useState<CashTab>(initialTab);

  const handovers = useMyPendingHandovers(tab === 'handover');
  const pendingWaiversQ = useMyPendingWaivers(tab === 'waivers');
  const pendingCountQ = useMyWaiversPendingCount(tab === 'waivers');
  const summaryQ = useMyLiabilitiesSummary(tab === 'waivers');
  const historyQ = useInfiniteList<WaiverRequestRow>(
    queryKeys.payments.myWaiversHistory,
    '/payments/my-waivers/history',
    { enabled: tab === 'waivers' },
  );
  const liabilitiesQ = useInfiniteList<StaffLiabilityRow>(
    queryKeys.payments.myLiabilities,
    '/payments/my-liabilities',
    { enabled: tab === 'waivers' },
  );

  const summary = useMemo(() => {
    const list = handovers.data ?? [];
    const cash = list
      .filter((payment) => payment.paymentMethod === 'cash')
      .reduce((sum, payment) => sum + Number(payment.amount), 0);
    const nonCash = list
      .filter((payment) => payment.paymentMethod !== 'cash')
      .reduce((sum, payment) => sum + Number(payment.amount), 0);
    const orders = new Set(list.map((payment) => payment.order.id)).size;
    return { cash, nonCash, orders };
  }, [handovers.data]);

  const pending = pendingWaiversQ.data ?? [];
  const pendingCount = pendingCountQ.data ?? pending.length;
  const openTotal = summaryQ.data?.openTotal ?? 0;
  const history = historyQ.items;
  const liabilities = liabilitiesQ.items;
  const historyTotal = historyQ.total;
  const liabilitiesTotal = liabilitiesQ.total;
  const waiversLoading =
    pendingWaiversQ.isLoading ||
    pendingCountQ.isLoading ||
    summaryQ.isLoading ||
    (historyQ.isLoading && history.length === 0) ||
    (liabilitiesQ.isLoading && liabilities.length === 0);
  const hasWaiverData =
    pendingCount > 0 || historyTotal > 0 || liabilitiesTotal > 0;

  const statusLabel = (status: string) => {
    if (status === 'approved') return t('waiverRequests.statusApproved');
    if (status === 'rejected') return t('waiverRequests.statusRejected');
    if (status === 'pending') return t('waiverRequests.pending');
    return status;
  };

  const refreshWaivers = () => {
    void pendingWaiversQ.refetch();
    void pendingCountQ.refetch();
    void summaryQ.refetch();
    void historyQ.refetch();
    void liabilitiesQ.refetch();
  };

  return (
    <>
      <AppTopBar title={t('driverCash.title')} />

      <Screen
        onRefresh={() => {
          if (tab === 'handover') {
            void handovers.refetch();
          } else {
            refreshWaivers();
          }
        }}
        refreshing={
          tab === 'handover'
            ? handovers.isRefetching
            : pendingWaiversQ.isRefetching ||
              historyQ.isRefetching ||
              liabilitiesQ.isRefetching
        }
      >
        <SegmentedControl<CashTab>
          value={tab}
          onChange={setTab}
          options={[
            { value: 'handover', label: t('driverCash.tabs.handover') },
            { value: 'waivers', label: t('driverCash.tabs.waivers') },
          ]}
        />

        {tab === 'handover' ? (
          handovers.isLoading ? (
            <SkeletonList count={3} />
          ) : (handovers.data ?? []).length === 0 ? (
            <EmptyState
              icon={Banknote}
              title={t('driverCash.emptyTitle')}
              description={t('driverCash.emptyDescription')}
            />
          ) : (
            <>
              <MetricGrid>
                <MetricCard
                  label={t('driverCash.summary.cash')}
                  value={formatMoney(summary.cash)}
                  icon={Banknote}
                  tone={summary.cash > 0 ? 'warning' : 'default'}
                  hint={t('driverCash.summary.cashHint')}
                />
                <MetricCard
                  label={t('driverCash.summary.nonCash')}
                  value={formatMoney(summary.nonCash)}
                  icon={CreditCard}
                  hint={t('driverCash.summary.nonCashHint')}
                />
              </MetricGrid>

              {summary.cash > 0 ? (
                <Card tone="warning">
                  <CardHeader
                    title={t('driverCash.cashBannerTitle')}
                    subtitle={t('driverCash.cashBannerDesc', {
                      amount: formatMoney(summary.cash),
                    })}
                    icon={Banknote}
                    iconTone="warning"
                  />
                </Card>
              ) : null}

              <Text variant="label" tone="muted" className="px-1 uppercase">
                {t('driverCash.summary.ordersCount', {
                  count: String(summary.orders),
                })}
              </Text>

              {(handovers.data ?? []).map((payment) => (
                <Card
                  key={payment.id}
                  onPress={() => router.push(`/orders/${payment.order.id}`)}
                >
                  <View className="flex-row items-start justify-between gap-3">
                    <View className="flex-1 gap-1">
                      <Text variant="subheading">
                        #{payment.order.orderNumber}
                      </Text>
                      <Text variant="body" numberOfLines={1}>
                        {payment.order.customer?.fullName ?? '—'}
                      </Text>
                      <Text variant="caption" tone="muted">
                        {formatDateTime(payment.createdAt)}
                      </Text>
                    </View>
                    <View className="items-end gap-1">
                      <Text variant="subheading">
                        {formatMoney(payment.amount)}
                      </Text>
                      <Badge
                        label={
                          labels.payment[payment.paymentMethod] ??
                          payment.paymentMethod
                        }
                        tone={
                          payment.paymentMethod === 'cash' ? 'warning' : 'info'
                        }
                        icon={
                          payment.paymentMethod === 'cash'
                            ? Banknote
                            : payment.paymentMethod === 'click'
                              ? Smartphone
                              : CreditCard
                        }
                      />
                    </View>
                  </View>

                  <View className="mt-2">
                    <StatRow
                      label={t('common.fields.status')}
                      value={
                        payment.paymentMethod === 'cash'
                          ? t('driverCash.status.cashPending')
                          : t('driverCash.status.confirmPending')
                      }
                      tone={
                        payment.paymentMethod === 'cash' ? 'warning' : 'muted'
                      }
                    />
                  </View>
                </Card>
              ))}
            </>
          )
        ) : waiversLoading ? (
          <SkeletonList count={3} />
        ) : !hasWaiverData ? (
          <EmptyState
            icon={Eraser}
            title={t('driverCash.waivers.emptyTitle')}
            description={t('driverCash.waivers.emptyDescription')}
          />
        ) : (
          <>
            {(pendingCount > 0 || openTotal > 0) && (
              <MetricGrid>
                <MetricCard
                  label={t('driverCash.waivers.pendingCount')}
                  value={String(pendingCount)}
                  icon={Eraser}
                  tone={pendingCount > 0 ? 'warning' : 'default'}
                  hint={t('driverCash.waivers.pendingHint')}
                />
                <MetricCard
                  label={t('driverCash.waivers.openLiability')}
                  value={formatMoney(openTotal)}
                  icon={Scale}
                  tone={openTotal > 0 ? 'destructive' : 'default'}
                  hint={t('myPay.liabilitiesPendingHint')}
                />
              </MetricGrid>
            )}

            {pending.length > 0 ? (
              <>
                <Text variant="label" tone="muted" className="px-1 uppercase">
                  {t('driverCash.waivers.pendingTitle')}
                </Text>
                {pending.map((row) => (
                  <Card
                    key={row.id}
                    onPress={() => router.push(`/orders/${row.orderId}`)}
                  >
                    <View className="flex-row items-start justify-between gap-3">
                      <View className="flex-1 gap-1">
                        <Text variant="subheading">
                          #{row.orderNumber ?? '—'}
                        </Text>
                        <Text variant="body" numberOfLines={1}>
                          {row.customerName ?? '—'}
                        </Text>
                        <Text variant="caption" tone="muted">
                          {formatWaiverReason(row.waiveType, row.reason, t)}
                        </Text>
                      </View>
                      <View className="items-end gap-1">
                        <Text variant="subheading">
                          {formatMoney(Number(row.amount))}
                        </Text>
                        <Badge label={statusLabel(row.status)} tone="warning" />
                      </View>
                    </View>
                  </Card>
                ))}
              </>
            ) : null}

            {historyTotal > 0 ? (
              <>
                <Text variant="label" tone="muted" className="px-1 uppercase">
                  {t('driverCash.waivers.historyTitle')}
                </Text>
                {history.map((row) => (
                  <Card
                    key={row.id}
                    onPress={() => router.push(`/orders/${row.orderId}`)}
                  >
                    <View className="flex-row items-start justify-between gap-3">
                      <View className="flex-1 gap-1">
                        <Text variant="subheading">
                          #{row.orderNumber ?? '—'}
                        </Text>
                        <Text variant="body" numberOfLines={1}>
                          {row.customerName ?? '—'}
                        </Text>
                        {row.rejectReason ? (
                          <Text variant="caption" tone="destructive">
                            {t('driverCash.waivers.rejectReason', {
                              reason: row.rejectReason,
                            })}
                          </Text>
                        ) : null}
                      </View>
                      <View className="items-end gap-1">
                        <Text variant="subheading">
                          {formatMoney(Number(row.amount))}
                        </Text>
                        <Badge
                          label={statusLabel(row.status)}
                          tone={
                            row.status === 'approved' ? 'success' : 'destructive'
                          }
                        />
                      </View>
                    </View>
                  </Card>
                ))}
                {historyQ.hasNextPage ? (
                  <Button
                    label={t('notifications.loadMore')}
                    variant="outline"
                    loading={historyQ.isFetchingNextPage}
                    onPress={historyQ.loadMore}
                  />
                ) : null}
              </>
            ) : null}

            {liabilitiesTotal > 0 ? (
              <>
                <Text variant="label" tone="muted" className="px-1 uppercase">
                  {t('myPay.liabilitiesTitle')}
                </Text>
                {liabilities.map((row) => (
                  <Card
                    key={row.id}
                    onPress={() => router.push(`/orders/${row.orderId}`)}
                  >
                    <View className="flex-row items-start justify-between gap-3">
                      <View className="flex-1 gap-1">
                        <Text variant="subheading">
                          #{row.orderNumber ?? '—'}
                        </Text>
                        <Text variant="body" numberOfLines={1}>
                          {row.customerName ?? '—'}
                        </Text>
                        {row.reviewedByName ? (
                          <Text variant="caption" tone="muted">
                            {t('waiverRequests.reviewedBy')}: {row.reviewedByName}
                            {row.reviewedByRole
                              ? ` · ${labels.roles[row.reviewedByRole as keyof typeof labels.roles] ?? row.reviewedByRole}`
                              : ''}
                          </Text>
                        ) : null}
                        {row.penaltyType ? (
                          <Text variant="caption" tone="muted">
                            {t(`penaltyTypes.${row.penaltyType}` as 'penaltyTypes.other')}
                          </Text>
                        ) : null}
                        {row.rejectReason ? (
                          <Text variant="caption" tone="destructive" numberOfLines={2}>
                            {row.rejectReason}
                          </Text>
                        ) : null}
                      </View>
                      <View className="items-end gap-1">
                        <Text variant="subheading" tone="destructive">
                          {formatMoney(Number(row.amount))}
                        </Text>
                      </View>
                    </View>
                  </Card>
                ))}
                {liabilitiesQ.hasNextPage ? (
                  <Button
                    label={t('notifications.loadMore')}
                    variant="outline"
                    loading={liabilitiesQ.isFetchingNextPage}
                    onPress={liabilitiesQ.loadMore}
                  />
                ) : null}
              </>
            ) : null}
          </>
        )}
      </Screen>
    </>
  );
}
