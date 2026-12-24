import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  CalendarClock,
  ClipboardList,
  Frown,
  Lock,
  Phone,
  PhoneCall,
  PhoneOff,
  PhoneOutgoing,
  Meh,
  PhoneMissed,
  Smile,
  Sparkles,
  ShoppingBag,
  MessageSquare,
} from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import type {
  CompanyCallLog,
  FollowUpQueueItem,
  FollowUpHistoryItem,
  QualityCallResult,
  CompleteFollowUpInput,
} from '@/modules/follow-ups';
import {
  canSubmitCompleteFollowUp,
  emptyCompleteFollowUpInput,
  formatOperatorCallReason,
  qualityCompletionLabelKey,
  buildQualityHistoryParams,
  qualityHistoryFilterCounts,
  useCancelFollowUp,
  useCompleteFollowUp,
  useCompleteQualityCall,
  useFollowUpCounts,
  useQualityStats,
  useRescheduleFollowUp,
} from '@/modules/follow-ups';
import { useSubscriptionWriteBlocked } from '@/modules/subscription';
import { queryKeys } from '~/api';
import { AppTopBar } from '~/components/app/AppTopBar';
import {
  ActionRow,
  Badge,
  Button,
  Callout,
  Card,
  ConfirmSheet,
  IconButton,
  DatetimeField,
  FilterChips,
  InfiniteList,
  MetricCard,
  MetricGrid,
  SearchField,
  SegmentedControl,
  Sheet,
  StatRow,
  Text,
  TextField,
} from '~/components/ui';
import { useFormatDate, useLabels, useTranslation } from '~/i18n';
import { toDatetimeLocalValue } from '~/lib/format-date';
import { canCreateOrder } from '~/lib/role-access';
import { useDebouncedValue } from '~/lib/use-debounced-value';
import { useInfiniteList } from '~/lib/use-infinite-list';
import { useRouteFilterSeed } from '~/lib/use-route-filter-seed';
import { useCurrentRole } from '~/stores/auth-store';
import { FollowUpCompleteFields } from '~/features/follow-ups/FollowUpCompleteFields';
import { QualityHistoryCard } from '~/features/follow-ups/QualityHistoryCard';
import { QualityFeedbackOutcomeGrid } from '~/features/follow-ups/OutcomeOptionGrid';

type Tab = 'all' | 'queue' | 'quality' | 'quality-history';

function newOrderParams(item: FollowUpQueueItem) {
  const customer = item.customer!;
  return {
    pathname: '/orders/new' as const,
    params: {
      followUpId: item.id,
      customerId: customer.id,
      phone: customer.phoneNumber,
    },
  };
}

