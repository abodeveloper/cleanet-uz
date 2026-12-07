import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { PromoAudience } from '../modules/promo-sms/promo-sms-audience';

/**
 * SMS xabarnoma (reklama SMS tarqatmasi) — `modules/promo-sms`. E'lonlardan
 * ATAYLAB alohida (rahbar qarori, 2026-11-29): e'lon Kabinet va botda turadi,
 * xabarnoma — bir martalik pullik tarqatma (moderatsiya, balans, natija).
 *
 * Tarqatma faqat TASDIQLANGAN matndan ochiladi (`promo_sms_templates`) va
 * uning nusxasini saqlaydi (`text`, `full_text`) — matn keyin o'chirilsa
 * ham natija nima ketganini aytadi. Qoralama yo'q: ochilishi bilan rejada.
 *
 * Holat: `scheduled` → `sending` → `sent`; `cancelled` — sabab `error` da
 * (rahbar bekor qildi yoki boshlash tekshiruvi o'tmadi).
 */
export type PromoSmsCampaignStatus = 'scheduled' | 'sending' | 'sent' | 'cancelled';

@Entity('promo_sms_campaigns')
@Index('IDX_promo_sms_campaigns_company', ['companyId', 'createdAt'])
@Index('IDX_promo_sms_campaigns_status', ['status', 'sendAt'])
export class PromoSmsCampaign {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  /** Qaysi matndan (o'chirilsa — `null`, nusxa qoladi). */
  @Column({ name: 'template_id', type: 'uuid', nullable: true })
  templateId: string | null;

  /**
   * Matnda aksiya kodi bo'lsa — o'sha aksiya (`promoCodeInText`, yaratishda).
   * «SMS'dan keyin» natijasi shundan.
   */
  @Index('IDX_promo_sms_campaigns_promotion')
  @Column({ name: 'promotion_id', type: 'uuid', nullable: true })
  promotionId: string | null;

  /** Matn nusxasi (o'rta qism). */
  @Column({ type: 'varchar', length: 400, nullable: true })
  text: string | null;

  /** Yuboriladigan to'liq matn nusxasi («<SMS nomi>: <matn>»). */
  @Column({ name: 'full_text', type: 'varchar', length: 500, nullable: true })
  full: string | null;

  /** Kimga: `promo-sms-audience.ts` → `sanitizePromoAudience`. */
  @Column({ type: 'jsonb', default: () => `'{"kind":"all"}'` })
  audience: PromoAudience;

  @Column({ type: 'varchar', length: 16, default: 'scheduled' })
  status: PromoSmsCampaignStatus;

  @Column({ name: 'send_at', type: 'timestamptz', nullable: true })
  sendAt: Date | null;

  /** Eskiz `dispatch_id` — yakuniy narx shu bo'yicha so'raladi. */
  @Column({ name: 'dispatch_id', type: 'int', nullable: true })
  dispatchId: number | null;

  @Column({ name: 'started_at', type: 'timestamptz', nullable: true })
  startedAt: Date | null;

  @Column({ name: 'finished_at', type: 'timestamptz', nullable: true })
  finishedAt: Date | null;

  @Column({ type: 'int', default: 0 })
  total: number;

  /** Balansdan band qilingan taxmin (ustama bilan). */
  @Column({ type: 'int', default: 0 })
  reserved: number;

  @Column({ name: 'settled_at', type: 'timestamptz', nullable: true })
  settledAt: Date | null;

  /** Haqiqiy narx + ustama. */
  @Column({ type: 'int', nullable: true })
  cost: number | null;

  /** Eskiz haqiqiy narxi (ustamasiz) — yakunda; daromad = `cost` − shu. */
  @Column({ name: 'eskiz_cost', type: 'int', nullable: true })
  eskizCost: number | null;

  /** `total-by-dispatch` xom javobi. */
  @Column({ name: 'settle_raw', type: 'text', nullable: true })
  settleRaw: string | null;

  @Column({ type: 'varchar', length: 40, nullable: true })
  error: string | null;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
