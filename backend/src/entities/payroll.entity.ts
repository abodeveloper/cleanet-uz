import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
} from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { User } from './user.entity';
import { PayrollEntry } from './payroll-entry.entity';

export enum PayrollStatus {
  DRAFT = 'draft',
  FINALIZED = 'finalized',
  VOIDED = 'voided',
}

/** Davr (hamma) yoki yakka xodim yopishi. */
export enum PayrollScope {
  PERIOD = 'period',
  WORKER = 'worker',
}

/**
 * Oylik (payroll) yopish — ma'lum davr uchun ishchilar haqi snapshot qilinadi.
 * Yopilganda SALARY xarajati yaraladi va ish yozuvlari "to'langan" belgilanadi.
 */
@Entity('payrolls')
@Index(['companyId', 'createdAt'])
export class Payroll extends BaseTenantEntity {
  @Column({ name: 'period_from', type: 'timestamptz' })
  periodFrom: Date;

  @Column({ name: 'period_to', type: 'timestamptz' })
  periodTo: Date;

  /**
   * period — kompaniya davri (bir nechta xodim).
   * worker — faqat bitta xodim (vaqtinchalik yoki erta hisob-kitob).
   */
  @Column({
    name: 'scope',
    type: 'enum',
    enum: PayrollScope,
    enumName: 'payrolls_scope_enum',
    default: PayrollScope.PERIOD,
  })
  scope: PayrollScope;

  @Column({
    type: 'enum',
    enum: PayrollStatus,
    default: PayrollStatus.FINALIZED,
  })
  status: PayrollStatus;

  @Column({
    name: 'total_amount',
    type: 'decimal',
    precision: 14,
    scale: 2,
    default: 0,
  })
  totalAmount: string;

  /** Nechta ish yozuvi to'landi. */
  @Column({ name: 'work_log_count', type: 'int', default: 0 })
  workLogCount: number;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User | null;

  /** Yaratilgan SALARY xarajati (P&L bilan bog'lash uchun). */
  @Column({ name: 'expense_id', type: 'uuid', nullable: true })
  expenseId: string | null;

  /** Bekor qilish auditi: yozuv va snapshot saqlanib qoladi. */
  @Column({ name: 'voided_at', type: 'timestamptz', nullable: true })
  voidedAt: Date | null;

  @Column({ name: 'voided_by_id', type: 'uuid', nullable: true })
  voidedById: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'voided_by_id' })
  voidedBy: User | null;

  @Column({ name: 'void_reason', type: 'text', nullable: true })
  voidReason: string | null;

  /**
   * Yopish paytidagi qayta yuvish jarimasi sozlamalari (snapshot).
   * Keyingi o‘zgarishlar yopilgan davr hisobini buzmasligi uchun.
   */
  @Column({
    name: 'rewash_penalty_mode',
    type: 'varchar',
    length: 30,
    nullable: true,
  })
  rewashPenaltyMode: string | null;

  @Column({
    name: 'rewash_penalty_fixed',
    type: 'decimal',
    precision: 12,
    scale: 2,
    nullable: true,
  })
  rewashPenaltyFixed: string | null;

  @Column({ name: 'rewash_free_quota', type: 'int', nullable: true })
  rewashFreeQuota: number | null;

  @Column({
    name: 'rewash_rate_threshold_percent',
    type: 'decimal',
    precision: 6,
    scale: 3,
    nullable: true,
  })
  rewashRateThresholdPercent: string | null;

  @OneToMany(() => PayrollEntry, (entry) => entry.payroll)
  entries: PayrollEntry[];
}
