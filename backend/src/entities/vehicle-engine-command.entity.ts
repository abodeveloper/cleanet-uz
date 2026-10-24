import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from './user.entity';
import { Vehicle } from './vehicle.entity';

/**
 * Dvigatelni masofadan bloklash / yoqish JURNALI — faqat qo'shiladi.
 *
 * Har urinish yoziladi (yiqilgani ham — `failed`): kim, qachon, nega va
 * tracker nima deb javob berdi. Mashinaning dvigatel holati alohida
 * ustunda SAQLANMAYDI — oxirgi yiqilmagan qatordan hisoblanadi
 * (`engineState`), ya'ni holat va jurnal hech qachon ajralib ketmaydi.
 *
 * Tracker qatorga bog'lanmaydi, uning ID'si nusxa bo'lib turadi: tracker
 * almashtirilsa ham eski buyruq qaysi qurilmaga ketgani ko'rinsin.
 */
@Entity('vehicle_engine_commands')
@Index('IDX_vehicle_engine_commands_vehicle', ['vehicleId', 'requestedAt'])
@Index('IDX_vehicle_engine_commands_tracker', [
  'trackerUniqueId',
  'requestedAt',
])
export class VehicleEngineCommand {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ name: 'vehicle_id', type: 'uuid' })
  vehicleId: string;

  @ManyToOne(() => Vehicle, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'vehicle_id' })
  vehicle?: Vehicle;

  @Column({ name: 'tracker_unique_id', type: 'varchar', length: 32 })
  trackerUniqueId: string;

  /** `EngineAction`: `stop` | `resume`. */
  @Column({ type: 'varchar', length: 8 })
  action: string;

  /** `EngineChannel`: `gprs` (Traccar orqali) | `sms` (xodim o'zi yubordi). */
  @Column({ type: 'varchar', length: 8 })
  channel: string;

  /** `EngineCommandStatus`: `sent` | `confirmed` | `manual` | `failed`. */
  @Column({ type: 'varchar', length: 12 })
  status: string;

  /** Bloklashda majburiy, yoqishda ixtiyoriy. */
  @Column({ type: 'text', nullable: true })
  reason: string | null;

  @Column({ name: 'requested_by_id', type: 'uuid', nullable: true })
  requestedById: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'requested_by_id' })
  requestedBy?: User | null;

  @Column({ name: 'requested_at', type: 'timestamptz' })
  requestedAt: Date;

  /** Buyurilgan paytdagi tezlik (km/soat) — keyin «mashina turganmidi?» savoliga dalil. */
  @Column({ name: 'speed_kmh', type: 'real', nullable: true })
  speedKmh: number | null;

  /** Tracker javob bergan payt (`commandResult`). */
  @Column({ name: 'confirmed_at', type: 'timestamptz', nullable: true })
  confirmedAt: Date | null;

  /** Tracker javobining o'zi (dalil) yoki yuborilmagan bo'lsa — sabab kodi. */
  @Column({ type: 'varchar', length: 200, nullable: true })
  result: string | null;
}
