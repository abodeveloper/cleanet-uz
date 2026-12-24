import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, Repository } from 'typeorm';
import {
  OrderFulfillmentMode,
  OrderLifecycleStatus,
  OrderType,
} from '../../../common/enums';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { OrderPromiseService } from '../../../common/services/order-promise.service';
import { businessDayAtHour } from '../../../common/utils/business-time.util';
import { Order } from '../../../entities/order.entity';
import { QualityComplaint } from '../../../entities/quality-complaint.entity';
import { QualityComplaintsService } from '../../follow-ups/quality-complaints.service';
import { OrdersService } from '../../orders/orders.service';
import type {
  AssistantActionProposal,
  AssistantActionResult,
  ChangeOrderParams,
  CloseComplaintParams,
  OpenComplaintParams,
  ProposeOutcome,
} from './assistant-actions';
import type {
  ComplaintCloseRequest,
  OrderChangeRequest,
} from './order-change-rules';

import {
  AssistantCustomerFinderService,
  customerLabel,
} from './assistant-customer-finder.service';
import type { ComplaintOpenRequest } from './complaint-open-rules';
import { nameTokens } from './order-action-rules';

type Sign = (
  type: 'change_order' | 'close_complaint',
  params: ChangeOrderParams | CloseComplaintParams,
) => Promise<AssistantActionProposal>;

const none = (reason: string): ProposeOutcome => ({
  proposals: [],
  rejected: [reason],
});

/**
 * Muddat, tur va shikoyat — ekrandagi O'SHA servislar (`updateOrderByAdmin`,
 * `QualityComplaintsService.resolve`): narx, jurnal va xabar ham o'sha yo'ldan.
 */
@Injectable()
export class AssistantChangeActionsService {
  constructor(
    @InjectRepository(Order) private readonly orderRepo: Repository<Order>,
    private readonly orders: OrdersService,
    private readonly promise: OrderPromiseService,
    private readonly complaints: QualityComplaintsService,
    private readonly finder: AssistantCustomerFinderService,
  ) {}

  private find(where: { id?: string; orderNumber?: number }, user: AuthUser) {
    return this.orderRepo.findOne({
      where: { ...where, companyId: user.companyId! },
      relations: { customer: true },
    });
  }

  /** `updateOrderByAdmin` bilan bir chegara — karta bosilganda xato chiqmasin. */
  private blocked(order: Order, kind: OrderChangeRequest['kind']) {
    if (order.status === OrderLifecycleStatus.COMPLETED) {
      return 'buyurtma yopilgan';
    }
    if (order.status === OrderLifecycleStatus.CANCELLED) {
      return 'buyurtma bekor qilingan';
    }
    if (order.fulfillmentMode === OrderFulfillmentMode.ON_SITE) {
      return kind === 'type'
        ? 'joyida yuvishda standart yoki tezkor tur yo‘q'
        : 'joyida yuvishda muddat tashrif vaqtining o‘zi, tashrif vaqtini ko‘chiring';
    }
    if (kind === 'deadline' && order.readyAt) {
      return 'buyumlar allaqachon tayyor. Yetkazish vaqti kerak bo‘lsa, «yetkazish vaqtini … ga ko‘chir» deb yozing';
    }
    return null;
  }

