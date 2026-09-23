import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
} from 'typeorm';
import { UserRole } from '../common/enums';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { Company } from './company.entity';
import { Order } from './order.entity';
import { OrderItem } from './order-item.entity';

@Entity('users')
@Index(['phone'], { unique: true })
export class User extends BaseTenantEntity {
  @Column({ name: 'full_name', length: 255 })
  fullName: string;

  @Column({ length: 20 })
  phone: string;

  @Column({ name: 'password_hash', length: 255 })
  passwordHash: string;

  @Column({ type: 'enum', enum: UserRole })
  role: UserRole;

  @Column({ name: 'is_active', default: true })
  isActive: boolean;

  /**
   * Xodim ishdan ketgan (nofaol qilingan) PAYT.
   *
   * `is_active` faqat «tizimga kira oladimi» degan savolga javob beradi
   * va sanasi yo'q. Ish haqi esa vaqt o'qida yashaydi: asosiy maosh
   * xodim qo'shilgan kundan SHU kungacha hisoblanadi. Ilgari chegara
   * yo'q edi va ketgan xodim har oy muhrlanganda to'liq oklad olardi,
   * jonli qoldiqda esa aksincha — nofaol qilingan zahoti o'sha oyning
   * ishlangan kunlari ham yo'qolardi.
   *
   * Qayta faollashtirilsa tozalanadi: xodim qaytib kelgan.
   */
  @Column({ name: 'terminated_at', type: 'timestamptz', nullable: true })
  terminatedAt: Date | null;

  /** Belgilangan oylik (oklad). Payroll'da davrga proporsional hisoblanadi. */
  @Column({
    name: 'monthly_salary',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
  })
  monthlySalary: string;

  @Column({ name: 'avatar_url', type: 'varchar', length: 512, nullable: true })
  avatarUrl: string | null;

  /** Interfeys tili (masalan 'uz-Latn'). Har bir foydalanuvchi o'ziniki. */
  @Column({
    name: 'preferred_locale',
    type: 'varchar',
    length: 10,
    nullable: true,
  })
  preferredLocale: string | null;

  /** Mavzu rejimi: 'light' | 'dark' | 'system'. Har bir foydalanuvchi o'ziniki. */
  @Column({ name: 'theme_mode', type: 'varchar', length: 10, nullable: true })
  themeMode: string | null;

  /** Telegram bot chat_id (platforma botiga bog'langanda). */
  @Column({
    name: 'telegram_chat_id',
    type: 'varchar',
    length: 64,
    nullable: true,
    unique: true,
  })
  telegramChatId: string | null;

  /**
   * IP telefoniyadagi ichki raqam (masalan `101`). Kiruvchi qo'ng'iroq shu
   * orqali xodimga bog'lanadi — provayder faqat ichki raqamni yuboradi.
   */
  @Column({
    name: 'telephony_extension',
    type: 'varchar',
    length: 20,
    nullable: true,
  })
  telephonyExtension: string | null;

  /** Telegram @username (ixtiyoriy; foydalanuvchi o‘zgartirishi mumkin). */
  @Column({
    name: 'telegram_username',
    type: 'varchar',
    length: 64,
    nullable: true,
  })
  telegramUsername: string | null;

  /** Oxirgi marta tizimda faol bo‘lgan vaqt (login / SSE / so‘rov). */
  @Column({ name: 'last_seen_at', type: 'timestamptz', nullable: true })
  lastSeenAt: Date | null;

  @ManyToOne(() => Company, (company) => company.users, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'company_id' })
  declare company: Company;

  @OneToMany(() => Order, (order) => order.driver)
  driverOrders: Order[];

  @OneToMany(() => Order, (order) => order.deliveryDriver)
  deliveryOrders: Order[];

  @OneToMany(() => Order, (order) => order.onSiteWasher)
  onSiteOrders: Order[];

  @OneToMany(() => Order, (order) => order.operator)
  operatorOrders: Order[];

  @OneToMany(() => OrderItem, (item) => item.worker)
  washedItems: OrderItem[];

  @OneToMany(() => OrderItem, (item) => item.packager)
  packagedItems: OrderItem[];
}
