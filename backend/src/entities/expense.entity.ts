import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { ExpenseCategory, ExpensePaidBy, ExpenseStatus } from '../common/enums';
import { OrderItem } from './order-item.entity';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { User } from './user.entity';
import { EmployeePayment } from './employee-payment.entity';

@Entity('expenses')
@Index('IDX_expenses_order_item', ['orderItemId'], {
  where: '"order_item_id" IS NOT NULL',
})
@Index(['companyId', 'status', 'createdAt'])
@Index(['companyId', 'payerId', 'status'])
export class Expense extends BaseTenantEntity {
  @Column({ type: 'decimal', precision: 12, scale: 2 })
  amount: string;

  @Column({ type: 'enum', enum: ExpenseCategory })
  category: ExpenseCategory;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  /** Chek/kvitansiya rasmi (ixtiyoriy). */
  /**
   * Chiqim qaysi BUYUMGA tegishli (masalan yo'qolgan gilam uchun tovon).
   *
   * Ilgari bunday bog'lanish yo'q edi va tovon izohdagi matn bo'lib qolardi —
   * «yo'qotishlar bizga qancha turdi?» degan savolga javob berib bo'lmasdi.
   */
  @Column({ name: 'order_item_id', type: 'uuid', nullable: true })
  orderItemId: string | null;

  @ManyToOne(() => OrderItem, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'order_item_id' })
  orderItem: OrderItem | null;

  /**
   * Tovon qaysi YO'QOTISH ISHIGA tegishli.
   *
   * Buyum bog'lanishidan aniqroq: bitta buyum topilib, keyin yana yo'qolishi
   * mumkin — o'shanda ikkita ish bo'ladi va qaysi tovon qaysinikiligi faqat
   * shu ustundan bilinadi. `order_item_id` ataylab saqlanadi (eski yozuvlar).
   */
  @Column({ name: 'loss_case_id', type: 'uuid', nullable: true })
  lossCaseId: string | null;

  @Column({ name: 'receipt_url', type: 'text', nullable: true })
  receiptUrl: string | null;

  /** Chiqim sodir bo'lgan sana. */
  @Column({ name: 'spent_at', type: 'timestamptz' })
  spentAt: Date;

  @Column({
    type: 'enum',
    enum: ExpenseStatus,
    default: ExpenseStatus.PENDING,
  })
  status: ExpenseStatus;

  /**
   * Kim to'lagan: kassa yoki xodim cho'ntagi.
   * Xodim to'lagan + tasdiqlangan → qaytarilmaguncha xodim balansiga qo'shiladi.
   */
  @Column({
    name: 'paid_by',
    type: 'enum',
    enum: ExpensePaidBy,
    default: ExpensePaidBy.COMPANY_CASH,
  })
  paidBy: ExpensePaidBy;

  /**
   * Korxona puli QAYERDAN to'landi (paidBy=company_cash): kassa, karta yoki
   * bank. Bo'sh — tasdiqlagan odamning kassasidan (naqd).
   */
  @Column({ name: 'source_place_id', type: 'uuid', nullable: true })
  sourcePlaceId: string | null;

  /** Cho'ntaktan to'lagan xodim (paidBy=employee). */
  @Column({ name: 'payer_id', type: 'uuid', nullable: true })
  payerId: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'payer_id' })
  payer: User | null;

  /** Korxona qaytargan vaqt (null = hali to'liq qaytarilmagan). */
  @Column({ name: 'reimbursed_at', type: 'timestamptz', nullable: true })
  reimbursedAt: Date | null;

  /**
   * Qisman/to'liq qaytarilgan summa (FIFO).
   * reimbursedAmount >= amount bo'lsa reimbursedAt qo'yiladi.
   */
  @Column({
    name: 'reimbursed_amount',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
  })
  reimbursedAmount: string;

  /** Qaysi xodim to'lovi orqali to'liq yopilgan (oxirgi). */
  @Column({ name: 'reimbursement_payment_id', type: 'uuid', nullable: true })
  reimbursementPaymentId: string | null;

  @ManyToOne(() => EmployeePayment, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'reimbursement_payment_id' })
  reimbursementPayment: EmployeePayment | null;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User | null;

  /** Kim qo'shgani (rol) — audit uchun. */
  @Column({
    name: 'created_by_role',
    type: 'varchar',
    length: 50,
    nullable: true,
  })
  createdByRole: string | null;

  /** Admin (tasdiqlagan yoki rad etgan). status maydoni qaysi ekanini bildiradi. */
  @Column({ name: 'reviewed_by_id', type: 'uuid', nullable: true })
  reviewedById: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'reviewed_by_id' })
  reviewedBy: User | null;

  @Column({ name: 'reviewed_at', type: 'timestamptz', nullable: true })
  reviewedAt: Date | null;

  @Column({ name: 'reject_reason', type: 'text', nullable: true })
  rejectReason: string | null;
}
