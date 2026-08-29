import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { History, MapPin, Package, RefreshCw, Users } from 'lucide-react-native';
import { ScrollView, View } from 'react-native';
import { useItemDetail } from '@/modules/orders';
import {
  collectItemPhysicalLocations,
  physicalLocationLabelKey,
} from '@/modules/orders/utils/physical-locations';
import { mediaUrl } from '~/api';
import {
  Badge,
  Card,
  CardHeader,
  Divider,
  EmptyState,
  Screen,
  ScreenHeader,
  SkeletonList,
  StatRow,
  Text,
  statusTone,
} from '~/components/ui';
import { ItemStageDurationStrip } from '~/features/orders/StageDurationStrip';
import { OrderActivityTimeline } from '~/features/orders/OrderActivityTimeline';
import {
  useFormatDate,
  useLabels,
  useOrderStatusLabel,
  useTranslation,
} from '~/i18n';
import { formatMoney, formatSqMeterLabel } from '~/lib/format';

/**
 * Buyum tafsiloti — faqat rahbar uchun. Bu yerda buyumning butun tarixi
 * (yuvish urinishlari, qayta yuvish sabablari, dalil rasmlari) ko'rinadi.
 */
export default function ItemDetailScreen() {
  const { itemId } = useLocalSearchParams<{ itemId: string }>();
  const { t } = useTranslation();
  const labels = useLabels();
  const { formatDateTime } = useFormatDate();
  const statusLabel = useOrderStatusLabel();

  const { data, isLoading, refetch, isRefetching } = useItemDetail(
    itemId ?? '',
  );

  if (isLoading) {
    return (
      <>
        <ScreenHeader title={t('itemWorkflow.title')} />
        <Screen>
          <SkeletonList count={3} />
        </Screen>
      </>
    );
  }

  if (!data) {
    return (
      <>
        <ScreenHeader title={t('itemWorkflow.title')} />
        <Screen>
          <EmptyState title={t('common.error.generic')} />
        </Screen>
      </>
    );
  }

  const photos = [...(data.defectPhotos ?? []), ...(data.rewashPhotos ?? [])];

  return (
    <>
      <ScreenHeader
        title={data.shortId}
        subtitle={`#${data.orderNumber ?? '—'} · ${data.customerFullName}`}
      />

      <Screen onRefresh={() => void refetch()} refreshing={isRefetching}>
        <View className="flex-row flex-wrap gap-2">
          <Badge
            label={statusLabel(data.itemStatus)}
            tone={statusTone(data.itemStatus)}
          />
          {data.isRewash ? (
            <Badge
              label={t('tasks.fields.rewash')}
              tone="warning"
              icon={RefreshCw}
            />
          ) : null}
        </View>

        <Card>
          <CardHeader title={t('orderDetail.stageTiming.title')} icon={History} />
          <ItemStageDurationStrip item={data} framed={false} />
        </Card>

        <Card>
          <CardHeader title={t('common.fields.service')} icon={Package} />
          <StatRow label={t('common.fields.name')} value={data.serviceName} />
          <StatRow
            label={t('tasks.fields.dimensions')}
            value={
              formatSqMeterLabel({
                width: data.width,
                length: data.length,
                area: data.area,
              }) || t('tasks.fields.pieceCount', { count: data.quantity })
            }
          />
          {data.unitPrice ? (
            <StatRow
              label={t('common.fields.price')}
              value={formatMoney(data.unitPrice)}
            />
          ) : null}
          {collectItemPhysicalLocations(data, { itemStatus: data.itemStatus }).map((entry) => (
            <StatRow
              key={entry.code}
              label={t(physicalLocationLabelKey(entry.code))}
              value={entry.value}
              icon={MapPin}
            />
          ))}
          <StatRow
            label={t('tasks.queue.washCountLabel')}
            value={t('tasks.queue.washCountValue', { count: data.washCount })}
          />
          {data.queuedAt ? (
            <StatRow
              label={t('itemDetail.queuedAt')}
              value={formatDateTime(data.queuedAt)}
            />
          ) : null}
          {data.washingStartedAt ? (
            <StatRow
              label={t('itemDetail.washingStartedAt')}
              value={formatDateTime(data.washingStartedAt)}
            />
          ) : null}
          {data.washedAt ? (
            <StatRow
              label={t('itemDetail.washedAt')}
              value={formatDateTime(data.washedAt)}
            />
          ) : null}
          {data.packagingStartedAt ? (
            <StatRow
              label={t('itemDetail.packagingStartedAt')}
              value={formatDateTime(data.packagingStartedAt)}
            />
          ) : null}
          {data.packagedAt ? (
            <StatRow
              label={t('itemDetail.packagedAt')}
              value={formatDateTime(data.packagedAt)}
            />
          ) : null}
        </Card>

        {data.washers.length > 0 || data.packagers.length > 0 ? (
          <Card>
            <CardHeader title={t('tasks.onSite.teamTitle')} icon={Users} />
            {data.washers.map((washer) => (
              <StatRow
                key={`w-${washer.workerId}`}
                label={`${labels.roles.washer} · ${washer.workerName}`}
                value={`${washer.share}%`}
              />
            ))}
            {data.packagers.map((packager) => (
              <StatRow
                key={`p-${packager.workerId}`}
                label={`${labels.roles.packager} · ${packager.workerName}`}
                value={`${packager.share}%`}
              />
            ))}
          </Card>
        ) : null}

        {data.rewashReason || data.defectNote ? (
          <Card tone="warning">
            <CardHeader title={t('tasks.queue.rewashReasonTitle')} />
            {data.rewashCategory ? (
              <StatRow
                label={t('tasks.rewashReturn.categoryLabel')}
                value={
                  labels.rewashCategories[data.rewashCategory] ??
                  data.rewashCategory
                }
              />
            ) : null}
            {data.rewashReason ? (
              <StatRow
                label={t('common.fields.notes')}
                value={data.rewashReason}
              />
            ) : null}
            {data.rewashRequestedByName ? (
              <StatRow
                label={t('tasks.queue.rewashHistoryBy', { who: '' }).replace(
                  ': ',
                  '',
                )}
                value={data.rewashRequestedByName}
              />
            ) : null}
            {data.defectNote ? (
              <StatRow
                label={t('tasks.driver.defectDialogTitle')}
                value={data.defectNote}
              />
            ) : null}
          </Card>
        ) : null}

        {photos.length > 0 ? (
          <Card>
            <CardHeader title={t('tasks.driver.defectPhotos')} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View className="flex-row gap-2">
                {photos.map((photo) => (
                  <Image
                    key={photo}
                    source={{ uri: mediaUrl(photo) ?? undefined }}
                    style={{ width: 120, height: 120, borderRadius: 12 }}
                    contentFit="cover"
                    transition={150}
                  />
                ))}
              </View>
            </ScrollView>
          </Card>
        ) : null}

        <Card padded={false}>
          <View className="p-4 pb-2">
            <CardHeader title={t('myWork.title')} icon={History} />
          </View>
          {data.workLog.map((entry, index) => (
            <View key={`${entry.role}-${entry.workerName}-${index}`}>
              {index > 0 ? <Divider /> : null}
              <View className="gap-1 px-4 py-3">
                <View className="flex-row items-center justify-between gap-2">
                  <Text variant="bodyStrong">
                    {labels.roles[entry.role] ?? entry.role} ·{' '}
                    {entry.workerName}
                  </Text>
                  <Badge
                    label={
                      entry.status === 'counted'
                        ? t('tasks.workLog.counted')
                        : t('tasks.workLog.returned')
                    }
                    tone={entry.status === 'counted' ? 'success' : 'destructive'}
                  />
                </View>
                {entry.completedAt ? (
                  <Text variant="caption" tone="muted">
                    {formatDateTime(entry.completedAt)}
                  </Text>
                ) : null}
                {entry.rewashReason ? (
                  <Text variant="caption" tone="muted">
                    {entry.rewashReason}
                  </Text>
                ) : null}
              </View>
            </View>
          ))}
          {data.workLog.length === 0 ? (
            <View className="p-4">
              <Text variant="body" tone="muted">
                {t('tasks.queue.emptyDone')}
              </Text>
            </View>
          ) : null}
        </Card>

        {(data.activityLogs?.length ?? 0) > 0 ? (
          <Card padded={false}>
            <View className="p-4 pb-2">
              <CardHeader title={t('itemDetail.timelineTitle')} icon={History} />
            </View>
            <OrderActivityTimeline logs={data.activityLogs} />
          </Card>
        ) : null}
      </Screen>
    </>
  );
}
