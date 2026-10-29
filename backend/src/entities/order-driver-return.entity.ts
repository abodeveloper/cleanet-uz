import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * Haydovchi buyurtmani QAYTARDI (`DRIVER_RETURN_REASONS` sababi bilan).
 * Ikki vazifa: tizim shu buyurtmani unga qayta bermaydi va rahbar har
 * haydovchi qanchasini qaytarganini ko'radi (jarima yoki to'siq emas).
 */
@Entity('order_driver_returns')
@Index('IDX_order_driver_returns_driver', ['companyId', 'driverId', 'createdAt'])
@Index('IDX_order_driver_returns_order', ['orderId', 'leg'])
export class OrderDriverReturn {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ name: 'order_id', type: 'uuid' })
  orderId: string;

  /** `pickup` | `delivery`. */
  @Column({ type: 'varchar', length: 8 })
  leg: string;

  @Column({ name: 'driver_id', type: 'uuid' })
  driverId: string;

  /** Qaytarilgan paytdagi manba (`auto` | `claim`). */
  @Column({ type: 'varchar', length: 8, nullable: true })
  source: string | null;

  @Column({ type: 'varchar', length: 16, nullable: true })
  reason: string | null;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
