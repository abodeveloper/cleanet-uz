import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { User } from './user.entity';

/**
 * Kunlik kassa yopilishi yozuvi — BITTA KASSA, bitta kun.
 *
 * Ilgari korxona bo'yicha bitta yozuv edi: ikki kassir bo'lsa ularning
 * puli bitta sanoqqa aralashar va kamomad kimniki ekani bilinmasdi.
 * Endi har kassa o'z kunini yopadi (`place_id`). Joysiz eski yozuvlar
 * «Asosiy kassa»niki hisoblanadi — daftardagi joysiz naqd qatorlari
 * bilan bir xil qoida.
 */
@Entity('cash_close_records')
@Index('UQ_cash_close_records_company_date_legacy', ['companyId', 'businessDate'], {
  unique: true,
  where: '"place_id" IS NULL',
})
@Index('UQ_cash_close_records_company_date_place', ['companyId', 'businessDate', 'placeId'], {
  unique: true,
  where: '"place_id" IS NOT NULL',
})
@Index(['companyId', 'businessDate'])
export class CashCloseRecord extends BaseTenantEntity {
  /** Qaysi kassa yopildi. Eski (korxona bo'yicha) yozuvlarda null. */
  @Column({ name: 'place_id', type: 'uuid', nullable: true })
  placeId: string | null;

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
  /**
   * Sanalgan pul. Kun qayta ochilganda TOZALANADI (`null`): eski sanoq yangi
   * hisob bilan solishtirilib, yolg'on «ortiqcha / kamomad» ko'rsatardi.
   */
  @Column({ name: 'counted_cash', type: 'decimal', precision: 14, scale: 2, nullable: true })
  countedCash: string | null;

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

  /**
   * Kun yopilganda yaratilgan topshirish (kassadan rahbarga). Yopish va
   * topshirish BITTA amal — Poster/iiko dagi «yopishda inkassatsiya» kabi:
   * ilgari kassir sanab yopar, keyin boshqa sahifaga o'tib pulni alohida
   * topshirardi.
   */
  @Column({ name: 'handover_transfer_id', type: 'uuid', nullable: true })
  handoverTransferId: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'closed_by_id' })
  closedBy: User | null;
}
