import { IsNull, type EntityManager } from 'typeorm';
import { User } from '../../entities/user.entity';
import { VehicleAssignment } from '../../entities/vehicle-assignment.entity';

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
): Promise<boolean> {
  const res = await m.update(
    VehicleAssignment,
    { companyId, driverId, endedAt: IsNull() },
    { endedAt: at, endedById: actorId },
  );
  if (!res.affected) return false;
  await m.update(User, { id: driverId, companyId }, { vehicleAnsweredOn: null });
  return true;
}
