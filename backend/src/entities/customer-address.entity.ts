import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { Customer } from './customer.entity';

/** Manzil nomi turi: uy, ishxona yoki mijoz o'zi yozgan nom. */
export type CustomerAddressLabel = 'home' | 'work' | 'other';

/**
 * Mijozning manzillari — xodim (mijoz sahifasi) ham, mijoz (Kabinet, bot) ham
 * ko'radigan va o'zgartiradigan BITTA ro'yxat (egasi, 2026-12-25). Asosiysi
 * mijoz kartasida ham turadi (`customers.address` va nuqta) — haydovchi va
 * marshrut o'shandan o'qiydi; ikkalasini `CustomerAddressesService` birga yozadi.
 */
@Entity('customer_addresses')
@Index('IDX_customer_addresses_customer', ['companyId', 'customerId'])
export class CustomerAddress extends BaseTenantEntity {
  @Column({ name: 'customer_id', type: 'uuid' })
  customerId: string;

  @ManyToOne(() => Customer, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'customer_id',
    foreignKeyConstraintName: 'FK_customer_addresses_customer',
  })
  customer?: Customer;

  @Column({ type: 'varchar', length: 8 })
  label: CustomerAddressLabel;

  /** «Boshqa» bo'lsa — mijoz yozgan nom («Onamnikida»). */
  @Column({ type: 'varchar', length: 40, nullable: true })
  name: string | null;

  /** Xaritadagi nuqtaning manzili («Uzar ko‘chasi, 62, Chilonzor»). */
  @Column({ type: 'varchar', length: 300 })
  address: string;

  /** Nuqta — ixtiyoriy: xodim telefonda faqat matnni yozishi mumkin. */
  @Column({ type: 'numeric', precision: 10, scale: 7, nullable: true })
  lat: string | null;

  @Column({ type: 'numeric', precision: 10, scale: 7, nullable: true })
  lng: string | null;

  /** Nuqta manbasi (`pin-source.util.ts`); `null` — mijozning o'zi belgilagan. */
  @Column({ name: 'pin_source', type: 'varchar', length: 16, nullable: true })
  pinSource: string | null;

  @Column({ type: 'varchar', length: 10, nullable: true })
  entrance: string | null;

  @Column({ type: 'varchar', length: 10, nullable: true })
  floor: string | null;

  @Column({ type: 'varchar', length: 10, nullable: true })
  apartment: string | null;

  @Column({ type: 'varchar', length: 150, nullable: true })
  landmark: string | null;

  @Column({ name: 'has_lift', type: 'boolean', nullable: true })
  hasLift: boolean | null;
}
