import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * Yuz orqali kirishning bir martalik SINOVI. Parol to'g'ri bo'lganda
 * ochiladi va tasodifiy buyruq («chapga buring») beradi; token faqat shu
 * sinov o'tganda beriladi.
 *
 * Bazada turadi, xotirada emas: backend bir nechta nusxada ishlasa sinov
 * boshqa nusxaga tushib «topilmadi» bo'lib qolardi. Tenant jadvali EMAS —
 * login ochiq so'rov, kontekst yo'q (`auth_otp_codes` bilan bir xil).
 */
@Entity('auth_face_challenges')
@Index(['userId', 'createdAt'])
export class AuthFaceChallenge {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ name: 'company_id', type: 'uuid', nullable: true })
  companyId: string | null;

  /** `FACE_CHALLENGE_ACTIONS` dan biri. */
  @Column({ type: 'varchar', length: 20 })
  action: string;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt: Date;

  @Column({ type: 'int', default: 0 })
  attempts: number;

  /** O'tgan yoki urinishlari tugagan sinov qayta ishlatilmaydi. */
  @Column({ name: 'consumed_at', type: 'timestamptz', nullable: true })
  consumedAt: Date | null;
}
