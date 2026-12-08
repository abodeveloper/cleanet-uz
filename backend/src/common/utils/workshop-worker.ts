import { ForbiddenException } from '@nestjs/common';
import { EntityManager, In, SelectQueryBuilder } from 'typeorm';
import { UserRole } from '../enums';
import type { AuthUser } from '../interfaces/auth.interface';
import { Company } from '../../entities/company.entity';
import { Service } from '../../entities/service.entity';
import { User } from '../../entities/user.entity';
import {
  roleForSide,
  visibleWashLines,
  workshopSidesOf,
  type WorkshopLaborSide,
} from './workshop-labor.util';

const WORKSHOP_ROLES = [UserRole.WASHER, UserRole.PACKAGER];
const isWorkshopRole = (role: UserRole) => WORKSHOP_ROLES.includes(role);

const loadWorker = (manager: EntityManager, user: AuthUser) =>
  manager.findOne(User, {
    where: { id: user.userId, companyId: user.companyId ?? undefined },
    select: ['id', 'role', 'workshopExtraJobs', 'washLineIds'],
  });

/**
 * Xodim shu ISHNI bajarayotgan odam sifatida: qo'shimcha ishi qadoqlash bo'lgan
 * yuvuvchi qadoqlashda QADOQLOVCHI bo'lib ishlaydi. Lavozimga qaraydigan hamma
 * tekshiruv (jamoada bormi, yetakchimi, jurnal, qaytarish jarimasi) shunda
 * o'zgarmasdan to'g'ri ishlaydi. Huquq bazadan — tokendagi lavozim eskirgan
 * bo'lishi mumkin. Rahbar va boshqa lavozimlar o'zgarmaydi.
 */
export async function actAsWorkshop(
  manager: EntityManager,
  user: AuthUser,
  side: WorkshopLaborSide,
): Promise<AuthUser> {
  if (!isWorkshopRole(user.role)) return user;
  if (!workshopSidesOf(await loadWorker(manager, user)).includes(side)) {
    throw new ForbiddenException(
      side === 'wash'
        ? 'Yuvish sizga biriktirilmagan'
        : 'Qadoqlash sizga biriktirilmagan',
    );
  }
  return { ...user, role: roleForSide(side) };
}

/** Navbat: so'ralgan ish xodimda bo'lsa o'sha, aks holda asosiy ishi. */
export async function queueActor(
  manager: EntityManager,
  user: AuthUser,
  department?: WorkshopLaborSide | null,
): Promise<AuthUser> {
  if (!isWorkshopRole(user.role) || !department) return user;
  const sides = workshopSidesOf(await loadWorker(manager, user));
  return sides.includes(department)
    ? { ...user, role: roleForSide(department) }
    : user;
}

async function loadLines(manager: EntityManager, companyId: string) {
  const company = await manager.findOne(Company, {
    where: { id: companyId },
    select: ['id', 'washLines'],
  });
  return company?.washLines ?? [];
}

const loadStaff = (manager: EntityManager, companyId: string) =>
  manager.find(User, {
    where: { companyId, isActive: true, role: In(WORKSHOP_ROLES) },
    select: ['id', 'role', 'workshopExtraJobs', 'washLineIds'],
  });

/** Xodim ko'radigan bo'limlar; `null` — cheklov yo'q. */
export async function washLinesFor(
  manager: EntityManager,
  user: AuthUser,
  side: WorkshopLaborSide,
): Promise<string[] | null> {
  if (!isWorkshopRole(user.role) || !user.companyId) return null;
  const lines = await loadLines(manager, user.companyId);
  if (!lines.length) return null;
  const staff = await loadStaff(manager, user.companyId);
  const me = staff.find((w) => w.id === user.userId);
  if (!me) return null;
  return visibleWashLines(
    me,
    side,
    staff,
    lines.map((l) => l.id),
  );
}

/** Navbat so'roviga bo'lim filtri. Jamoasida turgan buyumi doim ko'rinadi. */
export function applyWashLines(
  qb: SelectQueryBuilder<any>,
  lines: string[] | null,
  userId: string,
  side: WorkshopLaborSide,
): void {
  if (!lines) return;
  const team = side === 'wash' ? 'order_item_washers' : 'order_item_packagers';
  qb.andWhere(
    `(EXISTS (SELECT 1 FROM services wl_s WHERE wl_s.id = item.service_id
        AND (wl_s.wash_line_id IS NULL OR wl_s.wash_line_id::text IN (:...washLines)))
      OR EXISTS (SELECT 1 FROM ${team} wl_t
        WHERE wl_t.order_item_id = item.id AND wl_t.worker_id = :washLineUser))`,
    { washLines: lines, washLineUser: userId },
  );
}

/** Boshqa bo'limning buyumini boshlash yoki unga qo'shilish — rad. */
export async function assertWashLine(
  manager: EntityManager,
  user: AuthUser,
  side: WorkshopLaborSide,
  serviceId: string,
): Promise<void> {
  const lines = await washLinesFor(manager, user, side);
  if (!lines) return;
  const service = await manager.findOne(Service, {
    where: { id: serviceId },
    select: ['id', 'washLineId'],
  });
  if (!service?.washLineId || lines.includes(service.washLineId)) return;
  const name = (await loadLines(manager, user.companyId ?? '')).find(
    (l) => l.id === service.washLineId,
  )?.name;
  throw new ForbiddenException(
    name ? `Bu buyum «${name}» bo‘limida yuviladi` : 'Bu buyum boshqa bo‘limda',
  );
}

/** Shu ishni shu xizmatlarda bajaradiganlar — «navbatda yangi ish» xabari kimga. */
export async function workshopRecipients(
  manager: EntityManager,
  companyId: string,
  side: WorkshopLaborSide,
  serviceIds: string[],
): Promise<string[]> {
  const staff = await loadStaff(manager, companyId);
  const doers = staff.filter((w) => workshopSidesOf(w).includes(side));
  const lineIds = (await loadLines(manager, companyId)).map((l) => l.id);
  const ids = [...new Set(serviceIds.filter(Boolean))];
  if (!lineIds.length || !ids.length) return doers.map((w) => w.id);
  const services = await manager.find(Service, {
    where: { id: In(ids), companyId },
    select: ['id', 'washLineId'],
  });
  return doers
    .filter((w) => {
      const lines = visibleWashLines(w, side, staff, lineIds);
      return services.some(
        (s) => !lines || !s.washLineId || lines.includes(s.washLineId),
      );
    })
    .map((w) => w.id);
}
