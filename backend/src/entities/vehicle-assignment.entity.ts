import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { User } from './user.entity';
import { Vehicle } from './vehicle.entity';

/**
 * Mashinani KIM, QACHONDAN QACHONGACHA haydagani — jurnal.
 *
 * Haydovchi mashinaga doimiy bog'lanmaydi: bu biznesda bir mashinani kun
 * ichida bir necha odam haydaydi, haydovchi kasal bo'lsa boshqasi oladi.
 * Shuning uchun «mashinaning haydovchisi» maydoni EMAS, vaqt oraliqlari:
 * ochiq qator (`ended_at IS NULL`) — hozir haydayotgan odam; yopilganlari —
 * tarix (jarima/avariyada dalil, kim qancha km yurgani).
 *
 * Bir mashinada bitta va bir haydovchida bitta OCHIQ qator — qisman unikal
 * indekslar bilan bazada ham to'silgan. Qator o'chirilmaydi, faqat yopiladi.
 */
@Entity('vehicle_assignments')
@Index('IDX_vehicle_assignments_vehicle_time', ['vehicleId', 'startedAt'])
@Index('UQ_vehicle_assignments_open_vehicle', ['vehicleId'], { unique: true, where: '"ended_at" IS NULL' })
@Index('UQ_vehicle_assignments_open_driver', ['driverId'], { unique: true, where: '"ended_at" IS NULL' })
export class VehicleAssignment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ name: 'vehicle_id', type: 'uuid' })
  vehicleId: string;

  @ManyToOne(() => Vehicle, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'vehicle_id' })
  vehicle?: Vehicle;

  @Column({ name: 'driver_id', type: 'uuid' })
  driverId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'driver_id' })
  driver?: User;

  @Column({ name: 'started_at', type: 'timestamptz' })
  startedAt: Date;

  /** Bo'sh — hozir ham haydayapti. */
  @Column({ name: 'ended_at', type: 'timestamptz', nullable: true })
  endedAt: Date | null;

  /** Kim belgiladi (operator, rahbar yoki keyinchalik haydovchining o'zi). */
  @Column({ name: 'started_by_id', type: 'uuid', nullable: true })
  startedById: string | null;

  @Column({ name: 'ended_by_id', type: 'uuid', nullable: true })
  endedById: string | null;

  /** Qanday olindi: `self` (o'zi), `request` (so'rov tasdiqlandi), `manager` (rahbar biriktirdi). */
  @Column({ type: 'varchar', length: 10, nullable: true })
  source: string | null;

  /** Rahbar biriktirganda — sababi (majburiy). */
  @Column({ type: 'varchar', length: 200, nullable: true })
  reason: string | null;

  /** Rahbar boshqaga berib yoki bo'shatib yopganda — sababi. */
  @Column({ name: 'end_reason', type: 'varchar', length: 200, nullable: true })
  endReason: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
