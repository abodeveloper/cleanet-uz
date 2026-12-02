import { Column, Entity, Index } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';

/**
 * Holat: `visited` — do'st havola orqali botni ochdi; `ordered` — birinchi
 * buyurtmasiga do'st chegirmasi qo'shildi; `rewarded` — o'sha buyurtma
 * yakunlandi, taklif qilganga mukofot berildi (`ReferralsService.sweep`).
 * Do'st buyurtmasi bekor qilinsa `ordered` → `visited`: keyingi birinchi
 * buyurtmasi hisoblanadi.
 */
export const REFERRAL_STATUSES = ['visited', 'ordered', 'rewarded'] as const;
export type ReferralStatus = (typeof REFERRAL_STATUSES)[number];

/**
 * «Do'st tavsiyasi» — bitta do'st (Telegram chat) bitta taklif qilganga
 * bog'lanadi: birinchi bosilgan havola yutadi (`UQ_referrals_friend_chat`).
 * Mukofot alohida jadvalda EMAS: `rewarded` qatorining o'zi — summa va
 * muddat shu yerda, ishlatilgani `order_promotions.referral_id` dan.
 */
@Entity('referrals')
@Index('UQ_referrals_friend_chat', ['companyId', 'friendChatId'], {
  unique: true,
})
@Index('IDX_referrals_referrer', ['companyId', 'referrerId'])
@Index('IDX_referrals_status', ['status'])
export class Referral extends BaseTenantEntity {
  @Column({ name: 'referrer_id', type: 'uuid' })
  referrerId: string;

  @Column({ name: 'friend_chat_id', type: 'varchar', length: 64 })
  friendChatId: string;

  /** Do'st bazada paydo bo'lganda (raqam ulashgan yoki buyurtma ochilgan). */
  @Column({ name: 'friend_customer_id', type: 'uuid', nullable: true })
  friendCustomerId: string | null;

  @Column({ type: 'varchar', length: 12, default: 'visited' })
  status: ReferralStatus;

  /** Do'stning birinchi buyurtmasi (`ordered` va `rewarded` da). */
  @Column({ name: 'friend_order_id', type: 'uuid', nullable: true })
  friendOrderId: string | null;

  /** Qaysi «Do'st tavsiyasi» aksiyasi bo'yicha (buyurtmaga qo'shilganda). */
  @Column({ name: 'promotion_id', type: 'uuid', nullable: true })
  promotionId: string | null;

  /** Taklif qilganga berilgan summa — berilgan paytdagi aksiya shartidan. */
  @Column({
    name: 'reward_amount',
    type: 'decimal',
    precision: 12,
    scale: 2,
    nullable: true,
  })
  rewardAmount: string | null;

  @Column({ name: 'rewarded_at', type: 'timestamptz', nullable: true })
  rewardedAt: Date | null;

  @Column({ name: 'expires_at', type: 'timestamptz', nullable: true })
  expiresAt: Date | null;
}
