import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/** `left` — oluvchi keldi, lekin bu buyurtma sig'madi. */
export type CargoHandoffStatus = 'pending' | 'taken' | 'left' | 'cancelled';

/**
 * MASHINADAGI buyurtma boshqa haydovchiga o'tadi: ofis tanlaydi, oluvchi
 * yoniga borib «Oldim» deydi. Shungacha buyurtma eski haydovchida qoladi —
 * gilam jismonan uning mashinasida. `order_transfer_requests` dan alohida:
 * u hali olinmagan buyurtma uchun taklif va 15 daqiqada eskiradi.
 */
@Entity('cargo_handoffs')
@Index('UQ_cargo_handoffs_open', ['orderId', 'leg'], {
  unique: true,
  where: `"status" = 'pending'`,
})
@Index('IDX_cargo_handoffs_company', ['companyId', 'status'])
@Index('IDX_cargo_handoffs_fault', ['faultId'])
export class CargoHandoff {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ name: 'fault_id', type: 'uuid' })
  faultId: string;

  @Column({ name: 'order_id', type: 'uuid' })
  orderId: string;

  @Column({ type: 'varchar', length: 8 })
  leg: 'pickup' | 'delivery';

  @Column({ name: 'from_driver_id', type: 'uuid' })
  fromDriverId: string;

  @Column({ name: 'to_driver_id', type: 'uuid' })
  toDriverId: string;

  @Column({ name: 'created_by_id', type: 'uuid' })
  createdById: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  /** Oluvchi yo'lga chiqdi. */
  @Column({ name: 'started_at', type: 'timestamptz', nullable: true })
  startedAt: Date | null;

  @Column({ type: 'varchar', length: 10, default: 'pending' })
  status: CargoHandoffStatus;

  @Column({ name: 'decided_at', type: 'timestamptz', nullable: true })
  decidedAt: Date | null;
}
