import type { EntityManager } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { WorkLogRole } from '../enums';
import { serviceGroupKey } from '../settings/service-catalog';
import {
  buildWorkshopPace,
  paceWork,
  workClockOf,
  type WorkshopPace,
} from './workshop-pace.util';

const HISTORY_DAYS = 60;
/** Katta sexda ham oxirgi ishlar yetadi — eskisi bugungi sur'atni aytmaydi. */
const HISTORY_ROWS = 6000;
const CACHE_MS = 5 * 60_000;

const cache = new Map<string, { at: number; pace: Promise<WorkshopPace> }>();

/** Faqat testlar uchun: yozilgan tarix darrov ko'rinsin. */
export const forgetWorkshopPace = () => cache.clear();

/**
 * Korxonaning odatdagi sur'ati. Besh daqiqaga eslab qolinadi: navbat ro'yxati har
 * bir necha soniyada so'raladi, ikki oylik jurnal esa shu orada o'zgarmaydi.
 */
export function loadWorkshopPace(
  manager: EntityManager,
  companyId: string,
): Promise<WorkshopPace> {
  const known = cache.get(companyId);
  if (known && Date.now() - known.at < CACHE_MS) return known.pace;
  const pace = read(manager, companyId);
  cache.set(companyId, { at: Date.now(), pace });
  // Xato eslab qolinmasin: aks holda besh daqiqa hamma ro'yxat ochilmasdi.
  pace.catch(() => cache.delete(companyId));
  return pace;
}

async function read(
  manager: EntityManager,
  companyId: string,
): Promise<WorkshopPace> {
  const company = await manager.findOne(Company, {
    where: { id: companyId },
    select: ['id', 'attendanceRules'],
  });
  const rows: {
    item_id: string;
    role: WorkLogRole;
    work_name: string | null;
    ready_at: Date | null;
    started_at: Date;
    completed_at: Date;
    name: string;
    item_name: string | null;
  }[] = await manager.query(
    `SELECT l.order_item_id AS item_id, l.role, l.work_name, l.ready_at,
            l.started_at, l.completed_at, s.name, s.item_name
       FROM order_item_work_logs l
       JOIN order_items i ON i.id = l.order_item_id
       JOIN services s ON s.id = i.service_id
      WHERE l.company_id = $1
        AND l.role::text IN ('washer', 'packager', 'extra')
        AND l.started_at IS NOT NULL
        AND l.completed_at >= now() - make_interval(days => $2::int)
      ORDER BY l.completed_at DESC
      LIMIT $3`,
    [companyId, HISTORY_DAYS, HISTORY_ROWS],
  );
  return buildWorkshopPace(
    workClockOf(company?.attendanceRules),
    rows.map((r) => ({
      itemId: r.item_id,
      kind: serviceGroupKey({ name: r.name, itemName: r.item_name }),
      job:
        r.role === WorkLogRole.WASHER
          ? ('wash' as const)
          : r.role === WorkLogRole.PACKAGER
            ? ('pack' as const)
            : paceWork(r.work_name ?? ''),
      readyAt: r.ready_at,
      startedAt: r.started_at,
      completedAt: r.completed_at,
    })),
  );
}
