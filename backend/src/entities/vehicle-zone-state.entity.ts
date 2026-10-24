import { Column, Entity, PrimaryColumn } from 'typeorm';

/**
 * Mashina × hudud — hozir ichidami (`zoneStep` holati). Faqat oxirgi
 * holat; tarix `vehicle_events` dagi `zoneEnter` / `zoneExit` da.
 * `fix_at` — shu holat qaysi nuqtadan: kechikib kelgan eski nuqta holatni
 * orqaga qaytarmaydi.
 */
@Entity('vehicle_zone_states')
export class VehicleZoneState {
  @PrimaryColumn({ name: 'vehicle_id', type: 'uuid' })
  vehicleId: string;

  @PrimaryColumn({ name: 'zone_id', type: 'uuid' })
  zoneId: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ type: 'boolean', nullable: true })
  inside: boolean | null;

  @Column({ type: 'smallint', default: 0 })
  pending: number;

  @Column({ name: 'fix_at', type: 'timestamptz' })
  fixAt: Date;
}
