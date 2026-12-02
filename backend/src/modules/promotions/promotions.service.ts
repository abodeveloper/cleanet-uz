import { Injectable } from '@nestjs/common';
import { EntityManager, IsNull } from 'typeorm';
import { OrderLifecycleStatus } from '../../common/enums';
import { Order } from '../../entities/order.entity';
import {
  OrderPromotion,
  type OrderPromotionSource,
} from '../../entities/order-promotion.entity';
import { Promotion } from '../../entities/promotion.entity';
import {
  checkPromotionEligible,
  normalizePromoCode,
  type PromotionRejection,
  type PromotionUsage,
} from './promotion-rules';

export type AttachPromoResult =
  { ok: true; promotionId: string } | { ok: false; reason: PromotionRejection };

/** Aksiya bog'lanadigan buyurtma holatlari — yopilgan/bekor qilinganga emas. */
const CLOSED: string[] = [
  OrderLifecycleStatus.COMPLETED,
  OrderLifecycleStatus.CANCELLED,
];

/**
 * Aksiyani buyurtmaga bog'lash / olib tashlash. Summani bu yerda HISOBLAMAYDI:
 * chaqiruvchi shu tranzaksiyada `recalculateOrderTotal` ni chaqiradi (narx
 * yagona joyda — `computeOrderTotals`).
 */
@Injectable()
export class PromotionsService {
  /**
   * Kod bo'yicha bog'laydi. Aksiya qatori `FOR UPDATE` bilan qulflanadi —
   * ikki operator bir vaqtda oxirgi limitni olsa, ikkinchisi birinchisining
   * yozuvini ko'rib rad etiladi (unique indeks jami limitni ushlay olmaydi).
   */
  async attachByCode(
    manager: EntityManager,
    input: {
      companyId: string;
      orderId: string;
      code: string;
      source: OrderPromotionSource;
      actorId: string | null;
      now?: Date;
    },
  ): Promise<AttachPromoResult> {
    const code = normalizePromoCode(input.code);
    if (!code) return { ok: false, reason: 'not_found' };
    const promotion = await manager
      .getRepository(Promotion)
      .createQueryBuilder('p')
      .setLock('pessimistic_write')
      .where('p.companyId = :companyId', { companyId: input.companyId })
      .andWhere('p.code = :code', { code })
      .andWhere("p.kind = 'code'")
      .getOne();
    if (!promotion) return { ok: false, reason: 'not_found' };

    const order = await manager.getRepository(Order).findOne({
      where: { id: input.orderId, companyId: input.companyId },
      select: ['id', 'companyId', 'customerId', 'status'],
    });
    if (!order || CLOSED.includes(order.status)) {
      return { ok: false, reason: 'order_closed' };
    }
    const existing = await manager.getRepository(OrderPromotion).findOne({
      where: { orderId: order.id, removedAt: IsNull() },
      select: ['id'],
    });
    if (existing) return { ok: false, reason: 'already_applied' };

    const usage = await this.usage(manager, promotion.id, order);
    const reason = checkPromotionEligible(
      promotion,
      usage,
      input.now ?? new Date(),
    );
    if (reason) return { ok: false, reason };

    const repo = manager.getRepository(OrderPromotion);
    // Olib tashlangan eski qator bo'lsa — qayta ishlatiladi (buyurtmada
    // bitta qator: `UQ_order_promotions_order`).
    const removed = await repo.findOne({ where: { orderId: order.id } });
    const values = {
      companyId: input.companyId,
      orderId: order.id,
      promotionId: promotion.id,
      customerId: order.customerId ?? null,
      source: input.source,
      codeEntered: code,
      appliedById: input.actorId,
      fixedAmount: null,
      splitFromOrderId: null,
      removedAt: null,
      removedById: null,
    };
    if (removed) await repo.update({ id: removed.id }, values);
    else await repo.save(repo.create(values));
    return { ok: true, promotionId: promotion.id };
  }

  /** Aksiyani buyurtmadan olib tashlaydi; limit o'z-o'zidan bo'shaydi. */
  async remove(
    manager: EntityManager,
    input: { companyId: string; orderId: string; actorId: string | null },
  ): Promise<boolean> {
    const res = await manager.getRepository(OrderPromotion).update(
      {
        companyId: input.companyId,
        orderId: input.orderId,
        removedAt: IsNull(),
      },
      { removedAt: new Date(), removedById: input.actorId },
    );
    return (res.affected ?? 0) > 0;
  }

  /**
   * Ishlatilganlar soni BUYURTMA HOLATIDAN chiqadi: bekor qilingan buyurtma
   * kirmaydi. Shu sababli bekor qilish yo'llariga «bo'shatish» ulanmagan —
   * yo'l ko'p, bittasi unutilsa limit abadiy band qolardi.
   */
  async usage(
    manager: EntityManager,
    promotionId: string,
    order: { id: string; companyId: string; customerId: string | null },
  ): Promise<PromotionUsage> {
    const [row] = await manager.query<{ total: number; by_customer: number }[]>(
      `SELECT
         COUNT(*)::int AS total,
         COUNT(*) FILTER (WHERE op.customer_id = $3)::int AS by_customer
       FROM order_promotions op
       JOIN orders o ON o.id = op.order_id
       WHERE op.promotion_id = $1
         AND op.company_id = $2
         AND op.removed_at IS NULL
         AND op.split_from_order_id IS NULL
         AND o.status <> 'cancelled'
         AND op.order_id <> $4`,
      [promotionId, order.companyId, order.customerId ?? null, order.id],
    );
    let customerHasOtherOrders = false;
    if (order.customerId) {
      const [other] = await manager.query<unknown[]>(
        `SELECT 1 FROM orders
          WHERE company_id = $1 AND customer_id = $2 AND id <> $3
            AND status <> 'cancelled' AND parent_order_id IS NULL
          LIMIT 1`,
        [order.companyId, order.customerId, order.id],
      );
      customerHasOtherOrders = Boolean(other);
    }
    return {
      total: row?.total ?? 0,
      byCustomer: order.customerId ? (row?.by_customer ?? 0) : 0,
      customerHasOtherOrders,
    };
  }
}
