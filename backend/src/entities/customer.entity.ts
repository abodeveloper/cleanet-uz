import { Column, Entity, Index, OneToMany } from 'typeorm';
import { CustomerSegment, CustomerSource } from '../common/enums';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { Order } from './order.entity';

@Entity('customers')
@Index(['companyId', 'phoneNumber'], { unique: true })
export class Customer extends BaseTenantEntity {
  @Column({ name: 'full_name', length: 255 })
  fullName: string;

  @Column({ name: 'phone_number', length: 20 })
  phoneNumber: string;

  @Column({
    name: 'phone_number2',
    type: 'varchar',
    length: 20,
    nullable: true,
  })
  phoneNumber2: string | null;

  @Column({ type: 'text', nullable: true })
  address: string | null;

  @Column({
    type: 'enum',
    enum: CustomerSegment,
    default: CustomerSegment.NARX,
  })
  segment: CustomerSegment;

  @Column({
    type: 'enum',
    enum: CustomerSource,
    default: CustomerSource.MANUAL,
  })
  source: CustomerSource;

  @Column({ name: 'source_note', type: 'varchar', length: 255, nullable: true })
  sourceNote: string | null;

  @Column({
    name: 'location_lat',
    type: 'decimal',
    precision: 10,
    scale: 7,
    nullable: true,
  })
  locationLat: string | null;

  @Column({
    name: 'location_lng',
    type: 'decimal',
    precision: 10,
    scale: 7,
    nullable: true,
  })
  locationLng: string | null;

  @Column({
    name: 'debt_balance',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
  })
  debtBalance: string;

  /** Mijoz qarzni qaytarishga va'da qilgan sana (ixtiyoriy). */
  @Column({ name: 'debt_due_at', type: 'timestamptz', nullable: true })
  debtDueAt: Date | null;

  @OneToMany(() => Order, (order) => order.customer)
  orders: Order[];
}
