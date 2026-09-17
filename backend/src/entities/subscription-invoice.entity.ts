import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import {
  SubscriptionInvoiceStatus,
  SubscriptionPaymentMethod,
} from '../common/enums';
import { Company } from './company.entity';
import { User } from './user.entity';

/**
 * Obuna to'lovi — **platforma** hisobiga tushgan pul (korxona kassasi emas).
 *
 * Har uzaytirish bitta qator yozadi: qaysi davrga, qancha, qanday usulda,
 * kim kiritdi. Jurnal append-only — nizoda («men to'lagan edim») dalil bo'ladi,
 * shuning uchun yozuv o'chirilmaydi, xato bo'lsa `CANCELLED` qilinadi.
 *
 * `BaseTenantEntity` dan meros olmaydi: super admin barcha korxonalar bo'yicha
 * o'qiydi, tenant filtri bu jadvalga to'g'ri kelmaydi.
 */
@Entity('subscription_invoices')
@Index(['companyId', 'periodEnd'])
export class SubscriptionInvoice {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @ManyToOne(() => Company, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'company_id' })
  company: Company;

  /** To'lov qoplagan obuna davri. */
  @Column({ name: 'period_start', type: 'timestamptz' })
  periodStart: Date;

  @Column({ name: 'period_end', type: 'timestamptz' })
  periodEnd: Date;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  amount: string;

  @Column({
    type: 'enum',
    enum: SubscriptionInvoiceStatus,
    default: SubscriptionInvoiceStatus.PAID,
  })
  status: SubscriptionInvoiceStatus;

  @Column({
    type: 'enum',
    enum: SubscriptionPaymentMethod,
    default: SubscriptionPaymentMethod.CASH,
  })
  method: SubscriptionPaymentMethod;

  @Column({ name: 'paid_at', type: 'timestamptz', nullable: true })
  paidAt: Date | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  note: string | null;

  /** Yozuvni kiritgan super admin. */
  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User | null;

  /**
   * Onlayn to'lov uchun zaxira (Payme/Click). Hozir qo'lda kiritiladi va bo'sh
   * qoladi — integratsiya qo'shilganda sxemani o'zgartirish kerak bo'lmasin.
   */
  @Column({
    name: 'external_provider',
    type: 'varchar',
    length: 32,
    nullable: true,
  })
  externalProvider: string | null;

  @Column({ name: 'external_id', type: 'varchar', length: 128, nullable: true })
  externalId: string | null;

  /**
   * Click Prepare javobidagi `merchant_prepare_id`.
   * Complete so‘rovida qaytib keladi — mos kelmasa to‘lov rad etiladi.
   */
  @Column({
    name: 'external_prepare_id',
    type: 'bigint',
    nullable: true,
  })
  externalPrepareId: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
