import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { CashShiftStatus } from '../common/enums';
import { MoneyPlace } from './money-place.entity';
import { User } from './user.entity';

/**
 * Smena topshirish — bitta qutida navbat bilan ishlaydigan kassirlar uchun
 * kun O'RTASIDAGI sanoq (kassa-model.md, 6-qoida).
 *
 * Kunlik yopish farqni kun oxirida, kunni yopgan odamga yozadi: ertalabki
 * smenada yo'qolgan pul kechki kassirga yuklanardi. Bu yerda KETAYOTGAN
 * kassir sanaydi (`counted_*`), KELAYOTGAN kassir qabul qiladi
 * (`resolved_*`) — farq aynan shu payt daftarga tushadi
 * (`ref_type = cash_shift`) va topshirgan kassirga tegishli.
 *
 * Qabul qilinmaguncha daftarga hech narsa yozilmaydi (o'tkazma bilan bir
 * xil mantiq). Daftar qayta qurilganda qabul qilingan yozuvlar SHU
 * jadvaldan tiklanadi.
 */
@Entity('cash_shift_counts')
@Index('IDX_cash_shift_counts_place', ['companyId', 'placeId', 'countedAt'])
export class CashShiftCount extends BaseTenantEntity {
  @Column({ name: 'place_id', type: 'uuid' })
  placeId: string;

  @ManyToOne(() => MoneyPlace, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'place_id' })
  place: MoneyPlace;

  /** Sanoq payti — «bo'lishi kerak» shu paytdagi daftar qoldig'i. */
  @Column({ name: 'counted_at', type: 'timestamptz' })
  countedAt: Date;

  /** Smenani TOPSHIRAYOTGAN (sanagan) kassir — farq uniki. */
  @Column({ name: 'counted_by_id', type: 'uuid', nullable: true })
  countedById: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'counted_by_id' })
  countedBy: User | null;

  @Column({ name: 'expected_cash', type: 'decimal', precision: 14, scale: 2 })
  expectedCash: string;

  @Column({ name: 'counted_cash', type: 'decimal', precision: 14, scale: 2 })
  countedCash: string;

  /** sanalgan − bo'lishi kerak (kamomad manfiy). */
  @Column({ type: 'decimal', precision: 14, scale: 2 })
  difference: string;

  /** Farq sababi (farq bo'lsa majburiy). */
  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({
    type: 'enum',
    enum: CashShiftStatus,
    enumName: 'cash_shift_status_enum',
    default: CashShiftStatus.PENDING,
  })
  status: CashShiftStatus;

  /** Smenani QABUL QILGAN (yoki rad etgan / bekor qilgan) odam. */
  @Column({ name: 'resolved_by_id', type: 'uuid', nullable: true })
  resolvedById: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'resolved_by_id' })
  resolvedBy: User | null;

  @Column({ name: 'resolved_at', type: 'timestamptz', nullable: true })
  resolvedAt: Date | null;

  @Column({ name: 'resolve_note', type: 'text', nullable: true })
  resolveNote: string | null;
}
