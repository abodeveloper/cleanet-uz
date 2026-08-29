import { useRouter } from 'expo-router';
import {
  AlertTriangle,
  Factory,
  Package,
  RefreshCw,
  UserPlus,
  Users,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import type { WorkshopItemCard, WorkshopWorker } from '@/modules/operations';
import { useWorkshopOps } from '@/modules/operations';
import {
  useMeasureAndWash,
  useOrderFormData,
  useStartPackaging,
} from '@/modules/orders';
import { formatShortId } from '~/lib/short-id';
import {
  ActionRow,
  Badge,
  Button,
  Callout,
  Card,
  CardHeader,
  Divider,
  ListRow,
  MetricCard,
  MetricGrid,
  Screen,
  ScreenHeader,
  SegmentedControl,
  Select,
  Sheet,
  SkeletonMetrics,
  Text,
} from '~/components/ui';
import { WasherManagerSheet } from '~/features/tasks/WasherManagerSheet';
import { useTranslation } from '~/i18n';

type Tab = 'workers' | 'queues';

/**
 * Sex doskasi — kim nima ustida ishlayapti va navbatda nima turibdi.
 * Web'dagi kanban ustunlari mobil ekranga sig'maydi, shuning uchun
 * xodim bo'yicha yig'ilgan ro'yxat: kim band, kim bo'sh.
 */
export default function WorkshopScreen() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('workers');
  const { data, isLoading, refetch, isRefetching } = useWorkshopOps();

  const summary = data?.summary;

  return (
    <>
      <ScreenHeader title={t('operations.workshop.title')} />

      <Screen onRefresh={() => void refetch()} refreshing={isRefetching}>
        {isLoading ? (
          <SkeletonMetrics count={4} />
        ) : (
          <>
            <MetricGrid>
              <MetricCard
                label={t('operations.workshop.washQueued')}
                value={String(summary?.washQueued ?? 0)}
                icon={Package}
                tone="warning"
                tooltip={t('operations.workshop.hints.washQueued')}
              />
              <MetricCard
                label={t('operations.workshop.washing')}
                value={String(summary?.washing ?? 0)}
                icon={Factory}
                tone="primary"
                tooltip={t('operations.workshop.hints.washing')}
              />
              <MetricCard
                label={t('operations.workshop.packQueued')}
                value={String(summary?.packQueued ?? 0)}
                icon={Package}
                tooltip={t('operations.workshop.hints.packQueued')}
              />
              <MetricCard
                label={t('operations.workshop.rewashCount')}
                value={String(summary?.rewashCount ?? 0)}
                icon={RefreshCw}
                tone={summary?.rewashCount ? 'destructive' : 'default'}
                tooltip={t('operations.workshop.hints.rewashCount')}
              />
            </MetricGrid>

            {summary?.stuckCount ? (
              <Callout
                tone="destructive"
                icon={AlertTriangle}
                title={t('operations.workshop.stuckCount')}
                description={t('operations.workshop.stuckHint', {
                  count: summary.stuckCount,
                })}
              />
            ) : null}

            <SegmentedControl<Tab>
              value={tab}
              onChange={setTab}
              options={[
                { value: 'workers', label: t('operations.workshop.teamSection') },
                { value: 'queues', label: t('operations.workshop.queuesSection') },
              ]}
            />

            {tab === 'workers' ? (
              <>
                <WorkerGroup
                  title={t('operations.workshop.tabWashers')}
                  workers={data?.washers ?? []}
                />
                <WorkerGroup
                  title={t('operations.workshop.tabPackagers')}
                  workers={data?.packagers ?? []}
                />
              </>
            ) : (
              <>
                <QueueGroup
                  title={t('operations.workshop.washQueueHeading')}
                  items={data?.queues.wash ?? []}
                />
                <QueueGroup
                  title={t('operations.workshop.packQueueHeading')}
                  items={data?.queues.pack ?? []}
                />
              </>
            )}
          </>
        )}
      </Screen>
    </>
  );
}

function WorkerGroup({
  title,
  workers,
}: {
  title: string;
  workers: WorkshopWorker[];
}) {
  const { t } = useTranslation();

  if (workers.length === 0) return null;

  return (
    <Card padded={false}>
      <View className="p-4 pb-2">
        <CardHeader title={title} icon={Users} />
      </View>
      {workers.map((worker, index) => (
        <View key={worker.workerId}>
          {index > 0 ? <Divider inset /> : null}
          <ListRow
            title={worker.workerName}
            subtitle={worker.phone}
            showChevron={false}
            right={
              <Badge
                label={
                  worker.status === 'working'
                    ? `${worker.activeCount}`
                    : t('operations.status.idle')
                }
                tone={worker.status === 'working' ? 'primary' : 'neutral'}
              />
            }
          />
        </View>
      ))}
    </Card>
  );
}

