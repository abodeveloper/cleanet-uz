import { Navigation } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Linking, View } from 'react-native';
import type { DriverTask } from '@/modules/orders';
import { driverTaskMapPins } from '@/modules/orders/utils/driver-task-map-pins';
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
 * Haydovchi vazifalari xaritasi — faqat joriy bosqichdagi buyurtma
 * nuqtalari. Yo‘l Yandex/Google Navigator’da ochiladi (ichida marshrut
 * chizilmaydi).
 */
export function DriverTasksMap({
  tasks,
  phase,
}: {
  tasks: DriverTask[];
  phase: 'pickup' | 'delivery';
}) {
  const { t } = useTranslation();
  const app = useNavigationApp();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const { pins, missingCoords } = useMemo(
    () => driverTaskMapPins(tasks, phase),
    [tasks, phase],
  );

  const selected = pins.find((p) => p.id === selectedId) ?? null;

  const mapData: FleetMapData = useMemo(
    () => ({
      markers: pins.map((p) => ({
        id: p.id,
        lat: p.lat,
        lng: p.lng,
        color: p.color,
        label: p.label,
        kind: 'stop' as const,
      })),
      selectedId,
    }),
    [pins, selectedId],
  );

  const fitKey = `${phase}:${pins.map((p) => p.id).join(',')}`;

  return (
    <View className="flex-1">
      {missingCoords > 0 ? (
        <View className="px-4 pb-2">
          <Callout
            tone="warning"
            title={t('tasks.driver.mapMissingCoords', { count: missingCoords })}
          />
        </View>
      ) : null}

      {pins.length === 0 ? (
        <View className="flex-1 items-center justify-center px-6">
          <Text tone="muted" className="text-center">
            {tasks.length === 0
              ? t('tasks.driver.empty')
              : t('tasks.driver.mapNoPins')}
          </Text>
        </View>
      ) : (
        <FleetMapView
          data={mapData}
          fitKey={fitKey}
          onSelect={setSelectedId}
          unavailableLabel={t('tasks.driver.mapUnavailable')}
        />
      )}

      <Sheet
        visible={Boolean(selected)}
        onClose={() => setSelectedId(null)}
        title={
          selected
            ? t('tasks.driver.mapPinTitle', { n: selected.orderNumber })
            : ''
        }
        subtitle={selected?.customerName ?? undefined}
      >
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
            if (!selected) return;
            openRoute(selected.lat, selected.lng, app);
          }}
        />
        <Text variant="caption" tone="muted" className="mt-2 text-center">
          {t('tasks.driver.mapNavigateHint')}
        </Text>
      </Sheet>
    </View>
  );
}
