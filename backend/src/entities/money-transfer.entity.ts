import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { MoneyTransferStatus } from '../common/enums';
import { MoneyPlace } from './money-place.entity';
import { User } from './user.entity';

/**
 * Pul joylari orasidagi o'tkazma — IKKI TOMONLAMA (haydovchi topshirishi
 * bilan bir xil mantiq): beruvchi «topshirdim» deydi, oluvchi «qabul
 * qildim» deb tasdiqlaydi. Tasdiqlanmaguncha pul beruvchining kassasida
 * turadi va daftarga hech narsa yozilmaydi — yozuv faqat tasdiqda
 * (`ref_type = money_transfer`).
 *
 * Daftar qayta qurilganda (`rebuild`) tasdiqlangan o'tkazmalar SHU
 * jadvaldan tiklanadi.
 */
@Entity('money_transfers')
@Index('IDX_money_transfers_company_status', ['companyId', 'status', 'createdAt'])
@Index('UQ_money_transfers_request', ['companyId', 'clientRequestId'], {
  unique: true,
  where: '"client_request_id" IS NOT NULL',
})
export class MoneyTransfer extends BaseTenantEntity {
  @Column({ name: 'from_place_id', type: 'uuid' })
  fromPlaceId: string;

  @ManyToOne(() => MoneyPlace, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'from_place_id' })
  fromPlace: MoneyPlace;

  @Column({ name: 'to_place_id', type: 'uuid' })
  toPlaceId: string;

  @ManyToOne(() => MoneyPlace, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'to_place_id' })
  toPlace: MoneyPlace;

  @Column({ type: 'decimal', precision: 14, scale: 2 })
  amount: string;

  @Column({
    type: 'enum',
    enum: MoneyTransferStatus,
    enumName: 'money_transfer_status_enum',
    default: MoneyTransferStatus.PENDING,
  })
  status: MoneyTransferStatus;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User | null;

  /** Tasdiqlagan yoki rad etgan (oluvchi tomon). */
  @Column({ name: 'resolved_by_id', type: 'uuid', nullable: true })
  resolvedById: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'resolved_by_id' })
  resolvedBy: User | null;

  @Column({ name: 'resolved_at', type: 'timestamptz', nullable: true })
  resolvedAt: Date | null;

  /**
   * Mijoz kaliti (oyna ochilganda yaratiladi): qayta yuborilgan so'rov
   * ikkinchi o'tkazma yaratmaydi.
   */
  @Column({ name: 'client_request_id', type: 'uuid', nullable: true })
  clientRequestId: string | null;

  /** Rad etish yoki bekor qilish sababi. */
  @Column({ name: 'resolve_note', type: 'text', nullable: true })
  resolveNote: string | null;
}
