import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { StaffPenaltyType } from '../common/enums';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { User } from './user.entity';
import { Expense } from './expense.entity';
import { OrderItem } from './order-item.entity';
import { Order } from './order.entity';
import { Payment } from './payment.entity';
import { EmployeePayment } from './employee-payment.entity';

/** Qo'lda bonus yoki jarima (istalgan paytda). */
export enum PayrollAdjustmentType {
  BONUS = 'bonus',
  PENALTY = 'penalty',
}

/**
 * Xodim hisobiga darhol tushadigan tuzatish.
 * BONUS — qoldiqni oshiradi (+ SALARY chiqim).
 * PENALTY — qoldiqni kamaytiradi (alohida chiqim yo'q).
 */
@Entity('payroll_adjustments')
@Index('IDX_payroll_adjustments_order_item', ['orderItemId'], {
  where: '"order_item_id" IS NOT NULL',
})
@Index(['companyId', 'workerId'])
export class PayrollAdjustment extends BaseTenantEntity {
  @Column({ name: 'worker_id', type: 'uuid' })
  workerId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'worker_id' })
  worker: User;

  @Column({
    type: 'enum',
    enum: PayrollAdjustmentType,
    enumName: 'payroll_adjustments_type_enum',
  })
  type: PayrollAdjustmentType;

  @Column({ type: 'decimal', precision: 14, scale: 2 })
  amount: string;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  /** Jarima bo'lsa — qaysi tur (bonus uchun null). */
  @Column({
    name: 'penalty_type',
    type: 'enum',
    enum: StaffPenaltyType,
    enumName: 'staff_penalty_type_enum',
    nullable: true,
  })
  penaltyType: StaffPenaltyType | null;

  /** Click/terminal farqi kabi buyurtmaga bog‘liq jarima. */
  @Column({ name: 'order_id', type: 'uuid', nullable: true })
  orderId: string | null;

  /**
   * Jarima qaysi BUYUMGA tegishli (masalan yo'qolgan gilam).
   * Buyurtma bog'lanishidan aniqroq: bitta buyurtmada bir nechta buyum bor.
   */
  @Column({ name: 'order_item_id', type: 'uuid', nullable: true })
  orderItemId: string | null;

  @ManyToOne(() => OrderItem, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'order_item_id' })
  orderItem: OrderItem | null;

  /**
   * Jarima qaysi YO'QOTISH ISHIGA tegishli — buyum bog'lanishidan aniqroq
   * (bir buyumda bir nechta yo'qotish ishi bo'lishi mumkin).
   */
  @Column({ name: 'loss_case_id', type: 'uuid', nullable: true })
  lossCaseId: string | null;

  /**
   * Jarima qaysi KUN YOPISHDAGI kamomad uchun yozilgan. Bog'lanishsiz
   * «bu jarima qaysi kamomadniki?» va «kamomadning qanchasi undirildi?»
   * degan savollarga faqat izoh matnini o'qib javob topilardi.
   */
  @Column({ name: 'cash_close_id', type: 'uuid', nullable: true })
  cashCloseId: string | null;

  /**
   * Rag'bat (jamoa kunlik natijasi) — TIZIM yozgan mukofot. Bog'lanish
   * bekor qilishni ikki tomonga ulaydi: hisobdan bekor qilinsa rag'bat
   * ham, rag'bat sahifasidan bekor qilinsa mukofot ham yopiladi.
   */
  @Column({ name: 'incentive_award_id', type: 'uuid', nullable: true })
  incentiveAwardId: string | null;

  @ManyToOne(() => Order, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'order_id' })
  order: Order | null;

  @Column({ name: 'recorded_at', type: 'timestamptz' })
  recordedAt: Date;

  @Column({ name: 'recorded_by_id', type: 'uuid', nullable: true })
  recordedById: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'recorded_by_id' })
  recordedBy: User | null;

  /** Bonus uchun yaratilgan SALARY chiqim. */
  @Column({ name: 'expense_id', type: 'uuid', nullable: true })
  expenseId: string | null;

  @ManyToOne(() => Expense, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'expense_id' })
  expense: Expense | null;

  /**
   * MIJOZ to'lovi — Click/terminal farqi jarimasida nizoli to'lov.
   *
   * Bu ustun FAQAT `payments` ga ishora qiladi. Ilgari naqd berilgan
   * bonusning xodim to'lovi (`employee_payments`) ham shu yerga
   * yozilardi va ikkala jadvalga bir vaqtda ishora qila olmaydigan
   * ustun tashqi kalitni buzardi: «Naqd berildi» belgilangan mukofot
   * umuman saqlanmasdi. Xodim to'lovi endi `employee_payment_id` da.
   */
  @Column({ name: 'payment_id', type: 'uuid', nullable: true })
  paymentId: string | null;

  @ManyToOne(() => Payment, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'payment_id' })
  payment: Payment | null;

  /** Bonus naqd berilganda yoziladigan xodim to'lovi (settlement). */
  @Column({ name: 'employee_payment_id', type: 'uuid', nullable: true })
  employeePaymentId: string | null;

  @ManyToOne(() => EmployeePayment, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'employee_payment_id' })
  employeePayment: EmployeePayment | null;

  /**
   * BEKOR QILINGAN (storno) — yozuv o'chirilmaydi, tarixda qoladi.
   *
   * Muhrlangan oydagi yoki tizim yozgan (qayta yuvish, kechish radi, to'lov
   * farqi, yo'qotish ishi) mukofot/jarima O'CHIRILMAYDI: o'chirish o'tgan
   * oy ko'chirmasini va imzolangan varaqani jimgina o'zgartirardi. O'rniga
   * bekor qilinadi — qoldiqqa bekor qilingan KUNDA qaytadi, asl yozuv esa
   * o'z kunida «bekor qilingan» belgisi bilan turadi. Bekor qilingan yozuv
   * hech bir yig'indiga kirmaydi (`cancelled_at IS NULL`).
   */
  @Column({ name: 'cancelled_at', type: 'timestamptz', nullable: true })
  cancelledAt: Date | null;

  @Column({ name: 'cancelled_by_id', type: 'uuid', nullable: true })
  cancelledById: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'cancelled_by_id' })
  cancelledBy: User | null;

  @Column({ name: 'cancel_reason', type: 'text', nullable: true })
  cancelReason: string | null;
}
