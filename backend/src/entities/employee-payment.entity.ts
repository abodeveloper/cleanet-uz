import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { PayrollPaymentType } from '../common/enums';
import { User } from './user.entity';

/**
 * Xodimga berilgan pul (avans yoki hisob-kitob to'lovi) — buxgalteriya jurnali.
 * SALARY xarajati faqat payroll yopilganda hisoblanadi (accrual); bu yozuv esa
 * xodim hisobidan (qoldiqdan) ayiriladi, qayta xarajat bo'lmaydi.
 * Qoldiq = jami hisoblangan (payroll_entries) − jami berilgan (shu yozuvlar).
 */
@Entity('employee_payments')
@Index(['companyId', 'workerId'])
export class EmployeePayment extends BaseTenantEntity {
  @Column({ name: 'worker_id', type: 'uuid' })
  workerId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'worker_id' })
  worker: User;

  @Column({ type: 'decimal', precision: 14, scale: 2 })
  amount: string;

  @Column({ type: 'enum', enum: PayrollPaymentType })
  type: PayrollPaymentType;

  @Column({ name: 'paid_at', type: 'timestamptz' })
  paidAt: Date;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  /**
   * Pul QAYERDAN berildi: kassa, karta yoki bank (`money_places`). Bo'sh —
   * eski yozuv yoki tanlanmagan: naqd, bergan odamning kassasidan.
   */
  @Column({ name: 'source_place_id', type: 'uuid', nullable: true })
  sourcePlaceId: string | null;

  /**
   * Kun YOPILGANDAN keyin yozilgan, o'sha kunda berilgan pul («Yopilgan
   * kunni tuzatish»): naqdga tegmaydi, o'sha kunning kamomadini izohlaydi.
   */
  @Column({ name: 'cash_close_id', type: 'uuid', nullable: true })
  cashCloseId: string | null;

  /** Ixtiyoriy: qaysi payroll (davr) uchun hisob-kitob. */
  @Column({ name: 'payroll_id', type: 'uuid', nullable: true })
  payrollId: string | null;

  @Column({ name: 'recorded_by_id', type: 'uuid', nullable: true })
  recordedById: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'recorded_by_id' })
  recordedBy: User | null;
}
