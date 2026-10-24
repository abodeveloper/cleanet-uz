import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from './user.entity';
import { Vehicle } from './vehicle.entity';

/**
 * Mashina so'rovi — haydovchi band yoki «begona» mashinani o'zi ololmaydi,
 * so'raydi; hozirgi / doimiy haydovchi yoki mashinalarni boshqaradigan odam
 * «Berdim» yoki «Rad etish» deydi. Tasdiqlanmaguncha mashina joyida.
 *
 * `status`: `pending` → `approved` | `rejected` | `cancelled` (so'ragan
 * o'zi) | `expired` (muddati o'tdi) | `superseded` (boshqa so'rov
 * tasdiqlandi yoki o'sha odam yangisini yubordi). O'chirilmaydi — iz.
 * `presence` — so'rov paytida mashina yonidami (rahbar qarorida ko'rinadi).
 */
@Entity('vehicle_handover_requests')
@Index('IDX_vehicle_handover_vehicle', ['vehicleId', 'status'])
@Index('UQ_vehicle_handover_pending_requester', ['requesterId'], {
  unique: true,
  where: `"status" = 'pending'`,
})
export class VehicleHandoverRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ name: 'vehicle_id', type: 'uuid' })
  vehicleId: string;

  @ManyToOne(() => Vehicle, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'vehicle_id' })
  vehicle?: Vehicle;

  @Column({ name: 'requester_id', type: 'uuid' })
  requesterId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'requester_id' })
  requester?: User;

  /** So'rov paytida mashina kimda edi (bo'sh — hech kimda). */
  @Column({ name: 'holder_id', type: 'uuid', nullable: true })
  holderId: string | null;

  @Column({ type: 'varchar', length: 12, default: 'pending' })
  status: string;

  /** Nega o'zi ololmadi: `occupied` | `foreign` | `far` | `noLocation`. */
  @Column({ type: 'varchar', length: 12 })
  block: string;

  /** `ok` | `far` | `unknown` | `skipped` — so'rov paytidagi joy. */
  @Column({ type: 'varchar', length: 8 })
  presence: string;

  @Column({ name: 'distance_m', type: 'int', nullable: true })
  distanceM: number | null;

  /** Haydovchining izohi («Damas buzildi»). */
  @Column({ type: 'varchar', length: 200, nullable: true })
  note: string | null;

  @Column({ name: 'decided_by_id', type: 'uuid', nullable: true })
  decidedById: string | null;

  @Column({ name: 'decided_at', type: 'timestamptz', nullable: true })
  decidedAt: Date | null;

  @Column({
    name: 'decision_note',
    type: 'varchar',
    length: 200,
    nullable: true,
  })
  decisionNote: string | null;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt: Date;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
