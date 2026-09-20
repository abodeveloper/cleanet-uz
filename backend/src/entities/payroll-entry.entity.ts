import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { PayrollRole } from '../common/enums';
import { User } from './user.entity';
import { Payroll } from './payroll.entity';

/** Payrolldagi bitta ishchi qatori — snapshot (yopilgandan keyin o'zgarmaydi). */
@Entity('payroll_entries')
@Index(['companyId', 'payrollId'])
@Index(['companyId', 'workerId'])
export class PayrollEntry extends BaseTenantEntity {
  @Column({ name: 'payroll_id', type: 'uuid' })
  payrollId: string;

  @ManyToOne(() => Payroll, (payroll) => payroll.entries, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'payroll_id' })
  payroll: Payroll;

  @Column({ name: 'worker_id', type: 'uuid' })
  workerId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'worker_id' })
  worker: User;

  /** Xodim roli (washer/packager/driver/operator/cashier/company_admin). */
  @Column({
    type: 'enum',
    enum: PayrollRole,
    enumName: 'payroll_entries_role_enum',
  })
  role: PayrollRole;

  /** Yakunlangan ish soni (COUNTED yozuvlar ulushi bo'yicha). */
  @Column({
    name: 'work_count',
    type: 'decimal',
    precision: 12,
    scale: 4,
    default: 0,
  })
  workCount: string;

  /** Jami o'lchov (m² yoki dona, ulushga proporsional). */
  @Column({
    name: 'total_measure',
    type: 'decimal',
    precision: 14,
    scale: 4,
    default: 0,
  })
  totalMeasure: string;

  /** Baza oylik (davrga proporsional). */
  @Column({
    name: 'base_amount',
    type: 'decimal',
    precision: 14,
    scale: 2,
    default: 0,
  })
  baseAmount: string;

  /** O'zgaruvchi haq (dona/foiz/komissiya). */
  @Column({
    name: 'variable_amount',
    type: 'decimal',
    precision: 14,
    scale: 2,
    default: 0,
  })
  variableAmount: string;

  /** Qo'lda mukofot (`payroll_adjustments`). */
  @Column({
    name: 'bonus_amount',
    type: 'decimal',
    precision: 14,
    scale: 2,
    default: 0,
  })
  bonusAmount: string;

  /** Qayta yuvish va boshqa jarimalar (minus). */
  @Column({
    name: 'penalty_amount',
    type: 'decimal',
    precision: 14,
    scale: 2,
    default: 0,
  })
  penaltyAmount: string;

  /** Jarimaga sabab bo'lgan qayta yuvish ulushi. */
  @Column({
    name: 'rewash_count',
    type: 'decimal',
    precision: 12,
    scale: 4,
    default: 0,
  })
  rewashCount: string;

  /** Jami = max(0, baza + o'zgaruvchi + bonus − jarima). */
  @Column({
    name: 'earned_amount',
    type: 'decimal',
    precision: 14,
    scale: 2,
    default: 0,
  })
  earnedAmount: string;
}
