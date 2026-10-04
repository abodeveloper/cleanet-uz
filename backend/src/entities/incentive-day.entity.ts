import { Column, Entity, Index } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { IncentiveRewardMode } from './incentive-rule-version.entity';

export enum IncentiveDayStatus {
  /** Hisoblandi (chegaraga yetgan-yetmaganidan qat'i nazar). */
  EVALUATED = 'evaluated',
  /** Qoida o'sha kuni to'xtatilgan yoki hali boshlanmagan — hisoblanmadi. */
  SKIPPED = 'skipped',
}

/**
 * Bitta qoidaning BITTA kun natijasi. `(rule_id, day_key)` noyob — kun
 * ikki marta hisoblanmaydi (scheduler qayta ishga tushsa ham).
 *
 * Natija hisoblangan paytdagi qiymatlar bilan MUZLATILADI (jami, o'rtacha,
 * minimum, pog'ona): keyin ma'lumot o'zgarsa kun avtomatik qayta
 * hisoblanmaydi, aks holda xodim kechagi pulining o'zgarib turganini
 * ko'rardi. Tuzatish — mukofotni bekor qilish yoki qo'lda mukofot/jarima.
 */
@Entity('incentive_days')
@Index(['companyId', 'ruleId', 'dayKey'], { unique: true })
export class IncentiveDay extends BaseTenantEntity {
  @Column({ name: 'rule_id', type: 'uuid' })
  ruleId: string;

  @Column({ name: 'version_id', type: 'uuid', nullable: true })
  versionId: string | null;

  /** Davr BOSHI (kunlik qoidada — kunning o'zi). */
  @Column({ name: 'day_key', type: 'date' })
  dayKey: string;

  /** Davr OXIRI (shu kun ham kiradi). Kunlikda `day_key` bilan bir xil. */
  @Column({ name: 'period_to', type: 'date', nullable: true })
  periodTo: string | null;

  @Column({ type: 'enum', enum: IncentiveDayStatus })
  status: IncentiveDayStatus;

  @Column({
    name: 'team_total',
    type: 'decimal',
    precision: 14,
    scale: 2,
    default: 0,
  })
  teamTotal: string;

  @Column({ type: 'int', default: 0 })
  contributors: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  average: string;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  minimum: string;

  /** Yetilgan pog'ona; `null` — chegaraga yetilmadi. */
  @Column({
    name: 'tier_threshold',
    type: 'decimal',
    precision: 14,
    scale: 2,
    nullable: true,
  })
  tierThreshold: string | null;

  @Column({
    name: 'reward_rate',
    type: 'decimal',
    precision: 14,
    scale: 2,
    nullable: true,
  })
  rewardRate: string | null;

  /** ESKI (yozilmaydi) — foizli minimum davri. Minimumning o'zi `minimum` da. */
  @Column({ name: 'min_share_percent', type: 'int', default: 0 })
  minSharePercent: number;

  /**
   * O'sha kungi hisoblash usuli (muzlatilgan). `reward_rate` — shu usul
   * bo'yicha O'RTACHA narx (jamoa puli ÷ jami m²).
   */
  @Column({
    name: 'reward_mode',
    type: 'enum',
    enum: IncentiveRewardMode,
    enumName: 'incentive_reward_mode_enum',
    default: IncentiveRewardMode.FLAT,
  })
  rewardMode: IncentiveRewardMode;

  /** Jamoaning kunlik rag'bat puli (so'm). */
  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  pool: string;
}
