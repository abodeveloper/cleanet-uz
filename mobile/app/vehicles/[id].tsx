import { useEffect, useState } from 'react';
import { Dimensions, Linking, Pressable, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import {
  AlertTriangle,
  ArrowLeftRight,
  BatteryLow,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Cpu,
  Maximize2,
  PlayCircle,
  History,
  PlugZap,
  UserPlus,
  UserRound,
  MoonStar,
  Star,
  KeyRound,
  LogIn,
  LogOut,
  Navigation,
  OctagonX,
  ParkingSquare,
  Phone,
  Radio,
  WifiOff,
  MapPin,
} from 'lucide-react-native';
import {
  ALERT_EVENTS,
  VEHICLE_HISTORY_DAYS,
  agoText,
  TIMELINE_PREVIEW,
  PLAYBACK_SPEEDS,
  PLAYBACK_TICK_MS,
  buildTimeline,
  liveRoute,
  ROUTE_BAND_COLOR,
  routeArrows,
  routeSegments,
  splitPlaceName,
  usePlaceNames,
  nearestPointIndex,
  playbackFrame,
  type PlaybackSpeed,
  collapseTimeline,
  overspeedText,
  hiddenNotableCount,
  dayWorkSpan,
  deviceNeedsAttention,
  isIdleDay,
  vehicleAttention,
  type VehicleAttention,
  kmText,
  minutesSince,
  shiftDay,
  shiftTrace,
  tashkentHm,
  useAssignVehicleDriver,
  useDriversLive,
  useVehicleRequests,
  useVehicleZones,
  useVehicleDayHistory,
  useVehicles,
  vehicleDurationText,
  vehiclePosition,
  vehicleStatus,
  type TimelineItem,
  type Vehicle,
  type VehicleDayHistory,
  formatPlate,
} from '@/modules/driver-tracking';
import { useCompanyAllowedActions, useCompanyPermissions } from '@/modules/companies/hooks/useCompanyBranding';
import {
  Button,
  Callout,
  Card,
  CardHeader,
  CheckboxRow,
  TextField,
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
  appToast,
} from '~/components/ui';
import { FleetMapView, type FleetMapData } from '~/features/vehicles/FleetMapView';
import { IncomingRequestCard } from '~/features/vehicles/IncomingRequestCard';
import { MapLegend } from '~/features/vehicles/MapLegend';
import { RoutePlaybackControls } from '~/features/vehicles/RoutePlaybackControls';
import { VEHICLE_COLOR } from '~/features/vehicles/vehicle-colors';
import { useFormatDate, useTranslation } from '~/i18n';
import { cn } from '~/lib/utils';
import { canAccessVehicles, canControlVehicleEngine, canManageVehicles } from '~/lib/role-access';
import { VehicleEngineCard } from '~/features/vehicles/VehicleEngineCard';
import { useCurrentRole } from '~/stores/auth-store';
import { useThemeColors } from '~/theme/ThemeProvider';

const NOBODY = '__none__';
const ATTENTION_ICON: Record<VehicleAttention['kind'], typeof Navigation> = {
  powerCut: PlugZap,
  lostMoving: Navigation,
  lowBattery: BatteryLow,
  noSignal: WifiOff,
};
/** Toshkent biznes kuni `YYYY-MM-DD` (Hermes'da mintaqa jadvaliga tayanmaymiz). */
const todayKey = () => new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10);

