import { useEffect, useMemo, useState } from 'react';
import { Dimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import { BarChart3, Car, Maximize2 } from 'lucide-react-native';
import {
  matchesVehicleFilter,
  useDriversLive,
  useVehicleZones,
  useVehicles,
  vehiclePosition,
  vehicleSpeedKmh,
  vehicleStatus,
  type VehicleFilter,
  vehicleTitle,
  formatPlate,
} from '@/modules/driver-tracking';
import {
  Card,
  EmptyState,
  FilterChips,
  IconButton,
  ListGroup,
  ListRow,
  Screen,
  ScreenHeader,
  Sheet,
  SkeletonList,
  Text,
} from '~/components/ui';
import { FleetMapView } from '~/features/vehicles/FleetMapView';
import { MapLegend } from '~/features/vehicles/MapLegend';
import { VEHICLE_COLOR, VEHICLE_TONE } from '~/features/vehicles/vehicle-colors';
import { useTranslation } from '~/i18n';
import { canAccessVehicles } from '~/lib/role-access';
import { useCurrentRole } from '~/stores/auth-store';

/**
 * «Mashinalar» — web sahifasining mobil shakli: tepada xarita (hamma mashina
 * hozir qayerda), ostida filtr va ro'yxat — har qatorda holat bitta jumla
 * (`vehicleStatus`, web bilan bir xil). Qo'shish, tahrir va qoidalar
 * kompyuterda — mobil KO'RISH va haydovchini almashtirish uchun.
 */
export default function VehiclesScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const role = useCurrentRole();
  const allowed = canAccessVehicles(role);
  const { data: vehicles = [], isLoading, refetch, isRefetching, dataUpdatedAt: now } = useVehicles(allowed);
  const { data: live } = useDriversLive();
  const { data: zones } = useVehicleZones();
  const [filter, setFilter] = useState<VehicleFilter>('all');
  const [mapFull, setMapFull] = useState(false);

  useEffect(() => {
    if (role && !allowed) router.replace('/');
  }, [allowed, role, router]);

  const statuses = useMemo(() => new Map(vehicles.map((v) => [v.id, vehicleStatus(t, v, now)])), [vehicles, now, t]);
  const count = (f: VehicleFilter) => vehicles.filter((v) => matchesVehicleFilter(f, statuses.get(v.id)!)).length;
  const shown = vehicles.filter((v) => matchesVehicleFilter(filter, statuses.get(v.id)!));

  const markers = shown.flatMap((v) => {
    const pos = vehiclePosition(v);
    const s = statuses.get(v.id)!;
    return pos
      ? [
          {
            id: v.id,
            lat: pos.lat,
            lng: pos.lng,
            color: VEHICLE_COLOR[s.state],
            label: formatPlate(v.plateNumber)?.text ?? v.name,
            course: s.state === 'moving' ? (v.last?.course ?? null) : null,
          },
        ]
      : [];
  });

  const mapData = {
    markers,
    workshop: live?.company?.location ?? null,
    workshopLabel: t('vehicles.mapLegend.workshop'),
    zones: (zones?.zones ?? []).map((z) => ({
      lat: z.lat,
      lng: z.lng,
      radiusM: z.radiusM,
      tip: z.isBase ? `${z.name} · ${t('vehicles.zones.base')}` : z.name,
    })),
  };

  return (
    <>
      <ScreenHeader
        title={t('vehicles.title')}
        right={
          <IconButton
            icon={BarChart3}
            accessibilityLabel={t('vehicles.tabs.report')}
            onPress={() => router.push('/vehicles/report')}
          />
        }
      />
      <Screen onRefresh={() => void refetch()} refreshing={isRefetching}>
        {isLoading ? (
          <SkeletonList count={4} />
        ) : vehicles.length === 0 ? (
          <EmptyState icon={Car} title={t('mobile.vehicles.empty')} description={t('mobile.vehicles.webOnly')} />
        ) : (
          <>
            {markers.length > 0 ? (
              <Card className="h-64 overflow-hidden p-0">
                <View className="absolute right-2 top-2 z-10">
                  <IconButton
                    icon={Maximize2}
                    variant="outline"
                    accessibilityLabel={t('vehicles.mapLegend.fullscreen')}
                    onPress={() => setMapFull(true)}
                  />
                </View>
                <FleetMapView
                  data={mapData}
                  fitKey={filter}
                  onSelect={(id) => router.push(`/vehicles/${id}`)}
                  unavailableLabel={t('mobile.vehicles.mapUnavailable')}
                />
              </Card>
            ) : null}
            {markers.length > 0 ? <MapLegend /> : null}
            <Sheet visible={mapFull} onClose={() => setMapFull(false)} title={t('vehicles.title')} snapPoints={['94%']}>
              <View style={{ height: Math.round(Dimensions.get('window').height * 0.78) }}>
                <FleetMapView
                  data={mapData}
                  fitKey={`full:${filter}`}
                  onSelect={(id) => {
                    setMapFull(false);
                    router.push(`/vehicles/${id}`);
                  }}
                  unavailableLabel={t('mobile.vehicles.mapUnavailable')}
                />
              </View>
            </Sheet>

            <FilterChips
              value={filter}
              onChange={setFilter}
              options={(['all', 'moving', 'parked', 'attention'] as const).map((f) => ({
                value: f,
                label: `${t(`vehicles.metric.${f}`)} (${count(f)})`,
              }))}
            />

            <ListGroup>
              {shown.map((v) => {
                const s = statuses.get(v.id)!;
                const kmh = s.state === 'moving' && v.last ? vehicleSpeedKmh(v.last) : null;
                return (
                  <ListRow
                    key={v.id}
                    icon={Car}
                    iconTone={s.attention ? 'warning' : VEHICLE_TONE[s.state]}
                    title={vehicleTitle(v)}
                    subtitle={[s.short, v.driver?.fullName].filter(Boolean).join(' · ')}
                    right={
                      kmh != null ? (
                        <Text variant="caption" tone="success">
                          {`${kmh} ${t('vehicles.kmh')}`}
                        </Text>
                      ) : undefined
                    }
                    onPress={() => router.push(`/vehicles/${v.id}`)}
                  />
                );
              })}
            </ListGroup>

            <View className="px-1">
              <Text variant="caption" tone="muted">
                {t('mobile.vehicles.webOnly')}
              </Text>
            </View>
          </>
        )}
      </Screen>
    </>
  );
}
