import { Linking, View } from 'react-native';
import { MapPin, Navigation, Pencil } from 'lucide-react-native';
import { useTranslation } from '~/i18n';
import {
  buildAddressSearchLink,
  buildNavigatorAppLink,
  buildPlaceLink,
  buildRouteLink,
  parseMapCoordinate,
  type NavigationApp,
} from '~/lib/geocode';
import { useNavigationApp } from '@/modules/companies';
import { Button, Text } from '~/components/ui';
import { useThemeColors } from '~/theme/ThemeProvider';

/**
 * Yandex tanlangan bo'lsa avval Navigator ILOVASINING o'zi. O'rnatilmagan
 * bo'lsa `openURL` rad etiladi va Yandex Xaritalar (veb havola — ilova
 * bo'lsa o'sha ochiladi) beriladi. `canOpenURL` ATAYLAB yo'q: iOS'da u
 * `LSApplicationQueriesSchemes` ro'yxatisiz doim `false` qaytaradi.
 */
function openRoute(lat: number, lng: number, app: NavigationApp) {
  const web = buildRouteLink(lat, lng, app);
  const native = buildNavigatorAppLink(lat, lng, app);
  if (!native) {
    void Linking.openURL(web);
    return;
  }
  Linking.openURL(native).catch(() => void Linking.openURL(web));
}

/** Manzil matni va navigatsiya/xarita/tahrir tugmalari — bitta blokda. */
export function CustomerLocationBlock({
  address,
  locationLat,
  locationLng,
  onEditLocation,
  editDisabled,
}: {
  address?: string | null;
  locationLat?: string | number | null;
  locationLng?: string | number | null;
  onEditLocation?: () => void;
  editDisabled?: boolean;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const app = useNavigationApp();
  const lat = parseMapCoordinate(locationLat);
  const lng = parseMapCoordinate(locationLng);
  const hasCoords = lat != null && lng != null;
  const hasAddress = Boolean(address?.trim());
  const hasActions = hasCoords || hasAddress || onEditLocation;

  if (!hasAddress && !hasActions) return null;

  return (
    <View className="gap-2.5 rounded-xl border border-border bg-muted/20 p-3">
      {hasAddress ? (
        <View className="flex-row items-start gap-2">
          <MapPin size={16} color={colors.mutedForeground} style={{ marginTop: 2 }} />
          <Text variant="body" className="flex-1 leading-snug">
            {address}
          </Text>
        </View>
      ) : null}

      {hasActions ? (
        <View className="flex-row flex-wrap gap-2">
          {hasCoords ? (
            <Button
              label={t('customers.location.navigate')}
              icon={Navigation}
              variant="primary"
              size="sm"
              onPress={() => openRoute(lat, lng, app)}
            />
          ) : null}
          {hasCoords || hasAddress ? (
            <Button
              label={t('customers.location.openInMaps')}
              variant="outline"
              size="sm"
              onPress={() =>
                void Linking.openURL(
                  hasCoords
                    ? buildPlaceLink(lat, lng, app)
                    : buildAddressSearchLink(address!, app),
                )
              }
            />
          ) : null}
          {onEditLocation ? (
            <Button
              label={t('customers.location.edit')}
              icon={Pencil}
              variant="outline"
              size="sm"
              disabled={editDisabled}
              onPress={onEditLocation}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
