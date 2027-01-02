import type { AddonPricing } from '../common/utils/addon-pricing.util';
import type { AttendanceHistory } from '../common/settings/attendance-history';
import type { ServiceArea } from '../common/settings/service-area';
import type { HealthRules } from '../common/settings/health-rules';
import type { StoredVehicleRules } from '../common/settings/vehicle-rules';
import type { StoredDispatchRules } from '../common/settings/dispatch-rules';
import type { BonusProgram } from '../common/settings/bonus-program';
import type { ContactLinks } from '../common/settings/contact-links';
import type { CustomerBotSettings } from '../common/settings/customer-bot';
import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { AttendanceRules } from '../common/settings/attendance-rules';
import { SubscriptionStatus, TelephonyProviderKind } from '../common/enums';
import { User } from './user.entity';
import type { CompanyActionPermissions } from '../common/permissions/action-permissions';
import type { CompanyFieldRules } from '../common/settings/field-rules';
import type {
  MultiJobPolicy,
  StoredPlaceAreas,
  WashLine,
} from '../common/settings/place-areas';
import type { CompanyTimingRules } from '../common/settings/timing-rules';
import type { LeadDeclineReasons } from '../common/settings/lead-decline-reasons';
import type {
  ExpressSlotLayout,
  PackagingRackLayout,
  WarehouseLocationLayout,
} from '../common/settings/slot-layouts';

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

  /**
   * Mijozlar uchun qo'shimcha aloqa: telefonlar, Telegram, Instagram.
   * Shakl — `common/settings/contact-links.ts` (`sanitizeContactLinks`).
   */
  @Column({
    name: 'contact_links',
    type: 'jsonb',
    default: () => "'{}'::jsonb",
  })
  contactLinks: Partial<ContactLinks>;

  /** Mijoz bonus dasturi — `normalizeBonusProgram` orqali o'qiladi. */
  @Column({
    name: 'bonus_program',
    type: 'jsonb',
    default: () => "'{}'::jsonb",
  })
  bonusProgram: Partial<BonusProgram>;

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
   * Demo korxona — ko'rsatish/sinov uchun ochilgan, haqiqiy mijoz emas.
   *
   * Yagona oqibati: ichidagi ma'lumot bilan birga ISTALGAN payt o'chiriladi
   * (arxiv muddati kutilmaydi, nom tasdig'i baribir so'raladi). Obuna
   * to'lagan korxonaga qo'yib bo'lmaydi — to'lov haqiqiy mijoz belgisi.
   */
  @Column({ name: 'is_demo', type: 'boolean', default: false })
  isDemo: boolean;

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

  /**
   * Tarif (`company_plans.code`) — qaysi funksiyalar ochiq. FK migratsiyada
   * (`1794200000000`); entity'da munosabat yo'q — korxona yuklanganda tarif
   * kerak emas, u keshlab o'qiladi (`CompanyFeaturesService`).
   */
  @Column({ name: 'plan_code', type: 'varchar', length: 32, default: 'basic' })
  planCode: string;

  /**
   * Super adminning shu korxonaga qo'shimchalari: `{ "promo_sms": "grant" }`
   * — tarifdan tashqari beriladi, `"revoke"` — olib qo'yiladi. Yo'q kalit —
   * tarifdagicha (`sanitizeEntitlementOverrides`).
   */
  @Column({
    name: 'entitlement_overrides',
    type: 'jsonb',
    default: () => "'{}'::jsonb",
  })
  entitlementOverrides: Record<string, 'grant' | 'revoke'>;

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
   * Ichki tartib-qoidalar bo'limi ishlatilsinmi.
   *
   * Default `true` — «defaultlar bugungi xatti-harakat» qoidasidan ATAYLAB
   * qilingan istisno (`quality_call_enabled` bilan bir xil sabab): modul
   * faqat matn KO'RSATADI, birorta oqimni, tugmani yoki hisobni
   * o'zgartirmaydi. O'chirilsa: menyu bandi yo'qoladi, marshrut yopiladi,
   * AI yordamchi qoidalardan iqtibos keltirmaydi.
   */
  @Column({ name: 'internal_rules_enabled', type: 'boolean', default: true })
  internalRulesEnabled: boolean;

  /** Qo'shimcha ishlar hisobi (`normalizeAddonPricing`). Bo'sh — «ichida». */
  @Column({ name: 'addon_pricing', type: 'jsonb', nullable: true })
  addonPricing: AddonPricing | null;

  /**
   * Telegramsiz mijozga SMS (Eskiz, Cleanet hisobi). Standart O'CHIQ — har
   * SMS pul; korxona «Sozlamalar → Bildirishnomalar» da o'zi yoqadi.
   */
  @Column({ name: 'customer_sms_enabled', type: 'boolean', default: false })
  customerSmsEnabled: boolean;

  /**
   * Super admin ruxsati: o'chiq bo'lsa korxona mijozlarga SMS'ni yoqa
   * olmaydi (masalan SMS pullik qo'shimcha xizmat bo'lsa). Standart ruxsat.
   */
  @Column({ name: 'sms_allowed', type: 'boolean', default: true })
  smsAllowed: boolean;

  /**
   * Korxonaga alohida oylik SMS chegarasi (qismlar). `null` — platformaning
   * umumiy chegarasi, 0 — cheklanmagan. Faqat super admin.
   */
  @Column({ name: 'sms_monthly_limit', type: 'int', nullable: true })
  smsMonthlyLimit: number | null;

  /**
   * SMS hisobi. `included` — xizmat SMS'i Cleanet hisobidan, oylik chegara
   * bilan; aksiya SMS'i balansdan ustama bilan. `at_cost` — HAMMA SMS
   * korxona balansidan Eskiz tannarxida (ustamasiz), oylik chegara yo'q.
   * Faqat super admin (`docs/agents/sms/promo-and-balance.md`).
   */
  @Column({
    name: 'sms_billing',
    type: 'varchar',
    length: 16,
    default: 'included',
  })
  smsBilling: 'included' | 'at_cost';

  /**
   * Korxonaga SMS ustamasi, foiz (2026-12-05). `NULL` — platformaniki
   * (`at_cost` da 0). Rahbar foizni ko'rmaydi — faqat yakuniy narxni.
   */
  @Column({ name: 'sms_markup_pct', type: 'int', nullable: true })
  smsMarkupPct: number | null;

  /**
   * Bir mijozga 30 kunda nechta xabarnoma SMS'i — shu korxonaga alohida
   * (super admin, 2026-12-06). `NULL` — platformaniki.
   */
  @Column({ name: 'sms_promo_monthly_max', type: 'int', nullable: true })
  smsPromoMonthlyMax: number | null;

  /**
   * Rahbar SMS xabarnoma qoidalarini (reklama qonuni, rozilik, vaqt) o'qib
   * qabul qilgan payt, kim va qaysi tahrirni (`PROMO_SMS_RULES_VERSION`).
   * Tahrir o'zgarsa qayta qabul qilinadi; qabul qilinmaguncha jo'natma ochilmaydi.
   */
  @Column({
    name: 'promo_sms_rules_accepted_at',
    type: 'timestamptz',
    nullable: true,
  })
  promoSmsRulesAcceptedAt: Date | null;

  @Column({ name: 'promo_sms_rules_accepted_by', type: 'uuid', nullable: true })
  promoSmsRulesAcceptedBy: string | null;

  @Column({
    name: 'promo_sms_rules_version',
    type: 'varchar',
    length: 16,
    nullable: true,
  })
  promoSmsRulesVersion: string | null;

  /**
   * Korxona tanlagan SMS guruhlari (`CUSTOMER_SMS_GROUPS`). `null` — hammasi
   * (standart, bugungi xatti-harakat); bo'sh massiv — hech biri.
   */
  @Column({ name: 'customer_sms_groups', type: 'jsonb', nullable: true })
  customerSmsGroups: string[] | null;

  /**
   * SMS'dagi qisqa nom («Cleanet gilam yuvish korxonasi» → «Cleanet»).
   * Bo'sh — asosiy nom (24 belgidan uzuni qirqiladi). `smsSenderName`.
   */
  @Column({ name: 'sms_name', type: 'varchar', length: 24, nullable: true })
  smsName: string | null;

  /**
   * Telegramdagi mijozga ham SMS (korxona tanlaydi). `false` — standart:
   * SMS faqat Telegram boti orqali yetib bormaydigan mijozga (pul tejaladi).
   */
  @Column({
    name: 'customer_sms_also_telegram',
    type: 'boolean',
    default: false,
  })
  customerSmsAlsoTelegram: boolean;

  /**
   * Instagram Direct'ga AI javob beradi (Telegram AI'dan ALOHIDA, standart
   * o'chiq — pul). Operator murojaatga yozgach AI jim bo'ladi.
   */
  @Column({ name: 'instagram_ai_enabled', type: 'boolean', default: false })
  instagramAiEnabled: boolean;

  /**
   * «Yozishmalar» dagi tez javoblar — `[{id, title, text}]`
   * (`sanitizeQuickReplies`). Operator «/» bilan chaqiradi.
   */
  /**
   * «Murojaatlar» ni operatorlarga TIZIM taqsimlaydi (standart o'chiq —
   * operatorlar navbatdan o'zi «Olish» ni bosadi). Yoqilsa odam kerak
   * bo'lgan (javob kutayotgan yoki qayta qo'ng'iroq vaqti kelgan) mas'ulsiz
   * murojaat hozir ishda turgan, ochiq murojaati eng kam operatorga beriladi.
   */
  @Column({ name: 'lead_auto_assign', type: 'boolean', default: false })
  leadAutoAssign: boolean;

  /** Voz kechish sabablari: yashirilgan tayyorlari va o'zi qo'shganlari (`readLeadDeclineReasons`). */
  @Column({
    name: 'lead_decline_reasons',
    type: 'jsonb',
    default: () => "'{}'::jsonb",
  })
  leadDeclineReasons: Partial<LeadDeclineReasons>;

  @Column({
    name: 'quick_replies',
    type: 'jsonb',
    default: () => "'[]'::jsonb",
  })
  quickReplies: { id: string; title: string; text: string }[];

  /**
   * Har gilamga QR yorliq: yoqilsa skanerlash MAJBURIY. O'chiq korxonada oqim
   * o'zgarmaydi. Faqat `item_labels_enabled_at` dan keyin ochilgan buyurtmalarga
   * ishlaydi — oqimdagi eskilari qotib qolmasin.
   */
  @Column({ name: 'item_labels_enabled', type: 'boolean', default: false })
  itemLabelsEnabled: boolean;

  @Column({
    name: 'item_labels_enabled_at',
    type: 'timestamptz',
    nullable: true,
  })
  itemLabelsEnabledAt: Date | null;

  /**
   * Olib ketishda mijoz imzolagan shartnoma RASMI majburiy: rasmsiz (yoki
   * «imzolamadi» sababisiz) «Mashinaga oldim» bosilmaydi. Faqat
   * `pickup_contract_required_at` dan keyin ochilgan buyurtmalarga.
   */
  @Column({ name: 'pickup_contract_required', type: 'boolean', default: false })
  pickupContractRequired: boolean;

  @Column({
    name: 'pickup_contract_required_at',
    type: 'timestamptz',
    nullable: true,
  })
  pickupContractRequiredAt: Date | null;

  /** Xato yorliq kodi: shuncha urinishdan keyin rad etiladi. 0 — cheklov yo'q. */
  @Column({ name: 'item_label_bad_limit', type: 'int', default: 10 })
  itemLabelBadLimit: number;

  /** Xato kodlar shu daqiqalar ichida sanaladi va rad etish shuncha davom etadi. */
  @Column({ name: 'item_label_bad_window_minutes', type: 'int', default: 10 })
  itemLabelBadWindowMinutes: number;

  /**
   * «Yo'l» / «Xaritada ochish» tugmalari qaysi ilovani ochadi.
   * Qiymatlar va default — `common/settings/navigation-app.ts`.
   */
  @Column({
    name: 'navigation_app',
    type: 'varchar',
    length: 16,
    default: 'yandex',
  })
  navigationApp: string;

  /** Yorliq va chek tili — korxonaniki, xodim interfeysidan mustaqil (`print-locale.ts`). */
  @Column({
    name: 'print_locale',
    type: 'varchar',
    length: 10,
    default: 'uz-Latn',
  })
  printLocale: string;

  /**
   * Xizmat hududi: sex atrofidagi doira radiusi va hududdan tashqaridagi
   * mijoz so'rovi rejimi (`common/settings/service-area.ts`). `null` —
   * belgilanmagan.
   */
  @Column({ name: 'service_area', type: 'jsonb', nullable: true })
  serviceArea: Partial<ServiceArea> | null;

  /**
   * Mijoz boti: buyurtma so'rovi, baho va mijozlar uchun ish vaqti.
   * Shakl va defaultlar — `common/settings/customer-bot.ts`
   * (`sanitizeCustomerBotSettings`); kalit yo'q = default.
   */
  @Column({
    name: 'customer_bot_settings',
    type: 'jsonb',
    default: () => "'{}'::jsonb",
  })
  customerBotSettings: Partial<CustomerBotSettings>;

  /**
   * Yuz orqali kirish MAJBURIYMI. Yoqilsa paroldan keyin server yuzni
   * tekshiradi (tiriklik + saqlangan yuz izi) va faqat shundan keyin token
   * beradi. Parolni bilib olgan begona odam kira olmasin degan maqsad.
   *
   * Default `false` — bugungi xatti-harakat. Yoqishning shartlari serverda
   * (`FaceAuthService.assertCanEnable`): modellar o'rnatilgan va yoqayotgan
   * rahbarning O'Z yuzi kiritilgan — aks holda u o'zini qulflab qo'yardi.
   * Yoqilganda yuz bilan olinmagan HAMMA sessiya yopiladi (`JwtStrategy`).
   */
  @Column({ name: 'face_login_required', type: 'boolean', default: false })
  faceLoginRequired: boolean;

  /**
   * Davomat moduli yoqilganmi. Default `false` — bugungi xatti-harakat.
   * Yoqilsa xodimlar ishga kelgani va ketganini yuz orqali belgilaydi
   * (o'z telefonida yoki korxonadagi qurilmada).
   */
  @Column({ name: 'attendance_enabled', type: 'boolean', default: false })
  attendanceEnabled: boolean;

  /**
   * Davomat qachon yoqilgan. Shu kundan OLDINGI kunlar sanalmaydi — aks
   * holda oy o'rtasida yoqilgan korxonada hamma xodim oy boshidan beri
   * «kelmagan» bo'lib chiqardi.
   */
  @Column({
    name: 'attendance_enabled_at',
    type: 'timestamptz',
    nullable: true,
  })
  attendanceEnabledAt: Date | null;

  /**
   * Davomat qachon yoqilgan/o'chirilgan va ish jadvali qachon o'zgargan
   * (`attendance-history.ts`) — o'tgan kunlar qayta hukm qilinmasin.
   */
  @Column({ name: 'attendance_history', type: 'jsonb', nullable: true })
  attendanceHistory: AttendanceHistory | null;

  /**
   * Davomat qoidalari: usullar, ish jadvali, kechikishga ruxsat, sex joyi
   * (`common/settings/attendance-rules.ts`). Bo'sh `{}` = defaultlar.
   */
  @Column({
    name: 'attendance_rules',
    type: 'jsonb',
    nullable: false,
    default: () => "'{}'::jsonb",
  })
  attendanceRules: Partial<AttendanceRules>;

  /**
   * Rahbar hisobidagi ZAXIRA: korxonada doim qolishi kerak bo'lgan pul
   * (ijara, soliq, keyingi oylik). «Olish mumkin» summasidan ayiriladi.
   * 0 — zaxira yo'q (odatiy).
   */
  @Column({
    name: 'owner_reserve',
    type: 'decimal',
    precision: 14,
    scale: 2,
    default: 0,
  })
  ownerReserve: string;

  /**
   * Qoidalar nashri raqami — har tahrirda o'sadi.
   *
   * Ikki joyda kerak: AI yordamchining embedding keshi shu raqam bilan
   * kalitlanadi (matn o'zgarsa kesh o'zi eskiradi) va keyinchalik
   * «tanishib chiqdim» yozuvi aynan shu nashrga bog'lanadi.
   */
  @Column({ name: 'rules_version', type: 'int', default: 1 })
  rulesVersion: number;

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
   * Davomat belgilash surati necha kun saqlanadi (7–365, standart 90).
   * Avval kodda qotirilgan edi; foydalanuvchi: «jurnal muddatida sozlansin».
   * 0/cheksiz YO'Q — bu yuz surati, muddatsiz saqlanmaydi.
   */
  @Column({ name: 'attendance_photo_retention_days', type: 'int', default: 90 })
  attendancePhotoRetentionDays: number;

  /**
   * Ixtiyoriy korxona mijoz boti. Sozlanganda mijozlar shu botdan foydalanadi;
   * xodimlar platforma (Cleanet) botida qoladi.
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
   * Mijoz to‘lovlari uchun Click onlayn (SHOP API).
   * O‘chirilgan bo‘lsa — xodim Click ni qo‘lda yozadi (chek + kassa).
   * Yoqilgan + kalitlar to‘liq bo‘lsa — QR/havola + webhook.
   * Platforma obuna Click’idan ALOHIDA (pul korxona hisobiga).
   */
  @Column({ name: 'click_online_enabled', type: 'boolean', default: false })
  clickOnlineEnabled: boolean;

  @Column({
    name: 'click_merchant_id',
    type: 'varchar',
    length: 64,
    nullable: true,
  })
  clickMerchantId: string | null;

  @Column({
    name: 'click_service_id',
    type: 'varchar',
    length: 64,
    nullable: true,
  })
  clickServiceId: string | null;

  @Column({
    name: 'click_merchant_user_id',
    type: 'varchar',
    length: 64,
    nullable: true,
  })
  clickMerchantUserId: string | null;

  @Column({
    name: 'click_secret_key',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  clickSecretKey: string | null;

  /**
   * Super admin ruxsati: bo'lmasa korxona Rahmat bo'limini ko'rmaydi va yoqa
   * olmaydi. Sukut bo'yicha YOPIQ — avval bitta korxonada sinaladi (2027-01-02).
   */
  @Column({ name: 'rahmat_allowed', type: 'boolean', default: false })
  rahmatAllowed: boolean;

  /**
   * Mijoz to'lovlari uchun Rahmat (Multicard) onlayn. Yoqilsa mijozga BITTA
   * «Onlayn to'lash» tugmasi chiqadi va u Rahmat'ga olib boradi; korxonaning
   * Click'i ko'rinmaydi (egasi, 2027-01-02). Qaror — `CompanyOnlinePayService`.
   */
  @Column({ name: 'rahmat_online_enabled', type: 'boolean', default: false })
  rahmatOnlineEnabled: boolean;

  @Column({ name: 'rahmat_application_id', type: 'varchar', length: 128, nullable: true })
  rahmatApplicationId: string | null;

  /**
   * API'ga kirish va xabar imzosi uchun bitta kalit. `select: false` — korxona
   * yozuvi javobda butunicha qaytadigan joylar bor (super admin), kalit ularga
   * tushmasin. Kerak joyda ustun NOMI bilan so'raladi (`ONLINE_PAY_COLUMNS`).
   */
  @Column({
    name: 'rahmat_secret_key',
    type: 'varchar',
    length: 255,
    nullable: true,
    select: false,
  })
  rahmatSecretKey?: string | null;

  /** Kassa raqami: butun son yoki UUID — Multicard ikkalasini ham beradi. */
  @Column({ name: 'rahmat_store_id', type: 'varchar', length: 64, nullable: true })
  rahmatStoreId: string | null;

  /** Soliq cheki uchun xizmat kodi (MXIK/IKPU, tasnif.soliq.uz). */
  @Column({ name: 'rahmat_mxik', type: 'varchar', length: 32, nullable: true })
  rahmatMxik: string | null;

  @Column({ name: 'rahmat_package_code', type: 'varchar', length: 32, nullable: true })
  rahmatPackageCode: string | null;

  /** QQS stavkasi, %. 0 — QQS'siz. */
  @Column({ name: 'rahmat_vat_percent', type: 'int', default: 0 })
  rahmatVatPercent: number;

  /**
   * Suhbat yozuvlari necha kun saqlanadi. Yozuv — shaxsiy ma'lumot, shuning
   * uchun muddati cheksiz bo'lmasligi kerak. Sukut bo'yicha 6 oy.
   */
  @Column({ name: 'recording_retention_days', type: 'int', default: 180 })
  recordingRetentionDays: number;

  /**
   * Korxona sozlagan amal huquqlari: `{ "intake_confirm": ["packager"] }`
   * yoki `{ "warehouse_dispatch": { "grants": [{ "role": "packager", "userIds": ["..."] }] } }`.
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

  /**
   * Biznes tahlili chegaralari (`common/settings/health-rules.ts`):
   * `{ "rewashPct": { "warn": 5, "crit": 10 } }`. Kalit yo'q — default
   * (bugungi qotirilgan raqamlar).
   */
  @Column({
    name: 'health_rules',
    type: 'jsonb',
    nullable: false,
    default: () => "'{}'::jsonb",
  })
  healthRules: Partial<HealthRules>;

  /**
   * Mashinalar qoidalari: ish vaqtidan tashqari harakat va tezlik chegarasi
   * (ikkalasi standart holatda o'chiq — `common/settings/vehicle-rules.ts`).
   */
  @Column({
    name: 'vehicle_rules',
    type: 'jsonb',
    nullable: false,
    default: () => "'{}'::jsonb",
  })
  vehicleRules: StoredVehicleRules;

  /**
   * Buyurtmalarni haydovchilarga taqsimlash (`dispatch-rules.ts`): usul
   * (qo'lda / tavsiya / avtomatik), ishlash soatlari va bir haydovchidagi
   * ochiq buyurtmalar chegarasi. Bo'sh = qo'lda (bugungi xatti-harakat).
   */
  @Column({
    name: 'dispatch_rules',
    type: 'jsonb',
    nullable: false,
    default: () => "'{}'::jsonb",
  })
  dispatchRules: StoredDispatchRules;

  /**
   * Qadoqlash javoni sxemasi: `{ "mode": "grid", "rows": 3, "columns": 4 }`
   * → A1…C4 (12 joy); `"linear"` → A, B, C … Bo'sh `{}` = sozlanmagan,
   * javon raqami erkin matn
   * (`common/settings/slot-layouts.ts`).
   */
  @Column({
    name: 'packaging_racks',
    type: 'jsonb',
    nullable: false,
    default: () => "'{}'::jsonb",
  })
  packagingRacks: PackagingRackLayout;

  /**
   * Quritish joylari: `{ "mode": "linear", "rows": 5, "express": ["A","B"] }`
   * → A…E, ulardan A va B «tezkor uchun». HAR DOIM chiziqli — quritish
   * javonida qavat tushunchasi yo'q. Bo'sh `{}` = sozlanmagan, joy erkin
   * matn (`common/settings/slot-layouts.ts`).
   */
  @Column({
    name: 'drying_locations',
    type: 'jsonb',
    nullable: false,
    default: () => "'{}'::jsonb",
  })
  dryingLocations: ExpressSlotLayout;

  /**
   * Yuvish bo'limlari: `[{ "id": uuid, "name": "Rotor", "places": { "drying":
   * "none" }, "dryingHours": 2 }]`. Bo'sh — bitta umumiy navbat. `places` —
   * har bosqichda qaysi joy hududi (`common/settings/place-areas.ts`).
   */
  @Column({ name: 'wash_lines', type: 'jsonb', default: () => "'[]'::jsonb" })
  washLines: WashLine[];

  /**
   * Ko'p vazifali siyosatning korxona defaulti — bo'limda `multiJobPolicy`
   * belgilanmagan bo'lsa shu qo'llaniladi. Default `anyone` (kichik sex mos).
   */
  @Column({
    name: 'default_work_policy',
    type: 'varchar',
    length: 10,
    default: 'anyone',
  })
  defaultWorkPolicy: MultiJobPolicy;

  /**
   * Sexdagi joy hududlari, «Umumiy»dan tashqari (u — yuqoridagi
   * `intake_locations` / `drying_locations` / `packaging_racks`).
   */
  @Column({
    name: 'place_areas',
    type: 'jsonb',
    nullable: false,
    default: () => "'{}'::jsonb",
  })
  placeAreas: StoredPlaceAreas;

  /**
   * Sexdagi qabul joyi: `{ "mode": "linear", "rows": 4, "express": ["A"] }`
   * → A…D. Quritish joylari bilan bir xil model (chiziqli + «tezkor
   * uchun»). Bo'sh `{}` = sozlanmagan, joy erkin matn
   * (`common/settings/slot-layouts.ts`).
   */
  @Column({
    name: 'intake_locations',
    type: 'jsonb',
    nullable: false,
    default: () => "'{}'::jsonb",
  })
  intakeLocations: ExpressSlotLayout;

  /**
   * Ombor joylari: `{ "mode": "linear", "rows": 8 }` → A…H. Chiziqli,
   * lekin «tezkor uchun» belgisisiz — omborda tezlik tushunchasi yo'q.
   * Bo'sh `{}` = sozlanmagan, joy erkin matn
   * (`common/settings/slot-layouts.ts`).
   */
  @Column({
    name: 'warehouse_locations',
    type: 'jsonb',
    nullable: false,
    default: () => "'{}'::jsonb",
  })
  warehouseLocations: WarehouseLocationLayout;

  /**
   * AI kaliti manbai: `platform` (Cleanet) yoki `own` (korxona kaliti).
   * Tanlov alohida — `own` kalitlari saqlanib qoladi, tanlov
   * `platform` ga qaytganda ham o‘chmaydi.
   */
  @Column({
    name: 'ai_key_source',
    type: 'varchar',
    length: 20,
    default: 'platform',
  })
  aiKeySource: string;

  /** O‘z kaliti tanlanganda qaysi provayder: `gemini` | `anthropic`. */
  @Column({
    name: 'ai_llm_provider',
    type: 'varchar',
    length: 20,
    default: 'gemini',
  })
  aiLlmProvider: string;

  /** Shifrlangan (`secret-box.util`). Tanlov `platform` bo‘lsa ham saqlanadi. */
  @Column({
    name: 'ai_gemini_api_key',
    type: 'varchar',
    length: 512,
    nullable: true,
  })
  aiGeminiApiKey: string | null;

  @Column({
    name: 'ai_gemini_model',
    type: 'varchar',
    length: 80,
    nullable: true,
  })
  aiGeminiModel: string | null;

  @Column({
    name: 'ai_anthropic_api_key',
    type: 'varchar',
    length: 512,
    nullable: true,
  })
  aiAnthropicApiKey: string | null;

  @Column({
    name: 'ai_anthropic_model',
    type: 'varchar',
    length: 80,
    nullable: true,
  })
  aiAnthropicModel: string | null;

  @Column({
    name: 'ai_deepinfra_api_key',
    type: 'varchar',
    length: 512,
    nullable: true,
  })
  aiDeepinfraApiKey: string | null;

  @Column({
    name: 'ai_deepinfra_model',
    type: 'varchar',
    length: 160,
    nullable: true,
  })
  aiDeepinfraModel: string | null;

  /** Azure Speech — o‘z kaliti (STT/TTS). Shifrlangan. */
  @Column({
    name: 'ai_azure_speech_api_key',
    type: 'varchar',
    length: 512,
    nullable: true,
  })
  aiAzureSpeechApiKey: string | null;

  @Column({
    name: 'ai_azure_speech_region',
    type: 'varchar',
    length: 40,
    nullable: true,
  })
  aiAzureSpeechRegion: string | null;

  /**
   * AI yordamchi yoqiqmi — faqat SUPER ADMIN o'zgartiradi (keyinroq AI
   * alohida pullik qism bo'lishi uchun). Default `true` — ishlayotgan
   * korxonada hech narsa o'zgarmaydi. O'chiq bo'lsa model chaqirilmaydi:
   * chat va ovoz rad etiladi, haftalik xulosa shablon bilan ketadi.
   * Modelsiz qismlar («Tahlil», ertalabki xabar) ishlayveradi.
   */
  @Column({ name: 'ai_enabled', type: 'boolean', default: true })
  aiEnabled: boolean;

  /**
   * AI yordamchi orqali PUL amallari (xarajat yozish, qarz to'lovini qabul
   * qilish, to'lov havolasi) — rahbar «Sozlamalar → AI yordamchi» da yoqadi.
   * Standart O'CHIQ (owner 2026-12-07): pul yozuvi qaytarib bo'lmaydigan
   * xato bo'lishi mumkin, korxona o'zi qaror qilsin.
   */
  @Column({ name: 'ai_money_actions', type: 'boolean', default: false })
  aiMoneyActions: boolean;

  /**
   * Shu korxonaning oylik AI hisobi ($) — super admin «qo'shimcha hisob»
   * beradi. `null` — platforma sozlamasidagi umumiy qiymat.
   */
  @Column({
    name: 'ai_monthly_usd',
    type: 'numeric',
    precision: 10,
    scale: 2,
    nullable: true,
  })
  aiMonthlyUsd: string | null;

  /**
   * Shu korxonada bir kishiga kunlik savol maksimumi — super admin beradi.
   * `null` — platforma sozlamasidagi umumiy qiymat; 0 — cheklanmagan.
   */
  @Column({ name: 'ai_daily_user_limit', type: 'int', nullable: true })
  aiDailyUserLimit: number | null;

  /**
   * AI bilan ovozli suhbat: bir kishiga kunlik daqiqa — super admin beradi.
   * 0 — korxonada o'chiq (standart: suhbat daqiqasiga pul turadi).
   */
  @Column({ name: 'ai_talk_minutes', type: 'int', default: 0 })
  aiTalkMinutes: number;

  /**
   * Rol bo'yicha kunlik savol chegarasi — korxona rahbari sozlaydi.
   * Faqat defaultdan FARQ qiladiganlar (`sanitizeAiRoleLimits`).
   */
  @Column({
    name: 'ai_role_limits',
    type: 'jsonb',
    nullable: false,
    default: () => "'{}'::jsonb",
  })
  aiRoleLimits: Record<string, number>;

  @OneToMany(() => User, (user) => user.company)
  users: User[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
