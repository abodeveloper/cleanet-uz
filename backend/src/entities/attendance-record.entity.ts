import type { AttendanceBreak } from '../common/settings/attendance-rules';
import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import type {
  AttendanceAbsenceKind,
  AttendanceReviewStatus,
  AttendanceSource,
} from '../common/settings/attendance-rules';
import { User } from './user.entity';

/** Belgilash payti qayd etilgan iz: joy, qurilma, yuz o'xshashligi. */
export interface AttendanceMarkMeta {
  lat?: number;
  lng?: number;
  accuracy?: number | null;
  /** Sex nuqtasigacha masofa (metr) — sex joyi sozlangan bo'lsa. */
  distance?: number | null;
  /**
   * BELGILASH PAYTIDA sex doirasiga nisbatan: ichida / tashqarida. Yozuvda
   * muzlatiladi — sex nuqtasi yoki radius keyin o'zgarsa o'tgan kunlar
   * qayta hukm qilinmaydi (jadval bilan bir xil qoida).
   */
  zone?: 'in' | 'out';
  kioskId?: string;
  similarity?: number;
  /** Shu belgilashning surati (`attendance_photos.id`). */
  photoId?: string;
  /**
   * Shu VAQT qo'lda kiritilgan bo'lsa — sababi, kim va qachon. Kelish va
   * ketish alohida: ular turli paytda, turli sabab bilan tuzatiladi
   * (ertalab «belgilashni unutgan», kechqurun «telefoni o'chgan»). Bitta
   * umumiy izoh bo'lganda ikkinchi tuzatish birinchisining sababini
   * o'chirib yuborardi.
   */
  note?: string;
  editedById?: string;
  editedByName?: string;
  editedAt?: string;
}

/**
 * Xodimning BIR ISH KUNI — kelish va ketish.
 *
 * Bir xodimga bir kunda bitta qator (`UQ_attendance_user_date`). Kun —
 * Toshkent biznes kuni (`workDateOf`), kelgan paytdagi sana: tungi smena
 * yarim tundan o'tsa ham ketish O'SHA qatorga yoziladi.
 *
 * Jadval (`scheduled_*`, `grace_minutes`) kelgan paytda MUZLATILADI:
 * sozlama keyin o'zgarsa o'tgan kunlarning «kechikdi» hukmi o'zgarmasin.
 *
 * Kelmagan kun uchun qator YO'Q — «kelmadi» hisoblanadi
 * (`resolveDayState`). Qator faqat rahbar sabab qo'yganda paydo bo'ladi
 * (`absence_kind`).
 */
@Entity('attendance_records')
@Index('UQ_attendance_user_date', ['userId', 'workDate'], { unique: true })
@Index(['companyId', 'workDate'])
export class AttendanceRecord extends BaseTenantEntity {
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  /** Biznes kuni, `YYYY-MM-DD`. */
  @Column({ name: 'work_date', type: 'date' })
  workDate: string;

  @Column({ name: 'check_in_at', type: 'timestamptz', nullable: true })
  checkInAt: Date | null;

  @Column({ name: 'check_out_at', type: 'timestamptz', nullable: true })
  checkOutAt: Date | null;

  /** `phone` | `kiosk` | `device` | `manual`. */
  @Column({ name: 'check_in_source', type: 'varchar', length: 12, nullable: true })
  checkInSource: AttendanceSource | null;

  @Column({ name: 'check_out_source', type: 'varchar', length: 12, nullable: true })
  checkOutSource: AttendanceSource | null;

  @Column({ name: 'check_in_meta', type: 'jsonb', nullable: true })
  checkInMeta: AttendanceMarkMeta | null;

  @Column({ name: 'check_out_meta', type: 'jsonb', nullable: true })
  checkOutMeta: AttendanceMarkMeta | null;

  /** Kun ichidagi tanaffuslar — ishlangan vaqtdan ayiriladi. */
  @Column({ type: 'jsonb', default: () => "'[]'" })
  breaks: AttendanceBreak[];

  /** Kelgan paytdagi jadval — kun boshidan daqiqa. */
  @Column({ name: 'scheduled_start', type: 'smallint', nullable: true })
  scheduledStart: number | null;

  @Column({ name: 'scheduled_end', type: 'smallint', nullable: true })
  scheduledEnd: number | null;

  @Column({ name: 'grace_minutes', type: 'smallint', default: 0 })
  graceMinutes: number;

  @Column({ name: 'late_minutes', type: 'int', default: 0 })
  lateMinutes: number;

  @Column({ name: 'early_leave_minutes', type: 'int', default: 0 })
  earlyLeaveMinutes: number;

  /**
   * Joyi shubhali belgilash rahbar qarorini kutadi (`pending`). `rejected`
   * yozuv hisobga KIRMAYDI — kun «kelmagan» bo'ladi.
   */
  @Column({ name: 'review_status', type: 'varchar', length: 12, default: 'none' })
  reviewStatus: AttendanceReviewStatus;

  /** `in:outside_zone`, `out:no_location` … */
  @Column({ name: 'review_reasons', type: 'jsonb', default: () => "'[]'::jsonb" })
  reviewReasons: string[];

  @Column({ name: 'reviewed_by_id', type: 'uuid', nullable: true })
  reviewedById: string | null;

  @Column({ name: 'reviewed_at', type: 'timestamptz', nullable: true })
  reviewedAt: Date | null;

  /** Kelmagan kunning sababi: `sick` | `leave` | `unexcused`. */
  @Column({ name: 'absence_kind', type: 'varchar', length: 16, nullable: true })
  absenceKind: AttendanceAbsenceKind | null;

  /** Qo'lda tuzatish sababi yoki rahbar izohi. */
  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ name: 'edited_by_id', type: 'uuid', nullable: true })
  editedById: string | null;

  @Column({ name: 'edited_at', type: 'timestamptz', nullable: true })
  editedAt: Date | null;
}
