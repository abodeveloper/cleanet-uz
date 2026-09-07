import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { OrderLifecycleStatus, UserRole, OrderFulfillmentMode } from '../../common/enums';
import { elapsedMinutesSince } from '../../common/utils/stage-timing.util';
import {
  compareByQueueOrder,
  deadlineUrgencyOf,
  effectiveDeadline,
  type DeadlineUrgency,
} from '../../common/utils/deadline-urgency.util';
import { TenantService } from '../../common/services/tenant.service';
import { Order } from '../../entities/order.entity';
import { OrderItem } from '../../entities/order-item.entity';
import { User } from '../../entities/user.entity';
import {
  compareWorkshopLoad,
  pickBusiest,
} from './workshop-load';

type Urgency = DeadlineUrgency;

@Injectable()
export class OperationsService {
  constructor(
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(OrderItem)
    private readonly itemRepo: Repository<OrderItem>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly tenantService: TenantService,
  ) {}

  /** Haydovchilar: kimda nima bor, kim yo‘lda, ochiq navbat. */
  async getLogistics() {
    const companyId = this.tenantService.requireCompanyId();

    const drivers = await this.userRepo.find({
      where: { companyId, role: UserRole.DRIVER, isActive: true },
      order: { fullName: 'ASC' },
      select: ['id', 'fullName', 'phone', 'isActive'],
    });

    const activeOrders = (
      await this.orderRepo.find({
        where: [
          {
            companyId,
            status: In([
              OrderLifecycleStatus.PENDING,
              OrderLifecycleStatus.IN_TRANSIT,
            ]),
          },
          {
            companyId,
            status: In([
              OrderLifecycleStatus.READY_FOR_DELIVERY,
              OrderLifecycleStatus.OUT_FOR_DELIVERY,
            ]),
          },
        ],
        relations: ['customer'],
        order: { updatedAt: 'DESC' },
      })
    ).filter((o) => o.fulfillmentMode !== OrderFulfillmentMode.ON_SITE);

    type OrderCard = {
      id: string;
      orderNumber: number;
      status: OrderLifecycleStatus;
      /** Joyida yuvishda tur yo'q — bu taxta faqat sex oqimini ko'rsatadi. */
      orderType: string | null;
      isUrgent: boolean;
      urgentReason: string | null;
      promisedAt: string | null;
      customerName: string;
      customerPhone: string | null;
      address: string | null;
      scheduledAt: string | null;
      deadlineAt: string | null;
      phase: 'pickup' | 'delivery';
      stage: 'pool' | 'assigned' | 'en_route';
      urgency: Urgency;
      /** Faol haydovchilar ro‘yxatida yo‘q (o‘chirilgan / topilmadi). */
      orphan: boolean;
    };

    const toCard = (
      o: Order,
      phase: 'pickup' | 'delivery',
      stage: OrderCard['stage'],
      orphan = false,
    ): OrderCard => {
      const scheduled =
        phase === 'pickup' ? o.pickupScheduledAt : o.deliveryScheduledAt;
      const deadline =
        phase === 'pickup'
          ? scheduled
          : effectiveDeadline(o.deliveryScheduledAt, o.promisedAt);
      return {
        id: o.id,
        orderNumber: o.orderNumber,
        status: o.status,
        orderType: o.orderType,
        isUrgent: o.isUrgent,
        urgentReason: o.urgentReason ?? null,
        promisedAt: o.promisedAt ? o.promisedAt.toISOString() : null,
        customerName: o.customer?.fullName ?? '—',
        customerPhone: o.customer?.phoneNumber ?? null,
        address: o.customer?.address ?? null,
        scheduledAt: scheduled ? scheduled.toISOString() : null,
        deadlineAt: deadline ? deadline.toISOString() : null,
        phase,
        stage,
        urgency: deadlineUrgencyOf(deadline),
        orphan,
      };
    };

    const sortCards = (cards: OrderCard[]) =>
      cards.sort((a, b) =>
        compareByQueueOrder(
          {
            urgency: a.urgency,
            isUrgent: a.isUrgent,
            orderType: a.orderType,
            deadlineAt: a.deadlineAt ?? a.scheduledAt,
          },
          {
            urgency: b.urgency,
            isUrgent: b.isUrgent,
            orderType: b.orderType,
            deadlineAt: b.deadlineAt ?? b.scheduledAt,
          },
        ),
      );

    const unassignedPickup: OrderCard[] = [];
    const unassignedDelivery: OrderCard[] = [];
    const orphanedPickup: OrderCard[] = [];
    const orphanedDelivery: OrderCard[] = [];

    type DriverBucket = {
      workerId: string;
      workerName: string;
      phone: string;
      pickup: { assigned: OrderCard[]; enRoute: OrderCard[] };
      delivery: { assigned: OrderCard[]; enRoute: OrderCard[] };
    };

    const byDriver = new Map<string, DriverBucket>();
    for (const d of drivers) {
      byDriver.set(d.id, {
        workerId: d.id,
        workerName: d.fullName,
        phone: d.phone,
        pickup: { assigned: [], enRoute: [] },
        delivery: { assigned: [], enRoute: [] },
      });
    }

    for (const o of activeOrders) {
      if (o.status === OrderLifecycleStatus.PENDING) {
        if (!o.driverId) {
          unassignedPickup.push(toCard(o, 'pickup', 'pool'));
        } else {
          const bucket = byDriver.get(o.driverId);
          if (bucket)
            bucket.pickup.assigned.push(toCard(o, 'pickup', 'assigned'));
          else orphanedPickup.push(toCard(o, 'pickup', 'assigned', true));
        }
      } else if (o.status === OrderLifecycleStatus.IN_TRANSIT) {
        if (o.driverId) {
          const bucket = byDriver.get(o.driverId);
          if (bucket)
            bucket.pickup.enRoute.push(toCard(o, 'pickup', 'en_route'));
          else orphanedPickup.push(toCard(o, 'pickup', 'en_route', true));
        } else {
          orphanedPickup.push(toCard(o, 'pickup', 'en_route', true));
        }
      } else if (o.status === OrderLifecycleStatus.READY_FOR_DELIVERY) {
        if (!o.deliveryDriverId) {
          unassignedDelivery.push(toCard(o, 'delivery', 'pool'));
        } else {
          const bucket = byDriver.get(o.deliveryDriverId);
          if (bucket) {
            bucket.delivery.assigned.push(toCard(o, 'delivery', 'assigned'));
          } else {
            orphanedDelivery.push(toCard(o, 'delivery', 'assigned', true));
          }
        }
      } else if (o.status === OrderLifecycleStatus.OUT_FOR_DELIVERY) {
        if (o.deliveryDriverId) {
          const bucket = byDriver.get(o.deliveryDriverId);
          if (bucket) {
            bucket.delivery.enRoute.push(toCard(o, 'delivery', 'en_route'));
          } else {
            orphanedDelivery.push(toCard(o, 'delivery', 'en_route', true));
          }
        } else {
          orphanedDelivery.push(toCard(o, 'delivery', 'en_route', true));
        }
      }
    }

    const driverRows = [...byDriver.values()].map((b) => {
      const pickupAssigned = b.pickup.assigned.length;
      const pickupEnRoute = b.pickup.enRoute.length;
      const deliveryAssigned = b.delivery.assigned.length;
      const deliveryEnRoute = b.delivery.enRoute.length;
      const overdue = [
        ...b.pickup.assigned,
        ...b.pickup.enRoute,
        ...b.delivery.assigned,
        ...b.delivery.enRoute,
      ].filter((c) => c.urgency === 'overdue').length;
      const totalActive =
        pickupAssigned + pickupEnRoute + deliveryAssigned + deliveryEnRoute;
      return {
        workerId: b.workerId,
        workerName: b.workerName,
        phone: b.phone,
        status: totalActive === 0 ? ('idle' as const) : ('busy' as const),
        totalActive,
        overdue,
        pickup: {
          assigned: pickupAssigned,
          enRoute: pickupEnRoute,
          orders: [...b.pickup.enRoute, ...b.pickup.assigned],
        },
        delivery: {
          assigned: deliveryAssigned,
          enRoute: deliveryEnRoute,
          overdue,
          orders: [...b.delivery.enRoute, ...b.delivery.assigned],
        },
      };
    });

    // Bandlar yuqorida, bo‘shlar pastida; kechikkanlar oldinda.
    driverRows.sort((a, b) => {
      if (a.overdue !== b.overdue) return b.overdue - a.overdue;
      if (a.totalActive !== b.totalActive) return b.totalActive - a.totalActive;
      return a.workerName.localeCompare(b.workerName, 'uz');
    });

    const pickupCards = [
      ...unassignedPickup,
      ...orphanedPickup,
      ...driverRows.flatMap((d) => d.pickup.orders),
    ];
    const deliveryCards = [
      ...unassignedDelivery,
      ...orphanedDelivery,
      ...driverRows.flatMap((d) => d.delivery.orders),
    ];
    const overduePickup = pickupCards.filter((c) => c.urgency === 'overdue')
      .length;
    const overdueDelivery = deliveryCards.filter((c) => c.urgency === 'overdue')
      .length;

    const busiest = driverRows.reduce<{
      name: string | null;
      orders: number;
    }>(
      (best, d) =>
        d.totalActive > best.orders
          ? { name: d.workerName, orders: d.totalActive }
          : best,
      { name: null, orders: 0 },
    );

    const summary = {
      driversTotal: drivers.length,
      driversBusy: driverRows.filter((d) => d.status === 'busy').length,
      driversIdle: driverRows.filter((d) => d.status === 'idle').length,
      pickupPool: unassignedPickup.length + orphanedPickup.length,
      pickupAssigned: driverRows.reduce((s, d) => s + d.pickup.assigned, 0),
      pickupEnRoute: driverRows.reduce((s, d) => s + d.pickup.enRoute, 0),
      deliveryPool: unassignedDelivery.length + orphanedDelivery.length,
      deliveryAssigned: driverRows.reduce((s, d) => s + d.delivery.assigned, 0),
      deliveryEnRoute: driverRows.reduce((s, d) => s + d.delivery.enRoute, 0),
      overduePickup,
      overdueDelivery,
      overdue: overduePickup + overdueDelivery,
      orphanCount: orphanedPickup.length + orphanedDelivery.length,
      busiestDriverName: busiest.orders > 0 ? busiest.name : null,
      busiestDriverOrders: busiest.orders,
    };

    return {
      summary,
      drivers: driverRows,
      unassigned: {
        pickup: sortCards([...unassignedPickup, ...orphanedPickup]),
        delivery: sortCards([...unassignedDelivery, ...orphanedDelivery]),
      },
      refreshedAt: new Date().toISOString(),
    };
  }

