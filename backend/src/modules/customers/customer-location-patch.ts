import { pinDeclarationChanges } from '../../common/utils/pin-source.util';
/**
 * Qo‘ng‘iroq / tahrirda yuborilgan manzil yamoqini mavjud mijoz bilan
 * solishtiradi. O‘zgarish bo‘lmasa `null` — audit shovqinisiz.
 */
export type CustomerLocationSnapshot = {
  address: string | null;
  addressDetails?: string | null;
  locationLat: string | null;
  locationLng: string | null;
  locationSource?: string | null;
};

export type CustomerLocationPatch = {
  address?: string;
  addressDetails?: string;
  locationLat?: number;
  locationLng?: number;
  locationSource?: string | null;
};

/** Yamoq nuqtani KO'CHIRMAYDI — faqat mavjud nuqtani tasdiqlaydi. */
export function isPinConfirmOnly(
  current: CustomerLocationSnapshot,
  patch: CustomerLocationPatch,
): boolean {
  return (
    patch.locationLat !== undefined &&
    patch.locationLng !== undefined &&
    patch.address === undefined &&
    current.locationLat != null &&
    current.locationLng != null &&
    Number(current.locationLat) === patch.locationLat &&
    Number(current.locationLng) === patch.locationLng
  );
}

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
      if (patch.locationSource != null) next.locationSource = patch.locationSource;
    } else if (pinDeclarationChanges(current.locationSource, patch.locationSource)) {
      // Nuqta joyida, lekin operator uni «aniq» deb belgiladi yoki belgini oldi.
      next.locationLat = patch.locationLat;
      next.locationLng = patch.locationLng;
      next.locationSource = patch.locationSource;
    }
  }

  return Object.keys(next).length > 0 ? next : null;
}
