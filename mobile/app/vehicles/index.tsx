import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { BarChart3, Car } from 'lucide-react-native';
import {
  matchesVehicleFilter,
  useDriversLive,
  useVehicles,
  vehiclePosition,
  vehicleSpeedKmh,
  vehicleStatus,
  type VehicleFilter,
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
  SkeletonList,
  Text,
} from '~/components/ui';
import { FleetMapView } from '~/features/vehicles/FleetMapView';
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
  const { data: vehicles = [], isLoading, refetch, isRefetching, dataUpdatedAt: now } =
    useVehicles(allowed);
  const { data: live } = useDriversLive();
  const [filter, setFilter] = useState<VehicleFilter>('all');

  useEffect(() => {
    if (role && !allowed) router.replace('/');
  }, [allowed, role, router]);

  const statuses = useMemo(
    () => new Map(vehicles.map((v) => [v.id, vehicleStatus(t, v, now)])),
    [vehicles, now, t],
  );
  const count = (f: VehicleFilter) =>
    vehicles.filter((v) => matchesVehicleFilter(f, statuses.get(v.id)!)).length;
  const shown = vehicles.filter((v) => matchesVehicleFilter(filter, statuses.get(v.id)!));

  const markers = shown.flatMap((v) => {
    const pos = vehiclePosition(v);
    const s = statuses.get(v.id)!;
    return pos ? [{ id: v.id, lat: pos.lat, lng: pos.lng, color: VEHICLE_COLOR[s.state], label: v.name }] : [];
  });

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
                <FleetMapView
                  data={{ markers, workshop: live?.company.location ?? null }}
                  fitKey={filter}
                  onSelect={(id) => router.push(`/vehicles/${id}`)}
                  unavailableLabel={t('mobile.vehicles.mapUnavailable')}
                />
              </Card>
            ) : null}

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
                    title={v.plateNumber ? `${v.name} · ${v.plateNumber}` : v.name}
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
