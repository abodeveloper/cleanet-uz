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

  /**
   * Olish paytidagi joy tekshiruvi (`presenceCheck`): `ok` / `far` / `unknown`
   * / `skipped` (trackersiz — tekshirilmagan) / `stale` (tracker jim). Rahbar
   * biriktirganda bo'sh — u yerda joy savoli yo'q.
   */
  @Column({ name: 'start_check', type: 'varchar', length: 8, nullable: true })
  startCheck: string | null;

  /** Olish paytida haydovchi telefonidan mashinagacha, metr. */
  @Column({ name: 'start_distance_m', type: 'int', nullable: true })
  startDistanceM: number | null;

  /**
   * Haydovchi o'zi topshirganda joy qayerdan olindi: `tracker` / `phone` /
   * `none` (aniqlanmadi). Boshqa yo'l bilan yopilgan navbatda bo'sh.
   */
  @Column({ name: 'end_source', type: 'varchar', length: 8, nullable: true })
  endSource: string | null;

  @Column({ name: 'end_lat', type: 'double precision', nullable: true })
  endLat: number | null;

  @Column({ name: 'end_lng', type: 'double precision', nullable: true })
  endLng: number | null;

  /** Topshirish joyi eng yaqin baza chegarasidan, metr (0 — baza ichida, bo'sh — hukm yo'q). */
  @Column({ name: 'end_away_m', type: 'int', nullable: true })
  endAwayM: number | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
