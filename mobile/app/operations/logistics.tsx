import { useRouter } from 'expo-router';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Package,
  Phone,
  Truck,
  UserPlus,
  Users,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import type { LogisticsDriver, LogisticsOrderCard } from '@/modules/operations';
import { useLogisticsOps } from '@/modules/operations';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Divider,
  IconButton,
  MetricCard,
  MetricGrid,
  Screen,
  ScreenHeader,
  SegmentedControl,
  SkeletonMetrics,
  Text,
} from '~/components/ui';
import { AssignDriverSheet } from '~/features/operations/AssignDriverSheet';
import { useFormatDate, useTranslation } from '~/i18n';
import { useThemeColors } from '~/theme/ThemeProvider';

type Tab = 'drivers' | 'unassigned';

/** Logistika doskasi — haydovchilar yuki, tayinlash va tayinlanmagan navbatlar. */
export default function LogisticsScreen() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('drivers');
  const [assignTarget, setAssignTarget] = useState<LogisticsOrderCard | null>(
    null,
  );
  const { data, isLoading, refetch, isRefetching } = useLogisticsOps();

  const summary = data?.summary;

  return (
    <>
      <ScreenHeader
        title={t('operations.logistics.title')}
        subtitle={t('operations.logistics.description')}
      />

      <Screen onRefresh={() => void refetch()} refreshing={isRefetching}>
        {isLoading ? (
          <SkeletonMetrics count={4} />
        ) : (
          <>
            <MetricGrid>
              <MetricCard
                label={t('operations.logistics.driversBusy')}
                value={String(summary?.driversBusy ?? 0)}
                icon={Users}
                tone="primary"
                hint={t('operations.logistics.idleSub', {
                  count: summary?.driversIdle ?? 0,
                })}
                tooltip={t('operations.logistics.hints.driversBusy')}
              />
              <MetricCard
                label={t('operations.logistics.pickupPool')}
                value={String(summary?.pickupPool ?? 0)}
                icon={Package}
                tone="warning"
                tooltip={t('operations.logistics.hints.pickupPool')}
              />
              <MetricCard
                label={t('operations.logistics.deliveryPool')}
                value={String(summary?.deliveryPool ?? 0)}
                icon={Truck}
                tooltip={t('operations.logistics.hints.deliveryPool')}
              />
              <MetricCard
                label={t('operations.logistics.overdue')}
                value={String(summary?.overdue ?? 0)}
                icon={AlertTriangle}
                tone={summary?.overdue ? 'destructive' : 'default'}
                hint={t('operations.logistics.overdueDeliverySub', {
                  count: summary?.overdueDelivery ?? 0,
                })}
                tooltip={t('operations.logistics.hints.overdue')}
              />
            </MetricGrid>

            <SegmentedControl<Tab>
              value={tab}
              onChange={setTab}
              options={[
                {
                  value: 'drivers',
                  label: t('operations.logistics.teamSection'),
                },
                {
                  value: 'unassigned',
                  label: t('operations.logistics.queuesSection'),
                },
              ]}
            />

            {tab === 'drivers' ? (
              <Card padded={false}>
                <View className="p-4 pb-2">
                  <CardHeader
                    title={t('operations.logistics.driversHeading')}
                    icon={Users}
                  />
                </View>
                {(data?.drivers ?? []).map((driver, index) => (
                  <View key={driver.workerId}>
                    {index > 0 ? <Divider inset /> : null}
                    <DriverSection
                      driver={driver}
                      onAssign={setAssignTarget}
                    />
                  </View>
                ))}
              </Card>
            ) : (
              <>
                <OrderGroup
                  title={t('operations.logistics.unassignedPickup')}
                  hint={t('operations.logistics.pickupQueueHint')}
                  orders={data?.unassigned.pickup ?? []}
                  onAssign={setAssignTarget}
                />
                <OrderGroup
                  title={t('operations.logistics.unassignedDelivery')}
                  hint={t('operations.logistics.deliveryQueueHint')}
                  orders={data?.unassigned.delivery ?? []}
                  onAssign={setAssignTarget}
                />
              </>
            )}
          </>
        )}
      </Screen>

      <AssignDriverSheet
        target={assignTarget}
        onClose={() => setAssignTarget(null)}
      />
    </>
  );
}

