import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { Customer } from './customer.entity';
import { Order } from './order.entity';
import { User } from './user.entity';

/** Shikoyatni qanday hal qilindi. */
export const COMPLAINT_RESOLUTIONS = [
  'rewash',
  'discount',
  'apology',
  'unfounded',
] as const;
export type ComplaintResolution = (typeof COMPLAINT_RESOLUTIONS)[number];

/** Shikoyat tarixi — kim, qachon, nima (bot bahosi, qo'ng'iroq, olish, yopish). */
export interface ComplaintLogEntry {
  at: string;
  kind: 'bot' | 'call' | 'handover' | 'manual' | 'items' | 'assigned' | 'resolved' | 'reopened' | 'note';
  byId: string | null;
  byName: string | null;
  text?: string | null;
  rating?: number | null;
}

/**
 * Sifat SHIKOYATI — holat emas, ISH (yo'qotish ishlari naqshi, 2026-11-21,
 * rahbar bilan kelishilgan). Bitta buyurtmaga bitta ochiq shikoyat:
 * botdagi past baho (1–3 ⭐) ham, sifat qo'ng'irog'idagi «norozi» ham
 * SHU shikoyatga qo'shiladi — ikkinchi xabar emas. Mas'ul oladi va yechim
 * bilan yopadi (qayta yuvish, chegirma, uzr, asossiz).
 */
@Entity('quality_complaints')
@Index('UQ_quality_complaints_open_order', ['orderId'], {
  unique: true,
  where: `"status" = 'open'`,
})
@Index('IDX_quality_complaints_company_status', ['companyId', 'status'])
export class QualityComplaint extends BaseTenantEntity {
  @Column({ name: 'order_id', type: 'uuid' })
  orderId: string;

  @ManyToOne(() => Order, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_id' })
  order: Order;

  @Column({ name: 'customer_id', type: 'uuid', nullable: true })
  customerId: string | null;

  @ManyToOne(() => Customer, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'customer_id' })
  customer: Customer | null;

  @Column({ type: 'varchar', length: 16, default: 'open' })
  status: 'open' | 'resolved';

  /** Sabab — botdagi tugmalar bilan bitta ro'yxat (`RATING_REASONS`). */
  @Column({ type: 'varchar', length: 32, nullable: true })
  reason: string | null;

  @Column({ name: 'bot_rating', type: 'int', nullable: true })
  botRating: number | null;

  @Column({ name: 'from_bot', type: 'boolean', default: false })
  fromBot: boolean;

  @Column({ name: 'from_call', type: 'boolean', default: false })
  fromCall: boolean;

  /** Topshirishda (haydovchi / sex / usta) yoki operator qo'lda ochgan. */
  @Column({ name: 'from_staff', type: 'boolean', default: false })
  fromStaff: boolean;

  /**
   * Muammoli buyumlar (`order_items.id`). Bo'sh — butun buyurtma. Xodim
   * kesimi shu buyumlarning ijrochilariga, ulushiga qarab yoziladi.
   */
  @Column({ name: 'item_ids', type: 'jsonb', default: () => "'[]'::jsonb" })
  itemIds: string[];

  /**
   * Topshirishda xodim «Hammasi joyida» degan, mijoz keyin norozi bo'lgan —
   * nazorat belgisi (yashirilgan e'tiroz bo'lishi mumkin).
   */
  @Column({ name: 'handover_said_ok', type: 'boolean', default: false })
  handoverSaidOk: boolean;

  @Column({ type: 'jsonb', default: () => "'[]'::jsonb" })
  log: ComplaintLogEntry[];

  @Column({ name: 'owner_id', type: 'uuid', nullable: true })
  ownerId: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'owner_id' })
  owner: User | null;

  @Column({ name: 'owner_at', type: 'timestamptz', nullable: true })
  ownerAt: Date | null;

  @Column({ type: 'varchar', length: 16, nullable: true })
  resolution: ComplaintResolution | null;

  @Column({ name: 'resolution_note', type: 'text', nullable: true })
  resolutionNote: string | null;

  @Column({ name: 'resolved_by_id', type: 'uuid', nullable: true })
  resolvedById: string | null;

  @Column({ name: 'resolved_at', type: 'timestamptz', nullable: true })
  resolvedAt: Date | null;

  /** 24 soat ochiq turgani haqida eslatma yuborilgan payt (bir marta). */
  @Column({ name: 'reminded_at', type: 'timestamptz', nullable: true })
  remindedAt: Date | null;
}
