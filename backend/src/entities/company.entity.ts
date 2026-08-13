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

  /**
   * Mijozlar uchun aloqa telefoni (Telegram bot «Aloqa»).
   * `phone` — tizim/korxona asosiy raqami; bu — mijozlarga ko‘rsatiladigan alohida raqam.
   */
  @Column({
    name: 'customer_phone',
    type: 'varchar',
    length: 20,
    nullable: true,
  })
  customerPhone: string | null;

  /** Korxona manzili (mijoz botida aloqa uchun). */
  @Column({ type: 'varchar', length: 500, nullable: true })
  address: string | null;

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
   * Bir marta emas — **bitta buyurtma** uchun jami "kechib yuborish" (write-off)
   * maksimali (`waived_amount` yig‘indisi). 0 = kechish umuman o'chirilgan.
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

  /**
   * Audit jurnallarini saqlash muddati (kun). Minimum 30.
   * Cron har korxona uchun shu qiymat bo‘yicha eski yozuvlarni o‘chiradi.
   */
  @Column({ name: 'audit_retention_days', type: 'int', default: 365 })
  auditRetentionDays: number;

  /**
   * Ixtiyoriy korxona mijoz boti. Sozlanganda mijozlar shu botdan foydalanadi;
   * xodimlar platforma (SmartWash) botida qoladi.
   */
  @Column({
    name: 'telegram_bot_token',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  telegramBotToken: string | null;

  @Column({
    name: 'telegram_bot_username',
    type: 'varchar',
    length: 100,
    nullable: true,
  })
  telegramBotUsername: string | null;

  /** Telegram setMyDescription — mijoz boti bio matni (max 512). */
  @Column({
    name: 'telegram_bot_description',
    type: 'varchar',
    length: 512,
    nullable: true,
  })
  telegramBotDescription: string | null;

  @Column({
    name: 'telegram_webhook_secret',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  telegramWebhookSecret: string | null;

  @OneToMany(() => User, (user) => user.company)
  users: User[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
