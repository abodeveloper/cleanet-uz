import { Column, Entity, Index } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';

/**
 * Pog'onalar pulga qanday aylanadi (`incentive-math.ts` → `teamPool`):
 * pog'ona-pog'ona (default), butun kun bitta narxda, faqat oshgan qismi.
 */
export enum IncentiveRewardMode {
  BRACKET = 'bracket',
  FLAT = 'flat',
  EXCESS = 'excess',
}

/** Pog'ona: shu hajmga yetilsa — birlik uchun shuncha qo'shimcha. */
export interface IncentiveTierConfig {
  threshold: number;
  reward: number;
}

/**
 * Rag'bat qoidasining VAQT BO'YICHA versiyasi — `effective_from` kunidan
 * boshlab amal qiladi. To'xtatish va qayta yoqish ham versiya
 * (`active = false/true`), ya'ni «qachondan» qoidasi hammasiga bir xil.
 *
 * Har versiya TO'LIQ nusxa (pog'onalar + minimum + holat), farq emas:
 * kun hisoblanganda faqat bitta versiya o'qiladi va natijaga uning id si
 * yoziladi. Kuchga kirmagan versiyani bekor qilish — `cancelled_at`.
 */
@Entity('incentive_rule_versions')
@Index(['companyId', 'ruleId', 'effectiveFrom'])
export class IncentiveRuleVersion extends BaseTenantEntity {
  @Column({ name: 'rule_id', type: 'uuid' })
  ruleId: string;

  /** `YYYY-MM-DD` — biznes kuni (Toshkent). */
  @Column({ name: 'effective_from', type: 'date' })
  effectiveFrom: string;

  @Column({ type: 'boolean', default: true })
  active: boolean;

  @Column({ type: 'jsonb' })
  tiers: IncentiveTierConfig[];

  /** Hisoblash usuli — pulga ta'sir qiladi, shuning uchun versiyada. */
  @Column({
    name: 'reward_mode',
    type: 'enum',
    enum: IncentiveRewardMode,
    enumName: 'incentive_reward_mode_enum',
    default: IncentiveRewardMode.FLAT,
  })
  rewardMode: IncentiveRewardMode;

  /**
   * Shaxsiy minimum — QAT'IY m² (hamma pog'onaga bitta). Undan kam
   * yuvgan xodim oddiy tarifda qoladi; 0 = yuvgan har kim oladi.
   * Ilgari o'rtachaning foizi edi — kun davomida siljir va tushuntirib
   * bo'lmasdi (qarang: docs/agents/payroll/incentives.md).
   */
  @Column({
    name: 'min_measure',
    type: 'decimal',
    precision: 14,
    scale: 2,
    default: 30,
  })
  minMeasure: string;

  /** ESKI (o'qilmaydi) — foizli minimum davridagi versiyalar tarixi. */
  @Column({ name: 'min_share_percent', type: 'int', default: 0 })
  minSharePercent: number;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string | null;

  @Column({ name: 'cancelled_at', type: 'timestamptz', nullable: true })
  cancelledAt: Date | null;
}