  async proposeChange(
    num: number,
    req: OrderChangeRequest,
    user: AuthUser,
    sign: Sign,
  ): Promise<ProposeOutcome> {
    const order = await this.find({ orderNumber: num }, user);
    if (!order) return none(`№\u00a0${num} buyurtma topilmadi`);
    const why = this.blocked(order, req.kind);
    if (why) return none(`№\u00a0${num} ni o‘zgartirib bo‘lmaydi: ${why}`);
    const base = {
      orderId: order.id,
      orderNumber: order.orderNumber,
      customerName: order.customer?.fullName ?? null,
    };
    if (req.kind === 'type') {
      if ((order.orderType ?? OrderType.STANDARD) === (req.to as OrderType)) {
        return none(
          `№\u00a0${num} allaqachon ${req.to === 'express' ? 'tezkor' : 'standart'}`,
        );
      }
      return {
        proposals: [
          await sign('change_order', {
            ...base,
            change: 'type',
            orderType: req.to,
          }),
        ],
        rejected: [],
      };
    }
    if (req.past) return none('Bu muddat o‘tib ketgan yoki bunday sana yo‘q');
    if (req.addDays && !order.promisedAt) {
      return none(
        `№\u00a0${num} da hozir muddat yo‘q, sanani ayting (masalan «№\u00a0${num} muddatini 28-dekabrga sur»)`,
      );
    }
    if (!req.window && !req.addDays) {
      return none(
        `Yangi muddat aytilmagan (masalan «№\u00a0${num} muddatini 28-dekabrga sur»)`,
      );
    }
    const at = req.window
      ? await this.deadlineOf(req.window, user.companyId!)
      : new Date(order.promisedAt!.getTime() + req.addDays! * 86_400_000);
    if (at <= new Date()) return none('Bu muddat o‘tib ketgan');
    if (order.promisedAt && order.promisedAt.getTime() === at.getTime()) {
      return none(`№\u00a0${num} muddati allaqachon shunday`);
    }
    return {
      proposals: [
        await sign('change_order', {
          ...base,
          change: 'deadline',
          deadline: at.toISOString(),
          before: order.promisedAt?.toISOString() ?? null,
        }),
      ],
      rejected: [],
    };
  }

  /** Faqat kun aytilsa — korxona sozlamasidagi tayyor bo'lish soati. */
  private async deadlineOf(
    w: NonNullable<Extract<OrderChangeRequest, { kind: 'deadline' }>['window']>,
    companyId: string,
  ): Promise<Date> {
    if (w.kind !== 'day') return w.end ?? w.at;
    const { promiseHour } = await this.promise.rules(companyId);
    return businessDayAtHour(w.at, 0, promiseHour);
  }

  async confirmChange(
    p: ChangeOrderParams,
    user: AuthUser,
  ): Promise<AssistantActionResult> {
    const order = await this.find({ id: p.orderId }, user);
    if (!order) throw new BadRequestException('Buyurtma topilmadi');
    const why = this.blocked(order, p.change);
    if (why) {
      throw new BadRequestException(
        `Buyurtma holati o‘zgardi: ${why}. Qayta so‘rang`,
      );
    }
    await this.orders.updateOrderByAdmin(
      p.orderId,
      p.change === 'type'
        ? { orderType: p.orderType as OrderType }
        : { promisedAt: p.deadline },
      user,
    );
    return {
      ok: true,
      type: 'change_order',
      orderNumber: p.orderNumber,
      change: p.change,
      ...(p.change === 'type'
        ? { orderType: p.orderType }
        : { deadline: p.deadline }),
    };
  }

  async proposeClose(
    num: number,
    req: ComplaintCloseRequest,
    user: AuthUser,
    sign: Sign,
  ): Promise<ProposeOutcome> {
    const order = await this.find({ orderNumber: num }, user);
    if (!order) return none(`№\u00a0${num} buyurtma topilmadi`);
    const open = await this.openOf(order.id, user);
    if (!open) return none(`№\u00a0${num} da ochiq shikoyat yo‘q`);
    if (!req.resolution) {
      return none(
        `Shikoyat qanday hal bo‘lgani aytilmagan: qayta yuvildi, chegirma berildi, uzr so‘raldi yoki asossiz (masalan «№\u00a0${num} shikoyatini yop: qayta yuvib berdik»)`,
      );
    }
    if (req.resolution === 'unfounded' && !req.note) {
      return none(
        `Asossiz deb yopish uchun izoh kerak (masalan «№\u00a0${num} shikoyatini asossiz deb yop: dog‘ qabulda ham bor edi»)`,
      );
    }
    return {
      proposals: [
        await sign('close_complaint', {
          complaintId: open.id,
          orderNumber: order.orderNumber,
          customerName: order.customer?.fullName ?? null,
          resolution: req.resolution,
          note: req.note,
        }),
      ],
      rejected: [],
    };
  }

