import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { RewashPenaltyMode } from './payroll-settings.entity';
import { User } from './user.entity';

/**
 * Qayta yuvish qoidasining VERSIYASI — qachondan amal qilishi bilan.
 *
 * Nega `payroll_settings` dagi bitta qator yetmaydi: qoida oy o'rtasida
 * o'zgarsa limit sanog'i va o'tgan oylar talqini chalkashardi («3 tasi
 * bepul» ga o'tilgan kuni oy boshidagi qaytarishlar limitni yeb qo'yardi,
 * o'tgan oy esa joriy qoida bilan o'qilardi). Endi har qaytarish O'SHA
 * paytdagi versiya bilan hisoblanadi, o'zgarish esa odatda keyingi oy
 * boshidan kuchga kiradi (`RewashRuleService.save`).
 */
@Entity('rewash_rule_versions')
@Index(['companyId', 'effectiveFrom'])
export class RewashRuleVersion extends BaseTenantEntity {
  /** Shu paytdan amal qiladi (Toshkent oy boshi yoki o'chirish/yoqish payti). */
  @Column({ name: 'effective_from', type: 'timestamptz' })
  effectiveFrom: Date;

  @Column({ type: 'boolean', default: false })
  enabled: boolean;

  @Column({
    type: 'enum',
    enum: RewashPenaltyMode,
    // ALOHIDA tur: `payroll_settings` bilan ulashilgan enum'ni TypeORM
    // `synchronize` qayta yaratishga urinib yiqilardi (eski turni boshqa
    // jadval ishlatib turgani uchun o'chira olmasdi).
    enumName: 'rewash_rule_versions_mode_enum',
    default: RewashPenaltyMode.FREE_QUOTA,
  })
  mode: RewashPenaltyMode;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  amount: string;

  /** «Limit + jarima»: oynadagi bepul qaytishlar soni (K). */
  @Column({ name: 'free_quota', type: 'int', default: 2 })
  freeQuota: number;

  /**
   * «Limit + jarima»: oyna — xodimning OXIRGI N ta ishi. Limit oyga emas,
   * ish hajmiga bog'lanadi: «oxirgi 100 ta ishda 2 tasi bepul». Oylik
   * limit ko'p ishlagan xodimni jazolardi (600 ta va 40 ta yuvgan odamga
   * bir xil «3 tasi bepul»).
   */
  @Column({ name: 'window_size', type: 'int', default: 100 })
  windowSize: number;

  @Column({ name: 'internal_washer_percent', type: 'decimal', precision: 6, scale: 3, default: 100 })
  internalWasherPercent: string;

  @Column({ name: 'client_washer_percent', type: 'decimal', precision: 6, scale: 3, default: 60 })
  clientWasherPercent: string;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User | null;

  /** Kuchga kirmay turib bekor qilingan (faqat kelajakdagi versiya). */
  @Column({ name: 'cancelled_at', type: 'timestamptz', nullable: true })
  cancelledAt: Date | null;
}
