import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Customer } from './customer.entity';
import { User } from './user.entity';

export enum CustomerLocationSource {
  ERP = 'erp',
  TELEGRAM_STAFF = 'telegram_staff',
  TELEGRAM_CUSTOMER = 'telegram_customer',
}

@Entity('customer_location_updates')
@Index(['companyId', 'customerId', 'createdAt'])
export class CustomerLocationUpdate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ name: 'customer_id', type: 'uuid' })
  customerId: string;

  @ManyToOne(() => Customer, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'customer_id' })
  customer: Customer;

  @Column({
    name: 'location_lat',
    type: 'decimal',
    precision: 10,
    scale: 7,
  })
  locationLat: string;

  @Column({
    name: 'location_lng',
    type: 'decimal',
    precision: 10,
    scale: 7,
  })
  locationLng: string;

  @Column({
    type: 'enum',
    enum: CustomerLocationSource,
    enumName: 'customer_location_updates_source_enum',
  })
  source: CustomerLocationSource;

  @Column({ name: 'actor_user_id', type: 'uuid', nullable: true })
  actorUserId: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'actor_user_id' })
  actorUser: User | null;
}
