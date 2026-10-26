import type { MapLegendKind } from '@/modules/driver-tracking';

const STORE_KEY = 'cleanet-map-legend';

function keyFor(kind: MapLegendKind) {
  return `${STORE_KEY}:${kind}`;
}

/**
 * «Belgilar» ochiqmi. Park (fleet) — odatiy ochiq; logistika/haydovchi —
 * yopiq: ochiq panel xarita va pastki kartani yopib, chalkashtirardi.
 */
export function readLegendOpen(kind: MapLegendKind = 'fleet'): boolean {
  try {
    const v = localStorage.getItem(keyFor(kind));
    if (v === '0') return false;
    if (v === '1') return true;
    // Eski bitta kalit — faqat park uchun meros.
    if (kind === 'fleet') {
      const legacy = localStorage.getItem(STORE_KEY);
      if (legacy === '0') return false;
      if (legacy === '1') return true;
    }
    return kind === 'fleet';
  } catch {
    return kind === 'fleet';
  }
}

export function saveLegendOpen(open: boolean, kind: MapLegendKind = 'fleet') {
  try {
    localStorage.setItem(keyFor(kind), open ? '1' : '0');
  } catch {
    // Saqlab bo'lmasa ham panel ishlayveradi.
  }
}
