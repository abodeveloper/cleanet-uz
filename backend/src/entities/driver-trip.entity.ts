import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Haydovchi SAFARI — sexdan chiqib, qaytib kelguncha. Ilgari tizimda
 * «reys» tushunchasi yo'q edi: mashina to'lib sexga qaytsa yoki haydovchi
 * yoqilg'iga ketsa, qolgan mijozlar vaqti hamon «hozirdan ketma-ket»
 * hisoblanar, dispetcherga esa soxta «yetib bormadi» signali chiqardi.
 *
 * O'ZI boshlanadi (foydalanuvchi bilan kelishilgan): sexdan keyingi birinchi
 * «Yo'ldaman» / «Yetkazishni boshlash». Tugaydi — sexda topshirilganda
 * (mashinada hech narsa qolmasa) yoki biznes kuni o'tgach (o'qishda
 * eskirgan safar ochiq sanalmaydi). Haydovchida bitta ochiq safar.
 */
@Entity('driver_trips')
@Index('IDX_driver_trips_open', ['companyId', 'driverId'], {
  unique: true,
  where: '"ended_at" IS NULL',
})
export class DriverTrip {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ name: 'driver_id', type: 'uuid' })
  driverId: string;

  @Column({ name: 'started_at', type: 'timestamptz' })
  startedAt: Date;

  /** «Sexga qaytyapman» / «Mashina to'ldi» — qolganlari keyingi safarga. */
  @Column({ name: 'returning_at', type: 'timestamptz', nullable: true })
  returningAt: Date | null;

  /** Nega qaytyapti (`TRIP_RETURN_REASONS`) — dispetcher «nega?» deb so'ramasin. */
  @Column({ name: 'return_reason', type: 'varchar', length: 16, nullable: true })
  returnReason: string | null;

  @Column({ name: 'ended_at', type: 'timestamptz', nullable: true })
  endedAt: Date | null;

  /** `handover` — sexda topshirildi, `manual` — haydovchi yopdi. */
  @Column({ name: 'end_reason', type: 'varchar', length: 16, nullable: true })
  endReason: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
