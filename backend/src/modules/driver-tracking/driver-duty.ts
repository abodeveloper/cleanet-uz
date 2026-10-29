import type { EntityManager } from 'typeorm';
import { workDateOf } from '../../common/settings/attendance-rules';
import {
  DriverDutyDay,
  type DriverDutySource,
} from '../../entities/driver-duty-day.entity';
import { closeOpenVehicleShift } from './vehicle-shift';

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
): Promise<DriverDutyDay> {
  const workDate = workDateOf(at);
  const existing = await m.findOne(DriverDutyDay, { where: { userId, workDate } });
  if (existing) {
    // Ochiq — o'zgarishsiz; yopilgan — qayta ochiladi («Qayta boshlash»),
    // boshlangan vaqt birinchisi bo'lib qoladi.
    if (existing.endedAt) {
      existing.endedAt = null;
      existing.endSource = null;
      await m.save(existing);
    }
    return existing;
  }
  // Ikki qurilmadan bir vaqtda bosilsa — ikkinchisi unikal indeksga uriladi.
  await m
    .createQueryBuilder()
    .insert()
    .into(DriverDutyDay)
    .values({ companyId, userId, workDate, startedAt: at, startSource: source })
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
  const workDate = workDateOf(at);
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

/** Bugungi ish kuni (bo'lmasa `null`). */
export function todayDriverDuty(
  m: EntityManager,
  userId: string,
  at: Date = new Date(),
): Promise<DriverDutyDay | null> {
  return m.findOne(DriverDutyDay, { where: { userId, workDate: workDateOf(at) } });
}
