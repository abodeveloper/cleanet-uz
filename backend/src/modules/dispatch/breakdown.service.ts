import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager, In, IsNull } from 'typeorm';
import {
  NotificationCategory,
  OrderActivityType,
  OrderLifecycleStatus,
} from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { TenantService } from '../../common/services/tenant.service';
import { businessDayEdge } from '../../common/utils/date-range.util';
import { CargoHandoff } from '../../entities/cargo-handoff.entity';
import { Order } from '../../entities/order.entity';
import { OrderItem } from '../../entities/order-item.entity';
import { VehicleAssignment } from '../../entities/vehicle-assignment.entity';
import {
  VehicleFault,
  type VehicleFaultDecision,
  type VehicleFaultKind,
} from '../../entities/vehicle-fault.entity';
import { approxLeg } from '../driver-tracking/routing-rules';
import { actorLabelUz } from '../notifications/notification-actor';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import { NotificationsService } from '../notifications/notifications.service';
import { LogisticsAttentionNotifier } from '../operations/logistics-attention-notifier.service';
import {
  blocksDriver,
  openFaults,
  type OpenFault,
} from '../operations/vehicle-breakdown';
import { DriverTripService } from '../orders/driver-trip.service';
import { OrderActivityLogService } from '../../common/services/order-activity-log.service';
import { OrderLabelService } from '../orders/order-label.service';
import { OrderSupportService } from '../orders/order-support.service';
import { endOpenPause } from '../orders/trip-state.query';
import { PayReadinessService } from '../payroll/pay-readiness.service';

type Leg = 'pickup' | 'delivery';

interface CargoRow {
  id: string;
  leg: Leg;
  order_number: string;
  customer_name: string;
  items: string;
}

/** Joy shundan eski bo'lsa «qancha uzoqda» aytilmaydi. */
const POSITION_MAX_AGE = "interval '30 minutes'";

/**
 * «Mashina buzildi»: haydovchi aytadi, ofis kim olishini tanlaydi, oluvchi
 * yoniga borib «Oldim» deydi. Shungacha gilam eski haydovchining hisobida.
 *
 * Rad etilgan: haydovchi hamkasbidan o'zi so'rashi (egasi, 2026-12-29) —
 * hammaning yukini faqat ofis ko'radi va javobgar bitta bo'ladi.
 */
@Injectable()
export class BreakdownService {
  private readonly logger = new Logger(BreakdownService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly tenant: TenantService,
    private readonly support: OrderSupportService,
    private readonly payReadiness: PayReadinessService,
    private readonly activityLog: OrderActivityLogService,
    private readonly trips: DriverTripService,
    private readonly labels: OrderLabelService,
    private readonly notifications: NotificationsService,
    private readonly recipients: NotificationRecipientsService,
    private readonly attention: LogisticsAttentionNotifier,
  ) {}

  // ===== Haydovchi =====

  /** Haydovchi ekrani: o'z nosozligi va hamkasbidan olishi kerak gilamlar. */
  async mine(user: AuthUser) {
    const companyId = this.tenant.requireCompanyId();
    const m = this.dataSource.manager;
    const fault =
      (await openFaults(m, companyId, user.userId)).find(blocksDriver) ?? null;
    return {
      fault: fault ? await this.driverView(companyId, fault) : null,
      incoming: await this.incoming(companyId, user.userId),
    };
  }

