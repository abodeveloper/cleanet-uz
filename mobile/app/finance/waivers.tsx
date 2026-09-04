import { useLocalSearchParams, useRouter } from 'expo-router';
import { Check, Eraser, HandCoins, History, Scale, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import {
  useApproveWaiverRequest,
  usePendingWaiverRequests,
  useRejectWaiverRequest,
  useStaffLiabilitiesSummary,
  useStaffLiabilityWorkers,
  type StaffLiabilityRow,
  type WaiverRequestRow,
} from '@/modules/payments';
import {
  useFinanceSummary,
  useWaiverCharts,
  useWaiverPerformers,
  type WaiverRecord,
} from '@/modules/reports';
import { queryKeys } from '~/api';
import {
  Badge,
  Button,
  Card,
  ChartFrame,
  ConfirmSheet,
  DonutChart,
  EmptyState,
  FilterBar,
  InfiniteList,
  MetricCard,
  MetricGrid,
  ScreenHeader,
  SearchField,
  SegmentedControl,
  Sheet,
  SkeletonList,
  StatRow,
  Text,
  TextField,
} from '~/components/ui';
import { useFormatDate, useLabels, useTranslation } from '~/i18n';
import { formatMoney } from '~/lib/format';
import { useInfiniteList } from '~/lib/use-infinite-list';
import { useListFilters } from '~/lib/use-list-filters';
import { WAIVER_TYPE_IDS, formatWaiverReason } from '~/lib/waiver-types';

type WaiversTab = 'queue' | 'liabilities' | 'applied' | 'history';

interface WaiverFilters extends Record<string, string> {
  fulfillmentMode: string;
  waiveType: string;
  performedById: string;
}

interface LiabilityFilters extends Record<string, string> {
  workerId: string;
}

const WAIVER_DEFAULTS: WaiverFilters = {
  fulfillmentMode: '',
  waiveType: '',
  performedById: '',
};

const LIABILITY_DEFAULTS: LiabilityFilters = {
  workerId: '',
};

const TAB_VALUES: WaiversTab[] = ['queue', 'liabilities', 'applied', 'history'];

function parseTab(raw: string | string[] | undefined): WaiversTab {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (value && (TAB_VALUES as string[]).includes(value)) return value as WaiversTab;
  return 'queue';
}

/** Kechishlar — tasdiq, jarimalar, kechilganlar va so‘rovlar tarixi. */
export default function WaiversScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const labels = useLabels();
  const { formatDateTime } = useFormatDate();
  const params = useLocalSearchParams<{ view?: string }>();
  const [tab, setTab] = useState<WaiversTab>(() => parseTab(params.view));

  const pendingQ = usePendingWaiverRequests();
  const summaryQ = useStaffLiabilitiesSummary();
  const approve = useApproveWaiverRequest();
  const reject = useRejectWaiverRequest();

  const [approveTarget, setApproveTarget] = useState<WaiverRequestRow | null>(null);
  const [rejectTarget, setRejectTarget] = useState<WaiverRequestRow | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const history = useInfiniteList<WaiverRequestRow>(
    queryKeys.payments.waiverRequestHistory,
    '/payments/waiver-requests/history',
    { enabled: tab === 'history' },
  );

  const pendingTotal = useMemo(
    () => (pendingQ.data ?? []).reduce((sum, row) => sum + Number(row.amount), 0),
    [pendingQ.data],
  );
  const liabilityTotal = summaryQ.data?.totalAmount ?? 0;
  const liabilityCount = summaryQ.data?.totalCount ?? 0;

  const changeTab = (next: WaiversTab) => {
    setTab(next);
    router.setParams(next === 'queue' ? { view: '' } : { view: next });
  };

  const roleName = (role: string) =>
    (labels.roles as Record<string, string>)[role] ?? role;

  return (
    <>
      <ScreenHeader
        title={t('finance.waivers.title')}
        subtitle={t('finance.waivers.description')}
      />

      <View className="gap-3 bg-background px-4 pb-2 pt-3">
        <MetricGrid>
          <MetricCard
            label={t('waiverRequests.summaryPendingCount')}
            value={String(pendingQ.data?.length ?? 0)}
            icon={Eraser}
            tone="warning"
            tooltip={t('waiverRequests.summaryPendingCountHint')}
          />
          <MetricCard
            label={t('staffLiabilities.summaryTotal')}
            value={formatMoney(liabilityTotal)}
            icon={Scale}
            tone={liabilityTotal > 0 ? 'destructive' : 'default'}
            tooltip={t('staffLiabilities.summaryTotalHint')}
          />
        </MetricGrid>

        {(pendingQ.data?.length ?? 0) > 0 ? (
          <Text variant="caption" tone="muted">
            {t('waiverRequests.summaryPendingAmount')}: {formatMoney(pendingTotal)}
          </Text>
        ) : null}

        <SegmentedControl<WaiversTab>
          value={tab}
          onChange={changeTab}
          options={[
            {
              value: 'queue',
              label: t('finance.waivers.tabQueue'),
              count: pendingQ.data?.length || undefined,
            },
            {
              value: 'liabilities',
              label: t('finance.waivers.tabLiabilities'),
              count: liabilityCount || undefined,
            },
            { value: 'applied', label: t('finance.waivers.tabApplied') },
            { value: 'history', label: t('finance.waivers.tabHistory') },
          ]}
        />
      </View>

      {tab === 'queue' ? (
        <ScrollView
          className="flex-1 bg-background"
          contentContainerClassName="gap-3 px-4 pb-8 pt-2"
        >
          {pendingQ.isLoading ? (
            <SkeletonList count={4} />
          ) : !(pendingQ.data?.length ?? 0) ? (
            <EmptyState
              icon={Eraser}
              title={t('waiverRequests.empty')}
              description={t('waiverRequests.emptyHint')}
            />
          ) : (
            pendingQ.data?.map((row) => {
              const note = formatWaiverReason(row.waiveType, row.reason, t);
              return (
              <Card key={row.id}>
                <View className="flex-row items-start justify-between gap-3">
                  <View className="flex-1 gap-1">
                    <Text variant="subheading">#{row.orderNumber ?? '—'}</Text>
                    <Text variant="body" numberOfLines={1}>
                      {row.customerName ?? '—'}
                    </Text>
                    <Text variant="caption" tone="muted">
                      {row.requestedByName ?? '—'}
                      {row.requestedByRole
                        ? ` · ${roleName(row.requestedByRole)}`
                        : ''}
                    </Text>
                  </View>
                  <Text variant="subheading" tone="warning">
                    {formatMoney(Number(row.amount))}
                  </Text>
                </View>
                {row.waiveType ? (
                  <View className="mt-2 flex-row">
                    <Badge label={t(`waiver.types.${row.waiveType}`)} />
                  </View>
                ) : null}
                {note !== '—' ? (
                  <View className="mt-2">
                    <StatRow
                      label={t('finance.waivers.reason')}
                      value={note}
                    />
                  </View>
                ) : null}
                <View className="mt-3 flex-row gap-2">
                  <Button
                    className="flex-1"
                    label={t('waiverRequests.approve')}
                    icon={Check}
                    disabled={approve.isPending || reject.isPending}
                    onPress={() => setApproveTarget(row)}
                  />
                  <Button
                    className="flex-1"
                    label={t('waiverRequests.reject')}
                    icon={X}
                    variant="outline"
                    disabled={approve.isPending || reject.isPending}
                    onPress={() => {
                      setRejectTarget(row);
                      setRejectReason('');
                    }}
                  />
                </View>
              </Card>
              );
            })
          )}
        </ScrollView>
      ) : null}

      {tab === 'liabilities' ? <LiabilitiesTab /> : null}

      {tab === 'applied' ? <AppliedTab /> : null}

      {tab === 'history' ? (
        <View className="flex-1 bg-background">
          <InfiniteList<WaiverRequestRow>
            items={history.items}
            total={history.total}
            isLoading={history.isLoading}
            isRefetching={history.isRefetching}
            isFetchingNextPage={history.isFetchingNextPage}
            error={history.error}
            onEndReached={history.loadMore}
            onRefresh={() => void history.refetch()}
            keyExtractor={(row) => row.id}
            renderItem={(row) => (
              <Card onPress={() => router.push(`/orders/${row.orderId}`)}>
                <View className="flex-row items-start justify-between gap-3">
                  <View className="flex-1 gap-1">
                    <Text variant="subheading">#{row.orderNumber ?? '—'}</Text>
                    <Text variant="body" numberOfLines={1}>
                      {row.customerName ?? '—'}
                    </Text>
                    <Text variant="caption" tone="muted">
                      {row.reviewedAt ? formatDateTime(row.reviewedAt) : '—'}
                    </Text>
                  </View>
                  <Text variant="subheading" tone="warning">
                    {formatMoney(Number(row.amount))}
                  </Text>
                </View>
                <View className="mt-2 flex-row">
                  <Badge
                    label={
                      row.status === 'approved'
                        ? t('waiverRequests.statusApproved')
                        : row.status === 'rejected'
                          ? t('waiverRequests.statusRejected')
                          : t('waiverRequests.pending')
                    }
                    tone={
                      row.status === 'approved'
                        ? 'success'
                        : row.status === 'rejected'
                          ? 'destructive'
                          : 'warning'
                    }
                  />
                </View>
              </Card>
            )}
            groupByDate={(row) => row.reviewedAt ?? row.createdAt}
            emptyIcon={History}
            emptyTitle={t('waiverRequests.historyEmpty')}
            emptyDescription={t('waiverRequests.historyEmptyHint')}
          />
        </View>
      ) : null}

      <ConfirmSheet
        visible={approveTarget !== null}
        onClose={() => setApproveTarget(null)}
        title={t('waiverRequests.approveTitle')}
        description={t('waiverRequests.approveDesc', {
          amount: formatMoney(Number(approveTarget?.amount ?? 0)),
          order: approveTarget?.orderNumber ?? '—',
          customer: approveTarget?.customerName ?? '—',
        })}
        confirmLabel={t('waiverRequests.approve')}
        loading={approve.isPending}
        onConfirm={() => {
          if (!approveTarget) return;
          approve.mutate(approveTarget.id, {
            onSuccess: () => setApproveTarget(null),
          });
        }}
      />

      <Sheet
        visible={rejectTarget !== null}
        onClose={() => setRejectTarget(null)}
        title={t('waiverRequests.rejectTitle')}
      >
        <View className="gap-3 px-4 pb-6">
          <Text variant="caption" tone="muted">
            {t('waiverRequests.rejectHint')}
          </Text>
          <TextField
            label={t('waiverRequests.rejectReasonLabel')}
            value={rejectReason}
            onChangeText={setRejectReason}
            placeholder={t('waiverRequests.rejectReasonPlaceholder')}
            multiline
            numberOfLines={3}
          />
          <Button
            fullWidth
            variant="destructive"
            label={t('waiverRequests.rejectConfirm')}
            disabled={!rejectReason.trim() || reject.isPending}
            loading={reject.isPending}
            onPress={() => {
              if (!rejectTarget || !rejectReason.trim()) return;
              reject.mutate(
                { id: rejectTarget.id, rejectReason: rejectReason.trim() },
                { onSuccess: () => setRejectTarget(null) },
              );
            }}
          />
        </View>
      </Sheet>
    </>
  );
}

