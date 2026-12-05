import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * Korxona SMS balansi — FAQAT qo'shiladigan daftar. Balans = `SUM(amount)`.
 * Qoidalar sof — `modules/sms-balance/sms-balance-rules.ts`.
 *
 * - `topup`   (+) to'lov tushdi (`ref` = sms_topups.id)
 * - `reserve` (−) yuborishdan oldin taxminiy summa band qilindi
 * - `settle`  (±) haqiqiy narx bilan farq (band − haqiqiy, qaytim musbat)
 * - `release` (+) yuborilmadi — band qilingan to'liq qaytdi
 * - `adjust`  (±) super admin tuzatishi (sabab bilan)
 * - `gift`    (+) Cleanet'ning bir martalik aksiya sovg'asi (`ref` = `promo-gift:<korxona>`)
 *
 * (`kind`, `ref`) unikal: Click Complete ikki marta kelsa ham kirim bitta.
 * Indeks GLOBAL (korxonasiz) — `ref` platforma bo'yicha noyob bo'lishi
 * shart: to'ldirish id'si, rassilka uchun e'lon UUID'i va h.k.
 */
export type SmsBalanceEntryKind =
  | 'topup'
  | 'reserve'
  | 'settle'
  | 'release'
  | 'adjust'
  | 'gift';

@Entity('sms_balance_entries')
@Index('IDX_sms_balance_entries_company', ['companyId', 'createdAt'])
@Index('UQ_sms_balance_entries_kind_ref', ['kind', 'ref'], {
  unique: true,
  where: '"ref" IS NOT NULL',
})
export class SmsBalanceEntry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ type: 'varchar', length: 16 })
  kind: SmsBalanceEntryKind;

  /** So'm; kirim musbat, chiqim manfiy. */
  @Column({ type: 'decimal', precision: 14, scale: 2 })
  amount: string;

  /** Manba: to'ldirish id yoki yuborish (rassilka) kaliti. */
  @Column({ type: 'varchar', length: 80, nullable: true })
  ref: string | null;

  @Column({ type: 'varchar', length: 300, nullable: true })
  note: string | null;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
