import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  AlertTriangle,
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  KeyRound,
  Navigation,
  OctagonX,
  ParkingSquare,
  Phone,
  Radio,
  WifiOff,
} from 'lucide-react-native';
import {
  ALERT_EVENTS,
  VEHICLE_HISTORY_DAYS,
  agoText,
  buildTimeline,
  engineStateTone,
  kmText,
  minutesSince,
  shiftDay,
  tashkentHm,
  useAssignVehicleDriver,
  useDriversLive,
  useVehicleDayHistory,
  useVehicles,
  vehicleDurationText,
  vehiclePosition,
  vehicleStatus,
  type TimelineItem,
} from '@/modules/driver-tracking';
import {
  useCompanyAllowedActions,
  useCompanyPermissions,
} from '@/modules/companies/hooks/useCompanyBranding';
import {
  Button,
  Callout,
  Card,
  CardHeader,
  IconButton,
  MetricCard,
  MetricGrid,
  OptionList,
  Screen,
  ScreenHeader,
  Sheet,
  SkeletonList,
  StatRow,
  Text,
} from '~/components/ui';
import { FleetMapView } from '~/features/vehicles/FleetMapView';
import { VEHICLE_COLOR } from '~/features/vehicles/vehicle-colors';
import { useFormatDate, useTranslation } from '~/i18n';
import { canAccessVehicles, canManageVehicles } from '~/lib/role-access';
import { useCurrentRole } from '~/stores/auth-store';
import { useThemeColors } from '~/theme/ThemeProvider';

const NOBODY = '__none__';
/** Toshkent biznes kuni `YYYY-MM-DD` (Hermes'da mintaqa jadvaliga tayanmaymiz). */
const todayKey = () => new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10);

/**
 * Bitta mashina — web panelining mobil shakli: holat bitta jumla, tanlangan
 * KUN (yo'l xaritada, to'rt raqam, xronologiya), kim haydayapti va qurilma.
 * Haydovchini almashtirish shu yerda (huquq bo'lsa) — telefonda ham kerak:
 * haydovchi kasal bo'lgan ertalab rahbar kompyuter oldida bo'lmaydi.
 */
