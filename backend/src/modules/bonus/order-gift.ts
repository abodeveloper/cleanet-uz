import type { EntityManager } from 'typeorm';
import type { PromotionRejection } from '../promotions/promotion-rules';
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

/** Sovg'a hozir turgan (yoki ishlatilgan) buyurtma — `gu`; `GIFT_USED_SQL` bilan bir shart. */
export const GIFT_USE_SQL = `LEFT JOIN LATERAL (
  SELECT o.status, o.order_number FROM order_promotions op
    JOIN orders o ON o.id = op.order_id
   WHERE op.gift_id = g.id AND op.removed_at IS NULL
     AND o.status <> 'cancelled'
     AND NOT (o.status = 'completed' AND NOT op.wins)
   ORDER BY op.created_at DESC LIMIT 1
) gu ON true`;

export type GiftStatus =
  'waiting' | 'in_order' | 'used' | 'expired' | 'revoked' | 'bonus';

/** Holat — mijoz kartasida ham, «Bonus» sahifasida ham bir xil. */
export function giftStatus(
  r: {
    kind: string;
    revoked_at: Date | null;
    use_status: string | null;
    /** Bo'sh — muddatsiz. */
    expires_at: Date | null;
  },
  now: Date,
): GiftStatus {
  if (r.kind === 'bonus') return 'bonus';
  if (r.revoked_at) return 'revoked';
  if (r.use_status) return r.use_status === 'completed' ? 'used' : 'in_order';
  return r.expires_at && new Date(r.expires_at).getTime() <= now.getTime()
    ? 'expired'
    : 'waiting';
}

/**
 * Mijozning hali ishlatilmagan, muddati o'tmagan chegirma sovg'alari (tez
 * tugaydigani birinchi, muddatsizi oxirida). `auto` — o'zi qo'llanadiganlari;
 * `all` — shaxsiy promokodlar ham (Kabinetda ko'rsatish uchun).
 */
export async function availableGifts(
  m: EntityManager,
  companyId: string,
  customerId: string,
  scope: 'auto' | 'all' = 'auto',
  now = new Date(),
): Promise<CustomerGift[]> {
  const qb = m
    .getRepository(CustomerGift)
    .createQueryBuilder('g')
    .where('g.companyId = :companyId AND g.customerId = :customerId', {
      companyId,
      customerId,
    })
    .andWhere("g.kind = 'discount' AND g.revokedAt IS NULL")
    .andWhere('(g.expiresAt IS NULL OR g.expiresAt > :now)', { now })
    .andWhere(`NOT ${GIFT_USED_SQL}`)
    .orderBy('g.expiresAt', 'ASC', 'NULLS LAST')
    .addOrderBy('g.createdAt', 'ASC');
  if (scope === 'auto') qb.andWhere('g.code IS NULL');
  return qb.getMany();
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
    // Shaxsiy promokod qatori sanalmaydi: ikkalasi ham nomzod, kattasi yutadi.
    .innerJoin('op.gift', 'og', 'og.code IS NULL')
    .where('op.orderId = :id', { id: order.id })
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

/** Shaxsiy promokod (`customer_gifts.code`). `lock` — bog'lashda: ikki buyurtma bitta kodni olmasin. */
export function findGiftByCode(
  m: EntityManager,
  companyId: string,
  /** `normalizePromoCode` dan o'tgan. */
  code: string,
  lock: boolean,
): Promise<CustomerGift | null> {
  const qb = m
    .getRepository(CustomerGift)
    .createQueryBuilder('g')
    .where('g.companyId = :companyId AND g.code = :code', { companyId, code });
  if (lock) qb.setLock('pessimistic_write');
  return qb.getOne();
}

/**
 * Shaxsiy promokod shu mijozga hozir yaraydimi. Ishlatilgani — oddiy sovg'a
 * bilan bir qoida (`GIFT_USED_SQL`): bekor qilingan buyurtma kodni qaytaradi.
 */
export async function giftCodeRejection(
  m: EntityManager,
  gift: CustomerGift,
  order: { id: string | null; customerId: string | null },
  now = new Date(),
): Promise<PromotionRejection | null> {
  if (!order.customerId || gift.customerId !== order.customerId) {
    return 'other_customer';
  }
  if (gift.revokedAt) return 'inactive';
  if (gift.expiresAt && gift.expiresAt.getTime() <= now.getTime()) {
    return 'expired';
  }
  const [used] = await m.query<unknown[]>(
    `SELECT 1 FROM order_promotions op JOIN orders o ON o.id = op.order_id
      WHERE op.gift_id = $1 AND op.removed_at IS NULL
        AND ($2::uuid IS NULL OR o.id <> $2::uuid)
        AND o.status <> 'cancelled'
        AND NOT (o.status = 'completed' AND NOT op.wins)
      LIMIT 1`,
    [gift.id, order.id],
  );
  return used ? 'customer_limit' : null;
}