/**
 * Bitta mashina — web sahifasining mobil shakli, o'sha tartib: HOZIR (holat,
 * muammo bo'lsa «nima qilish kerak», kim haydayapti, dvigatel) → KUN TARIXI
 * (kun tanlovi, yo'l xaritada, raqamlar, xronologiya) → Qurilma (faqat
 * muammo bo'lsa ochiq). Dvigatelni bloklash/yoqish telefonda TO'LIQ.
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
  // Sex nuqtasi — xaritada belgi (web sahifasi bilan bir xil).
  const { data: live } = useDriversLive(allowed);
  const { data: zones } = useVehicleZones(allowed);
  const canEngine = canControlVehicleEngine(role, perms, allowedActions);
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [mapFull, setMapFull] = useState(false);
  // Yo'lni qayta o'ynatish (web sahifasi bilan bir xil holat).
  const [playIndex, setPlayIndex] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [playSpeed, setPlaySpeed] = useState<PlaybackSpeed>('normal');
  // Qurilma — kamdan-kam kerak texnik ma'lumot: faqat muammo bo'lsa ochiq.
  const [deviceOpen, setDeviceOpen] = useState<boolean | null>(null);

  useEffect(() => {
    if (role && !allowed) router.replace('/');
  }, [allowed, role, router]);

  const status = vehicle ? vehicleStatus(t, vehicle, now) : null;
  const position = vehicle ? vehiclePosition(vehicle) : null;
  const h = history.data;
  const workSpan = dayWorkSpan(h);
  const routePoints = h?.points ?? [];
  const frame = playIndex != null ? playbackFrame(routePoints, playIndex) : null;
  const playActive = playIndex != null;
  useEffect(() => {
    if (!playing || !playActive) return;
    const id = setInterval(() => {
      setPlayIndex((i) => {
        const next = (i ?? 0) + PLAYBACK_SPEEDS[playSpeed];
        if (next >= routePoints.length - 1) {
          setPlaying(false);
          return routePoints.length - 1;
        }
        return next;
      });
    }, PLAYBACK_TICK_MS);
    return () => clearInterval(id);
  }, [playing, playSpeed, routePoints.length, playActive]);
  const changeDay = (d: string) => {
    setPlayIndex(null);
    setPlaying(false);
    setDay(d);
  };
  /** Xronologiya qatori bosildi — o'ynatish o'sha paytga o'tadi. */
  const pickTime =
    routePoints.length > 1
      ? (at: string) => {
          setPlaying(false);
          setPlayIndex(nearestPointIndex(routePoints, at));
        }
      : undefined;
  const timeline = h ? buildTimeline(h) : [];
  const attention = vehicle ? vehicleAttention(vehicle, now) : null;
  const colors = useThemeColors();
  const deviceShown = deviceOpen ?? (vehicle ? deviceNeedsAttention(vehicle, now) : false);
  const connected = Boolean(vehicle?.tracker && vehicle.last);
  const duration = (m: number | null | undefined) => vehicleDurationText(t, m ?? null);
  const dayLabel =
    day === today
      ? t('vehicles.day.today')
      : day === shiftDay(today, -1)
        ? t('vehicles.day.yesterday')
        : formatDateAbsolute(day);

  // Yo'l boshi (A) va oxiri (B — faqat o'tgan kunda: bugun oxirgi nuqta mashinaning o'zi).
  const pts = h?.points ?? [];
  const routeStart =
    pts.length > 1
      ? {
          lat: pts[0].lat,
          lng: pts[0].lng,
          tip: t('vehicles.mapLegend.startTip', { time: tashkentHm(pts[0].recordedAt) }),
        }
      : null;
  const routeEnd =
    pts.length > 1 && day !== today
      ? {
          lat: pts[pts.length - 1].lat,
          lng: pts[pts.length - 1].lng,
          tip: t('vehicles.mapLegend.endTip', { time: tashkentHm(pts[pts.length - 1].recordedAt) }),
        }
      : null;
  const liveLine = liveRoute(routePoints, day === today && position && !position.viaPhone ? position : null);
  // Qishloq / mahalla nomi — «qayerda» so'z bilan (web holat kartasi bilan bir xil).
  const place = splitPlaceName(usePlaceNames([position])(position));
  const mapData: FleetMapData | null =
    vehicle && status
      ? {
          markers:
            position && day === today
              ? [
                  {
                    id: vehicle.id,
                    lat: position.lat,
                    lng: position.lng,
                    color: VEHICLE_COLOR[status.state],
                    label: formatPlate(vehicle.plateNumber)?.text ?? vehicle.name,
                    course: status.state === 'moving' ? (vehicle.last?.course ?? null) : null,
                  },
                ]
              : [],
          // Bugun — yo'l oxiri mashinaning hozirgi joyiga ulanadi (jonli kuzatish).
          route: liveLine.map((p) => [p.lat, p.lng] as [number, number]),
          // Tezlik bo'yicha rang va yo'nalish strelkalari — web `FleetMap` bilan bir xil qoida.
          segments: routeSegments(liveLine, h?.speedLimitKmh ?? null).map((seg) => ({
            color: ROUTE_BAND_COLOR[seg.band],
            path: seg.path,
          })),
          arrows: routeArrows(liveLine),
          playhead: frame ? { lat: frame.lat, lng: frame.lng } : null,
          playedCount: playIndex != null ? playIndex + 1 : 0,
          stops: (h?.stops ?? []).map((s) => ({
            lat: s.lat,
            lng: s.lng,
            warn: s.engineOn,
            tip: [
              t('vehicles.mapLegend.stopTip', {
                from: tashkentHm(s.from),
                to: tashkentHm(s.to),
                duration: vehicleDurationText(t, s.minutes),
              }),
              s.engineOn ? t('vehicles.mapLegend.engineOnTip') : null,
            ]
              .filter(Boolean)
              .join(' · '),
          })),
          events: (h?.events ?? []).flatMap((e) =>
            e.lat != null && e.lng != null && ALERT_EVENTS.has(e.kind)
              ? [
                  {
                    lat: e.lat,
                    lng: e.lng,
                    // «Tezlik oshdi» — qancha tezlikda (web kartasi bilan bir xil).
                    tip: [
                      t(`vehicles.event.${e.kind}`),
                      tashkentHm(e.at),
                      overspeedText(t, { event: e.kind, speed: e.speed, detail: e.detail }),
                    ]
                      .filter(Boolean)
                      .join(' · '),
                  },
                ]
              : [],
          ),
          workshop: live?.company?.location ?? null,
          workshopLabel: t('vehicles.mapLegend.workshop'),
          zones: (zones?.zones ?? []).map((z) => ({
            lat: z.lat,
            lng: z.lng,
            radiusM: z.radiusM,
            tip: z.isBase ? `${z.name} · ${t('vehicles.zones.base')}` : z.name,
          })),
          selectedId: vehicle.id,
          start: routeStart,
          end: routeEnd,
        }
      : null;

  return (
    <>
      <ScreenHeader
        title={vehicle?.name ?? t('vehicles.title')}
        subtitle={formatPlate(vehicle?.plateNumber)?.text}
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
              {place ? (
                // Ko'cha — birinchi qatorda, mahalla va shahar ostida (web bilan bir xil):
                // uzun nom bir qatorga sig'may, o'ralib ketardi.
                <View className="mt-1 flex-row items-center gap-2.5 rounded-xl border border-border/70 px-3 py-2">
                  <View className="size-8 items-center justify-center rounded-lg bg-primary/10">
                    <MapPin size={15} color={colors.primary} />
                  </View>
                  <View className="min-w-0 flex-1">
                    <Text variant="bodyStrong" numberOfLines={1}>
                      {place.primary}
                    </Text>
                    {place.secondary ? (
                      <Text variant="caption" tone="muted" numberOfLines={1}>
                        {place.secondary}
                      </Text>
                    ) : null}
                  </View>
                </View>
              ) : null}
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

            {/* Muammo bo'lsa — nima bo'ldi va nima qilish kerak (faktdan). */}
            {attention ? (
              <Callout
                tone="warning"
                icon={ATTENTION_ICON[attention.kind]}
                title={t(`vehicles.attention.${attention.kind}.title`)}
                description={
                  attention.kind === 'powerCut'
                    ? t('vehicles.attention.powerCut.text', { time: formatDateTime(attention.at) })
                    : attention.kind === 'lowBattery'
                      ? t('vehicles.attention.lowBattery.text', { level: attention.level })
                      : t(`vehicles.attention.${attention.kind}.text`)
                }
              />
            ) : null}
            {/* SIM — faqat aloqa sababi bo'lishi mumkin bo'lganda (Callout amali yonda siqilib qolardi). */}
            {attention &&
            vehicle.tracker?.simPhone &&
            (attention.kind === 'noSignal' || attention.kind === 'lowBattery') ? (
              <Button
                size="sm"
                variant="outline"
                icon={Copy}
                label={t('vehicles.attention.copySim')}
                onPress={() =>
                  void Clipboard.setStringAsync(vehicle.tracker!.simPhone!).then(() =>
                    appToast.success(t('vehicles.copied')),
                  )
                }
              />
            ) : null}

            <DriverCard vehicle={vehicle} canAssign={canManage} />

            {vehicle.tracker ? <VehicleEngineCard vehicle={vehicle} canControl={canEngine} now={now} /> : null}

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
                {/* KUN TARIXI — kun tanlovi faqat shu qism va xaritaga ta'sir qiladi. */}
                <View className="flex-row items-center justify-between pt-2">
                  <View className="flex-row items-center gap-2">
                    <History size={18} color={colors.primary} />
                    <Text variant="bodyStrong">{t('vehicles.history.title')}</Text>
                  </View>
                  <View className="flex-row items-center">
                    <IconButton
                      icon={ChevronLeft}
                      accessibilityLabel={t('vehicles.day.prev')}
                      onPress={() => changeDay(shiftDay(day, -1))}
                      disabled={day <= shiftDay(today, -VEHICLE_HISTORY_DAYS)}
                    />
                    <Text>{dayLabel}</Text>
                    <IconButton
                      icon={ChevronRight}
                      accessibilityLabel={t('vehicles.day.next')}
                      onPress={() => changeDay(shiftDay(day, 1))}
                      disabled={day >= today}
                    />
                  </View>
                </View>

                <Card className="h-64 overflow-hidden p-0">
                  {/* To'liq ekran — telefonda xarita kichik, yo'lni ko'rish uchun kattalashtiriladi. */}
                  <View className="absolute right-2 top-2 z-10">
                    <IconButton
                      icon={Maximize2}
                      variant="outline"
                      accessibilityLabel={t('vehicles.mapLegend.fullscreen')}
                      onPress={() => setMapFull(true)}
                    />
                  </View>
                  <FleetMapView
                    data={mapData!}
                    fitKey={`${vehicle.id}:${day}:${h ? 'loaded' : 'empty'}`}
                    unavailableLabel={t('mobile.vehicles.mapUnavailable')}
                  />
                </Card>
                {/* Yo'lni qayta o'ynatish — xarita ostida (telefonda xarita kichik). */}
                {frame && playIndex != null ? (
                  <RoutePlaybackControls
                    frame={frame}
                    index={playIndex}
                    total={routePoints.length}
                    playing={playing}
                    speed={playSpeed}
                    onIndex={setPlayIndex}
                    onPlaying={setPlaying}
                    onSpeed={setPlaySpeed}
                    onClose={() => {
                      setPlaying(false);
                      setPlayIndex(null);
                    }}
                  />
                ) : routePoints.length > 1 ? (
                  <Button
                    variant="outline"
                    size="sm"
                    icon={PlayCircle}
                    label={t('vehicles.playback.start')}
                    onPress={() => {
                      setPlayIndex(0);
                      setPlaying(true);
                    }}
                  />
                ) : null}
                <MapLegend />
                <Sheet
                  visible={mapFull}
                  onClose={() => setMapFull(false)}
                  title={`${vehicle.name} · ${dayLabel}`}
                  snapPoints={['94%']}
                >
                  <View style={{ height: Math.round(Dimensions.get('window').height * 0.78) }}>
                    <FleetMapView
                      data={mapData!}
                      fitKey={`full:${vehicle.id}:${day}:${h ? 'loaded' : 'empty'}`}
                      unavailableLabel={t('mobile.vehicles.mapUnavailable')}
                    />
                  </View>
                </Sheet>

                {h && isIdleDay(h) ? (
                  <Callout tone="info" icon={ParkingSquare} title={t('vehicles.day.noMovement')} />
                ) : (
                  <MetricGrid>
                    <MetricCard label={t('vehicles.stat.distance')} value={kmText(h?.distanceKm ?? 0)} />
                    <MetricCard label={t('vehicles.stat.moving')} value={duration(h?.stats.movingMinutes ?? 0)} />
                    <MetricCard
                      label={t('vehicles.stat.idle')}
                      value={duration(h?.stats.idleMinutes)}
                      tone={(h?.stats.idleMinutes ?? 0) >= 30 ? 'warning' : 'default'}
                    />
                    <MetricCard
                      label={t('vehicles.stat.workSpan')}
                      value={workSpan ? `${tashkentHm(workSpan.from)} – ${tashkentHm(workSpan.to)}` : '—'}
                    />
                  </MetricGrid>
                )}

                <ShiftsCard shifts={h?.drivers ?? []} unassignedKm={h?.unassignedKm ?? 0} />

                {timeline.length > 0 ? (
                  <Card className="gap-2">
                    <CardHeader title={t('vehicles.history.timeline')} />
                    {collapseTimeline(timeline, timelineOpen).map((item) => (
                      <Pressable
                        key={`${item.kind}-${item.at}`}
                        disabled={!pickTime}
                        onPress={() => pickTime?.(item.at)}
                        accessibilityLabel={t('vehicles.playback.pick')}
                      >
                        <TimelineRow item={item} />
                      </Pressable>
                    ))}
                    {timeline.length > TIMELINE_PREVIEW + 1 ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={timelineOpen ? ChevronUp : ChevronDown}
                        label={
                          timelineOpen
                            ? t('vehicles.history.showLess')
                            : hiddenNotableCount(timeline, false) > 0
                              ? t('vehicles.history.showAllNotable', {
                                  count: timeline.length,
                                  notable: hiddenNotableCount(timeline, false),
                                })
                              : t('vehicles.history.showAll', { count: timeline.length })
                        }
                        onPress={() => setTimelineOpen((v) => !v)}
                      />
                    ) : null}
                  </Card>
                ) : null}
              </>
            )}

            {vehicle.tracker ? (
              <Card className="gap-1">
                <CardHeader
                  title={t('vehicles.device')}
                  icon={Cpu}
                  right={
                    <IconButton
                      icon={deviceShown ? ChevronUp : ChevronDown}
                      accessibilityLabel={t('vehicles.device')}
                      onPress={() => setDeviceOpen(!deviceShown)}
                    />
                  }
                />
                {deviceShown ? (
                  <>
                    <StatRow label={t('vehicles.trackerId')} value={vehicle.tracker.uniqueId} />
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
                  </>
                ) : null}
              </Card>
            ) : null}
          </>
        )}
      </Screen>
    </>
  );
}

