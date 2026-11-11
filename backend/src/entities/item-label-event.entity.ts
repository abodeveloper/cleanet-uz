import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Company } from './company.entity';
import { OrderItem } from './order-item.entity';

/**
 * Yorliq izi: kim chop etdi, kim qayta berdi, kim skanerladi yoki qo'lda
 * yozdi, kim xato kod kiritdi. Skanerlash ko'p bo'ladi, shuning uchun buyurtma
 * jurnaliga emas, alohida jadvalga. Rahbar kim tez-tez qo'lda yozayotganini
 * shu yerdan ko'radi. Xato kodda buyum noma'lum (`order_item_id` bo'sh).
 */
@Entity('item_label_events')
@Index('IDX_item_label_events_item', ['orderItemId'])
@Index('IDX_item_label_events_failed', ['companyId', 'userId', 'createdAt'])
export class ItemLabelEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @ManyToOne(() => Company, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'company_id' })
  company: Company;

  @Column({ name: 'order_item_id', type: 'uuid', nullable: true })
  orderItemId: string | null;

  @ManyToOne(() => OrderItem, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'order_item_id' })
  orderItem: OrderItem | null;

  /** `printed` | `final` | `reissued` | `scanned` | `skipped` | `failed` | `mismatch` (qabulda «Mos emas») */
  @Column({ length: 12 })
  kind: string;

  /** `scan` | `manual` — qo'lda yozilgani alohida ko'rinsin. */
  @Column({ type: 'varchar', length: 8, nullable: true })
  method: string | null;

  /** `pickup` | `intake` | `lookup` */
  @Column({ type: 'varchar', length: 12, nullable: true })
  stage: string | null;

  @Column({ type: 'text', nullable: true })
  reason: string | null;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
