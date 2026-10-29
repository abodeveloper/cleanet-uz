import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/** Dispetcher qarori: boshqaga berildi / rad etildi / so'rov eskirdi. */
export const RETURN_REQUEST_RESOLUTIONS = ['reassigned', 'rejected', 'stale'] as const;
export type ReturnRequestResolution = (typeof RETURN_REQUEST_RESOLUTIONS)[number];

/**
 * Haydovchi DISPETCHER BERGAN buyurtmani qaytarmoqchi — o'zi qaytara
 * olmaydi, so'raydi. Ilgari so'rov faqat bildirishnoma bo'lib ketardi:
 * xabar o'tib ketsa dispetcher uni hech qayerda topolmasdi. Endi ochiq
 * so'rov logistika taxtasining «Muammolar» ida qaror kutadi.
 *
 * `order_driver_returns` dan ATAYLAB alohida: u yerdagi har qator «tizim
 * bu buyurtmani unga qayta bermasin» degani, so'rov esa hali qaytarilmagan.
 */
@Entity('order_return_requests')
@Index('IDX_order_return_requests_open', ['companyId', 'resolvedAt'])
export class OrderReturnRequest {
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

  @Column({ type: 'varchar', length: 16, nullable: true })
  reason: string | null;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'resolved_at', type: 'timestamptz', nullable: true })
  resolvedAt: Date | null;

  @Column({ name: 'resolved_by_id', type: 'uuid', nullable: true })
  resolvedById: string | null;

  @Column({ type: 'varchar', length: 16, nullable: true })
  resolution: ReturnRequestResolution | null;

  /** Rad etish izohi — haydovchiga boradi. */
  @Column({ name: 'resolution_note', type: 'text', nullable: true })
  resolutionNote: string | null;
}
