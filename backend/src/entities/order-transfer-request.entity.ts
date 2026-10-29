import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

export const ORDER_TRANSFER_STATUSES = [
  'pending',
  'accepted',
  'rejected',
  'expired',
  'cancelled',
] as const;
export type OrderTransferStatus = (typeof ORDER_TRANSFER_STATUSES)[number];

/**
 * Haydovchidan haydovchiga BERISH so'rovi. Oluvchi «Qabul qildim»
 * demaguncha buyurtma BERUVCHIDA qoladi — mas'uliyat o'tmaydi (pul
 * topshirish va mashina almashinuvi bilan bir xil naqsh). Buyurtmaga
 * bitta ochiq so'rov (qisman unikal indeks).
 */
@Entity('order_transfer_requests')
@Index('UQ_order_transfer_requests_open', ['orderId', 'leg'], {
  unique: true,
  where: `"status" = 'pending'`,
})
@Index('IDX_order_transfer_requests_to', ['companyId', 'toDriverId', 'status'])
export class OrderTransferRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ name: 'order_id', type: 'uuid' })
  orderId: string;

  @Column({ type: 'varchar', length: 8 })
  leg: string;

  @Column({ name: 'from_driver_id', type: 'uuid' })
  fromDriverId: string;

  @Column({ name: 'to_driver_id', type: 'uuid' })
  toDriverId: string;

  @Column({ type: 'varchar', length: 12, default: 'pending' })
  status: OrderTransferStatus;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt: Date;

  @Column({ name: 'decided_at', type: 'timestamptz', nullable: true })
  decidedAt: Date | null;
}
