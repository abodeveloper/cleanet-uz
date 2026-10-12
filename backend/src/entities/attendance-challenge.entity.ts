import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * Davomatning bir martalik SINOVI.
 *
 * - `phone` — xodim o'z telefonida: tasodifiy buyruq («chapga buring»),
 *   kirish sinovi bilan bir xil hukm (`judgeChallenge`).
 * - `kiosk` — korxonadagi qurilma yuzni tanigach beriladigan qisqa muddatli
 *   chipta: xodim «Ha, bu men» deganda shu chipta bilan yoziladi.
 *
 * `auth_face_challenges` dan ATAYLAB alohida jadval: u yerdagi sinov
 * o'tsa TOKEN beriladi. Bitta jadval bo'lsa davomat sinovini kirish
 * endpointiga yuborib, parolsiz token olish yo'li ochilardi.
 */
@Entity('attendance_challenges')
@Index(['userId', 'createdAt'])
export class AttendanceChallenge {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  /** `phone` | `kiosk`. */
  @Column({ type: 'varchar', length: 12 })
  kind: string;

  /** `FACE_CHALLENGE_ACTIONS` dan biri; kioskda bo'sh. */
  @Column({ type: 'varchar', length: 20, nullable: true })
  action: string | null;

  @Column({ name: 'kiosk_id', type: 'uuid', nullable: true })
  kioskId: string | null;

  /** Kiosk taniganda — yuz o'xshashligi (izga yoziladi). */
  @Column({ type: 'real', nullable: true })
  similarity: number | null;

  /**
   * Qurilma xodimni tanigan kadr (kichraytirilgan). «Ha, bu men»
   * bosilganda davomat suratiga ko'chadi; bosilmasa chipta bilan birga
   * bir sutkada o'chiriladi.
   */
  @Column({ type: 'bytea', nullable: true, select: false })
  photo: Buffer | null;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt: Date;

  @Column({ type: 'int', default: 0 })
  attempts: number;

  @Column({ name: 'consumed_at', type: 'timestamptz', nullable: true })
  consumedAt: Date | null;
}
