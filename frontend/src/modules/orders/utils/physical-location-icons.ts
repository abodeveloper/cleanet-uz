import { Archive, MapPin, Sun, Warehouse, type LucideIcon } from 'lucide-react';
import type { PhysicalLocationCode } from './physical-locations';

/**
 * Jismoniy joy maydonlari — yagona ikonka manbasi.
 * Vazifa kartasi, sozlamalar, buyum tafsiloti va h.k. shu yerdan o‘qiydi.
 */
export const PHYSICAL_LOCATION_ICONS: Record<PhysicalLocationCode, LucideIcon> =
  {
    intake_location: MapPin,
    drying_location: Sun,
    packaging_rack: Archive,
    warehouse_location: Warehouse,
  };

export function physicalLocationIcon(
  code: PhysicalLocationCode,
): LucideIcon {
  return PHYSICAL_LOCATION_ICONS[code];
}
