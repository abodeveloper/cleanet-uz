import type { Vehicle, VehicleEngineAction, VehicleEngineState } from '../types';
import { vehicleSpeedKmh } from './vehicle-state';

/**
 * Dvigatel oynasi uchun sof qoidalar — backenddagi `vehicle-engine-rules.ts`
 * ning OYNASI (qaror baribir serverda: bu yerdagisi faqat odamni bekorga
 * «Bloklash» bosishdan saqlaydi va sababini oldindan aytadi). Raqamlar
 * ikkala tomonda bir xil bo'lsin.
 */
export const ENGINE_STOPPED_KMH = 5;
export const ENGINE_DEVICE_MAX_KMH = 20;
export const ENGINE_FIX_MAX_AGE_MS = 5 * 60_000;
export const ENGINE_LINK_MAX_AGE_MS = 5 * 60_000;

/**
 * Server orqali (GPRS) yuborish mumkinmi:
 * - `ok` — mumkin; `moving` — mumkin, lekin ATAYLAB tasdiq bilan;
 * - `serverOff` / `offline` / `noFix` / `tooFast` — faqat SMS yo'li.
 * Yoqishda faqat ulanish muhim (`ok` | `serverOff` | `offline`).
 */
export type EngineGprsCheck = 'ok' | 'moving' | 'serverOff' | 'offline' | 'noFix' | 'tooFast';

export function engineGprsCheck(
  v: Pick<Vehicle, 'tracker' | 'last'>,
  action: VehicleEngineAction,
  gprsReady: boolean,
  now: number,
): { check: EngineGprsCheck; speedKmh: number } {
  const speedKmh = v.last ? Math.round(vehicleSpeedKmh(v.last)) : 0;
  if (!gprsReady) return { check: 'serverOff', speedKmh };
  const t = v.tracker;
  const linked =
    Boolean(t && !t.offlineSince && t.lastMessageAt) &&
    now - new Date(t!.lastMessageAt!).getTime() <= ENGINE_LINK_MAX_AGE_MS;
  if (!linked) return { check: 'offline', speedKmh };
  if (action === 'resume') return { check: 'ok', speedKmh };
  if (!v.last || now - new Date(v.last.recordedAt).getTime() > ENGINE_FIX_MAX_AGE_MS) {
    return { check: 'noFix', speedKmh };
  }
  if (speedKmh > ENGINE_DEVICE_MAX_KMH) return { check: 'tooFast', speedKmh };
  if (speedKmh >= ENGINE_STOPPED_KMH) return { check: 'moving', speedKmh };
  return { check: 'ok', speedKmh };
}

/** Mashina bloklangan yoki bloklanayotgan — «Dvigatelni yoqish» ko'rinadi. */
export function isEngineBlocked(state: VehicleEngineState | undefined | null): boolean {
  return Boolean(state && state !== 'normal');
}

/** Holat rangi: bloklangan — qizil, javob kutilayotgan / kelmagan — sariq. */
export function engineStateTone(state: VehicleEngineState): 'danger' | 'warning' | 'muted' {
  if (state === 'blocked' || state === 'blockedSms') return 'danger';
  if (state === 'normal') return 'muted';
  return 'warning';
}

/** ST-901 SMS buyrug'i: `940` + parol (bloklash), `941` + parol (yoqish). */
export function engineSmsCommand(action: VehicleEngineAction, password = '0000'): string {
  return `${action === 'stop' ? '940' : '941'}${password}`;
}
