import { Injectable } from '@nestjs/common';
import { EntityManager, IsNull } from 'typeorm';
import { OrderLifecycleStatus } from '../../common/enums';
import { Order } from '../../entities/order.entity';
import {
  OrderPromotion,
  type OrderPromotionSource,
} from '../../entities/order-promotion.entity';
import {
  Promotion,
  type PromotionChannel,
} from '../../entities/promotion.entity';
import { findGiftByCode, giftCodeRejection } from '../bonus/order-gift';
import {
  checkPromotionEligible,
  normalizePromoCode,
  type PromotionRejection,
  type PromotionUsage,
} from './promotion-rules';

export type AttachPromoResult =
  /** `promotionId` bo'sh — shaxsiy promokod (`giftId`). */
  | { ok: true; promotionId: string | null; giftId: string | null }
  | { ok: false; reason: PromotionRejection };

/** Kod nima beradi — aksiya ham, shaxsiy promokod ham shu ko'rinishda. */
export type PromoOffer = Pick<
  Promotion,
  'code' | 'rewardType' | 'rewardValue' | 'maxDiscount' | 'minOrderAmount'
> & {
  /** Shaxsiy promokodda aksiya nomi yo'q. */
  name?: string;
};

export type CheckPromoResult =
  | { ok: true; promotion: PromoOffer }
  | { ok: false; reason: PromotionRejection };

/** Aksiya bog'lanadigan buyurtma holatlari — yopilgan/bekor qilinganga emas. */
const CLOSED: string[] = [
  OrderLifecycleStatus.COMPLETED,
  OrderLifecycleStatus.CANCELLED,
];

type OrderRef = {
  id: string | null;
  companyId: string;
  customerId: string | null;
};

