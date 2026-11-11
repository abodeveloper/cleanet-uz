import type { EntityManager } from 'typeorm';
import { workDateOf } from '../../common/settings/attendance-rules';
import { ROUTE_DAY_START_MINUTES } from '../../common/utils/time-window.util';
import {
  DriverDutyDay,
  type DriverDutySource,
} from '../../entities/driver-duty-day.entity';
import { closeOpenVehicleShift } from './vehicle-shift';

/**
 * Ish kuni sanasi reys kuni bilan BIR XIL (04:00 da almashadi): 00:00 da
 * almashsa, kechasi 02:00 dagi ishda haydovchining ish kuni «tugagan»
 * bo'lib, kartadagi tugmalar yo'qolardi.
 */
export function dutyDateOf(at: Date): string {
  return workDateOf(new Date(at.getTime() - ROUTE_DAY_START_MINUTES * 60_000));
}

/**
 * Haydovchining ish kuni — ochish va yopish BITTA joyda: haydovchining
 * «Ishni boshlash / tugatish» tugmasi ham, davomatdagi «Ishga keldim /
 * Ishdan ketdim» ham shu funksiyalardan o'tadi.
 *
 * Nest servisi emas, oddiy funksiya (`closeOpenVehicleShift` bilan bir xil
 * sabab): davomat moduli bu modulni import qila olmaydi — aylana bo'lardi.
 */
export async function startDriverDuty(
  m: EntityManager,
  companyId: string,
  userId: string,
  at: Date,
  source: DriverDutySource,
  point: { lat: number; lng: number } | null = null,
): Promise<DriverDutyDay> {
  const workDate = dutyDateOf(at);
  const existing = await m.findOne(DriverDutyDay, { where: { userId, workDate } });
  if (existing) {
    // Ochiq — o'zgarishsiz; yopilgan — qayta ochiladi («Qayta boshlash»),
    // boshlangan vaqt birinchisi bo'lib qoladi.
    if (existing.endedAt) {
      existing.endedAt = null;
      existing.endSource = null;
      existing.lastOrdersAt = null;
      if (point) {
        existing.startLat = point.lat;
        existing.startLng = point.lng;
      }
      await m.save(existing);
    }
    return existing;
  }
  // Ikki qurilmadan bir vaqtda bosilsa — ikkinchisi unikal indeksga uriladi.
  await m
    .createQueryBuilder()
    .insert()
    .into(DriverDutyDay)
    .values({
      companyId,
      userId,
      workDate,
      startedAt: at,
      startSource: source,
      startLat: point?.lat ?? null,
      startLng: point?.lng ?? null,
    })
    .orIgnore()
    .execute();
  return (await m.findOne(DriverDutyDay, { where: { userId, workDate } }))!;
}

/**
 * Ish kunini yopadi. `closeShift` — tugma bosilganda: «Ishdan ketdim» bilan
 * BIR XIL oqibat (safar yopiladi, mashina navbati — «kechasi haydovchida
 * qoladi» mashinadan tashqari). Davomat chaqirganda u yopishni o'zi qiladi.
 */
export async function endDriverDuty(
  m: EntityManager,
  companyId: string,
  userId: string,
  at: Date,
  source: DriverDutySource,
  closeShift: boolean,
): Promise<DriverDutyDay | null> {
  const workDate = dutyDateOf(at);
  const row = await m.findOne(DriverDutyDay, { where: { userId, workDate } });
  if (row && !row.endedAt) {
    row.endedAt = at;
    row.endSource = source;
    await m.save(row);
  }
  if (closeShift) {
    await closeOpenVehicleShift(m, companyId, userId, at, userId, 'dayEnd');
  }
  return row;
}

/** «Oxirgi buyurtmalar» — yoqish yoki qaytarish. Ochiq ish kunida. */
export async function setDriverLastOrders(
  m: EntityManager,
  userId: string,
  at: Date,
  on: boolean,
): Promise<DriverDutyDay | null> {
  const row = await todayDriverDuty(m, userId, at);
  if (!row || row.endedAt) return null;
  row.lastOrdersAt = on ? (row.lastOrdersAt ?? at) : null;
  return m.save(row);
}

/** Bugungi ish kuni (bo'lmasa `null`). */
export function todayDriverDuty(
  m: EntityManager,
  userId: string,
  at: Date = new Date(),
): Promise<DriverDutyDay | null> {
  return m.findOne(DriverDutyDay, { where: { userId, workDate: dutyDateOf(at) } });
}
