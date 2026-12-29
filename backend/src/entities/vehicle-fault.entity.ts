import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * `stuck` — yura olmaydi, `unsafe` — yuradi, lekin xavfli (qaror kutadi),
 * `minor` — ish davom etadi. «O'zim tuzataman» bu yerda YO'Q: u to'xtash
 * (`driver_trip_pauses.reason = 'repair'`).
 */
export const VEHICLE_FAULT_KINDS = ['stuck', 'unsafe', 'minor'] as const;
export type VehicleFaultKind = (typeof VEHICLE_FAULT_KINDS)[number];

/** `stop` — yurmasin, `return` — sekin tsexga qaytsin. */
export const VEHICLE_FAULT_DECISIONS = ['stop', 'return'] as const;
export type VehicleFaultDecision = (typeof VEHICLE_FAULT_DECISIONS)[number];

/**
 * Haydovchi aytgan NOSOZLIK. Uch narsa alohida yopiladi, chunki bir vaqtda
 * tugamaydi: mashina tuzaldi (`fixed_at`), haydovchi boshqa mashinaga o'tdi
 * (`driver_freed_at`), ofis buyurtmalarni hal qildi (`desk_closed_at`).
 */
@Entity('vehicle_faults')
@Index('IDX_vehicle_faults_company_open', ['companyId'], {
  where: `"fixed_at" IS NULL`,
})
@Index('IDX_vehicle_faults_vehicle', ['vehicleId'])
export class VehicleFault {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  /** Bo'sh — haydovchi o'z mashinasida («Mashinasiz»). */
  @Column({ name: 'vehicle_id', type: 'uuid', nullable: true })
  vehicleId: string | null;

  @Column({ name: 'driver_id', type: 'uuid' })
  driverId: string;

  @Column({ type: 'varchar', length: 8 })
  kind: VehicleFaultKind;

  @Column({ type: 'varchar', length: 300, nullable: true })
  note: string | null;

  /** Aytilgan paytdagi joy — gilamni oladigan haydovchi shu yerga boradi. */
  @Column({ type: 'double precision', nullable: true })
  lat: number | null;

  @Column({ type: 'double precision', nullable: true })
  lng: number | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  /** Mashina to'xtagan payt; xavfli nosozlikda — «Yurmasin» deyilgan payt. */
  @Column({ name: 'stuck_at', type: 'timestamptz', nullable: true })
  stuckAt: Date | null;

  @Column({ type: 'varchar', length: 8, nullable: true })
  decision: VehicleFaultDecision | null;

  @Column({ name: 'decided_by_id', type: 'uuid', nullable: true })
  decidedById: string | null;

  @Column({ name: 'decided_at', type: 'timestamptz', nullable: true })
  decidedAt: Date | null;

  @Column({ name: 'desk_closed_at', type: 'timestamptz', nullable: true })
  deskClosedAt: Date | null;

  @Column({ name: 'driver_freed_at', type: 'timestamptz', nullable: true })
  driverFreedAt: Date | null;

  @Column({ name: 'fixed_at', type: 'timestamptz', nullable: true })
  fixedAt: Date | null;

  @Column({ name: 'fixed_by_id', type: 'uuid', nullable: true })
  fixedById: string | null;
}
