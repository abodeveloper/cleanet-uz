import { ChevronDown, Clock, MapPin, Navigation, Phone } from 'lucide-react-native';
import { Linking, Pressable, View } from 'react-native';
import { useNavigationApp } from '@/modules/companies';
import type { DriverTask } from '@/modules/orders';
import { formatRemaining } from '@/modules/notifications/lib/notification-format';
import {
  routeStateLabel,
  routeStopEta,
  routeStopKm,
  type RouteStopEstimate,
} from '@/modules/orders/utils/driver-route-plan';
import { describeTimeWindow, orderTimeWindow } from '@/modules/orders/utils/time-window';
import { Button, StatPanel, StatRow, Text } from '~/components/ui';
import type { StatIconTone } from '~/components/ui/Controls';
import { useTranslation } from '~/i18n';
import { hasMapCoordinates, parseMapCoordinate } from '~/lib/geocode';
import { isDutyActive, useMyDuty } from '@/modules/dispatch';
import { normalizePhone } from '~/lib/phone';
import { useThemeColors } from '~/theme/ThemeProvider';
import { openRoute } from './CustomerLocationBlock';
import { TaskCardOrderRef } from './TaskCardMeta';
import { PhaseChip } from './PhaseChip';

const ROUTE_STATE_COLOR = {
  ok: 'success',
  tight: 'warning',
  late: 'destructive',
} as const;

/** Barqaror sarlavha — ochilganda o'zgarmaydi. */
export function DriverStopTitleRow({
  task,
  phase,
  routeIndex,
  routeTotal,
  expanded,
  onToggle,
  outsideRoute = false,
  showPhase = false,
}: {
  task: DriverTask;
  phase: 'pickup' | 'delivery';
  routeIndex?: number;
  routeTotal?: number;
  expanded: boolean;
  onToggle: () => void;
  outsideRoute?: boolean;
  showPhase?: boolean;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const showNumber =
    !outsideRoute && routeIndex != null && routeTotal != null && routeTotal > 0;
  const first = showNumber && routeIndex === 0;

  return (
    <View className="flex-row items-center gap-2">
      {showNumber ? (
        <View
          className={
            first
              ? 'size-8 items-center justify-center rounded-full bg-primary'
              : 'size-8 items-center justify-center rounded-full bg-muted'
          }
          accessibilityLabel={t('tasks.driver.routeStop', {
            n: routeIndex! + 1,
            total: routeTotal!,
          })}
        >
          <Text
            className="font-semibold"
            style={{
              color: first ? colors.primaryForeground : colors.foreground,
            }}
          >
            {routeIndex! + 1}
          </Text>
        </View>
      ) : null}
      <View className="min-w-0 flex-1 gap-1">
        <TaskCardOrderRef
          orderNumber={task.orderNumber}
          customerName={task.customer?.fullName ?? '—'}
        />
        {showPhase ? <PhaseChip phase={phase} /> : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={t(
          expanded ? 'tasks.driver.collapseStop' : 'tasks.driver.expandStop',
        )}
        hitSlop={12}
        onPress={onToggle}
      >
        <ChevronDown
          size={18}
          color={colors.mutedForeground}
          style={{ transform: [{ rotate: expanded ? '180deg' : '0deg' }] }}
        />
      </Pressable>
    </View>
  );
}

export function DriverStopCollapsedSummary({
  task,
  phase,
  routeIndex,
  routeTotal,
  routeEstimate,
  outsideRoute = false,
}: {
  task: DriverTask;
  phase: 'pickup' | 'delivery';
  routeIndex?: number;
  routeTotal?: number;
  routeEstimate?: RouteStopEstimate;
  outsideRoute?: boolean;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const app = useNavigationApp();
  const dutyActive = isDutyActive(useMyDuty().data);
  const lat = parseMapCoordinate(task.customer?.locationLat);
  const lng = parseMapCoordinate(task.customer?.locationLng);
  const hasCoords =
    lat != null &&
    lng != null &&
    hasMapCoordinates(task.customer?.locationLat, task.customer?.locationLng);
  const tel = normalizePhone(task.customer?.phoneNumber ?? '');
  const agreed = describeTimeWindow(t, orderTimeWindow(task, phase));
  const showNumber =
    !outsideRoute && routeIndex != null && routeTotal != null && routeTotal > 0;
  const first = showNumber && routeIndex === 0;
  const eta = routeStopEta(t, routeEstimate);
  const km = routeStopKm(t, routeEstimate, {
    first,
    from: routeEstimate?.from ?? null,
  });
  const state = routeStateLabel(t, routeEstimate, (m) => formatRemaining(m, t));
  const address = [task.customer?.address, task.customer?.addressDetails]
    .filter(Boolean)
    .join(', ');

  return (
    <View className="mt-3.5 gap-3.5">
      <StatPanel>
        <StatRow
          icon={Clock}
          iconTone={STATE_TONE[routeEstimate?.state ?? 'none']}
          label={t('timeWindow.label')}
          value={
            <View className="gap-0.5">
              <Text variant="bodyStrong">
                {agreed ?? t('timeWindow.notAgreed')}
              </Text>
              {eta || routeEstimate || first ? (
                <Text variant="caption" tone="muted">
                  {first ? (
                    <Text
                      variant="caption"
                      tone="primary"
                      className="font-semibold"
                    >
                      {t('tasks.driver.routeNext')}
                    </Text>
                  ) : null}
                  {first && (eta || routeEstimate) ? ' · ' : null}
                  {eta ??
                    (routeEstimate ? t('tasks.driver.routeNoPin') : null)}
                  {state && routeEstimate?.state ? (
                    <Text
                      variant="caption"
                      className="font-semibold"
                      style={{
                        color: colors[ROUTE_STATE_COLOR[routeEstimate.state]],
                      }}
                    >
                      {' · '}
                      {state}
                    </Text>
                  ) : null}
                </Text>
              ) : null}
            </View>
          }
        />
        <StatRow
          icon={MapPin}
          iconTone="neutral"
          label={t('common.fields.address')}
          value={
            <View className="gap-0.5">
              <Text variant="bodyStrong" numberOfLines={2}>
                {address || '—'}
              </Text>
              {km ? (
                <Text variant="caption" tone="muted">
                  {km}
                </Text>
              ) : null}
            </View>
          }
        />
      </StatPanel>
      {dutyActive ? (
        <View className="flex-row gap-2">
          <View className="flex-1">
            <Button
              label={t('tasks.driver.callShort')}
              icon={Phone}
              variant="outline"
              size="sm"
              fullWidth
              disabled={!tel}
              onPress={() => void Linking.openURL(`tel:${tel}`)}
            />
          </View>
          <View className="flex-1">
            <Button
              label={t('customers.location.navigate')}
              icon={Navigation}
              variant="outline"
              size="sm"
              fullWidth
              disabled={!hasCoords}
              onPress={() => openRoute(lat!, lng!, app)}
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const STATE_TONE: Record<'ok' | 'tight' | 'late' | 'none', StatIconTone> = {
  ok: 'green',
  tight: 'amber',
  late: 'orange',
  none: 'neutral',
};
