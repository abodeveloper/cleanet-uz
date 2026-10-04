import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { User } from './user.entity';
import { WageType } from './compensation-plan.entity';

/**
 * Xodimning ASOSIY haq tarifi tarixi (oklad / kunlik).
 *
 * Nega alohida jadval: `compensation_plans` — har xodimga BITTA joriy qator,
 * amal qilish sanasi yo'q. Shu sababli tarif davr o'rtasida o'zgartirilganda
 * butun davr YANGI tarif bilan hisoblanardi: 1-sentabrdan 100 000, 10-sentabrdan
 * 150 000 qilingan kunlik xodimga 19 kunning HAMMASI 150 000 dan to'lanardi
 * (450 000 ortiqcha), tarif pasaytirilganda esa aksincha — xodim allaqachon
 * ishlab bo'lgan kunlari uchun kam olardi.
 *
 * Faqat ASOSIY haq versiyalanadi. Ish bo'yicha haq allaqachon bajarilgan
 * paytda muzlatiladi: `order_item_work_logs.unit_rate` / `.percent`,
 * `orders.driver_*_percent`, `orders.operator_commission_percent`.
 *
 * `effective_from` — biznes kuni (Toshkent), SHU KUNDAN boshlab amal qiladi.
 * Sanani ADMIN tanlaydi: oshirish ko'pincha kelishilgan sanadan kuchga kiradi,
 * saqlangan kundan emas.
 */
@Entity('compensation_base_rates')
@Index(['companyId', 'workerId', 'effectiveFrom'], { unique: true })
export class CompensationBaseRate extends BaseTenantEntity {
  @Column({ name: 'worker_id', type: 'uuid' })
  workerId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'worker_id' })
  worker: User;

  @Column({
    name: 'wage_type',
    type: 'enum',
    enum: WageType,
    enumName: 'compensation_plans_wage_type_enum',
    default: WageType.DAILY_FIXED,
  })
  wageType: WageType;

  @Column({
    name: 'base_monthly',
    type: 'decimal',
    precision: 14,
    scale: 2,
    default: 0,
  })
  baseMonthly: string;

  @Column({
    name: 'daily_rate',
    type: 'decimal',
    precision: 14,
    scale: 2,
    default: 0,
  })
  dailyRate: string;

  /** Biznes kuni (`YYYY-MM-DD`) — shu kundan boshlab amal qiladi. */
  @Column({ name: 'effective_from', type: 'date' })
  effectiveFrom: string;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User | null;

  /** Nega o'zgardi — ixtiyoriy izoh. */
  @Column({ type: 'text', nullable: true })
  note: string | null;
}
