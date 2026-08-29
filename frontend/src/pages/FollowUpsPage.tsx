import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlarmClock,
  CalendarClock,
  Frown,
  Phone,
  PhoneCall,
  ShoppingBag,
  Smile,
  Sparkles,
  X,
} from 'lucide-react';
import {
  PageHeader,
  PaginatedListView,
  ListToolbar,
  ConfirmDialog,
  DateRangeFilter, TimeCountdownBadge,
  FilterCountChips,
  segmentTabsShell,
  segmentTabsList,
  segmentTabsTrigger,
  segmentTabsCountBadge } from '@/components/common';
import { useListFilters } from '@/hooks/useListFilters';
import { CustomerSegmentBadge } from '@/components/customers/CustomerSegmentBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { queryKeys } from '@/api';
import { useFormatDate } from '@/i18n/useFormatDate';
import { toDatetimeLocalValue } from '@/lib/format-date';
import { formatPhoneOrDash, toTelHref } from '@/lib/phone';
import {
  useFollowUpCounts,
  useQualityStats,
  useCallLogsCounts,
  useCompleteFollowUp,
  useCancelFollowUp,
  useRescheduleFollowUp,
  FOLLOW_UP_CALL_RESULTS,
  type FollowUpQueueItem,
  type FollowUpCallResult,
  type CompanyCallLog,
} from '@/modules/follow-ups';
import { CallLogsTable } from '@/components/follow-ups/CallLogsTable';
import { TelephonyCallsTable } from '@/components/telephony/TelephonyCallsTable';
import type { TelephonyCall } from '@/modules/telephony';
import { QualityCallCard } from '@/components/follow-ups/QualityCallCard';
import { FinanceSummaryCard } from './finance/FinanceSummaryCard';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { useOperatorOptions } from '@/modules/users';
import { cn } from '@/lib/utils';

const QUEUE_URGENCY_FILTERS = ['all', 'overdue', 'today', 'upcoming'] as const;

function urgencyClass(urgency: FollowUpQueueItem['urgency']) {
  if (urgency === 'overdue') return 'border-destructive/50 bg-destructive/5';
  if (urgency === 'today') return 'border-primary/50 bg-primary/5';
  return 'border-border';
}

