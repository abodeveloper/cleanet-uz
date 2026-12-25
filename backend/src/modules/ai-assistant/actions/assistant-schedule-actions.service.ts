import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OrderLogisticsMode, UserRole } from '../../../common/enums';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { orderWindow } from '../../../common/utils/time-window.util';
import { Order } from '../../../entities/order.entity';
import { OrderDeliveryService } from '../../orders/order-delivery.service';
import { OrderIntakeService } from '../../orders/order-intake.service';
import { OrderOnSiteService } from '../../orders/order-on-site.service';
import { OrdersService } from '../../orders/orders.service';
import type {
  AssignDriverParams,
  AssistantActionProposal,
  AssistantActionResult,
  ProposeOutcome,
  RescheduleOrderParams,
} from './assistant-actions';
import { legOf, type OrderLeg, type RescheduleRequest } from './schedule-rules';

type Sign = (
  type: 'reschedule_order',
  params: RescheduleOrderParams,
) => Promise<AssistantActionProposal>;

const wire = (w: {
  at: Date | null;
  end: Date | null;
  kind: RescheduleOrderParams['window']['kind'] | null;
}) =>
  w.at
    ? {
        at: w.at.toISOString(),
        end: w.end?.toISOString() ?? null,
        kind: w.kind ?? ('exact' as const),
      }
    : null;

/**
 * Vaqtni ko'chirish va haydovchi biriktirish — ekrandagi O'SHA servislar:
 * jurnal, haydovchi va mijozga ketadigan xabar ham o'sha yo'ldan.
 */
@Injectable()
export class AssistantScheduleActionsService {
  constructor(
    @InjectRepository(Order) private readonly orderRepo: Repository<Order>,
    private readonly orders: OrdersService,
    private readonly intake: OrderIntakeService,
    private readonly delivery: OrderDeliveryService,
    private readonly onSite: OrderOnSiteService,
  ) {}

  private find(where: { id?: string; orderNumber?: number }, user: AuthUser) {
    return this.orderRepo.findOne({
      where: { ...where, companyId: user.companyId! },
      relations: { customer: true },
    });
  }

  async propose(
    num: number,
    req: RescheduleRequest,
    user: AuthUser,
    sign: Sign,
  ): Promise<ProposeOutcome> {
    const none = (reason: string): ProposeOutcome => ({
      proposals: [],
      rejected: [reason],
    });
    const order = await this.find({ orderNumber: num }, user);
    if (!order) return none(`№\u00a0${num} buyurtma topilmadi`);
    const leg = legOf(order, req.leg);
    if (typeof leg !== 'string') {
      return none(`№\u00a0${num} vaqtini ko‘chirib bo‘lmaydi: ${leg.reason}`);
    }
    if (req.past) {
      return none('Bu vaqt o‘tib ketgan yoki bunday sana yo‘q');
    }
    if (!req.window) {
      return none(
        `Qachonga ko‘chirish aytilmagan (masalan «№\u00a0${num} ni ertaga soat 15 ga ko‘chir» yoki «… ertaga 14 dan 17 gacha»)`,
      );
    }
    if (
      leg === 'delivery' &&
      order.deliveryMode === OrderLogisticsMode.CUSTOMER
    ) {
      return none(
        `№\u00a0${num} ni mijozning o‘zi olib ketadi, yetkazish vaqti yo‘q`,
      );
    }
    // Tashrif — aniq soat: kunning o'zi berilsa taxmin qilinmaydi.
    if (leg === 'visit' && req.window.kind !== 'exact') {
      return none(
        'Joyida yuvishga aniq soat kerak (masalan «ertaga soat 15 ga»)',
      );
    }
    const before =
      leg === 'visit'
        ? wire({ at: order.onSiteScheduledAt, end: null, kind: 'exact' })
        : wire(orderWindow(order, leg));
    const window = wire(req.window)!;
    if (
      before &&
      before.at === window.at &&
      before.end === window.end &&
      before.kind === window.kind
    ) {
      return none(`№\u00a0${num} vaqti allaqachon shunday`);
    }
    return {
      proposals: [
        await sign('reschedule_order', {
          orderId: order.id,
          orderNumber: order.orderNumber,
          customerName: order.customer?.fullName ?? null,
          leg,
          window,
          before,
        }),
      ],
      rejected: [],
    };
  }

