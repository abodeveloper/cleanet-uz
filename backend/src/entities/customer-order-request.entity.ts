import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { Customer } from './customer.entity';
import { Order } from './order.entity';
import { User } from './user.entity';

/**
 * Mijoz botdan yuborgan buyurtma SO'ROVI («Botdan so'rovlar» sahifasi).
 *
 * Qo'ng'iroqlar navbatidan (`customer_follow_ups`) ATAYLAB alohida: u yerda
 * operator O'ZI rejalashtirgan qayta qo'ng'iroqlar turadi, bu esa kiruvchi
 * buyurtma — boshqa savol («kim yangi buyurtma so'radi?»), boshqa amallar
 * (buyurtma ochish / rad etish) va tuzilgan ma'lumot (xizmatlar, manzil,
 * qulay vaqt). Avval ular bitta ro'yxatda aralashib, so'rov bitta uzun
 * izoh qatoriga sig'dirilgan edi — foydalanuvchi rad etgan.
 */
export const ORDER_REQUEST_STATUSES = [
  /** Yangi — operator hali ko'rmagan. */
  'pending',
  /** Mijozga buyurtma ochildi (`order_id`). */
  'converted',
  /** Operator rad etdi (sabab bilan). */
  'rejected',
  /** Mijozning o'zi botda bekor qildi. */
  'cancelled',
] as const;
export type OrderRequestStatus = (typeof ORDER_REQUEST_STATUSES)[number];

export type OrderRequestWhen = 'today' | 'tomorrow' | 'agree';

export type OrderRequestService = { id: string; name: string };

@Entity('customer_order_requests')
@Index(['companyId', 'status', 'createdAt'])
@Index(['companyId', 'customerId'])
export class CustomerOrderRequest extends BaseTenantEntity {
  @Column({ name: 'customer_id', type: 'uuid' })
  customerId: string;

  @ManyToOne(() => Customer, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'customer_id' })
  customer: Customer;

  /** Hozircha faqat `telegram`; kelajakda sayt formasi ham bo'lishi mumkin. */
  @Column({ type: 'varchar', length: 16, default: 'telegram' })
  source: string;

  @Column({ type: 'varchar', length: 16, default: 'pending' })
  status: OrderRequestStatus;

  /** Mijoz shu so'rov bilan bazaga YANGI yozildi (botdan birinchi marta). */
  @Column({ name: 'new_customer', type: 'boolean', default: false })
  newCustomer: boolean;

  /** Mijoz tanlagan bajarish turi (`workshop` | `on_site`); bilmasa null. */
  @Column({
    name: 'fulfillment_mode',
    type: 'varchar',
    length: 16,
    nullable: true,
  })
  fulfillmentMode: string | null;

  /** Tanlangan xizmatlar — nomi bilan muzlatiladi (xizmat keyin o'zgarishi mumkin). */
  @Column({ type: 'jsonb', default: () => "'[]'::jsonb" })
  services: OrderRequestService[];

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

  @Column({ name: 'address_text', type: 'text', nullable: true })
  addressText: string | null;

  @Column({
    name: 'preferred_when',
    type: 'varchar',
    length: 16,
    default: 'agree',
  })
  preferredWhen: OrderRequestWhen;

  @Column({ type: 'text', nullable: true })
  comment: string | null;

  @Column({ name: 'order_id', type: 'uuid', nullable: true })
  orderId: string | null;

  @ManyToOne(() => Order, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'order_id' })
  order: Order | null;

  @Column({ name: 'handled_by_id', type: 'uuid', nullable: true })
  handledById: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'handled_by_id' })
  handledBy: User | null;

  @Column({ name: 'handled_at', type: 'timestamptz', nullable: true })
  handledAt: Date | null;

  @Column({ name: 'reject_reason', type: 'text', nullable: true })
  rejectReason: string | null;
}
