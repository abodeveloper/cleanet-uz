import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

const num = {
  to: (v: number) => v,
  from: (v: string | null) => (v == null ? null : Number(v)),
};

/**
 * Korxonaning bir KUNlik biznes ko'rsatkichlari — AI tahlili, trend va
 * «Tahlil» sahifasining manbai.
 *
 * Har tahlil xom jadvallarni qayta skanerlamasin va uzoq tarix (oylar)
 * arzon o'qilsin. Raqamlar «Hisobotlar» bilan AYNAN bir qoidada
 * (`business-stats.service.ts` izohiga qarang). Tugagan kun har kecha
 * yoziladi (oxirgi 2 kun qayta — kechikkan to'lov/tasdiq uchun), bugun
 * jonli hisoblanadi va saqlanmaydi. Kun qayta hisoblansa qator
 * almashtiriladi.
 *
 * Kelajakda filial qo'shilsa — `branch_id` ustuni va unikal kalitga
 * qo'shiladi; qolgan tuzilma o'zgarmaydi.
 */
@Entity('business_day_stats')
@Index('UQ_business_day_stats_company_day', ['companyId', 'day'], {
  unique: true,
})
export class BusinessDayStat {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  /** Toshkent biznes kuni. */
  @Column({ type: 'date' })
  day: string;

  /** Tushum — tasdiqlangan to'lovlar (`COALESCE(confirmed_at, created_at)`). */
  @Column({
    type: 'numeric',
    precision: 14,
    scale: 2,
    default: 0,
    transformer: num,
  })
  revenue: number;

  /** Tasdiqlangan chiqimlar (`spent_at`). */
  @Column({
    type: 'numeric',
    precision: 14,
    scale: 2,
    default: 0,
    transformer: num,
  })
  expenses: number;

  @Column({ name: 'orders_created', type: 'int', default: 0 })
  ordersCreated: number;

  /** Shu kuni ochilgan va hozir bekor qilingan. */
  @Column({ name: 'orders_cancelled', type: 'int', default: 0 })
  ordersCancelled: number;

  /** Shu kuni ochilgan va mijozning oldin bekor qilinmagan buyurtmasi bor. */
  @Column({ name: 'orders_returning', type: 'int', default: 0 })
  ordersReturning: number;

  @Column({ name: 'orders_completed', type: 'int', default: 0 })
  ordersCompleted: number;

  /** Yopilgan buyurtmalar summasi — o'rtacha chek = shu / soni. */
  @Column({
    name: 'completed_amount',
    type: 'numeric',
    precision: 14,
    scale: 2,
    default: 0,
    transformer: num,
  })
  completedAmount: number;

  /**
   * Muddati shu kuni kelgan buyurtmalar va ulardan vaqtida tayyor bo'lgani
   * (`due-orders.util`). Nomi eski: 2026-12-23 gacha yopilganlar sanalardi.
   */
  @Column({ name: 'promised_completed', type: 'int', default: 0 })
  promisedCompleted: number;

  @Column({ name: 'on_time_completed', type: 'int', default: 0 })
  onTimeCompleted: number;

  /**
   * Bajarilish vaqti (buyum olinganidan yopilgunicha, soat): yig'indi va son
   * — davr o'rtachasi uchun, mediana — kun ko'rinishi uchun (medianalarni
   * qo'shib bo'lmaydi).
   */
  @Column({
    name: 'lead_hours_sum',
    type: 'numeric',
    precision: 14,
    scale: 2,
    default: 0,
    transformer: num,
  })
  leadHoursSum: number;

  @Column({ name: 'lead_count', type: 'int', default: 0 })
  leadCount: number;

  @Column({
    name: 'lead_hours_median',
    type: 'numeric',
    precision: 10,
    scale: 2,
    nullable: true,
    transformer: num,
  })
  leadHoursMedian: number | null;

  @Column({ name: 'items_washed', type: 'int', default: 0 })
  itemsWashed: number;

  @Column({ name: 'rewash_items', type: 'int', default: 0 })
  rewashItems: number;

  /** Yuvilgan m² (o'lchov birligi kv. metr bo'lgan xizmatlar). */
  @Column({
    name: 'area_washed',
    type: 'numeric',
    precision: 14,
    scale: 2,
    default: 0,
    transformer: num,
  })
  areaWashed: number;

  @Column({ name: 'new_customers', type: 'int', default: 0 })
  newCustomers: number;

  @Column({ name: 'computed_at', type: 'timestamptz', default: () => 'now()' })
  computedAt: Date;
}