  private async driverView(companyId: string, f: OpenFault) {
    const m = this.dataSource.manager;
    const cargo = await this.cargoOf(m, companyId, f.driverId);
    const pending = f.handoffs.filter((h) => h.status === 'pending');
    const rescuers = [];
    for (const id of new Set(pending.map((h) => h.toDriverId))) {
      const own = pending.filter((h) => h.toDriverId === id);
      const [person] = await m.query(`SELECT phone FROM users WHERE id = $1`, [
        id,
      ]);
      const from = await this.position(m, companyId, id);
      const to = await this.faultPoint(m, companyId, f);
      rescuers.push({
        driverId: id,
        name: own[0].toDriverName,
        phone: person?.phone ?? null,
        started: own.some((h) => h.startedAt),
        leg: from && to ? approxLeg(from, to) : null,
        orderIds: own.map((h) => h.orderId),
      });
    }
    const [ahead] = await m.query(
      `SELECT COUNT(*)::int AS n FROM orders
        WHERE company_id = $1 AND fulfillment_mode = 'workshop'
          AND ((driver_id = $2 AND (status = 'pending' OR (status = 'in_transit' AND pickup_in_van_at IS NULL))
                AND (pickup_scheduled_at IS NULL OR pickup_scheduled_at <= $3))
            OR (delivery_driver_id = $2 AND status = 'ready_for_delivery' AND workshop_released_at IS NULL
                AND (delivery_scheduled_at IS NULL OR delivery_scheduled_at <= $3)))`,
      [companyId, f.driverId, businessDayEdge(new Date(), 'end')],
    );
    const [company] = await m.query(
      `SELECT phone FROM companies WHERE id = $1`,
      [companyId],
    );
    const lastTaken = f.handoffs.filter((h) => h.status === 'taken').at(-1);
    return {
      id: f.id,
      kind: f.kind,
      decision: f.decision,
      note: f.note,
      vehicleName: f.vehicleName,
      plateNumber: f.plateNumber,
      reportedAt: f.createdAt.toISOString(),
      deskClosed: !!f.deskClosedAt,
      officePhone: company?.phone ?? null,
      cargo: cargo.map((c) => ({
        ...cargoView(c),
        rescued: pending.some((h) => h.orderId === c.id && h.leg === c.leg),
      })),
      ahead: Number(ahead?.n ?? 0),
      rescuers,
      taken: lastTaken
        ? {
            name: lastTaken.toDriverName,
            count: f.handoffs.filter((h) => h.status === 'taken').length,
            at: lastTaken.decidedAt?.toISOString() ?? null,
          }
        : null,
    };
  }

  private async incoming(companyId: string, driverId: string) {
    const m = this.dataSource.manager;
    const rows: {
      fault_id: string;
      order_id: string;
      leg: Leg;
      started_at: Date | null;
    }[] = await m.query(
      `SELECT fault_id, order_id, leg, started_at FROM cargo_handoffs
          WHERE company_id = $1 AND to_driver_id = $2 AND status = 'pending'`,
      [companyId, driverId],
    );
    if (rows.length === 0) return [];
    const faults = await openFaults(m, companyId);
    const out = [];
    for (const f of faults) {
      const own = rows.filter((r) => r.fault_id === f.id);
      if (!own.length) continue;
      const cargo = (await this.cargoOf(m, companyId, f.driverId)).filter((c) =>
        own.some((r) => r.order_id === c.id && r.leg === c.leg),
      );
      if (!cargo.length) continue;
      const [from] = await m.query(
        `SELECT full_name, phone FROM users WHERE id = $1`,
        [f.driverId],
      );
      const at = await this.faultPoint(m, companyId, f);
      const me = await this.position(m, companyId, driverId);
      const needScan = await Promise.all(
        cargo.map((c) => this.labels.required(c.id)),
      );
      out.push({
        faultId: f.id,
        fromName: from?.full_name ?? '',
        fromPhone: from?.phone ?? null,
        vehicleName: f.vehicleName,
        plateNumber: f.plateNumber,
        point: at,
        leg: me && at ? approxLeg(me, at) : null,
        started: own.some((r) => r.started_at),
        orders: cargo.map((c, i) => ({ ...cargoView(c), scan: needScan[i] })),
      });
    }
    return out;
  }