/**
 * Aksiyani buyurtmaga bog'lash / olib tashlash. Summani bu yerda HISOBLAMAYDI:
 * chaqiruvchi shu tranzaksiyada `recalculateOrderTotal` ni chaqiradi (narx
 * yagona joyda — `computeOrderTotals`).
 *
 * Buyurtmada nomzodlar: ko'pi bilan BITTA promokod + kanal bonusi. Kattasi
 * qo'llanadi (qarori 5) — g'olibni qayta hisoblash tanlaydi.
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
    const promotion = await this.findCode(
      manager,
      input.companyId,
      input.code,
      true,
    );
    // Aksiyada yo'q — mijozning shaxsiy promokodi bo'lishi mumkin.
    const gift = promotion
      ? null
      : await findGiftByCode(
          manager,
          input.companyId,
          normalizePromoCode(input.code),
          true,
        );
    if (!promotion && !gift) return { ok: false, reason: 'not_found' };
    const order = await this.openOrder(manager, input.companyId, input.orderId);
    if (!order) return { ok: false, reason: 'order_closed' };
    // Bitta buyurtmada bitta promokod (kanal bonusi bilan birga turishi mumkin).
    const codeRows = await manager
      .getRepository(OrderPromotion)
      .createQueryBuilder('op')
      .leftJoin('op.promotion', 'p')
      .leftJoin('op.gift', 'g')
      .where('op.orderId = :id', { id: order.id })
      .andWhere('op.removedAt IS NULL')
      .andWhere("(p.kind = 'code' OR g.code IS NOT NULL)")
      .getCount();
    if (codeRows > 0) return { ok: false, reason: 'already_applied' };

    const target = promotion
      ? { promotionId: promotion.id, giftId: null }
      : { promotionId: null, giftId: gift!.id };
    const reason = promotion
      ? await this.check(manager, promotion, order, input.now)
      : await giftCodeRejection(manager, gift!, order, input.now);
    if (reason) return { ok: false, reason };
    await this.attach(manager, target, order, {
      source: input.source,
      codeEntered: normalizePromoCode(input.code),
      actorId: input.actorId,
    });
    return { ok: true, ...target };
  }

  /**
   * Kanal bonusi: mijozning shu kanal orqali BIRINCHI buyurtmasiga (qarori 3).
   * Mos aksiya bo'lmasa yoki mijoz allaqachon shu kanaldan buyurtma bergan
   * bo'lsa — hech narsa qilmaydi. Idempotent (bir aksiya bir buyurtmada bir).
   */
  async attachChannelBonus(
    manager: EntityManager,
    input: { companyId: string; orderId: string; via: PromotionChannel },
  ): Promise<string | null> {
    const order = await this.openOrder(manager, input.companyId, input.orderId);
    if (!order) return null;
    const promotion = await this.findChannelBonus(
      manager,
      order,
      input.via,
      true,
    );
    if (!promotion) return null;
    await this.attach(
      manager,
      { promotionId: promotion.id, giftId: null },
      order,
      {
        source: input.via,
        codeEntered: null,
        actorId: null,
      },
    );
    return promotion.id;
  }

  /**
   * Buyurtma hali yo'q (mijoz bot yoki Kabinetda kod kiritdi): kod shu
   * mijozga yaraydimi. Bog'lashda baribir qaytadan tekshiriladi.
   */
  async checkCodeForCustomer(
    manager: EntityManager,
    input: {
      companyId: string;
      customerId: string | null;
      code: string;
      /** Xodimga birovning shaxsiy kodi ekani aytiladi (`attachByCode` kabi). */
      forStaff?: boolean;
    },
  ): Promise<CheckPromoResult> {
    const promotion = await this.findCode(
      manager,
      input.companyId,
      input.code,
      false,
    );
    if (!promotion) return this.checkGiftCode(manager, input);
    const reason = await this.check(manager, promotion, {
      id: null,
      companyId: input.companyId,
      customerId: input.customerId,
    });
    return reason ? { ok: false, reason } : { ok: true, promotion };
  }

  /**
   * Shaxsiy promokodni MIJOZ kiritdi. Birovning kodi unga «topilmadi»: kod
   * bor-yo'qligi begonaga aytilmaydi (xodimga esa sababi aytiladi — `attachByCode`).
   */
  private async checkGiftCode(
    manager: EntityManager,
    input: {
      companyId: string;
      customerId: string | null;
      code: string;
      /** Xodimga birovning shaxsiy kodi ekani aytiladi (`attachByCode` kabi). */
      forStaff?: boolean;
    },
  ): Promise<CheckPromoResult> {
    const gift = await findGiftByCode(
      manager,
      input.companyId,
      normalizePromoCode(input.code),
      false,
    );
    if (!gift) return { ok: false, reason: 'not_found' };
    const reason = await giftCodeRejection(manager, gift, {
      id: null,
      customerId: input.customerId,
    });
    if (reason) {
      return {
        ok: false,
        reason:
          reason === 'other_customer' && !input.forStaff ? 'not_found' : reason,
      };
    }
    return {
      ok: true,
      promotion: {
        code: gift.code,
        rewardType: gift.rewardType,
        rewardValue: gift.rewardValue,
        maxDiscount: null,
        minOrderAmount: null,
      },
    };
  }

  /** Buyurtma hali yo'q: mijozga shu kanaldan kutilayotgan bonus (ko'rsatish uchun). */
  channelBonusFor(
    manager: EntityManager,
    input: {
      companyId: string;
      customerId: string | null;
      via: PromotionChannel;
    },
  ): Promise<Promotion | null> {
    return this.findChannelBonus(
      manager,
      { id: null, companyId: input.companyId, customerId: input.customerId },
      input.via,
      false,
    );
  }

  /** Aksiyani buyurtmadan olib tashlaydi; limit o'z-o'zidan bo'shaydi. */
  async remove(
    manager: EntityManager,
    input: {
      companyId: string;
      orderId: string;
      actorId: string | null;
      /** Berilmasa — hamma nomzod. */
      promotionId?: string;
      giftId?: string;
    },
  ): Promise<boolean> {
    const res = await manager.getRepository(OrderPromotion).update(
      {
        companyId: input.companyId,
        orderId: input.orderId,
        removedAt: IsNull(),
        ...(input.promotionId ? { promotionId: input.promotionId } : {}),
        ...(input.giftId ? { giftId: input.giftId } : {}),
      },
      { removedAt: new Date(), removedById: input.actorId },
    );
    return (res.affected ?? 0) > 0;
  }

  /**
   * Ishlatilganlar soni BUYURTMA HOLATIDAN chiqadi: bekor qilingan buyurtma
   * kirmaydi. Shu sababli bekor qilish yo'llariga «bo'shatish» ulanmagan —
   * yo'l ko'p, bittasi unutilsa limit abadiy band qolardi. Yopilgan
   * buyurtmada qo'llanmagan nomzod (`wins = false`) ham kirmaydi.
   * `order.id = null` — buyurtma hali yo'q (oldindan tekshirish).
   */
  async usage(
    manager: EntityManager,
    promotionId: string,
    order: OrderRef,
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
         AND NOT (o.status = 'completed' AND NOT op.wins)
         AND ($4::uuid IS NULL OR op.order_id <> $4::uuid)`,
      [promotionId, order.companyId, order.customerId ?? null, order.id],
    );
    let customerHasOtherOrders = false;
    if (order.customerId) {
      const [other] = await manager.query<unknown[]>(
        `SELECT 1 FROM orders
          WHERE company_id = $1 AND customer_id = $2
            AND ($3::uuid IS NULL OR id <> $3::uuid)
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

  private async check(
    manager: EntityManager,
    promotion: Promotion,
    order: OrderRef,
    now?: Date,
  ): Promise<PromotionRejection | null> {
    const usage = await this.usage(manager, promotion.id, order);
    return checkPromotionEligible(promotion, usage, now ?? new Date());
  }

  private findCode(
    manager: EntityManager,
    companyId: string,
    raw: string,
    lock: boolean,
  ): Promise<Promotion | null> {
    const code = normalizePromoCode(raw);
    if (!code) return Promise.resolve(null);
    const qb = manager
      .getRepository(Promotion)
      .createQueryBuilder('p')
      .where('p.companyId = :companyId', { companyId })
      .andWhere('p.code = :code', { code })
      .andWhere("p.kind = 'code'");
    if (lock) qb.setLock('pessimistic_write');
    return qb.getOne();
  }

  private async openOrder(
    manager: EntityManager,
    companyId: string,
    orderId: string,
  ): Promise<(OrderRef & { id: string }) | null> {
    const order = await manager.getRepository(Order).findOne({
      where: { id: orderId, companyId },
      select: ['id', 'companyId', 'customerId', 'status'],
    });
    if (!order || CLOSED.includes(order.status)) return null;
    return {
      id: order.id,
      companyId: order.companyId,
      customerId: order.customerId,
    };
  }

  /**
   * Shu kanal uchun faol kanal bonuslaridan mijozga yaraydigan BIRINCHISI
   * (eng yangisi). «Birinchi buyurtma» = mijozning shu kanallar orqali
   * kelgan, bekor qilinmagan boshqa buyurtmasi yo'q.
   */
  private async findChannelBonus(
    manager: EntityManager,
    order: OrderRef,
    via: PromotionChannel,
    lock: boolean,
  ): Promise<Promotion | null> {
    const qb = manager
      .getRepository(Promotion)
      .createQueryBuilder('p')
      .where('p.companyId = :companyId', { companyId: order.companyId })
      .andWhere("p.kind = 'channel'")
      .andWhere('p.isActive = true')
      .andWhere('p.channels @> :via::jsonb', { via: JSON.stringify([via]) })
      .orderBy('p.createdAt', 'DESC');
    if (lock) qb.setLock('pessimistic_write');
    const candidates = await qb.getMany();
    for (const promotion of candidates) {
      if (order.customerId) {
        // Botdagi AI suhbatidan kelgan murojaat (`via = 'ai'`) ham bot
        // buyurtmasi — aks holda AI orqali buyurtma bergan mijoz botda
        // «birinchi» bonusni yana olardi.
        const base = promotion.channels ?? [via];
        const channels = base.includes('bot') ? [...base, 'ai'] : base;
        const [earlier] = await manager.query<unknown[]>(
          `SELECT 1 FROM customer_order_requests r
             JOIN orders o ON o.id = r.order_id
            WHERE r.company_id = $1 AND r.customer_id = $2
              AND r.status = 'converted' AND r.via = ANY($3)
              AND o.status <> 'cancelled' AND o.parent_order_id IS NULL
              AND ($4::uuid IS NULL OR o.id <> $4::uuid)
            LIMIT 1`,
          [order.companyId, order.customerId, channels, order.id],
        );
        if (earlier) continue;
      }
      if (order.id) {
        const exists = await manager.getRepository(OrderPromotion).exist({
          where: {
            orderId: order.id,
            promotionId: promotion.id,
            removedAt: IsNull(),
          },
        });
        if (exists) continue;
      }
      if (!(await this.check(manager, promotion, order))) return promotion;
    }
    return null;
  }

  private async attach(
    manager: EntityManager,
    /** Bittasi to'la: aksiya yoki shaxsiy promokod. */
    target: { promotionId: string | null; giftId: string | null },
    order: OrderRef & { id: string },
    meta: {
      source: OrderPromotionSource;
      codeEntered: string | null;
      actorId: string | null;
    },
  ): Promise<void> {
    const repo = manager.getRepository(OrderPromotion);
    // Olib tashlangan eski qator bo'lsa — qayta ishlatiladi
    // (`UQ_order_promotions_order_promotion`).
    const previous = await repo.findOne({
      where: target.promotionId
        ? { orderId: order.id, promotionId: target.promotionId }
        : { orderId: order.id, giftId: target.giftId! },
    });
    const values = {
      companyId: order.companyId,
      orderId: order.id,
      promotionId: target.promotionId,
      giftId: target.giftId,
      customerId: order.customerId ?? null,
      source: meta.source,
      codeEntered: meta.codeEntered,
      appliedById: meta.actorId,
      fixedAmount: null,
      splitFromOrderId: null,
      wins: true,
      removedAt: null,
      removedById: null,
    };
    if (previous) await repo.update({ id: previous.id }, values);
    else await repo.save(repo.create(values));
  }
}