  /** Sex: yuvuvchi va qadoqlovchi — kim ishlayapti, navbat. */
  async getWorkshop() {
    const companyId = this.tenantService.requireCompanyId();

    const [washers, packagers] = await Promise.all([
      this.userRepo.find({
        where: { companyId, role: UserRole.WASHER, isActive: true },
        order: { fullName: 'ASC' },
        select: ['id', 'fullName', 'phone'],
      }),
      this.userRepo.find({
        where: { companyId, role: UserRole.PACKAGER, isActive: true },
        order: { fullName: 'ASC' },
        select: ['id', 'fullName', 'phone'],
      }),
    ]);

    const activeItems = await this.itemRepo
      .createQueryBuilder('item')
      .innerJoinAndSelect('item.order', 'order')
      .leftJoinAndSelect('order.customer', 'customer')
      .leftJoinAndSelect('item.service', 'service')
      .leftJoinAndSelect('item.washers', 'iw')
      .leftJoinAndSelect('iw.worker', 'iwWorker')
      .leftJoinAndSelect('item.packagers', 'ip')
      .leftJoinAndSelect('ip.worker', 'ipWorker')
      .where('item.companyId = :companyId', { companyId })
      .andWhere('order.fulfillmentMode = :workshopMode', {
        workshopMode: OrderFulfillmentMode.WORKSHOP,
      })
      .andWhere('item.itemStatus IN (:...statuses)', {
        statuses: [
          OrderLifecycleStatus.QUEUED,
          OrderLifecycleStatus.WASHING,
          OrderLifecycleStatus.WASHED,
          OrderLifecycleStatus.PACKAGING,
        ],
      })
      .orderBy('item.updatedAt', 'DESC')
      .getMany();

    type ItemCard = {
      itemId: string;
      shortId: string;
      orderId: string;
      orderNumber: number;
      serviceName: string;
      customerName: string;
      itemStatus: OrderLifecycleStatus;
      isRewash: boolean;
      orderType: string;
      isUrgent: boolean;
      urgentReason: string | null;
      promisedAt: string | null;
      deliveryScheduledAt: string | null;
      deadlineAt: string | null;
      urgency: Urgency;
      updatedAt: string;
      durationMinutes: number;
      isStuck: boolean;
      /** Sexdagi joy, quritish joyi va javon raqami. */
      intakeLocation: string | null;
      dryingLocation: string | null;
      rackNumber: string | null;
      isLead?: boolean;
      share?: string | null;
      area?: string | null;
      quantity?: number | null;
      unitType?: string | null;
      workerIds?: string[];
      /** Jamoa a’zolarining ulushi (dialogda foiz ko‘rsatish uchun). */
      workerShares?: { workerId: string; share: string }[];
      leadWorkerId?: string | null;
    };

    const STUCK_ACTIVE_MIN = 90;
    const STUCK_QUEUE_MIN = 180;
    const now = Date.now();

    const enrich = (
      item: (typeof activeItems)[number],
      extras: Partial<ItemCard> = {},
    ): ItemCard => {
      const updatedAt = item.updatedAt.toISOString();
      const stageStart =
        item.itemStatus === OrderLifecycleStatus.WASHING
          ? item.washingStartedAt ?? item.updatedAt
          : item.itemStatus === OrderLifecycleStatus.PACKAGING
            ? item.packagingStartedAt ?? item.updatedAt
            : item.itemStatus === OrderLifecycleStatus.WASHED
              ? item.washedAt ?? item.updatedAt
              : item.queuedAt ?? item.updatedAt;
      const durationMinutes = elapsedMinutesSince(stageStart, now) ?? 0;
      const active =
        item.itemStatus === OrderLifecycleStatus.WASHING ||
        item.itemStatus === OrderLifecycleStatus.PACKAGING;
      const queued =
        item.itemStatus === OrderLifecycleStatus.QUEUED ||
        item.itemStatus === OrderLifecycleStatus.WASHED;
      const stuckLimit = active ? STUCK_ACTIVE_MIN : STUCK_QUEUE_MIN;
      const deadline = effectiveDeadline(
        item.order?.deliveryScheduledAt,
        item.order?.promisedAt,
      );
      return {
        itemId: item.id,
        shortId: item.shortId,
        orderId: item.orderId,
        orderNumber: item.order?.orderNumber ?? 0,
        serviceName: item.service?.name ?? '—',
        customerName: item.order?.customer?.fullName ?? '—',
        itemStatus: item.itemStatus,
        isRewash: Boolean(item.isRewash),
        orderType: item.order?.orderType ?? 'standard',
        isUrgent: Boolean(item.order?.isUrgent),
        urgentReason: item.order?.urgentReason ?? null,
        promisedAt: item.order?.promisedAt
          ? item.order.promisedAt.toISOString()
          : null,
        deliveryScheduledAt: item.order?.deliveryScheduledAt
          ? item.order.deliveryScheduledAt.toISOString()
          : null,
        deadlineAt: deadline ? deadline.toISOString() : null,
        urgency: deadlineUrgencyOf(deadline),
        // Jismoniy joylar — doskada buyumni topish uchun.
        intakeLocation: item.order?.intakeLocation ?? null,
        dryingLocation: item.dryingLocation ?? null,
        rackNumber: item.rackNumber ?? null,
        area: item.area ?? null,
        quantity: item.quantity ?? null,
        unitType: item.service?.unitType ?? null,
        updatedAt,
        durationMinutes,
        isStuck: queued || active ? durationMinutes >= stuckLimit : false,
        ...extras,
      };
    };

    const sortItems = (cards: ItemCard[]) =>
      cards.sort((a, b) => {
        const byDeadline = compareByQueueOrder(
          {
            urgency: a.urgency,
            isUrgent: a.isUrgent,
            orderType: a.orderType,
            deadlineAt: a.deadlineAt,
          },
          {
            urgency: b.urgency,
            isUrgent: b.isUrgent,
            orderType: b.orderType,
            deadlineAt: b.deadlineAt,
          },
        );
        if (byDeadline !== 0) return byDeadline;
        if (a.isStuck !== b.isStuck) return a.isStuck ? -1 : 1;
        return a.durationMinutes - b.durationMinutes;
      });

    const washQueued: ItemCard[] = [];
    const packQueued: ItemCard[] = [];

    type WorkerBucket = {
      workerId: string;
      workerName: string;
      phone: string;
      items: ItemCard[];
    };

    const washerMap = new Map<string, WorkerBucket>();
    for (const w of washers) {
      washerMap.set(w.id, {
        workerId: w.id,
        workerName: w.fullName,
        phone: w.phone,
        items: [],
      });
    }

    const packagerMap = new Map<string, WorkerBucket>();
    for (const p of packagers) {
      packagerMap.set(p.id, {
        workerId: p.id,
        workerName: p.fullName,
        phone: p.phone,
        items: [],
      });
    }

    for (const item of activeItems) {
      if (item.itemStatus === OrderLifecycleStatus.QUEUED) {
        washQueued.push(enrich(item));
      } else if (item.itemStatus === OrderLifecycleStatus.WASHING) {
        const approved = (item.washers ?? []).filter(
          (w) => w.approved !== false,
        );
        const workerIds = approved.map((w) => w.workerId);
        const leadWorkerId =
          approved.find((w) => w.isLead)?.workerId ?? item.workerId ?? null;
        if (approved.length === 0 && item.workerId) {
          const bucket = washerMap.get(item.workerId);
          if (bucket) {
            bucket.items.push(
              enrich(item, {
                isLead: true,
                share: null,
                workerIds: [item.workerId],
                workerShares: [{ workerId: item.workerId, share: '1' }],
                leadWorkerId: item.workerId,
              }),
            );
          }
        } else {
          for (const w of approved) {
            const bucket = washerMap.get(w.workerId);
            if (bucket) {
              bucket.items.push(
                enrich(item, {
                  isLead: Boolean(w.isLead),
                  share: w.share ?? null,
                  workerIds,
                  workerShares: approved.map((row) => ({
                    workerId: row.workerId,
                    share: row.share ?? '0',
                  })),
                  leadWorkerId,
                }),
              );
            }
          }
        }
      } else if (item.itemStatus === OrderLifecycleStatus.WASHED) {
        packQueued.push(enrich(item));
      } else if (item.itemStatus === OrderLifecycleStatus.PACKAGING) {
        const approved = (item.packagers ?? []).filter(
          (p) => p.approved !== false,
        );
        const workerIds = approved.map((p) => p.workerId);
        const leadWorkerId =
          approved.find((p) => p.isLead)?.workerId ?? item.packagerId ?? null;
        if (approved.length === 0 && item.packagerId) {
          const bucket = packagerMap.get(item.packagerId);
          if (bucket) {
            bucket.items.push(
              enrich(item, {
                isLead: true,
                share: null,
                workerIds: [item.packagerId],
                workerShares: [{ workerId: item.packagerId, share: '1' }],
                leadWorkerId: item.packagerId,
              }),
            );
          }
        } else {
          for (const p of approved) {
            const bucket = packagerMap.get(p.workerId);
            if (bucket) {
              bucket.items.push(
                enrich(item, {
                  isLead: Boolean(p.isLead),
                  share: p.share ?? null,
                  workerIds,
                  workerShares: approved.map((row) => ({
                    workerId: row.workerId,
                    share: row.share ?? '0',
                  })),
                  leadWorkerId,
                }),
              );
            }
          }
        }
      }
    }

    const mapWorkers = (map: Map<string, WorkerBucket>) =>
      [...map.values()]
        .map((b) => ({
          workerId: b.workerId,
          workerName: b.workerName,
          phone: b.phone,
          status:
            b.items.length === 0 ? ('idle' as const) : ('working' as const),
          activeCount: b.items.length,
          items: sortItems(b.items),
        }))
        .sort(compareWorkshopLoad);

    const washerRows = mapWorkers(washerMap);
    const packagerRows = mapWorkers(packagerMap);

    const washingItemIds = new Set<string>();
    for (const w of washerRows) {
      for (const item of w.items) washingItemIds.add(item.itemId);
    }
    const packagingItemIds = new Set<string>();
    for (const p of packagerRows) {
      for (const item of p.items) packagingItemIds.add(item.itemId);
    }

    const allActiveCards = [
      ...washQueued,
      ...packQueued,
      ...washerRows.flatMap((w) => w.items),
      ...packagerRows.flatMap((p) => p.items),
    ];
    // Unique by itemId for rewash/stuck counts
    const byId = new Map<string, ItemCard>();
    for (const c of allActiveCards) {
      if (!byId.has(c.itemId)) byId.set(c.itemId, c);
    }
    const uniqueCards = [...byId.values()];
    const rewashCount = uniqueCards.filter((c) => c.isRewash).length;
    const stuckCount = uniqueCards.filter((c) => c.isStuck).length;

    const busiestWasher = pickBusiest(washerRows);
    const busiestPackager = pickBusiest(packagerRows);

    const summary = {
      washersTotal: washers.length,
      washersWorking: washerRows.filter((w) => w.status === 'working').length,
      washersIdle: washerRows.filter((w) => w.status === 'idle').length,
      packagersTotal: packagers.length,
      packagersWorking: packagerRows.filter((p) => p.status === 'working')
        .length,
      packagersIdle: packagerRows.filter((p) => p.status === 'idle').length,
      washQueued: washQueued.length,
      washing: washingItemIds.size,
      packQueued: packQueued.length,
      packaging: packagingItemIds.size,
      rewashCount,
      stuckCount,
      busiestWasherName: busiestWasher.count > 0 ? busiestWasher.name : null,
      busiestWasherItems: busiestWasher.count,
      busiestPackagerName:
        busiestPackager.count > 0 ? busiestPackager.name : null,
      busiestPackagerItems: busiestPackager.count,
    };

    return {
      summary,
      washers: washerRows,
      packagers: packagerRows,
      queues: {
        wash: sortItems(washQueued).slice(0, 50),
        pack: sortItems(packQueued).slice(0, 50),
      },
      refreshedAt: new Date().toISOString(),
    };
  }
}
