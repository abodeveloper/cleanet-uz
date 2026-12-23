import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, LessThan } from 'typeorm';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { TenantService } from '../../common/services/tenant.service';
import { NotificationCategory, UserRole } from '../../common/enums';
import {
  effectiveAssignSource,
  handBackBlock,
  TRANSFER_REQUEST_TTL_MINUTES,
  type RouteLeg,
} from '../../common/settings/dispatch-rules';
import { OrderTransferRequest } from '../../entities/order-transfer-request.entity';
import { User } from '../../entities/user.entity';
import { OrderDeliveryService } from '../orders/order-delivery.service';
import { OrderIntakeService } from '../orders/order-intake.service';
import { driverPresenceMap } from '../operations/driver-presence.query';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import { actorLabelUz } from '../notifications/notification-actor';
import { OrderDispatchService, type DispatchCandidate } from './order-dispatch.service';

/**
 * Haydovchidan haydovchiga BERISH — so'rov bilan, oluvchi «Qabul qildim»
 * demaguncha buyurtma beruvchida qoladi (pul topshirish va mashina
 * almashinuvi naqshi). Faqat gilam hali qo'lga olinmagan bo'lsa
 * (`handBackBlock`): olib kelishda «Yo'ldaman» gacha, yetkazishda gilam
 * javonda. Dispetcher biriktirganini haydovchi bera olmaydi.
 * Haydovchi boshqasidan buyurtma SO'RAY olmaydi (ATAYLAB yo'q — ish
 * «tortib olish» bahsiga aylanardi).
 */
@Injectable()
export class OrderTransferService {
  private readonly logger = new Logger(OrderTransferService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly tenantService: TenantService,
    private readonly dispatch: OrderDispatchService,
    private readonly intake: OrderIntakeService,
    private readonly delivery: OrderDeliveryService,
    private readonly notifications: NotificationsService,
    private readonly recipients: NotificationRecipientsService,
  ) {}

  private repo() {
    return this.dataSource.getRepository(OrderTransferRequest);
  }

  /** Menga kelgan va men yuborgan ochiq so'rovlar. */
  async mine(user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const rows: Array<Record<string, any>> = await this.dataSource.query(
      `SELECT r.id, r.order_id, r.leg, r.from_driver_id, r.to_driver_id, r.note,
              r.created_at, r.expires_at, o.order_number,
              c.full_name AS customer_name, c.address,
              fu.full_name AS from_name, tu.full_name AS to_name
         FROM order_transfer_requests r
         JOIN orders o ON o.id = r.order_id
         JOIN customers c ON c.id = o.customer_id
         JOIN users fu ON fu.id = r.from_driver_id
         JOIN users tu ON tu.id = r.to_driver_id
        WHERE r.company_id = $1 AND r.status = 'pending' AND r.expires_at > now()
          AND (r.from_driver_id = $2 OR r.to_driver_id = $2)
          -- Buyurtma shu orada boshqa yo'l bilan o'tgan bo'lsa taklif ko'rinmaydi.
          AND (CASE r.leg WHEN 'pickup' THEN o.driver_id ELSE o.delivery_driver_id END) = r.from_driver_id
        ORDER BY r.created_at`,
      [companyId, user.userId],
    );
    const map = (r: Record<string, any>) => ({
      id: r.id,
      orderId: r.order_id,
      orderNumber: Number(r.order_number),
      leg: r.leg as RouteLeg,
      customerName: r.customer_name ?? null,
      address: r.address ?? null,
      fromName: r.from_name,
      toName: r.to_name,
      note: r.note ?? null,
      createdAt: new Date(r.created_at).toISOString(),
      expiresAt: new Date(r.expires_at).toISOString(),
    });
    return {
      incoming: rows.filter((r) => r.to_driver_id === user.userId).map(map),
      outgoing: rows.filter((r) => r.from_driver_id === user.userId).map(map),
    };
  }

  /**
   * Kimga berish mumkin — bugun ishdagi haydovchilar, tavsiya tartibida
   * (reysiga qo'shilsa qancha qo'shimcha yo'l, kim kechikadi).
   */
  async targets(orderId: string, leg: RouteLeg, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const cand = await this.ownCandidate(companyId, orderId, leg, user);
    this.assertCanGive(cand);
    const all = await this.dispatch.suggestions(orderId, leg);
    return {
      hasLocation: all.hasLocation,
      overdue: all.overdue,
      laterDay: all.laterDay,
      // Qabul qila olmaydiganlar (ish haqi rejasi yo'q, bu buyurtmani
      // qaytargan) ro'yxatga chiqmaydi — taklif baribir yiqilardi.
      options: all.options.filter(
        (o) =>
          o.driverId !== user.userId &&
          o.presence === 'working' &&
          o.skip !== 'not_ready' &&
          o.skip !== 'declined',
      ),
    };
  }

