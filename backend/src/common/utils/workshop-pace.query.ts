import type { EntityManager } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { WorkLogRole, WorkLogStatus } from '../enums';
import {
  serviceBaseItemName,
  serviceGroupKey,
} from '../settings/service-catalog';
import {
  buildWorkshopPace,
  paceWork,
  workClockOf,
  type PaceSample,
  type WorkClock,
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
  const { clock, rows } = await readWorkshopHistory(
    manager,
    companyId,
    HISTORY_DAYS,
  );
  return buildWorkshopPace(clock, rows);
}

/** Bitta xodimning bitta tugagan ishi. */
export type HistoryRow = PaceSample & {
  kindName: string;
  /** Qo'shimcha ish nomi («Dazmol»); yuvish va qadoqlashda — `null`. */
  workName: string | null;
  washLineId: string | null;
  /** Turga quritish vaqti kiritilgan — bo'lmasa qurish ham «kutish» bo'lib yoziladi. */
  dries: boolean;
  workerId: string;
  /** Buyum keyin qayta yuvishga qaytgan. */
  returned: boolean;
};

/**
 * Tugagan ishlar jurnali: me'yor (`loadWorkshopPace`) va bo'lim tahlili
 * (`loadWorkshopAnalysis`) shu yerdan — ekrandagi «odatda» bilan xulosadagi
 * son ikki xil hisobdan chiqmasin.
 */
export async function readWorkshopHistory(
  manager: EntityManager,
  companyId: string,
  days: number,
): Promise<{ clock: WorkClock; rows: HistoryRow[] }> {
  const company = await manager.findOne(Company, {
    where: { id: companyId },
    select: ['id', 'attendanceRules'],
  });
  const rows: {
    item_id: string;
    worker_id: string;
    role: WorkLogRole;
    status: WorkLogStatus;
    work_name: string | null;
    ready_at: Date | null;
    started_at: Date;
    completed_at: Date;
    name: string;
    item_name: string | null;
    wash_line_id: string | null;
    dries: boolean;
  }[] = await manager.query(
    `SELECT l.order_item_id AS item_id, l.worker_id, l.role, l.status,
            l.work_name, l.ready_at, l.started_at, l.completed_at,
            s.name, s.item_name, s.wash_line_id,
            COALESCE(s.drying_minutes, 0) > 0 AS dries
       FROM order_item_work_logs l
       JOIN order_items i ON i.id = l.order_item_id
       JOIN services s ON s.id = i.service_id
      WHERE l.company_id = $1
        AND l.role::text IN ('washer', 'packager', 'extra')
        AND l.started_at IS NOT NULL
        AND l.completed_at >= now() - make_interval(days => $2::int)
      ORDER BY l.completed_at DESC
      LIMIT $3`,
    [companyId, days, HISTORY_ROWS],
  );
  return {
    clock: workClockOf(company?.attendanceRules),
    rows: rows.map((r) => {
      const service = { name: r.name, itemName: r.item_name };
      const workName =
        r.role === WorkLogRole.EXTRA ? (r.work_name ?? '') : null;
      return {
        itemId: r.item_id,
        workerId: r.worker_id,
        returned: r.status === WorkLogStatus.RETURNED,
        kind: serviceGroupKey(service),
        kindName: serviceBaseItemName(service),
        washLineId: r.wash_line_id,
        dries: r.dries,
        workName,
        job:
          r.role === WorkLogRole.WASHER
            ? ('wash' as const)
            : r.role === WorkLogRole.PACKAGER
              ? ('pack' as const)
              : paceWork(workName ?? ''),
        readyAt: r.ready_at,
        startedAt: r.started_at,
        completedAt: r.completed_at,
      };
    }),
  };
}
