import type { PlaceAreaNames } from '../../common/settings/place-areas';
import { DEFAULT_AREA_ID } from '../../common/settings/place-areas';
import {
  loadDryingAreas,
  loadPlaceAreaNames,
} from '../../common/utils/place-area-names.util';
import { intakePlaceOf } from '../../common/utils/intake-place.util';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';
import {
  OrderActivityType,
  OrderFulfillmentMode,
  OrderLifecycleStatus,
  UserRole,
  WorkLogRole,
  WorkLogStatus,
} from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { OrderActivityLogService } from '../../common/services/order-activity-log.service';
import { TenantService } from '../../common/services/tenant.service';
import { DateRangePeriod } from '../../common/dto/date-range-query.dto';
import { resolveDateRange } from '../../common/utils/date-range.util';
import {
  nextWork,
  WORK_LEG_BY_STATUS,
  requiredWorks,
  workshopWorks,
  type ItemWork,
} from '../../common/utils/item-works.util';
import { dryReadyAtOf } from '../../common/utils/drying-ready.util';
import {
  DRYING_FOR_SQL,
  itemDelay,
  ITEM_STEP_SQL,
  itemStepOf,
  stepReadyAt,
  workSpan,
} from '../../common/utils/item-step.util';
import { startOfItem } from '../../common/utils/item-start.query';
import {
  sortByStart,
  startView,
  type ItemStart,
} from '../../common/utils/item-start.util';
import { applyQueueRankOrder } from '../../common/utils/order-queue-rank.util';
import { loadWorkshopPace } from '../../common/utils/workshop-pace.query';
import {
  serviceGroupKey,
  serviceItemKind,
  serviceItemName,
} from '../../common/settings/service-catalog';
import {
  itemPathOf,
  nextJobOf,
  type ItemPathStep,
  type NextJob,
} from '../../common/utils/item-path.util';
import {
  isWorkshopLeg,
  workKey,
  type WorkshopLeg,
} from '../../common/utils/service-addons.util';
import {
  jobAccess,
  nextJobView,
  workAccess,
} from '../../common/utils/workshop-worker';
import { Order } from '../../entities/order.entity';
import { OrderItem } from '../../entities/order-item.entity';
import { OrderItemWasher } from '../../entities/order-item-washer.entity';
import { OrderItemWork } from '../../entities/order-item-work.entity';
import { OrderItemWorkLog } from '../../entities/order-item-work-log.entity';
import { Service } from '../../entities/service.entity';
import { User } from '../../entities/user.entity';
import { AttendanceService } from '../attendance/attendance.service';
import { PayReadinessService } from '../payroll/pay-readiness.service';

const QUEUE_LIMIT = 500;
const WORKER_ROLES = [UserRole.WASHER, UserRole.PACKAGER];

type Pending = {
  item: OrderItem;
  work: ItemWork;
  row: OrderItemWork | null;
  /** Shu ishdan keyin yuvish/qadoqlashgacha yana ish bormi. */
  last: boolean;
  /** Keyingi ish va buyumning yo'li — kartaga. */
  path: ItemPathStep[];
  next: NextJob | null;
  /** Odatdagidan uzoq turibdi — yuvish va qadoqlash bilan bitta qoida. */
  stuck: boolean;
  /** Odatda qancha; tarix kam bo'lsa `null`. */
  usual: number | null;
  /** Hali quriyapti: ro'yxatda «Qurimoqda», lekin erta boshlasa ham bo'ladi. */
  drying: boolean;
  /** Shu ish qachondan beri kutyapti: qurigan yoki oldingi ish tugagan payt. */
  since: Date | null;
  /** Qachongacha boshlash kerak — tartib va kartadagi sabab. */
  start: ItemStart;
};

const sideOf = (leg: string) => (leg === 'before_wash' ? 'wash' : 'pack');

