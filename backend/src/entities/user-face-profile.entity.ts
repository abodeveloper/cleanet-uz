import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { User } from './user.entity';

/**
 * Xodimning YUZ IZI — yuz orqali kirish uchun (`companies.face_login_required`).
 *
 * RASMNING O'ZI SAQLANMAYDI (MUHIM). Rasm xotirada yuz iziga aylantiriladi va
 * tashlanadi: `/uploads` hamma uchun ochiq beriladi, rasm bazasi esa sizib
 * chiqsa qaytarib bo'lmaydigan biometrik ma'lumot. 128 ta raqamdan yuzni
 * tiklab bo'lmaydi. Model almashsa (`model_version`) xodim yuzini qayta
 * kiritadi — bu noqulay, lekin rasm saqlashdan xavfsiz.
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
}