  async create(
    orderId: string,
    input: { leg: RouteLeg; toDriverId: string; note?: string | null },
    user: AuthUser,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const cand = await this.ownCandidate(companyId, orderId, input.leg, user);
    this.assertCanGive(cand);
    if (input.toDriverId === user.userId) {
      throw new BadRequestException('O‘zingizga berib bo‘lmaydi');
    }
    const to = await this.dataSource.getRepository(User).findOne({
      where: { id: input.toDriverId, companyId, isActive: true },
      select: ['id', 'fullName', 'role'],
    });
    if (!to || to.role !== UserRole.DRIVER) {
      throw new BadRequestException('Haydovchi topilmadi');
    }
    const presence = await driverPresenceMap(this.dataSource.manager, companyId);
    if (presence.get(to.id) !== 'working') {
      throw new BadRequestException(`${to.fullName} bugun ishda emas`);
    }
    const open = await this.repo().findOne({
      where: { orderId, leg: input.leg, status: 'pending' },
    });
    if (open && open.expiresAt > new Date()) {
      throw new BadRequestException('Bu buyurtma allaqachon taklif qilingan — javobni kuting');
    }
    if (open) await this.repo().update({ id: open.id }, { status: 'expired', decidedAt: new Date() });
    const note = input.note?.trim() || null;
    const row = await this.repo().save(
      this.repo().create({
        companyId,
        orderId,
        leg: input.leg,
        fromDriverId: user.userId,
        toDriverId: to.id,
        note,
        status: 'pending',
        expiresAt: new Date(Date.now() + TRANSFER_REQUEST_TTL_MINUTES * 60_000),
      }),
    );
    const from = await this.recipients.actorById(companyId, user.userId);
    await this.notifySafely(companyId, to.id, user.userId, {
      type: 'order_transfer_request',
      msg: 'order_transfer_request',
      title: `${actorLabelUz(from.role, from.name)} sizga № ${cand.orderNumber} ni bermoqchi`,
      body: [
        cand.customerName ? `Mijoz: ${cand.customerName}` : null,
        note ? `Izoh: ${note}` : null,
        `«Qabul qildim» yoki «Rad etish» — ${TRANSFER_REQUEST_TTL_MINUTES} daqiqa ichida.`,
      ],
      cand,
      extra: {
        ...(from.role ? { actorRole: from.role } : {}),
        ...(from.name ? { actorName: from.name } : {}),
        ...(note ? { returnNote: note } : {}),
        url: '/tasks',
      },
    });
    return { id: row.id };
  }

  /**
   * Qabul — buyurtma ODDIY tayinlash yo'li bilan o'tadi (qoida, jurnal,
   * «sizdan olindi — endi Sardor» xabari bir xil). Holat qayta tekshiriladi:
   * shu orada gilam qo'lga olingan yoki dispetcher boshqasiga bergan bo'lishi
   * mumkin.
   */
  async accept(id: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const req = await this.pending(companyId, id);
    if (req.toDriverId !== user.userId) throw new ForbiddenException('Bu taklif sizga emas');
    const cand = await this.dispatch.loadCandidate(companyId, req.orderId, req.leg as RouteLeg);
    if (!cand || cand.driverId !== req.fromDriverId || !cand.free) {
      await this.repo().update({ id }, { status: 'cancelled', decidedAt: new Date() });
      throw new BadRequestException('Buyurtma o‘zgargan — taklif amalda emas');
    }
    const fromName = (await this.recipients.actorById(companyId, req.fromDriverId)).name;
    const meta = { transferFromId: req.fromDriverId, transferFromName: fromName ?? null };
    if (req.leg === 'pickup') {
      await this.intake.assignDriver(req.orderId, { driverId: user.userId }, user, {
        source: 'claim',
        metadata: meta,
      });
    } else {
      await this.delivery.assignDeliveryDriver(
        req.orderId,
        { deliveryDriverId: user.userId },
        user,
        { source: 'claim', metadata: meta },
      );
    }
    await this.repo().update({ id }, { status: 'accepted', decidedAt: new Date() });
    return { ok: true };
  }

