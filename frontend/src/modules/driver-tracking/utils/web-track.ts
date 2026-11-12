import type { TrackPointInput } from '../types';
import { distanceM } from './route-style';

/**
 * Brauzerdan joy yuborish (trackersiz korxona, mobil ilova yo'q) — sof qoidalar.
 * Qaror «yuborish kerakmi» SERVERDA (`GET /driver-tracking/me`); bu yerda
 * faqat qaysi nuqta navbatga tushadi va navbat qancha turadi.
 */

/** Navbatda ko'pi bilan shuncha nuqta (server ham bir yuborishda 200 qabul qiladi). */
export const WEB_TRACK_MAX_QUEUE = 200;

/** Brauzer bergan juda noaniq nuqta (Wi-Fi/antenna) yuborilmaydi — server ham tashlaydi. */
export const WEB_TRACK_MAX_ACCURACY_M = 1000;

/**
 * Yangi nuqta navbatga tushadimi: oxirgisidan `intervalSec` o'tgan YOKI
 * `distanceM` dan ko'p yurilgan bo'lsa (mobil ilova bilan bir xil qoida).
 */
export function shouldKeepPoint(
  prev: TrackPointInput | null,
  next: TrackPointInput,
  rule: { intervalSec: number; distanceM: number },
): boolean {
  if (next.accuracy != null && next.accuracy > WEB_TRACK_MAX_ACCURACY_M) return false;
  if (!prev) return true;
  const sec = (Date.parse(next.recordedAt) - Date.parse(prev.recordedAt)) / 1000;
  if (sec <= 0) return false;
  return sec >= rule.intervalSec || distanceM(prev, next) >= rule.distanceM;
}

/** Navbat chegarasi: internetsiz uzoq qolinsa eng ESKI nuqtalar tushib qoladi. */
export function capQueue(queue: TrackPointInput[]): TrackPointInput[] {
  return queue.length > WEB_TRACK_MAX_QUEUE ? queue.slice(-WEB_TRACK_MAX_QUEUE) : queue;
}
