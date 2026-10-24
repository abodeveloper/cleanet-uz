import type { VehicleState } from '@/modules/driver-tracking';

/**
 * Mashina holati rangi — web `VEHICLE_BG` bilan AYNAN bir xil: yuryapti
 * yashil, turibdi kulrang, signal uzilgan / yo'q sariq (diqqat), ulanmoqda
 * ko'k. Ilgari mobilda turgan mashina ko'k, signalsizi kulrang edi — bitta
 * «Belgilar» izohi ikki platformada ikki xil ma'no berardi.
 */
export const VEHICLE_COLOR: Record<VehicleState, string> = {
  moving: '#16a34a',
  parked: '#64748b',
  lost: '#f59e0b',
  offline: '#f59e0b',
  none: '#0ea5e9',
  noTracker: '#94a3b8',
};

/** `ListRow` ikonka ohangi — xuddi shu holatdan. */
export const VEHICLE_TONE = {
  moving: 'success',
  parked: 'muted',
  lost: 'warning',
  offline: 'warning',
  none: 'info',
  noTracker: 'muted',
} as const satisfies Record<VehicleState, string>;
