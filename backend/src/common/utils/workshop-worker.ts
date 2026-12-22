import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { EntityManager, In, SelectQueryBuilder } from 'typeorm';
import { UserRole } from '../enums';
import { serviceGroupKey } from '../settings/service-catalog';
import type { AuthUser } from '../interfaces/auth.interface';
import { Company } from '../../entities/company.entity';
import type { Order } from '../../entities/order.entity';
import type { OrderItem } from '../../entities/order-item.entity';
import { OrderItemWork } from '../../entities/order-item-work.entity';
import { Service } from '../../entities/service.entity';
import { User } from '../../entities/user.entity';
import type { NextJob } from './item-path.util';
import {
  nextWork,
  requiredWorks,
  workDoers,
  type ItemWork,
} from './item-works.util';
import {
  isWorkshopRole,
  roleForSide,
  visibleWashLines,
  workshopSidesOf,
  type WorkshopLaborSide,
} from './workshop-labor.util';

const WORKSHOP_ROLES = [UserRole.WASHER, UserRole.PACKAGER];

const loadWorker = (manager: EntityManager, user: AuthUser) =>
  manager.findOne(User, {
    where: { id: user.userId, companyId: user.companyId ?? undefined },
    select: ['id', 'role', 'workshopJobs'],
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

/** Navbat: so'ralgan ish xodimda bo'lsa o'sha, aks holda birinchi ishi. */
export async function queueActor(
  manager: EntityManager,
  user: AuthUser,
  department?: WorkshopLaborSide | null,
): Promise<AuthUser> {
  if (!isWorkshopRole(user.role)) return user;
  const sides = workshopSidesOf(await loadWorker(manager, user));
  const side = department && sides.includes(department) ? department : sides[0];
  return side ? { ...user, role: roleForSide(side) } : user;
}

async function loadLines(manager: EntityManager, companyId: string) {
  const company = await manager.findOne(Company, {
    where: { id: companyId },
    select: ['id', 'washLines'],
  });
  return company?.washLines ?? [];
}

/** Korxona bo'limlari — javobda nomini ko'rsatish va filtr uchun. */
export const companyWashLines = loadLines;

/**
 * Buyumning bo'limi XIZMATIDAN o'qiladi, buyumda saqlanmaydi (kategoriya
 * ko'chsa navbati ham ko'chadi). O'chirilgan bo'limga ishora — bo'limsiz.
 */
export function washLineOf(
  service: Pick<Service, 'washLineId'> | null | undefined,
  lines: { id: string; name: string }[],
): { id: string; name: string } | null {
  const id = service?.washLineId;
  return (id && lines.find((l) => l.id === id)) || null;
}

const loadStaff = (manager: EntityManager, companyId: string) =>
  manager.find(User, {
    where: { companyId, isActive: true, role: In(WORKSHOP_ROLES) },
    select: ['id', 'role', 'workshopJobs', 'workshopWorks'],
  });

/** Xodim ko'radigan bo'limlar; `null` — cheklov yo'q, bo'sh — bu ish unga emas. */
export async function washLinesFor(
  manager: EntityManager,
  user: AuthUser,
  side: WorkshopLaborSide,
): Promise<string[] | null> {
  if (!isWorkshopRole(user.role) || !user.companyId) return null;
  const lines = await loadLines(manager, user.companyId);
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
  if (!lines.length) {
    // Bu ishga ruxsati yo'q (faqat dazmollaydi) — faqat qo'lida qolgani.
    qb.andWhere(
      `EXISTS (SELECT 1 FROM ${team} wl_t
        WHERE wl_t.order_item_id = item.id AND wl_t.worker_id = :washLineUser)`,
      { washLineUser: userId },
    );
    return;
  }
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
    name
      ? `Bu buyum «${name}» bo‘limida ${side === 'wash' ? 'yuviladi' : 'qadoqlanadi'}`
      : 'Bu buyum boshqa bo‘limda',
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

type AccessService = Pick<Service, 'name' | 'itemName' | 'washLineId'>;

/** Sexdagi ishni kim qila oladi — keyingi ishga o'tish tugmasi uchun ikkalasi birga. */
export async function jobAccess(manager: EntityManager, companyId: string) {
  const staff = await loadStaff(manager, companyId);
  const lineIds = (await loadLines(manager, companyId)).map((l) => l.id);
  return {
    work: (
      work: { name: string; leg: string },
      service: AccessService,
    ): string[] =>
      workDoers(
        staff,
        work,
        {
          categoryKey: serviceGroupKey(service),
          washLineId: service.washLineId,
        },
        lineIds,
      ).map((w) => w.id),
    /** `assertWashLine` bilan bir xil: bo'limsiz buyumni shu ishi borlarning hammasi. */
    pack: (service: Pick<Service, 'washLineId'>): string[] =>
      staff
        .filter((w) => {
          if (!workshopSidesOf(w).includes('pack')) return false;
          const lines = visibleWashLines(w, 'pack', staff, lineIds);
          return (
            !lines || !service.washLineId || lines.includes(service.washLineId)
          );
        })
        .map((w) => w.id),
  };
}

export type JobAccess = Awaited<ReturnType<typeof jobAccess>>;

/** Keyingi ish ekranga: `mine` — shu odam uni davom ettira oladi. */
export function nextJobView(
  next: NextJob | null,
  service: AccessService,
  access: JobAccess,
  userId: string,
) {
  if (!next) return null;
  const doers = next.work
    ? access.work(next.work, service)
    : access.pack(service);
  return {
    kind: next.kind,
    workId: next.work?.id ?? null,
    name: next.work?.name ?? null,
    mine: doers.includes(userId),
  };
}

const inHandSql = (team: string) =>
  `EXISTS (SELECT 1 FROM ${team} ih_t WHERE ih_t.order_item_id = item.id
    AND ih_t.worker_id = :handUser AND ih_t.approved = true)`;

/**
 * «Qo'limda»: xodim jamoada TURGAN buyumlar (yordamchi bo'lsa ham). Qo'shilish
 * so'rovi tasdiqlanmagan bo'lsa — hali uning qo'lida emas.
 */
export const IN_HAND_SQL: Record<WorkshopLaborSide, string> = {
  wash: inHandSql('order_item_washers'),
  pack: inHandSql('order_item_packagers'),
};

/** Qo'shimcha ishni kim ko'radi va qiladi: buyum turi bo'yicha ruxsat. */
export const workAccess = async (manager: EntityManager, companyId: string) =>
  (await jobAccess(manager, companyId)).work;

/** Buyum shu bosqichda qaysi ishni kutyapti (`null` — keyingi bosqichga tayyor). */
export async function pendingWorkOf(
  manager: EntityManager,
  item: Pick<
    OrderItem,
    'id' | 'companyId' | 'serviceId' | 'itemStatus' | 'addons'
  >,
  order: Pick<Order, 'fulfillmentMode' | 'serviceAddons'>,
): Promise<ItemWork | null> {
  const service = await manager.findOne(Service, {
    where: { id: item.serviceId, companyId: item.companyId },
    select: ['id', 'addons'],
  });
  const rows = await manager.find(OrderItemWork, {
    where: { orderItemId: item.id, companyId: item.companyId },
  });
  return nextWork(
    item.itemStatus,
    requiredWorks(item.serviceId, service?.addons, order, item.addons),
    rows,
  );
}

/** Yuvish yoki qadoqlashdan oldin: ish tugamagan bo'lsa — aniq sabab bilan rad. */
export async function assertWorksDone(
  ...args: Parameters<typeof pendingWorkOf>
): Promise<void> {
  const work = await pendingWorkOf(...args);
  if (work) {
    throw new BadRequestException(`Avval «${work.name}» bajarilishi kerak`);
  }
}
