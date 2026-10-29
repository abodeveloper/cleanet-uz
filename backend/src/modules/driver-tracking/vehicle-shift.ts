import { endTripForDay } from '../orders/trip-state.query';
import { IsNull, type EntityManager } from 'typeorm';
import { User } from '../../entities/user.entity';
import { VehicleAssignment } from '../../entities/vehicle-assignment.entity';
import { closesAtDayEnd } from './vehicle-assignment-rules';

/** Haydovchi o'zi topshirgan joy — navbat qatoriga yoziladi. */
export interface ShiftEnd {
  endSource: 'tracker' | 'phone' | 'none';
  endLat: number | null;
  endLng: number | null;
  endAwayM: number | null;
}

/**
 * Haydovchining OCHIQ mashina navbatini yopadi — «Mashinani topshirdim»
 * va davomatdagi «Ishdan ketdim» bitta qoidadan o'tadi.
 *
 * Nest servisi emas, oddiy funksiya: davomat moduli `DriverTrackingModule`
 * ni import qila olmaydi (Orders → Attendance, DriverTracking → Orders —
 * aylana bo'lardi), lekin navbat ikki joyda ikki xil yopilmasin.
 *
 * Bugungi «qaysi mashinadasiz?» javobi ham tozalanadi: odam o'sha kuni
 * qaytib kelib ish boshlasa, savol yana chiqsin — aks holda u mashinasiz
 * yurib, km hech kimga yozilmasdi. Yopilgan navbat bo'lsa `true`.
 */
export async function closeOpenVehicleShift(
  m: EntityManager,
  companyId: string,
  driverId: string,
  at: Date,
  actorId: string,
  /**
   * `dayEnd` — «Ishdan ketdim»: «kechasi haydovchida qoladi» mashina YOPILMAYDI
   * (haydovchi uni uyiga olib ketadi, ertalab o'sha yerdan boshlaydi).
   * «Topshirish» (`explicit`) — har doim yopiladi: odam o'zi topshiryapti.
   */
  mode: 'explicit' | 'dayEnd' = 'explicit',
  /** «Topshirish» da — topshirish joyi (iz, `ShiftEnd`). */
  end: ShiftEnd | null = null,
): Promise<boolean> {
  // Ishni tugatdi («Ishdan ketdim» / «Topshirish») — safar ham yopiladi va
  // bugun qayta tiklanmaydi. «Kechasi haydovchida qoladi» mashinada ham:
  // mashina uyda, lekin ish kuni tugagan.
  await endTripForDay(m, companyId, driverId, mode === 'dayEnd' ? 'checkout' : 'released');
  if (mode === 'dayEnd') {
    const open = await m.findOne(VehicleAssignment, {
      where: { companyId, driverId, endedAt: IsNull() },
      relations: { vehicle: true },
    });
    if (open?.vehicle && !closesAtDayEnd(open.vehicle)) return false;
  }
  const res = await m.update(
    VehicleAssignment,
    { companyId, driverId, endedAt: IsNull() },
    { endedAt: at, endedById: actorId, ...(end ?? {}) },
  );
  if (!res.affected) return false;
  await m.update(User, { id: driverId, companyId }, { vehicleAnsweredOn: null });
  return true;
}
