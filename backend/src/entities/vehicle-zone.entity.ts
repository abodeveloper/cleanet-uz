import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Hudud (geozona) — doira. Mashina kirsa / chiqsa kun xronologiyasiga
 * hodisa yoziladi; «Baza» hududlari kechqurungi «sexga qaytmadi»
 * tekshiruvida ishlatiladi.
 *
 * `kind = 'workshop'` — «Sex» hududi: korxonada BITTA, o'zi yaratiladi va
 * markazi korxonaning sex nuqtasidan (`attendance_rules.location`) O'QILADI
 * — bu yerda `lat/lng` bo'sh. Sex nuqtasi o'zgarsa hudud ham siljiydi;
 * ikkinchi nusxa joy ajralib ketmasin.
 */
@Entity('vehicle_zones')
@Index('IDX_vehicle_zones_company', ['companyId'])
@Index('UQ_vehicle_zones_workshop', ['companyId'], {
  unique: true,
  where: `"kind" = 'workshop'`,
})
export class VehicleZone {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ type: 'varchar', length: 60 })
  name: string;

  /** `workshop` | `custom` (`ZoneKind`). */
  @Column({ type: 'varchar', length: 12, default: 'custom' })
  kind: string;

  @Column({ type: 'double precision', nullable: true })
  lat: number | null;

  @Column({ type: 'double precision', nullable: true })
  lng: number | null;

  @Column({ name: 'radius_m', type: 'int' })
  radiusM: number;

  /** Baza — mashina kechqurun shu yerda turishi kerak (sex, garaj). */
  @Column({ name: 'is_base', type: 'boolean', default: false })
  isBase: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
