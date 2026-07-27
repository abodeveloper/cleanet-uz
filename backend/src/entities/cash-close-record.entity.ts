import { Column, Entity, Index, JoinColumn, ManyToOne, Unique } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { User } from './user.entity';

/**
 * Kunlik kassa yopilishi yozuvi.
 * Unique: (company_id, business_date) — bir kompaniya uchun bir kun = bitta yozuv.
 */
@Entity('cash_close_records')
@Unique(['companyId', 'businessDate'])
@Index(['companyId', 'businessDate'])
export class CashCloseRecord extends BaseTenantEntity {
  /** Biznes kuni (YYYY-MM-DD, UTC+5). */
  @Column({ name: 'business_date', type: 'date' })
  businessDate: string;

  /**
   * Kun boshidagi kassa qoldig'i (kechagi kun oxiridagi defter CASH balansi).
   * Yopish paytida snapshot qilinadi.
   */
  @Column({
    name: 'opening_balance',
    type: 'decimal',
    precision: 14,
    scale: 2,
    nullable: true,
  })
  openingBalance: string | null;

  /** Kassada sanab topilgan naqd. */
  @Column({ name: 'counted_cash', type: 'decimal', precision: 14, scale: 2 })
  countedCash: string;

  /**
   * Yopish paytidagi tizim hisobi (netCashExpected snapshot).
   * null — hali yopilmagan, faqat sanash saqlangan.
   */
  @Column({
    name: 'expected_cash',
    type: 'decimal',
    precision: 14,
    scale: 2,
    nullable: true,
  })
  expectedCash: string | null;

  @Column({
    name: 'cash_in',
    type: 'decimal',
    precision: 14,
    scale: 2,
    nullable: true,
  })
  cashIn: string | null;

  @Column({
    name: 'expenses_total',
    type: 'decimal',
    precision: 14,
    scale: 2,
    nullable: true,
  })
  expensesTotal: string | null;

  @Column({
    name: 'salary_paid',
    type: 'decimal',
    precision: 14,
    scale: 2,
    nullable: true,
  })
  salaryPaid: string | null;

  /** counted − expected (yopish paytida). */
  @Column({
    name: 'difference',
    type: 'decimal',
    precision: 14,
    scale: 2,
    nullable: true,
  })
  difference: string | null;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ name: 'closed_at', type: 'timestamptz', nullable: true })
  closedAt: Date | null;

  @Column({ name: 'closed_by_id', type: 'uuid', nullable: true })
  closedById: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'closed_by_id' })
  closedBy: User | null;
}
