import { Column, Entity, Index } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';

/**
 * Aksiya qanday ishga tushadi: `code` — mijoz yoki operator kod kiritadi;
 * `channel` — mijoz bot yoki Kabinet orqali murojaat qilsa, avtomatik
 * (faqat BIRINCHI shunday buyurtmaga — rahbar qarori 2026-12-02);
 * `referral` — «Do'st tavsiyasi»: havola orqali kelgan do'stga birinchi
 * buyurtmaga chegirma, taklif qilganga keyingi buyurtmaga (2-bosqich).
 * Postgres enum emas, varchar: yangi tur migratsiyasiz qo'shiladi.
 */
export const PROMOTION_KINDS = ['code', 'channel', 'referral'] as const;
export type PromotionKind = (typeof PROMOTION_KINDS)[number];

export const PROMOTION_REWARD_TYPES = ['percent', 'amount'] as const;
export type PromotionRewardType = (typeof PROMOTION_REWARD_TYPES)[number];

/** Kanal bonusi qaysi kanallarda (`customer_order_requests.via` qiymatlari). */
export const PROMOTION_CHANNELS = ['bot', 'app'] as const;
export type PromotionChannel = (typeof PROMOTION_CHANNELS)[number];

@Entity('promotions')
@Index('IDX_promotions_company_created', ['companyId', 'createdAt'])
// Kod servisda KATTA harfga keltiriladi — shuning uchun oddiy unique indeks
// katta-kichik harf farqsiz yagonalikni beradi (`lower()` indeksi kerak emas).
@Index('UQ_promotions_company_code', ['companyId', 'code'], {
  unique: true,
  where: '"code" IS NOT NULL',
})
export class Promotion extends BaseTenantEntity {
  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ type: 'varchar', length: 16 })
  kind: PromotionKind;

  /** Kod KATTA harfda saqlanadi; korxona ichida yagona. */
  @Column({ type: 'varchar', length: 32, nullable: true })
  code: string | null;

  @Column({ name: 'reward_type', type: 'varchar', length: 16 })
  rewardType: PromotionRewardType;

  @Column({ name: 'reward_value', type: 'decimal', precision: 12, scale: 2 })
  rewardValue: string;

  /** Foizli chegirmaning eng katta summasi; bo'sh = chegarasiz. */
  @Column({
    name: 'max_discount',
    type: 'decimal',
    precision: 12,
    scale: 2,
    nullable: true,
  })
  maxDiscount: string | null;

  /** Yakuniy (o'lchangan) summa shundan kam bo'lsa chegirma 0. */
  @Column({
    name: 'min_order_amount',
    type: 'decimal',
    precision: 12,
    scale: 2,
    nullable: true,
  })
  minOrderAmount: string | null;

  @Column({ name: 'starts_at', type: 'timestamptz', nullable: true })
  startsAt: Date | null;

  @Column({ name: 'ends_at', type: 'timestamptz', nullable: true })
  endsAt: Date | null;

  /** Jami necha buyurtmaga; bo'sh = cheksiz. */
  @Column({ name: 'total_limit', type: 'int', nullable: true })
  totalLimit: number | null;

  /** Bitta mijozga necha marta; bo'sh = cheksiz. */
  @Column({
    name: 'per_customer_limit',
    type: 'int',
    nullable: true,
    default: 1,
  })
  perCustomerLimit: number | null;

  /** Faqat birinchi buyurtmasini berayotgan mijozga. */
  @Column({ name: 'new_customers_only', type: 'boolean', default: false })
  newCustomersOnly: boolean;

  /** Kanal bonusi uchun: qaysi kanallar. `code` turida bo'sh. */
  @Column({ type: 'jsonb', nullable: true })
  channels: PromotionChannel[] | null;

  /**
   * «Do'st tavsiyasi»: taklif qilganga keyingi buyurtmaga summa (do'stning
   * buyurtmasi yakunlanganda beriladi). Boshqa turlarda bo'sh.
   */
  @Column({
    name: 'referrer_reward_amount',
    type: 'decimal',
    precision: 12,
    scale: 2,
    nullable: true,
  })
  referrerRewardAmount: string | null;

  /** Taklif qilgan mukofoti necha kun amal qiladi. */
  @Column({ name: 'referrer_valid_days', type: 'int', nullable: true })
  referrerValidDays: number | null;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string | null;
}
