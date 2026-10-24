import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Vehicle } from './vehicle.entity';

/**
 * Tracker HODISASI — Traccar'ning hodisa yo'nalishidan (`event.forward`):
 * signallar (quvvat uzildi, SOS, tezlik oshdi, tebranish, batareya past)
 * va qurilma holati (oflayn / onlayn). Faqat qo'shiladi.
 *
 * O't oldirish yoqildi/o'chdi va harakat hodisalari ATAYLAB yozilmaydi:
 * ular nuqtalardan (ACC, tezlik) hisoblanadi, alohida yozish ikki manbani
 * bir-biriga moslashni talab qilardi va jurnal shovqinga to'lardi.
 * `(vehicle_id, kind, occurred_at)` unikal — Traccar qayta yuborsa takror yo'q.
 */
@Entity('vehicle_events')
@Index('UQ_vehicle_events', ['vehicleId', 'kind', 'occurredAt'], { unique: true })
@Index('IDX_vehicle_events_time', ['companyId', 'occurredAt'])
export class VehicleEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ name: 'vehicle_id', type: 'uuid' })
  vehicleId: string;

  @ManyToOne(() => Vehicle, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'vehicle_id' })
  vehicle?: Vehicle;

  /** `VehicleEventKind` (vehicle-tracking-rules.ts). */
  @Column({ type: 'varchar', length: 24 })
  kind: string;

  @Column({ name: 'occurred_at', type: 'timestamptz' })
  occurredAt: Date;

  @Column({ type: 'double precision', nullable: true })
  lat: number | null;

  @Column({ type: 'double precision', nullable: true })
  lng: number | null;

  /** m/s — tezlik oshganda kerak. */
  @Column({ type: 'real', nullable: true })
  speed: number | null;

  /** Hodisa izohi — hudud hodisasida hudud NOMI (o'sha paytdagi; keyin o'zgarsa ham tarix to'g'ri). */
  @Column({ type: 'varchar', length: 80, nullable: true })
  detail: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