function LiabilitiesTab() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const workers = useStaffLiabilityWorkers();
  const filters = useListFilters<LiabilityFilters>(LIABILITY_DEFAULTS, {
    withDateRange: true,
  });
  const list = useInfiniteList<StaffLiabilityRow>(
    queryKeys.payments.staffLiabilities,
    '/payments/staff-liabilities',
    { params: filters.params },
  );

  return (
    <>
      <View className="gap-3 bg-background px-4 pb-2">
        <SearchField
          value={filters.search}
          onChangeText={filters.setSearch}
          placeholder={t('staffLiabilities.searchPlaceholder')}
        />
        <FilterBar
          dateRange={filters.dateRange}
          onDateRangeChange={filters.setDateRange}
          groups={[
            {
              key: 'workerId',
              label: t('staffLiabilities.worker'),
              value: filters.filters.workerId,
              options: [
                { value: '', label: t('common.dateFilter.all') },
                ...(workers.data ?? []).map((w) => ({
                  value: w.id,
                  label: w.fullName,
                })),
              ],
            },
          ]}
          onGroupChange={(key, value) =>
            filters.setFilter(key as keyof LiabilityFilters, value)
          }
          onClear={filters.clearAll}
          hasActive={filters.hasActiveFilters}
        />
      </View>

      <View className="flex-1 bg-background">
        <InfiniteList<StaffLiabilityRow>
          items={list.items}
          total={list.total}
          isLoading={list.isLoading}
          isRefetching={list.isRefetching}
          isFetchingNextPage={list.isFetchingNextPage}
          error={list.error}
          onEndReached={list.loadMore}
          onRefresh={() => void list.refetch()}
          keyExtractor={(row) => row.id}
          renderItem={(row) => (
            <Card>
              <View className="flex-row items-start justify-between gap-3">
                <View className="flex-1 gap-1">
                  <Text variant="subheading">{row.workerName ?? '—'}</Text>
                  <Text variant="body">#{row.orderNumber ?? '—'}</Text>
                  <Text variant="caption" tone="muted">
                    {row.customerName ?? '—'} · {formatDateTime(row.createdAt)}
                  </Text>
                </View>
                <Text variant="subheading" tone="destructive">
                  {formatMoney(Number(row.amount))}
                </Text>
              </View>
              {row.rejectReason ? (
                <View className="mt-2">
                  <StatRow
                    label={t('myPenalties.rejectReason')}
                    value={row.rejectReason}
                  />
                </View>
              ) : null}
            </Card>
          )}
          emptyIcon={Scale}
          emptyTitle={t('staffLiabilities.empty')}
          emptyDescription={t('staffLiabilities.emptyHint')}
          hasActiveFilters={filters.hasActiveFilters}
          onClearFilters={filters.clearAll}
        />
      </View>
    </>
  );
}

