import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Korxonaning O'Z SMS shabloni — Eskiz'da tasdiqlanishi kerak bo'lgan matn.
 *
 * Kod SMS'ida (kirish, oila) korxona nomi o'zgaruvchi qism bo'la olmaydi —
 * Eskiz moderatori rad etgan (2026-11-26: «бу жойини узгартириш имкони
 * йук»). Shuning uchun har korxonaga nomi QOTIRILGAN alohida shablon
 * yuboriladi (`CompanySmsTemplatesService`), tasdiqlanmaguncha bu turdagi
 * SMS shu korxonada ketmaydi (`CustomerSmsService.claim`).
 */
@Entity('company_sms_templates')
@Index('UQ_company_sms_templates_kind', ['companyId', 'kind'], { unique: true })
export class CompanySmsTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  /** `login_code` | `family_code` (`PER_COMPANY_SMS_KINDS`). */
  @Column({ type: 'varchar', length: 20 })
  kind: string;

  /** Eskiz'ga yuborilgan namuna matni (korxona nomi va domen bilan). */
  @Column({ type: 'varchar', length: 500 })
  text: string;

  /** Matndagi korxona nomi (SMS'dagi qisqa nom). */
  @Column({ type: 'varchar', length: 30, nullable: true })
  name: string | null;

  /**
   * Oxirgi TASDIQLANGAN matndagi nom. Rahbar nomni o'zgartirsa, yangi
   * shablon tasdiqlanguncha kod SMS'i shu eski nom bilan ketadi — kirish
   * yopilib qolmasin (`CompanySmsTemplatesService.senderName`).
   */
  @Column({ name: 'approved_name', type: 'varchar', length: 30, nullable: true })
  approvedName: string | null;

  /** `pending` (hali yuborilmagan) yoki `eskizTemplateState` natijasi. */
  @Column({ type: 'varchar', length: 12, default: 'pending' })
  state: string;

  @Column({ name: 'eskiz_id', type: 'varchar', length: 32, nullable: true })
  eskizId: string | null;

  /** Eskiz qaytargan xom holat so'zi. */
  @Column({ name: 'eskiz_status', type: 'varchar', length: 32, nullable: true })
  eskizStatus: string | null;

  @Column({ name: 'submitted_at', type: 'timestamptz', nullable: true })
  submittedAt: Date | null;

  @Column({ name: 'checked_at', type: 'timestamptz', nullable: true })
  checkedAt: Date | null;

  /** Oxirgi yuborish/tekshirish xatosi (Eskiz javobi). */
  @Column({ type: 'varchar', length: 300, nullable: true })
  error: string | null;
}
