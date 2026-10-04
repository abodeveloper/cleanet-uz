import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { LedgerAccount, LedgerEntryType, LedgerRefType } from '../common/enums';
import { User } from './user.entity';

/**
 * Buxgalteriya defteri qatori (append-only, ikki tomonlama).
 *
 * Har bir moliyaviy hodisa BITTA `transaction_id` ostida kamida ikkita qator
 * yaratadi: bir hisobga debit, boshqasiga credit. Bitta tranzaksiyadagi barcha
 * qatorlar bo'yicha Σdebit = Σcredit (balansli). Hisob balansi = shu hisobga
 * tegishli (debit − credit) yoki (credit − debit) — hisobning normal tomoniga
 * qarab (`LEDGER_ACCOUNT_NORMAL_SIDE`).
 *
 * Bu jadval — moliyaning yagona manbasi (single source of truth). O'chirilmaydi;
 * tuzatish teskari (reversal) yozuv bilan qilinadi. Mavjud jadvallardan
 * (`payments`, `expenses`, ...) `LedgerService.rebuild` bilan qayta quriladi.
 */
@Entity('ledger_entries')
@Index(['companyId', 'account', 'occurredAt'])
@Index(['companyId', 'transactionId'])
@Index(['companyId', 'refType', 'refId'])
@Index('IDX_ledger_entries_company_account_place', ['companyId', 'account', 'placeId'])
export class LedgerEntry extends BaseTenantEntity {
  /** Bitta moliyaviy hodisaga tegishli qatorlarni bog'lovchi kalit. */
  @Column({ name: 'transaction_id', type: 'uuid' })
  transactionId: string;

  @Column({ type: 'enum', enum: LedgerAccount, enumName: 'ledger_account_enum' })
  account: LedgerAccount;

  /**
   * Debit summasi (>= 0). Bir qatorda debit yoki credit — bittasi 0 bo'ladi.
   */
  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  debit: string;

  /** Credit summasi (>= 0). */
  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  credit: string;

  @Column({
    name: 'entry_type',
    type: 'enum',
    enum: LedgerEntryType,
    enumName: 'ledger_entry_type_enum',
  })
  entryType: LedgerEntryType;

  /** Manba jadval turi (bog'lanish/rekonsilyatsiya uchun). */
  @Column({
    name: 'ref_type',
    type: 'enum',
    enum: LedgerRefType,
    enumName: 'ledger_ref_type_enum',
  })
  refType: LedgerRefType;

  /** Manba satr id'si (payment/expense/payroll/... id). Manual uchun null. */
  @Column({ name: 'ref_id', type: 'uuid', nullable: true })
  refId: string | null;

  /**
   * Pul joyi — faqat NAQD qatorlarda: bu pul qaysi kassada turibdi
   * (kassir kassasi, «Asosiy kassa», rahbar kassasi). Boshqa hisoblarda
   * null. Eski (joy kiritilgunga qadar yozilgan) naqd qatorlarida ham null —
   * ular «Asosiy kassa» hisoblanadi.
   */
  @Column({ name: 'place_id', type: 'uuid', nullable: true })
  placeId: string | null;

  /** Hodisa sanasi (hisobot davri shu bo'yicha; created_at emas). */
  @Column({ name: 'occurred_at', type: 'timestamptz' })
  occurredAt: Date;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User | null;
}
