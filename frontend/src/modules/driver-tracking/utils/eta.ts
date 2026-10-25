import type { RouteLeg } from '../types';
import { vehicleDurationText } from './vehicle-status';

type T = (key: string, params?: Record<string, string | number>) => string;

/**
 * «3,9 km · 7 daqiqa» — yo'l bo'ylab; xizmat javob bermagan bo'lsa «≈»
 * bilan (to'g'ri chiziq taxmini). Web va mobil bir xil o'qiydi.
 */
export function etaText(t: T, leg: RouteLeg): string {
  return t(leg.approx ? 'driverTracking.etaApprox' : 'driverTracking.eta', {
    km: String(leg.km).replace('.', ','),
    time: vehicleDurationText(t, leg.minutes),
  });
}
