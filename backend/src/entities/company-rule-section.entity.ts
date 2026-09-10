import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { RuleSectionOrigin } from '../common/rules/rulebook';

/**
 * Korxonaning ichki tartib-qoidalari — faqat O'ZGARTIRILGAN bo'limlar.
 *
 * Shablon (`common/rules/default-rulebook.ts`) bazaga seed QILINMAYDI:
 * sozlanmagan korxonada bu jadval bo'sh turadi va o'qishda shablon qaytadi.
 * Korxona bo'limni tahrirlagandagina shu yerga qator tushadi — bu
 * `action_permissions` bilan bir xil model («kalit yo'q = default»).
 *
 * Shu sababli «Shablonga qaytarish» — qatorni o'chirish, boshqa hech narsa emas.
 */
@Entity('company_rule_sections')
@Index(['companyId', 'key'], { unique: true })
export class CompanyRuleSection {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  /** Shablon kaliti (`general`, `washing` …) yoki korxona bo'limi (`custom_*`). */
  @Column({ type: 'varchar', length: 64 })
  key: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  title: string | null;

  @Column({ type: 'text', nullable: true })
  body: string | null;

  /**
   * Bo'lim kimga ko'rinadi. `null` — shablon auditoriyasi (rol yoki
   * sozlanadigan amal) saqlanib qoladi; bo'sh massiv — hammaga.
   */
  @Column({ type: 'text', array: true, nullable: true })
  roles: string[] | null;

  @Column({ name: 'sort_order', type: 'int', nullable: true })
  sortOrder: number | null;

  /**
   * Shablon bo'limini korxona o'zi uchun keraksiz deb yashirgan.
   * Matn o'chirilmaydi: keyin qaytarilsa yozuv joyida turadi.
   */
  @Column({ name: 'is_hidden', type: 'boolean', default: false })
  isHidden: boolean;

  @Column({ type: 'varchar', length: 16, default: 'template' })
  origin: RuleSectionOrigin;

  @Column({ name: 'updated_by_id', type: 'uuid', nullable: true })
  updatedById: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