export default function VehicleDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const router = useRouter();
  const { formatDateTime, formatDateAbsolute } = useFormatDate();
  const role = useCurrentRole();
  const perms = useCompanyPermissions();
  const allowedActions = useCompanyAllowedActions();
  const allowed = canAccessVehicles(role);
  const canManage = canManageVehicles(role, perms, allowedActions);
  const { data: vehicles, isLoading, refetch, isRefetching, dataUpdatedAt: now } = useVehicles(allowed);
  const vehicle = vehicles?.find((v) => v.id === id) ?? null;
  const today = todayKey();
  const [day, setDay] = useState(today);
  const history = useVehicleDayHistory(vehicle?.tracker ? vehicle.id : null, day);

  useEffect(() => {
    if (role && !allowed) router.replace('/');
  }, [allowed, role, router]);

  const status = vehicle ? vehicleStatus(t, vehicle, now) : null;
  const position = vehicle ? vehiclePosition(vehicle) : null;
  const h = history.data;
  const connected = Boolean(vehicle?.tracker && vehicle.last);
  const duration = (m: number | null | undefined) => vehicleDurationText(t, m ?? null);
  const dayLabel =
    day === today
      ? t('vehicles.day.today')
      : day === shiftDay(today, -1)
        ? t('vehicles.day.yesterday')
        : formatDateAbsolute(day);

  return (
    <>
      <ScreenHeader
        title={vehicle?.name ?? t('vehicles.title')}
        subtitle={vehicle?.plateNumber ?? undefined}
        onBack={() => router.back()}
      />
      <Screen
        onRefresh={() => {
          void refetch();
          void history.refetch();
        }}
        refreshing={isRefetching}
      >
        {isLoading || !vehicle || !status ? (
          <SkeletonList count={4} />
        ) : (
          <>
            <Card className="gap-1">
              <Text variant="heading" tone={status.attention ? 'warning' : 'default'}>
                {status.state === 'moving' ? status.text : status.short}
              </Text>
              {position?.viaPhone ? (
                <Text variant="caption" tone="muted">
                  {t('vehicles.viaPhone', { ago: agoText(t, minutesSince(position.recordedAt, now)) })}
                </Text>
              ) : vehicle.last ? (
                <Text variant="caption" tone="muted">
                  {t('vehicles.lastSignal', {
                    time: tashkentHm(vehicle.last.recordedAt),
                    ago: agoText(t, minutesSince(vehicle.last.recordedAt, now)),
                  })}
                </Text>
              ) : null}
            </Card>

            {/* Trackersiz — oddiy holat; tracker bor, signal yo'q — ulash kompyuterda. */}
            {!vehicle.tracker ? (
              <Callout
                tone="info"
                icon={Radio}
                title={t('vehicles.noTracker.title')}
                description={t('mobile.vehicles.noTrackerHint')}
              />
            ) : !connected ? (
              <Callout
                tone="info"
                icon={Radio}
                title={t('vehicles.short.none')}
                description={t('mobile.vehicles.setupOnWeb')}
              />
            ) : (
              <>
                <View className="flex-row items-center justify-between">
                  <IconButton
                    icon={ChevronLeft}
                    accessibilityLabel={t('vehicles.day.prev')}
                    onPress={() => setDay(shiftDay(day, -1))}
                    disabled={day <= shiftDay(today, -VEHICLE_HISTORY_DAYS)}
                  />
                  <Text variant="bodyStrong">{dayLabel}</Text>
                  <IconButton
                    icon={ChevronRight}
                    accessibilityLabel={t('vehicles.day.next')}
                    onPress={() => setDay(shiftDay(day, 1))}
                    disabled={day >= today}
                  />
                </View>

                <Card className="h-64 overflow-hidden p-0">
                  <FleetMapView
                    data={{
                      markers:
                        position && day === today
                          ? [
                              {
                                id: vehicle.id,
                                lat: position.lat,
                                lng: position.lng,
                                color: VEHICLE_COLOR[status.state],
                                label: vehicle.name,
                              },
                            ]
                          : [],
                      route: (h?.points ?? []).map((p) => [p.lat, p.lng] as [number, number]),
                      stops: (h?.stops ?? []).map((s) => ({ lat: s.lat, lng: s.lng, warn: s.engineOn })),
                      selectedId: vehicle.id,
                    }}
                    fitKey={`${vehicle.id}:${day}:${h ? 'loaded' : 'empty'}`}
                    unavailableLabel={t('mobile.vehicles.mapUnavailable')}
                  />
                </Card>

                <MetricGrid>
                  <MetricCard label={t('vehicles.stat.distance')} value={kmText(h?.distanceKm ?? 0)} />
                  <MetricCard label={t('vehicles.stat.moving')} value={duration(h?.stats.movingMinutes ?? 0)} />
                  <MetricCard
                    label={t('vehicles.stat.idle')}
                    value={duration(h?.stats.idleMinutes)}
                    tone={(h?.stats.idleMinutes ?? 0) >= 30 ? 'warning' : 'default'}
                  />
                  <MetricCard label={t('vehicles.stat.engine')} value={duration(h?.stats.engineMinutes)} />
                </MetricGrid>

                <Card className="gap-2">
                  <CardHeader title={t('vehicles.timeline.title')} />
                  {h && buildTimeline(h).length > 0 ? (
                    buildTimeline(h).map((item) => (
                      <TimelineRow key={`${item.kind}-${item.at}`} item={item} />
                    ))
                  ) : (
                    <Text tone="muted">{t('vehicles.timeline.empty')}</Text>
                  )}
                </Card>
              </>
            )}

            <DriverCard
              vehicleId={vehicle.id}
              driver={vehicle.driver}
              canAssign={canManage}
              shifts={h?.drivers ?? []}
              unassignedKm={h?.unassignedKm ?? 0}
            />

            {vehicle.tracker ? (
              <Card className="gap-1">
                <CardHeader title={t('vehicles.device')} />
                <StatRow label={t('vehicles.trackerId')} value={vehicle.tracker.uniqueId} />
                {vehicle.engine && vehicle.engine.state !== 'normal' ? (
                  // Mobilda faqat KO'RINADI — bloklash/yoqish oynasi web'da (sabab, SMS yo'li).
                  <StatRow
                    label={t('vehicles.engine.title')}
                    tone={engineStateTone(vehicle.engine.state) === 'danger' ? 'destructive' : 'warning'}
                    value={t(`vehicles.engine.state.${vehicle.engine.state}`)}
                  />
                ) : null}
                {vehicle.tracker.lastMessageAt || vehicle.tracker.offlineSince ? (
                  <StatRow
                    label={t('vehicles.health.link')}
                    tone={vehicle.tracker.offlineSince ? 'warning' : 'default'}
                    value={
                      vehicle.tracker.offlineSince
                        ? t('vehicles.health.offlineSince', { time: formatDateTime(vehicle.tracker.offlineSince) })
                        : t('vehicles.health.online', { time: formatDateTime(vehicle.tracker.lastMessageAt!) })
                    }
                  />
                ) : null}
                {vehicle.tracker.batteryLevel != null ? (
                  <StatRow
                    label={t('vehicles.health.battery')}
                    tone={vehicle.tracker.batteryLevel < 20 ? 'warning' : 'default'}
                    value={`${Math.round(vehicle.tracker.batteryLevel)}%`}
                  />
                ) : null}
                {vehicle.tracker.powerCutAt ? (
                  <StatRow
                    label={t('vehicles.health.powerCut')}
                    tone="warning"
                    value={formatDateTime(vehicle.tracker.powerCutAt)}
                  />
                ) : null}
              </Card>
            ) : null}
          </>
        )}
      </Screen>
    </>
  );
}