  async confirm(
    p: RescheduleOrderParams,
    user: AuthUser,
  ): Promise<AssistantActionResult> {
    await this.assertLeg(p.orderId, p.leg, user);
    if (p.leg === 'pickup') {
      await this.orders.updateOrderByAdmin(
        p.orderId,
        {
          pickupScheduledAt: p.window.at,
          pickupWindowEnd: p.window.end,
          pickupWindowKind: p.window.kind,
        },
        user,
      );
    } else if (p.leg === 'visit') {
      if (new Date(p.window.at) <= new Date()) {
        throw new BadRequestException('Bu vaqt o‘tib ketdi, qayta so‘rang');
      }
      await this.orders.updateOrderByAdmin(
        p.orderId,
        { onSiteScheduledAt: p.window.at },
        user,
      );
    } else {
      await this.delivery.assignDeliveryDriver(
        p.orderId,
        {
          deliveryScheduledAt: p.window.at,
          ...(p.window.end ? { deliveryWindowEnd: p.window.end } : {}),
          deliveryWindowKind: p.window.kind,
        },
        user,
      );
    }
    return {
      ok: true,
      type: 'reschedule_order',
      orderNumber: p.orderNumber,
      leg: p.leg,
      window: p.window,
    };
  }

  /** Haydovchi (yoki joyida yuvuvchi) — bosqichiga qarab o'z servisidan. */
  async assign(p: AssignDriverParams, user: AuthUser): Promise<void> {
    const leg = p.leg ?? 'pickup';
    await this.assertLeg(p.orderId, leg, user);
    if (p.release) await this.assertHolder(p, leg, user);
    const who = p.release ? null : p.driverId;
    if (leg === 'pickup') {
      await this.intake.assignDriver(p.orderId, { driverId: who }, user);
    } else if (leg === 'delivery') {
      await this.delivery.assignDeliveryDriver(
        p.orderId,
        { deliveryDriverId: who },
        user,
      );
    } else {
      await this.onSite.assignOnSiteWasher(
        p.orderId,
        { onSiteWasherId: who },
        user,
      );
    }
  }

  /** Karta chiqqach boshqasiga berilgan bo'lsa — uni olib tashlamaymiz. */
  private async assertHolder(
    p: AssignDriverParams,
    leg: OrderLeg,
    user: AuthUser,
  ) {
    const order = await this.find({ id: p.orderId }, user);
    const holder = {
      pickup: order?.driverId,
      delivery: order?.deliveryDriverId,
      visit: order?.onSiteWasherId,
    }[leg];
    if (holder !== p.driverId) {
      throw new BadRequestException(
        'Bu buyurtma endi boshqa xodimda. Qayta so‘rang',
      );
    }
  }

  /** Taklif va «Bajarish» orasida buyurtma keyingi bosqichga o'tgan bo'lishi mumkin. */
  private async assertLeg(orderId: string, leg: OrderLeg, user: AuthUser) {
    const order = await this.find({ id: orderId }, user);
    if (!order) throw new BadRequestException('Buyurtma topilmadi');
    const now = legOf(order, null);
    if (now !== leg) {
      throw new BadRequestException(
        `Buyurtma holati o‘zgardi${typeof now === 'string' ? '' : `: ${now.reason}`}. Qayta so‘rang`,
      );
    }
  }
}

/** Kim bajaradi: tashrifga — joyida yuvuvchi, qolganiga — haydovchi. */
export const LEG_ROLE: Record<OrderLeg, UserRole> = {
  pickup: UserRole.DRIVER,
  delivery: UserRole.DRIVER,
  visit: UserRole.ON_SITE_WASHER,
};
