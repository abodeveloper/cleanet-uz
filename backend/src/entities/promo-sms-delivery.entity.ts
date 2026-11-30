import {
  Column,
  CreateDateColumn,
  Entity,
  Generated,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * SMS xabarnoma — har mijozga bitta qator (yuborish boshlanganda auditoriya
 * surati). `sms_messages` EMAS: u xizmat SMS'ining oylik chegarasini
 * sanaydi. Raqam saqlanmaydi — yuborish paytida mijoz kartasidan olinadi.
 *
 * Holat: `pending` → `submitted` (Eskiz'ga ketdi) → `delivered` |
 * `failed`; `unknown` — so'rov javobsiz qoldi (QAYTA yuborilmaydi, pul
 * ketgan bo'lishi mumkin); `skipped` — yuborish paytida rozilik yo'q;
 * `rejected` — Eskiz partiyani aniq rad etdi (4xx), SMS ketmagan;
 * `expired` — SMS uzoq yuborib bo'lmadi (`PROMO_SMS_STALE_HOURS`), ketmagan.
 */
export type PromoSmsDeliveryStatus =
  | 'pending'
  | 'submitted'
  | 'delivered'
  | 'failed'
  | 'unknown'
  | 'skipped'
  | 'rejected'
  | 'expired';

@Entity('promo_sms_deliveries')
@Index('UQ_promo_sms_deliveries_customer', ['campaignId', 'customerId'], {
  unique: true,
})
@Index('IDX_promo_sms_deliveries_status', ['campaignId', 'status'])
@Index('IDX_promo_sms_deliveries_customer_sent', ['customerId', 'submittedAt'])
export class PromoSmsDelivery {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /**
   * Eskiz'ga `user_sms_id` bo'lib ketadigan qisqa raqam (ko'pi bilan 12 belgi —
   * Eskiz hujjati; uuid sig'masdi). Callback va holat so'rovi shu bilan topadi.
   */
  @Index('UQ_promo_sms_deliveries_ref', { unique: true })
  @Generated('increment')
  @Column({ type: 'bigint' })
  ref: string;

  @Column({ name: 'campaign_id', type: 'uuid' })
  campaignId: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ name: 'customer_id', type: 'uuid' })
  customerId: string;

  @Column({ type: 'varchar', length: 16, default: 'pending' })
  status: PromoSmsDeliveryStatus;

  /** Eskiz qism holati (DELIVRD, UNDELIV …). */
  @Column({ name: 'eskiz_status', type: 'varchar', length: 24, nullable: true })
  eskizStatus: string | null;

  @Column({ type: 'int', default: 1 })
  parts: number;

  @Column({ name: 'submitted_at', type: 'timestamptz', nullable: true })
  submittedAt: Date | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  error: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
