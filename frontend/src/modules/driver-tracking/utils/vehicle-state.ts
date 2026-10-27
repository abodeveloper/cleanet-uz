import type { VehicleLastPoint } from '../types';

/**
 * Mashina (GPS tracker) xaritada QANDAY holatda — bitta qaror (web va mobil).
 *
 * Tracker telefon emas: u 24 soat ishlaydi, lekin to'xtab turgan mashinada
 * kam yuboradi. Shuning uchun «yangi emas» ≠ «buzilgan» — taxmin qilinmaydi:
 *  - `moving`  — yuryapti (tezlik bor, joy yangi);
 *  - `lost`    — YURIB turgan edi va signal uzildi (tunnel, internet, yoki
 *                tracker uzib qo'yilgan — rahbar bilishi kerak); bir sutkadan
 *                keyin u ham `offline`;
 *  - `parked`  — to'xtab turibdi, oxirgi joy bir sutka ichida;
 *  - `offline` — bir sutkadan beri signal yo'q;
 *  - `none`    — hali birorta ham signal kelmagan (ulanmoqda); 24 soatdan
 *                oshsa diqqat (`TRACKER_CONNECT_GRACE_MS`).
 */
export type VehicleMapState = 'moving' | 'lost' | 'parked' | 'offline' | 'none';

/**
 * Mashinaning to'liq holati: trackerli bo'lsa `VehicleMapState`, aks holda
 * `noTracker` — trackersiz mashina ODDIY holat (xaritada yo'q, lekin
 * haydovchi navbati va hisobi ishlaydi), «diqqat» EMAS.
 */
export type VehicleState = VehicleMapState | 'noTracker';

/** Tracker o'rnatilganidan shuncha vaqt o'tib ham signal yo'q — ulash tugamagan, diqqat. */
export const TRACKER_CONNECT_GRACE_MS = 24 * 60 * 60 * 1000;

/**
 * Shundan sekin — to'xtab turibdi (GPS tebranishi ham 2–3 km/soat beradi).
 * Backend `VEHICLE_MOVING_KMH` (`vehicle-tracking-rules`) bilan bir xil.
 */
export const VEHICLE_MOVING_KMH = 5;
/** Yurayotgan mashinadan shuncha vaqt signal kelmasa — «uzildi». */
const MOVING_SILENCE_MS = 10 * 60 * 1000;
const OFFLINE_MS = 24 * 60 * 60 * 1000;

export function vehicleSpeedKmh(last: Pick<VehicleLastPoint, 'speed'>): number {
  return last.speed == null ? 0 : Math.round(last.speed * 3.6);
}

export function vehicleMapState(last: VehicleLastPoint | null, now: number): VehicleMapState {
  if (!last) return 'none';
  const age = now - new Date(last.recordedAt).getTime();
  // Bir sutkadan eski jimlik — oxirgi nuqtada qanday turgan bo'lmasin «signal
  // yo'q»: 41 soat oldingi «yurib turgan edi» endi yangilik emas, chalg'itadi.
  if (age > OFFLINE_MS) return 'offline';
  const moving = vehicleSpeedKmh(last) >= VEHICLE_MOVING_KMH;
  if (moving) return age <= MOVING_SILENCE_MS ? 'moving' : 'lost';
  return 'parked';
}

/**
 * SinoTrack (ST-901 va o'xshashlar) SMS buyruqlari. `0000` — zavod paroli.
 * Buyruq tracker ichidagi SIM raqamiga oddiy SMS bilan yuboriladi.
 */
export function sinoTrackCommands(host: string, port: number) {
  return {
    server: `8040000 ${host} ${port}`,
    apn: '8030000 APN',
    check: 'RCONF',
  };
}