  /** Raqam aytilsa — o'sha; aks holda mijozning buyurtmasi (yagona bo'lsa). */
  async proposeOpen(
    r: ComplaintOpenRequest,
    user: AuthUser,
    sign: (p: OpenComplaintParams) => Promise<AssistantActionProposal>,
  ): Promise<ProposeOutcome> {
    let order: Order | null = null;
    if (r.orderRef) {
      order = await this.find({ orderNumber: Number(r.orderRef) }, user);
      if (!order) return none(`№\u00a0${r.orderRef} buyurtma topilmadi`);
    } else {
      const people = r.phone
        ? await this.finder.byPhone(r.phone, user.companyId!)
        : await this.finder.byName(nameTokens(r.who), user.companyId!);
      if (!people.length) {
        return none(
          'Qaysi buyurtma bo‘yicha? Raqamini yoki mijoz ismini yozing, masalan «№ 12 bo‘yicha shikoyat: dog‘i ketmagan»',
        );
      }
      if (people.length > 1) {
        return none(
          `Bir nechta mijoz topildi: ${people.slice(0, 5).map(customerLabel).join(', ')}. Buyurtma raqami bilan yozing`,
        );
      }
      const all = await this.orderRepo.find({
        where: {
          companyId: user.companyId!,
          customerId: people[0].id,
          status: Not(OrderLifecycleStatus.CANCELLED),
        },
        relations: { customer: true },
        order: { orderNumber: 'DESC' },
        take: 5,
      });
      // Hali olib kelinmagan buyurtmaning dog'i bo'lmaydi — kechikish bo'lishi mumkin.
      const seen = all.filter((o) => o.status !== OrderLifecycleStatus.PENDING);
      const orders = r.reason !== 'late' && seen.length ? seen : all;
      if (!orders.length) {
        return none(`${people[0].fullName} da buyurtma yo‘q`);
      }
      if (orders.length > 1) {
        return none(
          `${people[0].fullName} da bir nechta buyurtma bor: ${orders.map((o) => `№\u00a0${o.orderNumber}`).join(', ')}. Qaysi biri? Masalan «№\u00a0${orders[0].orderNumber} bo‘yicha shikoyat: …»`,
        );
      }
      order = orders[0];
    }
    if (await this.openOf(order.id, user)) {
      return none(
        `№\u00a0${order.orderNumber} bo‘yicha ochiq shikoyat allaqachon bor («Baho va shikoyatlar» sahifasida)`,
      );
    }
    return {
      proposals: [
        await sign({
          orderId: order.id,
          orderNumber: order.orderNumber,
          customerName: order.customer?.fullName ?? null,
          reason: r.reason,
          note: r.note,
        }),
      ],
      rejected: [],
    };
  }

  /** Ekrandagi «Shikoyatni qayd etish» ning o'zi — rahbarga xabar ham boradi. */
  async confirmOpen(
    p: OpenComplaintParams,
    user: AuthUser,
  ): Promise<AssistantActionResult> {
    if (await this.openOf(p.orderId, user)) {
      throw new BadRequestException(
        'Bu buyurtma bo‘yicha shikoyat allaqachon ochilgan',
      );
    }
    await this.complaints.openFromStaff(
      {
        orderId: p.orderId,
        kind: 'manual',
        reason: p.reason,
        note: p.note,
        itemIds: [],
      },
      user,
    );
    return { ok: true, type: 'open_complaint', orderNumber: p.orderNumber };
  }

  async confirmClose(
    p: CloseComplaintParams,
    user: AuthUser,
  ): Promise<AssistantActionResult> {
    await this.complaints.resolve(
      p.complaintId,
      { resolution: p.resolution, note: p.note },
      user,
    );
    return { ok: true, type: 'close_complaint', orderNumber: p.orderNumber };
  }

  /** `findByOrder` oxirgisini beradi — yopilgan bo'lsa ochig'i yo'q degani. */
  private openOf(orderId: string, user: AuthUser) {
    return this.orderRepo.manager.getRepository(QualityComplaint).findOne({
      where: { companyId: user.companyId!, orderId, status: 'open' },
      order: { createdAt: 'DESC' },
      select: ['id'],
    });
  }
}
