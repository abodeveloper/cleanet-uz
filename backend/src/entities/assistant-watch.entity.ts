import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { Order } from './order.entity';

/**
 * AI yordamchi orqali so'ralgan buyurtma KUZATUVI — «#151 yana 30 daqiqa
 * shu holatda tursa xabar ber» yoki «holati o'zgarsa xabar ber».
 *
 * Xabar FAQAT so'ragan odamga (`user_id`). Ochiq kuzatuv — `resolved_at`
 * bo'sh; bir odamda bitta buyurtmaga bittasi (yangisi eskisini yopadi).
 */
export type AssistantWatchKind = 'stays' | 'changes' | 'reaches';
export type AssistantWatchOutcome =
  'fired' | 'passed' | 'replaced' | 'expired' | 'cancelled';

@Entity('assistant_watches')
@Index('IDX_assistant_watches_open', ['resolvedAt', 'dueAt'])
export class AssistantWatch extends BaseTenantEntity {
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ name: 'order_id', type: 'uuid' })
  orderId: string;

  @ManyToOne(() => Order, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_id' })
  order?: Order;

  @Column({ type: 'varchar', length: 16 })
  kind: AssistantWatchKind;

  /** Kuzatuv boshlangandagi buyurtma holati — shu bilan solishtiriladi. */
  @Column({ name: 'status_snapshot', type: 'varchar', length: 32 })
  statusSnapshot: string;

  /** `reaches`: kutilayotgan bosqich (`REACH_STATUSES` kaliti). */
  @Column({
    name: 'target_status',
    type: 'varchar',
    length: 32,
    nullable: true,
  })
  targetStatus: string | null;

  /** `stays`: shu vaqtda tekshiriladi; `changes`: kuzatuv tugash muddati. */
  @Column({ name: 'due_at', type: 'timestamptz' })
  dueAt: Date;

  @Column({ name: 'resolved_at', type: 'timestamptz', nullable: true })
  resolvedAt: Date | null;

  @Column({ type: 'varchar', length: 16, nullable: true })
  outcome: AssistantWatchOutcome | null;
}
