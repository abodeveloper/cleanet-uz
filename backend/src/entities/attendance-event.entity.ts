import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/** Hodisadan keyingi (yoki oldingi) holat — nimadan nimaga o'zgargani. */
export interface AttendanceEventState {
  checkInAt: string | null;
  checkOutAt: string | null;
  absenceKind: string | null;
}

/**
 * Davomat TARIXI — faqat qo'shiladi, hech qachon o'zgartirilmaydi.
 *
 * Yozuvning o'zi (`attendance_records`) faqat JORIY holatni saqlaydi:
 * rahbar vaqtni qo'lda tuzatsa, xodim o'zi belgilagan vaqt izsiz
 * almashardi. Nizoda aynan shu kerak bo'ladi: «men 08:55 da
 * belgilaganman» ↔ «tizimda 09:20 turibdi». Har hodisa uch savolga javob
 * beradi: KIM, NIMANI, NIMADAN NIMAGA.
 *
 * Yozuvga FK bilan bog'lanmagan (`record_id` shunchaki ma'lumot): yozuv
 * o'chirilsa ham tarix qoladi — xodim va kun bo'yicha topiladi.
 */
@Entity('attendance_events')
@Index(['userId', 'workDate', 'createdAt'])
@Index(['companyId', 'createdAt'])
export class AttendanceEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ name: 'work_date', type: 'date' })
  workDate: string;

  @Column({ name: 'record_id', type: 'uuid', nullable: true })
  recordId: string | null;

  /**
   * `check_in` | `check_out` | `check_out_undone` (xodimning o'zi);
   * `manual` | `absence` | `removed` (qo'lda);
   * `review_approved` | `review_rejected` (joy bo'yicha qaror).
   */
  @Column({ type: 'varchar', length: 24 })
  type: string;

  @Column({ name: 'actor_id', type: 'uuid', nullable: true })
  actorId: string | null;

  /** Ism o'sha paytdagi holatda saqlanadi — xodim keyin o'chirilsa ham o'qiladi. */
  @Column({ name: 'actor_name', type: 'varchar', length: 255, nullable: true })
  actorName: string | null;

  /** `phone` | `kiosk` | `manual`. */
  @Column({ type: 'varchar', length: 12, nullable: true })
  source: string | null;

  @Column({ type: 'jsonb', nullable: true })
  before: AttendanceEventState | null;

  @Column({ type: 'jsonb', nullable: true })
  after: AttendanceEventState | null;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  /** Shu belgilashning surati (`attendance_photos.id`) — bo'lsa. */
  @Column({ name: 'photo_id', type: 'uuid', nullable: true })
  photoId: string | null;
}
