import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { PaymentMethod, PaymentStatus, PaymentType } from '../common/enums';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { Order } from './order.entity';
import { User } from './user.entity';

@Entity('payments')
// Bu jadvalda PK'dan boshqa indeks yo'q edi — kassa va hisobotlar butun
// jadvalni skanerlardi.
@Index('IDX_payments_order', ['orderId'])
@Index('IDX_payments_company_status_created', [
  'companyId',
  'status',
  'createdAt',
])
@Index(
  'IDX_payments_company_collected_status',
  ['companyId', 'collectedById', 'status'],
  { where: '"collected_by_id" IS NOT NULL' },
)
@Index('IDX_payments_company_created', ['companyId', 'createdAt'])
export class Payment extends BaseTenantEntity {
  @Column({ name: 'order_id', type: 'uuid' })
  orderId: string;

  @ManyToOne(() => Order, (order) => order.payments, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_id' })
  order: Order;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  amount: string;

  @Column({ name: 'payment_method', type: 'enum', enum: PaymentMethod })
  paymentMethod: PaymentMethod;

  @Column({
    type: 'enum',
    enum: PaymentStatus,
    default: PaymentStatus.COMPLETED,
  })
  status: PaymentStatus;

  @Column({
    type: 'enum',
    enum: PaymentType,
    default: PaymentType.ORDER,
  })
  type: PaymentType;

  @Column({ name: 'collected_by_id', type: 'uuid', nullable: true })
  collectedById: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'collected_by_id' })
  collectedBy: User | null;

  @Column({ name: 'confirmed_by_id', type: 'uuid', nullable: true })
  confirmedById: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'confirmed_by_id' })
  confirmedBy: User | null;

  @Column({ name: 'confirmed_at', type: 'timestamptz', nullable: true })
  confirmedAt: Date | null;

  /** Click/terminal to'lovi uchun chek (kvitansiya) rasmi URL'i (ixtiyoriy). */
  @Column({ name: 'receipt_url', type: 'text', nullable: true })
  receiptUrl: string | null;

  /** To'lovni tizimga kiritgan (qayd etgan) foydalanuvchi. */
  @Column({ name: 'recorded_by_id', type: 'uuid', nullable: true })
  recordedById: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'recorded_by_id' })
  recordedBy: User | null;
}
