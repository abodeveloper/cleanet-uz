import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  CalendarClock,
  Frown,
  Lock,
  Phone,
  PhoneCall,
  PhoneOff,
  PhoneOutgoing,
  Smile,
  ShoppingBag,
  Star,
} from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Linking, View } from 'react-native';
import type {
  CompanyCallLog,
  FollowUpCallResult,
  FollowUpQueueItem,
  QualityCallResult,
} from '@/modules/follow-ups';
import {
  FOLLOW_UP_CALL_RESULTS,
  QUALITY_CALL_RESULTS,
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
  Select,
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

type Tab = 'all' | 'queue' | 'quality';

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
  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search, 400);
  const { data: counts } = useFollowUpCounts();
  const { data: qualityStats } = useQualityStats();

  const routeParams = useLocalSearchParams<{ tab?: string; urgency?: string }>();
  useRouteFilterSeed(
    [routeParams.tab ?? '', routeParams.urgency ?? ''].join('|'),
    useCallback(() => {
      if (
        routeParams.tab === 'all' ||
        routeParams.tab === 'queue' ||
        routeParams.tab === 'quality'
      ) {
        setTab(routeParams.tab);
      }
      if (typeof routeParams.urgency === 'string' && routeParams.urgency) {
        setUrgency(routeParams.urgency);
      }
    }, [routeParams.tab, routeParams.urgency]),
  );

  const isAll = tab === 'all';
  const url = isAll
    ? '/follow-ups/logs'
    : tab === 'queue'
      ? '/follow-ups/queue'
      : '/follow-ups/quality-queue';

  const hasActiveFilters =
    Boolean(search.trim()) || (!isAll && urgency !== 'all');
  const clearFilters = () => {
    setSearch('');
    setUrgency('all');
  };

  // «Barcha qo'ng'iroqlar» — navbat emas, jurnal: shoshilinchlik filtri
  // unga taalluqli emas, shuning uchun so'rovga qo'shilmaydi.
  const list = useInfiniteList<FollowUpQueueItem | CompanyCallLog>(
    queryKeys.followUps.queue(`${tab}-${urgency}`),
    url,
    {
      params: isAll
        ? { search: debounced || undefined }
        : { urgency, search: debounced || undefined },
    },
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
        {isAll ? null : (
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
      </View>

      <View className="flex-1 bg-background">
        <InfiniteList<FollowUpQueueItem | CompanyCallLog>
          header={
            /* Sifat bo'limining KPI'lari — «qancha mijoz rozi» degan
               raqam navbatning ustida turishi kerak, aks holda operator
               uni umuman ko'rmaydi. */
            tab === 'quality' && qualityStats ? (
              <MetricGrid>
                <MetricCard
                  label={t('followUps.quality.stats.satisfaction')}
                  value={
                    qualityStats.satisfactionRate != null
                      ? `${qualityStats.satisfactionRate}%`
                      : '—'
                  }
                  icon={Smile}
                  tone="success"
                />
                <MetricCard
                  label={t('followUps.quality.stats.complaints')}
                  value={String(qualityStats.dissatisfied)}
                  icon={Frown}
                  tone={qualityStats.dissatisfied > 0 ? 'destructive' : 'default'}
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
            ) : tab === 'quality' ? (
              <QualityFollowUpCard
                item={item as FollowUpQueueItem}
                showCreateOrder={showLogCall}
              />
            ) : (
              <QueueFollowUpCard
                item={item as FollowUpQueueItem}
                showCreateOrder={showLogCall}
              />
            )
          }
          emptyIcon={PhoneCall}
          emptyTitle={
            isAll
              ? t('followUps.allCalls.empty.title')
              : t('followUps.empty.title')
          }
          emptyDescription={
            isAll
              ? t('followUps.allCalls.empty.description')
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
  showCreateOrder,
}: {
  item: FollowUpQueueItem;
  showCreateOrder: boolean;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const { formatDateTime } = useFormatDate();

  const [callSheet, setCallSheet] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [result, setResult] = useState<FollowUpCallResult>('no_order');
  const [note, setNote] = useState('');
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
  const canSubmitComplete = note.trim().length > 0;

  return (
    <>
      <Card tone={item.urgency === 'overdue' ? 'destructive' : 'default'}>
        <View className="flex-row items-start gap-3">
          <View className="flex-1 gap-1">
            <Text variant="subheading" numberOfLines={1}>
              {item.customer.fullName}
            </Text>
            <Text variant="caption" tone="muted">
              {phone ?? '—'}
            </Text>
          </View>
          <Badge
            label={t(`followUps.urgency.${item.urgency}`)}
            tone={urgencyTone}
          />
        </View>

        <View className="mt-2">
          <StatRow
            label={t('followUps.scheduledAt', { date: '' }).replace(': ', '')}
            value={formatDateTime(item.scheduledAt)}
          />
          {item.order ? (
            <StatRow
              label={t('followUps.quality.orderLabel', {
                number: item.order.orderNumber,
              })}
              value=""
            />
          ) : null}
          {item.notes ? (
            <StatRow label={t('common.fields.notes')} value={item.notes} />
          ) : null}
        </View>

        <ActionRow>
          {showCreateOrder ? (
            <Button
              label={t('followUps.actions.createOrder')}
              icon={ShoppingBag}
              className="flex-1"
              haptic="medium"
              onPress={() => router.push(newOrderParams(item))}
            />
          ) : null}
          {phone ? (
            <Button
              label={t('followUps.actions.call')}
              icon={Phone}
              variant="outline"
              className="flex-1"
              onPress={() => void Linking.openURL(`tel:${phone}`)}
            />
          ) : null}
        </ActionRow>

        <ActionRow>
          <Button
            label={t('followUps.actions.calledBack')}
            icon={PhoneCall}
            variant="outline"
            className="flex-1"
            onPress={() => {
              setResult('no_order');
              setNote('');
              setCallSheet(true);
            }}
          />
          <Button
            label={t('followUps.actions.reschedule')}
            icon={CalendarClock}
            variant="outline"
            className="flex-1"
            onPress={() => {
              setScheduledAt(toDatetimeLocalValue(item.scheduledAt));
              setRescheduleNotes(item.notes ?? '');
              setRescheduleOpen(true);
            }}
          />
        </ActionRow>

        <View className="mt-2 flex-row gap-2">
          <Button
            label={t('common.actions.details')}
            variant="ghost"
            size="sm"
            onPress={() => router.push(`/customers/${item.customer!.id}`)}
          />
          <Button
            label={t('followUps.actions.cancel')}
            variant="ghost"
            size="sm"
            icon={PhoneOff}
            onPress={() => setCancelOpen(true)}
          />
        </View>
      </Card>

      <Sheet
        visible={callSheet}
        onClose={() => setCallSheet(false)}
        title={t('followUps.complete.title')}
        subtitle={item.customer.fullName}
      >
        <Select
          label={t('common.fields.status')}
          value={result}
          onChange={(value) => setResult(value as FollowUpCallResult)}
          options={FOLLOW_UP_CALL_RESULTS.map((value) => ({
            value,
            label: t(`followUps.complete.results.${value}`),
          }))}
        />
        <TextField
          label={t('followUps.complete.noteLabel')}
          placeholder={t('followUps.complete.notePlaceholder')}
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
          disabled={!canSubmitComplete}
          onPress={() =>
            complete.mutate(
              { id: item.id, result, note: note.trim() },
              { onSuccess: () => setCallSheet(false) },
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

  return (
    <>
      <Card tone={item.urgency === 'overdue' ? 'destructive' : 'default'}>
        <View className="flex-row items-start gap-3">
          <View className="flex-1 gap-1">
            <View className="flex-row flex-wrap items-center gap-2">
              <Text variant="subheading" numberOfLines={1}>
                {item.customer.fullName}
              </Text>
              {locked ? (
                <Badge label={t('followUps.quality.activatesLater')} icon={Lock} />
              ) : (
                <Badge
                  label={t(`followUps.urgency.${item.urgency}`)}
                  tone={urgencyTone}
                />
              )}
            </View>
            <Text variant="caption" tone="muted">
              {phone ?? '—'}
            </Text>
          </View>
        </View>

        <View className="mt-2">
          {item.order ? (
            <StatRow
              label={t('followUps.quality.orderLabel', {
                number: item.order.orderNumber,
              })}
              value={
                item.order.deliveredAt
                  ? formatDateTime(item.order.deliveredAt)
                  : ''
              }
            />
          ) : null}
          <Text variant="caption" tone="muted">
            {t('followUps.quality.prompt')}
          </Text>
          {item.notes ? (
            <StatRow label={t('common.fields.notes')} value={item.notes} />
          ) : null}
        </View>

        {locked ? (
          <Callout
            tone="info"
            title={t('followUps.quality.activatesLater')}
            description={t('followUps.quality.lockedHint')}
          />
        ) : null}

        <ActionRow>
          <Button
            label={t('followUps.quality.actions.recordFeedback')}
            icon={Star}
            className="flex-1"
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
              className="flex-1"
              onPress={() => void Linking.openURL(`tel:${phone}`)}
            />
          ) : null}
        </ActionRow>

        <ActionRow>
          <Button
            label={t('followUps.quality.actions.unreachable')}
            icon={PhoneOff}
            variant="outline"
            className="flex-1"
            disabled={locked || complete.isPending}
            onPress={() =>
              complete.mutate({ id: item.id, result: 'unreachable' })
            }
          />
          <Button
            label={t('followUps.actions.reschedule')}
            icon={CalendarClock}
            variant="outline"
            className="flex-1"
            onPress={() => {
              setScheduledAt(toDatetimeLocalValue(item.scheduledAt));
              setRescheduleOpen(true);
            }}
          />
        </ActionRow>

        <View className="mt-2 flex-row gap-2">
          {item.order ? (
            <Button
              label={t('common.actions.details')}
              variant="ghost"
              size="sm"
              onPress={() => router.push(`/orders/${item.order!.id}`)}
            />
          ) : null}
          {showCreateOrder ? (
            <Button
              label={t('followUps.actions.createOrder')}
              variant="ghost"
              size="sm"
              icon={ShoppingBag}
              onPress={() => router.push(newOrderParams(item))}
            />
          ) : null}
        </View>
      </Card>

      <Sheet
        visible={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
        title={t('followUps.quality.feedback.title')}
        subtitle={item.customer.fullName}
      >
        <Select
          label={t('common.fields.status')}
          value={result}
          onChange={(value) => setResult(value as QualityCallResult)}
          options={QUALITY_CALL_RESULTS.map((value) => ({
            value,
            label: t(`followUps.quality.feedback.results.${value}`),
          }))}
        />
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
