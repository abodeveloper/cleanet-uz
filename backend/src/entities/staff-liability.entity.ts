import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import {
  StaffLiabilitySettlementMethod,
  StaffLiabilityStatus,
  StaffPenaltyType,
} from '../common/enums';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { Order } from './order.entity';
import { User } from './user.entity';
import { WaiverRequest } from './waiver-request.entity';
import { Payroll } from './payroll.entity';

/** Kechish rad etilganda yoziladigan xodim jarimasi (odatda hisobga darhol). */
@Entity('staff_liabilities')
@Index(['companyId', 'workerId', 'status'])
export class StaffLiability extends BaseTenantEntity {
  @Column({ name: 'worker_id', type: 'uuid' })
  workerId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'worker_id' })
  worker: User;

  @Column({ name: 'order_id', type: 'uuid' })
  orderId: string;

  @ManyToOne(() => Order, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_id' })
  order: Order;

  @Column({ name: 'waiver_request_id', type: 'uuid', nullable: true })
  waiverRequestId: string | null;

  @ManyToOne(() => WaiverRequest, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'waiver_request_id' })
  waiverRequest: WaiverRequest | null;

  @Column({ type: 'decimal', precision: 14, scale: 2 })
  amount: string;

  @Column({
    name: 'penalty_type',
    type: 'enum',
    enum: StaffPenaltyType,
    enumName: 'staff_penalty_type_enum',
    default: StaffPenaltyType.WAIVER_REJECTED,
  })
  penaltyType: StaffPenaltyType;

  @Column({
    type: 'enum',
    enum: StaffLiabilityStatus,
    default: StaffLiabilityStatus.OPEN,
  })
  status: StaffLiabilityStatus;

  @Column({
    name: 'settlement_method',
    type: 'enum',
    enum: StaffLiabilitySettlementMethod,
    nullable: true,
  })
  settlementMethod: StaffLiabilitySettlementMethod | null;

  @Column({ name: 'settled_at', type: 'timestamptz', nullable: true })
  settledAt: Date | null;

  @Column({ name: 'settled_by_id', type: 'uuid', nullable: true })
  settledById: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'settled_by_id' })
  settledBy: User | null;

  @Column({ name: 'settlement_note', type: 'text', nullable: true })
  settlementNote: string | null;

  @Column({ name: 'payroll_id', type: 'uuid', nullable: true })
  payrollId: string | null;

  @ManyToOne(() => Payroll, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'payroll_id' })
  payroll: Payroll | null;
}
