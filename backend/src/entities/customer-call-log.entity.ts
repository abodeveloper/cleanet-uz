import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { CustomerCallLogType } from '../common/enums';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { Customer } from './customer.entity';
import { CustomerFollowUp } from './customer-follow-up.entity';
import { Order } from './order.entity';
import { User } from './user.entity';

@Entity('customer_call_logs')
@Index(['companyId', 'customerId', 'createdAt'])
export class CustomerCallLog extends BaseTenantEntity {
  @Column({ name: 'customer_id', type: 'uuid' })
  customerId: string;

  @Column({ name: 'operator_id', type: 'uuid' })
  operatorId: string;

  @Column({
    type: 'enum',
    enum: CustomerCallLogType,
  })
  type: CustomerCallLogType;

  @Column({ name: 'phone_number', length: 20 })
  phoneNumber: string;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ name: 'reason_category', type: 'varchar', length: 64, nullable: true })
  reasonCategory: string | null;

  @Column({ name: 'order_id', type: 'uuid', nullable: true })
  orderId: string | null;

  @Column({ name: 'follow_up_id', type: 'uuid', nullable: true })
  followUpId: string | null;

  @Column({ name: 'scheduled_at', type: 'timestamptz', nullable: true })
  scheduledAt: Date | null;

  @ManyToOne(() => Customer, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'customer_id' })
  customer: Customer;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'operator_id' })
  operator: User;

  @ManyToOne(() => Order, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'order_id' })
  order: Order | null;

  @ManyToOne(() => CustomerFollowUp, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'follow_up_id' })
  followUp: CustomerFollowUp | null;
}
