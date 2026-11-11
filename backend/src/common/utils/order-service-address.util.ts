import { hasCustomerMapPin } from './customer-map-pin.util';

/**
 * Buyurtma manzili — mijoz kartasidagi asosiy manzildan ALOHIDA.
 * Bir mijoz uy/ish/dachaga alohida buyurtma berishi mumkin; har safar
 * kartani o‘zgartirish boshqa buyurtmalarni chalkashtiradi.
 *
 * `service_*` bo‘sh → mijoz kartasi (eski xatti-harakat).
 * To‘ldirilgan → shu buyurtma uchun amaldagi manzil.
 */

export type OrderServiceAddressFields = {
  serviceAddress: string | null;
  serviceAddressDetails: string | null;
  serviceLocationLat: string | null;
  serviceLocationLng: string | null;
  servicePinSource?: string | null;
  servicePinUnverifiedById?: string | null;
};

export type ServiceAddressCustomerSnapshot = {
  address: string | null;
  addressDetails?: string | null;
  locationLat: string | null;
  locationLng: string | null;
  locationSource?: string | null;
  locationUnverifiedById?: string | null;
};

export type ServiceAddressPatch = {
  address?: string;
  addressDetails?: string;
  locationLat?: number;
  locationLng?: number;
  locationSource?: string | null;
};

export type ResolvedServiceLocation = {
  address: string | null;
  addressDetails: string | null;
  locationLat: string | null;
  locationLng: string | null;
  /** Nuqta manbasi (`pin-source.util.ts`) — nuqta qayerdan olinsa o'shaniki. */
  pinSource: string | null;
  /** Maydon xodimi qo'ygan, hali tasdiqlanmagan. */
  pinUnverified: boolean;
  /** Buyurtmada o‘z manzili bor — haydovchi pinini shu yerga yozish. */
  isOverride: boolean;
};

export function hasOrderServiceAddress(
  order: Partial<OrderServiceAddressFields> | null | undefined,
): boolean {
  if (!order) return false;
  if (hasCustomerMapPin(order.serviceLocationLat, order.serviceLocationLng)) {
    return true;
  }
  return Boolean(order.serviceAddress?.trim());
}

export function resolveOrderServiceLocation(
  order: Partial<OrderServiceAddressFields> | null | undefined,
  customer: ServiceAddressCustomerSnapshot | null | undefined,
): ResolvedServiceLocation {
  if (hasOrderServiceAddress(order)) {
    // Matn manzil bor, pin yo‘q — mijoz kartasidagi pinni ko‘rsat
    // (haydovchi pinni kartaga yozgan bo‘lsa, karta «koordinatasiz»
    // deb qolib ketmasin). Saqlash yo‘li baribir buyurtma (`isOverride`).
    const orderHasPin = hasCustomerMapPin(
      order?.serviceLocationLat,
      order?.serviceLocationLng,
    );
    return {
      address:
        order?.serviceAddress?.trim() || customer?.address?.trim() || null,
      addressDetails:
        order?.serviceAddressDetails?.trim() ||
        customer?.addressDetails?.trim() ||
        null,
      locationLat: orderHasPin
        ? (order?.serviceLocationLat ?? null)
        : (customer?.locationLat ?? null),
      locationLng: orderHasPin
        ? (order?.serviceLocationLng ?? null)
        : (customer?.locationLng ?? null),
      pinSource: orderHasPin
        ? (order?.servicePinSource ?? null)
        : (customer?.locationSource ?? null),
      pinUnverified: orderHasPin
        ? order?.servicePinUnverifiedById != null
        : customer?.locationUnverifiedById != null,
      isOverride: true,
    };
  }
  return {
    address: customer?.address ?? null,
    addressDetails: customer?.addressDetails ?? null,
    locationLat: customer?.locationLat ?? null,
    locationLng: customer?.locationLng ?? null,
    pinSource: customer?.locationSource ?? null,
    pinUnverified: customer?.locationUnverifiedById != null,
    isOverride: false,
  };
}

/**
 * Mavjud mijozda manzil o‘zgarsa — kartani buzmasdan buyurtmaga yozilsinmi?
 * Birinchi marta to‘ldirish / faqat orientir — kartaga.
 */
export function shouldStoreAsOrderServiceAddress(
  customer: ServiceAddressCustomerSnapshot,
  patch: ServiceAddressPatch,
): boolean {
  const hasProfile =
    hasCustomerMapPin(customer.locationLat, customer.locationLng) ||
    Boolean(customer.address?.trim());
  if (!hasProfile) return false;

  const onlyDetails =
    patch.addressDetails !== undefined &&
    patch.address === undefined &&
    patch.locationLat === undefined &&
    patch.locationLng === undefined;
  if (onlyDetails) return false;

  return true;
}

/** Yamoq + profil → buyurtmaga yoziladigan to‘liq snapshot. */
export function buildOrderServiceAddressSnapshot(
  customer: ServiceAddressCustomerSnapshot,
  patch: ServiceAddressPatch,
): OrderServiceAddressFields {
  const address =
    patch.address !== undefined
      ? patch.address.trim() || null
      : customer.address;
  const addressDetails =
    patch.addressDetails !== undefined
      ? patch.addressDetails.trim() || null
      : (customer.addressDetails ?? null);
  const lat =
    patch.locationLat !== undefined
      ? patch.locationLat.toString()
      : customer.locationLat;
  const lng =
    patch.locationLng !== undefined
      ? patch.locationLng.toString()
      : customer.locationLng;
  // Yangi nuqta — so'rovdagi manba; kartadan nusxalangani — kartaniki
  // (taxminiy nuqta buyurtmaga ko'chib «aniq» bo'lib qolmasin).
  const source =
    lat == null || lng == null
      ? null
      : patch.locationLat !== undefined
        ? (patch.locationSource ?? null)
        : (customer.locationSource ?? null);
  return {
    serviceAddress: address,
    serviceAddressDetails: addressDetails,
    serviceLocationLat: lat,
    serviceLocationLng: lng,
    servicePinSource: source,
  };
}
