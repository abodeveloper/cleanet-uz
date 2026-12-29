import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import type { AttendanceLeaveKind } from '../common/settings/attendance-leave';
import { User } from './user.entity';

/**
 * Oldindan yozilgan ta'til yoki sababli kunlar — oraliq bilan.
 *
 * Kunlarga bo'lib `attendance_records` ga yozilmaydi: kelajak kun yozuvi
 * «kelmagan» ham, «kelgan» ham emas, erta qaytganda esa har qatorni
 * alohida o'chirish kerak bo'lardi. Kelgan kun (davomatda kelishi bor)
 * ta'tildan USTUN — qoidalar `common/settings/attendance-leave.ts`.
 */
@Entity('attendance_leaves')
@Index(['companyId', 'fromDate', 'toDate'])
@Index(['userId', 'fromDate'])
export class AttendanceLeave extends BaseTenantEntity {
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  /** `vacation` | `sick` | `permission`. */
  @Column({ type: 'varchar', length: 16 })
  kind: AttendanceLeaveKind;

  /** Birinchi va oxirgi kun (`YYYY-MM-DD`), ikkalasi ham kiradi. */
  @Column({ name: 'from_date', type: 'date' })
  fromDate: string;

  @Column({ name: 'to_date', type: 'date' })
  toDate: string;

  /** Haq to'lanadimi. `null` — kunlik haqi yo'q xodim, savol berilmagan. */
  @Column({ type: 'boolean', nullable: true })
  paid: boolean | null;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string | null;

  /** Bekor qilingan ta'til o'chirilmaydi — kim va qachon bekor qilgani qoladi. */
  @Column({ name: 'cancelled_at', type: 'timestamptz', nullable: true })
  cancelledAt: Date | null;

  @Column({ name: 'cancelled_by_id', type: 'uuid', nullable: true })
  cancelledById: string | null;
}
