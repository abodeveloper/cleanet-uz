import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Tarif: qaysi funksiyalar ochiq (`features` — `COMPANY_FEATURES` kodlari) va
 * oylik narxi. Korxona `companies.plan_code` bilan bog'lanadi. Qoida va
 * nega shunday — `docs/agents/platform.md`, ADR 0011.
 *
 * Narx — taklif: korxonaga tarif berilganda `monthly_fee` shundan oldindan
 * to'ldiriladi, super admin o'zgartira oladi (kelishuv har xil bo'ladi).
 */
@Entity('company_plans')
export class CompanyPlan {
  /** Doimiy kod (`basic`); nom o'zgarsa ham kod o'zgarmaydi. */
  @PrimaryColumn({ type: 'varchar', length: 32 })
  code: string;

  @Column({ type: 'varchar', length: 60 })
  name: string;

  @Column({
    name: 'monthly_price',
    type: 'decimal',
    precision: 12,
    scale: 2,
    nullable: true,
  })
  monthlyPrice: string | null;

  /** Ochiq funksiyalar. Noma'lum kod saqlanmaydi (`sanitizePlanFeatures`). */
  @Column({ type: 'jsonb', default: () => "'[]'::jsonb" })
  features: string[];

  /**
   * Tarif chegaralari. `null` — platforma qiymati; 0 — cheklanmagan.
   * Korxonaga alohida qiymat bulardan ustun (`inheritLimit`).
   */
  @Column({
    name: 'ai_monthly_usd',
    type: 'decimal',
    precision: 10,
    scale: 2,
    nullable: true,
  })
  aiMonthlyUsd: string | null;

  /** Bir kishiga kunlik AI savollar maksimumi. */
  @Column({ name: 'ai_daily_user_limit', type: 'int', nullable: true })
  aiDailyUserLimit: number | null;

  /** Oylik mijoz SMS qismlari. */
  @Column({ name: 'sms_monthly_limit', type: 'int', nullable: true })
  smsMonthlyLimit: number | null;

  /**
   * Yangi korxonalar shu tarifga tushadi (`CompanyFeaturesService.defaultPlanCode`).
   * Bittasida bo'ladi (qisman unikal indeks) va bu tarif o'chirilmaydi.
   */
  @Column({ name: 'is_default', type: 'boolean', default: false })
  isDefault: boolean;

  @Column({ name: 'sort_order', type: 'int', default: 0 })
  sortOrder: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
