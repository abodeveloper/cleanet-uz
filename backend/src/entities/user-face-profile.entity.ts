import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { User } from './user.entity';

/**
 * Xodimning YUZ IZI — yuz orqali kirish uchun (`companies.face_login_required`).
 *
 * Solishtirish IZ bo'yicha (128 ta son). Rasm esa faqat rahbar «kimning
 * yuzi kiritilgan?» deb ko'rib tekshirishi uchun — KICHRAYTIRILGAN holda,
 * BAZADA (`photo`). `/uploads` ga HECH QACHON yozilmaydi: u yer hamma uchun
 * ochiq beriladi, yuz rasmi esa sizib chiqsa qaytarib bo'lmaydigan
 * biometrik ma'lumot. Kirish kadrlari faqat XAVFSIZLIK sababi bilan rad
 * etilganda saqlanadi (`face_login_attempts`, 90 kun) — muvaffaqiyatli va
 * sifat sababli urinishlarniki saqlanmaydi.
 *
 * Bir xodimda bitta iz: qayta kiritish eskisini almashtiradi.
 */
@Entity('user_face_profiles')
@Index(['companyId'])
export class UserFaceProfile extends BaseTenantEntity {
  @Column({ name: 'user_id', type: 'uuid', unique: true })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  /** SFace yuz izi, L2-normallashtirilgan (128 ta son). */
  @Column({ type: 'real', array: true })
  embedding: number[];

  @Column({ name: 'model_version', type: 'varchar', length: 40 })
  modelVersion: string;

  /**
   * Xodim roziligi qayd etilgan payt. Biometrik ma'lumot — rozilik
   * belgilanmaguncha yuz kiritilmaydi (qaror serverda).
   */
  @Column({ name: 'consent_at', type: 'timestamptz' })
  consentAt: Date;

  @Column({ name: 'enrolled_by_id', type: 'uuid', nullable: true })
  enrolledById: string | null;

  /**
   * Kiritilgan kadrning kichraytirilgan nusxasi (JPEG). `select: false` —
   * har kirishda iz bilan birga o'qilmasin; faqat rahbar so'raganda
   * (`FaceAuthService.photo`). Rasm kiritilmasdan oldingi izlarda NULL.
   */
  @Column({ type: 'bytea', nullable: true, select: false })
  photo: Buffer | null;
}
