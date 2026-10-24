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
import {
  attentionText,
  driverPresenceLabel,
  useLogisticsOps,
} from '@/modules/operations';
import { formatTimeOf } from '@/modules/attendance';
import { boardVisitLabel } from '@/modules/driver-tracking';
import { formatRemaining } from '@/modules/notifications/lib/notification-format';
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

  const router = useRouter();
  const duration = (m: number) => formatRemaining(m, t);
  const drivers = data?.drivers ?? [];
  const working = drivers.filter((d) => d.presence === 'working');
  const absent = drivers.filter((d) => d.presence !== 'working');

  return (
    <>
      <ScreenHeader
        title={t('operations.logistics.title')}
        subtitle={t('operations.logistics.description')}
      />

      <Screen onRefresh={() => void refetch()} refreshing={isRefetching}>
        {isLoading ? (
          <SkeletonMetrics count={2} />
        ) : (
          <>
            {data ? (
              <Card className="gap-2">
                <Text variant="bodyStrong">
                  {data.attention.length
                    ? `${t('operations.logistics.attention.title')} · ${data.attention.length}`
                    : t('operations.logistics.attention.allClear')}
                </Text>
                {data.attention.length === 0 ? (
                  <Text variant="caption" tone="muted">
                    {t('operations.logistics.attention.allClearHint')}
                  </Text>
                ) : null}
                {data.attention.map((item, i) => {
                  const text = attentionText(item, t, duration);
                  return (
                    <Pressable
                      key={`${item.kind}-${item.orderId ?? item.driverId}-${i}`}
                      accessibilityRole="button"
                      onPress={() =>
                        item.orderId
                          ? router.push(`/orders/${item.orderId}`)
                          : item.driverPhone
                            ? void Linking.openURL(`tel:${item.driverPhone}`)
                            : undefined
                      }
                      className="gap-0.5 rounded-lg bg-muted/40 px-3 py-2 active:bg-muted"
                    >
                      <Text variant="body" numberOfLines={1}>
                        {text.title}
                      </Text>
                      <Text
                        variant="caption"
                        tone={item.severity === 'bad' ? 'destructive' : 'muted'}
                      >
                        {text.detail}
                      </Text>
                    </Pressable>
                  );
                })}
                <Divider />
                <Text variant="caption" tone="muted">
                  {t('operations.logistics.today.title')}: {data.today.done} / {data.today.planned}{' '}
                  {t('operations.logistics.today.done')}
                  {' · '}
                  {t('operations.logistics.team.working')}: {data.summary.driversWorking}
                  {' · '}
                  {t('operations.logistics.team.idle')}: {data.summary.driversIdle}
                </Text>
              </Card>
            ) : null}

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
              <>
                <DriverGroup
                  title={`${t('operations.logistics.workingSection')} (${working.length})`}
                  empty={t('operations.logistics.noneWorkingYet')}
                  drivers={working}
                  onAssign={setAssignTarget}
                />
                {absent.length ? (
                  <DriverGroup
                    title={`${t('operations.logistics.offSection')} (${absent.length})`}
                    drivers={absent}
                    onAssign={setAssignTarget}
                  />
                ) : null}
              </>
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
        drivers={drivers}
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
  const presence = driverPresenceLabel(driver);
  const pill =
    driver.presence === 'working'
      ? driver.totalActive > 0
        ? 'busy'
        : 'idle'
      : driver.presence;

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        onPress={() => setOpen((value) => !value)}
        className="flex-row items-center gap-3 px-4 py-3 active:bg-muted"
      >
        <View className="flex-1 gap-1">
          <Text variant="bodyStrong">{driver.workerName}</Text>
          <Text variant="caption" tone="muted" numberOfLines={1}>
            {[
              t(presence.key, {
                time: presence.time ? formatTimeOf(presence.time) : '',
              }),
              driver.vehicle?.name ?? null,
              driver.totalActive > 0
                ? t('operations.logistics.activeOrdersShort', {
                    count: driver.totalActive,
                  })
                : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
        <View className="flex-row items-center gap-2">
          {driver.overdue > 0 ? (
            <Badge label={String(driver.overdue)} tone="destructive" />
          ) : null}
          <Badge
            label={t(`operations.logistics.presence.${pill}`)}
            tone={pill === 'busy' ? 'primary' : pill === 'idle' ? 'success' : 'neutral'}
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

function DriverGroup({
  title,
  empty,
  drivers,
  onAssign,
}: {
  title: string;
  empty?: string;
  drivers: LogisticsDriver[];
  onAssign: (order: LogisticsOrderCard) => void;
}) {
  return (
    <Card padded={false}>
      <View className="p-4 pb-2">
        <CardHeader title={title} icon={Users} />
      </View>
      {drivers.length === 0 && empty ? (
        <View className="px-4 pb-4">
          <Text variant="body" tone="muted">
            {empty}
          </Text>
        </View>
      ) : null}
      {drivers.map((driver, index) => (
        <View key={driver.workerId}>
          {index > 0 ? <Divider inset /> : null}
          <DriverSection driver={driver} onAssign={onAssign} />
        </View>
      ))}
    </Card>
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
    order.step === 'pool' || order.step === 'assigned' || order.orphan === true;
  const isReassign = order.step !== 'pool';
  const visitLabel = boardVisitLabel(t, order.visit, Date.now());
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
          {order.step !== 'pool' ? (
            <Badge
              label={t(`operations.logistics.step.${order.phase}.${order.step}`)}
              tone="neutral"
            />
          ) : null}
          {visitLabel ? <Badge label={visitLabel.text} tone={visitLabel.tone === 'ok' ? 'success' : 'warning'} /> : null}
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