  async report(
    user: AuthUser,
    input: {
      kind: VehicleFaultKind;
      note?: string | null;
      lat?: number | null;
      lng?: number | null;
    },
  ) {
    const companyId = this.tenant.requireCompanyId();
    const note = input.note?.trim().replace(/\s+/g, ' ').slice(0, 300) || null;
    if (input.kind !== 'stuck' && !note) {
      throw new BadRequestException('Nima buzilganini yozing');
    }
    const now = new Date();
    await this.dataSource.transaction(async (m) => {
      // Ikki marta bosish ikkita nosozlik ochmasin.
      await m.query(`SELECT id FROM users WHERE id = $1 FOR UPDATE`, [
        user.userId,
      ]);
      const shift = await m.findOne(VehicleAssignment, {
        where: { companyId, driverId: user.userId, endedAt: IsNull() },
        select: ['id', 'vehicleId'],
      });
      const repo = m.getRepository(VehicleFault);
      if (input.kind === 'minor') {
        if (!shift) {
          throw new BadRequestException(
            'Avval qaysi mashinada ekaningizni belgilang',
          );
        }
      } else {
        await endOpenPause(m, companyId, user.userId);
        const open = (await openFaults(m, companyId, user.userId)).find(
          blocksDriver,
        );
        if (open) {
          // Xavfli edi, endi umuman yurmaydi: o'sha nosozlik davom etadi.
          if (input.kind === 'stuck' && open.kind === 'unsafe') {
            await repo.update(open.id, {
              kind: 'stuck',
              stuckAt: now,
              ...(note ? { note } : {}),
            });
          }
          return;
        }
      }
      // Mashina turgan joyida qoladi: nuqta HOZIR yoziladi, telefon keyin jim bo'lsa
      // ham hamkasbi qayerga borishini biladi.
      const at =
        input.lat != null && input.lng != null
          ? { lat: input.lat, lng: input.lng }
          : await this.position(m, companyId, user.userId);
      await repo.insert({
        companyId,
        vehicleId: shift?.vehicleId ?? null,
        driverId: user.userId,
        kind: input.kind,
        note,
        lat: at?.lat ?? null,
        lng: at?.lng ?? null,
        stuckAt: input.kind === 'stuck' ? now : null,
      });
    });
    if (input.kind !== 'minor') this.tellNow(companyId);
    return this.mine(user);
  }

  /** «Yo'ldaman» — hamkasbi kelayotganini ko'radi. */
  async start(user: AuthUser, faultId: string) {
    const companyId = this.tenant.requireCompanyId();
    const res = await this.dataSource
      .getRepository(CargoHandoff)
      .update(
        {
          companyId,
          faultId,
          toDriverId: user.userId,
          status: 'pending',
          startedAt: IsNull(),
        },
        { startedAt: new Date() },
      );
    if (res.affected) {
      await this.dataSource.transaction((m) =>
        this.trips.ensureStarted(m, companyId, user.userId),
      );
    }
    return this.mine(user);
  }

