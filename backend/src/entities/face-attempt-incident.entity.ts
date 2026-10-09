import { Column, Entity, Index, JoinColumn, ManyToOne, OneToMany } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { FaceLoginAttempt } from './face-login-attempt.entity';
import { User } from './user.entity';

/**
 * `open` — rahbar qarorini kutmoqda; `employee` — xodimning o'zi edi;
 * `intruder` — begona odam (rahbar belgiladi).
 */
export type FaceIncidentStatus = 'open' | 'employee' | 'intruder';

/**
 * `passed_same_challenge` / `passed_later` — keyin yuz bilan kirildi va
 * kadrdagi odam o'sha ekani aniq (`attemptExplainedBySuccess`);
 * `manual` — rahbar qarori.
 */
export type FaceIncidentResolution =
  | 'passed_same_challenge'
  | 'passed_later'
  | 'manual';

/**
 * Yuz tasdiqlanmagan kirish HODISASI — bitta akkauntga qisqa oraliqdagi
 * rad etishlar birlashadi (`FACE_INCIDENT_GROUP_MS`).
 *
 * Nega jurnal emas, ISH: rad etishlarning aksariyati xodimning o'zi
 * (qorong'i, burchak). Har urinish alohida qator va xabar bo'lganda
 * ro'yxat shovqinga to'lar, rahbar uni ochmay qo'yar va haqiqiy hujum
 * ko'milib ketardi. Shuning uchun:
 * - bazadan aniq bilinadigani o'zi yopiladi (keyin yuz bilan kirildi);
 * - xabar hodisaga BITTA va faqat sinov o'tmay tugaganda (`notified_at`);
 * - qolganini rahbar bir bosishda hal qiladi: «Xodimning o'zi» / «Begona».
 * «Xodimning o'zi» bo'lsa kadrlar DARHOL o'chiriladi — begona bo'lmasa,
 * xodimning biometrik kadrini ushlab turishga asos yo'q.
 */
@Entity('face_attempt_incidents')
@Index(['companyId', 'status', 'lastAt'])
@Index(['userId', 'status', 'lastAt'])
export class FaceAttemptIncident extends BaseTenantEntity {
  /** Kimning AKKAUNTIGA kirishga urinildi. */
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'varchar', length: 20, default: 'open' })
  status: FaceIncidentStatus;

  @Column({ type: 'varchar', length: 30, nullable: true })
  resolution: FaceIncidentResolution | null;

  /** Eng shubhali sabab (`moreSevereReason`). */
  @Column({ type: 'varchar', length: 30 })
  reason: string;

  /**
   * Xavf darajasi — HUKM EMAS (`assessIncidentRisk`): navbat tartibi va
   * xabar ohangi uchun. Har yangi urinishda qayta hisoblanadi.
   */
  @Column({ name: 'risk_level', type: 'varchar', length: 10, default: 'normal' })
  riskLevel: 'high' | 'normal';

  /** `FaceRiskReason` kodlari — ekranda so'z bilan chiqadi. */
  @Column({ name: 'risk_reasons', type: 'jsonb', default: () => "'[]'" })
  riskReasons: string[];

  @Column({ name: 'attempt_count', type: 'int', default: 0 })
  attemptCount: number;

  @Column({ name: 'first_at', type: 'timestamptz' })
  firstAt: Date;

  @Column({ name: 'last_at', type: 'timestamptz' })
  lastAt: Date;

  @Column({ name: 'ip_address', type: 'varchar', length: 64, nullable: true })
  ipAddress: string | null;

  @Column({ name: 'user_agent', type: 'text', nullable: true })
  userAgent: string | null;

  /**
   * Oxirgi sinov tugash vaqti. Xabar shu sinov o'tmay tugaganda ketadi —
   * xodim keyingi urinishda o'tib ketsa, rahbarni bezovta qilmaymiz.
   */
  @Column({ name: 'challenge_expires_at', type: 'timestamptz' })
  challengeExpiresAt: Date;

  /** Xabar yuborilgan payt. Rahbar navbatida faqat xabari ketganlar. */
  @Column({ name: 'notified_at', type: 'timestamptz', nullable: true })
  notifiedAt: Date | null;

  @Column({ name: 'resolved_at', type: 'timestamptz', nullable: true })
  resolvedAt: Date | null;

  @Column({ name: 'resolved_by_id', type: 'uuid', nullable: true })
  resolvedById: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'resolved_by_id' })
  resolvedBy: User | null;

  @OneToMany(() => FaceLoginAttempt, (a) => a.incident)
  attempts: FaceLoginAttempt[];
}
