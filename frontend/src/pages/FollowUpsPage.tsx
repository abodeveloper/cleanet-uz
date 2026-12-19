import { useManagerAccess } from '@/lib/use-manager-access';
import { Link } from 'react-router-dom';
import { BadgeCheck, Phone, PhoneCall } from 'lucide-react';
import {
  PageHeader,
  PaginatedListView,
  ListToolbar,
  DateRangeFilter,
  FilterCountChips,
} from '@/components/common';
import { useListFilters } from '@/hooks/useListFilters';
import { Button } from '@/components/ui/button';
import { queryKeys } from '@/api';
import {
  useFollowUpCounts,
  useQualityStats,
  buildQualityHistoryParams,
  qualityHistoryFilterCounts,
  QUALITY_HISTORY_SATISFACTION_FILTERS,
  type FollowUpQueueItem,
  type FollowUpHistoryItem,
  type CompanyCallLog,
} from '@/modules/follow-ups';
import { CallLogsTable } from '@/components/follow-ups/CallLogsTable';
import { TelephonyCallsTable } from '@/components/telephony/TelephonyCallsTable';
import type { TelephonyCall } from '@/modules/telephony';
import { QualityCallCard } from '@/components/follow-ups/QualityCallCard';
import { QualityHistoryTable } from '@/components/follow-ups/QualityHistoryTable';
import { ScheduledFollowUpCard } from '@/components/follow-ups/ScheduledFollowUpCard';
import { useTranslation } from '@/i18n';
import { QualityTabs, type QualityTab } from '@/components/quality/QualityTabs';
import { ComplaintsPanel } from '@/components/quality/ComplaintsPanel';
import { QualityResultsPanel } from '@/components/quality/QualityResultsPanel';
import { useLabels } from '@/i18n/useLabels';
import { useOperatorOptions } from '@/modules/users';

const QUEUE_URGENCY_FILTERS = ['all', 'overdue', 'today', 'upcoming'] as const;

export const FOLLOW_UPS_SECTIONS = [
  'logs',
  'scheduled',
  'quality',
  'complaints',
  'quality-results',
  'telephony',
] as const;

export type FollowUpsSection = (typeof FOLLOW_UPS_SECTIONS)[number];

type Props = {
  section: FollowUpsSection;
};

