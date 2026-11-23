import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { Customer } from './customer.entity';
import { User } from './user.entity';

/**
 * «Oila a'zosi» — boshqa odam mijoz kartasini Kabinetdan kuzatadi.
 *
 * Bog'lanish RAQAM bo'yicha (`member_phone`): kuzatuvchi — shu korxonada
 * ASOSIY raqami shu bo'lgan va Telegram'i ulangan mijoz kartasi. Ya'ni u
 * botga hali kirmagan bo'lsa ham qo'shiladi va raqamini ulashi bilan karta
 * o'zi paydo bo'ladi. Raqam — Telegram tasdiqlagan kimlik, shuning uchun
 * kuzatuvchini boshqa odam o'ylab topa olmaydi.
 *
 * Hozir qo'shadi faqat xodim (operator, menejer, rahbar). SMS ulanganda
 * mijozning o'zi kod bilan qo'shadi — xuddi shu jadvalga (`added_by_kind`).
 * O'chirilmaydi: `removed_at` + sabab (iz qoladi).
 */
@Entity('customer_family_links')
@Index(
  'UQ_customer_family_links_active',
  ['companyId', 'customerId', 'memberPhone'],
  {
    unique: true,
    where: '"removed_at" IS NULL',
  },
)
@Index('IDX_customer_family_links_member', ['companyId', 'memberPhone'])
export class CustomerFamilyLink extends BaseTenantEntity {
  /** Kuzatiladigan karta (egasi). */
  @Column({ name: 'customer_id', type: 'uuid' })
  customerId: string;

  @ManyToOne(() => Customer, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'customer_id',
    foreignKeyConstraintName: 'FK_customer_family_links_customer',
  })
  customer?: Customer;

  /** Kuzatuvchining raqami — `+998XXXXXXXXX`. */
  @Column({ name: 'member_phone', length: 20 })
  memberPhone: string;

  /** Xodim yozgan izoh («o'g'li», «qizi») — ixtiyoriy. */
  @Column({ name: 'note', type: 'varchar', length: 60, nullable: true })
  note: string | null;

  /** Shu karta xabarlari kuzatuvchiga botda kelmaydi (Kabinetda ko'rinadi). */
  @Column({ name: 'muted', type: 'boolean', default: false })
  muted: boolean;

  /** `staff` — xodim qo'shdi; `customer` — keyin SMS kod bilan mijozning o'zi. */
  @Column({
    name: 'added_by_kind',
    type: 'varchar',
    length: 12,
    default: 'staff',
  })
  addedByKind: 'staff' | 'customer';

  @Column({ name: 'added_by_id', type: 'uuid', nullable: true })
  addedById: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({
    name: 'added_by_id',
    foreignKeyConstraintName: 'FK_customer_family_links_added_by',
  })
  addedBy?: User | null;

  @Column({ name: 'removed_at', type: 'timestamptz', nullable: true })
  removedAt: Date | null;

  /** `staff` — xodim olib tashladi; `owner` — karta egasi; `member` — o'zi to'xtatdi. */
  @Column({
    name: 'removed_by_kind',
    type: 'varchar',
    length: 12,
    nullable: true,
  })
  removedByKind: 'staff' | 'owner' | 'member' | null;
}
