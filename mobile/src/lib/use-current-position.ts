import * as Location from 'expo-location';
import { useCallback, useState } from 'react';
import { appToast } from '~/components/ui';
import { useTranslation } from '~/i18n';

export interface CurrentPosition {
  lat: number;
  lng: number;
  /** Teskari geokodlash bergan manzil — topilmasa `undefined`. */
  address?: string;
}

/**
 * Qurilma joylashuvi — ruxsat, koordinata va manzil bir joyda.
 *
 * Web'da bu leaflet xaritasi bilan qilinadi (`CustomerLocationPicker`);
 * telefonda esa GPS aniqroq va tezroq, shuning uchun mobil ekvivalenti shu.
 */
export function useCurrentPosition() {
  const { t } = useTranslation();
  const [locating, setLocating] = useState(false);

  const locate = useCallback(async (): Promise<CurrentPosition | null> => {
    setLocating(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        appToast.warning(t('customers.location.geolocationDenied'));
        return null;
      }

      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const { latitude, longitude } = position.coords;

      // Manzil bonus: kelmasa ham koordinata yetarli, shuning uchun xato bermaydi.
      let address: string | undefined;
      try {
        const [geo] = await Location.reverseGeocodeAsync({ latitude, longitude });
        const parts = [geo?.street, geo?.streetNumber, geo?.district, geo?.city]
          .filter(Boolean)
          .join(', ');
        address = parts || undefined;
      } catch {
        address = undefined;
      }

      return { lat: latitude, lng: longitude, address };
    } catch {
      appToast.warning(t('customers.location.geolocationUnavailable'));
      return null;
    } finally {
      setLocating(false);
    }
  }, [t]);

  return { locating, locate };
}
