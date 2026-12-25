import { randomBytes } from 'crypto';
import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PlatformSettings } from '../../entities/platform-settings.entity';
import { CompanyAccessService } from '../../common/services/company-access.service';
import {
  isSnowingNow,
  sanitizeSnowMode,
} from '../../common/settings/snow-mode';
import { UpdatePlatformSettingsDto } from './dto/update-platform-settings.dto';
import { openSecret, sealSecret } from '../../common/utils/secret-box.util';
import { getJwtSecret } from '../../config/jwt.config';
import type { AiLimits } from '../ai-assistant/llm/ai-usage-rules';
import {
  AI_TASK_PROVIDERS,
  normalizeTaskChoice,
  platformEngine,
  taskModel,
  type AiEngine,
  type AiSideTask,
  type AiTaskChoice,
  type SideTaskProvider,
} from '../ai-assistant/llm/ai-tasks';
import {
  pricesAfterProviderChange,
  type LlmPrice,
  type LlmPriceSettings,
} from '../ai-assistant/llm/llm-pricing';
import {
  DEFAULT_ANTHROPIC_MODEL,
  DEFAULT_DEEPINFRA_MODEL,
  LLM_PROVIDERS,
  type LlmConfig,
  type LlmProvider,
} from '../ai-assistant/llm/llm.types';

const ROW_ID = 'default';
const DEFAULT_GEMINI_MODEL = 'gemini-3.6-flash';
const DEFAULT_ESKIZ_FROM = '4546';

export type PlatformAboutView = {
  supportPhone: string | null;
  salesPhone: string | null;
  contactTelegram: string | null;
  contactTelegramChannel: string | null;
  contactEmail: string | null;
  contactInstagram: string | null;
  contactFacebook: string | null;
  contactWebsite: string | null;
  platformVersion: string | null;
};

export type TelegramPlatformConfig = {
  token: string | null;
  botUsername: string | null;
  webhookSecret: string | null;
};

export type GeminiPlatformConfig = {
  apiKey: string | null;
  model: string;
};

export type YandexGeocoderConfig = {
  /** O‘chirilgan bo‘lsa null — GeocodeService Nominatimga tushadi. */
  apiKey: string | null;
  enabled: boolean;
};

export type EskizPlatformConfig = {
  email: string | null;
  password: string | null;
  from: string;
};

export type MetaPlatformConfig = {
  appId: string | null;
  appSecret: string | null;
  loginConfigId: string | null;
  verifyToken: string | null;
};

/** Meta panelida ro'yxatga olingan qaytish sahifasi (frontend marshruti). */
export const META_REDIRECT_PATH = '/integrations/instagram/callback';

export type ClickPlatformConfig = {
  enabled: boolean;
  merchantId: string | null;
  serviceId: string | null;
  merchantUserId: string | null;
  secretKey: string | null;
};

@Injectable()
export class PlatformSettingsService {
  private cache: { value: PlatformSettings; expiresAt: number } | null = null;
  private readonly cacheTtlMs = 30_000;

  constructor(
    @InjectRepository(PlatformSettings)
    private readonly repo: Repository<PlatformSettings>,
    private readonly config: ConfigService,
    private readonly companyAccess: CompanyAccessService,
  ) {}

  async getOrCreate(): Promise<PlatformSettings> {
    if (this.cache && this.cache.expiresAt > Date.now()) {
      return this.cache.value;
    }
    let row = await this.repo.findOne({ where: { id: ROW_ID } });
    if (!row) {
      row = await this.repo.save(this.repo.create({ id: ROW_ID }));
    }
    this.cache = { value: row, expiresAt: Date.now() + this.cacheTtlMs };
    return row;
  }

