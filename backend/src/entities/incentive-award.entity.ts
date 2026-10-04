import { Column, Entity, Index } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';

export enum IncentiveAwardStatus {
  ACTIVE = 'active',
  CANCELLED = 'cancelled',
}

/**
 * Kun natijasida BITTA xodim — rag'bat olgan ham, minimumga yetmagan ham
 * («kim olmadi va nega» ham ko'rinsin).
 *
 * Pul — `qualified` bo'lsa o'sha kunga yozilgan MUKOFOT
 * (`payroll_adjustments.incentive_award_id`). `amount` — o'sha summa.
 */
@Entity('incentive_awards')
@Index(['companyId', 'dayId', 'workerId'], { unique: true })
@Index(['companyId', 'workerId'])
export class IncentiveAward extends BaseTenantEntity {
  @Column({ name: 'day_id', type: 'uuid' })
  dayId: string;

  @Column({ name: 'rule_id', type: 'uuid' })
  ruleId: string;

  @Column({ name: 'day_key', type: 'date' })
  dayKey: string;

  @Column({ name: 'worker_id', type: 'uuid' })
  workerId: string;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  measure: string;

  @Column({ type: 'boolean', default: false })
  qualified: boolean;

  @Column({
    name: 'reward_rate',
    type: 'decimal',
    precision: 14,
    scale: 2,
    default: 0,
  })
  rewardRate: string;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  amount: string;

  @Column({
    type: 'enum',
    enum: IncentiveAwardStatus,
    default: IncentiveAwardStatus.ACTIVE,
  })
  status: IncentiveAwardStatus;

  @Column({ name: 'cancelled_at', type: 'timestamptz', nullable: true })
  cancelledAt: Date | null;

  @Column({ name: 'cancelled_by_id', type: 'uuid', nullable: true })
  cancelledById: string | null;

  @Column({ name: 'cancel_reason', type: 'text', nullable: true })
  cancelReason: string | null;

  /**
   * Bekor qilinganda buyurtmasi allaqachon YOPILGAN ish uchun yozilgan
   * teskari yozuv (qoldiqdan ayriladi). O'tgan kunlar o'zgarmaydi.
   */
  @Column({ name: 'revoke_adjustment_id', type: 'uuid', nullable: true })
  revokeAdjustmentId: string | null;
}
