import type { VehicleState } from '@/modules/driver-tracking';

/**
 * Mashina holati rangi — web `VEHICLE_BG` bilan bir xil ma'no: yuryapti
 * yashil, turibdi ko'k, uzilgan sariq, signalsiz kulrang.
 */
export const VEHICLE_COLOR: Record<VehicleState, string> = {
  moving: '#16a34a',
  parked: '#2563eb',
  lost: '#d97706',
  offline: '#64748b',
  none: '#94a3b8',
  noTracker: '#94a3b8',
};

/** `ListRow` ikonka ohangi — xuddi shu holatdan. */
export const VEHICLE_TONE = {
  moving: 'success',
  parked: 'info',
  lost: 'warning',
  offline: 'muted',
  none: 'muted',
  noTracker: 'muted',
} as const satisfies Record<VehicleState, string>;
