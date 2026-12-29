import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
} from 'typeorm';
import { UserRole } from '../common/enums';
import type { AttendanceUserSchedule } from '../common/settings/attendance-rules';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import type { AttendanceUserHistory } from '../common/settings/attendance-history';
import { Company } from './company.entity';
import { Order } from './order.entity';
import { OrderItem } from './order-item.entity';
import type { WorkshopJobs } from '../common/utils/workshop-labor.util';

/** Boshqa yozuv ichida ketayotgan xodimda hech qachon ko'rinmaydigan maydonlar. */
export const USER_PRIVATE_FIELDS = [
  'passwordHash',
  'monthlySalary',
  'telegramChatId',
  'attendanceSchedule',
  'legacyTokensInvalidBefore',
] as const satisfies readonly (keyof User)[];

@Entity('users')
@Index(['phone'], { unique: true })
export class User extends BaseTenantEntity {
  @Column({ name: 'full_name', length: 255 })
  fullName: string;

  @Column({ length: 20 })
  phone: string;

  /**
   * `select: false` — xodim buyurtma, to'lov va jurnal ichida ham ulanadi va
   * javobga butun yozuv ketadi. Kerak joyda ANIQ so'raladi
   * (`AuthService.passwordMatches`).
   */
  @Column({ name: 'password_hash', length: 255, select: false })
  passwordHash: string;

  @Column({ type: 'enum', enum: UserRole })
  role: UserRole;

  /**
   * Sexda qaysi ishni QAYSI BO'LIMDA qila oladi. NULL — rahbar belgilamagan:
   * lavozimining ishi, hamma bo'limda. O'qish — `workshopSidesOf`.
   */
  @Column({ name: 'workshop_jobs', type: 'jsonb', nullable: true })
  workshopJobs: WorkshopJobs | null;

  /** Ruxsat berilgan qo'shimcha ishlar: buyum turi va ish (`workGrant`). */
  @Column({
    name: 'workshop_works',
    type: 'jsonb',
    default: () => "'[]'::jsonb",
  })
  workshopWorks: string[];

  @Column({ name: 'is_active', default: true })
  isActive: boolean;

  /**
   * `sid` siz (sessiyalar jadvalidan OLDIN berilgan) tokenlar shu vaqtdan
   * oldin imzolangan bo'lsa rad etiladi. Ular qurilma qatoriga bog'lanmagan,
   * shuning uchun parol o'zgarganda ularni yopishning yagona yo'li shu.
   * Eski tokenlar muddati (`JWT_EXPIRES_IN`) o'tgach ustun ortiqcha bo'ladi.
   */
  @Column({
    name: 'legacy_tokens_invalid_before',
    type: 'timestamptz',
    nullable: true,
  })
  legacyTokensInvalidBefore: Date | null;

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

  /**
   * Kuzatuvchi bildirishnomalari bo'yicha SHAXSIY sozlama
   * (`notification-levels.ts`). Faqat o'zgartirilgan darajalar saqlanadi,
   * bo'sh = rol defaulti. Har javobga tushmasin — `select: false`.
   */
  @Column({
    name: 'notification_prefs',
    type: 'jsonb',
    nullable: true,
    select: false,
  })
  notificationPrefs: Record<string, { inApp: boolean; phone: boolean }> | null;

  /** Oxirgi marta tizimda faol bo‘lgan vaqt (login / SSE / so‘rov). */
  @Column({ name: 'last_seen_at', type: 'timestamptz', nullable: true })
  lastSeenAt: Date | null;

  /**
   * Birinchi muvaffaqiyatli kirish. `null` = hisob ochilgan, lekin xodim
   * HALI KIRMAGAN. «Faollik» ustuni va birinchi kirish xabari shundan:
   * ilgari birinchi kirish ham «Yangi qurilmadan kirish» bo'lib borardi.
   */
  @Column({ name: 'first_login_at', type: 'timestamptz', nullable: true })
  firstLoginAt: Date | null;

  /**
   * Haydovchi «Bugun qaysi mashinadasiz?» savoliga qaysi KUNI javob bergan
   * (`YYYY-MM-DD`, Toshkent). «Mashinasiz» javobi ham javob — o'sha kuni
   * savol qayta chiqmasin (web va telefonda bir xil, shuning uchun serverda).
   */
  @Column({
    name: 'vehicle_answered_on',
    type: 'varchar',
    length: 10,
    nullable: true,
    select: false,
  })
  vehicleAnsweredOn: string | null;

  /**
   * Haydovchining «Bugungi reys»i: tanlangan tartib (`DriverRouteMode`,
   * eslab qolinadi) va BUGUNGI umumiy navbat (`phase:orderId`, faqat `day`
   * kuni amal qiladi). `manual` — haydovchi o'zi surgan: tizim navbatni
   * avtomatik qayta tartiblamaydi.
   */
  @Column({
    name: 'driver_route',
    type: 'jsonb',
    nullable: true,
    select: false,
  })
  driverRoute: {
    mode?: string;
    day?: string;
    order?: string[];
    manual?: boolean;
    basis?: string;
    vanFull?: boolean;
    loadDone?: boolean;
  } | null;

  /**
   * Shaxsiy davomat jadvali — korxona jadvalini almashtiradi (smena, boshqa
   * boshlanish vaqti) yoki xodimni davomatdan ozod qiladi (`exempt`).
   * `null` = korxona jadvali (`attendance-rules.ts` → `resolveSchedule`).
   */
  @Column({ name: 'attendance_schedule', type: 'jsonb', nullable: true })
  attendanceSchedule: AttendanceUserSchedule | null;

  /**
   * Shaxsiy jadval tarixi — o'tgan kun O'Z kunining jadvali bilan baholanadi
   * (`attendance-history.ts`). Faqat davomat so'raydi, shuning uchun yashirin.
   */
  @Column({
    name: 'attendance_schedule_history',
    type: 'jsonb',
    nullable: true,
    select: false,
  })
  attendanceScheduleHistory?: AttendanceUserHistory | null;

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

  /**
   * Javobga (JSON) chiqadigan ko'rinish. Buyurtma, to'lov, jurnal ichidagi
   * xodim butun yozuv bo'lib ketadi, u yerda faqat ism, telefon, rol kerak.
   * Rad etilgan yo'l — har so'rovda `select` ro'yxati: 60 dan ortiq joy,
   * bittasi unutilsa yana chiqadi. Oklad kerak bo'lgan ekran (`UsersService`)
   * oddiy obyekt qaytaradi, unga bu tegmaydi.
   */
  toJSON(): Record<string, unknown> {
    const hidden: readonly string[] = USER_PRIVATE_FIELDS;
    return Object.fromEntries(
      Object.entries(this).filter(([key]) => !hidden.includes(key)),
    );
  }
}
