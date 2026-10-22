import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { User } from './user.entity';
import { Vehicle } from './vehicle.entity';

/**
 * Mashinaning bir KUNlik yig'indisi haydovchi bo'yicha — oylik hisobot
 * manbai. Joy nuqtalari 30 kun saqlanadi, shuning uchun kun tugagach
 * nuqtalardan hisoblanib shu yerga yoziladi (`materializeDay`) va
 * nuqtalar o'chgandan keyin ham qoladi. `driver_id` bo'sh — hech kim
 * belgilanmagan paytdagi yurish. Kun qayta hisoblansa qatorlari
 * almashtiriladi (kechikib kelgan nuqtalar uchun).
 */
@Entity('vehicle_day_stats')
@Index('IDX_vehicle_day_stats_company_day', ['companyId', 'day'])
@Index('IDX_vehicle_day_stats_vehicle_day', ['vehicleId', 'day'])
export class VehicleDayStat {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ name: 'vehicle_id', type: 'uuid' })
  vehicleId: string;

  @ManyToOne(() => Vehicle, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'vehicle_id' })
  vehicle?: Vehicle;

  @Column({ name: 'driver_id', type: 'uuid', nullable: true })
  driverId: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'driver_id' })
  driver?: User | null;

  /** Toshkent biznes kuni. */
  @Column({ type: 'date' })
  day: string;

  @Column({
    name: 'distance_km',
    type: 'numeric',
    precision: 8,
    scale: 1,
    transformer: { to: (v: number) => v, from: (v: string) => Number(v) },
  })
  distanceKm: number;

  @Column({ name: 'moving_minutes', type: 'int' })
  movingMinutes: number;

  @Column({ name: 'idle_minutes', type: 'int', nullable: true })
  idleMinutes: number | null;

  @Column({ name: 'engine_minutes', type: 'int', nullable: true })
  engineMinutes: number | null;

  @Column({ name: 'computed_at', type: 'timestamptz', default: () => 'now()' })
  computedAt: Date;
}
