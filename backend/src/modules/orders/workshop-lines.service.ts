import { Injectable } from '@nestjs/common';
import { DataSource, IsNull } from 'typeorm';
import { UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { serviceBaseItemName } from '../../common/settings/service-catalog';
import { TenantService } from '../../common/services/tenant.service';
import { isWorkshopLeg, workKey } from '../../common/utils/service-addons.util';
import { workshopSidesOf } from '../../common/utils/workshop-labor.util';
import {
  companyWashLines,
  workAccess,
} from '../../common/utils/workshop-worker';
import { Service } from '../../entities/service.entity';
import { User } from '../../entities/user.entity';
import { ItemWorksService } from './item-works.service';
import { OrderQueryService } from './order-query.service';

/** Bo'lim sahifasidagi bosqich. `key` — `wash`, `pack` yoki `work:<ish kaliti>`. */
export type WorkshopLineStep = {
  key: string;
  kind: 'wash' | 'pack' | 'work';
  /** Faqat qo'shimcha ishda («Dazmol»). */
  name: string | null;
  /** Qo'shimcha ish qaysi buyum turlarida («Parda»): hammasiga tegishlidek o'qilmasin. */
  kinds: string[];
  /** Qo'shimcha ish yuvishdan oldinmi, keyinmi; yuvish va qadoqlashda `null`. */
  leg: string | null;
  waiting: number;
  active: number;
  /** Quriyotganlar navbat soniga kirmaydi; har biri keyingi ishi bosqichida. */
  drying: number;
};

export type WorkshopLineView = {
  /** Bo'lim id'si; `none` — bo'limsiz buyumlar; `all` — korxonada bo'lim yo'q. */
  id: string;
  name: string | null;
  count: number;
  /** «Qo'limda»: xodimning o'zi ishlayotgan buyumlari, hamma ishi bo'yicha. Ofisda 0. */
  hand: number;
  steps: WorkshopLineStep[];
};

const BEFORE = 0;
const WASH = 1;
const AFTER = 2;
const PACK = 3;

/**
 * XODIMNING BO'LIMLARI — menyu ish turi emas, JOY bo'yicha (egasi,
 * 2026-12-15): bitta pardani yuvib, dazmollab, qadoqlash uchun uchta sahifa
 * ochish kerak edi. Xodimga — faqat o'zi qiladigan bosqichlar, ofisga
 * (rahbar, menejer, operator) — hamma bo'lim va hamma bosqich.
 */
@Injectable()
export class WorkshopLinesService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly tenantService: TenantService,
    private readonly query: OrderQueryService,
    private readonly works: ItemWorksService,
  ) {}

  async mine(user: AuthUser): Promise<WorkshopLineView[]> {
    const office =
      user.role !== UserRole.WASHER && user.role !== UserRole.PACKAGER;
    const companyId = this.tenantService.requireCompanyId();
    const { manager } = this.dataSource;
    const lines = await companyWashLines(manager, companyId);
    const worker = office
      ? null
      : await manager.findOne(User, {
          where: { id: user.userId, companyId },
          select: ['id', 'role', 'workshopJobs'],
        });
    const sorted = new Map<string, { order: number; step: WorkshopLineStep }[]>(
      [...lines.map((l) => l.id), 'none'].map((id) => [id, []]),
    );
    const lineOf = (id: string | null | undefined) =>
      id && sorted.has(id) ? id : 'none';

    const hand = new Map<string, number>();
    const addHand = (id: string, n: number) =>
      hand.set(id, (hand.get(id) ?? 0) + n);

    const sides = office
      ? (['wash', 'pack'] as const)
      : workshopSidesOf(worker);
    for (const side of sides) {
      for (const row of await this.query.sideLineCounts(user, side)) {
        addHand(row.id, row.hand);
        // Ko'rmaydigan bo'limida ham jamoadagi buyumi bo'lsa — bosqich chiqadi.
        const has = row.waiting + row.active + row.drying > 0;
        if (!row.visible && !has && (lines.length || row.id !== 'none')) {
          continue;
        }
        sorted.get(row.id)!.push({
          order: side === 'wash' ? WASH : PACK,
          step: {
            key: side,
            kind: side,
            name: null,
            kinds: [],
            leg: null,
            waiting: row.waiting,
            active: row.active,
            drying: row.drying,
          },
        });
      }
    }

    const workStep = (
      lineId: string,
      work: { name: string; leg: string },
    ): WorkshopLineStep => {
      const key = `work:${workKey(work.name)}`;
      const list = sorted.get(lineId)!;
      const known = list.find((s) => s.step.key === key);
      if (known) return known.step;
      const step: WorkshopLineStep = {
        key,
        kind: 'work',
        name: work.name,
        kinds: [],
        leg: work.leg,
        waiting: 0,
        active: 0,
        drying: 0,
      };
      list.push({ order: work.leg === 'before_wash' ? BEFORE : AFTER, step });
      return step;
    };
    const addKind = (
      step: WorkshopLineStep,
      service: Pick<Service, 'name' | 'itemName'>,
    ) => {
      const kind = serviceBaseItemName(service);
      if (!step.kinds.includes(kind)) step.kinds.push(kind);
    };
    // Navbat bo'sh bo'lsa ham bosqich turadi: yorliq paydo bo'lib-yo'qolmasin.
    const doers = await workAccess(manager, companyId);
    const services = await manager.find(Service, {
      where: { companyId, isActive: true, archivedAt: IsNull() },
      select: ['id', 'name', 'itemName', 'addons', 'washLineId'],
    });
    for (const service of services) {
      for (const addon of service.addons ?? []) {
        if (
          isWorkshopLeg(addon.leg) &&
          (office || doers(addon, service).includes(user.userId))
        ) {
          const lineId = lineOf(service.washLineId);
          // «Bo'limsiz» faqat buyumi bo'lsa chiqadi.
          if (lineId !== 'none' || !lines.length) {
            addKind(workStep(lineId, addon), service);
          }
        }
      }
    }
    for (const { item, work, row, drying } of await this.works.pending(user)) {
      const step = workStep(lineOf(item.service.washLineId), work);
      addKind(step, item.service);
      if (row && row.workerId === user.userId) {
        addHand(lineOf(item.service.washLineId), 1);
      }
      if (row) step.active += 1;
      else if (drying) step.drying += 1;
      else step.waiting += 1;
    }

    return [...lines, { id: 'none', name: null }].flatMap(({ id, name }) => {
      const steps = sorted
        .get(id)!
        .sort((a, b) => a.order - b.order)
        .map((s) => s.step);
      if (!steps.length) return [];
      return [
        {
          id: id === 'none' && !lines.length ? 'all' : id,
          name,
          hand: office ? 0 : (hand.get(id) ?? 0),
          count: steps.reduce(
            (sum, s) => sum + s.waiting + s.active + s.drying,
            0,
          ),
          steps,
        },
      ];
    });
  }
}