  async reject(id: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const req = await this.pending(companyId, id);
    if (req.toDriverId !== user.userId) throw new ForbiddenException('Bu taklif sizga emas');
    await this.repo().update({ id }, { status: 'rejected', decidedAt: new Date() });
    const cand = await this.dispatch.loadCandidate(companyId, req.orderId, req.leg as RouteLeg);
    const me = await this.recipients.actorById(companyId, user.userId);
    if (cand) {
      await this.notifySafely(companyId, req.fromDriverId, user.userId, {
        type: 'order_transfer_answered',
        msg: 'order_transfer_rejected',
        title: `${actorLabelUz(me.role, me.name)} № ${cand.orderNumber} ni olmadi`,
        body: ['Buyurtma sizda qoldi.'],
        cand,
        extra: {
          ...(me.role ? { actorRole: me.role } : {}),
          ...(me.name ? { actorName: me.name } : {}),
        },
      });
    }
    return { ok: true };
  }

  async cancel(id: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const req = await this.pending(companyId, id);
    if (req.fromDriverId !== user.userId) throw new ForbiddenException('Bu taklif sizniki emas');
    await this.repo().update({ id }, { status: 'cancelled', decidedAt: new Date() });
    return { ok: true };
  }

  /** Javobsiz qolganlar eskiradi — beruvchiga «buyurtma sizda qoldi». */
  async expireDue(): Promise<number> {
    const due = await this.repo().find({
      where: { status: 'pending', expiresAt: LessThan(new Date()) },
      take: 100,
    });
    let n = 0;
    for (const req of due) {
      const res = await this.repo().update(
        { id: req.id, status: 'pending' },
        { status: 'expired', decidedAt: new Date() },
      );
      if (!res.affected) continue;
      n += 1;
      const cand = await this.dispatch.loadCandidate(
        req.companyId,
        req.orderId,
        req.leg as RouteLeg,
      );
      if (!cand || cand.driverId !== req.fromDriverId) continue;
      const to = await this.recipients.actorById(req.companyId, req.toDriverId);
      await this.notifySafely(req.companyId, req.fromDriverId, null, {
        type: 'order_transfer_answered',
        msg: 'order_transfer_expired',
        title: `№ ${cand.orderNumber} ni berish taklifiga javob bo‘lmadi`,
        body: [`${actorLabelUz(to.role, to.name)} javob bermadi`, 'Buyurtma sizda qoldi.'],
        cand,
        extra: {
          ...(to.role ? { actorRole: to.role } : {}),
          ...(to.name ? { actorName: to.name } : {}),
        },
      });
    }
    return n;
  }

  private async pending(companyId: string, id: string) {
    const req = await this.repo().findOne({ where: { id, companyId } });
    if (!req) throw new NotFoundException('Taklif topilmadi');
    if (req.status !== 'pending' || req.expiresAt <= new Date()) {
      throw new BadRequestException('Taklif endi amalda emas');
    }
    return req;
  }

  private async ownCandidate(
    companyId: string,
    orderId: string,
    leg: RouteLeg,
    user: AuthUser,
  ): Promise<DispatchCandidate> {
    const cand = await this.dispatch.loadCandidate(companyId, orderId, leg);
    if (!cand) throw new NotFoundException('Buyurtma topilmadi');
    if (cand.driverId !== user.userId) throw new ForbiddenException('Bu buyurtma sizda emas');
    return cand;
  }

  private assertCanGive(cand: DispatchCandidate) {
    const block = handBackBlock({
      leg: cand.leg,
      pickupPending: cand.free,
      deliveryOnShelf: cand.free,
      source: effectiveAssignSource(cand.driverId, cand.source),
    });
    if (block === 'pinned') {
      throw new ForbiddenException(
        'Bu buyurtmani dispetcher biriktirgan — boshqaga berish uchun dispetcherga so‘rov yuboring',
      );
    }
    if (block === 'moving') {
      throw new BadRequestException(
        'Buyumlar qo‘lingizda yoki mijozga yo‘l olgansiz — boshqaga faqat dispetcher beradi',
      );
    }
  }

  /** Xabar xatosi amalni yiqitmaydi — taklif allaqachon yozilgan. */
  private async notifySafely(
    companyId: string,
    recipientId: string,
    actorId: string | null,
    m: {
      type: string;
      msg: string;
      title: string;
      body: (string | null)[];
      cand: DispatchCandidate;
      extra?: Record<string, unknown>;
    },
  ) {
    try {
      await this.notifications.deliver(
        companyId,
        [
          {
            recipientId,
            category: NotificationCategory.TASK,
            type: m.type,
            title: m.title,
            body: m.body.filter(Boolean).join(' · ') || null,
            data: {
              msg: m.msg,
              orderId: m.cand.id,
              orderNumber: m.cand.orderNumber,
              url: '/tasks',
              phase: m.cand.leg,
              ...(m.cand.customerName ? { customerName: m.cand.customerName } : {}),
              ...m.extra,
            },
          },
        ],
        [],
        actorId,
      );
    } catch (err) {
      this.logger.warn(`Taklif xabari yuborilmadi: ${(err as Error).message}`);
    }
  }
}
