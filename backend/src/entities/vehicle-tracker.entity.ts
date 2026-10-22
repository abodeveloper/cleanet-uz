import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Vehicle } from './vehicle.entity';

/**
 * Mashinaga O'RNATILGAN GPS tracker — o'rnatish yozuvi.
 *
 * Tracker mashinaning maydoni emas: u buziladi, almashtiriladi, boshqa
 * mashinaga ko'chiriladi — va bu tarixda qolishi kerak. Ochiq qator
 * (`removed_at IS NULL`) — hozir o'rnatilgani; yopilganlari — tarix.
 * Mashina trackersiz ham to'liq ishlaydi (ochiq qator yo'q — oddiy holat).
 *
 * Bir mashinada bitta va bitta qurilma (`unique_id`) butun platformada
 * bitta OCHIQ qator — qisman unikal indekslar: bitta qurilmaning nuqtasi
 * ikki mashinaga (ikki korxonaga) tushmasin.
 */
@Entity('vehicle_trackers')
@Index('IDX_vehicle_trackers_vehicle', ['vehicleId', 'installedAt'])
@Index('UQ_vehicle_trackers_open_vehicle', ['vehicleId'], { unique: true, where: '"removed_at" IS NULL' })
@Index('UQ_vehicle_trackers_open_device', ['uniqueId'], { unique: true, where: '"removed_at" IS NULL' })
export class VehicleTracker {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ name: 'vehicle_id', type: 'uuid' })
  vehicleId: string;

  @ManyToOne(() => Vehicle, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'vehicle_id' })
  vehicle?: Vehicle;

  /** Qurilma yorlig'idagi «ID» (IMEI yoki ishlab chiqaruvchi ID'si). */
  @Column({ name: 'unique_id', type: 'varchar', length: 32 })
  uniqueId: string;

  /** Tracker ichidagi SIM raqami — sozlash SMS'i shu raqamga yuboriladi. */
  @Column({ name: 'sim_phone', type: 'varchar', length: 20, nullable: true })
  simPhone: string | null;

  @Column({ name: 'installed_at', type: 'timestamptz' })
  installedAt: Date;

  /** Bo'sh — hozir ham o'rnatilgan. */
  @Column({ name: 'removed_at', type: 'timestamptz', nullable: true })
  removedAt: Date | null;

  // ── Qurilma holati (Traccar xabarlaridan) ─────────────────────

  /** Qurilmadan oxirgi xabar (joy yoki hodisa) — «tirikmi?» savoli. */
  @Column({ name: 'last_message_at', type: 'timestamptz', nullable: true })
  lastMessageAt: Date | null;

  /** Traccar «oflayn» degan payt; qaytsa bo'shatiladi. */
  @Column({ name: 'offline_since', type: 'timestamptz', nullable: true })
  offlineSince: Date | null;

  /** Oxirgi «quvvat uzildi» signali — kimdir trackerni o'chirgan bo'lishi mumkin. */
  @Column({ name: 'power_cut_at', type: 'timestamptz', nullable: true })
  powerCutAt: Date | null;

  /** Zaxira batareya darajasi (%), qurilma bersa. */
  @Column({ name: 'battery_level', type: 'real', nullable: true })
  batteryLevel: number | null;

  @Column({ name: 'installed_by_id', type: 'uuid', nullable: true })
  installedById: string | null;

  @Column({ name: 'removed_by_id', type: 'uuid', nullable: true })
  removedById: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
