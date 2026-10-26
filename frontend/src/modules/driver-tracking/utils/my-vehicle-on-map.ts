import type { MyVehicleState, Vehicle } from '../types';

/**
 * `/vehicles/mine` dagi joriy mashinani FleetMap `Vehicle` ko‘rinishiga.
 * `last` bo‘lmasa (eski server yoki tracker jim) — `null` (pin chiqmaydi).
 */
export function vehicleFromMine(
  current: MyVehicleState['current'],
): Vehicle | null {
  if (!current?.last) return null;
  return {
    id: current.vehicleId,
    name: current.name,
    plateNumber: current.plateNumber,
    archivedAt: null,
    tracker: current.hasTracker
      ? {
          uniqueId: 'mine',
          simPhone: null,
          installedAt: current.since,
          lastMessageAt: current.last.recordedAt,
          offlineSince: null,
          powerCutAt: null,
          batteryLevel: null,
        }
      : null,
    driver: null,
    last: current.last,
    phoneFallback: null,
  };
}
