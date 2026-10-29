import { Linking, View } from 'react-native';
import { MapPin, Navigation, Pencil } from 'lucide-react-native';
import { useTranslation } from '~/i18n';
import {
  buildAddressSearchLink,
  buildNavigatorAppLink,
  buildPlaceLink,
  buildRouteLink,
  hasMapCoordinates,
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
export function openRoute(lat: number, lng: number, app: NavigationApp) {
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
  addressDetails,
  locationLat,
  locationLng,
  onEditLocation,
  editDisabled,
}: {
  address?: string | null;
  addressDetails?: string | null;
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
  const hasCoords = lat != null && lng != null && hasMapCoordinates(locationLat, locationLng);
  const hasAddress = Boolean(address?.trim());
  const hasActions = hasCoords || hasAddress || onEditLocation;

  if (!hasAddress && !hasActions) return null;

  return (
    <View
      className={
        hasCoords
          ? 'gap-2.5 rounded-xl border border-border bg-muted/20 p-3'
          : 'gap-2.5 rounded-xl border border-amber-300/70 bg-amber-50/40 p-3 dark:border-amber-800/50 dark:bg-amber-950/20'
      }
    >
      {!hasCoords ? (
        <View className="self-start rounded-full border border-amber-400/40 bg-amber-500/10 px-2.5 py-0.5">
          <Text variant="caption" className="font-medium text-amber-800 dark:text-amber-300">
            {t('customers.location.missingCoords')}
          </Text>
        </View>
      ) : null}
      {hasAddress ? (
        <View className="flex-row items-start gap-2">
          <MapPin size={16} color={colors.mutedForeground} style={{ marginTop: 2 }} />
          <Text variant="body" className="flex-1 leading-snug">
            {address}
          </Text>
        </View>
      ) : null}
      {addressDetails?.trim() ? (
        <Text variant="caption" className="text-muted-foreground">
          <Text variant="caption" className="font-medium text-foreground/80">
            {t('customers.fields.addressDetails')}:{' '}
          </Text>
          {addressDetails.trim()}
        </Text>
      ) : null}
      {!hasCoords ? (
        <Text variant="caption" className="text-amber-800 dark:text-amber-300">
          {t('customers.location.missingCoordsHint')}
        </Text>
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