/** Qayta qo'ng'iroqlar navbati — web `FollowUpsPage` bilan bir xil amallar. */
export default function FollowUpsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const role = useCurrentRole();
  const writeBlocked = useSubscriptionWriteBlocked();
  const showLogCall = canCreateOrder(role) && !writeBlocked;

  const [tab, setTab] = useState<Tab>('queue');
  const [urgency, setUrgency] = useState('all');
  const [satisfactionFilter, setSatisfactionFilter] = useState('');
  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search, 400);
  const { data: counts } = useFollowUpCounts();
  const { data: qualityStats } = useQualityStats();
  const qualityHistoryCounts = qualityHistoryFilterCounts(qualityStats);

  const routeParams = useLocalSearchParams<{ tab?: string; urgency?: string }>();
  useRouteFilterSeed(
    [routeParams.tab ?? '', routeParams.urgency ?? ''].join('|'),
    useCallback(() => {
      if (
        routeParams.tab === 'all' ||
        routeParams.tab === 'queue' ||
        routeParams.tab === 'quality' ||
        routeParams.tab === 'quality-history'
      ) {
        setTab(routeParams.tab);
      }
      if (typeof routeParams.urgency === 'string' && routeParams.urgency) {
        setUrgency(routeParams.urgency);
      }
    }, [routeParams.tab, routeParams.urgency]),
  );

  const isAll = tab === 'all';
  const isQualityHistory = tab === 'quality-history';
  const url = isAll
    ? '/follow-ups/logs'
    : isQualityHistory
      ? '/follow-ups/history'
      : '/follow-ups/queue';

  const hasActiveFilters =
    Boolean(search.trim()) ||
    (tab === 'queue' && urgency !== 'all') ||
    (isQualityHistory && Boolean(satisfactionFilter));
  const clearFilters = () => {
    setSearch('');
    setUrgency('all');
    setSatisfactionFilter('');
  };

  const listParams = isAll
    ? { search: debounced || undefined }
    : isQualityHistory
      ? buildQualityHistoryParams(
          { satisfaction: satisfactionFilter },
          debounced,
        )
      : {
          kind: tab === 'quality' ? 'quality' : 'sales',
          filter: urgency === 'all' ? undefined : urgency,
          search: debounced || undefined,
        };

  const list = useInfiniteList<FollowUpQueueItem | CompanyCallLog | FollowUpHistoryItem>(
    queryKeys.followUps.queue(`${tab}-${urgency}-${satisfactionFilter}`),
    url,
    { params: listParams },
  );

  return (
    <>
      <AppTopBar
        title={t('followUps.title')}
        right={
          /* Yorliqli tugma 390pt panelda sarlavhani «Barc…» qilib
             qirqib qo'yardi — mobil panelda amal faqat ikonka. */
          showLogCall ? (
            <IconButton
              icon={PhoneOutgoing}
              accessibilityLabel={t('followUps.allCalls.logCall')}
              onPress={() => router.push('/orders/new')}
            />
          ) : undefined
        }
      />

      <View className="gap-3 bg-background px-4 pb-2 pt-3">
        <SegmentedControl<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { value: 'all', label: t('followUps.tabs.all') },
            { value: 'queue', label: t('followUps.tabs.queue') },
            { value: 'quality', label: t('followUps.tabs.quality') },
            { value: 'quality-history', label: t('followUps.tabs.qualityHistory') },
          ]}
        />
        <SearchField
          value={search}
          onChangeText={setSearch}
          placeholder={
            isAll
              ? t('followUps.allCalls.searchPlaceholder')
              : t('followUps.searchPlaceholder')
          }
        />
        {isAll || isQualityHistory ? null : (
        <FilterChips
          value={urgency}
          onChange={setUrgency}
          options={[
            { value: 'all', label: t('followUps.filters.all') },
            {
              value: 'overdue',
              label: t('followUps.filters.overdue'),
              count: counts?.overdue,
            },
            {
              value: 'today',
              label: t('followUps.filters.today'),
              count: counts?.today,
            },
            {
              value: 'upcoming',
              label: t('followUps.filters.upcoming'),
              count: counts?.upcoming,
            },
          ]}
        />
        )}
        {isQualityHistory ? (
          <FilterChips
            value={satisfactionFilter}
            onChange={setSatisfactionFilter}
            options={[
              {
                value: '',
                label: t('followUps.quality.history.filters.all'),
                count: qualityHistoryCounts.all,
              },
              {
                value: 'satisfied',
                label: t('followUps.quality.history.filters.satisfied'),
                count: qualityHistoryCounts.satisfied,
              },
              {
                value: 'neutral',
                label: t('followUps.quality.history.filters.neutral'),
                count: qualityHistoryCounts.neutral,
              },
              {
                value: 'dissatisfied',
                label: t('followUps.quality.history.filters.dissatisfied'),
                count: qualityHistoryCounts.dissatisfied,
              },
              {
                value: 'unreachable',
                label: t('followUps.quality.history.filters.unreachable'),
                count: qualityHistoryCounts.unreachable,
              },
            ]}
          />
        ) : null}
      </View>

      <View className="flex-1 bg-background">
        <InfiniteList<FollowUpQueueItem | CompanyCallLog | FollowUpHistoryItem>
          header={
            tab === 'quality-history' && qualityStats ? (
              <MetricGrid>
                <MetricCard
                  label={t('followUps.quality.history.stats.satisfaction')}
                  value={
                    qualityStats.satisfactionRate != null
                      ? `${qualityStats.satisfactionRate}%`
                      : '—'
                  }
                  icon={Smile}
                  tone="success"
                />
                <MetricCard
                  label={t('followUps.quality.history.stats.rated')}
                  value={String(qualityStats.rated)}
                  icon={Meh}
                />
                <MetricCard
                  label={t('followUps.quality.history.stats.complaints')}
                  value={String(qualityStats.dissatisfied)}
                  icon={Frown}
                  tone={qualityStats.dissatisfied > 0 ? 'destructive' : 'default'}
                />
                <MetricCard
                  label={t('followUps.quality.history.stats.unreachable')}
                  value={String(qualityStats.unreachable ?? 0)}
                  icon={PhoneMissed}
                />
              </MetricGrid>
            ) : undefined
          }
          items={list.items}
          total={list.total}
          isLoading={list.isLoading}
          isRefetching={list.isRefetching}
          isFetchingNextPage={list.isFetchingNextPage}
          error={list.error}
          onEndReached={list.loadMore}
          onRefresh={() => void list.refetch()}
          keyExtractor={(item) => item.id}
          renderItem={(item) =>
            isAll ? (
              <CallLogCard log={item as unknown as CompanyCallLog} />
            ) : isQualityHistory ? (
              <QualityHistoryCard item={item as FollowUpHistoryItem} />
            ) : tab === 'quality' ? (
              <QualityFollowUpCard
                item={item as FollowUpQueueItem}
                showCreateOrder={showLogCall}
              />
            ) : (
              <QueueFollowUpCard
                item={item as FollowUpQueueItem}
                allowOrder={showLogCall}
              />
            )
          }
          emptyIcon={PhoneCall}
          emptyTitle={
            isAll
              ? t('followUps.allCalls.empty.title')
              : isQualityHistory
                ? t('followUps.quality.history.empty.title')
                : tab === 'quality'
                  ? t('followUps.quality.empty.title')
                  : t('followUps.empty.title')
          }
          emptyDescription={
            isAll
              ? t('followUps.allCalls.empty.description')
              : isQualityHistory
                ? t('followUps.quality.history.empty.description')
                : tab === 'quality'
                  ? t('followUps.quality.empty.description')
                  : t('followUps.empty.description')
          }
          hasActiveFilters={hasActiveFilters}
          onClearFilters={clearFilters}
        />
      </View>
    </>
  );
}