  /**
   * «Oldim»: belgilangan buyurtmalar oluvchiga o'tadi, qolgani eskisida qoladi
   * va ofisga qaytadi. Olib kelish haqi gilamni mijozdan olganniki bo'lib
   * qoladi (`pickup_collector_id`), yetkazish haqi mijozga topshirganniki.
   */
  async take(user: AuthUser, faultId: string, orderIds: string[]) {
    const companyId = this.tenant.requireCompanyId();
    const now = new Date();
    const wanted = new Set(orderIds);
    let fromId = '';
    let itemCount = 0;
    const takenNumbers: number[] = [];
    await this.dataSource.transaction(async (m) => {
      const rows = await m.find(CargoHandoff, {
        where: {
          companyId,
          faultId,
          toDriverId: user.userId,
          status: 'pending',
        },
        lock: { mode: 'pessimistic_write' },
      });
      if (!rows.length) {
        throw new BadRequestException(
          'Bu gilamlar endi sizga biriktirilmagan. Sahifani yangilang',
        );
      }
      fromId = rows[0].fromDriverId;
      const people = await this.names(m, [fromId, user.userId]);
      for (const row of rows) {
        if (!wanted.has(row.orderId)) {
          await m.update(CargoHandoff, row.id, {
            status: 'left',
            decidedAt: now,
          });
          continue;
        }
        const [order] = await m.find(Order, {
          where: { id: row.orderId, companyId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!order || !isStillAboard(order, row.leg, fromId)) {
          throw new BadRequestException(
            `№ ${order?.orderNumber ?? ''} endi bu mashinada emas. Sahifani yangilang`,
          );
        }
        const proof = await this.labels.assertOrderProof(
          order.id,
          'handoff',
          user,
        );
        await this.move(m, order, row.leg, user, people);
        await this.labels.consume(m, proof);
        await m.update(CargoHandoff, row.id, {
          status: 'taken',
          decidedAt: now,
        });
        itemCount += await m.count(OrderItem, {
          where: { orderId: order.id, companyId },
        });
        takenNumbers.push(order.orderNumber);
      }
      if (takenNumbers.length)
        await this.trips.ensureStarted(m, companyId, user.userId);
    });
    if (takenNumbers.length) {
      await this.trips.endIfVanEmpty(companyId, fromId);
      const me = await this.recipients.actorById(companyId, user.userId);
      await this.tellDriver(companyId, fromId, user.userId, {
        type: 'vehicle_rescue_done',
        title: `${me.name} gilamlarni oldi`,
        body: `Buyurtmalar: ${numbers(takenNumbers)} · Endi ular sizning hisobingizda emas`,
        data: { employee: me.name, orders: numbers(takenNumbers) },
      });
    }
    this.tellNow(companyId);
    return {
      taken: takenNumbers.length,
      items: itemCount,
      ...(await this.mine(user)),
    };
  }

  private async move(
    m: EntityManager,
    order: Order,
    leg: Leg,
    user: AuthUser,
    people: Map<string, string>,
  ) {
    const now = new Date();
    const fromId = (
      leg === 'pickup' ? order.driverId : order.deliveryDriverId
    )!;
    if (leg === 'pickup') {
      await m.update(Order, order.id, {
        driverId: user.userId,
        pickupCollectorId: order.pickupCollectorId ?? fromId,
        pickupAssignSource: 'manual',
        pickupDriverAssignedAt: now,
        pickupStopRank: null,
      });
    } else {
      // Bir qismi topshirilgan buyurtma ochiq qoladi — `reschedule` bilan bir qoida.
      const partly = await m.exists(OrderItem, {
        where: {
          orderId: order.id,
          companyId: order.companyId,
          itemStatus: OrderLifecycleStatus.COMPLETED,
        },
      });
      const release =
        order.status === OrderLifecycleStatus.OUT_FOR_DELIVERY && !partly;
      if (release) {
        // «Yo'lda» eski haydovchiniki edi, yangisi o'zi «Yo'ldaman» bosadi.
        await m.update(
          OrderItem,
          {
            orderId: order.id,
            companyId: order.companyId,
            itemStatus: OrderLifecycleStatus.OUT_FOR_DELIVERY,
          },
          { itemStatus: OrderLifecycleStatus.READY_FOR_DELIVERY },
        );
      }
      await m.update(Order, order.id, {
        deliveryDriverId: user.userId,
        deliveryAssignSource: 'manual',
        deliveryDriverAssignedAt: now,
        deliveryStopRank: null,
        ...(release
          ? {
              status: OrderLifecycleStatus.READY_FOR_DELIVERY,
              deliveryEnRouteAt: null,
            }
          : {}),
      });
    }
    await this.activityLog.log(
      {
        orderId: order.id,
        activityType:
          leg === 'pickup'
            ? OrderActivityType.PICKUP_DRIVER_ASSIGNED
            : OrderActivityType.DELIVERY_DRIVER_ASSIGNED,
        performedById: user.userId,
        performedByRole: user.role,
        metadata: {
          phase: leg,
          driverId: user.userId,
          driverName: people.get(user.userId) ?? null,
          previousDriverId: fromId,
          previousDriverName: people.get(fromId) ?? null,
          cargoHandoff: true,
        },
      },
      m,
    );
  }

  // ===== Ofis =====

  /** Mashinadagi buyurtmalarni kim olishini tanlash (qayta tanlasa — almashadi). */
  async assignCargo(user: AuthUser, faultId: string, toDriverId: string) {
    const companyId = this.tenant.requireCompanyId();
    const fault = await this.requireFault(companyId, faultId);
    if (fault.kind !== 'stuck' || fault.driverFreedAt) {
      throw new BadRequestException(
        'Bu mashinadagi gilamlarni o‘tkazish shart emas. Sahifani yangilang',
      );
    }
    if (toDriverId === fault.driverId) {
      throw new BadRequestException('Boshqa haydovchini tanlang');
    }
    await this.support.assertAssignableDriver(toDriverId);
    await this.payReadiness.assertCanWork(companyId, [toDriverId], user.userId);
    if (
      (await openFaults(this.dataSource.manager, companyId, toDriverId)).some(
        blocksDriver,
      )
    ) {
      throw new BadRequestException('Bu haydovchining mashinasi ham buzilgan');
    }
    const before = new Set(
      fault.handoffs
        .filter((h) => h.status === 'pending')
        .map((h) => h.toDriverId),
    );
    const cargo = await this.dataSource.transaction(async (m) => {
      await m.query(`SELECT id FROM vehicle_faults WHERE id = $1 FOR UPDATE`, [
        faultId,
      ]);
      const rows = await this.cargoOf(m, companyId, fault.driverId);
      if (!rows.length)
        throw new BadRequestException('Mashinada gilam qolmagan');
      const same = await m.countBy(CargoHandoff, {
        companyId,
        orderId: In(rows.map((r) => r.id)),
        toDriverId,
        status: 'pending',
      });
      // Ikki marta bosildi: yo'lga chiqqan odamga yangi vazifa va xabar kerak emas.
      if (same === rows.length) return [];
      await m.update(
        CargoHandoff,
        { companyId, orderId: In(rows.map((r) => r.id)), status: 'pending' },
        { status: 'cancelled', decidedAt: new Date() },
      );
      await m.insert(
        CargoHandoff,
        rows.map((r) => ({
          companyId,
          faultId,
          orderId: r.id,
          leg: r.leg,
          fromDriverId: fault.driverId,
          toDriverId,
          createdById: user.userId,
        })),
      );
      await m.update(VehicleFault, faultId, { deskClosedAt: null });
      return rows;
    });
    if (!cargo.length) return { count: 0 };
    const people = await this.names(this.dataSource.manager, [
      toDriverId,
      fault.driverId,
    ]);
    before.delete(toDriverId);
    for (const id of before) {
      await this.tellDriver(companyId, id, user.userId, {
        type: 'vehicle_rescue_cancelled',
        title: `${people.get(fault.driverId)} yoniga bormaysiz`,
        body: 'Gilamlarni boshqa haydovchi oladi',
        data: { employee: people.get(fault.driverId) },
      });
    }
    await this.tellDriver(companyId, fault.driverId, user.userId, {
      type: 'vehicle_rescue_coming',
      title: `Gilamlarni ${people.get(toDriverId)} oladi`,
      body: 'Joyingizda kuting · U «Oldim» demaguncha gilamlar sizning hisobingizda',
      data: { employee: people.get(toDriverId) },
    });
    this.tellNow(companyId);
    return { count: cargo.length };
  }

  /** Beradigan odam yo'q, hamma mijozga yangi vaqt berildi — ofis ishi tugadi. */
  async closeDesk(faultId: string) {
    const companyId = this.tenant.requireCompanyId();
    await this.requireFault(companyId, faultId);
    await this.dataSource
      .getRepository(VehicleFault)
      .update({ id: faultId, companyId }, { deskClosedAt: new Date() });
    return { ok: true };
  }

  // ===== Mashina uchun javobgar =====

  async decide(
    user: AuthUser,
    faultId: string,
    decision: VehicleFaultDecision,
  ) {
    const companyId = this.tenant.requireCompanyId();
    const now = new Date();
    const fault = await this.requireFault(companyId, faultId);
    const res = await this.dataSource.getRepository(VehicleFault).update(
      {
        id: faultId,
        companyId,
        kind: 'unsafe',
        decision: IsNull(),
        fixedAt: IsNull(),
      },
      {
        decision,
        decidedById: user.userId,
        decidedAt: now,
        stuckAt: now,
        ...(decision === 'stop' ? { kind: 'stuck' as const } : {}),
      },
    );
    if (!res.affected)
      throw new BadRequestException('Bu savolga allaqachon javob berilgan');
    if (decision === 'return') {
      await this.dataSource.query(
        `UPDATE driver_trips SET returning_at = now(), return_reason = 'other'
          WHERE company_id = $1 AND driver_id = $2 AND ended_at IS NULL AND returning_at IS NULL`,
        [companyId, fault.driverId],
      );
    }
    const me = await this.recipients.actorById(companyId, user.userId);
    const who = `Javob bergan: ${actorLabelUz(me.role, me.name)}`;
    await this.tellDriver(companyId, fault.driverId, user.userId, {
      type:
        decision === 'stop' ? 'vehicle_unsafe_stop' : 'vehicle_unsafe_return',
      title:
        decision === 'stop'
          ? 'Mashinani haydamang, to‘xtang'
          : 'Sekin tsexga qayting',
      body:
        decision === 'stop'
          ? `${who} · Gilamlarni kim olishini ofis aytadi`
          : `${who} · Qolgan manzillarni ofis boshqasiga beradi`,
      data: {
        employee: me.name,
        ...(me.role ? { employeeRole: me.role } : {}),
      },
    });
    this.tellNow(companyId);
    return { ok: true };
  }

  /**
   * «Tuzaldi». Haydovchi faqat O'ZI aytgan nosozlikni yopadi; huquqli odam —
   * istalganini (controller tekshiradi).
   */
  async fix(user: AuthUser, faultId: string, anyFault: boolean) {
    const companyId = this.tenant.requireCompanyId();
    const fault = await this.requireFault(companyId, faultId);
    if (!anyFault && fault.driverId !== user.userId) {
      throw new ForbiddenException('Bu nosozlikni siz yozmagansiz');
    }
    const now = new Date();
    const waiting = [
      ...new Set(
        fault.handoffs
          .filter((h) => h.status === 'pending')
          .map((h) => h.toDriverId),
      ),
    ];
    await this.dataSource.transaction(async (m) => {
      await m.update(VehicleFault, faultId, {
        fixedAt: now,
        fixedById: user.userId,
      });
      await m.update(
        CargoHandoff,
        { faultId, status: 'pending' },
        { status: 'cancelled', decidedAt: now },
      );
    });
    const people = await this.names(this.dataSource.manager, [fault.driverId]);
    for (const id of waiting) {
      await this.tellDriver(companyId, id, user.userId, {
        type: 'vehicle_rescue_cancelled',
        title: `${people.get(fault.driverId)} yoniga bormaysiz`,
        body: 'Mashina tuzaldi, gilamlarni o‘zi olib ketadi',
        data: {
          msg: 'vehicle_rescue_cancelled_fixed',
          employee: people.get(fault.driverId),
        },
      });
    }
    return { ok: true };
  }

  // ===== Yordamchilar =====

  private async requireFault(
    companyId: string,
    id: string,
  ): Promise<OpenFault> {
    const fault = (await openFaults(this.dataSource.manager, companyId)).find(
      (f) => f.id === id,
    );
    if (!fault)
      throw new NotFoundException(
        'Nosozlik topilmadi yoki allaqachon tuzatilgan',
      );
    return fault;
  }

  /** Mashinadagi buyurtmalar — `isCargo` bilan bir xil qadamlar. */
  private cargoOf(
    m: EntityManager,
    companyId: string,
    driverId: string,
  ): Promise<CargoRow[]> {
    return m.query(
      `SELECT o.id, x.leg, o.order_number, c.full_name AS customer_name,
              (SELECT COUNT(*) FROM order_items i
                WHERE i.order_id = o.id AND i.item_status NOT IN ('cancelled', 'lost')) AS items
         FROM orders o
         JOIN customers c ON c.id = o.customer_id
         CROSS JOIN LATERAL (VALUES
           ('pickup', o.driver_id = $2 AND o.pickup_mode = 'driver' AND o.status = 'in_transit'
                      AND o.pickup_in_van_at IS NOT NULL),
           ('delivery', o.delivery_driver_id = $2 AND o.delivery_mode = 'driver'
                      AND o.status IN ('ready_for_delivery', 'out_for_delivery')
                      AND o.workshop_released_at IS NOT NULL AND o.return_handed_at IS NULL)
         ) AS x(leg, aboard)
        WHERE o.company_id = $1 AND o.fulfillment_mode = 'workshop' AND x.aboard
        ORDER BY o.order_number`,
      [companyId, driverId],
    );
  }

  private async names(
    m: EntityManager,
    ids: string[],
  ): Promise<Map<string, string>> {
    const rows: { id: string; full_name: string }[] = await m.query(
      `SELECT id, full_name FROM users WHERE id = ANY($1::uuid[])`,
      [ids],
    );
    return new Map(rows.map((r) => [r.id, r.full_name]));
  }

  private async faultPoint(m: EntityManager, companyId: string, f: OpenFault) {
    if (f.lat != null && f.lng != null) return { lat: f.lat, lng: f.lng };
    return this.position(m, companyId, f.driverId);
  }

  private async position(
    m: EntityManager,
    companyId: string,
    driverId: string,
  ) {
    const rows: { lat: number; lng: number }[] = await m.query(
      `SELECT lat, lng FROM (
         SELECT v.last_lat AS lat, v.last_lng AS lng, v.last_fix_at AS at
           FROM vehicle_assignments a JOIN vehicles v ON v.id = a.vehicle_id
          WHERE a.company_id = $1 AND a.driver_id = $2 AND a.ended_at IS NULL
            AND v.last_fix_at > now() - ${POSITION_MAX_AGE}
         UNION ALL
         (SELECT lat, lng, recorded_at FROM driver_location_points
           WHERE company_id = $1 AND user_id = $2 AND recorded_at > now() - ${POSITION_MAX_AGE}
           ORDER BY recorded_at DESC LIMIT 1)
       ) x WHERE lat IS NOT NULL ORDER BY at DESC LIMIT 1`,
      [companyId, driverId],
    );
    return rows[0]
      ? { lat: Number(rows[0].lat), lng: Number(rows[0].lng) }
      : null;
  }

  /**
   * Skan 5 daqiqada bir yuradi, yo'lda qolgan odam esa hozir kutyapti. Xabarni
   * skanning o'zi yuboradi: matn, «kimda» va takrorlanmaslik bitta joyda.
   */
  private tellNow(companyId: string) {
    void this.attention.scanCompany(companyId).catch((err) => {
      this.logger.error('Nosozlik xabari yuborilmadi', err as Error);
    });
  }

  private async tellDriver(
    companyId: string,
    recipientId: string,
    actorId: string,
    n: {
      type: string;
      title: string;
      body: string;
      data: Record<string, unknown>;
    },
  ) {
    try {
      await this.notifications.deliver(
        companyId,
        [
          {
            recipientId,
            category: NotificationCategory.TASK,
            type: n.type,
            title: n.title,
            body: n.body,
            data: { msg: n.type, url: '/tasks', ...n.data },
          },
        ],
        [],
        actorId,
      );
    } catch (err) {
      this.logger.warn(
        `Nosozlik xabari yuborilmadi: ${(err as Error).message}`,
      );
    }
  }
}

const cargoView = (c: CargoRow) => ({
  orderId: c.id,
  leg: c.leg,
  orderNumber: Number(c.order_number),
  customerName: c.customer_name,
  items: Number(c.items),
});

const numbers = (list: number[]) => list.map((n) => `№ ${n}`).join(', ');

function isStillAboard(o: Order, leg: Leg, driverId: string): boolean {
  if (leg === 'pickup') {
    return (
      o.driverId === driverId &&
      o.status === OrderLifecycleStatus.IN_TRANSIT &&
      !!o.pickupInVanAt
    );
  }
  return (
    o.deliveryDriverId === driverId &&
    !!o.workshopReleasedAt &&
    !o.returnHandedAt &&
    (o.status === OrderLifecycleStatus.READY_FOR_DELIVERY ||
      o.status === OrderLifecycleStatus.OUT_FOR_DELIVERY)
  );
}
