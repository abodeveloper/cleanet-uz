import { Column, Entity, Index } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';

/**
 * Nima sanaladi. Har o'lchov ISH HAQI bilan bir manbadan: sex ishi —
 * `counted` ish yozuvi (m² xizmat, ulush bilan), haydovchi — o'zi olib
 * kelgan (`picked_up_at`) va o'zi yetkazgan (`delivered_at`) buyurtmalar.
 */
export enum IncentiveMetric {
  WASHED_AREA = 'washed_area',
  PACKED_AREA = 'packed_area',
  ON_SITE_AREA = 'on_site_area',
  DRIVER_ORDERS = 'driver_orders',
}

/** Kimniki sanaladi: jamoa (umumiy reja) yoki xodimning o'zi (shaxsiy maqsad). */
export enum IncentiveScope {
  TEAM = 'team',
  INDIVIDUAL = 'individual',
}

/** Davr — BIR BUTUN: kun, hafta (dushanba–yakshanba) yoki kalendar oyi. */
export enum IncentivePeriod {
  DAY = 'day',
  WEEK = 'week',
  MONTH = 'month',
}

/**
 * Nima beriladi: birlik uchun qo'shimcha (+200 so'm/m²) yoki maqsadga
 * yetganda QAT'IY summa (+100 000). Qat'iy summada faqat ENG YUQORI
 * yetilgan pog'ona beriladi (Uber Quest) — pog'onalar qo'shilmaydi.
 */
export enum IncentiveRewardKind {
  PER_UNIT = 'per_unit',
  FIXED = 'fixed',
}

/**
 * RAG'BAT QOIDASI — «kimga, nima sanaladi, kimniki, qaysi davrda, nima
 * beriladi». Tarifdan ALOHIDA: tarif ish tugaganda buyumga yoziladi,
 * rag'bat esa davr (kun) yopilgach natijaga qarab qo'shiladi.
 *
 * Bu jadvalda qoidaning O'ZGARMAS qismi turadi. Pul qiymatlari
 * (pog'onalar, minimum, faol/to'xtatilgan) VERSIYALARDA —
 * `incentive_rule_versions`: har kun o'sha kuni amaldagi versiya bilan
 * hisoblanadi, ya'ni keyingi o'zgarish o'tgan kunlarni o'zgartirmaydi.
 */
@Entity('incentive_rules')
@Index(['companyId', 'archivedAt'])
export class IncentiveRule extends BaseTenantEntity {
  @Column({ type: 'varchar', length: 120 })
  name: string;

  /** Rag'bat oladigan rollar (`UserRole`). Jami hajmga hamma yuvuvchi kiradi. */
  @Column({ type: 'jsonb', default: () => `'["washer"]'` })
  roles: string[];

  @Column({ type: 'enum', enum: IncentiveMetric })
  metric: IncentiveMetric;

  @Column({ type: 'enum', enum: IncentiveScope })
  scope: IncentiveScope;

  @Column({ type: 'enum', enum: IncentivePeriod })
  period: IncentivePeriod;

  @Column({ name: 'reward_kind', type: 'enum', enum: IncentiveRewardKind })
  rewardKind: IncentiveRewardKind;

  /**
   * Arxivlangan qoida hisoblanmaydi va ro'yxatda alohida turadi. Hisoblangan
   * qoida O'CHIRILMAYDI — tarix va to'langan pul izsiz yo'qolmasin.
   */
  @Column({ name: 'archived_at', type: 'timestamptz', nullable: true })
  archivedAt: Date | null;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string | null;
}