function AppliedTab() {
  const { t } = useTranslation();
  const summary = useFinanceSummary();
  const performers = useWaiverPerformers();
  const filters = useListFilters<WaiverFilters>(WAIVER_DEFAULTS, {
    withDateRange: true,
  });
  const charts = useWaiverCharts(filters.params);

  const list = useInfiniteList<WaiverRecord>(
    queryKeys.reports.waivers,
    '/reports/finance/waivers',
    { params: filters.params },
  );

  const typeSlices = (charts.data?.byType ?? [])
    .filter((row) => Number(row.total) > 0)
    .map((row) => ({
      label:
        row.type && WAIVER_TYPE_IDS.includes(row.type as never)
          ? t(`waiver.types.${row.type}`)
          : t('finance.waivers.typeUnset'),
      value: Number(row.total),
    }));

  return (
    <>
      <View className="gap-3 bg-background px-4 pb-2">
        <MetricGrid>
          <MetricCard
            label={t('finance.summary.waived')}
            value={formatMoney(summary.data?.totalWaived ?? 0)}
            icon={HandCoins}
            tone="warning"
            tooltip={t('finance.summary.waivedHint')}
          />
          <MetricCard
            label={t('finance.summary.waiverCount')}
            value={String(summary.data?.waiverCount ?? 0)}
            tooltip={t('finance.summary.waiverCountHint')}
          />
        </MetricGrid>

        <FilterBar
          dateRange={filters.dateRange}
          onDateRangeChange={filters.setDateRange}
          groups={[
            {
              key: 'fulfillmentMode',
              label: t('orders.filters.fulfillmentMode'),
              value: filters.filters.fulfillmentMode,
              options: [
                { value: '', label: t('common.dateFilter.all') },
                { value: 'workshop', label: t('fulfillmentMode.workshop') },
                { value: 'on_site', label: t('fulfillmentMode.on_site') },
              ],
            },
            {
              key: 'waiveType',
              label: t('finance.waivers.type'),
              value: filters.filters.waiveType,
              options: [
                { value: '', label: t('common.dateFilter.all') },
                ...WAIVER_TYPE_IDS.map((id) => ({
                  value: id,
                  label: t(`waiver.types.${id}`),
                })),
                { value: 'none', label: t('finance.waivers.typeUnset') },
              ],
            },
            {
              key: 'performedById',
              label: t('finance.waivers.performedBy'),
              value: filters.filters.performedById,
              options: [
                { value: '', label: t('common.dateFilter.all') },
                ...(performers.data ?? []).map((p) => ({
                  value: p.id,
                  label: p.fullName,
                })),
              ],
            },
          ]}
          onGroupChange={(key, value) =>
            filters.setFilter(key as keyof WaiverFilters, value)
          }
          onClear={filters.clearAll}
          hasActive={filters.hasActiveFilters}
        />

        {typeSlices.length > 0 ? (
          <ChartFrame title={t('finance.waivers.type')}>
            <DonutChart
              data={typeSlices}
              centerValue={formatMoney(summary.data?.totalWaived ?? 0)}
              centerLabel={t('finance.summary.waived')}
              formatValue={(value) => formatMoney(value)}
            />
          </ChartFrame>
        ) : null}
      </View>

      <View className="flex-1 bg-background">
        <InfiniteList<WaiverRecord>
          items={list.items}
          total={list.total}
          isLoading={list.isLoading}
          isRefetching={list.isRefetching}
          isFetchingNextPage={list.isFetchingNextPage}
          error={list.error}
          onEndReached={list.loadMore}
          onRefresh={() => void list.refetch()}
          keyExtractor={(record) => record.id}
          renderItem={(record) => <WaiverCard record={record} />}
          groupByDate={(record) => record.createdAt}
          emptyIcon={HandCoins}
          emptyTitle={t('finance.waivers.empty')}
          hasActiveFilters={filters.hasActiveFilters}
          onClearFilters={filters.clearAll}
        />
      </View>
    </>
  );
}

function WaiverCard({ record }: { record: WaiverRecord }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { formatDateTime } = useFormatDate();
  const note = formatWaiverReason(record.waiveType, record.reason, t);

  return (
    <Card onPress={() => router.push(`/orders/${record.orderId}`)}>
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-1 gap-1">
          <Text variant="subheading">#{record.orderNumber}</Text>
          <Text variant="body" numberOfLines={1}>
            {record.customerName ?? '—'}
          </Text>
          <Text variant="caption" tone="muted">
            {formatDateTime(record.createdAt)}
          </Text>
        </View>
        <Text variant="subheading" tone="warning">
          {formatMoney(record.amount)}
        </Text>
      </View>

      <View className="mt-1 flex-row">
        <Badge
          label={
            record.waiveType
              ? t(`waiver.types.${record.waiveType}`)
              : t('finance.waivers.typeUnset')
          }
        />
      </View>

      <View className="mt-2">
        {note !== '—' ? (
          <StatRow
            label={t('finance.waivers.reason')}
            value={note}
          />
        ) : null}
        {record.performedByName ? (
          <StatRow
            label={t('finance.waivers.performedBy')}
            value={record.performedByName}
          />
        ) : null}
      </View>
    </Card>
  );
}