function TimelineRow({ item }: { item: TimelineItem }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const time =
    item.kind === 'trip' || item.kind === 'stop'
      ? `${tashkentHm(item.at)}–${tashkentHm(item.to)}`
      : tashkentHm(item.at);
  const warn =
    (item.kind === 'stop' && item.engineOn) ||
    (item.kind === 'event' && ALERT_EVENTS.has(item.event)) ||
    (item.kind === 'engine' && item.action === 'stop' && item.status !== 'failed');
  const Icon =
    item.kind === 'trip'
      ? Navigation
      : item.kind === 'stop'
        ? ParkingSquare
        : item.kind === 'engine'
          ? item.action === 'stop'
            ? OctagonX
            : KeyRound
          : item.event === 'offline'
            ? WifiOff
            : AlertTriangle;
  const text =
    item.kind === 'trip'
      ? `${t('vehicles.timeline.trip', { km: String(item.distanceKm).replace('.', ',') })} · ${t(
          'vehicles.timeline.maxSpeed',
          { speed: item.maxSpeedKmh },
        )}`
      : item.kind === 'stop'
        ? [
            t('vehicles.timeline.stop', { duration: vehicleDurationText(t, item.minutes) }),
            item.engineOn ? t('vehicles.timeline.engineOn') : null,
          ]
            .filter(Boolean)
            .join(' · ')
        : item.kind === 'engine'
          ? [
              t(item.action === 'stop' ? 'vehicles.engine.timeline.stop' : 'vehicles.engine.timeline.resume', {
                name: item.byName ?? '—',
              }),
              t(`vehicles.engine.timeline.status.${item.status}`),
              item.reason,
            ]
              .filter(Boolean)
              .join(' · ')
          : t(`vehicles.event.${item.event}`);
  return (
    <View className="flex-row items-start gap-2.5">
      <Icon size={16} color={warn ? colors.warning : colors.mutedForeground} style={{ marginTop: 2 }} />
      <Text variant="caption" tone="muted" className="w-[84px]">
        {time}
      </Text>
      <Text tone={warn ? 'warning' : 'default'} className="flex-1">
        {text}
      </Text>
    </View>
  );
}

/** Hozir kim haydayapti, «Almashtirish» va tanlangan kun kim qancha yurgani. */
function DriverCard({
  vehicleId,
  driver,
  canAssign,
  shifts,
  unassignedKm,
}: {
  vehicleId: string;
  driver: { id: string; fullName: string; phone: string; since: string } | null;
  canAssign: boolean;
  shifts: { driverId: string; driverName: string; from: string; to: string | null; distanceKm: number }[];
  unassignedKm: number;
}) {
  const { t } = useTranslation();
  const [picking, setPicking] = useState(false);
  const [choice, setChoice] = useState(NOBODY);
  const { data: live } = useDriversLive(picking);
  const assign = useAssignVehicleDriver();

  return (
    <Card className="gap-2">
      <CardHeader title={t('vehicles.driverNow')} />
      {driver ? (
        <StatRow
          label={driver.fullName}
          value={t('vehicles.driverSince', { time: tashkentHm(driver.since) })}
          action={
            <IconButton
              icon={Phone}
              accessibilityLabel={t('common.actions.call')}
              onPress={() => void Linking.openURL(`tel:${driver.phone}`)}
            />
          }
        />
      ) : (
        <Text tone="muted">{t('vehicles.nobodyNow')}</Text>
      )}
      {canAssign ? (
        <Button
          variant="outline"
          size="sm"
          icon={ArrowLeftRight}
          label={t('vehicles.changeDriver')}
          onPress={() => {
            setChoice(driver?.id ?? NOBODY);
            setPicking(true);
          }}
        />
      ) : null}

      {shifts.length > 0 || unassignedKm > 0 ? (
        <View className="gap-1 pt-1">
          <Text variant="caption" tone="muted">
            {t('vehicles.todayDrivers')}
          </Text>
          {shifts.map((s) => (
            <StatRow
              key={`${s.driverId}-${s.from}`}
              label={`${s.driverName} · ${tashkentHm(s.from)}–${s.to ? tashkentHm(s.to) : t('vehicles.now')}`}
              value={kmText(s.distanceKm)}
            />
          ))}
          {unassignedKm > 0 ? (
            <StatRow label={t('vehicles.unassignedKm')} tone="warning" value={kmText(unassignedKm)} />
          ) : null}
        </View>
      ) : null}

      <Sheet
        visible={picking}
        onClose={() => setPicking(false)}
        title={t('vehicles.changeDriver')}
        subtitle={t('vehicles.assignHint')}
        scrollable
        footer={
          <Button
            label={t('common.actions.save')}
            loading={assign.isPending}
            onPress={() =>
              assign.mutate(
                { id: vehicleId, driverId: choice === NOBODY ? null : choice },
                { onSuccess: () => setPicking(false) },
              )
            }
          />
        }
      >
        <OptionList
          value={choice}
          onChange={setChoice}
          options={[
            { value: NOBODY, label: t('vehicles.nobody') },
            ...(live?.drivers ?? []).map((d) => ({ value: d.id, label: d.fullName })),
          ]}
        />
      </Sheet>
    </Card>
  );
}
