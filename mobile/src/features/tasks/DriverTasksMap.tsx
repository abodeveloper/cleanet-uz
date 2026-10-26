import { Navigation } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Linking, View } from 'react-native';
import {
  useDriverMyMap,
  useMyVehicle,
  vehicleFromMine,
  vehiclePosition,
  vehicleStatus,
  type DriverMapStop,
} from '@/modules/driver-tracking';
import {
  DRIVER_MAP_PIN_COLOR,
  driverMapStageTabKey,
  useDriverMapStops,
} from '@/modules/orders';
import { useNavigationApp } from '@/modules/companies';
import {
  buildNavigatorAppLink,
  buildRouteLink,
  type NavigationApp,
} from '~/lib/geocode';
import { Button, Callout, Sheet, Text } from '~/components/ui';
import { useTranslation } from '~/i18n';
import {
  FleetMapView,
  type FleetMapData,
} from '~/features/vehicles/FleetMapView';
import { VEHICLE_COLOR } from '~/features/vehicles/vehicle-colors';

function openRoute(lat: number, lng: number, app: NavigationApp) {
  const web = buildRouteLink(lat, lng, app);
  const native = buildNavigatorAppLink(lat, lng, app);
  if (!native) {
    void Linking.openURL(web);
    return;
  }
  Linking.openURL(native).catch(() => void Linking.openURL(web));
}

/**
 * Haydovchi o‘z xaritası — mijoz pinlari `/orders/my-tasks` dan (GPS
 * va `my-map` shart emas). Mashina joyi bo‘lsa qo‘shimcha.
 */
export function DriverTasksMap() {
  const { t } = useTranslation();
  const app = useNavigationApp();
  const stopsQuery = useDriverMapStops();
  const mine = useMyVehicle(true);
  const myMap = useDriverMyMap();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const stops = stopsQuery.data?.stops ?? [];
  const missingCoords = stopsQuery.data?.missingCoords ?? 0;
  const selected: DriverMapStop | null =
    stops.find((s) => s.id === selectedId) ?? null;
  const now =
    mine.dataUpdatedAt || stopsQuery.dataUpdatedAt || Date.now();
  const vehicle =
    myMap.data?.vehicle ?? vehicleFromMine(mine.data?.current ?? null);
  const vehicleGpsHint = (() => {
    const cur = mine.data?.current;
    if (!cur || vehicle) return null;
    if (!('last' in cur)) return t('tasks.driver.mapVehicleGpsPendingDeploy');
    if (cur.hasTracker === false) return t('tasks.driver.mapNoTracker');
    return t('tasks.driver.mapNoVehicleGps');
  })();

  const mapData: FleetMapData = useMemo(() => {
    const markers: FleetMapData['markers'] = [];
    if (vehicle) {
      const pos = vehiclePosition(vehicle);
      if (pos) {
        const status = vehicleStatus(t, vehicle, now);
        markers.push({
          id: vehicle.id,
          lat: pos.lat,
          lng: pos.lng,
          color: VEHICLE_COLOR[status.state],
          label: vehicle.plateNumber?.slice(-3) || vehicle.name.slice(0, 2),
          kind: 'vehicle',
          course:
            status.state === 'moving' ? (vehicle.last?.course ?? null) : null,
        });
      }
    } else if (myMap.data?.phone) {
      markers.push({
        id: 'me',
        lat: myMap.data.phone.lat,
        lng: myMap.data.phone.lng,
        color: '#0284c7',
        label: 'M',
        kind: 'vehicle',
      });
    }
    for (const o of stops) {
      if (o.customerLat == null || o.customerLng == null) continue;
      markers.push({
        id: o.id,
        lat: o.customerLat,
        lng: o.customerLng,
        color: DRIVER_MAP_PIN_COLOR[o.phase],
        label: t(
          o.phase === 'pickup'
            ? 'tasks.driver.mapPinShortPickup'
            : 'tasks.driver.mapPinShortDelivery',
          { n: o.orderNumber },
        ),
        kind: 'stop',
      });
    }
    return {
      markers,
      workshop: myMap.data?.company.location ?? null,
      workshopLabel: t('vehicles.mapLegend.workshop'),
      selectedId,
    };
  }, [vehicle, myMap.data, stops, selectedId, now, t]);

  const fitKey = useMemo(
    () =>
      [
        vehicle?.id ?? '',
        myMap.data?.phone ? 'p' : '',
        ...stops.map((s) => s.id),
      ].join(','),
    [vehicle?.id, myMap.data?.phone, stops],
  );

  if (stopsQuery.isLoading) {
    return (
      <View className="flex-1 items-center justify-center px-6">
        <Text tone="muted">{t('common.loading')}</Text>
      </View>
    );
  }

  const empty =
    mapData.markers.length === 0 && !myMap.data?.company.location;

  return (
    <View className="flex-1">
      {vehicleGpsHint ? (
        <View className="px-4 pb-2">
          <Callout tone="warning" title={vehicleGpsHint} />
        </View>
      ) : null}
      {missingCoords > 0 ? (
        <View className="px-4 pb-2">
          <Callout
            tone="warning"
            title={t('tasks.driver.mapMissingCoords', {
              count: missingCoords,
            })}
          />
        </View>
      ) : null}

      {empty ? (
        <View className="flex-1 items-center justify-center px-6">
          <Text tone="muted" className="text-center">
            {t('tasks.driver.mapNoPins')}
          </Text>
          <Text tone="muted" variant="caption" className="mt-2 text-center">
            {t('tasks.driver.mapEmptyHint')}
          </Text>
        </View>
      ) : (
        <FleetMapView
          data={mapData}
          fitKey={fitKey}
          onSelect={(id) => {
            if (stops.some((s) => s.id === id)) {
              setSelectedId((cur) => (cur === id ? null : id));
            } else {
              setSelectedId(null);
            }
          }}
          unavailableLabel={t('tasks.driver.mapUnavailable')}
        />
      )}

      <Sheet
        visible={Boolean(selected)}
        onClose={() => setSelectedId(null)}
        title={
          selected
            ? t(
                selected.phase === 'pickup'
                  ? 'tasks.driver.mapPinPickup'
                  : 'tasks.driver.mapPinDelivery',
                { n: selected.orderNumber },
              )
            : ''
        }
        subtitle={selected?.customerName ?? undefined}
      >
        {selected ? (
          <Text variant="caption" tone="muted" className="mb-1">
            {t(driverMapStageTabKey(selected.phase, selected.stage))}
          </Text>
        ) : null}
        {selected?.address ? (
          <Text variant="body" className="mb-3 leading-snug">
            {selected.address}
          </Text>
        ) : (
          <Text variant="caption" tone="muted" className="mb-3">
            {t('tasks.driver.mapNoAddress')}
          </Text>
        )}
        <Button
          label={t('customers.location.navigate')}
          icon={Navigation}
          size="lg"
          fullWidth
          haptic="medium"
          onPress={() => {
            if (
              !selected ||
              selected.customerLat == null ||
              selected.customerLng == null
            ) {
              return;
            }
            openRoute(selected.customerLat, selected.customerLng, app);
          }}
        />
        <Text variant="caption" tone="muted" className="mt-2 text-center">
          {t('tasks.driver.mapNavigateHint')}
        </Text>
      </Sheet>
    </View>
  );
}