function DriverSection({
  driver,
  onAssign,
}: {
  driver: LogisticsDriver;
  onAssign: (order: LogisticsOrderCard) => void;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const orders = useMemo(
    () => [...driver.pickup.orders, ...driver.delivery.orders],
    [driver],
  );
  const [open, setOpen] = useState(orders.length > 0 && orders.length <= 4);

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        onPress={() => setOpen((value) => !value)}
        className="flex-row items-center gap-3 px-4 py-3 active:bg-muted"
      >
        <View className="flex-1 gap-1">
          <Text variant="bodyStrong">{driver.workerName}</Text>
          <Text variant="caption" tone="muted">
            {t('operations.logistics.pickupShort', {
              assigned: driver.pickup.assigned,
              enRoute: driver.pickup.enRoute,
            })}
            {' · '}
            {t('operations.logistics.deliveryShort', {
              assigned: driver.delivery.assigned,
              enRoute: driver.delivery.enRoute,
            })}
          </Text>
        </View>
        <View className="flex-row items-center gap-2">
          {driver.overdue > 0 ? (
            <Badge label={String(driver.overdue)} tone="destructive" />
          ) : null}
          <Badge
            label={
              driver.status === 'busy'
                ? t('operations.status.busy')
                : t('operations.status.idle')
            }
            tone={driver.status === 'busy' ? 'primary' : 'neutral'}
          />
          {driver.phone ? (
            <IconButton
              icon={Phone}
              accessibilityLabel={t('common.actions.call')}
              size={36}
              onPress={() => void Linking.openURL(`tel:${driver.phone}`)}
            />
          ) : null}
          {open ? (
            <ChevronUp size={18} color={colors.mutedForeground} />
          ) : (
            <ChevronDown size={18} color={colors.mutedForeground} />
          )}
        </View>
      </Pressable>

      {open ? (
        <View className="gap-2 bg-muted/30 px-4 pb-3">
          {orders.length === 0 ? (
            <Text variant="body" tone="muted" className="py-2 text-center">
              {t('operations.logistics.noActiveOrders')}
            </Text>
          ) : (
            orders.map((order) => (
              <LogisticsOrderRow
                key={`${order.phase}-${order.id}`}
                order={order}
                onAssign={onAssign}
              />
            ))
          )}
        </View>
      ) : null}
    </View>
  );
}

function OrderGroup({
  title,
  hint,
  orders,
  onAssign,
}: {
  title: string;
  hint: string;
  orders: LogisticsOrderCard[];
  onAssign: (order: LogisticsOrderCard) => void;
}) {
  const { t } = useTranslation();

  return (
    <Card padded={false}>
      <View className="p-4 pb-2">
        <CardHeader title={`${title} (${orders.length})`} subtitle={hint} />
      </View>
      {orders.length === 0 ? (
        <View className="px-4 pb-4">
          <Text variant="body" tone="muted">
            {t('operations.emptyPool')}
          </Text>
        </View>
      ) : (
        <View className="gap-2 px-4 pb-4">
          {orders.slice(0, 30).map((order) => (
            <LogisticsOrderRow
              key={`${order.id}-${order.phase}`}
              order={order}
              onAssign={onAssign}
            />
          ))}
        </View>
      )}
    </Card>
  );
}

function LogisticsOrderRow({
  order,
  onAssign,
}: {
  order: LogisticsOrderCard;
  onAssign: (order: LogisticsOrderCard) => void;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const { formatDateTime } = useFormatDate();

  const canAssign =
    order.stage === 'pool' ||
    order.stage === 'assigned' ||
    order.orphan === true;
  const isReassign = order.stage === 'assigned' || order.orphan === true;
  const phaseLabel =
    order.phase === 'pickup'
      ? t('operations.logistics.phasePickup')
      : t('operations.logistics.phaseDelivery');

  return (
    <Card padded className="gap-2">
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push(`/orders/${order.id}`)}
      >
        <View className="flex-row flex-wrap items-center gap-1.5">
          <Text variant="bodyStrong">
            {t('operations.orderNum', { number: order.orderNumber })}
          </Text>
          <Badge label={phaseLabel} tone={order.phase === 'pickup' ? 'warning' : 'info'} />
          {order.urgency === 'overdue' ? (
            <Badge
              label={t('operations.logistics.overdueBadge')}
              tone="destructive"
            />
          ) : null}
          {order.orphan ? (
            <Badge
              label={t('operations.logistics.orphanBadge')}
              tone="destructive"
            />
          ) : null}
        </View>
        <Text variant="body" numberOfLines={1}>
          {order.customerName}
        </Text>
        {order.scheduledAt ? (
          <Text variant="caption" tone="muted">
            {formatDateTime(order.scheduledAt)}
          </Text>
        ) : order.address ? (
          <Text variant="caption" tone="muted" numberOfLines={2}>
            {order.address}
          </Text>
        ) : null}
      </Pressable>

      {canAssign ? (
        <Button
          label={
            isReassign
              ? t('operations.logistics.reassign')
              : t('operations.logistics.assign')
          }
          icon={UserPlus}
          variant="secondary"
          size="sm"
          onPress={() => onAssign(order)}
        />
      ) : null}
    </Card>
  );
}
