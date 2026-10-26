import { hasMapCoordinates } from '@/lib/map-utils';

/**
 * Haydovchi mijoz eshigida amal (mashinaga olish / to‘lov-topshirish)
 * qilishdan oldin pin kerak — matn manzil yetmaydi.
 */
export function needsCustomerMapPin(
  locationLat?: string | number | null,
  locationLng?: string | number | null,
): boolean {
  return !hasMapCoordinates(locationLat, locationLng);
}
