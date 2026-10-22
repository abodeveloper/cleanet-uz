import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Vehicle } from './vehicle.entity';

/**
 * Mashina trackeridan kelgan joy nuqtasi. Faqat qo'shiladi; muddati o'tgani
 * o'chiriladi (`DRIVER_TRACK_RETENTION_DAYS`). `(vehicle_id, recorded_at)`
 * unikal — Traccar qayta yuborsa ikkinchi nusxa yozilmaydi.
 */
@Entity('vehicle_location_points')
@Index('UQ_vehicle_location_points_time', ['vehicleId', 'recordedAt'], { unique: true })
@Index('IDX_vehicle_location_points_time', ['recordedAt'])
export class VehicleLocationPoint {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ name: 'vehicle_id', type: 'uuid' })
  vehicleId: string;

  @ManyToOne(() => Vehicle, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'vehicle_id' })
  vehicle?: Vehicle;

  @Column({ type: 'double precision' })
  lat: number;

  @Column({ type: 'double precision' })
  lng: number;

  /** m/s */
  @Column({ type: 'real', nullable: true })
  speed: number | null;

  @Column({ type: 'real', nullable: true })
  course: number | null;

  @Column({ type: 'boolean', nullable: true })
  ignition: boolean | null;

  @Column({ name: 'recorded_at', type: 'timestamptz' })
  recordedAt: Date;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
