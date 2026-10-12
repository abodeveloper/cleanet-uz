import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { AttendanceRecord } from './attendance-record.entity';

/**
 * Davomat belgilangan paytdagi SURAT — telefonda yoki korxonadagi
 * qurilmada olingan kadr. Rahbar «shu vaqtda haqiqatan kim belgiladi?»
 * degan savolga ko'rib javob topishi uchun.
 *
 * Yuz rasmlari bilan bir xil qoidalar: kichraytirilgan JPEG, EXIF'siz,
 * BAZADA (`/uploads` ochiq papkasiga hech qachon yozilmaydi), faqat token
 * bilan beriladigan endpoint orqali, `ATTENDANCE_PHOTO_RETENTION_DAYS`
 * kundan keyin o'chiriladi. Yozuvdan alohida jadval: tabel va taxta har
 * ochilganda rasm baytlari o'qilmasin.
 *
 * Surat HODISAGA tegishli (`attendance_events.photo_id`), yozuvning
 * tomoniga emas: vaqt keyin qo'lda tuzatilsa ham xodim o'zi belgilagan
 * paytdagi surat tarixda qoladi.
 */
@Entity('attendance_photos')
@Index(['recordId'])
@Index(['createdAt'])
export class AttendancePhoto {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  /**
   * Yozuv o'chirilsa surat QOLADI (`SET NULL`): u tarixdagi hodisaga
   * tegishli dalil va o'z muddati bilan o'chadi.
   */
  @Column({ name: 'record_id', type: 'uuid', nullable: true })
  recordId: string | null;

  @ManyToOne(() => AttendanceRecord, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'record_id' })
  record: AttendanceRecord | null;

  /** `in` — kelish, `out` — ketish. */
  @Column({ type: 'varchar', length: 3 })
  side: string;

  @Column({ type: 'bytea', select: false })
  photo: Buffer;
}
