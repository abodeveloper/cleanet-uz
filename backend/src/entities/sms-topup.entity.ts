import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Korxonaning SMS balansini to'ldirish — Cleanet'ga to'lov (obuna to'lovi
 * kabi platformaning Click hisobiga), korxona kassasiga YOZILMAYDI.
 * Pul `sms_balance_entries` ga faqat `paid` bo'lganda tushadi.
 */
export type SmsTopupStatus = 'pending' | 'paid' | 'cancelled';
export type SmsTopupMethod = 'click' | 'manual';

@Entity('sms_topups')
@Index('IDX_sms_topups_company_created', ['companyId', 'createdAt'])
export class SmsTopup {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ type: 'decimal', precision: 14, scale: 2 })
  amount: string;

  @Column({ type: 'varchar', length: 16, default: 'pending' })
  status: SmsTopupStatus;

  @Column({ type: 'varchar', length: 16 })
  method: SmsTopupMethod;

  @Column({ name: 'paid_at', type: 'timestamptz', nullable: true })
  paidAt: Date | null;

  /** Qo'lda qo'shishda sabab majburiy; Click'da izoh. */
  @Column({ type: 'varchar', length: 300, nullable: true })
  note: string | null;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string | null;

  /** Click `click_trans_id`. */
  @Column({ name: 'external_id', type: 'varchar', length: 128, nullable: true })
  externalId: string | null;

  /** Click Prepare'da berilgan `merchant_prepare_id`. */
  @Column({ name: 'external_prepare_id', type: 'varchar', length: 64, nullable: true })
  externalPrepareId: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
