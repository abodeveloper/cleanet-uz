import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { FaceAttemptIncident } from './face-attempt-incident.entity';
import { User } from './user.entity';

/**
 * Yuz XAVFSIZLIK sababi bilan rad etilgan bitta urinish va uning kadrlari.
 * Urinishlar hodisaga birlashadi (`FaceAttemptIncident`) — rahbar hodisa
 * bilan ishlaydi.
 *
 * Faqat XAVFSIZLIK sabablari (`isSecurityReject`) — sifat xatolari («yuz
 * topilmadi», qorong'i) deyarli har doim xodimning o'zi, ularni saqlash
 * ortiqcha biometrik ma'lumot bo'lardi.
 *
 * Rasmlar kiritilgan yuz kabi: kichraytirilgan, EXIF'siz, BAZADA
 * (`/uploads` ga hech qachon emas), `select: false`, faqat rahbarga.
 * Hodisa «xodimning o'zi» bo'lib yopilsa rasm VA izlar darhol
 * o'chiriladi; qolgani `FACE_ATTEMPT_RETENTION_DAYS` dan keyin.
 */
@Entity('face_login_attempts')
@Index(['incidentId'])
@Index(['userId', 'createdAt'])
export class FaceLoginAttempt extends BaseTenantEntity {
  @Column({ name: 'incident_id', type: 'uuid' })
  incidentId: string;

  @ManyToOne(() => FaceAttemptIncident, (i) => i.attempts, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'incident_id' })
  incident: FaceAttemptIncident;

  /** Kimning AKKAUNTIGA kirishga urinildi (urinayotgan odam emas). */
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  /** Qaysi sinovda — o'sha sinov keyin o'tsa, bu xodimning o'zi edi. */
  @Column({ name: 'challenge_id', type: 'uuid', nullable: true })
  challengeId: string | null;

  /** `FaceRejectReason` dan xavfsizlik sababi. */
  @Column({ type: 'varchar', length: 30 })
  reason: string;

  /** Kiritilgan yuz bilan o'xshashlik (bor bo'lsa). */
  @Column({ type: 'real', nullable: true })
  similarity: number | null;

  @Column({ name: 'ip_address', type: 'varchar', length: 64, nullable: true })
  ipAddress: string | null;

  @Column({ name: 'user_agent', type: 'text', nullable: true })
  userAgent: string | null;

  /**
   * Rad etilgan kadrlardagi yuz izlari — keyingi muvaffaqiyatli kirish
   * bilan solishtirish uchun (`attemptExplainedBySuccess`). Biometrik:
   * hodisa yopilganda rasmlar bilan birga o'chiriladi.
   */
  @Column({
    name: 'front_embedding',
    type: 'real',
    array: true,
    nullable: true,
    select: false,
  })
  frontEmbedding: number[] | null;

  @Column({
    name: 'action_embedding',
    type: 'real',
    array: true,
    nullable: true,
    select: false,
  })
  actionEmbedding: number[] | null;

  /**
   * Kadrlar. Kunlik chegaradan oshganda urinish rasmsiz yoziladi
   * (`FACE_ATTEMPT_PHOTOS_PER_DAY`) — iz qoladi, baza spam bilan to'lmaydi.
   */
  @Column({ name: 'front_photo', type: 'bytea', nullable: true, select: false })
  frontPhoto: Buffer | null;

  @Column({ name: 'action_photo', type: 'bytea', nullable: true, select: false })
  actionPhoto: Buffer | null;

  @Column({ name: 'has_photos', default: false })
  hasPhotos: boolean;
}
