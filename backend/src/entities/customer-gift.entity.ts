import { Column, Entity, Index } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import type { GiftReason, GiftRewardType } from '../modules/bonus/gift-rules';

/** Mijozga qaysi kanal orqali aytilgani (berilgan paytda navbatga qo'yilgani). */
export interface GiftNotified {
  telegram: boolean;
  app: boolean;
  sms?: 'queued' | 'no_consent' | 'off' | null;
}

/**
 * Xodim mijozga bergan sovg'a (rahbar 2026-12-03: norozi mijozga uzr) —
 * KEYINGI buyurtmaga bir martalik chegirma yoki bonus. Chegirmaning
 * bonusdan farqi: so'm balans emas, bitta buyurtmaga foiz yoki summa. Buyurtmaga aksiya NOMZODI bo'lib
 * qo'shiladi (`order_promotions.gift_id`): aksiya bilan qo'shilmaydi,
 * kattasi; ishlatilgani buyurtma holatidan chiqadi (aksiya limiti kabi) —
 * bekor qilingan buyurtma sovg'ani qaytaradi. Qoida —
 * `docs/agents/orders/bonus.md`.
 */
@Entity('customer_gifts')
@Index('IDX_customer_gifts_customer', ['companyId', 'customerId', 'createdAt'])
@Index('UQ_customer_gifts_company_code', ['companyId', 'code'], {
  unique: true,
  where: '"code" IS NOT NULL',
})
export class CustomerGift extends BaseTenantEntity {
  @Column({ name: 'customer_id', type: 'uuid' })
  customerId: string;

  /**
   * `discount` — keyingi buyurtmaga chegirma (shu jadvalda yashaydi);
   * `bonus` — so'm balansga tushgan (`bonusLotId`), bu qator faqat «kim,
   * nima uchun» izi: lot izohi Kabinetda mijozga ko'rinadi, ichki sabab esa
   * mijozga aytilmaydi.
   */
  @Column({ type: 'varchar', length: 16, default: 'discount' })
  kind: 'discount' | 'bonus';

  /**
   * SHAXSIY PROMOKOD (rahbar 2026-12-24): chegirma o'zi qo'llanmaydi — mijoz
   * kodni xohlagan buyurtmasida yozadi yoki operatorga aytadi. Faqat shu
   * mijozga, bir marta. Bo'sh — oddiy sovg'a, keyingi buyurtmaga o'zi tushadi.
   * `promotions` qatori EMAS: u yerda aksiyalar ro'yxati va hisoboti bor,
   * bitta odamning kodi ularni to'ldirib yuborardi.
   */
  @Column({ type: 'varchar', length: 32, nullable: true })
  code: string | null;

  @Column({ name: 'bonus_lot_id', type: 'uuid', nullable: true })
  bonusLotId: string | null;

  @Column({ type: 'varchar', length: 16 })
  reason: GiftReason;

  @Column({ name: 'reward_type', type: 'varchar', length: 16 })
  rewardType: GiftRewardType;

  @Column({ name: 'reward_value', type: 'decimal', precision: 12, scale: 2 })
  rewardValue: string;

  /** Bo'sh — muddatsiz. */
  @Column({ name: 'expires_at', type: 'timestamptz', nullable: true })
  expiresAt: Date | null;

  /** Qaysi buyurtma sabab bo'lgan (ixtiyoriy). */
  @Column({ name: 'order_id', type: 'uuid', nullable: true })
  orderId: string | null;

  /** Ichki izoh — mijozga ko'rinmaydi. */
  @Column({ type: 'varchar', length: 300, nullable: true })
  note: string | null;

  @Column({ name: 'given_by_id', type: 'uuid', nullable: true })
  givenById: string | null;

  @Column({ type: 'jsonb', nullable: true })
  notified: GiftNotified | null;

  @Column({ name: 'revoked_at', type: 'timestamptz', nullable: true })
  revokedAt: Date | null;

  @Column({ name: 'revoked_by_id', type: 'uuid', nullable: true })
  revokedById: string | null;
}
