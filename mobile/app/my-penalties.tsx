import { Scale, TriangleAlert } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMyPenalties, type MyPenaltyItem } from '@/modules/payroll';
import {
  Badge,
  Card,
  CardHeader,
  EmptyState,
  Screen,
  ScreenHeader,
  SegmentedControl,
  SkeletonList,
  StatRow,
  Text,
} from '~/components/ui';
import { useFormatDate, useLabels, useTranslation } from '~/i18n';
import { formatMoney } from '~/lib/format';

type SourceFilter = 'all' | MyPenaltyItem['source'];

/**
 * «Jarimalarim» — kechish, qayta yuvish va qo‘lda yozilgan barcha jarimalar.
 */
export default function MyPenaltiesScreen() {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const labels = useLabels();
  const router = useRouter();
  const { data, isLoading, refetch, isRefetching } = useMyPenalties();
  const [source, setSource] = useState<SourceFilter>('all');

  const items = useMemo(() => {
    const list = data?.items ?? [];
    if (source === 'all') return list;
    return list.filter((item) => item.source === source);
  }, [data?.items, source]);

  const summary = data?.summary;
  const openTotal = Number(summary?.openTotal ?? 0);

  return (
    <>
      <ScreenHeader title={t('nav.myPenalties')} />

      <Screen onRefresh={() => void refetch()} refreshing={isRefetching}>
        {isLoading ? (
          <SkeletonList count={4} />
        ) : (
          <>
            <Card tone={openTotal > 0 ? 'destructive' : 'default'}>
              <Text variant="label" tone="muted">
                {t('myPenalties.openTotal')}
              </Text>
              <Text
                variant="display"
                tone={openTotal > 0 ? 'destructive' : 'default'}
                adjustsFontSizeToFit
                numberOfLines={1}
              >
                {formatMoney(openTotal)}
              </Text>
              <Text variant="caption" tone="muted">
                {t('myPenalties.openHint', {
                  count: String(summary?.openCount ?? 0),
                })}
              </Text>
            </Card>

            <Card>
              <CardHeader title={t('myPenalties.allTotal')} icon={Scale} />
              <StatRow
                label={t('myPenalties.allTotal')}
                value={formatMoney(Number(summary?.total ?? 0))}
              />
              <StatRow
                label={t('myPenalties.manualTotal')}
                value={formatMoney(Number(summary?.recordedTotal ?? 0))}
              />
            </Card>

            <SegmentedControl<SourceFilter>
              value={source}
              onChange={setSource}
              options={[
                { value: 'all', label: t('myPenalties.filterSource') },
                {
                  value: 'liability',
                  label: t('myPenalties.sourceLiability'),
                },
                { value: 'rewash', label: t('myPenalties.sourceRewash') },
                { value: 'manual', label: t('myPenalties.sourceManual') },
              ]}
            />

            {items.length === 0 ? (
              <EmptyState
                title={t('myPenalties.emptyTitle')}
                description={t('myPenalties.emptyDescription')}
                icon={Scale}
              />
            ) : (
              <Card padded={false}>
                <View className="p-4 pb-2">
                  <CardHeader
                    title={t('nav.myPenalties')}
                    icon={TriangleAlert}
                  />
                </View>
                {items.map((item, index) => {
                  const body = (
                    <View className="gap-2 px-4 py-3">
                      <View className="flex-row items-start justify-between gap-3">
                        <View className="flex-1 gap-1">
                          <Text variant="bodyStrong">
                            {t(
                              `penaltyTypes.${item.penaltyType}` as 'penaltyTypes.other',
                            )}
                          </Text>
                          <Text variant="caption" tone="muted">
                            {item.source === 'manual'
                              ? t('myPenalties.sourceManual')
                              : t('myPenalties.sourceSystem')}
                            {item.orderNumber != null
                              ? ` · #${item.orderNumber}`
                              : ''}
                          </Text>
                          {item.customerName || item.serviceName ? (
                            <Text
                              variant="caption"
                              tone="muted"
                              numberOfLines={1}
                            >
                              {[item.customerName, item.serviceName]
                                .filter(Boolean)
                                .join(' · ')}
                            </Text>
                          ) : null}
                          {item.rejectReason || item.note ? (
                            <View className="gap-0.5">
                              <Text variant="caption" tone="muted">
                                {t('common.fields.notes')}
                              </Text>
                              <Text variant="body" numberOfLines={3}>
                                {item.rejectReason || item.note}
                              </Text>
                            </View>
                          ) : null}
                          {item.recordedByName ? (
                            <View className="gap-0.5">
                              <Text variant="caption" tone="muted">
                                {t('myPenalties.recordedBy')}
                              </Text>
                              <Text variant="body">
                                {item.recordedByName}
                                {item.recordedByRole
                                  ? ` · ${labels.roles[item.recordedByRole as keyof typeof labels.roles] ?? item.recordedByRole}`
                                  : ''}
                              </Text>
                            </View>
                          ) : null}
                          <Text variant="caption" tone="muted">
                            {formatDate(item.createdAt)}
                          </Text>
                        </View>
                        <View className="items-end gap-1">
                          <Text variant="subheading" tone="destructive">
                            −{formatMoney(Number(item.amount))}
                          </Text>
                          <Badge
                            label={
                              item.status === 'open'
                                ? t('myPenalties.statusOpen')
                                : item.status === 'settled'
                                  ? t('myPenalties.statusSettled')
                                  : t('myPenalties.statusRecorded')
                            }
                            tone={
                              item.status === 'open'
                                ? 'warning'
                                : item.status === 'settled'
                                  ? 'success'
                                  : 'neutral'
                            }
                          />
                        </View>
                      </View>
                    </View>
                  );

                  return (
                    <View key={item.id}>
                      {index > 0 ? (
                        <View className="mx-4 h-px bg-border" />
                      ) : null}
                      {item.orderId ? (
                        <Pressable
                          onPress={() =>
                            router.push(`/orders/${item.orderId}`)
                          }
                        >
                          {body}
                        </Pressable>
                      ) : (
                        body
                      )}
                    </View>
                  );
                })}
              </Card>
            )}
          </>
        )}
      </Screen>
    </>
  );
}
