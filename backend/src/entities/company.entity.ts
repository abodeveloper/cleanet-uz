import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { SubscriptionStatus, TelephonyProviderKind } from '../common/enums';
import { User } from './user.entity';
import type { CompanyActionPermissions } from '../common/permissions/action-permissions';
import type { CompanyFieldRules } from '../common/settings/field-rules';
import type { CompanyTimingRules } from '../common/settings/timing-rules';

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

  /**
   * Obuna qachondan boshlangan (birinchi faollashtirish sanasi).
   * Faqat ma'lumot uchun; kirish huquqiga ta'sir qilmaydi.
   */
  @Column({
    name: 'subscription_started_at',
    type: 'timestamptz',
    nullable: true,
  })
  subscriptionStartedAt: Date | null;

  /**
   * Obuna qachon tugaydi. **NULL = cheksiz** (muddatsiz obuna).
   *
   * `subscription_status` — super adminning **niyati**, bu ustun — **haqiqat**.
   * Kirish huquqi ikkalasidan `common/subscription/subscription-access.ts`
   * da hisoblanadi; bu ustunni cron o'zgartirmaydi.
   */
  @Column({
    name: 'subscription_expires_at',
    type: 'timestamptz',
    nullable: true,
  })
  subscriptionExpiresAt: Date | null;

  /**
   * Cheksiz foydalanish rejimi.
   *
   * Yoqilganda `subscription_expires_at` **o'chirilmaydi**, shunchaki
   * e'tiborga olinmaydi — shuning uchun cheksizlik bekor qilinsa korxona
   * to'lov qilingan sanaga qaytadi. Sanani o'chirib yuborish esa «qayergacha
   * to'langan» ma'lumotini butunlay yo'qotardi.
   */
  @Column({ name: 'is_unlimited', type: 'boolean', default: false })
  isUnlimited: boolean;

  /**
   * Korxona qachon arxivlangan (NULL = arxivda emas).
   *
   * Tozalash siyosati shu sanaga tayanadi: arxivda belgilangan muddatdan
   * uzoq turgan korxona «tozalashga tayyor» ro'yxatiga tushadi.
   */
  @Column({ name: 'archived_at', type: 'timestamptz', nullable: true })
  archivedAt: Date | null;

  /**
   * Obuna qachon to'xtatilgan (NULL = to'xtatilmagan).
   *
   * To'xtatilganda muddat soati **muzlaydi**: tiklashda to'xtab turgan vaqt
   * `subscription_expires_at` ga qaytariladi. Aks holda pulini to'lagan
   * korxona to'xtatib turilgan kunlarini yo'qotardi.
   */
  @Column({ name: 'suspended_at', type: 'timestamptz', nullable: true })
  suspendedAt: Date | null;

  /**
   * Muddat tugagach necha kun imtiyozli muhlat beriladi (bu davrda ish
   * to'xtamaydi, faqat qattiq ogohlantiriladi). NULL = platforma defaulti.
   */
  @Column({ name: 'grace_days', type: 'int', nullable: true })
  graceDays: number | null;

  /**
   * Korxona bilan kelishilgan oylik to'lov. Tarif EMAS — hech qanday
   * funksiyani cheklamaydi; uzaytirish dialogida summa shundan oldindan
   * to'ldiriladi, xolos.
   */
  @Column({
    name: 'monthly_fee',
    type: 'decimal',
    precision: 12,
    scale: 2,
    nullable: true,
  })
  monthlyFee: string | null;

  /** Super admin uchun ichki izoh (shartnoma raqami, kelishuv sharti). */
  @Column({
    name: 'billing_note',
    type: 'varchar',
    length: 500,
    nullable: true,
  })
  billingNote: string | null;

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
   * Va'da muddati avtomatik hisoblansinmi. Yoniq bo'lsa buyum qo'lga tekkan
   * kundan turga mos kun qo'shiladi (`standard_lead_days` / `express_lead_days`).
   * O'chirilsa — eski xatti-harakat: va'dani faqat operator qo'lda kiritadi.
   *
   * Kun sonini 0 qilib «o'chirish» mumkin emas: 0 kun — «o'sha kuni» degani
   * (tezkor xizmatda haqiqiy holat), shuning uchun o'chirgich alohida.
   */
  @Column({ name: 'auto_promise_enabled', type: 'boolean', default: true })
  autoPromiseEnabled: boolean;

  /**
   * Audit jurnallarini saqlash muddati (kun). Minimum 30.
   * Cron har korxona uchun shu qiymat bo‘yicha eski yozuvlarni o‘chiradi.
   */
  @Column({ name: 'audit_retention_days', type: 'int', default: 365 })
  auditRetentionDays: number;

  /**
   * Buyurtma tarixi necha kun saqlanadi. **0 = cheksiz** (standart).
   *
   * Nazorat jurnallaridan ataylab ajratilgan: xavfsizlik yozuvlari vaqt o'tishi
   * bilan qiymatini yo'qotadi, buyurtma tarixi esa nizoda dalil bo'ladi va
   * o'z-o'zidan o'chib ketmasligi kerak.
   */
  @Column({ name: 'order_history_retention_days', type: 'int', default: 0 })
  orderHistoryRetentionDays: number;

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

  /**
   * IP telefoniya. Har korxona o'z provayderi va hisob ma'lumotlari bilan
   * ishlaydi — platforma umumiy raqam bermaydi.
   */
  @Column({
    name: 'telephony_provider',
    type: 'enum',
    enum: TelephonyProviderKind,
    nullable: true,
  })
  telephonyProvider: TelephonyProviderKind | null;

  @Column({
    name: 'telephony_api_key',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  telephonyApiKey: string | null;

  @Column({
    name: 'telephony_api_secret',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  telephonyApiSecret: string | null;

  /**
   * Webhook URL'idagi maxfiy yo'l bo'lagi — provayder so'rovi qaysi korxonaga
   * tegishli ekanini shu aniqlaydi (`/telephony/webhook/:token`).
   */
  @Column({
    name: 'telephony_webhook_token',
    type: 'varchar',
    length: 64,
    nullable: true,
    unique: true,
  })
  telephonyWebhookToken: string | null;

  @Column({ name: 'telephony_enabled', type: 'boolean', default: false })
  telephonyEnabled: boolean;

  /**
   * Suhbat yozuvlari necha kun saqlanadi. Yozuv — shaxsiy ma'lumot, shuning
   * uchun muddati cheksiz bo'lmasligi kerak. Sukut bo'yicha 6 oy.
   */
  @Column({ name: 'recording_retention_days', type: 'int', default: 180 })
  recordingRetentionDays: number;

  /**
   * Korxona sozlagan amal huquqlari: `{ "intake_confirm": ["packager"] }`
   * yoki `{ "warehouse_place": { "grants": [{ "role": "packager", "userIds": ["..."] }] } }`.
   * Kalit yo'q bo'lsa — katalogdagi default rollar
   * (`common/permissions/action-permissions.ts`). Rahbar har doim ichida
   * bo'lgani uchun bu yerda saqlanmaydi.
   */
  @Column({
    name: 'action_permissions',
    type: 'jsonb',
    nullable: false,
    default: () => "'{}'::jsonb",
  })
  actionPermissions: CompanyActionPermissions;

  /**
   * «Jismoniy joy» maydonlarining rejimi: `{ "intake_location": "required" }`.
   * Kalit yo'q bo'lsa — katalogdagi default (`common/settings/field-rules.ts`).
   */
  @Column({
    name: 'field_rules',
    type: 'jsonb',
    nullable: false,
    default: () => "'{}'::jsonb",
  })
  fieldRules: CompanyFieldRules;

  /**
   * Vaqt qoidalari: `{ "drying_hours": 4, "reminder_first_minutes": 90 }`.
   * Kalit yo'q bo'lsa — katalogdagi default (`common/settings/timing-rules.ts`).
   */
  @Column({
    name: 'timing_rules',
    type: 'jsonb',
    nullable: false,
    default: () => "'{}'::jsonb",
  })
  timingRules: CompanyTimingRules;

  @OneToMany(() => User, (user) => user.company)
  users: User[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
