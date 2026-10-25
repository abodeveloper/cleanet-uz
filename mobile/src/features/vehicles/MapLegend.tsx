import { View } from 'react-native';
import {
  MAP_LEGEND_MARKS,
  MAP_LEGEND_ROUTE,
  MAP_LEGEND_VEHICLE,
  ROUTE_BAND_COLOR,
  type MapLegendKey,
} from '@/modules/driver-tracking';
import { Text } from '~/components/ui';
import { useTranslation } from '~/i18n';

/** Mashina rangi — `VEHICLE_COLOR` (web `VEHICLE_BG`) bilan bir xil. */
const VEHICLE_DOT: Partial<Record<MapLegendKey, string>> = {
  moving: '#16a34a',
  parked: '#64748b',
  attention: '#f59e0b',
  connecting: '#0ea5e9',
};

/** Belgining kichik nusxasi — xaritadagi (`FleetMapView`) bilan bir xil. */
function Swatch({ k }: { k: MapLegendKey }) {
  const dot = VEHICLE_DOT[k];
  if (dot) {
    return <View className="size-3.5 rounded-full border-2 border-white" style={{ backgroundColor: dot }} />;
  }
  if (k === 'route' || k === 'routeSlow' || k === 'routeFast') {
    const band = k === 'route' ? 'normal' : k === 'routeSlow' ? 'slow' : 'fast';
    return (
      <View
        className="h-[7px] w-5 rounded-full border-2 border-white"
        style={{ backgroundColor: ROUTE_BAND_COLOR[band] }}
      />
    );
  }
  if (k === 'start' || k === 'end') {
    return (
      <View
        className="size-[18px] items-center justify-center rounded-full border-2 border-white"
        style={{ backgroundColor: k === 'start' ? '#10b981' : '#1e293b' }}
      >
        <Text style={{ fontSize: 9, fontWeight: '700', color: '#fff' }}>{k === 'start' ? 'A' : 'B'}</Text>
      </View>
    );
  }
  if (k === 'stop' || k === 'stopEngine') {
    const c = k === 'stop' ? '#64748b' : '#f59e0b';
    return (
      <View
        className="size-[18px] items-center justify-center rounded-full border-2 bg-white"
        style={{ borderColor: c }}
      >
        <Text style={{ fontSize: 9, fontWeight: '700', color: c }}>P</Text>
      </View>
    );
  }
  if (k === 'event') {
    return (
      <View
        className="size-5 items-center justify-center rounded-full border-2 border-white"
        style={{ backgroundColor: '#f59e0b' }}
      >
        <Text style={{ fontSize: 10, fontWeight: '700', color: '#fff' }}>!</Text>
      </View>
    );
  }
  if (k === 'zone') {
    return (
      <View
        className="size-[18px] rounded-full border-2 border-dashed"
        style={{ borderColor: '#6366f1', backgroundColor: 'rgba(99,102,241,0.1)' }}
      />
    );
  }
  return <View className="size-4 rounded-md border-2 border-white" style={{ backgroundColor: '#e11d48' }} />;
}

/**
 * Aniq qatorlar — telefonda o'ralib ketadigan oqim emas. Qisqa yorliqlar
 * juft, uzunlari yolg'iz.
 */
const VEHICLE_ROWS: MapLegendKey[][] = [
  ['moving', 'parked'],
  ['attention', 'connecting'],
];
const ROUTE_ROWS: MapLegendKey[][] = [['route'], ['routeSlow', 'routeFast']];
const MARK_ROWS: MapLegendKey[][] = [['start', 'end'], ['stop'], ['stopEngine', 'workshop'], ['event', 'zone']];
// Qatorlarga qo'shilmagan yangi belgi tushib qolmasin — oxiriga yolg'iz qator bo'lib qo'shiladi.
const covered = new Set([...VEHICLE_ROWS, ...ROUTE_ROWS, ...MARK_ROWS].flat());
for (const k of [...MAP_LEGEND_VEHICLE, ...MAP_LEGEND_ROUTE, ...MAP_LEGEND_MARKS]) {
  if (!covered.has(k)) MARK_ROWS.push([k]);
}

function Row({ keys }: { keys: MapLegendKey[] }) {
  return (
    <View className="flex-row gap-3">
      {keys.map((k) => (
        <View key={k} className="flex-1">
          <Item k={k} />
        </View>
      ))}
    </View>
  );
}

function Item({ k }: { k: MapLegendKey }) {
  const { t } = useTranslation();
  return (
    <View className="flex-row items-center gap-2">
      <View className="w-5 items-center">
        <Swatch k={k} />
      </View>
      <Text variant="caption" tone="muted" className="flex-shrink">
        {t(`vehicles.mapLegend.${k}`)}
      </Text>
    </View>
  );
}

/**
 * Xarita belgilari izohi — web «Belgilar» paneli bilan bir xil, DOIM to'liq
 * (ma'lumotnoma xaritaga qarab o'zgarmaydi). Telefonda xarita kichik,
 * shuning uchun izoh xarita USTIDA emas, uning ostida.
 */
export function MapLegend() {
  const { t } = useTranslation();
  return (
    <View className="gap-2 px-1">
      <Text variant="caption" tone="muted">
        {t('vehicles.mapLegend.vehicle')}
      </Text>
      {VEHICLE_ROWS.map((row) => (
        <Row key={row.join()} keys={row} />
      ))}
      <Text variant="caption" tone="muted" className="mt-1">
        {t('vehicles.mapLegend.routeTitle')}
      </Text>
      {ROUTE_ROWS.map((row) => (
        <Row key={row.join()} keys={row} />
      ))}
      <View className="h-1" />
      {MARK_ROWS.map((row) => (
        <Row key={row.join()} keys={row} />
      ))}
    </View>
  );
}
