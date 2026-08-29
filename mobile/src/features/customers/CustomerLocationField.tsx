import { useRouter } from 'expo-router';
import { MapPin, X } from 'lucide-react-native';
import { View } from 'react-native';
import { Button, IconButton, Text } from '~/components/ui';
import { useTranslation } from '~/i18n';
import { formatCoordinates } from '~/lib/geocode';
import { useLocationPickerStore } from '~/stores/location-picker-store';
import { useThemeColors } from '~/theme/ThemeProvider';

/**
 * Mijoz joylashuvi — bitta tugma, xarita alohida ekranda ochiladi.
 *
 * Operator koordinata YOZMAYDI: u telefonda gaplashib turibdi va «Lat/Lng»
 * maydonlari unga hech narsa bermaydi. Nuqta xaritada qo'yiladi yoki manzil
 * bo'yicha qidiriladi — ikkalasi ham xarita ekranida.
 */
export function CustomerLocationField({
  address,
  lat,
  lng,
  onChange,
}: {
  /** Formadagi manzil — xarita ekranidagi qidiruvning boshlang'ich qiymati. */
  address: string;
  lat?: number;
  lng?: number;
  onChange: (coords: { lat?: number; lng?: number }) => void;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const colors = useThemeColors();
  const request = useLocationPickerStore((state) => state.request);

  const hasCoords = lat != null && lng != null;

  const openMap = () => {
    request({
      address,
      initial: hasCoords ? { lat, lng } : null,
      onPick: (coords) => onChange(coords),
    });
    router.push('/customers/pick-location');
  };

  return (
    <View className="gap-1.5">
      <Text variant="label" tone="muted">
        {t('customers.location.title')}
      </Text>

      {hasCoords ? (
        <View className="flex-row items-center gap-2">
          <View className="min-w-0 flex-1 flex-row items-center gap-2 rounded-xl border border-border bg-muted px-3 py-2.5">
            <MapPin size={16} color={colors.success} />
            <Text variant="body" numberOfLines={1} className="flex-1">
              {formatCoordinates(lat, lng, 5)}
            </Text>
          </View>
          <Button
            label={t('common.actions.edit')}
            variant="outline"
            onPress={openMap}
          />
          <IconButton
            icon={X}
            accessibilityLabel={t('customers.location.clear')}
            onPress={() => onChange({ lat: undefined, lng: undefined })}
          />
        </View>
      ) : (
        <Button
          label={t('customers.location.pickOnMap')}
          icon={MapPin}
          variant="outline"
          fullWidth
          onPress={openMap}
        />
      )}
    </View>
  );
}
