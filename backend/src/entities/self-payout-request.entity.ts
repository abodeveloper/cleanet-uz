import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import type { PayrollPaymentType } from '../common/enums';
import { User } from './user.entity';

export type SelfPayoutKind = 'payment' | 'bonus';
export type SelfPayoutStatus =
  'pending' | 'approved' | 'rejected' | 'cancelled';

/**
 * Kassir O'ZIGA yoki BOSHQA KASSIRGA yozgan pul — rahbar tasdiqlaguncha shu yerda turadi.
 *
 * `employee_payments` ga «kutilmoqda» holati qo'shilmagan: qoldiq, to'lov
 * kuni, ko'chirma va daftar o'sha jadvalni o'qiydi, bittasida filtr unutilsa
 * tasdiqlanmagan pul berilgan hisoblanardi.
 */
@Entity('self_payout_requests')
@Index(['companyId', 'status'])
// Bir turdan bitta kutayotgan so'rov: ikki marta bosilsa ikki marta pul chiqmasin.
@Index('UQ_self_payout_requests_pending', ['workerId', 'kind'], {
  unique: true,
  where: `"status" = 'pending'`,
})
export class SelfPayoutRequest extends BaseTenantEntity {
  /** Pulni oladigan kassir. */
  @Column({ name: 'worker_id', type: 'uuid' })
  workerId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'worker_id' })
  worker: User;

  /** So'ragan kassir — pul SHU odamning kassasidan chiqadi. Bo'sh: oluvchining o'zi. */
  @Column({ name: 'requested_by_id', type: 'uuid', nullable: true })
  requestedById: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'requested_by_id' })
  requestedBy: User | null;

  @Column({ type: 'varchar', length: 16 })
  kind: SelfPayoutKind;

  @Column({ type: 'decimal', precision: 14, scale: 2 })
  amount: string;

  /** Faqat `payment` da. */
  @Column({ name: 'payment_type', type: 'varchar', length: 32, nullable: true })
  paymentType: PayrollPaymentType | null;

  /** Faqat `bonus` da: darhol naqd olinadimi yoki hisobga yoziladimi. */
  @Column({ name: 'paid_in_cash', type: 'boolean', default: false })
  paidInCash: boolean;

  @Column({ name: 'source_place_id', type: 'uuid', nullable: true })
  sourcePlaceId: string | null;

  @Column({ name: 'cash_close_id', type: 'uuid', nullable: true })
  cashCloseId: string | null;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ type: 'varchar', length: 16, default: 'pending' })
  status: SelfPayoutStatus;

  @Column({ name: 'reviewed_by_id', type: 'uuid', nullable: true })
  reviewedById: string | null;

  @Column({ name: 'reviewed_at', type: 'timestamptz', nullable: true })
  reviewedAt: Date | null;

  @Column({ name: 'reject_reason', type: 'text', nullable: true })
  rejectReason: string | null;

  /** Tasdiqdan keyin yaratilgan yozuv: to'lov yoki mukofot. */
  @Column({ name: 'result_id', type: 'uuid', nullable: true })
  resultId: string | null;
}
