import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * Brauzerdagi Kabinet sessiyasi (SMS kod bilan kirilgan). Telegram'dagi
 * Kabinet sessiyasiz — u har ochilishda `initData` bilan bepul qayta
 * kiradi. Brauzerda esa har kirish pullik SMS, shuning uchun token uzoq
 * yashaydi va serverda YOPILADI: «Chiqish», raqam o'zgarishi.
 *
 * Token faqat shu qator ochiq va kartaning asosiy raqami hamon `phone`
 * bo'lsa ishlaydi (`CustomerAppService.resolve`).
 */
@Entity('customer_app_sessions')
@Index('IDX_customer_app_sessions_customer', ['companyId', 'customerId'])
export class CustomerAppSession {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  /** Kirgan odamning O'Z kartasi. */
  @Column({ name: 'customer_id', type: 'uuid' })
  customerId: string;

  /** Kod yuborilgan raqam — kartaning asosiy raqami shu bo'lib qolishi shart. */
  @Column({ type: 'varchar', length: 20 })
  phone: string;

  @Column({ name: 'device_name', type: 'varchar', length: 120, nullable: true })
  deviceName: string | null;

  @Column({ name: 'last_seen_at', type: 'timestamptz' })
  lastSeenAt: Date;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt: Date;

  @Column({ name: 'revoked_at', type: 'timestamptz', nullable: true })
  revokedAt: Date | null;
}
