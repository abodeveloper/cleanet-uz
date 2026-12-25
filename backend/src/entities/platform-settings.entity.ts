import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { SnowMode } from '../common/settings/snow-mode';

/** Platforma (SaaS) sozlamalari — bitta qator (id = 'default'). */
@Entity('platform_settings')
export class PlatformSettings {
  @PrimaryColumn({ type: 'varchar', length: 32 })
  id: string;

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

  @Column({
    name: 'telegram_webhook_secret',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  telegramWebhookSecret: string | null;

  /**
   * Google Gemini API kaliti (AI yordamchi). Yangi yozuv shifrlangan
   * (`secret-box.util`), eski ochiq qiymat o'qilaveradi.
   */
  @Column({
    name: 'gemini_api_key',
    type: 'varchar',
    length: 512,
    nullable: true,
  })
  geminiApiKey: string | null;

  /**
   * Yandex Geocoder / Places API kaliti (manzil qidiruvi).
   * Bo‘sh yoki o‘chirilgan bo‘lsa Nominatim (OSM) ishlatiladi.
   */
  @Column({
    name: 'yandex_geocoder_api_key',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  yandexGeocoderApiKey: string | null;

  /**
   * Yandex qidiruvini yoqish/o‘chirish — kalit saqlanadi.
   * Default true: «defaultlar bugungi xatti-harakat».
   */
  @Column({ name: 'yandex_geocoder_enabled', type: 'boolean', default: true })
  yandexGeocoderEnabled: boolean;

  /** Masalan: gemini-3.6-flash */
  @Column({
    name: 'gemini_model',
    type: 'varchar',
    length: 80,
    nullable: true,
  })
  geminiModel: string | null;

  /**
   * AI yordamchi qaysi provayderda ishlaydi:
   * `gemini` | `anthropic` | `deepinfra`.
   * Default `gemini` — «defaultlar bugungi xatti-harakat».
   */
  @Column({
    name: 'llm_provider',
    type: 'varchar',
    length: 20,
    default: 'gemini',
  })
  llmProvider: string;

  /** Anthropic (Claude) API kaliti — shifrlangan (`secret-box.util`). */
  @Column({
    name: 'anthropic_api_key',
    type: 'varchar',
    length: 512,
    nullable: true,
  })
  anthropicApiKey: string | null;

  /** Masalan: claude-opus-5-5 (bo'sh = default). */
  @Column({
    name: 'anthropic_model',
    type: 'varchar',
    length: 80,
    nullable: true,
  })
  anthropicModel: string | null;

  /** DeepInfra API kaliti — shifrlangan (`secret-box.util`). */
  @Column({
    name: 'deepinfra_api_key',
    type: 'varchar',
    length: 512,
    nullable: true,
  })
  deepinfraApiKey: string | null;

  /**
   * DeepInfra model id (erkin): `deepseek-ai/DeepSeek-V4-Flash`,
   * `Qwen/Qwen3.5-27B` … — kodga qotirilmaydi.
   */
  @Column({
    name: 'deepinfra_model',
    type: 'varchar',
    length: 160,
    nullable: true,
  })
  deepinfraModel: string | null;

  /** Azure Speech API kaliti — shifrlangan (`secret-box.util`). */
  @Column({
    name: 'azure_speech_api_key',
    type: 'varchar',
    length: 512,
    nullable: true,
  })
  azureSpeechApiKey: string | null;

  /** Azure Speech region (`eastus`, `westeurope`…). */
  @Column({
    name: 'azure_speech_region',
    type: 'varchar',
    length: 40,
    nullable: true,
  })
  azureSpeechRegion: string | null;

  /** Eskiz.uz API email (platforma OTP SMS). */
  @Column({
    name: 'eskiz_email',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  eskizEmail: string | null;

  /** Eskiz.uz API paroli (web kabinet parolidan farq qilishi mumkin). */
  @Column({
    name: 'eskiz_password',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  eskizPassword: string | null;

  /** Eskiz sender / alpha-name (default 4546). */
  @Column({
    name: 'eskiz_from',
    type: 'varchar',
    length: 32,
    nullable: true,
  })
  eskizFrom: string | null;

  /**
   * SMS'ning umumiy o'chirgichi: o'chiq bo'lsa HECH QANDAY SMS ketmaydi
   * (xodim kodi, mijoz xabari, Kabinet kodi) — Telegram ishlayveradi.
   * Test SMS bundan mustasno (ulanishni tekshirish uchun).
   */
  @Column({ name: 'sms_enabled', type: 'boolean', default: true })
  smsEnabled: boolean;

  /** Korxonaga oyiga mijoz SMS chegarasi (0 — cheklanmagan). */
  @Column({ name: 'sms_monthly_company_limit', type: 'int', default: 300 })
  smsMonthlyCompanyLimit: number;

  /** Reklama SMS'i: Eskiz narxi ustiga Cleanet ustamasi, foiz. */
  @Column({ name: 'sms_promo_markup_pct', type: 'int', default: 20 })
  smsPromoMarkupPct: number;

  /** Korxona SMS balansini bir martada eng kam to'ldirish, so'm. */
  @Column({ name: 'sms_topup_min', type: 'int', default: 100000 })
  smsTopupMin: number;

  /**
   * Umumiy Eskiz balansida doim qoladigan zaxira (so'm): balans shundan
   * past bo'lsa reklama yuborilmaydi, kirish kodlari va xizmat SMS'i ketadi.
   */
  @Column({ name: 'sms_service_reserve', type: 'int', default: 300000 })
  smsServiceReserve: number;

  /**
   * Aksiya SMS'ining bir martalik sovg'asi (so'm): korxona SMS xabarnomani
   * birinchi ochganda, hali jo'natmasi yo'q bo'lsa, balansiga tushadi. 0 — o'chiq.
   */
  @Column({ name: 'sms_promo_gift', type: 'int', default: 20000 })
  smsPromoGift: number;

  /**
   * Bir mijozga 30 kunda ko'pi bilan nechta xabarnoma SMS'i (umumiy; korxonaga
   * alohida — `companies.sms_promo_monthly_max`). Spamga qarshi, qonun emas.
   */
  @Column({ name: 'sms_promo_monthly_max', type: 'int', default: 2 })
  smsPromoMonthlyMax: number;

  /**
   * Korxona SMS balansini Click orqali to'ldirish ochiqmi. Standart O'CHIQ:
   * reklama yuborish yo'li tayyor bo'lmaguncha pul olinmasin.
   */
  @Column({ name: 'sms_topup_enabled', type: 'boolean', default: false })
  smsTopupEnabled: boolean;

  /**
   * Taxmin uchun bir reklama SMS qismining Eskiz narxi (so'm). Eng qimmat
   * operator narxi — yakunda farq QAYTADI, ortiqcha yechilmaydi.
   */
  @Column({ name: 'sms_promo_part_price', type: 'int', default: 370 })
  smsPromoPartPrice: number;

  /**
   * Xizmat SMS'ining (buyurtma xabari, kirish kodi) bir qismi uchun taxminiy
   * Eskiz narxi, so'm. Tekin qismdan keyin balansdan band qilish va rahbarga
   * «taxminan» narx shundan; yakunda Eskiz haqiqiy narxi bilan hisoblanadi.
   */
  @Column({ name: 'sms_service_part_price', type: 'int', default: 170 })
  smsServicePartPrice: number;

  /**
   * Click komissiyasi, foiz (SMS to'ldirishidan). `NULL` — kiritilmagan.
   * Faqat super admin «Foyda» hisobi uchun; korxonaga ta'sir qilmaydi.
   */
  @Column({
    name: 'click_fee_pct',
    type: 'decimal',
    precision: 5,
    scale: 2,
    nullable: true,
  })
  clickFeePct: string | null;

  /**
   * Tashqi webhook bazasi (Telegram, telefoniya, Click).
   * Production: https://api…. Env `PUBLIC_API_BASE_URL` zaxira.
   */
  @Column({
    name: 'public_api_base_url',
    type: 'varchar',
    length: 512,
    nullable: true,
  })
  publicApiBaseUrl: string | null;

  /**
   * Tenant → platforma obuna to‘lovi (Click SHOP API).
   * O‘chirilgan bo‘lsa checkout ochilmaydi (kalitlar saqlansa ham).
   */
  @Column({ name: 'click_enabled', type: 'boolean', default: false })
  clickEnabled: boolean;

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
   * Meta ilovasi (Instagram Direct, reklama) — butun platformaga BITTA,
   * super admin «Sozlamalar → Meta» da kiritadi (Telegram boti kabi).
   * Korxonalar o'z Instagram'ini shu ilova orqali ulaydi.
   */
  @Column({ name: 'meta_app_id', type: 'varchar', length: 64, nullable: true })
  metaAppId: string | null;

  /** App Secret — shifrlangan (`secret-box.util`), ekranga faqat maska. */
  @Column({
    name: 'meta_app_secret',
    type: 'varchar',
    length: 512,
    nullable: true,
  })
  metaAppSecret: string | null;

  /** Unified login konfiguratsiyasi (`config_id`). */
  @Column({
    name: 'meta_login_config_id',
    type: 'varchar',
    length: 64,
    nullable: true,
  })
  metaLoginConfigId: string | null;

  /**
   * Webhook tekshiruv so'zi (`hub.verify_token`) — server o'zi yaratadi,
   * super admin uni Meta panelidagi «Configure webhooks» ga ko'chiradi.
   */
  @Column({
    name: 'meta_webhook_verify_token',
    type: 'varchar',
    length: 64,
    nullable: true,
  })
  metaWebhookVerifyToken: string | null;

  /**
   * Obuna muddati tugagach beriladigan imtiyozli muhlat (kun). Bu davrda
   * tizim to'liq ishlaydi, faqat qizil ogohlantirish chiqadi.
   * Korxona darajasida `companies.grace_days` bilan bekor qilinadi.
   */
  @Column({ name: 'subscription_grace_days', type: 'int', default: 3 })
  subscriptionGraceDays: number;

  /** Tugashiga necha kun qolganda ogohlantirish boshlansin. */
  @Column({ name: 'subscription_warn_days', type: 'int', default: 7 })
  subscriptionWarnDays: number;

  /**
   * Muddati tugagan korxona necha kundan keyin avtomatik arxivlanadi.
   * 0 = avtomatik arxivlash o'chirilgan.
   */
  @Column({ name: 'auto_archive_days', type: 'int', default: 90 })
  autoArchiveDays: number;

  /**
   * Arxivda shuncha kun turgan korxona «tozalashga tayyor» deb belgilanadi.
   * Bu FAQAT ro'yxatga tushiradi — o'chirishni har doim odam tasdiqlaydi.
   */
  @Column({ name: 'purge_after_days', type: 'int', default: 365 })
  purgeAfterDays: number;

  /**
   * Platforma dalillari (obuna amallari va super admin qilgan o'zgarishlar)
   * necha kun saqlanadi. **0 = cheksiz** — standart holat.
   *
   * Ataylab korxonaning `audit_retention_days` idan ALOHIDA: aks holda mijoz
   * o'z sozlamasini pasaytirib, platformaning to'lov/obuna dalilini o'chirib
   * yuborardi. Nizoda kimning gapi to'g'ri ekanini shu yozuvlar hal qiladi.
   */
  @Column({ name: 'platform_audit_retention_days', type: 'int', default: 0 })
  platformAuditRetentionDays: number;

  /**
   * AI savollar jurnali necha kun saqlanadi. **0 = cheksiz.**
   * Standart 7 kun — tahlil uchun yetarli, bazani to‘ldirmaydi.
   */
  @Column({ name: 'ai_assistant_log_retention_days', type: 'int', default: 7 })
  aiAssistantLogRetentionDays: number;

  /**
   * AI sarfi chegaralari (`ai-usage-rules.ts`). 0 — cheklanmagan.
   * O'lchov — SAVOL; oylik $ — sug'urta.
   */
  /**
   * Yangi ochilgan korxonada AI yoqiq turadimi. Standart `true` — bugungi
   * xatti-harakat; AI alohida pullik bo'lsa super admin o'chiradi.
   */
  @Column({ name: 'ai_enabled_for_new', type: 'boolean', default: true })
  aiEnabledForNew: boolean;

  @Column({ name: 'ai_daily_user_limit', type: 'int', default: 30 })
  aiDailyUserLimit: number;

  @Column({
    name: 'ai_monthly_company_usd',
    type: 'numeric',
    precision: 10,
    scale: 2,
    default: 5,
    transformer: { to: (v: number) => v, from: (v: string) => Number(v) },
  })
  aiMonthlyCompanyUsd: number;

  /**
   * SUHBAT modeli narxi — 1 mln token, $. Bo'sh — Claude va DeepInfra uchun
   * rasmiy jadval (`llm-pricing.ts`), Gemini uchun narx noma'lum (oylik $
   * chegara ishlamaydi). Kiritilsa jadvaldan USTUN — faqat suhbat provayderi
   * modellariga (`priceFor`). Qidiruv va ovoz narxi alohida.
   */
  @Column({
    name: 'ai_price_input_per_m',
    type: 'numeric',
    precision: 10,
    scale: 4,
    nullable: true,
    transformer: {
      to: (v: number | null) => v,
      from: (v: string | null) => (v == null ? null : Number(v)),
    },
  })
  aiPriceInputPerM: number | null;

  @Column({
    name: 'ai_price_output_per_m',
    type: 'numeric',
    precision: 10,
    scale: 4,
    nullable: true,
    transformer: {
      to: (v: number | null) => v,
      from: (v: string | null) => (v == null ? null : Number(v)),
    },
  })
  aiPriceOutputPerM: number | null;

  /**
   * Suhbat modeli: keshdan o'qilgan 1 mln kirish tokeni narxi ($). Bo'sh —
   * Claude'da rasmiy (kirishning 10%), boshqasida oddiy kirish narxi.
   */
  @Column({
    name: 'ai_price_cached_input_per_m',
    type: 'numeric',
    precision: 10,
    scale: 4,
    nullable: true,
    transformer: {
      to: (v: number | null) => v,
      from: (v: string | null) => (v == null ? null : Number(v)),
    },
  })
  aiPriceCachedInputPerM: number | null;

  /**
   * Yordamchi ishlari (`ai-tasks.ts`): qidiruv (embedding) va ovoz — har biri
   * o'z provayderi va modeli bilan. `off` — ish o'chiq. Default `gemini` —
   * bugungi xatti-harakat. Model bo'sh — ish uchun standart model.
   */
  @Column({
    name: 'ai_embed_provider',
    type: 'varchar',
    length: 20,
    default: 'gemini',
  })
  aiEmbedProvider: string;

  @Column({
    name: 'ai_embed_model',
    type: 'varchar',
    length: 160,
    nullable: true,
  })
  aiEmbedModel: string | null;

  @Column({
    name: 'ai_speech_provider',
    type: 'varchar',
    length: 20,
    default: 'gemini',
  })
  aiSpeechProvider: string;

  @Column({
    name: 'ai_speech_model',
    type: 'varchar',
    length: 160,
    nullable: true,
  })
  aiSpeechModel: string | null;

  /** Qidiruv modeli narxi — 1 mln kirish tokeni, $ (chiqish yo'q). */
  @Column({
    name: 'ai_embed_price_input_per_m',
    type: 'numeric',
    precision: 10,
    scale: 4,
    nullable: true,
    transformer: {
      to: (v: number | null) => v,
      from: (v: string | null) => (v == null ? null : Number(v)),
    },
  })
  aiEmbedPriceInputPerM: number | null;

  /** Ovoz modeli narxi — 1 mln token, $ (audio kirish va matn chiqish). */
  @Column({
    name: 'ai_speech_price_input_per_m',
    type: 'numeric',
    precision: 10,
    scale: 4,
    nullable: true,
    transformer: {
      to: (v: number | null) => v,
      from: (v: string | null) => (v == null ? null : Number(v)),
    },
  })
  aiSpeechPriceInputPerM: number | null;

  @Column({
    name: 'ai_speech_price_output_per_m',
    type: 'numeric',
    precision: 10,
    scale: 4,
    nullable: true,
    transformer: {
      to: (v: number | null) => v,
      from: (v: string | null) => (v == null ? null : Number(v)),
    },
  })
  aiSpeechPriceOutputPerM: number | null;

  /**
   * TTS (matn → ovoz). Default `off` — tugma yashirin; Azure kaliti
   * bo'lsa `azure` qilib yoqiladi. Model — ovoz nomi (Madina/Sardor).
   */
  @Column({
    name: 'ai_tts_provider',
    type: 'varchar',
    length: 20,
    default: 'off',
  })
  aiTtsProvider: string;

  @Column({
    name: 'ai_tts_model',
    type: 'varchar',
    length: 80,
    nullable: true,
  })
  aiTtsModel: string | null;

  /** TTS narxi — 1 mln belgi, $ (Azure character billing). */
  @Column({
    name: 'ai_tts_price_input_per_m',
    type: 'numeric',
    precision: 10,
    scale: 4,
    nullable: true,
    transformer: {
      to: (v: number | null) => v,
      from: (v: string | null) => (v == null ? null : Number(v)),
    },
  })
  aiTtsPriceInputPerM: number | null;

  /** Yangi korxonaga beriladigan sinov muddati (kun). */
  @Column({ name: 'subscription_trial_days', type: 'int', default: 14 })
  subscriptionTrialDays: number;

  /** /platform sahifasi — texnik yordam telefoni */
  @Column({
    name: 'support_phone',
    type: 'varchar',
    length: 50,
    nullable: true,
  })
  supportPhone: string | null;

  /** /platform sahifasi — savdo telefoni */
  @Column({
    name: 'sales_phone',
    type: 'varchar',
    length: 50,
    nullable: true,
  })
  salesPhone: string | null;

  /** /platform sahifasi — Telegram aloqa (bot emas) */
  @Column({
    name: 'contact_telegram',
    type: 'varchar',
    length: 100,
    nullable: true,
  })
  contactTelegram: string | null;

  /** /platform sahifasi — Telegram kanal (@cleanet_uz) */
  @Column({
    name: 'contact_telegram_channel',
    type: 'varchar',
    length: 100,
    nullable: true,
  })
  contactTelegramChannel: string | null;

  /** /platform sahifasi — elektron pochta */
  @Column({
    name: 'contact_email',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  contactEmail: string | null;

  /** /platform sahifasi — Instagram (@ yoki URL) */
  @Column({
    name: 'contact_instagram',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  contactInstagram: string | null;

  /** /platform sahifasi — Facebook (@ yoki URL) */
  @Column({
    name: 'contact_facebook',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  contactFacebook: string | null;

  /** /platform sahifasi — veb-sayt URL */
  @Column({
    name: 'contact_website',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  contactWebsite: string | null;

  /** Legacy: ish vaqti endi i18n da statik, API orqali o‘zgarmaydi */
  @Column({
    name: 'working_hours',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  workingHours: string | null;

  /** /platform sahifasi — versiya */
  @Column({
    name: 'platform_version',
    type: 'varchar',
    length: 32,
    nullable: true,
  })
  platformVersion: string | null;

  /** Bayram qori: yoqilganmi va davri; `null` — odatiy (`common/settings/snow-mode.ts`). */
  @Column({ name: 'snow_mode', type: 'jsonb', nullable: true })
  snowMode: Partial<SnowMode> | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
