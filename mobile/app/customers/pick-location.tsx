import { useRouter } from 'expo-router';
import { Crosshair, LocateFixed, MapPin, Trash2 } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import {
  Button,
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
  formatGeocodeHit,
  getDefaultMapCenter,
  reverseGeocode,
  searchAddresses,
  type GeocodeResult,
} from '~/lib/geocode';
import { useDebouncedValue } from '~/lib/use-debounced-value';
import { useCurrentPosition } from '~/lib/use-current-position';
import { useThemeColors } from '~/theme/ThemeProvider';
import { useLocationPickerStore } from '~/stores/location-picker-store';

const MIN_QUERY = 3;

/**
 * Mijoz joylashuvini xaritadan belgilash — web `CustomerLocationPicker` ning
 * mobil varianti. Manzil yozilganda jonli takliflar chiqadi.
 */
export default function PickLocationScreen() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const router = useRouter();
  const mapRef = useRef<LeafletMapHandle>(null);

  const address = useLocationPickerStore((state) => state.address);
  const initial = useLocationPickerStore((state) => state.initial);
  const onPick = useLocationPickerStore((state) => state.onPick);
  const clear = useLocationPickerStore((state) => state.clear);

  const [query, setQuery] = useState(address);
  const [picked, setPicked] = useState(initial);
  const [resolved, setResolved] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<GeocodeResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [lockedQuery, setLockedQuery] = useState<string | null>(null);
  const { locating, locate } = useCurrentPosition();
  const [center] = useState<[number, number]>(() =>
    initial ? [initial.lat, initial.lng] : getDefaultMapCenter(),
  );

  const debouncedQuery = useDebouncedValue(query.trim(), 450);
  const seqRef = useRef(0);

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

  useEffect(() => {
    if (
      debouncedQuery.length < MIN_QUERY ||
      (lockedQuery != null && debouncedQuery === lockedQuery)
    ) {
      setSuggestions([]);
      setSearching(false);
      return;
    }

    const seq = ++seqRef.current;
    setSearching(true);
    void searchAddresses(debouncedQuery)
      .then((results) => {
        if (seq !== seqRef.current) return;
        setSuggestions(results);
      })
      .catch(() => {
        if (seq !== seqRef.current) return;
        setSuggestions([]);
      })
      .finally(() => {
        if (seq === seqRef.current) setSearching(false);
      });
  }, [debouncedQuery, lockedQuery]);

  const useMyLocation = async () => {
    const position = await locate();
    if (!position) return;
    setPicked({ lat: position.lat, lng: position.lng });
    mapRef.current?.setPoint(position.lat, position.lng);
  };

  const applySuggestion = (hit: GeocodeResult) => {
    const label = formatGeocodeHit(hit.displayName);
    setLockedQuery(label.shortAddress.trim());
    setQuery(label.shortAddress);
    setSuggestions([]);
    setPicked({ lat: hit.lat, lng: hit.lng });
    setResolved(label.shortAddress);
    mapRef.current?.setPoint(hit.lat, hit.lng);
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
        <View className="px-4 pb-2 pt-3">
          <TextField
            value={query}
            onChangeText={(text) => {
              setQuery(text);
              if (lockedQuery && text.trim() !== lockedQuery) {
                setLockedQuery(null);
              }
            }}
            placeholder={t('customers.fields.addressPlaceholder')}
            returnKeyType="done"
          />
          {searching ? (
            <View className="mt-2 flex-row items-center gap-2">
              <ActivityIndicator size="small" color={colors.mutedForeground} />
              <Text variant="caption" tone="muted">
                {t('common.loading')}
              </Text>
            </View>
          ) : null}
        </View>

        {suggestions.length > 0 ? (
          <View className="mx-4 mb-2 max-h-52 overflow-hidden rounded-2xl border border-divider bg-card shadow-sm">
            <ScrollView keyboardShouldPersistTaps="handled" className="max-h-48">
              {suggestions.map((hit) => {
                const parts = formatGeocodeHit(hit.displayName);
                return (
                  <Pressable
                    key={`${hit.lat},${hit.lng},${hit.displayName}`}
                    className="flex-row items-start gap-3 border-b border-divider px-3.5 py-3 active:bg-muted"
                    onPress={() => applySuggestion(hit)}
                  >
                    <View className="mt-0.5 size-8 items-center justify-center rounded-full bg-muted">
                      <MapPin size={16} color={colors.mutedForeground} />
                    </View>
                    <View className="min-w-0 flex-1">
                      <Text variant="body" className="font-medium" numberOfLines={1}>
                        {parts.primary}
                      </Text>
                      {parts.secondary ? (
                        <Text variant="caption" tone="muted" className="mt-0.5" numberOfLines={1}>
                          {parts.secondary}
                        </Text>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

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
                    setSuggestions([]);
                    setResolved(null);
                    setLockedQuery(null);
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
