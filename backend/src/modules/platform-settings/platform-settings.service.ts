import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PlatformSettings } from '../../entities/platform-settings.entity';
import { CompanyAccessService } from '../../common/services/company-access.service';
import { UpdatePlatformSettingsDto } from './dto/update-platform-settings.dto';

const ROW_ID = 'default';
const DEFAULT_GEMINI_MODEL = 'gemini-2.0-flash';
const DEFAULT_ESKIZ_FROM = '4546';

export type PlatformAboutView = {
  supportPhone: string | null;
  salesPhone: string | null;
  contactTelegram: string | null;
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

export type EskizPlatformConfig = {
  email: string | null;
  password: string | null;
  from: string;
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
    const geminiKey = row.geminiApiKey || geminiEnv.apiKey;
    const geminiModel =
      row.geminiModel?.trim() || geminiEnv.model || DEFAULT_GEMINI_MODEL;

    const eskizEnv = this.envEskiz();
    const eskizEmail = row.eskizEmail?.trim() || eskizEnv.email;
    const eskizPassword = row.eskizPassword?.trim() || eskizEnv.password;
    const eskizFrom =
      row.eskizFrom?.trim() || eskizEnv.from || DEFAULT_ESKIZ_FROM;
    const eskizConfigured = Boolean(eskizEmail && eskizPassword);

    const publicApiBaseUrl = await this.getPublicApiBaseUrl();
    const usingPublicApiEnvFallback =
      !row.publicApiBaseUrl?.trim() &&
      Boolean(this.envPublicApiBaseUrl());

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
      usingGeminiEnvFallback:
        !row.geminiApiKey && Boolean(geminiEnv.apiKey),
      eskizEmail: eskizEmail || null,
      eskizFrom,
      eskizConfigured,
      eskizPasswordHint: eskizPassword ? this.mask(eskizPassword) : null,
      usingEskizEnvFallback:
        !row.eskizEmail &&
        !row.eskizPassword &&
        Boolean(eskizEnv.email && eskizEnv.password),
      ...this.resolveContacts(row),
      subscriptionTrialDays: row.subscriptionTrialDays,
      subscriptionWarnDays: row.subscriptionWarnDays,
      subscriptionGraceDays: row.subscriptionGraceDays,
      autoArchiveDays: row.autoArchiveDays,
      purgeAfterDays: row.purgeAfterDays,
      platformAuditRetentionDays: row.platformAuditRetentionDays,
      aiAssistantLogRetentionDays: row.aiAssistantLogRetentionDays,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  /** /platform sahifasi — barcha autentifikatsiyadan o'tgan foydalanuvchilar uchun. */
  async getAboutView(): Promise<PlatformAboutView> {
    const row = await this.getOrCreate();
    return this.resolveContacts(row);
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
          row.geminiApiKey = k;
        }
      }
    }
    if (dto.geminiModel !== undefined) {
      const m = dto.geminiModel?.trim() || null;
      row.geminiModel = m;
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
    if (dto.publicApiBaseUrl !== undefined) {
      if (dto.publicApiBaseUrl === '') {
        row.publicApiBaseUrl = null;
      } else {
        row.publicApiBaseUrl = this.normalizePublicApiBaseUrl(
          dto.publicApiBaseUrl,
        );
      }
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
      row.contactWebsite = this.normalizeOptionalText(
        dto.contactWebsite,
        255,
      );
    }
    if (dto.platformVersion !== undefined) {
      row.platformVersion = this.normalizeOptionalText(
        dto.platformVersion,
        32,
      );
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
    ] as const) {
      const value = dto[field];
      if (value !== undefined) {
        row[field] = value;
      }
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
      apiKey: row.geminiApiKey?.trim() || env.apiKey,
      model:
        row.geminiModel?.trim() || env.model || DEFAULT_GEMINI_MODEL,
    };
  }

  /** Runtime: DB birinchi, env zaxira. Telegram/telefoniya webhook bazasi. */
  async getPublicApiBaseUrl(): Promise<string | null> {
    const row = await this.getOrCreate();
    const fromDb = this.stripTrailingSlash(row.publicApiBaseUrl);
    if (fromDb) return fromDb;
    return this.envPublicApiBaseUrl();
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

  invalidateCache() {
    this.cache = null;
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

  private envGemini(): { apiKey: string | null; model: string | null } {
    return {
      apiKey: this.config.get<string>('GEMINI_API_KEY')?.trim() || null,
      model: this.config.get<string>('GEMINI_MODEL')?.trim() || null,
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
