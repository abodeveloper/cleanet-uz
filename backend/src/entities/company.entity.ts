import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { SubscriptionStatus } from '../common/enums';
import { User } from './user.entity';

@Entity('companies')
export class Company {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  phone: string | null;

  @Column({
    name: 'subscription_status',
    type: 'enum',
    enum: SubscriptionStatus,
    default: SubscriptionStatus.TRIAL,
  })
  subscriptionStatus: SubscriptionStatus;

  @Column({ name: 'is_active', default: true })
  isActive: boolean;

  @Column({ name: 'logo_url', type: 'varchar', length: 512, nullable: true })
  logoUrl: string | null;

  /**
   * Bir marta "kechib yuborish" (write-off) mumkin bo'lgan qat'iy maksimal summa.
   * 0 = kechish umuman o'chirilgan.
   */
  @Column({
    name: 'waiver_max_amount',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 5000,
  })
  waiverMaxAmount: string;

  /**
   * Shu summagacha (≤) kechilsa izoh so'ralmaydi (avtomatik izoh qo'yiladi),
   * undan ko'p (>) kechilsa izoh majburiy. `waiverCommentThreshold ≤ waiverMaxAmount`.
   */
  @Column({
    name: 'waiver_comment_threshold',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 5000,
  })
  waiverCommentThreshold: string;

  /**
   * Yetkazishdan keyin avtomatik sifat baholash qo'ng'irog'i yaratilsinmi.
   * Yoniq bo'lsa — har yetkazilgan buyurtma uchun ertasi kuni qo'ng'iroq rejalashtiriladi.
   */
  @Column({ name: 'quality_call_enabled', type: 'boolean', default: true })
  qualityCallEnabled: boolean;

  @OneToMany(() => User, (user) => user.company)
  users: User[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