export function FollowUpsPage({ section }: Props) {
  const { t } = useTranslation();
  const canLogCall = useManagerAccess().orders;
  const { customerCallLogTypeOptions } = useLabels();
  const telephonyFilters = useListFilters({ direction: '', status: '' });
  const { data: counts } = useFollowUpCounts();
  const { data: qualityStats } = useQualityStats();

  const allFilters = useListFilters({
    type: '',
    operatorId: '',
    period: '',
    dateFrom: '',
    dateTo: '',
  });
  const queueFilters = useListFilters({ filter: '' }, 300, undefined, {
    searchParam: 'qsearch',
  });
  const qualityFilters = useListFilters(
    { filter: '', fulfillmentMode: '' },
    300,
    undefined,
    {
      searchParam: 'qcsearch',
    },
  );

  const qualityHistoryFilters = useListFilters(
    { satisfaction: '', fulfillmentMode: '', period: '', dateFrom: '', dateTo: '' },
    300,
    undefined,
    { searchParam: 'qhsearch' },
  );

  const allDateRange = {
    period: allFilters.filters.period,
    dateFrom: allFilters.filters.dateFrom,
    dateTo: allFilters.filters.dateTo,
  };
  const { data: operators } = useOperatorOptions();

  const queueParams = {
    ...queueFilters.params,
    filter: queueFilters.filters.filter || undefined,
  };

  const qualityParams = {
    ...qualityFilters.params,
    kind: 'quality',
    filter: qualityFilters.filters.filter || undefined,
    fulfillmentMode: qualityFilters.filters.fulfillmentMode || undefined,
  };
  const qualityCounts = qualityStats?.queue;

  const qualityHistoryParams = buildQualityHistoryParams(
    qualityHistoryFilters.filters,
    qualityHistoryFilters.params.search,
  );
  const qualityHistoryCounts = qualityHistoryFilterCounts(qualityStats);
  const qualityHistoryDateRange = {
    period: qualityHistoryFilters.filters.period,
    dateFrom: qualityHistoryFilters.filters.dateFrom,
    dateTo: qualityHistoryFilters.filters.dateTo,
  };

  // «Sifat nazorati» — bitta sahifa, uch bo'lim (qo'ng'iroq, shikoyat, natija).
  const isQuality =
    section === 'quality' || section === 'complaints' || section === 'quality-results';
  const pageKey = isQuality ? 'qualityControl' : section;
  const pageTitleKey = `followUps.pages.${pageKey}.title` as const;
  const pageDescriptionKey = `followUps.pages.${pageKey}.description` as const;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t(pageTitleKey)}
        description={t(pageDescriptionKey)}
        icon={section === 'telephony' ? PhoneCall : BadgeCheck}
        action={
          section === 'logs' && canLogCall ? (
            <Button asChild>
              <Link to="/orders/new">
                <Phone className="size-4" />
                {t('followUps.allCalls.logCall')}
              </Link>
            </Button>
          ) : undefined
        }
      />

      {isQuality ? <QualityTabs value={section as QualityTab} /> : null}

      {section === 'complaints' ? <ComplaintsPanel /> : null}

      {section === 'logs' ? (
        <div className="space-y-4">
          <PaginatedListView<CompanyCallLog>
            above={
              <ListToolbar
                search={allFilters.search}
                onSearchChange={allFilters.setSearch}
                searchPlaceholder={t('followUps.allCalls.searchPlaceholder')}
                dateFilter={
                  <DateRangeFilter
                    value={allDateRange}
                    onChange={allFilters.setFilters}
                    label={t('common.dateFilter.byCall')}
                  />
                }
                filters={[
                  {
                    key: 'type',
                    label: t('customers.calls.filters.type'),
                    value: allFilters.filters.type,
                    options: customerCallLogTypeOptions,
                    onChange: (value) => allFilters.setFilter('type', value),
                  },
                  {
                    key: 'operatorId',
                    label: t('customers.calls.filters.operator'),
                    value: allFilters.filters.operatorId,
                    options: (operators ?? []).map((op) => ({
                      value: op.id,
                      label: op.fullName,
                    })),
                    onChange: (value) =>
                      allFilters.setFilter('operatorId', value),
                  },
                ]}
                onClear={allFilters.clearAll}
                showClear={allFilters.hasActiveFilters}
              />
            }
            queryKey={[...queryKeys.followUps.logs(allFilters.params)]}
            url="/follow-ups/logs"
            params={allFilters.params}
            emptyTitle={t('followUps.allCalls.empty.title')}
            hasActiveFilters={allFilters.hasActiveFilters}
            onClearFilters={allFilters.clearAll}
            emptyAction={
              canLogCall ? (
                <Button asChild>
                  <Link to="/orders/new">
                    <Phone className="size-4" />
                    {t('followUps.allCalls.logCall')}
                  </Link>
                </Button>
              ) : undefined
            }
          >
            {(logs, { rowOffset }) => (
              <CallLogsTable logs={logs} rowOffset={rowOffset} showCustomer />
            )}
          </PaginatedListView>
        </div>
      ) : null}

      {section === 'scheduled' ? (
        <div className="space-y-4">
          <ListToolbar
            search={queueFilters.search}
            onSearchChange={queueFilters.setSearch}
            searchPlaceholder={t('followUps.searchPlaceholder')}
            onClear={queueFilters.clearAll}
            showClear={queueFilters.hasActiveFilters}
          />

          <FilterCountChips
            activeValue={queueFilters.filters.filter}
            onSelect={(value) => queueFilters.setFilter('filter', value)}
            items={QUEUE_URGENCY_FILTERS.map((filterKey) => ({
              value: filterKey === 'all' ? '' : filterKey,
              label: t(`followUps.filters.${filterKey}`),
              count: counts
                ? filterKey === 'all'
                  ? counts.total
                  : counts[filterKey]
                : undefined,
            }))}
          />

          <PaginatedListView<FollowUpQueueItem>
            bare
            queryKey={[
              ...queryKeys.followUps.queue(queueFilters.filters.filter),
              queueFilters.params,
            ]}
            url="/follow-ups/queue"
            params={queueParams}
            emptyTitle={t('followUps.empty.title')}
            hasActiveFilters={queueFilters.hasActiveFilters}
            onClearFilters={queueFilters.clearAll}
          >
            {(items) => (
              <div className="space-y-4">
                {items.map((item) => (
                  <ScheduledFollowUpCard key={item.id} item={item} />
                ))}
              </div>
            )}
          </PaginatedListView>
        </div>
      ) : null}

      {section === 'quality' ? (
        <div className="space-y-4">
          <PaginatedListView<FollowUpQueueItem>
            above={
              <>
                <ListToolbar
                  search={qualityFilters.search}
                  onSearchChange={qualityFilters.setSearch}
                  searchPlaceholder={t('followUps.searchPlaceholder')}
                  filters={[
                    {
                      key: 'fulfillmentMode',
                      label: t('orders.filters.fulfillmentMode'),
                      value: qualityFilters.filters.fulfillmentMode,
                      options: [
                        { value: 'workshop', label: t('fulfillmentMode.workshop') },
                        { value: 'on_site', label: t('fulfillmentMode.on_site') },
                      ],
                      onChange: (value) =>
                        qualityFilters.setFilter('fulfillmentMode', value),
                    },
                  ]}
                  onClear={qualityFilters.clearAll}
                  showClear={qualityFilters.hasActiveFilters}
                />

                <FilterCountChips
                  activeValue={qualityFilters.filters.filter}
                  onSelect={(value) => qualityFilters.setFilter('filter', value)}
                  items={QUEUE_URGENCY_FILTERS.map((filterKey) => ({
                    value: filterKey === 'all' ? '' : filterKey,
                    label: t(`followUps.filters.${filterKey}`),
                    count: qualityCounts
                      ? filterKey === 'all'
                        ? qualityCounts.total
                        : qualityCounts[filterKey]
                      : undefined,
                  }))}
                />
              </>
            }
            bare
            queryKey={[
              ...queryKeys.followUps.qualityQueue(
                qualityFilters.filters.filter,
              ),
              qualityFilters.params,
            ]}
            url="/follow-ups/queue"
            params={qualityParams}
            emptyTitle={t('followUps.quality.empty.title')}
            hasActiveFilters={qualityFilters.hasActiveFilters}
            onClearFilters={qualityFilters.clearAll}
          >
            {(items) => (
              <div className="space-y-4">
                {items.map((item) => (
                  <QualityCallCard key={item.id} item={item} />
                ))}
              </div>
            )}
          </PaginatedListView>
        </div>
      ) : null}

      {section === 'quality-results' ? (
        <div className="space-y-4">
          <QualityResultsPanel />
          <h3 className="pt-2 text-base font-semibold">
            {t('qualityComplaints.results.historyTitle')}
          </h3>

          <PaginatedListView<FollowUpHistoryItem>
            above={
              <>
                <ListToolbar
                  search={qualityHistoryFilters.search}
                  onSearchChange={qualityHistoryFilters.setSearch}
                  searchPlaceholder={t('followUps.searchPlaceholder')}
                  dateFilter={
                    <DateRangeFilter
                      value={qualityHistoryDateRange}
                      onChange={qualityHistoryFilters.setFilters}
                      label={t('common.dateFilter.byRated')}
                    />
                  }
                  filters={[
                    {
                      key: 'satisfaction',
                      label: t('followUps.quality.history.filters.satisfaction'),
                      value: qualityHistoryFilters.filters.satisfaction,
                      options: QUALITY_HISTORY_SATISFACTION_FILTERS.map((filterKey) => ({
                        value: filterKey === 'all' ? '' : filterKey,
                        label: t(`followUps.quality.history.filters.${filterKey}`),
                      })),
                      onChange: (value) =>
                        qualityHistoryFilters.setFilter('satisfaction', value),
                    },
                    {
                      key: 'fulfillmentMode',
                      label: t('orders.filters.fulfillmentMode'),
                      value: qualityHistoryFilters.filters.fulfillmentMode,
                      options: [
                        { value: 'workshop', label: t('fulfillmentMode.workshop') },
                        { value: 'on_site', label: t('fulfillmentMode.on_site') },
                      ],
                      onChange: (value) =>
                        qualityHistoryFilters.setFilter('fulfillmentMode', value),
                    },
                  ]}
                  onClear={qualityHistoryFilters.clearAll}
                  showClear={qualityHistoryFilters.hasActiveFilters}
                />

                <FilterCountChips
                  activeValue={qualityHistoryFilters.filters.satisfaction}
                  onSelect={(value) =>
                    qualityHistoryFilters.setFilter('satisfaction', value)
                  }
                  items={QUALITY_HISTORY_SATISFACTION_FILTERS.map((filterKey) => ({
                    value: filterKey === 'all' ? '' : filterKey,
                    label: t(`followUps.quality.history.filters.${filterKey}`),
                    count: qualityHistoryCounts[filterKey],
                  }))}
                />
              </>
            }
            queryKey={[
              ...queryKeys.followUps.qualityHistory(
                qualityHistoryFilters.params,
              ),
              qualityHistoryParams,
            ]}
            url="/follow-ups/history"
            params={qualityHistoryParams}
            emptyTitle={t('followUps.quality.history.empty.title')}
            emptyDescription={t('followUps.quality.history.empty.description')}
            hasActiveFilters={qualityHistoryFilters.hasActiveFilters}
            onClearFilters={qualityHistoryFilters.clearAll}
          >
            {(items, { rowOffset }) => (
              <QualityHistoryTable items={items} rowOffset={rowOffset} />
            )}
          </PaginatedListView>
        </div>
      ) : null}

      {section === 'telephony' ? (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            {t('telephonyCalls.description')}
          </p>

          <PaginatedListView<TelephonyCall>
            above={
              <ListToolbar
                search={telephonyFilters.search}
                onSearchChange={telephonyFilters.setSearch}
                searchPlaceholder={t('telephonyCalls.searchPlaceholder')}
                filters={[
                  {
                    key: 'direction',
                    label: t('telephonyCalls.table.direction'),
                    value: telephonyFilters.filters.direction,
                    options: [
                      {
                        value: 'incoming',
                        label: t('telephonyCalls.direction.incoming'),
                      },
                      {
                        value: 'outgoing',
                        label: t('telephonyCalls.direction.outgoing'),
                      },
                      {
                        value: 'internal',
                        label: t('telephonyCalls.direction.internal'),
                      },
                    ],
                    onChange: (value) =>
                      telephonyFilters.setFilter('direction', value),
                  },
                  {
                    key: 'status',
                    label: t('telephonyCalls.table.status'),
                    value: telephonyFilters.filters.status,
                    options: [
                      {
                        value: 'answered',
                        label: t('telephonyCalls.status.answered'),
                      },
                      { value: 'missed', label: t('telephonyCalls.status.missed') },
                      { value: 'busy', label: t('telephonyCalls.status.busy') },
                      {
                        value: 'cancelled',
                        label: t('telephonyCalls.status.cancelled'),
                      },
                      {
                        value: 'failed',
                        label: t('telephonyCalls.status.failed'),
                      },
                    ],
                    onChange: (value) =>
                      telephonyFilters.setFilter('status', value),
                  },
                ]}
                onClear={telephonyFilters.clearAll}
                showClear={telephonyFilters.hasActiveFilters}
              />
            }
            queryKey={[...queryKeys.telephony.calls(telephonyFilters.params)]}
            url="/telephony/calls"
            params={telephonyFilters.params}
            emptyTitle={t('telephonyCalls.empty.title')}
            emptyDescription={t('telephonyCalls.empty.description')}
            hasActiveFilters={telephonyFilters.hasActiveFilters}
            onClearFilters={telephonyFilters.clearAll}
          >
            {(calls, { rowOffset }) => (
              <TelephonyCallsTable calls={calls} rowOffset={rowOffset} />
            )}
          </PaginatedListView>
        </div>
      ) : null}
    </div>
  );
}
