import type { Vehicle } from '../types';
import { vehicleMapState } from './vehicle-state';

/**
 * Mashinada muammo bo'lsa — NIMA bo'lgani va NIMA qilish kerakligi. Faqat
 * bazadagi faktlardan, taxminsiz; muammo yo'q — `null` (sahifada hech narsa
 * chizilmaydi). Web va mobil bitta qarordan o'qisin.
 *
 * - `powerCut`   — jimlikdan oldin tracker quvvatdan uzilgan: kimdir
 *                  o'chirgan bo'lishi mumkin (eng jiddiy, birinchi);
 * - `lostMoving` — yurib turganida signal uzildi (tunnel, internet);
 * - `lowBattery` — oxirgi signalda zaxira batareya past edi;
 * - `noSignal`   — boshqa sabab ko'rinmaydi: ko'pincha SIM'da internet yoki
 *                  balans tugagan.
 * Hali birorta signal kelmagan tracker bu yerda YO'Q — uni sahifadagi
 * ulash qadamlari tushuntiradi.
 */
export type VehicleAttention =
  | { kind: 'powerCut'; at: string }
  | { kind: 'lostMoving'; at: string }
  | { kind: 'lowBattery'; level: number }
  | { kind: 'noSignal'; since: string };

/** Quvvat uzilishi jimlikka shuncha yaqin bo'lsa — jimlik sababi deb hisoblanadi. */
const POWER_CUT_LINK_MS = 30 * 60_000;
/** Shundan past zaxira batareya — jimlik sababi bo'lishi mumkin (ekrandagi sariq chegara bilan bir xil). */
export const VEHICLE_LOW_BATTERY = 20;

export function vehicleAttention(
  v: Pick<Vehicle, 'tracker' | 'last'>,
  now: number,
): VehicleAttention | null {
  const t = v.tracker;
  if (!t || !v.last) return null;
  const state = vehicleMapState(v.last, now);
  if (state !== 'lost' && state !== 'offline') return null;
  const lastAt = new Date(v.last.recordedAt).getTime();
  if (t.powerCutAt && new Date(t.powerCutAt).getTime() >= lastAt - POWER_CUT_LINK_MS) {
    return { kind: 'powerCut', at: t.powerCutAt };
  }
  if (state === 'lost') return { kind: 'lostMoving', at: v.last.recordedAt };
  if (t.batteryLevel != null && t.batteryLevel < VEHICLE_LOW_BATTERY) {
    return { kind: 'lowBattery', level: Math.round(t.batteryLevel) };
  }
  return { kind: 'noSignal', since: t.offlineSince ?? v.last.recordedAt };
}

/** Quvvat uzilishi shuncha vaqt «yangi» — undan keyin u faqat tarixda. */
const POWER_CUT_RECENT_MS = 24 * 3600_000;

/**
 * Qurilma bo'limi ochiq turadimi — faqat unda muammo bo'lsa (oflayn, yaqinda
 * quvvat uzilgan, batareya past). `power_cut_at` tozalanmaydi, shuning
 * uchun eski uzilish bo'limni abadiy ochiq ushlab turmasin.
 */
export function deviceNeedsAttention(v: Pick<Vehicle, 'tracker'>, now: number): boolean {
  const t = v.tracker;
  if (!t) return false;
  const recentCut = Boolean(t.powerCutAt) && now - new Date(t.powerCutAt!).getTime() <= POWER_CUT_RECENT_MS;
  return Boolean(t.offlineSince) || recentCut || (t.batteryLevel != null && t.batteryLevel < VEHICLE_LOW_BATTERY);
}
