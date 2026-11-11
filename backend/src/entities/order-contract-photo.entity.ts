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
import { Order } from './order.entity';
import { User } from './user.entity';

/**
 * Haydovchi mijoz uyida imzolatgan shartnomaning RASMI. Imzo va mijoz
 * ma'lumoti — shaxsiy hujjat, shuning uchun `/uploads` ga (ochiq) EMAS, bazaga
 * yoziladi va faqat token bilan beriladi. Bir buyurtmada bir nechta varaq.
 */
@Entity('order_contract_photos')
@Index('IDX_order_contract_photos_order', ['orderId'])
export class OrderContractPhoto {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @ManyToOne(() => Company, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'company_id' })
  company: Company;

  @Column({ name: 'order_id', type: 'uuid' })
  orderId: string;

  @ManyToOne(() => Order, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_id' })
  order: Order;

  /** Kichraytirilgan JPEG, EXIF'siz (telefon suratidagi joy mijoz uyini ko'rsatardi). */
  @Column({ type: 'bytea', select: false })
  photo: Buffer;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