  /** Token/secret ni maskalab qaytaradi (UI uchun). */
  async getPublicView() {
    const row = await this.getOrCreate();
    const envFallback = this.envTelegram();
    const token = row.telegramBotToken || envFallback.token;
    const username = row.telegramBotUsername || envFallback.botUsername;
    const secret = row.telegramWebhookSecret || envFallback.webhookSecret;

    const geminiEnv = this.envGemini();
    const geminiKey = this.open(row.geminiApiKey) || geminiEnv.apiKey;
    const geminiModel =
      row.geminiModel?.trim() || geminiEnv.model || DEFAULT_GEMINI_MODEL;
    const anthropicEnv = this.envAnthropic();
    const anthropicKey = this.open(row.anthropicApiKey) || anthropicEnv.apiKey;
    const deepinfraEnv = this.envDeepinfra();
    const deepinfraKey = this.open(row.deepinfraApiKey) || deepinfraEnv.apiKey;
    const azureEnv = this.envAzureSpeech();
    const azureKey = this.open(row.azureSpeechApiKey) || azureEnv.apiKey;
    const azureRegion =
      row.azureSpeechRegion?.trim() || azureEnv.region || null;

    const eskizEnv = this.envEskiz();
    const eskizEmail = row.eskizEmail?.trim() || eskizEnv.email;
    const eskizPassword = row.eskizPassword?.trim() || eskizEnv.password;
    const eskizFrom =
      row.eskizFrom?.trim() || eskizEnv.from || DEFAULT_ESKIZ_FROM;
    const eskizConfigured = Boolean(eskizEmail && eskizPassword);

    const publicApiBaseUrl = await this.getPublicApiBaseUrl();
    const usingPublicApiEnvFallback =
      !row.publicApiBaseUrl?.trim() && Boolean(this.envPublicApiBaseUrl());

    return {
      telegramBotUsername: username,
      telegramBotTokenConfigured: Boolean(token),
      telegramBotTokenHint: token ? this.mask(token) : null,
      telegramWebhookSecretConfigured: Boolean(secret),
      telegramWebhookSecretHint: secret ? this.mask(secret) : null,
      usingEnvFallback: !row.telegramBotToken && Boolean(envFallback.token),
      publicApiBaseUrl,
      usingPublicApiEnvFallback,
      geminiApiKeyConfigured: Boolean(geminiKey),
      geminiApiKeyHint: geminiKey ? this.mask(geminiKey) : null,
      geminiModel,
      usingGeminiEnvFallback: !row.geminiApiKey && Boolean(geminiEnv.apiKey),
      llmProvider: this.provider(row),
      anthropicApiKeyConfigured: Boolean(anthropicKey),
      anthropicApiKeyHint: anthropicKey ? this.mask(anthropicKey) : null,
      anthropicModel:
        row.anthropicModel?.trim() ||
        anthropicEnv.model ||
        DEFAULT_ANTHROPIC_MODEL,
      usingAnthropicEnvFallback:
        !row.anthropicApiKey && Boolean(anthropicEnv.apiKey),
      deepinfraApiKeyConfigured: Boolean(deepinfraKey),
      deepinfraApiKeyHint: deepinfraKey ? this.mask(deepinfraKey) : null,
      deepinfraModel:
        row.deepinfraModel?.trim() ||
        deepinfraEnv.model ||
        DEFAULT_DEEPINFRA_MODEL,
      usingDeepinfraEnvFallback:
        !row.deepinfraApiKey && Boolean(deepinfraEnv.apiKey),
      azureSpeechApiKeyConfigured: Boolean(azureKey),
      azureSpeechApiKeyHint: azureKey ? this.mask(azureKey) : null,
      azureSpeechRegion: azureRegion,
      usingAzureSpeechEnvFallback:
        !row.azureSpeechApiKey && Boolean(azureEnv.apiKey),
      ...this.yandexGeocoderPublicFields(row),
      eskizEmail: eskizEmail || null,
      eskizFrom,
      eskizConfigured,
      eskizPasswordHint: eskizPassword ? this.mask(eskizPassword) : null,
      usingEskizEnvFallback:
        !row.eskizEmail &&
        !row.eskizPassword &&
        Boolean(eskizEnv.email && eskizEnv.password),
      smsMonthlyCompanyLimit: row.smsMonthlyCompanyLimit,
      smsEnabled: row.smsEnabled !== false,
      smsPromoMarkupPct: row.smsPromoMarkupPct ?? 20,
      smsTopupMin: row.smsTopupMin ?? 100000,
      smsServiceReserve: row.smsServiceReserve ?? 300000,
      smsPromoGift: row.smsPromoGift ?? 20000,
      smsPromoMonthlyMax: row.smsPromoMonthlyMax ?? 2,
      smsTopupEnabled: row.smsTopupEnabled === true,
      smsPromoPartPrice: row.smsPromoPartPrice ?? 370,
      smsServicePartPrice: row.smsServicePartPrice ?? 170,
      clickFeePct: row.clickFeePct == null ? null : Number(row.clickFeePct),
      ...(await this.clickPublicFields(row)),
      ...(await this.metaPublicFields(row)),
      ...this.resolveContacts(row),
      subscriptionTrialDays: row.subscriptionTrialDays,
      subscriptionWarnDays: row.subscriptionWarnDays,
      subscriptionGraceDays: row.subscriptionGraceDays,
      autoArchiveDays: row.autoArchiveDays,
      purgeAfterDays: row.purgeAfterDays,
      platformAuditRetentionDays: row.platformAuditRetentionDays,
      aiAssistantLogRetentionDays: row.aiAssistantLogRetentionDays,
      aiDailyUserLimit: row.aiDailyUserLimit,
      aiEnabledForNew: row.aiEnabledForNew !== false,
      aiMonthlyCompanyUsd: row.aiMonthlyCompanyUsd,
      aiPriceInputPerM: row.aiPriceInputPerM,
      aiPriceOutputPerM: row.aiPriceOutputPerM,
      aiPriceCachedInputPerM: row.aiPriceCachedInputPerM,
      aiSpeechPriceInputPerM: row.aiSpeechPriceInputPerM,
      aiSpeechPriceOutputPerM: row.aiSpeechPriceOutputPerM,
      aiEmbedPriceInputPerM: row.aiEmbedPriceInputPerM,
      aiTtsPriceInputPerM: row.aiTtsPriceInputPerM,
      // Ishlar: tanlov, amaldagi model va holat (kalit bormi).
      aiTasks: await this.aiTasksView(row),
      snowMode: sanitizeSnowMode(row.snowMode),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  /** /platform sahifasi — barcha autentifikatsiyadan o'tgan foydalanuvchilar uchun. */
  async getAboutView(): Promise<PlatformAboutView> {
    const row = await this.getOrCreate();
    return this.resolveContacts(row);
  }

  /** Bayram qori bugun yog'adimi — hamma ekran uchun bitta javob. */
  async isSnowing(): Promise<boolean> {
    return isSnowingNow((await this.getOrCreate()).snowMode);
  }

  async update(dto: UpdatePlatformSettingsDto) {
    const row = await this.getOrCreate();

    if (dto.telegramBotUsername !== undefined) {
      const u = dto.telegramBotUsername?.trim().replace(/^@/, '') || null;
      row.telegramBotUsername = u;
    }
    if (dto.telegramBotToken !== undefined) {
      const t = dto.telegramBotToken?.trim() || null;
      // Bo'sh string — o'chirish; undefined emas, lekin "unchanged" uchun null yubormaymiz
      if (dto.telegramBotToken === '') {
        row.telegramBotToken = null;
      } else if (t && !t.includes('•') && !t.includes('*')) {
        row.telegramBotToken = t;
      }
    }
    if (dto.telegramWebhookSecret !== undefined) {
      if (dto.telegramWebhookSecret === '') {
        row.telegramWebhookSecret = null;
      } else {
        const s = dto.telegramWebhookSecret.trim();
        if (s && !s.includes('•') && !s.includes('*')) {
          row.telegramWebhookSecret = s;
        }
      }
    }
    if (dto.geminiApiKey !== undefined) {
      if (dto.geminiApiKey === '') {
        row.geminiApiKey = null;
      } else {
        const k = dto.geminiApiKey.trim();
        if (k && !k.includes('•') && !k.includes('*')) {
          row.geminiApiKey = this.seal(k);
        }
      }
    }
    if (dto.geminiModel !== undefined) {
      const m = dto.geminiModel?.trim() || null;
      row.geminiModel = m;
    }
    if (dto.llmProvider !== undefined) {
      const before = this.provider(row);
      row.llmProvider = dto.llmProvider;
      this.movePriceOnProviderChange(row, before);
    }
    if (dto.anthropicApiKey !== undefined) {
      if (dto.anthropicApiKey === '') {
        row.anthropicApiKey = null;
      } else {
        const k = dto.anthropicApiKey.trim();
        if (k && !k.includes('•') && !k.includes('*')) {
          row.anthropicApiKey = this.seal(k);
        }
      }
    }
    if (dto.anthropicModel !== undefined) {
      row.anthropicModel = dto.anthropicModel?.trim() || null;
    }
    if (dto.deepinfraApiKey !== undefined) {
      if (dto.deepinfraApiKey === '') {
        row.deepinfraApiKey = null;
      } else {
        const k = dto.deepinfraApiKey.trim();
        if (k && !k.includes('•') && !k.includes('*')) {
          row.deepinfraApiKey = this.seal(k);
        }
      }
    }
    if (dto.azureSpeechApiKey !== undefined) {
      if (dto.azureSpeechApiKey === '') {
        row.azureSpeechApiKey = null;
      } else {
        const k = dto.azureSpeechApiKey.trim();
        if (k && !k.includes('•') && !k.includes('*')) {
          row.azureSpeechApiKey = this.seal(k);
        }
      }
    }
    if (dto.azureSpeechRegion !== undefined) {
      row.azureSpeechRegion = dto.azureSpeechRegion?.trim() || null;
    }
    if (dto.deepinfraModel !== undefined) {
      row.deepinfraModel = dto.deepinfraModel?.trim() || null;
    }
    if (dto.yandexGeocoderApiKey !== undefined) {
      if (dto.yandexGeocoderApiKey === '') {
        row.yandexGeocoderApiKey = null;
      } else {
        const k = dto.yandexGeocoderApiKey.trim();
        if (k && !k.includes('•') && !k.includes('*')) {
          row.yandexGeocoderApiKey = k;
        }
      }
    }
    if (dto.yandexGeocoderEnabled !== undefined) {
      row.yandexGeocoderEnabled = Boolean(dto.yandexGeocoderEnabled);
    }
    if (dto.eskizEmail !== undefined) {
      row.eskizEmail = this.normalizeOptionalText(dto.eskizEmail, 255);
    }
    if (dto.eskizPassword !== undefined) {
      if (dto.eskizPassword === '') {
        row.eskizPassword = null;
      } else {
        const p = dto.eskizPassword.trim();
        if (p && !p.includes('•') && !p.includes('*')) {
          row.eskizPassword = p;
        }
      }
    }
    if (dto.eskizFrom !== undefined) {
      const from = dto.eskizFrom?.trim() || null;
      row.eskizFrom = from;
    }
    if (dto.smsMonthlyCompanyLimit !== undefined) {
      row.smsMonthlyCompanyLimit = Math.max(0, dto.smsMonthlyCompanyLimit);
    }
    if (dto.smsEnabled !== undefined) row.smsEnabled = dto.smsEnabled;
    if (dto.smsPromoMarkupPct !== undefined) {
      row.smsPromoMarkupPct = Math.min(500, Math.max(0, dto.smsPromoMarkupPct));
    }
    if (dto.smsTopupMin !== undefined)
      row.smsTopupMin = Math.max(1000, dto.smsTopupMin);
    if (dto.smsServiceReserve !== undefined) {
      row.smsServiceReserve = Math.max(0, dto.smsServiceReserve);
    }
    if (dto.smsPromoMonthlyMax !== undefined) {
      row.smsPromoMonthlyMax = Math.min(
        30,
        Math.max(1, dto.smsPromoMonthlyMax),
      );
    }
    if (dto.smsPromoGift !== undefined) {
      row.smsPromoGift = Math.max(0, dto.smsPromoGift);
    }
    if (dto.smsTopupEnabled !== undefined)
      row.smsTopupEnabled = dto.smsTopupEnabled;
    if (dto.smsPromoPartPrice !== undefined) {
      row.smsPromoPartPrice = Math.max(1, dto.smsPromoPartPrice);
    }
    if (dto.smsServicePartPrice !== undefined) {
      row.smsServicePartPrice = Math.max(1, dto.smsServicePartPrice);
    }
    if (dto.clickFeePct !== undefined) {
      row.clickFeePct =
        dto.clickFeePct == null
          ? null
          : Math.min(20, Math.max(0, dto.clickFeePct)).toFixed(2);
    }
    if (dto.publicApiBaseUrl !== undefined) {
      if (dto.publicApiBaseUrl === '') {
        row.publicApiBaseUrl = null;
      } else {
        row.publicApiBaseUrl = this.normalizePublicApiBaseUrl(
          dto.publicApiBaseUrl,
        );
      }
    }
    if (dto.clickEnabled !== undefined) {
      row.clickEnabled = Boolean(dto.clickEnabled);
    }
    if (dto.clickMerchantId !== undefined) {
      row.clickMerchantId = this.normalizeOptionalText(dto.clickMerchantId, 64);
    }
    if (dto.clickServiceId !== undefined) {
      row.clickServiceId = this.normalizeOptionalText(dto.clickServiceId, 64);
    }
    if (dto.clickMerchantUserId !== undefined) {
      row.clickMerchantUserId = this.normalizeOptionalText(
        dto.clickMerchantUserId,
        64,
      );
    }
    if (dto.clickSecretKey !== undefined) {
      if (dto.clickSecretKey === '') {
        row.clickSecretKey = null;
      } else {
        const k = dto.clickSecretKey.trim();
        if (k && !k.includes('•') && !k.includes('*')) {
          row.clickSecretKey = k;
        }
      }
    }

    if (dto.metaAppId !== undefined) {
      row.metaAppId = this.normalizeOptionalText(dto.metaAppId, 64);
    }
    if (dto.metaLoginConfigId !== undefined) {
      row.metaLoginConfigId = this.normalizeOptionalText(
        dto.metaLoginConfigId,
        64,
      );
    }
    if (dto.metaAppSecret !== undefined) {
      if (dto.metaAppSecret === '') {
        row.metaAppSecret = null;
      } else {
        const k = dto.metaAppSecret.trim();
        if (k && !k.includes('•') && !k.includes('*')) {
          row.metaAppSecret = this.seal(k);
        }
      }
    }
    // Tekshiruv so'zi Meta ilovasi kiritilganda o'zi paydo bo'ladi.
    if (
      dto.metaRegenerateVerifyToken ||
      (row.metaAppId && !row.metaWebhookVerifyToken)
    ) {
      row.metaWebhookVerifyToken = randomBytes(18).toString('base64url');
    }

    if (dto.supportPhone !== undefined) {
      row.supportPhone = this.normalizeOptionalText(dto.supportPhone, 50);
    }
    if (dto.salesPhone !== undefined) {
      row.salesPhone = this.normalizeOptionalText(dto.salesPhone, 50);
    }
    if (dto.contactTelegram !== undefined) {
      const handle = dto.contactTelegram?.trim().replace(/^@/, '') || null;
      row.contactTelegram = handle ? `@${handle}` : null;
    }
    if (dto.contactTelegramChannel !== undefined) {
      const handle =
        dto.contactTelegramChannel?.trim().replace(/^@/, '') || null;
      row.contactTelegramChannel = handle ? `@${handle}` : null;
    }
    if (dto.contactEmail !== undefined) {
      row.contactEmail = this.normalizeOptionalText(dto.contactEmail, 255);
    }
    if (dto.contactInstagram !== undefined) {
      row.contactInstagram = this.normalizeOptionalText(
        dto.contactInstagram,
        255,
      );
    }
    if (dto.contactFacebook !== undefined) {
      row.contactFacebook = this.normalizeOptionalText(
        dto.contactFacebook,
        255,
      );
    }
    if (dto.contactWebsite !== undefined) {
      row.contactWebsite = this.normalizeOptionalText(dto.contactWebsite, 255);
    }
    if (dto.platformVersion !== undefined) {
      row.platformVersion = this.normalizeOptionalText(dto.platformVersion, 32);
    }

    // Obuna qoidalari — raqamli, oddiy o'zlashtirish.
    for (const field of [
      'subscriptionTrialDays',
      'subscriptionWarnDays',
      'subscriptionGraceDays',
      'autoArchiveDays',
      'purgeAfterDays',
      'platformAuditRetentionDays',
      'aiAssistantLogRetentionDays',
      'aiDailyUserLimit',
      'aiMonthlyCompanyUsd',
    ] as const) {
      const value = dto[field];
      if (value !== undefined) {
        row[field] = value;
      }
    }

    if (dto.aiEnabledForNew !== undefined) {
      row.aiEnabledForNew = dto.aiEnabledForNew;
    }
    // Narx: ikkalasi birga — biri bo'lsa ikkinchisisiz narx yarim bo'lardi.
    if (
      dto.aiPriceInputPerM !== undefined ||
      dto.aiPriceOutputPerM !== undefined
    ) {
      const input = dto.aiPriceInputPerM ?? null;
      const output = dto.aiPriceOutputPerM ?? null;
      const both = input != null && output != null;
      row.aiPriceInputPerM = both ? input : null;
      row.aiPriceOutputPerM = both ? output : null;
      if (!both) row.aiPriceCachedInputPerM = null;
    }
    // Kesh narxi — ixtiyoriy, asosiy narxsiz ma'nosiz.
    if (dto.aiPriceCachedInputPerM !== undefined) {
      row.aiPriceCachedInputPerM =
        row.aiPriceInputPerM != null ? dto.aiPriceCachedInputPerM : null;
    }
    if (
      dto.aiSpeechPriceInputPerM !== undefined ||
      dto.aiSpeechPriceOutputPerM !== undefined
    ) {
      const input = dto.aiSpeechPriceInputPerM ?? null;
      const output = dto.aiSpeechPriceOutputPerM ?? null;
      const both = input != null && output != null;
      row.aiSpeechPriceInputPerM = both ? input : null;
      row.aiSpeechPriceOutputPerM = both ? output : null;
    }
    if (dto.aiEmbedPriceInputPerM !== undefined) {
      row.aiEmbedPriceInputPerM = dto.aiEmbedPriceInputPerM ?? null;
    }
    // Ishlar: ish qila olmaydigan provayder (Claude — qidiruv) saqlanmaydi.
    if (dto.aiEmbedProvider !== undefined) {
      row.aiEmbedProvider = this.checkedChoice('embed', dto.aiEmbedProvider);
    }
    if (dto.aiEmbedModel !== undefined) {
      row.aiEmbedModel = dto.aiEmbedModel?.trim() || null;
    }
    if (dto.aiSpeechProvider !== undefined) {
      row.aiSpeechProvider = this.checkedChoice('speech', dto.aiSpeechProvider);
    }
    if (dto.aiSpeechModel !== undefined) {
      row.aiSpeechModel = dto.aiSpeechModel?.trim() || null;
    }
    if (dto.aiTtsProvider !== undefined) {
      row.aiTtsProvider = this.checkedChoice('tts', dto.aiTtsProvider);
    }
    if (dto.aiTtsModel !== undefined) {
      row.aiTtsModel = dto.aiTtsModel?.trim() || null;
    }
    if (dto.aiTtsPriceInputPerM !== undefined) {
      row.aiTtsPriceInputPerM = dto.aiTtsPriceInputPerM ?? null;
    }
    if (dto.snowMode !== undefined) {
      row.snowMode = sanitizeSnowMode(dto.snowMode);
    }

    await this.repo.save(row);
    this.cache = null;
    // Obuna qoidalari `CompanyAccessService` da alohida keshlanadi —
    // aks holda o'zgarish bir daqiqagacha kuchga kirmasdi.
    this.companyAccess.invalidatePlatform();
    return this.getPublicView();
  }

  /** Runtime: DB birinchi, env zaxira. */
  async getTelegramConfig(): Promise<TelegramPlatformConfig> {
    const row = await this.getOrCreate();
    const env = this.envTelegram();
    return {
      token: row.telegramBotToken?.trim() || env.token,
      botUsername: row.telegramBotUsername?.trim() || env.botUsername,
      webhookSecret: row.telegramWebhookSecret?.trim() || env.webhookSecret,
    };
  }

  /** Runtime: DB birinchi, env zaxira. */
  async getGeminiConfig(): Promise<GeminiPlatformConfig> {
    const row = await this.getOrCreate();
    const env = this.envGemini();
    return {
      apiKey: this.open(row.geminiApiKey) || env.apiKey,
      model: row.geminiModel?.trim() || env.model || DEFAULT_GEMINI_MODEL,
    };
  }

  /** Yangi ochilgan korxonada AI yoqiq turadimi. */
  async aiEnabledForNew(): Promise<boolean> {
    const row = await this.getOrCreate();
    return row.aiEnabledForNew !== false;
  }

  /** AI sarfi chegaralari va narx sozlamasi (`AiUsageService`). */
  async getAiLimits(): Promise<{
    limits: AiLimits;
    prices: LlmPriceSettings;
  }> {
    const row = await this.getOrCreate();
    const engines = await this.platformEngines(row);
    return {
      limits: {
        dailyUser: row.aiDailyUserLimit,
        monthlyCompanyUsd: Number(row.aiMonthlyCompanyUsd) || 0,
      },
      prices: {
        chat: {
          provider: this.provider(row),
          price: this.chatPrice(row),
        },
        embed: {
          model: engines.embed?.model ?? null,
          price: this.price(row.aiEmbedPriceInputPerM, 0),
        },
        speech: {
          model: engines.speech?.model ?? null,
          price: this.price(
            row.aiSpeechPriceInputPerM,
            row.aiSpeechPriceOutputPerM,
          ),
        },
        tts: {
          model: engines.tts?.model ?? null,
          price: this.price(row.aiTtsPriceInputPerM, 0),
        },
      },
    };
  }

  /**
   * Bitta maydon ham yetadi: ikkinchisi shu qiymatga teng deb olinadi —
   * faqat kirish 0.03 kiritib chiqishni bo‘sh qoldirish «narx yo‘q» bo‘lib,
   * jami $0 ko‘rsatardi.
   */
  /** Suhbat narxi kesh narxi bilan (kiritilgan bo'lsa). */
  private chatPrice(row: PlatformSettings): LlmPrice | null {
    const base = this.price(row.aiPriceInputPerM, row.aiPriceOutputPerM);
    if (!base) return null;
    return row.aiPriceCachedInputPerM == null
      ? base
      : { ...base, cachedInputPerM: Number(row.aiPriceCachedInputPerM) };
  }

  private price(input: number | null, output: number | null): LlmPrice | null {
    if (input == null && output == null) return null;
    return {
      inputPerM: Number(input ?? output),
      outputPerM: Number(output ?? input),
    };
  }

  /**
   * AI yordamchi uchun tanlangan provayder. Tanlangan provayderning kaliti
   * yo'q bo'lsa — `null` (yordamchi «sozlanmagan» deydi): jimgina boshqa
   * provayderga o'tish super admin tanlovini aylanib o'tgan bo'lardi.
   */
  async getLlmConfig(): Promise<LlmConfig | null> {
    const row = await this.getOrCreate();
    const keys = await this.providerKeys(row);
    const models = await this.chatModels(row);
    const provider = this.provider(row);
    const apiKey = keys[provider];
    if (!apiKey) return null;
    const engines = await this.platformEngines(row);
    return {
      provider,
      apiKey,
      model: models[provider],
      embed: engines.embed,
      speech: engines.speech,
      tts: engines.tts,
      talk: keys.gemini ? { apiKey: keys.gemini } : null,
      keySource: 'platform',
    };
  }

  /** Platforma kalitlari — DB birinchi, env zaxira (LLM + Azure Speech). */
  private async providerKeys(
    row: PlatformSettings,
  ): Promise<Partial<Record<SideTaskProvider, string | null>>> {
    const gemini = await this.getGeminiConfig();
    const azure = this.envAzureSpeech();
    return {
      gemini: gemini.apiKey || null,
      anthropic:
        this.open(row.anthropicApiKey) || this.envAnthropic().apiKey || null,
      deepinfra:
        this.open(row.deepinfraApiKey) || this.envDeepinfra().apiKey || null,
      azure: this.open(row.azureSpeechApiKey) || azure.apiKey || null,
    };
  }

  private azureRegions(
    row: PlatformSettings,
  ): Partial<Record<SideTaskProvider, string | null>> {
    const env = this.envAzureSpeech();
    return {
      azure: row.azureSpeechRegion?.trim() || env.region || null,
    };
  }

  private async chatModels(
    row: PlatformSettings,
  ): Promise<Record<LlmProvider, string>> {
    const gemini = await this.getGeminiConfig();
    return {
      gemini: gemini.model,
      anthropic:
        row.anthropicModel?.trim() ||
        this.envAnthropic().model ||
        DEFAULT_ANTHROPIC_MODEL,
      deepinfra:
        row.deepinfraModel?.trim() ||
        this.envDeepinfra().model ||
        DEFAULT_DEEPINFRA_MODEL,
    };
  }

  /** Qidiruv / STT / TTS — tanlangan provayder kaliti bo'lsa, aks holda o'chiq. */
  private async platformEngines(
    row: PlatformSettings,
  ): Promise<{
    embed: AiEngine | null;
    speech: AiEngine | null;
    tts: AiEngine | null;
  }> {
    const keys = await this.providerKeys(row);
    const models = await this.chatModels(row);
    const regions = this.azureRegions(row);
    return {
      embed: platformEngine(
        'embed',
        normalizeTaskChoice('embed', row.aiEmbedProvider),
        row.aiEmbedModel,
        keys,
        models,
        regions,
      ),
      speech: platformEngine(
        'speech',
        normalizeTaskChoice('speech', row.aiSpeechProvider),
        row.aiSpeechModel,
        keys,
        models,
        regions,
      ),
      tts: platformEngine(
        'tts',
        // Default `off` — tugma yashirin; Azure kaliti bo‘lsa admin yoqadi.
        normalizeTaskChoice('tts', row.aiTtsProvider ?? 'off'),
        row.aiTtsModel,
        keys,
        models,
        regions,
      ),
    };
  }

  /** Sozlama ekrani: har ish — tanlov, amaldagi model, ishlayaptimi. */
  private async aiTasksView(row: PlatformSettings) {
    const keys = await this.providerKeys(row);
    const models = await this.chatModels(row);
    const regions = this.azureRegions(row);
    const provider = this.provider(row);
    const side = (task: AiSideTask, raw: string, saved: string | null) => {
      const choice = normalizeTaskChoice(task, raw);
      const chatFallback =
        choice === 'off' || choice === 'azure'
          ? ''
          : (models[choice as LlmProvider] ?? '');
      const ready =
        choice !== 'off' &&
        Boolean(keys[choice]) &&
        (choice !== 'azure' || Boolean(regions.azure));
      return {
        provider: choice,
        model:
          choice === 'off' ? null : taskModel(task, choice, saved, chatFallback),
        savedModel: saved,
        ready,
        providers: AI_TASK_PROVIDERS[task],
      };
    };
    return {
      chat: {
        provider,
        model: models[provider],
        ready: Boolean(keys[provider]),
      },
      embed: side('embed', row.aiEmbedProvider, row.aiEmbedModel),
      speech: side('speech', row.aiSpeechProvider, row.aiSpeechModel),
      tts: side('tts', row.aiTtsProvider ?? 'off', row.aiTtsModel),
    };
  }

  private checkedChoice(task: AiSideTask, raw: string): AiTaskChoice {
    const choice = normalizeTaskChoice(task, raw);
    if (choice !== raw) {
      throw new BadRequestException(
        task === 'embed'
          ? 'Bu provayder qidiruvni (embedding) qila olmaydi.'
          : task === 'tts'
            ? 'Bu provayder matnni ovozga aylantira olmaydi.'
            : 'Bu provayder ovozni matnga aylantira olmaydi.',
      );
    }
    return choice;
  }

  /**
   * Manzil qidiruvi: Yandex kaliti (DB yoki env).
   * O‘chirilgan yoki bo‘sh → GeocodeService Nominatimga tushadi (kalit saqlanadi).
   */
  async getYandexGeocoderConfig(): Promise<YandexGeocoderConfig> {
    const row = await this.getOrCreate();
    const enabled = row.yandexGeocoderEnabled !== false;
    const stored = row.yandexGeocoderApiKey?.trim() || this.envYandexGeocoder();
    return {
      enabled,
      apiKey: enabled ? stored : null,
    };
  }

  /** Runtime: DB birinchi, env zaxira. Telegram/telefoniya webhook bazasi. */
  async getPublicApiBaseUrl(): Promise<string | null> {
    const row = await this.getOrCreate();
    const fromDb = this.stripTrailingSlash(row.publicApiBaseUrl);
    if (fromDb) return fromDb;
    return this.envPublicApiBaseUrl();
  }

  /** SMS'ning umumiy o'chirgichi (super admin). */
  async isSmsEnabled(): Promise<boolean> {
    const row = await this.getOrCreate();
    return row.smsEnabled !== false;
  }

  /** SMS balansi qoidalari (reklama va tekin qismdan keyingi xizmat SMS'i). */
  async getSmsBalanceConfig() {
    const row = await this.getOrCreate();
    return {
      markupPct: Math.max(0, row.smsPromoMarkupPct ?? 20),
      topupMin: Math.max(1000, row.smsTopupMin ?? 100000),
      serviceReserve: Math.max(0, row.smsServiceReserve ?? 300000),
      promoGift: Math.max(0, row.smsPromoGift ?? 20000),
      topupEnabled: row.smsTopupEnabled === true,
      partPrice: Math.max(1, row.smsPromoPartPrice ?? 370),
      servicePartPrice: Math.max(1, row.smsServicePartPrice ?? 170),
      /** Click komissiyasi, foiz; `null` — kiritilmagan. */
      clickFeePct: row.clickFeePct == null ? null : Number(row.clickFeePct),
    };
  }

  /** Bir mijozga 30 kunda nechta xabarnoma SMS'i — umumiy (korxonaniki ustun). */
  async getPromoMonthlyMax(): Promise<number> {
    const row = await this.getOrCreate();
    return Math.min(30, Math.max(1, row.smsPromoMonthlyMax ?? 2));
  }

  async getSmsMonthlyCompanyLimit(): Promise<number> {
    const row = await this.getOrCreate();
    return Math.max(0, row.smsMonthlyCompanyLimit ?? 0);
  }

  /** Runtime: DB birinchi, env zaxira. Platforma OTP SMS. */
  async getEskizConfig(): Promise<EskizPlatformConfig> {
    const row = await this.getOrCreate();
    const env = this.envEskiz();
    return {
      email: row.eskizEmail?.trim() || env.email,
      password: row.eskizPassword?.trim() || env.password,
      from: row.eskizFrom?.trim() || env.from || DEFAULT_ESKIZ_FROM,
    };
  }

  /** Runtime: DB birinchi, env zaxira. Tenant obuna to‘lovi (Click). */
  async getClickConfig(): Promise<ClickPlatformConfig> {
    const row = await this.getOrCreate();
    const env = this.envClick();
    return {
      enabled: row.clickEnabled,
      merchantId: row.clickMerchantId?.trim() || env.merchantId,
      serviceId: row.clickServiceId?.trim() || env.serviceId,
      merchantUserId: row.clickMerchantUserId?.trim() || env.merchantUserId,
      secretKey: row.clickSecretKey?.trim() || env.secretKey,
    };
  }

  /** Click to‘liq sozlangan va yoqilganmi (checkout uchun). */
  async isClickCheckoutReady(): Promise<boolean> {
    const cfg = await this.getClickConfig();
    return Boolean(
      cfg.enabled && cfg.merchantId && cfg.serviceId && cfg.secretKey,
    );
  }

  invalidateCache() {
    this.cache = null;
  }

  private async clickPublicFields(row: PlatformSettings) {
    const env = this.envClick();
    const merchantId = row.clickMerchantId?.trim() || env.merchantId;
    const serviceId = row.clickServiceId?.trim() || env.serviceId;
    const merchantUserId =
      row.clickMerchantUserId?.trim() || env.merchantUserId;
    const secretKey = row.clickSecretKey?.trim() || env.secretKey;
    const configured = Boolean(merchantId && serviceId && secretKey);
    const publicApiBaseUrl = await this.getPublicApiBaseUrl();
    return {
      clickEnabled: row.clickEnabled,
      clickConfigured: configured,
      clickMerchantId: merchantId || null,
      clickServiceId: serviceId || null,
      clickMerchantUserId: merchantUserId || null,
      clickSecretKeyHint: secretKey ? this.mask(secretKey) : null,
      usingClickEnvFallback:
        !row.clickMerchantId &&
        !row.clickServiceId &&
        !row.clickSecretKey &&
        Boolean(env.merchantId && env.serviceId && env.secretKey),
      clickWebhookUrl: publicApiBaseUrl
        ? `${publicApiBaseUrl}/click/webhook`
        : null,
    };
  }

  /** Runtime: Meta ilovasi (Instagram). Faqat bazadan — super admin kiritadi. */
  async getMetaConfig(): Promise<MetaPlatformConfig> {
    const row = await this.getOrCreate();
    return {
      appId: row.metaAppId?.trim() || null,
      appSecret: this.open(row.metaAppSecret),
      loginConfigId: row.metaLoginConfigId?.trim() || null,
      verifyToken: row.metaWebhookVerifyToken?.trim() || null,
    };
  }

  private async metaPublicFields(row: PlatformSettings) {
    const secret = this.open(row.metaAppSecret);
    const publicApiBaseUrl = await this.getPublicApiBaseUrl();
    const frontend = this.stripTrailingSlash(
      this.config.get<string>('FRONTEND_URL') ?? null,
    );
    return {
      metaAppId: row.metaAppId?.trim() || null,
      metaLoginConfigId: row.metaLoginConfigId?.trim() || null,
      metaAppSecretHint: secret ? this.mask(secret) : null,
      metaConfigured: Boolean(row.metaAppId?.trim() && secret),
      // Meta panelidagi «Configure webhooks» ga ko'chiriladi.
      metaWebhookVerifyToken: row.metaWebhookVerifyToken?.trim() || null,
      metaWebhookUrl: publicApiBaseUrl
        ? `${publicApiBaseUrl}/meta/webhook`
        : null,
      metaRedirectUrl: frontend ? `${frontend}${META_REDIRECT_PATH}` : null,
    };
  }

  private envClick(): {
    merchantId: string | null;
    serviceId: string | null;
    merchantUserId: string | null;
    secretKey: string | null;
  } {
    return {
      merchantId: this.config.get<string>('CLICK_MERCHANT_ID')?.trim() || null,
      serviceId: this.config.get<string>('CLICK_SERVICE_ID')?.trim() || null,
      merchantUserId:
        this.config.get<string>('CLICK_MERCHANT_USER_ID')?.trim() || null,
      secretKey: this.config.get<string>('CLICK_SECRET_KEY')?.trim() || null,
    };
  }

  private envTelegram(): TelegramPlatformConfig {
    return {
      token: this.config.get<string>('TELEGRAM_BOT_TOKEN')?.trim() || null,
      botUsername:
        this.config.get<string>('TELEGRAM_BOT_USERNAME')?.trim() || null,
      webhookSecret:
        this.config.get<string>('TELEGRAM_WEBHOOK_SECRET')?.trim() || null,
    };
  }

  /** Provayder almashsa narx eski modelda qoladi — `pricesAfterProviderChange`. */
  private movePriceOnProviderChange(
    row: PlatformSettings,
    before: LlmProvider,
  ): void {
    const next = pricesAfterProviderChange(
      {
        chat: this.chatPrice(row),
        speech: this.price(
          row.aiSpeechPriceInputPerM,
          row.aiSpeechPriceOutputPerM,
        ),
      },
      before,
      this.provider(row),
      row.aiSpeechProvider,
    );
    row.aiPriceInputPerM = next.chat?.inputPerM ?? null;
    row.aiPriceOutputPerM = next.chat?.outputPerM ?? null;
    row.aiPriceCachedInputPerM = next.chat?.cachedInputPerM ?? null;
    row.aiSpeechPriceInputPerM = next.speech?.inputPerM ?? null;
    row.aiSpeechPriceOutputPerM = next.speech?.outputPerM ?? null;
  }

  private provider(row: PlatformSettings): LlmProvider {
    return (LLM_PROVIDERS as readonly string[]).includes(row.llmProvider)
      ? (row.llmProvider as LlmProvider)
      : 'gemini';
  }

  /** Kalitlarni shifrlash siri — bazada emas, muhitda. */
  /** Korxona sirlari (Instagram tokeni) — AI kalitlari bilan bir xil shifr. */
  sealValue(value: string): string {
    return this.seal(value);
  }

  openValue(value: string | null | undefined): string | null {
    return this.open(value);
  }

  private keysSecret(): string {
    return (
      this.config.get<string>('AI_KEYS_SECRET')?.trim() ||
      getJwtSecret(this.config)
    );
  }

  private seal(value: string): string {
    return sealSecret(value, this.keysSecret());
  }

  private open(value: string | null | undefined): string | null {
    return openSecret(value?.trim(), this.keysSecret())?.trim() || null;
  }

  private envAnthropic(): { apiKey: string | null; model: string | null } {
    return {
      apiKey: this.config.get<string>('ANTHROPIC_API_KEY')?.trim() || null,
      model: this.config.get<string>('ANTHROPIC_MODEL')?.trim() || null,
    };
  }

  private envDeepinfra(): { apiKey: string | null; model: string | null } {
    return {
      apiKey: this.config.get<string>('DEEPINFRA_API_KEY')?.trim() || null,
      model: this.config.get<string>('DEEPINFRA_MODEL')?.trim() || null,
    };
  }

  private envAzureSpeech(): {
    apiKey: string | null;
    region: string | null;
  } {
    return {
      apiKey: this.config.get<string>('AZURE_SPEECH_API_KEY')?.trim() || null,
      region: this.config.get<string>('AZURE_SPEECH_REGION')?.trim() || null,
    };
  }

  private envGemini(): { apiKey: string | null; model: string | null } {
    return {
      apiKey: this.config.get<string>('GEMINI_API_KEY')?.trim() || null,
      model: this.config.get<string>('GEMINI_MODEL')?.trim() || null,
    };
  }

  private envYandexGeocoder(): string | null {
    return this.config.get<string>('YANDEX_GEOCODER_API_KEY')?.trim() || null;
  }

  private yandexGeocoderPublicFields(row: PlatformSettings) {
    const envKey = this.envYandexGeocoder();
    const apiKey = row.yandexGeocoderApiKey?.trim() || envKey;
    const enabled = row.yandexGeocoderEnabled !== false;
    return {
      yandexGeocoderEnabled: enabled,
      yandexGeocoderApiKeyConfigured: Boolean(apiKey),
      yandexGeocoderApiKeyHint: apiKey ? this.mask(apiKey) : null,
      usingYandexGeocoderEnvFallback:
        !row.yandexGeocoderApiKey && Boolean(envKey),
      /** Kalit yo‘q yoki o‘chirilgan → Nominatim. */
      geocoderProvider:
        apiKey && enabled ? ('yandex' as const) : ('nominatim' as const),
    };
  }

  private envEskiz(): {
    email: string | null;
    password: string | null;
    from: string | null;
  } {
    return {
      email: this.config.get<string>('ESKIZ_EMAIL')?.trim() || null,
      password: this.config.get<string>('ESKIZ_PASSWORD')?.trim() || null,
      from: this.config.get<string>('ESKIZ_FROM')?.trim() || null,
    };
  }

  private envPublicApiBaseUrl(): string | null {
    return this.stripTrailingSlash(
      this.config.get<string>('PUBLIC_API_BASE_URL'),
    );
  }

  private normalizePublicApiBaseUrl(raw: string): string {
    const trimmed = raw.trim().replace(/\/+$/, '');
    if (!trimmed) {
      throw new BadRequestException('Ommaviy API URL bo‘sh');
    }
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      throw new BadRequestException(
        'Ommaviy API URL noto‘g‘ri. Masalan: https://api.cleanet.uz',
      );
    }
    if (parsed.protocol !== 'https:') {
      throw new BadRequestException(
        'Ommaviy API URL https bo‘lishi shart (Telegram webhook HTTP qabul qilmaydi).',
      );
    }
    return `${parsed.protocol}//${parsed.host}${parsed.pathname.replace(/\/+$/, '')}`;
  }

  private stripTrailingSlash(value: string | null | undefined): string | null {
    const trimmed = value?.trim().replace(/\/+$/, '') || '';
    return trimmed || null;
  }

  private mask(value: string): string {
    if (value.length <= 8) return '••••••••';
    return `${'•'.repeat(Math.min(12, value.length - 4))}${value.slice(-4)}`;
  }

  private resolveContacts(row: PlatformSettings): PlatformAboutView {
    return {
      supportPhone: this.optionalText(row.supportPhone),
      salesPhone: this.optionalText(row.salesPhone),
      contactTelegram: this.optionalText(row.contactTelegram),
      contactTelegramChannel: this.optionalText(row.contactTelegramChannel),
      contactEmail: this.optionalText(row.contactEmail),
      contactInstagram: this.optionalText(row.contactInstagram),
      contactFacebook: this.optionalText(row.contactFacebook),
      contactWebsite: this.optionalText(row.contactWebsite),
      platformVersion: this.optionalText(row.platformVersion),
    };
  }

  private optionalText(value: string | null | undefined): string | null {
    const trimmed = value?.trim();
    return trimmed || null;
  }

  private normalizeOptionalText(
    value: string | undefined,
    maxLen: number,
  ): string | null {
    const trimmed = value?.trim().slice(0, maxLen) || null;
    return trimmed;
  }
}
