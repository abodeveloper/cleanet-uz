import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { Order } from './order.entity';
import { CustomerGift } from './customer-gift.entity';
import { Promotion } from './promotion.entity';

/** Aksiya buyurtmaga qayerdan tushdi. */
export const ORDER_PROMOTION_SOURCES = ['operator', 'bot', 'app'] as const;
export type OrderPromotionSource = (typeof ORDER_PROMOTION_SOURCES)[number];

/**
 * Buyurtmaga bog'langan aksiya NOMZODI. Odatda bitta; promokod va kanal
 * bonusi ikkalasi bo'lsa — ikkita, g'olib (`wins`) har qayta hisoblashda
 * tanlanadi (kattasi; gilam o'lchanmaguncha qaysi katta ekani noma'lum).
 *
 * Holat ustuni ATAYLAB yo'q: «band» va «ishlatildi» buyurtma holatidan
 * chiqadi (yopilgan buyurtma = ishlatildi), bekor qilingan buyurtma limitga
 * kirmaydi. Rad etilgani — har bekor qilish yo'liga «bo'shatish» ulash: yo'l
 * ko'p, bittasi unutilsa limit abadiy band qolardi. Faqat operator aksiyani
 * olib tashlaganda `removed_at` yoziladi.
 */
@Entity('order_promotions')
@Index('UQ_order_promotions_order_promotion', ['orderId', 'promotionId'], {
  unique: true,
})
@Index('UQ_order_promotions_order_gift', ['orderId', 'giftId'], {
  unique: true,
  where: '"gift_id" IS NOT NULL',
})
@Index('IDX_order_promotions_order', ['orderId'])
@Index('IDX_order_promotions_promotion', ['promotionId'])
@Index('IDX_order_promotions_customer', ['companyId', 'customerId'])
export class OrderPromotion extends BaseTenantEntity {
  @Column({ name: 'order_id', type: 'uuid' })
  orderId: string;

  @ManyToOne(() => Order, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_id' })
  order: Order;

  /** Bo'sh — bu qator xodim bergan sovg'a (`giftId`). */
  @Column({ name: 'promotion_id', type: 'uuid', nullable: true })
  promotionId: string | null;

  @ManyToOne(() => Promotion, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'promotion_id' })
  promotion: Promotion | null;

  /**
   * Xodim bergan sovg'a (`customer_gifts`) — aksiya o'rniga. Bitta jadvalda,
   * chunki qoida bir xil: nomzodlardan kattasi, bekor qilingan buyurtma
   * qaytaradi, bo'linganda qotiriladi. Rad etilgan variant — buyurtmada
   * alohida ustun: «kattasi» va bo'lish mantig'i ikki joyda yozilardi.
   */
  @Column({ name: 'gift_id', type: 'uuid', nullable: true })
  giftId: string | null;

  @ManyToOne(() => CustomerGift, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'gift_id' })
  gift: CustomerGift | null;

  @Column({ name: 'customer_id', type: 'uuid', nullable: true })
  customerId: string | null;

  @Column({ type: 'varchar', length: 16 })
  source: OrderPromotionSource;

  /** Mijoz yoki operator kiritgan kod (kanal bonusida bo'sh). */
  @Column({ name: 'code_entered', type: 'varchar', length: 32, nullable: true })
  codeEntered: string | null;

  @Column({ name: 'applied_by_id', type: 'uuid', nullable: true })
  appliedById: string | null;

  /**
   * Buyurtma bo'linganda QOTIRILGAN chegirma ulushi (`OrderPromoRule.fixedAmount`).
   * Bo'sh = qoida har qayta hisoblashda qo'llanadi.
   */
  @Column({
    name: 'fixed_amount',
    type: 'decimal',
    precision: 12,
    scale: 2,
    nullable: true,
  })
  fixedAmount: string | null;

  /**
   * Bo'lingan buyurtmaning bolasi: limitga va «birinchi buyurtma»ga
   * KIRMAYDI — aksiya ota-buyurtmada bir marta ishlatilgan.
   */
  @Column({ name: 'split_from_order_id', type: 'uuid', nullable: true })
  splitFromOrderId: string | null;

  /**
   * Shu nomzod amalda qo'llanganmi (`recalculateOrderTotal` yozadi). Yopilgan
   * buyurtmada yutqazgan nomzod limitga KIRMAYDI. Hali o'lchanmaganda hammasi
   * `true` (band) — kim yutishi noma'lum.
   */
  @Column({ type: 'boolean', default: true })
  wins: boolean;

  /**
   * «Do'st tavsiyasi» qatori: qaysi tavsiya va kim uchun — `friend` (do'stning
   * birinchi buyurtmasi) yoki `referrer` (taklif qilganning mukofoti; summa
   * `fixedAmount` da). Boshqa aksiyalarda bo'sh.
   */
  @Column({ name: 'referral_id', type: 'uuid', nullable: true })
  referralId: string | null;

  @Column({ name: 'referral_role', type: 'varchar', length: 8, nullable: true })
  referralRole: 'friend' | 'referrer' | null;

  @Column({ name: 'removed_at', type: 'timestamptz', nullable: true })
  removedAt: Date | null;

  @Column({ name: 'removed_by_id', type: 'uuid', nullable: true })
  removedById: string | null;
}
