import { Column, Entity, Index } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import type { BonusKind } from '../modules/bonus/bonus-rules';

/**
 * Mijozga tushgan bitta bonus — «lot» (`modules/bonus/bonus-rules.ts`).
 * `remaining` — undan hali sarflanmagani; muddati o'tsa (`expires_at`)
 * qoldig'i yonadi: alohida yozuv kerak emas, balans faqat tirik lotlardan.
 *
 * `dedupe_key` — bir martalik sovg'a IKKI MARTA tushmasin: `kabinet`,
 * `birthday:2026`, `cashback:<orderId>`. Qo'lda berilganda bo'sh.
 */
@Entity('bonus_lots')
@Index('IDX_bonus_lots_customer', ['companyId', 'customerId', 'createdAt'])
@Index('IDX_bonus_lots_order', ['orderId'], {
  where: '"order_id" IS NOT NULL',
})
@Index('UQ_bonus_lots_dedupe', ['companyId', 'customerId', 'dedupeKey'], {
  unique: true,
  where: '"dedupe_key" IS NOT NULL',
})
export class BonusLot extends BaseTenantEntity {
  @Column({ name: 'customer_id', type: 'uuid' })
  customerId: string;

  /** `BONUS_KINDS`; enum emas — yangi tur migratsiyasiz qo'shilsin. */
  @Column({ type: 'varchar', length: 16 })
  kind: BonusKind;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  amount: string;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  remaining: string;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt: Date;

  @Column({ name: 'dedupe_key', type: 'varchar', length: 80, nullable: true })
  dedupeKey: string | null;

  /** Keshbek qaysi buyurtmadan. */
  @Column({ name: 'order_id', type: 'uuid', nullable: true })
  orderId: string | null;

  /**
   * Keshbek qaysi TO'LANGAN summadan yozilgan — qarz keyin to'lansa faqat
   * farqidan qo'shiladi. Eski lotda bo'sh (to'liq summadan yozilgan).
   */
  @Column({
    name: 'base_amount',
    type: 'decimal',
    precision: 12,
    scale: 2,
    nullable: true,
  })
  baseAmount: string | null;

  /**
   * Buyurtma puli qaytarilgani uchun qaytarib olingan keshbek
   * (`cashback-reclaim.ts`). Ishlatilgani = `amount − remaining − reclaimed`.
   */
  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  reclaimed: string;

  @Column({ name: 'reclaimed_at', type: 'timestamptz', nullable: true })
  reclaimedAt: Date | null;

  /** Qo'lda berilganda — sabab (mijozga ham ko'rinadi). */
  @Column({ type: 'varchar', length: 200, nullable: true })
  note: string | null;

  /** Kim berdi (qo'lda); avtomatik sovg'ada bo'sh. */
  /** Mijozga xabar qaysi kanalda ketgani (tushganda). Bo'sh — xabar yo'q edi. */
  @Column({ type: 'jsonb', nullable: true })
  notified: { telegram: boolean; app: boolean } | null;

  /** «Bonusingiz yonadi» eslatmasi yuborilgan payt (bir marta). */
  @Column({ name: 'expiry_notified_at', type: 'timestamptz', nullable: true })
  expiryNotifiedAt: Date | null;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string | null;
}
