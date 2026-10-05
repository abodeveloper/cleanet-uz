import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { OwnerMovementKind } from '../common/enums';
import { MoneyPlace } from './money-place.entity';
import { User } from './user.entity';

/**
 * Rahbar korxonadan pul oldi yoki korxonaga pul kiritdi.
 *
 * Ilgari buning uchun amal YO'Q edi: pul kassirdan «Rahbar kassasi»ga
 * kelib, o'sha yerda abadiy qolardi. Yagona yo'l «Chiqim» yozish edi —
 * u esa foydani noto'g'ri kamaytiradi. Bu yozuv xarajat EMAS: daftarda
 * pul joyi ↔ `owner_equity` (foyda-zarar jadvallariga tegmaydi).
 *
 * O'chirilmaydi — bekor qilinadi (`cancelled_at`): pul harakatining izi
 * qolishi kerak. Daftar qayta qurilganda bekor qilinmagan yozuvlar SHU
 * jadvaldan tiklanadi.
 */
@Entity('owner_movements')
@Index('IDX_owner_movements_company_date', ['companyId', 'occurredAt'])
export class OwnerMovement extends BaseTenantEntity {
  @Column({ type: 'enum', enum: OwnerMovementKind, enumName: 'owner_movement_kind_enum' })
  kind: OwnerMovementKind;

  /** Pul qayerdan olindi / qayerga kiritildi (kassa, karta yoki bank). */
  @Column({ name: 'place_id', type: 'uuid' })
  placeId: string;

  @ManyToOne(() => MoneyPlace, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'place_id' })
  place: MoneyPlace;

  @Column({ type: 'decimal', precision: 14, scale: 2 })
  amount: string;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ name: 'occurred_at', type: 'timestamptz' })
  occurredAt: Date;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User | null;

  @Column({ name: 'cancelled_at', type: 'timestamptz', nullable: true })
  cancelledAt: Date | null;

  @Column({ name: 'cancelled_by_id', type: 'uuid', nullable: true })
  cancelledById: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'cancelled_by_id' })
  cancelledBy: User | null;

  @Column({ name: 'cancel_reason', type: 'text', nullable: true })
  cancelReason: string | null;
}