function QueueFollowUpCard({
  item,
  allowOrder,
}: {
  item: FollowUpQueueItem;
  allowOrder: boolean;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const { formatDateTime } = useFormatDate();

  const [callSheet, setCallSheet] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [completeForm, setCompleteForm] = useState<CompleteFollowUpInput>(() =>
    emptyCompleteFollowUpInput(allowOrder ? 'order' : 'call_later'),
  );
  const [scheduledAt, setScheduledAt] = useState(() =>
    toDatetimeLocalValue(item.scheduledAt),
  );
  const [rescheduleNotes, setRescheduleNotes] = useState(item.notes ?? '');

  const complete = useCompleteFollowUp();
  const cancel = useCancelFollowUp();
  const reschedule = useRescheduleFollowUp();

  if (!item.customer) return null;

  const phone = item.customer.phoneNumber;
  const urgencyTone =
    item.urgency === 'overdue'
      ? 'destructive'
      : item.urgency === 'today'
        ? 'warning'
        : 'neutral';
  const canSubmitComplete = canSubmitCompleteFollowUp(completeForm);
  const isOrderResult = completeForm.result === 'order';
  const reasonText = formatOperatorCallReason(
    item.reasonCategory,
    item.notes,
    t,
    'followUpDeferReasons',
  );

  return (
    <>
      <Card
        contentClassName="gap-3"
        tone={item.urgency === 'overdue' ? 'destructive' : 'default'}
      >
        <View className="flex-row items-start gap-2.5">
          <View className="h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10">
            <CalendarClock size={18} color="#0d9488" />
          </View>
          <View className="min-w-0 flex-1 gap-1">
            <Text variant="subheading">{item.customer.fullName}</Text>
            <Text variant="caption" tone="muted">
              {phone ?? '—'}
            </Text>
            <View className="flex-row flex-wrap gap-1.5 pt-0.5">
              <Badge label={t('followUps.scheduledBadge')} tone="primary" />
              <Badge
                label={t(`followUps.urgency.${item.urgency}`)}
                tone={urgencyTone}
              />
            </View>
          </View>
        </View>

        <View className="gap-1.5 rounded-xl border border-border bg-muted/20 p-2.5">
          <Text variant="caption" tone="muted">
            {t('followUps.scheduledAt', {
              date: formatDateTime(item.scheduledAt),
            })}
          </Text>
          {reasonText ? (
            <Text variant="caption" className="text-foreground/90">
              {reasonText}
            </Text>
          ) : null}
        </View>

        <View className="gap-2 border-t border-border/60 pt-3">
          <Button
            label={t('followUps.actions.recordOutcome')}
            icon={ClipboardList}
            fullWidth
            haptic="medium"
            onPress={() => {
              setCompleteForm(emptyCompleteFollowUpInput(allowOrder ? 'order' : 'call_later'));
              setCallSheet(true);
            }}
          />
          {phone ? (
            <Button
              label={t('followUps.actions.call')}
              icon={Phone}
              variant="outline"
              fullWidth
              onPress={() => void Linking.openURL(`tel:${phone}`)}
            />
          ) : null}
          <View className="flex-row gap-2">
            <Button
              label={t('followUps.actions.reschedule')}
              icon={CalendarClock}
              variant="outline"
              className="min-w-0 flex-1"
              onPress={() => {
                setScheduledAt(toDatetimeLocalValue(item.scheduledAt));
                setRescheduleNotes(item.notes ?? '');
                setRescheduleOpen(true);
              }}
            />
            <Button
              label={t('followUps.actions.cancel')}
              variant="ghost"
              size="sm"
              icon={PhoneOff}
              className="min-w-0 flex-1"
              onPress={() => setCancelOpen(true)}
            />
          </View>
        </View>
      </Card>

      <Sheet
        visible={callSheet}
        onClose={() => setCallSheet(false)}
        title={t('followUps.complete.title')}
        subtitle={t('followUps.complete.description')}
      >
        <FollowUpCompleteFields
          value={completeForm}
          onChange={setCompleteForm}
          allowOrder={allowOrder}
        />
        <Button
          label={
            isOrderResult
              ? t('followUps.complete.continueToOrder')
              : t('common.actions.save')
          }
          size="lg"
          fullWidth
          haptic="success"
          loading={complete.isPending}
          disabled={!isOrderResult && !canSubmitComplete}
          onPress={() => {
            if (isOrderResult) {
              router.push(newOrderParams(item));
              setCallSheet(false);
              return;
            }
            complete.mutate(
              { id: item.id, ...completeForm },
              { onSuccess: () => setCallSheet(false) },
            );
          }}
        />
      </Sheet>

      <Sheet
        visible={rescheduleOpen}
        onClose={() => setRescheduleOpen(false)}
        title={t('followUps.reschedule.title')}
        subtitle={t('followUps.reschedule.description')}
      >
        <DatetimeField
          label={t('operatorCall.fields.scheduledAt')}
          value={scheduledAt}
          onChange={setScheduledAt}
        />
        <TextField
          label={t('common.fields.notes')}
          value={rescheduleNotes}
          onChangeText={setRescheduleNotes}
        />
        <Button
          label={t('common.actions.save')}
          size="lg"
          fullWidth
          haptic="success"
          loading={reschedule.isPending}
          disabled={!scheduledAt}
          onPress={() =>
            reschedule.mutate(
              {
                id: item.id,
                scheduledAt,
                notes: rescheduleNotes.trim() || undefined,
              },
              { onSuccess: () => setRescheduleOpen(false) },
            )
          }
        />
      </Sheet>

      <ConfirmSheet
        visible={cancelOpen}
        onClose={() => setCancelOpen(false)}
        loading={cancel.isPending}
        destructive
        title={t('followUps.cancel.title')}
        description={t('followUps.cancel.description', {
          name: item.customer.fullName,
        })}
        onConfirm={() =>
          cancel.mutate(
            { id: item.id },
            { onSuccess: () => setCancelOpen(false) },
          )
        }
      />
    </>
  );
}

function QualityFollowUpCard({
  item,
  showCreateOrder,
}: {
  item: FollowUpQueueItem;
  showCreateOrder: boolean;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const { formatDateTime } = useFormatDate();

  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [result, setResult] = useState<QualityCallResult>('satisfied');
  const [note, setNote] = useState('');
  const [scheduledAt, setScheduledAt] = useState(() =>
    toDatetimeLocalValue(item.scheduledAt),
  );

  const complete = useCompleteQualityCall();
  const reschedule = useRescheduleFollowUp();

  if (!item.customer) return null;

  const phone = item.customer.phoneNumber;
  const locked = item.urgency === 'upcoming';
  const noteRequired = result === 'dissatisfied';
  const canSubmit = !noteRequired || note.trim().length > 0;
  const urgencyTone =
    item.urgency === 'overdue'
      ? 'destructive'
      : item.urgency === 'today'
        ? 'warning'
        : 'neutral';
  const fulfillmentMode = item.order?.fulfillmentMode ?? 'workshop';

  return (
    <>
      <Card
        contentClassName="gap-3"
        tone={item.urgency === 'overdue' ? 'destructive' : 'default'}
      >
        <View className="flex-row items-start gap-2.5">
          <View className="h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-100 dark:bg-violet-950/50">
            <Sparkles size={18} color="#7c3aed" />
          </View>
          <View className="min-w-0 flex-1 gap-1">
            <Text variant="subheading">{item.customer.fullName}</Text>
            <Text variant="caption" tone="muted">
              {phone ?? '—'}
            </Text>
            <View className="flex-row flex-wrap gap-1.5 pt-0.5">
              {item.customer.segment && item.customer.segment !== 'sifat' ? (
                <Badge
                  label={t(`customerSegment.${item.customer.segment}`)}
                />
              ) : null}
              <View className="self-start rounded-full bg-violet-100 px-2.5 py-1 dark:bg-violet-950/50">
                <Text className="text-xs font-semibold text-violet-700 dark:text-violet-300">
                  {t('followUps.quality.badge')}
                </Text>
              </View>
              {locked ? (
                <Badge
                  label={t('followUps.quality.activatesLater')}
                  icon={Lock}
                />
              ) : (
                <Badge
                  label={t(`followUps.urgency.${item.urgency}`)}
                  tone={urgencyTone}
                />
              )}
            </View>
          </View>
        </View>

        {item.order ? (
          <Pressable
            onPress={() => router.push(`/orders/${item.order!.id}`)}
            className="gap-1.5 rounded-xl border border-border bg-muted/20 p-2.5"
          >
            <View className="flex-row flex-wrap items-center gap-2">
              <ShoppingBag size={14} color="#0d9488" />
              <Text variant="bodyStrong" tone="primary">
                {t('followUps.quality.orderLabel', {
                  number: item.order.orderNumber,
                })}
              </Text>
              <Badge
                label={t(`fulfillmentMode.short.${fulfillmentMode}`)}
                tone="neutral"
              />
            </View>
            {item.order.deliveredAt ? (
              <Text variant="caption" tone="muted">
                {t(qualityCompletionLabelKey(item.order.fulfillmentMode), {
                  date: formatDateTime(item.order.deliveredAt),
                })}
              </Text>
            ) : null}
          </Pressable>
        ) : null}

        <View className="rounded-lg border border-violet-200/70 bg-violet-50/50 px-3 py-2 dark:border-violet-900/40 dark:bg-violet-950/20">
          <Text
            variant="caption"
            className="font-medium text-violet-950 dark:text-violet-100"
          >
            {t('followUps.quality.prompt')}
          </Text>
          {item.notes ? (
            <Text variant="caption" tone="muted" className="mt-1">
              {item.notes}
            </Text>
          ) : null}
        </View>

        {locked ? (
          <Callout
            tone="info"
            title={t('followUps.quality.activatesLater')}
            description={t('followUps.quality.lockedHint')}
          />
        ) : null}

        <View className="gap-2 border-t border-border/60 pt-3">
          <Button
            label={t('followUps.quality.actions.recordFeedback')}
            icon={MessageSquare}
            fullWidth
            disabled={locked}
            onPress={() => {
              setResult('satisfied');
              setNote('');
              setFeedbackOpen(true);
            }}
          />
          {phone ? (
            <Button
              label={t('followUps.actions.call')}
              icon={Phone}
              variant="outline"
              fullWidth
              onPress={() => void Linking.openURL(`tel:${phone}`)}
            />
          ) : null}
          <View className="flex-row gap-2">
            <Button
              label={t('followUps.quality.actions.unreachable')}
              icon={PhoneOff}
              variant="outline"
              className="min-w-0 flex-1"
              disabled={locked || complete.isPending}
              onPress={() =>
                complete.mutate({ id: item.id, result: 'unreachable' })
              }
            />
            <Button
              label={t('followUps.actions.reschedule')}
              icon={CalendarClock}
              variant="outline"
              className="min-w-0 flex-1"
              onPress={() => {
                setScheduledAt(toDatetimeLocalValue(item.scheduledAt));
                setRescheduleOpen(true);
              }}
            />
          </View>
          {item.order ? (
            <Button
              label={t('common.actions.details')}
              variant="ghost"
              size="sm"
              onPress={() => router.push(`/orders/${item.order!.id}`)}
            />
          ) : null}
        </View>
      </Card>

      <Sheet
        visible={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
        title={t('followUps.quality.feedback.title')}
        subtitle={t('followUps.quality.feedback.description')}
      >
        <QualityFeedbackOutcomeGrid value={result} onChange={setResult} />
        <TextField
          label={
            noteRequired
              ? `${t('followUps.quality.feedback.noteLabel')} *`
              : t('followUps.quality.feedback.noteLabel')
          }
          placeholder={t('followUps.quality.feedback.notePlaceholder')}
          value={note}
          onChangeText={setNote}
          multiline
        />
        <Button
          label={t('common.actions.save')}
          size="lg"
          fullWidth
          haptic="success"
          loading={complete.isPending}
          disabled={!canSubmit}
          onPress={() =>
            complete.mutate(
              {
                id: item.id,
                result,
                note: note.trim() || undefined,
              },
              { onSuccess: () => setFeedbackOpen(false) },
            )
          }
        />
      </Sheet>

      <Sheet
        visible={rescheduleOpen}
        onClose={() => setRescheduleOpen(false)}
        title={t('followUps.reschedule.title')}
        subtitle={t('followUps.reschedule.description')}
      >
        <DatetimeField
          label={t('operatorCall.fields.scheduledAt')}
          value={scheduledAt}
          onChange={setScheduledAt}
        />
        <Button
          label={t('common.actions.save')}
          size="lg"
          fullWidth
          haptic="success"
          loading={reschedule.isPending}
          disabled={!scheduledAt}
          onPress={() =>
            reschedule.mutate(
              { id: item.id, scheduledAt },
              { onSuccess: () => setRescheduleOpen(false) },
            )
          }
        />
      </Sheet>
    </>
  );
}

/**
 * Qo'ng'iroq jurnalining bitta yozuvi — kim, kimga, qachon va natija.
 * Bu bo'lim navbat emas: amal tugmalari yo'q, faqat tarix.
 */
function CallLogCard({ log }: { log: CompanyCallLog }) {
  const { t } = useTranslation();
  const router = useRouter();
  const labels = useLabels();
  const { formatDateTime } = useFormatDate();

  return (
    <Card
      onPress={
        log.customer ? () => router.push(`/customers/${log.customer!.id}`) : undefined
      }
    >
      <View className="flex-row items-start justify-between gap-2">
        <View className="flex-1 gap-1">
          <Text variant="subheading" numberOfLines={1}>
            {log.customer?.fullName ?? t('followUps.allCalls.table.customer')}
          </Text>
          {log.customer?.phoneNumber ? (
            <Text variant="caption" tone="muted">
              {log.customer.phoneNumber}
            </Text>
          ) : null}
        </View>
        <Badge
          label={
            labels.customerCallLogTypes.find(
              (option) => option.value === log.type,
            )?.label ?? log.type
          }
          tone="info"
        />
      </View>

      <Text variant="caption" tone="muted">
        {formatDateTime(log.createdAt)}
        {log.operator ? ` \u00b7 ${log.operator.fullName}` : ''}
        {log.order ? ` \u00b7 #${log.order.orderNumber}` : ''}
      </Text>

      {log.notes ? <Text variant="body">{log.notes}</Text> : null}

      {log.customer?.phoneNumber ? (
        <ActionRow>
          <Button
            label={t('followUps.actions.call')}
            icon={Phone}
            variant="outline"
            size="sm"
            onPress={() =>
              void Linking.openURL(`tel:${log.customer!.phoneNumber}`)
            }
          />
        </ActionRow>
      ) : null}
    </Card>
  );
}
