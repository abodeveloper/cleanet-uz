import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * SMS xabarnoma MATNI — Eskiz moderatsiyasi matnga tegishli (Eskiz'ning
 * «Mening matnlarim» naqshi): bir marta tasdiqlanadi va istalgancha
 * tarqatmada ishlatiladi. Tarqatma (`promo_sms_campaigns`) faqat
 * TASDIQLANGAN matndan ochiladi va uning nusxasini saqlaydi.
 */
@Entity('promo_sms_templates')
@Index('IDX_promo_sms_templates_company', ['companyId', 'createdAt'])
export class PromoSmsTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  /** Rahbar yozgan matn (o'rta qism). */
  @Column({ type: 'varchar', length: 400 })
  text: string;

  /** Moderatsiyaga ketgan to'liq matn («<SMS nomi>: <matn>»). */
  @Column({ name: 'full_text', type: 'varchar', length: 500, nullable: true })
  full: string | null;

  /**
   * ESKI (2026-12-02 dan yozilmaydi): moderatorga izoh edi, lekin Eskiz API
   * uni yetkazmaydi — matn endi to'liq, o'zgaruvchan qismsiz. Ustun eski
   * qatorlar uchun qoldirildi (o'chirish migratsiyasining foydasi yo'q).
   */
  @Column({ type: 'varchar', length: 500, nullable: true })
  comment: string | null;

  /** `null` — hali yuborilmagan. */
  @Column({ type: 'varchar', length: 16, nullable: true })
  moderation: 'moderation' | 'approved' | 'rejected' | null;

  @Column({
    name: 'moderation_raw',
    type: 'varchar',
    length: 32,
    nullable: true,
  })
  moderationRaw: string | null;

  @Column({ name: 'submitted_at', type: 'timestamptz', nullable: true })
  submittedAt: Date | null;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
