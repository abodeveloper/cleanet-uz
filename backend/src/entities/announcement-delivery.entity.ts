import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

export type AnnouncementDeliveryStatus = 'pending' | 'sent' | 'blocked' | 'failed' | 'skipped';

/**
 * E'lonning botdagi yetkazilishi — bitta chat, bitta qator. Yuborish
 * boshlanganda auditoriya surati shu jadvalga yoziladi, keyin navbat
 * sekin (Telegram tezlik chegarasi) yuboradi. Mijoz «Bunday xabarlar
 * kerak emas» desa `opted_out_at` — qaysi e'londan voz kechgani.
 */
@Entity('announcement_deliveries')
@Index('UQ_announcement_deliveries_chat', ['announcementId', 'chatId'], { unique: true })
@Index('IDX_announcement_deliveries_pending', ['announcementId', 'status'])
export class AnnouncementDelivery {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'announcement_id', type: 'uuid' })
  announcementId: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ name: 'customer_id', type: 'uuid', nullable: true })
  customerId: string | null;

  @Column({ name: 'chat_id', type: 'varchar', length: 64 })
  chatId: string;

  @Column({ type: 'varchar', length: 16, default: 'pending' })
  status: AnnouncementDeliveryStatus;

  @Column({ type: 'int', default: 0 })
  attempts: number;

  @Column({ name: 'claimed_at', type: 'timestamptz', nullable: true })
  claimedAt: Date | null;

  @Column({ name: 'sent_at', type: 'timestamptz', nullable: true })
  sentAt: Date | null;

  @Column({ name: 'opted_out_at', type: 'timestamptz', nullable: true })
  optedOutAt: Date | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  error: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
