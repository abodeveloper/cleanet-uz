import { useRouter } from 'expo-router';
import { Crosshair, LocateFixed, Search, Trash2 } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import {
  Button,
  IconButton,
  ScreenHeader,
  Text,
  TextField,
  appToast,
} from '~/components/ui';
import {
  LeafletMapView,
  type LeafletMapHandle,
} from '~/features/customers/LeafletMapView';
import { useTranslation } from '~/i18n';
import {
  formatCoordinates,
  geocodeAddress,
  getDefaultMapCenter,
  reverseGeocode,
} from '~/lib/geocode';
import { useCurrentPosition } from '~/lib/use-current-position';
import { useLocationPickerStore } from '~/stores/location-picker-store';

/**
 * Mijoz joylashuvini xaritadan belgilash — web `CustomerLocationPicker` ning
 * mobil varianti.
 *
 * Varaq emas, TO'LIQ EKRAN: xaritaga joy kerak, varaq ichida esa sudrash
 * jesti xarita bilan urishib qolardi.
 */
export default function PickLocationScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const mapRef = useRef<LeafletMapHandle>(null);

  const address = useLocationPickerStore((state) => state.address);
  const initial = useLocationPickerStore((state) => state.initial);
  const onPick = useLocationPickerStore((state) => state.onPick);
  const clear = useLocationPickerStore((state) => state.clear);

  const [query, setQuery] = useState(address);
  const [searching, setSearching] = useState(false);
  const [picked, setPicked] = useState(initial);
  /** Nuqta qaysi manzilga tushgani — tanlov to'g'riligini shu tasdiqlaydi. */
  const [resolved, setResolved] = useState<string | null>(null);
  const { locating, locate } = useCurrentPosition();
  const [center] = useState<[number, number]>(() =>
    initial ? [initial.lat, initial.lng] : getDefaultMapCenter(),
  );

  /*
   * Teskari geokodlash kechiktiriladi: markerni sudrash o'nlab nuqta beradi,
   * Nominatim esa sekundiga bitta so'rovga ruxsat etadi.
   */
  useEffect(() => {
    if (!picked) {
      setResolved(null);
      return;
    }
    let alive = true;
    const timer = setTimeout(() => {
      reverseGeocode(picked.lat, picked.lng)
        .then((found) => {
          if (alive) setResolved(found?.displayName ?? null);
        })
        .catch(() => {
          if (alive) setResolved(null);
        });
    }, 900);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [picked]);

  const useMyLocation = async () => {
    const position = await locate();
    if (!position) return;
    setPicked({ lat: position.lat, lng: position.lng });
    mapRef.current?.setPoint(position.lat, position.lng);
  };

  const search = async () => {
    if (!query.trim()) return;
    setSearching(true);
    try {
      const found = await geocodeAddress(query.trim());
      if (!found) {
        appToast.warning(t('customers.location.notFound'));
        return;
      }
      setPicked({ lat: found.lat, lng: found.lng });
      mapRef.current?.setPoint(found.lat, found.lng);
    } catch {
      appToast.warning(t('customers.location.notFound'));
    } finally {
      setSearching(false);
    }
  };

  const confirm = () => {
    if (picked) onPick?.(picked);
    clear();
    router.back();
  };

  return (
    <>
      <ScreenHeader
        title={t('customers.location.title')}
        subtitle={t('customers.location.pickHint')}
      />

      <View className="flex-1 bg-background">
        <View className="flex-row items-end gap-2 px-4 pb-3 pt-3">
          <View className="flex-1">
            <TextField
              value={query}
              onChangeText={setQuery}
              placeholder={t('customers.location.findByAddress')}
              onSubmitEditing={() => void search()}
              returnKeyType="search"
            />
          </View>
          <IconButton
            icon={Search}
            accessibilityLabel={t('customers.location.findByAddress')}
            disabled={searching || !query.trim()}
            onPress={() => void search()}
          />
        </View>

        <View className="flex-1 overflow-hidden">
          <LeafletMapView
            ref={mapRef}
            center={center}
            picked={picked}
            onPick={setPicked}
            unavailableLabel={t('customers.location.loadError')}
          />
        </View>

        <View className="gap-2 border-t border-divider bg-card px-4 pb-6 pt-3">
          <View className="flex-row flex-wrap gap-2">
            <Button
              label={t('customers.location.currentLocation')}
              icon={LocateFixed}
              size="sm"
              variant="outline"
              loading={locating}
              disabled={locating}
              onPress={() => void useMyLocation()}
            />
            {picked ? (
              <>
                <Button
                  label={t('customers.location.centerOnPoint')}
                  icon={Crosshair}
                  size="sm"
                  variant="outline"
                  onPress={() =>
                    mapRef.current?.centerOnPoint(picked.lat, picked.lng)
                  }
                />
                <Button
                  label={t('customers.location.clear')}
                  icon={Trash2}
                  size="sm"
                  variant="ghost"
                  onPress={() => {
                    setPicked(null);
                    mapRef.current?.clearPoint();
                  }}
                />
              </>
            ) : null}
          </View>

          <Text variant="caption" tone="muted">
            {picked
              ? formatCoordinates(picked.lat, picked.lng)
              : t('customers.location.empty')}
          </Text>
          {resolved ? (
            <Text variant="caption" numberOfLines={2}>
              {t('customers.location.resolvedAddress', { address: resolved })}
            </Text>
          ) : null}
          <Button
            label={t('common.actions.confirm')}
            size="lg"
            fullWidth
            haptic="success"
            disabled={!picked}
            onPress={confirm}
          />
        </View>
      </View>
    </>
  );
}