function QueueGroup({
  title,
  items,
}: {
  title: string;
  items: WorkshopItemCard[];
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const [assign, setAssign] = useState<WorkshopItemCard | null>(null);
  const [manage, setManage] = useState<WorkshopItemCard | null>(null);

  if (items.length === 0) return null;

  return (
    <>
      <Card padded={false}>
        <View className="p-4 pb-2">
          <CardHeader title={`${title} (${items.length})`} />
        </View>
        {items.slice(0, 30).map((item, index) => (
          <View key={item.itemId}>
            {index > 0 ? <Divider /> : null}
            <View className="gap-2 px-4 py-3">
              <View className="flex-row items-start gap-2">
                <View className="flex-1">
                  <Text variant="bodyStrong" numberOfLines={1}>
                    {formatShortId(item.shortId)} · {item.serviceName}
                  </Text>
                  <Text variant="caption" tone="muted" numberOfLines={1}>
                    #{item.orderNumber} · {item.customerName}
                  </Text>
                </View>
                <Text
                  variant="caption"
                  tone={item.isStuck ? 'destructive' : 'muted'}
                >
                  {item.durationMinutes}′
                </Text>
              </View>

              {/* Doskadan to'g'ridan-to'g'ri ishga qo'yish — ilgari bu
                  faqat web'da bor edi va sex boshlig'i telefonda navbatni
                  ko'ra olardi-yu, hech narsa qila olmasdi. */}
              <ActionRow>
                {item.itemStatus === 'queued' || item.itemStatus === 'washed' ? (
                  <Button
                    label={t('operations.workshop.assignWorkerLabel')}
                    icon={UserPlus}
                    variant="outline"
                    size="sm"
                    onPress={() => setAssign(item)}
                  />
                ) : null}
                {(item.workerIds ?? []).length > 0 ? (
                  <Button
                    label={t('tasks.washers.edit')}
                    icon={Users}
                    variant="ghost"
                    size="sm"
                    onPress={() => setManage(item)}
                  />
                ) : null}
                <Button
                  label={t('tasks.actions.viewOrder')}
                  variant="ghost"
                  size="sm"
                  onPress={() => router.push(`/orders/${item.orderId}`)}
                />
              </ActionRow>
            </View>
          </View>
        ))}
      </Card>

      <AssignWorkerSheet item={assign} onClose={() => setAssign(null)} />
      <ManageTeamSheet item={manage} onClose={() => setManage(null)} />
    </>
  );
}

/** Navbatdagi buyumga yetakchi xodim tayinlash (yuvish yoki qadoqlash). */
function AssignWorkerSheet({
  item,
  onClose,
}: {
  item: WorkshopItemCard | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { data: formData } = useOrderFormData();
  const measureAndWash = useMeasureAndWash();
  const startPackaging = useStartPackaging();
  const [workerId, setWorkerId] = useState('');

  useEffect(() => {
    if (!item) setWorkerId('');
  }, [item]);

  const isPack = item?.itemStatus === 'washed';
  const options = isPack
    ? (formData?.packagers ?? [])
    : (formData?.washers ?? []);

  return (
    <Sheet
      visible={item !== null}
      onClose={onClose}
      title={
        isPack
          ? t('operations.workshop.assignPackTitle')
          : t('operations.workshop.assignWashTitle')
      }
      subtitle={
        item
          ? `${t('operations.orderNum', { number: item.orderNumber })} · ${formatShortId(item.shortId)} · ${item.serviceName}`
          : undefined
      }
    >
      <Select
        label={t('operations.workshop.assignWorkerLabel')}
        value={workerId}
        onChange={setWorkerId}
        options={options.map((option) => ({
          value: option.id,
          label: option.fullName,
        }))}
      />
      <Button
        label={t('common.actions.save')}
        size="lg"
        fullWidth
        haptic="success"
        loading={measureAndWash.isPending || startPackaging.isPending}
        disabled={!workerId}
        onPress={() => {
          if (!item || !workerId) return;
          const done = { onSuccess: onClose };
          if (isPack) {
            startPackaging.mutate(
              { itemId: item.itemId, leadPackagerId: workerId },
              done,
            );
          } else {
            measureAndWash.mutate(
              { itemId: item.itemId, leadWasherId: workerId },
              done,
            );
          }
        }}
      />
    </Sheet>
  );
}

/** Buyum jamoasi va ulushlari — `WasherManagerSheet` ning doskadagi ko'rinishi. */
function ManageTeamSheet({
  item,
  onClose,
}: {
  item: WorkshopItemCard | null;
  onClose: () => void;
}) {
  const { data: formData } = useOrderFormData();

  const isPack = item?.itemStatus === 'washed' || item?.itemStatus === 'packaging';
  const options = isPack
    ? (formData?.packagers ?? [])
    : (formData?.washers ?? []);

  const members = (item?.workerIds ?? []).map((id) => ({
    workerId: id,
    isLead: id === item?.leadWorkerId,
    approved: true,
    share:
      item?.workerShares?.find((row) => row.workerId === id)?.share ??
      ((item?.workerIds ?? []).length === 1 ? (item?.share ?? null) : null),
    workerName: options.find((option) => option.id === id)?.fullName ?? '—',
  }));

  if (!item) return null;

  return (
    <WasherManagerSheet
      visible
      onClose={onClose}
      itemId={item.itemId}
      shortId={item.shortId}
      members={members}
      options={options.map((option) => ({
        id: option.id,
        fullName: option.fullName,
      }))}
      kind={isPack ? 'packager' : 'washer'}
    />
  );
}
