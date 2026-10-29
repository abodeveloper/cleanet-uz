import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * Safar ichidagi TO'XTASH — yoqilg'i, tushlik, ta'mir … Sabab va taxminiy
 * davomiylik haydovchidan: reys vaqtlari shuncha suriladi, dispetcher sababni
 * ko'radi va shu payt «mijozga yetib bormadi» signali chiqmaydi. Faqat
 * qo'shiladi (tarix), ochiq to'xtash — `ended_at IS NULL`, safarda bitta.
 */
@Entity('driver_trip_pauses')
@Index('IDX_driver_trip_pauses_trip', ['tripId'])
export class DriverTripPause {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ name: 'trip_id', type: 'uuid' })
  tripId: string;

  @Column({ name: 'driver_id', type: 'uuid' })
  driverId: string;

  /** `fuel` | `lunch` | `repair` | `other` */
  @Column({ type: 'varchar', length: 12 })
  reason: string;

  @Column({ name: 'planned_minutes', type: 'int' })
  plannedMinutes: number;

  @Column({ name: 'started_at', type: 'timestamptz' })
  startedAt: Date;

  @Column({ name: 'ended_at', type: 'timestamptz', nullable: true })
  endedAt: Date | null;
}
