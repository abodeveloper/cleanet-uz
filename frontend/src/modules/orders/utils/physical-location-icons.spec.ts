import { describe, expect, it } from 'vitest';
import { PHYSICAL_LOCATION_ICONS } from './physical-location-icons';
import type { PhysicalLocationCode } from './physical-locations';

const CODES: PhysicalLocationCode[] = [
  'intake_location',
  'drying_location',
  'packaging_rack',
  'warehouse_location',
];

describe('physical-location-icons', () => {
  it('har joy kodi uchun ikonka beradi', () => {
    expect(Object.keys(PHYSICAL_LOCATION_ICONS).sort()).toEqual(
      [...CODES].sort(),
    );
    for (const code of CODES) {
      expect(PHYSICAL_LOCATION_ICONS[code]).toBeTruthy();
    }
  });
});