type RowTone = 'trip' | 'muted' | 'warn' | 'danger' | 'ok';
const ROW_BG: Record<RowTone, string> = {
  trip: 'bg-primary/10',
  muted: 'bg-muted',
  warn: 'bg-warning/15',
  danger: 'bg-destructive/10',
  ok: 'bg-success/10',
};

/** Web `TimelineRow` bilan bir xil: rangli ikonka, sarlavha, o'ngda vaqt, ostida belgilar. */
function TimelineRow({ item }: { item: TimelineItem }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const mins = (a: string, b: string) => Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / 60_000));
  let tone: RowTone = 'muted';
  let Icon: typeof Navigation = AlertTriangle;
  let title = '';
  let time = tashkentHm(item.at);
  const chips: { text: string; tone?: 'warn' | 'danger' }[] = [];
  if (item.kind === 'trip') {
    tone = 'trip';
    Icon = Navigation;
    title = t('vehicles.tl.trip', { km: String(item.distanceKm).replace('.', ',') });
    time = `${tashkentHm(item.at)}–${tashkentHm(item.to)}`;
    chips.push({ text: vehicleDurationText(t, mins(item.at, item.to)) });
    chips.push({ text: t('vehicles.tl.maxSpeed', { speed: item.maxSpeedKmh }) });
  } else if (item.kind === 'stop') {
    tone = item.engineOn ? 'warn' : 'muted';
    Icon = ParkingSquare;
    title = t('vehicles.tl.stop');
    time = `${tashkentHm(item.at)}–${tashkentHm(item.to)}`;
    chips.push({ text: vehicleDurationText(t, item.minutes) });
    if (item.engineOn) chips.push({ text: t('vehicles.tl.engineOn'), tone: 'warn' });
  } else if (item.kind === 'engine') {
    const stop = item.action === 'stop';
    const failed = item.status === 'failed';
    tone = failed ? 'muted' : stop ? 'danger' : 'ok';
    Icon = stop ? OctagonX : KeyRound;
    title = t(stop ? 'vehicles.engine.timeline.stop' : 'vehicles.engine.timeline.resume', { name: item.byName ?? '—' });
    chips.push({ text: t(`vehicles.engine.timeline.status.${item.status}`), tone: failed ? 'danger' : undefined });
    if (item.reason) chips.push({ text: item.reason });
  } else if (item.event === 'zoneEnter' || item.event === 'zoneExit') {
    // Hudud: kirdi / chiqdi — signal emas, hudud nomi bilan (web bilan bir xil).
    tone = 'muted';
    Icon = item.event === 'zoneEnter' ? LogIn : LogOut;
    title = t(`vehicles.event.${item.event}`, { zone: item.detail ?? '—' });
  } else {
    tone = ALERT_EVENTS.has(item.event) ? 'warn' : 'muted';
    Icon = item.event === 'offline' ? WifiOff : AlertTriangle;
    title = t(`vehicles.event.${item.event}`);
    const speed = overspeedText(t, item);
    if (speed) chips.push({ text: speed, tone: 'danger' });
  }
  const iconColor = {
    trip: colors.primary,
    muted: colors.mutedForeground,
    warn: colors.warning,
    danger: colors.destructive,
    ok: colors.success,
  }[tone];
  return (
    <View className="flex-row items-start gap-3 py-1">
      <View className={`size-8 items-center justify-center rounded-full ${ROW_BG[tone]}`}>
        <Icon size={16} color={iconColor} />
      </View>
      <View className="min-w-0 flex-1 gap-1">
        <View className="flex-row items-start justify-between gap-2">
          <Text
            variant="bodyStrong"
            tone={tone === 'warn' ? 'warning' : tone === 'danger' ? 'destructive' : 'default'}
            className="flex-1"
          >
            {title}
          </Text>
          <Text variant="caption" tone="muted">
            {time}
          </Text>
        </View>
        {chips.length > 0 ? (
          <View className="flex-row flex-wrap gap-1.5">
            {chips.map((c) => (
              <View
                key={c.text}
                className={`rounded-md px-1.5 py-0.5 ${
                  c.tone === 'warn' ? 'bg-warning/15' : c.tone === 'danger' ? 'bg-destructive/10' : 'bg-muted'
                }`}
              >
                <Text
                  variant="caption"
                  tone={c.tone === 'warn' ? 'warning' : c.tone === 'danger' ? 'destructive' : 'muted'}
                >
                  {c.text}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}

/**
 * HOZIR kim haydayapti va «Almashtirish» — kun tanlovidan mustaqil. Kun
 * bo'yicha kim haydagani «Kun tarixi» da (`ShiftsCard`).
 */
function DriverCard({ vehicle, canAssign }: { vehicle: Vehicle; canAssign: boolean }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const driver = vehicle.driver;
  const [picking, setPicking] = useState(false);
  const [choice, setChoice] = useState(NOBODY);
  const [reason, setReason] = useState('');
  const [roadOk, setRoadOk] = useState(false);
  const { data: live } = useDriversLive(picking);
  const requests = useVehicleRequests(canAssign ? vehicle.id : null);
  const assign = useAssignVehicleDriver();
  const unchanged = choice === (driver?.id ?? NOBODY);
  // Web oynasi bilan bir xil: sabab majburiy, yo'ldagi buyurtma — alohida rozilik.
  const roadOrders = unchanged || !driver ? 0 : (live?.drivers.find((d) => d.id === driver.id)?.orders.length ?? 0);
  const canSave = !unchanged && reason.trim().length >= 3 && (roadOrders === 0 || roadOk);
  const sourceText = driver?.source
    ? [t(`vehicles.assign.source.${driver.source}`), driver.source === 'manager' ? driver.reason : null]
        .filter(Boolean)
        .join(': ')
    : null;

  return (
    <Card className="gap-2">
      <CardHeader title={t('vehicles.driverNow')} icon={UserRound} />
      {driver ? (
        <StatRow
          label={driver.fullName}
          value={[t('vehicles.driverSince', { time: tashkentHm(driver.since) }), sourceText]
            .filter(Boolean)
            .join(' · ')}
          action={
            <IconButton
              icon={Phone}
              accessibilityLabel={t('common.actions.call')}
              onPress={() => void Linking.openURL(`tel:${driver.phone}`)}
            />
          }
        />
      ) : (
        <View className="gap-0.5">
          <Text tone="muted">{t('vehicles.driverNone')}</Text>
          <Text variant="caption" tone="muted">
            {t('vehicles.driverNoneHint')}
          </Text>
        </View>
      )}
      {/* Doimiy haydovchi — mashinaning odatiy egasi; tahrir kompyuterda. */}
      <View className="flex-row flex-wrap items-center gap-2 rounded-xl bg-muted/40 px-3 py-2">
        <Star size={14} color={colors.mutedForeground} />
        <Text variant="caption" tone="muted">
          {t('vehicles.defaults.title')}:
        </Text>
        <Text variant="caption">{vehicle.defaultDriver?.fullName ?? t('vehicles.defaults.none')}</Text>
        {vehicle.keepsOvernight ? (
          <View className="flex-row items-center gap-1 rounded-md bg-primary/10 px-1.5 py-0.5">
            <MoonStar size={12} color={colors.primary} />
            <Text variant="caption" tone="primary">
              {t('vehicles.defaults.overnightBadge')}
            </Text>
          </View>
        ) : null}
      </View>
      {(requests.data ?? []).map((r) => (
        <IncomingRequestCard key={r.id} request={r} asManager />
      ))}
      {canAssign ? (
        <Button
          variant="outline"
          size="sm"
          icon={driver ? ArrowLeftRight : UserPlus}
          label={t(driver ? 'vehicles.driverAction.change' : 'vehicles.driverAction.assign')}
          onPress={() => {
            setChoice(driver?.id ?? NOBODY);
            setReason('');
            setRoadOk(false);
            setPicking(true);
          }}
        />
      ) : null}

      <Sheet
        visible={picking}
        onClose={() => setPicking(false)}
        title={t(driver ? 'vehicles.driverAction.change' : 'vehicles.driverAction.assign')}
        subtitle={t('vehicles.assign.notifyHint')}
        scrollable
        footer={
          <Button
            label={t('common.actions.save')}
            loading={assign.isPending}
            disabled={!canSave}
            onPress={() =>
              assign.mutate(
                {
                  id: vehicle.id,
                  driverId: choice === NOBODY ? null : choice,
                  reason: reason.trim(),
                  confirmRoadOrders: roadOrders > 0 && roadOk,
                },
                { onSuccess: () => setPicking(false) },
              )
            }
          />
        }
      >
        <View className="gap-3">
          <OptionList
            value={choice}
            onChange={setChoice}
            options={[
              { value: NOBODY, label: t('vehicles.nobody') },
              ...(live?.drivers ?? []).map((d) => ({ value: d.id, label: d.fullName })),
            ]}
          />
          <TextField
            label={t('vehicles.assign.reasonLabel')}
            value={reason}
            maxLength={200}
            placeholder={t('vehicles.assign.reasonPlaceholder')}
            onChangeText={setReason}
          />
          {roadOrders > 0 ? (
            <>
              <Callout tone="warning" title={t('vehicles.handover.roadWarnManager', { count: roadOrders })} />
              <CheckboxRow
                label={t('vehicles.assign.roadConfirm')}
                checked={roadOk}
                onToggle={() => setRoadOk((v) => !v)}
              />
            </>
          ) : null}
        </View>
      </Sheet>
    </Card>
  );
}

/** Tanlangan kuni kim qachondan qachongacha haydagan; belgilanmagan km — sariq. */
function ShiftsCard({
  shifts,
  unassignedKm,
}: {
  shifts: VehicleDayHistory['drivers'];
  unassignedKm: number;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  if (shifts.length === 0 && unassignedKm <= 0) return null;
  return (
    <Card className="gap-1">
      <CardHeader title={t('vehicles.todayDrivers')} />
      {shifts.map((s) => {
        // Iz: qanday olingan va qayerda topshirilgan (web bilan bitta funksiya).
        const trace = shiftTrace(t, s);
        return (
          <View key={`${s.driverId}-${s.from}`}>
            <StatRow
              label={`${s.driverName} · ${tashkentHm(s.from)}–${s.to ? tashkentHm(s.to) : t('vehicles.now')}`}
              value={kmText(s.distanceKm)}
            />
            {trace.length ? (
              <View className="-mt-1 mb-1 flex-row flex-wrap gap-1">
                {trace.map((l) => (
                  <View
                    key={l.text}
                    className={cn(
                      'flex-row items-center gap-1 rounded-md px-1.5 py-0.5',
                      l.tone === 'warn' ? 'bg-warning/10' : 'bg-muted',
                    )}
                  >
                    {l.tone === 'warn' ? (
                      <View className="size-1.5 rounded-full" style={{ backgroundColor: colors.warning }} />
                    ) : null}
                    <Text className={cn('text-[11px] font-medium', l.tone === 'warn' ? 'text-warning' : 'text-muted-foreground')}>
                      {l.text}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        );
      })}
      {unassignedKm > 0 ? (
        // Haydovchisiz yurish — nazorat signali, izohi bilan (yolg'iz «belgilanmagan paytda» tushunarsiz edi).
        <Callout
          tone="warning"
          icon={AlertTriangle}
          title={`${t('vehicles.shift.unassigned')} · ${kmText(unassignedKm)}`}
          description={t('vehicles.shift.unassignedHint')}
        />
      ) : null}
    </Card>
  );
}