/**
 * Sexdagi qo'shimcha ishlar («Dazmol», «Chang qoqish»): navbat, boshlash,
 * tugatish. Qoidalar — `item-works.util.ts`. Bitta ishni bitta odam qiladi:
 * jamoa va ulush yuvish/qadoqlashda kerak bo'lgan, bu yerda emas.
 */
@Injectable()
export class ItemWorksService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly tenantService: TenantService,
    private readonly activityLog: OrderActivityLogService,
    private readonly attendance: AttendanceService,
    private readonly payReadiness: PayReadinessService,
  ) {}

  /** Kutayotgan va bajarilayotgan ishlar — xodimga faqat o'ziniki. */
  async pending(user: AuthUser): Promise<Pending[]> {
    const companyId = this.tenantService.requireCompanyId();
    const { manager } = this.dataSource;
    const qb = manager
      .createQueryBuilder(OrderItem, 'item')
      .innerJoinAndSelect('item.order', 'order')
      .leftJoinAndSelect('order.customer', 'customer')
      .innerJoinAndSelect('item.service', 'service')
      .where('item.companyId = :companyId', { companyId })
      .andWhere('order.fulfillmentMode = :mode', {
        mode: OrderFulfillmentMode.WORKSHOP,
      })
      .andWhere(
        `(${ITEM_STEP_SQL.before_work} OR ${ITEM_STEP_SQL.after_work} OR ${DRYING_FOR_SQL.work})`,
      );
    // Faqat chegaradan oshganda qaysilari qolishini hal qiladi; ko'rinadigan
    // tartib — pastda, `sortByStart`.
    applyQueueRankOrder(qb).addOrderBy('item.createdAt', 'ASC');
    const items = await qb.take(QUEUE_LIMIT).getMany();
    if (!items.length) return [];
    const rows = await manager.find(OrderItemWork, {
      where: { companyId, orderItemId: In(items.map((i) => i.id)) },
      relations: ['worker'],
    });
    const doers = WORKER_ROLES.includes(user.role)
      ? await workAccess(manager, companyId)
      : null;
    const pace = await loadWorkshopPace(manager, companyId);
    const found = items.flatMap((item) => {
      const own = rows.filter((r) => r.orderItemId === item.id);
      const required = requiredWorks(
        item.serviceId,
        item.service.addons,
        item.order,
        item.addons,
      );
      const work = nextWork(item.itemStatus, required, own);
      if (!work) return [];
      const last = !nextWork(item.itemStatus, required, [
        ...own.filter((r) => r.addonId !== work.id),
        {
          addonId: work.id,
          name: work.name,
          leg: work.leg,
          doneAt: new Date(),
        },
      ]);
      const row = own.find((r) => r.addonId === work.id && !r.doneAt) ?? null;
      const mine =
        !doers ||
        row?.workerId === user.userId ||
        doers(work, item.service).includes(user.userId);
      const delay = itemDelay(item, {
        pace,
        kind: serviceGroupKey(item.service),
        work,
        workStartedAt: row?.startedAt,
        works: own,
      });
      const stuck = delay?.late ?? false;
      const usual = delay?.usual ?? null;
      const drying = itemStepOf(item, true, own) === 'drying';
      const since = stepReadyAt(item, sideOf(work.leg), own);
      const path = itemPathOf(item, required, own, item.service.dryingMinutes);
      const next = nextJobOf(work.leg as WorkshopLeg, required, own, work.id);
      if (!mine) return [];
      const start = startOfItem({
        item,
        order: item.order,
        service: item.service,
        required,
        works: own,
        pace,
      });
      return [
        {
          item,
          work,
          row,
          last,
          stuck,
          usual,
          drying,
          since,
          path,
          next,
          start,
        },
      ];
    });
    return sortByStart(found, ({ item, start }) => ({
      start,
      order: item.order,
      isRewash: item.isRewash,
      shortId: item.shortId,
    }));
  }

  /** Menyu: sahifa kerakmi va belgidagi son. */
  async summary(user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const pending = await this.pending(user);
    const services = await this.dataSource.manager.find(Service, {
      where: { companyId, isActive: true },
      select: ['id', 'name', 'itemName', 'addons', 'washLineId'],
    });
    const works = workshopWorks(services);
    let enabled = works.length > 0 || pending.length > 0;
    if (works.length && WORKER_ROLES.includes(user.role)) {
      const doers = await workAccess(this.dataSource.manager, companyId);
      enabled =
        pending.length > 0 ||
        services.some((s) =>
          (s.addons ?? []).some(
            (a) => isWorkshopLeg(a.leg) && doers(a, s).includes(user.userId),
          ),
        );
    }
    return { enabled, count: pending.length };
  }

  async overview(user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const pending = await this.pending(user);
    const today = resolveDateRange({ period: DateRangePeriod.TODAY })!.from;
    const worker = WORKER_ROLES.includes(user.role);
    const qb = this.dataSource.manager
      .createQueryBuilder(OrderItemWorkLog, 'log')
      .innerJoinAndSelect('log.orderItem', 'item')
      .innerJoinAndSelect('item.order', 'order')
      .leftJoinAndSelect('order.customer', 'customer')
      .innerJoinAndSelect('item.service', 'service')
      .leftJoinAndSelect('log.worker', 'worker')
      .where('log.companyId = :companyId', { companyId })
      .andWhere('log.role = :role', { role: WorkLogRole.EXTRA })
      .andWhere('log.status = :status', { status: WorkLogStatus.COUNTED })
      .andWhere('log.completedAt >= :today', { today })
      .orderBy('log.completedAt', 'DESC')
      .take(QUEUE_LIMIT);
    if (worker) qb.andWhere('log.workerId = :me', { me: user.userId });
    const done = await qb.getMany();
    const access = pending.length
      ? await jobAccess(this.dataSource.manager, companyId)
      : null;
    const washers = await this.washerNames(
      companyId,
      pending.map((p) => p.item.id),
    );
    const areaNames = await loadPlaceAreaNames(
      this.dataSource.manager,
      this.tenantService.requireCompanyId(),
    );
    const dryingAreas = await loadDryingAreas(
      this.dataSource.manager,
      companyId,
    );
    return {
      items: pending.map(
        ({
          item,
          work,
          row,
          last,
          stuck,
          usual,
          drying,
          since,
          path,
          next,
          start,
        }) => ({
          ...this.card(item, areaNames(item)),
          // «Joyini yozish» — quriyotgan buyumning o'rni kartaning o'zida.
          dryingLocation: item.dryingLocation ?? null,
          dryingAreaId: item.dryingAreaId ?? DEFAULT_AREA_ID,
          dryingAreas: dryingAreas(item.service),
          // Turning odatdagi vaqti — belgilangan vaqt undan farq qilsa «odatda» deyilmaydi.
          dryingMinutes: item.service.dryingMinutes ?? null,
          path,
          nextJob:
            access && nextJobView(next, item.service, access, user.userId),
          washerNames: washers.get(item.id) ?? [],
          workId: work.id,
          workKey: workKey(work.name),
          workName: work.name,
          leg: work.leg,
          last,
          since,
          drying,
          start: startView(start),
          washedAt: item.washedAt ?? null,
          dryReadyAt: dryReadyAtOf(item, 0),
          startedAt: row?.startedAt ?? null,
          isStuck: stuck,
          usualMinutes: usual,
          // Haq — faqat uni oladigan odamning o'ziga, xizmat birligiga.
          ...(WORKER_ROLES.includes(user.role) ? { unitPay: work.pay ?? 0 } : {}),
          workerId: row?.workerId ?? null,
          workerName: row?.worker?.fullName ?? null,
        }),
      ),
      done: done.map((log) => ({
        ...this.card(log.orderItem, areaNames(log.orderItem)),
        workId: log.workId,
        workKey: workKey(log.workName ?? ''),
        workName: log.workName ?? '',
        workerId: log.workerId,
        workerName: log.worker?.fullName ?? null,
        completedAt: log.completedAt,
      })),
    };
  }

  /** Kim yuvgan: dazmolda savol chiqsa o'sha odamga beriladi (maket, 2026-12-20). */
  private async washerNames(
    companyId: string,
    itemIds: string[],
  ): Promise<Map<string, string[]>> {
    const names = new Map<string, string[]>();
    if (!itemIds.length) return names;
    const team = await this.dataSource.manager.find(OrderItemWasher, {
      where: { companyId, orderItemId: In(itemIds), approved: true },
      relations: ['worker'],
      order: { isLead: 'DESC' },
    });
    for (const { orderItemId, worker } of team) {
      if (!worker) continue;
      names.set(orderItemId, [
        ...(names.get(orderItemId) ?? []),
        worker.fullName,
      ]);
    }
    return names;
  }

  private card(item: OrderItem, names: PlaceAreaNames) {
    const { order, service } = item;
    // Quritish joyi yozilmagan bo'lsa — oxirgi ma'lum joy (qabul). U yashirilgan
    // edi va egasi qaytartirdi (2026-12-15); `locationKind` joy nomini aytadi.
    const place = item.dryingLocation ?? intakePlaceOf(item, order);
    const area = item.dryingLocation
      ? names.dryingAreaName
      : names.intakeAreaName;
    return {
      itemId: item.id,
      shortId: item.shortId,
      orderId: item.orderId,
      orderNumber: order.orderNumber,
      orderType: order.orderType,
      isUrgent: order.isUrgent,
      promisedAt: order.promisedAt ?? null,
      customerName: order.customer?.fullName ?? null,
      orderNotes: order.notes ?? null,
      serviceName: service.name,
      itemName: serviceItemName(service),
      itemKind: serviceItemKind(service),
      // Bo'lim sahifasi o'z buyumlarini shu bilan ajratadi.
      washLineId: service.washLineId ?? null,
      unitType: service.unitType,
      quantity: item.quantity,
      area: item.area,
      // Tayyor matn: «Nozik quritish, C», umumiy joyda — faqat kod.
      location: place && area ? `${area}, ${place}` : place,
      locationKind: item.dryingLocation ? 'drying' : 'intake',
    };
  }

  async start(itemId: string, workId: string, user: AuthUser) {
    if (!WORKER_ROLES.includes(user.role)) {
      throw new ForbiddenException('Bu ishni tsex xodimi boshlaydi');
    }
    const companyId = this.tenantService.requireCompanyId();
    await this.attendance.assertCanStartWork(companyId, user.userId);
    return this.begin(companyId, itemId, workId, user.userId, user, true);
  }

  /**
   * Rahbar tayinlaydi. Ruxsati yo'q xodimni ham tanlash mumkin: dazmolchi
   * kelmagan kuni ish to'xtab qolmasin — bu bitta buyumga, ruxsat berilmaydi.
   */
  async assign(
    itemId: string,
    workId: string,
    workerId: string,
    user: AuthUser,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const worker = await this.dataSource.manager.findOne(User, {
      where: {
        id: workerId,
        companyId,
        isActive: true,
        role: In(WORKER_ROLES),
      },
      select: ['id'],
    });
    if (!worker) throw new NotFoundException('Tsex xodimi topilmadi');
    return this.begin(companyId, itemId, workId, worker.id, user, false);
  }

  /** Tayinlash oynasi: kimga ruxsat berilgan va kimning qo'lida nechta buyum bor. */
  async people(itemId: string, workId: string) {
    const companyId = this.tenantService.requireCompanyId();
    const { manager } = this.dataSource;
    const item = await manager.findOne(OrderItem, {
      where: { id: itemId, companyId },
      relations: ['service'],
    });
    const addon = item?.service.addons?.find((a) => a.id === workId);
    const leg = item ? WORK_LEG_BY_STATUS[item.itemStatus] : undefined;
    const work = addon ?? (leg ? { name: '', leg } : null);
    if (!item || !work) throw new NotFoundException('Buyum topilmadi');
    const allowed = new Set(
      (await workAccess(manager, companyId))(work, item.service),
    );
    const staff = await manager.find(User, {
      where: { companyId, isActive: true, role: In(WORKER_ROLES) },
      select: ['id', 'fullName'],
      order: { fullName: 'ASC' },
    });
    const busy = await manager.query<{ id: string; n: number }[]>(
      `SELECT id, COUNT(*)::int AS n FROM (
         SELECT t.worker_id AS id FROM order_item_washers t
           JOIN order_items i ON i.id = t.order_item_id
          WHERE i.company_id = $1 AND i.item_status = 'washing'
         UNION ALL
         SELECT t.worker_id FROM order_item_packagers t
           JOIN order_items i ON i.id = t.order_item_id
          WHERE i.company_id = $1 AND i.item_status = 'packaging'
         UNION ALL
         SELECT w.worker_id FROM order_item_works w
          WHERE w.company_id = $1 AND w.done_at IS NULL
       ) b WHERE id IS NOT NULL GROUP BY id`,
      [companyId],
    );
    return staff.map((w) => ({
      id: w.id,
      fullName: w.fullName,
      allowed: allowed.has(w.id),
      active: busy.find((b) => b.id === w.id)?.n ?? 0,
    }));
  }

  private async begin(
    companyId: string,
    itemId: string,
    workId: string,
    workerId: string,
    user: AuthUser,
    own: boolean,
  ) {
    // Haqi 0 bo'lishi mumkin (faqat maoshga ishlaydi) — tarif so'ralmaydi.
    await this.payReadiness.assertCanWork(companyId, [workerId], user.userId);
    await this.dataSource.transaction(async (manager) => {
      const { item, service, required, rows } = await this.load(
        manager,
        companyId,
        itemId,
      );
      const work = nextWork(item.itemStatus, required, rows);
      if (!work || work.id !== workId) {
        throw new BadRequestException(
          'Bu ish hozir kutilmayapti — sahifani yangilang',
        );
      }
      const started = rows.find((r) => r.addonId === workId);
      if (started) {
        throw new BadRequestException(
          started.workerId === workerId
            ? 'Bu ish allaqachon boshlangan — sahifani yangilang'
            : 'Bu ishni boshqa xodim boshlagan',
        );
      }
      const doers = await workAccess(manager, companyId);
      if (own && !doers(work, service).includes(workerId)) {
        throw new ForbiddenException(`«${work.name}» sizga biriktirilmagan`);
      }
      await manager.save(
        manager.create(OrderItemWork, {
          companyId,
          orderItemId: item.id,
          addonId: work.id,
          name: work.name,
          leg: work.leg,
          workerId,
          startedAt: new Date(),
          doneAt: null,
        }),
      );
      await this.log(manager, item, work.name, work.leg, 'start', user);
    });
    return { ok: true };
  }

  async complete(itemId: string, workId: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    await this.dataSource.transaction(async (manager) => {
      const { item, required, rows } = await this.load(
        manager,
        companyId,
        itemId,
      );
      const row = rows.find((r) => r.addonId === workId && !r.doneAt);
      if (!row) throw new BadRequestException('Ish boshlanmagan');
      if (row.workerId !== user.userId) {
        throw new ForbiddenException('Ishni boshlagan xodim tugatadi');
      }
      row.doneAt = new Date();
      await manager.save(row);
      // Haq shu paytda muzlaydi — keyin katalog o'zgarsa ham shu qoladi.
      const pay = required.find((w) => w.id === workId)?.pay ?? 0;
      await manager.save(
        manager.create(OrderItemWorkLog, {
          companyId,
          orderItemId: item.id,
          orderId: item.orderId,
          workerId: user.userId,
          role: WorkLogRole.EXTRA,
          workId,
          workName: row.name,
          share: '1',
          unitRate: pay.toFixed(2),
          percent: null,
          status: WorkLogStatus.COUNTED,
          // Shu ishning o'zi hali hisobga kirmaydi: uning `doneAt` i endi yozildi.
          ...workSpan(
            row.startedAt,
            stepReadyAt(
              item,
              sideOf(row.leg),
              rows.filter((r) => r !== row),
            ),
          ),
          completedAt: row.doneAt,
        }),
      );
      const next = nextWork(item.itemStatus, required, rows);
      await this.log(manager, item, row.name, row.leg, 'done', user, {
        nextWork: next?.name ?? null,
      });
    });
    return { ok: true };
  }

  /** Xato bosilgan amal: tugagani — jarayonga, jarayondagisi — navbatga qaytadi. */
  async undo(itemId: string, workId: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    await this.dataSource.transaction(async (manager) => {
      const { item, rows } = await this.load(manager, companyId, itemId);
      const row = rows.find((r) => r.addonId === workId);
      if (!row) throw new BadRequestException('Ish boshlanmagan');
      if (
        row.workerId !== user.userId &&
        user.role !== UserRole.COMPANY_ADMIN
      ) {
        throw new ForbiddenException(
          'Faqat ishni boshlagan xodim yoki rahbar bekor qila oladi',
        );
      }
      const open =
        row.leg === 'before_wash'
          ? OrderLifecycleStatus.QUEUED
          : OrderLifecycleStatus.WASHED;
      if (item.itemStatus !== open) {
        throw new BadRequestException(
          'Buyum keyingi bosqichga o‘tgan — bekor qilib bo‘lmaydi',
        );
      }
      if (row.doneAt) {
        if (rows.some((r) => r.leg === row.leg && r.startedAt > row.doneAt!)) {
          throw new BadRequestException(
            'Keyingi ish boshlangan — avval uni bekor qiling',
          );
        }
        row.doneAt = null;
        await manager.save(row);
        await manager.delete(OrderItemWorkLog, {
          companyId,
          orderItemId: item.id,
          role: WorkLogRole.EXTRA,
          workId,
          status: WorkLogStatus.COUNTED,
        });
      } else {
        await manager.delete(OrderItemWork, { id: row.id });
      }
      await this.log(manager, item, row.name, row.leg, 'undo', user);
    });
    return { ok: true };
  }

  /** Buyum qatori qulflanadi: ikki odam bir ishni boshlamasin, qadoqlash orasiga kirmasin. */
  private async load(
    manager: EntityManager,
    companyId: string,
    itemId: string,
  ) {
    const item = await manager.findOne(OrderItem, {
      where: { id: itemId, companyId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!item) throw new NotFoundException('Buyum topilmadi');
    const order = await manager.findOneOrFail(Order, {
      where: { id: item.orderId, companyId },
    });
    const service = await manager.findOneOrFail(Service, {
      where: { id: item.serviceId, companyId },
    });
    const rows = await manager.find(OrderItemWork, {
      where: { companyId, orderItemId: item.id },
    });
    return {
      item,
      service,
      rows,
      required: requiredWorks(
        item.serviceId,
        service.addons,
        order,
        item.addons,
      ),
    };
  }

  private log(
    manager: EntityManager,
    item: OrderItem,
    work: string,
    leg: string,
    step: 'start' | 'done' | 'undo',
    user: AuthUser,
    extra: object = {},
  ) {
    return this.activityLog.log(
      {
        orderId: item.orderId,
        activityType: OrderActivityType.ITEM_WORK,
        orderItemId: item.id,
        shortId: item.shortId,
        performedById: user.userId,
        performedByRole: user.role,
        metadata: {
          work,
          leg,
          step,
          dryingLocation: item.dryingLocation ?? null,
          ...extra,
        },
      },
      manager,
    );
  }
}
