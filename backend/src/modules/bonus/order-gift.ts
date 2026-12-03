import type { EntityManager } from 'typeorm';
import { CustomerGift } from '../../entities/customer-gift.entity';
import {
  OrderPromotion,
  type OrderPromotionSource,
} from '../../entities/order-promotion.entity';

/**
 * «Ishlatilgan» = buyurtmaga bog'langan va (ochiq yoki yopilib qo'llangan).
 * Bekor qilingan buyurtma, olib tashlangan qator va yopilgan buyurtmada
 * yutqazgan nomzod sovg'ani QAYTARADI — aksiya limiti va «Do'st tavsiyasi»
 * mukofoti bilan bitta qoida (`availableReferrerReward`).
 */
export const GIFT_USED_SQL = `EXISTS (
  SELECT 1 FROM order_promotions op JOIN orders o ON o.id = op.order_id
   WHERE op.gift_id = g.id AND op.removed_at IS NULL
     AND o.status <> 'cancelled'
     AND NOT (o.status = 'completed' AND NOT op.wins))`;

/** Mijozning hali ishlatilmagan, muddati o'tmagan chegirma sovg'alari (tez tugaydigani birinchi). */
export async function availableGifts(
  m: EntityManager,
  companyId: string,
  customerId: string,
  now = new Date(),
): Promise<CustomerGift[]> {
  return m
    .getRepository(CustomerGift)
    .createQueryBuilder('g')
    .where('g.companyId = :companyId AND g.customerId = :customerId', {
      companyId,
      customerId,
    })
    .andWhere("g.kind = 'discount' AND g.revokedAt IS NULL")
    .andWhere('g.expiresAt > :now', { now })
    .andWhere(`NOT ${GIFT_USED_SQL}`)
    .orderBy('g.expiresAt', 'ASC')
    .getMany();
}

/**
 * Buyurtma ochilganda (`applyRequestPromotions`): mijozning eng tez
 * tugaydigan sovg'asi nomzod bo'lib qo'shiladi. Bitta buyurtmaga BITTA
 * sovg'a — qolgani keyingisiga. Shu buyurtmadan olib tashlangan sovg'a
 * qayta qo'shilmaydi (operator ataylab olib tashlagan). IDEMPOTENT.
 */
export async function applyGiftToOrder(
  m: EntityManager,
  order: { id: string; companyId: string; customerId: string | null },
  source: OrderPromotionSource,
): Promise<string[]> {
  if (!order.customerId) return [];
  // Bo'linma buyurtma — sovg'a ota-buyurtmada (`freezePromoForSplit`).
  const [row] = await m.query<{ parent_order_id: string | null }[]>(
    `SELECT parent_order_id FROM orders WHERE id = $1`,
    [order.id],
  );
  if (!row || row.parent_order_id) return [];
  const repo = m.getRepository(OrderPromotion);
  const existing = await repo
    .createQueryBuilder('op')
    .where('op.orderId = :id AND op.giftId IS NOT NULL', { id: order.id })
    .getMany();
  if (existing.some((r) => !r.removedAt)) return [];
  const removed = new Set(existing.map((r) => r.giftId));
  const gift = (
    await availableGifts(m, order.companyId, order.customerId)
  ).find((g) => !removed.has(g.id));
  if (!gift) return [];
  await repo.save(
    repo.create({
      companyId: order.companyId,
      orderId: order.id,
      promotionId: null,
      giftId: gift.id,
      customerId: order.customerId,
      source,
      codeEntered: null,
      appliedById: gift.givenById,
      wins: true,
    }),
  );
  return ['gift'];
}
