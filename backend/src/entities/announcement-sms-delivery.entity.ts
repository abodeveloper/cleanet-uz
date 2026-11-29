import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * E'lon SMS'i — har mijozga bitta qator (yuborish boshlanganda auditoriya
 * surati). `sms_messages` EMAS: u xizmat SMS'ining oylik chegarasini
 * sanaydi. Raqam saqlanmaydi — yuborish paytida mijoz kartasidan olinadi.
 *
 * Holat: `pending` → `submitted` (Eskiz'ga ketdi) → `delivered` |
 * `failed`; `unknown` — so'rov javobsiz qoldi (QAYTA yuborilmaydi, pul
 * ketgan bo'lishi mumkin); `skipped` — yuborish paytida rozilik yo'q / bekor.
 */
export type AnnouncementSmsDeliveryStatus =
  | 'pending'
  | 'submitted'
  | 'delivered'
  | 'failed'
  | 'unknown'
  | 'skipped';

@Entity('announcement_sms_deliveries')
@Index('UQ_announcement_sms_deliveries_customer', ['announcementId', 'customerId'], { unique: true })
@Index('IDX_announcement_sms_deliveries_status', ['announcementId', 'status'])
@Index('IDX_announcement_sms_deliveries_customer_sent', ['customerId', 'submittedAt'])
export class AnnouncementSmsDelivery {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'announcement_id', type: 'uuid' })
  announcementId: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ name: 'customer_id', type: 'uuid' })
  customerId: string;

  @Column({ type: 'varchar', length: 16, default: 'pending' })
  status: AnnouncementSmsDeliveryStatus;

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
