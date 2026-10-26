/**
 * Qo‘ng‘iroq / tahrirda yuborilgan manzil yamoqini mavjud mijoz bilan
 * solishtiradi. O‘zgarish bo‘lmasa `null` — audit shovqinisiz.
 */
export type CustomerLocationSnapshot = {
  address: string | null;
  addressDetails?: string | null;
  locationLat: string | null;
  locationLng: string | null;
};

export type CustomerLocationPatch = {
  address?: string;
  addressDetails?: string;
  locationLat?: number;
  locationLng?: number;
};

export function resolveCustomerLocationUpdate(
  current: CustomerLocationSnapshot,
  patch: CustomerLocationPatch,
): CustomerLocationPatch | null {
  const next: CustomerLocationPatch = {};

  if (patch.address !== undefined) {
    const address = patch.address.trim() || undefined;
    const normalized = address ?? null;
    if (normalized !== (current.address ?? null)) {
      next.address = address ?? '';
    }
  }

  if (patch.addressDetails !== undefined) {
    const details = patch.addressDetails.trim() || undefined;
    const normalized = details ?? null;
    if (normalized !== (current.addressDetails ?? null)) {
      next.addressDetails = details ?? '';
    }
  }

  if (patch.locationLat !== undefined && patch.locationLng !== undefined) {
    const curLat =
      current.locationLat != null ? Number(current.locationLat) : null;
    const curLng =
      current.locationLng != null ? Number(current.locationLng) : null;
    // Decimal ustundan kelgan «41.300000» va JS 41.3 bir xil deb hisoblansin.
    if (curLat !== patch.locationLat || curLng !== patch.locationLng) {
      next.locationLat = patch.locationLat;
      next.locationLng = patch.locationLng;
    }
  }

  return Object.keys(next).length > 0 ? next : null;
}
