import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { User } from './user.entity';

export type PayReceiptAnswer = 'received' | 'not_received';
export type PayReceiptDecision = 'given' | 'not_given';

/**
 * Xodimga yozilgan pulni xodimning o'zi tasdiqlashi: «Oldim» / «Olmadim».
 *
 * Faqat dalil — daftar va qoldiqqa tegmaydi (payout-payday.md). Alohida jadval:
 * bitta berish ikki yozuvga bo'linishi mumkin (maosh + avans), to'lov
 * o'chirilsa ham kim nima degani qoladi.
 */
@Entity('employee_pay_receipts')
@Index('IDX_employee_pay_receipts_company_worker', ['companyId', 'workerId'])
export class EmployeePayReceipt extends BaseTenantEntity {
  @Column({ name: 'worker_id', type: 'uuid' })
  workerId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'worker_id' })
  worker: User;

  /** Pulni yozgan odam: kassir yoki rahbar. */
  @Column({ name: 'giver_id', type: 'uuid', nullable: true })
  giverId: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'giver_id' })
  giver: User | null;

  @Column({ name: 'payment_ids', type: 'uuid', array: true })
  paymentIds: string[];

  @Column({ type: 'decimal', precision: 14, scale: 2 })
  amount: string;

  @Column({ name: 'paid_at', type: 'timestamptz' })
  paidAt: Date;

  @Column({ name: 'is_bonus', type: 'boolean', default: false })
  isBonus: boolean;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ type: 'varchar', length: 16, nullable: true })
  answer: PayReceiptAnswer | null;

  @Column({ name: 'answer_note', type: 'text', nullable: true })
  answerNote: string | null;

  @Column({ name: 'answered_at', type: 'timestamptz', nullable: true })
  answeredAt: Date | null;

  @Column({ type: 'varchar', length: 16, nullable: true })
  decision: PayReceiptDecision | null;

  @Column({ name: 'decision_note', type: 'text', nullable: true })
  decisionNote: string | null;

  @Column({ name: 'decided_by_id', type: 'uuid', nullable: true })
  decidedById: string | null;

  @Column({ name: 'decided_at', type: 'timestamptz', nullable: true })
  decidedAt: Date | null;

  /** To'lov o'chirilgan yoki summasi o'zgarib, savol qaytadan berilgan payt. */
  @Column({ name: 'closed_at', type: 'timestamptz', nullable: true })
  closedAt: Date | null;
}
