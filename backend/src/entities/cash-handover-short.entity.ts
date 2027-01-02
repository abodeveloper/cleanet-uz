import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { User } from './user.entity';

/** Xodimning javobi: kamlik to'g'ri yoki pul to'liq berilgan. */
export type HandoverShortAnswer = 'agreed' | 'disputed';
/** Rahbar qarori: qolgan pul kimda. */
export type HandoverShortHolder = 'cashier' | 'worker';

/**
 * Kassir xodim pulini KAM qabul qilgani (cash-model.md, 31-qator).
 *
 * Faqat dalil: pulni ko'chirmaydi. Summalar nusxalanadi, chunki qoldiq to'lov
 * keyin yana qisman qabul qilinishi yoki buyurtma bilan bo'linishi mumkin.
 */
@Entity('cash_handover_shorts')
@Index('IDX_cash_handover_shorts_company_worker', ['companyId', 'workerId'])
// Bitta qoldiqda bitta ochiq kamlik: qabul ikki marta bosilsa ham.
@Index('UQ_cash_handover_shorts_open', ['remainderPaymentId'], {
  unique: true,
  where: `"closed_at" IS NULL`,
})
export class CashHandoverShort extends BaseTenantEntity {
  @Column({ name: 'worker_id', type: 'uuid' })
  workerId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'worker_id' })
  worker: User;

  @Column({ name: 'cashier_id', type: 'uuid', nullable: true })
  cashierId: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'cashier_id' })
  cashier: User | null;

  /** Kassir qabul qilgan qism. */
  @Column({ name: 'payment_id', type: 'uuid' })
  paymentId: string;

  /** Xodimda qolgan (PENDING) qism — bahs shu yozuv ustida. */
  @Column({ name: 'remainder_payment_id', type: 'uuid' })
  remainderPaymentId: string;

  @Column({ name: 'expected_amount', type: 'decimal', precision: 14, scale: 2 })
  expectedAmount: string;

  @Column({ name: 'accepted_amount', type: 'decimal', precision: 14, scale: 2 })
  acceptedAmount: string;

  @Column({ name: 'short_amount', type: 'decimal', precision: 14, scale: 2 })
  shortAmount: string;

  @Column({ name: 'cashier_note', type: 'text', nullable: true })
  cashierNote: string | null;

  /** Xodim «Topshirdim» bosgan payt; bo'sh — bosmagan. */
  @Column({ name: 'handed_over_at', type: 'timestamptz', nullable: true })
  handedOverAt: Date | null;

  @Column({ type: 'varchar', length: 16, nullable: true })
  answer: HandoverShortAnswer | null;

  @Column({ name: 'answer_note', type: 'text', nullable: true })
  answerNote: string | null;

  @Column({ name: 'answered_at', type: 'timestamptz', nullable: true })
  answeredAt: Date | null;

  @Column({ type: 'varchar', length: 16, nullable: true })
  decision: HandoverShortHolder | null;

  @Column({ name: 'decision_note', type: 'text', nullable: true })
  decisionNote: string | null;

  @Column({ name: 'decided_by_id', type: 'uuid', nullable: true })
  decidedById: string | null;

  @Column({ name: 'decided_at', type: 'timestamptz', nullable: true })
  decidedAt: Date | null;

  /** Qoldiq qabul qilingan payt. */
  @Column({ name: 'closed_at', type: 'timestamptz', nullable: true })
  closedAt: Date | null;
}