function FollowUpCard({ item }: { item: FollowUpQueueItem }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const navigate = useNavigate();
  const complete = useCompleteFollowUp();
  const cancel = useCancelFollowUp();
  const reschedule = useRescheduleFollowUp();
  const [completeOpen, setCompleteOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [result, setResult] = useState<FollowUpCallResult>('no_order');
  const [outcomeNote, setOutcomeNote] = useState('');
  const [scheduledAt, setScheduledAt] = useState(() =>
    toDatetimeLocalValue(item.scheduledAt),
  );
  const [notes, setNotes] = useState(item.notes ?? '');

  if (!item.customer) return null;

  const canSubmitComplete = outcomeNote.trim().length > 0;
  const telHref = toTelHref(item.customer.phoneNumber);

  return (
    <Card className={cn('overflow-hidden', urgencyClass(item.urgency))}>
      <CardContent className="space-y-4 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold">{item.customer.fullName}</p>
              <CustomerSegmentBadge segment={item.customer.segment} />
              <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                <CalendarClock className="size-3" />
                {t('followUps.scheduledBadge')}
              </span>
              <TimeCountdownBadge targetAt={item.scheduledAt} />
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {formatPhoneOrDash(item.customer.phoneNumber)}
            </p>
            <p className="mt-2 text-sm font-medium">
              {t('followUps.scheduledAt', {
                date: formatDateTime(item.scheduledAt)})}
            </p>
            {item.notes ? (
              <p className="mt-2 text-sm text-muted-foreground">{item.notes}</p>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            onClick={() =>
              navigate(
                `/orders/new?followUpId=${item.id}&customerId=${item.customer!.id}&phone=${encodeURIComponent(item.customer!.phoneNumber)}`,
              )
            }
          >
            <ShoppingBag size={14} />
            {t('followUps.actions.createOrder')}
          </Button>
          {telHref ? (
            <Button size="sm" variant="outline" asChild>
              <a href={telHref}>
                <PhoneCall size={14} />
                {t('followUps.actions.call')}
              </a>
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="outline"
            onClick={() => setCompleteOpen(true)}
            disabled={complete.isPending}
          >
            <Phone size={14} />
            {t('followUps.actions.calledBack')}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setRescheduleOpen(true)}
          >
            <CalendarClock size={14} />
            {t('followUps.actions.reschedule')}
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="border-red-300 text-red-600 hover:bg-red-50 hover:text-red-700"
            onClick={() => setCancelOpen(true)}
            disabled={cancel.isPending}
          >
            <X size={14} />
            {t('followUps.actions.cancel')}
          </Button>
        </div>
      </CardContent>

      <Dialog
        open={completeOpen}
        onOpenChange={(open) => {
          setCompleteOpen(open);
          if (!open) {
            setResult('no_order');
            setOutcomeNote('');
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('followUps.complete.title')}</DialogTitle>
            <DialogDescription>{t('followUps.complete.description')}</DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-4">
            <div className="grid gap-2 sm:grid-cols-2">
              {FOLLOW_UP_CALL_RESULTS.map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setResult(value)}
                  className={cn(
                    'rounded-lg border p-3 text-left text-sm transition-colors',
                    result === value
                      ? 'border-primary bg-primary/5 text-primary'
                      : 'hover:bg-muted/50',
                  )}
                >
                  {t(`followUps.complete.results.${value}`)}
                </button>
              ))}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t('followUps.complete.noteLabel')}
              </label>
              <Textarea
                value={outcomeNote}
                onChange={(e) => setOutcomeNote(e.target.value)}
                placeholder={t('followUps.complete.notePlaceholder')}
                rows={3}
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCompleteOpen(false)}>
              {t('common.actions.cancel')}
            </Button>
            <Button
              onClick={() => {
                complete.mutate(
                  { id: item.id, result, note: outcomeNote.trim() },
                  { onSuccess: () => setCompleteOpen(false) },
                );
              }}
              disabled={complete.isPending || !canSubmitComplete}
            >
              {t('common.actions.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={rescheduleOpen} onOpenChange={setRescheduleOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('followUps.reschedule.title')}</DialogTitle>
            <DialogDescription>{t('followUps.reschedule.description')}</DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t('operatorCall.fields.scheduledAt')}
              </label>
              <Input
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t('common.fields.notes')}
              </label>
              <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRescheduleOpen(false)}>
              {t('common.actions.cancel')}
            </Button>
            <Button
              onClick={() => {
                reschedule.mutate(
                  { id: item.id, scheduledAt, notes: notes || undefined },
                  { onSuccess: () => setRescheduleOpen(false) },
                );
              }}
              disabled={reschedule.isPending || !scheduledAt}
            >
              {t('common.actions.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title={t('followUps.cancel.title')}
        description={t('followUps.cancel.description', { name: item.customer.fullName })}
        confirmLabel={t('followUps.actions.cancel')}
        confirmVariant="destructive"
        isLoading={cancel.isPending}
        onConfirm={() =>
          cancel.mutate({ id: item.id }, { onSuccess: () => setCancelOpen(false) })
        }
      />
    </Card>
  );
}

export function FollowUpsPage() {
  const { t } = useTranslation();
  const { customerCallLogTypeOptions } = useLabels();
  const [section, setSection] = useUrlTabs(
    'section',
    ['all', 'queue', 'quality', 'telephony'] as const,
    'all',
  );
  const telephonyFilters = useListFilters({ direction: '', status: '' });
  const { data: counts } = useFollowUpCounts();
  const { data: qualityStats } = useQualityStats();
  const { data: logsTotal } = useCallLogsCounts();

  const allFilters = useListFilters({
    type: '',
    operatorId: '',
    period: '',
    dateFrom: '',
    dateTo: ''});
  const queueFilters = useListFilters({ filter: '' }, 300, undefined, {
    searchParam: 'qsearch'});
  const qualityFilters = useListFilters(
    { filter: '', fulfillmentMode: '' },
    300,
    undefined,
    {
      searchParam: 'qcsearch'},
  );

  const allDateRange = {
    period: allFilters.filters.period,
    dateFrom: allFilters.filters.dateFrom,
    dateTo: allFilters.filters.dateTo};
  const { data: operators } = useOperatorOptions();

  const queueParams = {
    ...queueFilters.params,
    filter: queueFilters.filters.filter || undefined};

  const qualityParams = {
    ...qualityFilters.params,
    kind: 'quality',
    filter: qualityFilters.filters.filter || undefined,
    fulfillmentMode: qualityFilters.filters.fulfillmentMode || undefined};
  const qualityCounts = qualityStats?.queue;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('followUps.title')}
        description={t('followUps.description')}
        icon={Phone}
        action={
          <Button asChild>
            <Link to="/orders/new">
              <Phone className="size-4" />
              {t('followUps.allCalls.logCall')}
            </Link>
          </Button>
        }
      />

      <Tabs value={section} onValueChange={(v) => setSection(v as typeof section)}>
        <div className={segmentTabsShell}>
          <TabsList className={segmentTabsList}>
            <TabsTrigger value="all" className={segmentTabsTrigger}>
              <Phone className="size-4" />
              {t('followUps.tabs.all')}
              {logsTotal != null ? (
                <span className={segmentTabsCountBadge}>{logsTotal}</span>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="queue" className={segmentTabsTrigger}>
              <CalendarClock className="size-4" />
              {t('followUps.tabs.queue')}
              {counts ? (
                <span className={segmentTabsCountBadge}>{counts.total}</span>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="quality" className={segmentTabsTrigger}>
              <Sparkles className="size-4" />
              {t('followUps.tabs.quality')}
              {qualityCounts ? (
                <span className={segmentTabsCountBadge}>{qualityCounts.total}</span>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="telephony" className={segmentTabsTrigger}>
              <PhoneCall className="size-4" />
              {t('telephonyCalls.tab')}
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="all" className="mt-4 space-y-4">
          <ListToolbar
            search={allFilters.search}
            onSearchChange={allFilters.setSearch}
            searchPlaceholder={t('followUps.allCalls.searchPlaceholder')}
            dateFilter={<DateRangeFilter value={allDateRange} onChange={allFilters.setFilters} label={t('common.dateFilter.byCall')} />}
            filters={[
              {
                key: 'type',
                label: t('customers.calls.filters.type'),
                value: allFilters.filters.type,
                options: customerCallLogTypeOptions,
                onChange: (value) => allFilters.setFilter('type', value)},
              {
                key: 'operatorId',
                label: t('customers.calls.filters.operator'),
                value: allFilters.filters.operatorId,
                options: (operators ?? []).map((op) => ({ value: op.id, label: op.fullName })),
                onChange: (value) => allFilters.setFilter('operatorId', value)},
            ]}
            onClear={allFilters.clearAll}
            showClear={allFilters.hasActiveFilters}
          />

          <PaginatedListView<CompanyCallLog>
            queryKey={[...queryKeys.followUps.logs(allFilters.params)]}
            url="/follow-ups/logs"
            params={allFilters.params}
            emptyTitle={t('followUps.allCalls.empty.title')}
            hasActiveFilters={allFilters.hasActiveFilters}
            onClearFilters={allFilters.clearAll}
            emptyAction={
              <Button asChild>
                <Link to="/orders/new">
                  <Phone className="size-4" />
                  {t('followUps.allCalls.logCall')}
                </Link>
              </Button>
            }
          >
            {(logs, { rowOffset }) => (
              <CallLogsTable logs={logs} rowOffset={rowOffset} showCustomer />
            )}
          </PaginatedListView>
        </TabsContent>

        <TabsContent value="queue" className="mt-4 space-y-4">
          <p className="text-sm text-muted-foreground">{t('followUps.queueTab.description')}</p>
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
                : undefined}))}
          />

          <PaginatedListView<FollowUpQueueItem>
            bare
            queryKey={[...queryKeys.followUps.queue(queueFilters.filters.filter), queueFilters.params]}
            url="/follow-ups/queue"
            params={queueParams}
            emptyTitle={t('followUps.empty.title')}
            hasActiveFilters={queueFilters.hasActiveFilters}
            onClearFilters={queueFilters.clearAll}
          >
            {(items) => (
              <div className="space-y-4">
                {items.map((item) => (
                  <FollowUpCard key={item.id} item={item} />
                ))}
              </div>
            )}
          </PaginatedListView>
        </TabsContent>

        <TabsContent value="quality" className="mt-4 space-y-4">
          <p className="text-sm text-muted-foreground">
            {t('followUps.quality.description')}
          </p>

          {qualityStats ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <FinanceSummaryCard
                icon={Smile}
                label={t('followUps.quality.stats.satisfaction')}
                value={
                  qualityStats.satisfactionRate != null
                    ? `${qualityStats.satisfactionRate}%`
                    : '—'
                }
                tone="green"
              />
              <FinanceSummaryCard
                icon={Frown}
                label={t('followUps.quality.stats.complaints')}
                value={String(qualityStats.dissatisfied)}
                tone="red"
              />
              <FinanceSummaryCard
                icon={CalendarClock}
                label={t('followUps.filters.today')}
                value={String(qualityStats.queue.today)}
                tone="blue"
              />
              <FinanceSummaryCard
                icon={AlarmClock}
                label={t('followUps.filters.overdue')}
                value={String(qualityStats.queue.overdue)}
                tone="amber"
              />
            </div>
          ) : null}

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
                  qualityFilters.setFilter('fulfillmentMode', value)},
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
                : undefined}))}
          />

          <PaginatedListView<FollowUpQueueItem>
            bare
            queryKey={[
              ...queryKeys.followUps.qualityQueue(qualityFilters.filters.filter),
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
        </TabsContent>

        <TabsContent value="telephony" className="mt-4 space-y-4">
          <p className="text-sm text-muted-foreground">
            {t('telephonyCalls.description')}
          </p>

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
                  { value: 'incoming', label: t('telephonyCalls.direction.incoming') },
                  { value: 'outgoing', label: t('telephonyCalls.direction.outgoing') },
                  { value: 'internal', label: t('telephonyCalls.direction.internal') },
                ],
                onChange: (value) =>
                  telephonyFilters.setFilter('direction', value)},
              {
                key: 'status',
                label: t('telephonyCalls.table.status'),
                value: telephonyFilters.filters.status,
                options: [
                  { value: 'answered', label: t('telephonyCalls.status.answered') },
                  { value: 'missed', label: t('telephonyCalls.status.missed') },
                  { value: 'busy', label: t('telephonyCalls.status.busy') },
                  { value: 'cancelled', label: t('telephonyCalls.status.cancelled') },
                  { value: 'failed', label: t('telephonyCalls.status.failed') },
                ],
                onChange: (value) => telephonyFilters.setFilter('status', value)},
            ]}
            onClear={telephonyFilters.clearAll}
            showClear={telephonyFilters.hasActiveFilters}
          />

          <PaginatedListView<TelephonyCall>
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
        </TabsContent>
      </Tabs>
    </div>
  );
}
