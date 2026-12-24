import {
  aiBlockReason,
  type AiBlockReason,
} from '../../../common/entitlements/feature-rules';
import type { CompanyFeature } from '../../../common/entitlements/features';
import {
  inheritLimit,
  type LimitSource,
} from '../../../common/entitlements/plan-features';
import { CompanyFeaturesService } from '../../../common/services/company-features.service';

/** AI ishlatadigan imkoniyatlar — `resolveLlmConfig` qaysi biri uchunligini biladi. */
export type AiFeature = Extract<
  CompanyFeature,
  'ai_assistant' | 'customer_bot_ai' | 'instagram_ai'
>;
import { CompanyAccessService } from '../../../common/services/company-access.service';
import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Company } from '../../../entities/company.entity';
import { TenantService } from '../../../common/services/tenant.service';
import { DomainAuditService } from '../../../common/services/domain-audit.service';
import {
  DomainAuditAction,
  DomainAuditEntityType,
} from '../../../common/enums';
import { diffFields, hasChanges } from '../../../common/utils/field-diff.util';
import { openSecret, sealSecret } from '../../../common/utils/secret-box.util';
import { getJwtSecret } from '../../../config/jwt.config';
import { PlatformSettingsService } from '../../platform-settings/platform-settings.service';
import {
  DEFAULT_ANTHROPIC_MODEL,
  DEFAULT_DEEPINFRA_MODEL,
  type LlmConfig,
} from '../llm/llm.types';
import {
  buildOwnLlmConfig,
  companyOwnKeyReady,
  DEFAULT_COMPANY_GEMINI_MODEL,
  normalizeAiKeySource,
  normalizeCompanyLlmProvider,
  personCeilingFor,
  type AiKeySource,
} from './company-ai-rules';
import { UpdateCompanyAiSettingsDto } from './dto/update-company-ai-settings.dto';
import { TestCompanyAiKeyDto } from './dto/test-company-ai-key.dto';
import {
  AI_LIMITED_ROLES,
  DEFAULT_AI_ROLE_LIMITS,
  resolveAiRoleLimits,
  personDailyLimit,
  sanitizeAiRoleLimits,
  type AiLimitedRole,
} from '../llm/ai-usage-rules';

/** Korxonada AI o‘chiq — mijoz `code` bo‘yicha taniydi (403). */
export class AiDisabledException extends HttpException {
  /**
   * `switch` — super admin o'chirgan; `plan` — tarifda yo'q; `subscription` —
   * obuna yangi ishni yopgan (`customerChannelAccess`). Kod bir xil:
   * chaqiruvchilar (mijoz boti, Instagram, haftalik xulosa) shablonga o'tadi.
   */
  constructor(readonly reason: AiBlockReason = 'switch') {
    super(
      {
        message:
          reason === 'subscription'
            ? 'Obuna muddati tugagan yoki to‘xtatilgan — AI ishlamaydi. Cleanet bilan bog‘laning.'
            : reason === 'plan'
              ? 'Tarifingizda bu AI imkoniyati yo‘q. Ulash uchun Cleanet bilan bog‘laning.'
              : 'Korxonangizda AI yordamchi yoqilmagan. Yoqish uchun Cleanet bilan bog‘laning.',
        code: 'AI_DISABLED',
      },
      HttpStatus.FORBIDDEN,
    );
  }
}

/** Chegara hisobi uchun korxonaning AI holati — bitta so‘rovdan. */
export type CompanyAiControl = {
  enabled: boolean;
  ownKey: boolean;
  /**
   * Amaldagi oylik $: korxonaga alohida, bo'lmasa tarifniki
   * (`inheritLimit`); `null` — platformaniki.
   */
  monthlyUsd: number | null;
  monthlyUsdSource: LimitSource;
  /**
   * Amaldagi kunlik maksimum: korxonaga alohida, bo'lmasa tarifniki
   * (`inheritLimit`); `null` — platformaniki.
   */
  dailyUser: number | null;
  dailyUserSource: LimitSource;
  roleLimits: Record<AiLimitedRole, number>;
  /** Ovozli suhbat: bir kishiga kunlik daqiqa; 0 — korxonada o'chiq. */
  talkMinutes: number;
};

export type CompanyAiSettingsView = {
  keySource: AiKeySource;
  llmProvider: string;
  geminiApiKeyConfigured: boolean;
  geminiApiKeyHint: string | null;
  geminiModel: string;
  anthropicApiKeyConfigured: boolean;
  anthropicApiKeyHint: string | null;
  anthropicModel: string | null;
  deepinfraApiKeyConfigured: boolean;
  deepinfraApiKeyHint: string | null;
  deepinfraModel: string;
  azureSpeechApiKeyConfigured: boolean;
  azureSpeechApiKeyHint: string | null;
  azureSpeechRegion: string | null;
  /** O‘z kaliti tanlanganda tanlangan provayder kaliti to‘liqmi. */
  ownReady: boolean;
  /** Platforma (Cleanet) kaliti sozlanganmi — tanlovda ko‘rsatish uchun. */
  platformReady: boolean;
  /**
   * O‘z kalitida qidiruv / STT / TTS qaysi provayderdan (`null` — o‘chiq).
   * Claude qila olmaydi — Gemini, Azure yoki DeepInfra kaliti kerak.
   */
  ownTasks: {
    embed: string | null;
    speech: string | null;
    tts: string | null;
  };
  /** AI orqali pul amallari (xarajat, qarz to'lovi, to'lov havolasi). */
  moneyActions: boolean;
};

/**
 * Korxona AI kaliti sozlamalari va LLM konfiguratsiyasini tanlash.
 *
 * Odatiy — Cleanet (platforma) kaliti. Rahbar «O‘z kalitim» ni tanlasa
 * korxona kaliti ishlaydi; yana Cleanet ga qaytsa saqlangan kalit
 * o‘chmaydi.
 */
@Injectable()
export class CompanyAiSettingsService {
  constructor(
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    private readonly tenantService: TenantService,
    private readonly platform: PlatformSettingsService,
    private readonly config: ConfigService,
    private readonly domainAudit: DomainAuditService,
    private readonly access: CompanyAccessService,
    private readonly features: CompanyFeaturesService,
  ) {}

  async getSettings(): Promise<CompanyAiSettingsView> {
    const company = await this.requireCompany();
    return this.toView(company);
  }

  async updateSettings(
    dto: UpdateCompanyAiSettingsDto,
  ): Promise<CompanyAiSettingsView> {
    const company = await this.requireCompany();
    const before = this.auditSnapshot(company);
    const keysReplaced: string[] = [];

    if (dto.keySource !== undefined) {
      company.aiKeySource = normalizeAiKeySource(dto.keySource);
    }
    if (dto.moneyActions !== undefined) {
      company.aiMoneyActions = dto.moneyActions;
    }
    if (dto.llmProvider !== undefined) {
      company.aiLlmProvider = normalizeCompanyLlmProvider(dto.llmProvider);
    }
    if (dto.geminiModel !== undefined) {
      const m = dto.geminiModel.trim();
      company.aiGeminiModel = m || null;
    }
    if (dto.anthropicModel !== undefined) {
      const m = dto.anthropicModel.trim();
      company.aiAnthropicModel = m || null;
    }
    if (dto.deepinfraModel !== undefined) {
      const m = dto.deepinfraModel.trim();
      company.aiDeepinfraModel = m || null;
    }

    if (dto.clearGeminiApiKey) {
      company.aiGeminiApiKey = null;
    } else if (dto.geminiApiKey?.trim()) {
      company.aiGeminiApiKey = this.seal(dto.geminiApiKey.trim());
      keysReplaced.push('gemini');
    }

    if (dto.clearAnthropicApiKey) {
      company.aiAnthropicApiKey = null;
    } else if (dto.anthropicApiKey?.trim()) {
      company.aiAnthropicApiKey = this.seal(dto.anthropicApiKey.trim());
      keysReplaced.push('anthropic');
    }

    if (dto.clearDeepinfraApiKey) {
      company.aiDeepinfraApiKey = null;
    } else if (dto.deepinfraApiKey?.trim()) {
      company.aiDeepinfraApiKey = this.seal(dto.deepinfraApiKey.trim());
      keysReplaced.push('deepinfra');
    }

    if (dto.azureSpeechRegion !== undefined) {
      company.aiAzureSpeechRegion = dto.azureSpeechRegion?.trim() || null;
    }
    if (dto.clearAzureSpeechApiKey) {
      company.aiAzureSpeechApiKey = null;
    } else if (dto.azureSpeechApiKey?.trim()) {
      company.aiAzureSpeechApiKey = this.seal(dto.azureSpeechApiKey.trim());
      keysReplaced.push('azure');
    }

    // «O‘z kalitim» kalitsiz qolmasin: yangi tanlovda xato; kalitni
    // o‘chirishda esa avtomatik Cleanet kalitiga qaytamiz (kalit yo‘qoladi,
    // tanlov esa ishlaydigan holatga tushadi).
    if (
      normalizeAiKeySource(company.aiKeySource) === 'own' &&
      !companyOwnKeyReady(this.openFields(company))
    ) {
      if (
        dto.clearGeminiApiKey ||
        dto.clearAnthropicApiKey ||
        dto.clearDeepinfraApiKey
      ) {
        company.aiKeySource = 'platform';
      } else {
        throw new BadRequestException(
          'O‘z kalitingizni tanlash uchun tanlangan provayderning API kalitini kiriting.',
        );
      }
    }

    await this.companyRepo.save(company);
    await this.auditKeyChange(company, before, keysReplaced);
    return this.toView(company);
  }

  /**
   * Nazorat jurnali uchun holat — kalitning O'ZI ham, oxirgi 4 belgisi ham
   * EMAS (jurnalni ko'rgan odam kalitni tiklay olmasin): faqat kiritilgan /
   * kiritilmagan, tanlov, provayder va model.
   */
  private auditSnapshot(company: Company) {
    return {
      aiKeySource: normalizeAiKeySource(company.aiKeySource),
      aiLlmProvider: normalizeCompanyLlmProvider(company.aiLlmProvider),
      aiGeminiModel: company.aiGeminiModel ?? null,
      aiAnthropicModel: company.aiAnthropicModel ?? null,
      aiDeepinfraModel: company.aiDeepinfraModel ?? null,
      aiGeminiKeySet: Boolean(company.aiGeminiApiKey),
      aiAnthropicKeySet: Boolean(company.aiAnthropicApiKey),
      aiDeepinfraKeySet: Boolean(company.aiDeepinfraApiKey),
      // Kim pul amallarini yoqqani/o'chirgani — jurnalda.
      aiMoneyActions: company.aiMoneyActions === true,
    };
  }

  /** Kim, qachon kalitni almashtirgani — pul shu kalitdan ketadi. */
  private async auditKeyChange(
    company: Company,
    before: ReturnType<CompanyAiSettingsService['auditSnapshot']>,
    keysReplaced: string[] = [],
  ): Promise<void> {
    const after = this.auditSnapshot(company);
    const changes = diffFields(before, after);
    if (!hasChanges(changes) && keysReplaced.length === 0) return;
    await this.domainAudit.record({
      entityType: DomainAuditEntityType.COMPANY,
      entityId: company.id,
      action: DomainAuditAction.UPDATE,
      note: 'ai_key_settings',
      snapshot: { before, after, changes, keysReplaced },
      companyId: company.id,
    });
  }

  /**
   * Savol / haftalik xulosa uchun LLM sozlamasi.
   * `companyId` yo‘q (super admin sinovi) yoki tanlov `platform` —
   * Cleanet kaliti. `own` va kalit yo‘q — aniq xato (jim platformaga yo‘q).
   */
  async resolveLlmConfig(
    companyId: string | null | undefined,
    /** Qaysi AI imkoniyati uchun: tarif har birini alohida beradi. */
    feature: AiFeature = 'ai_assistant',
  ): Promise<LlmConfig | null> {
    if (!companyId) {
      return this.platform.getLlmConfig();
    }

    const company = await this.companyRepo.findOne({
      where: { id: companyId },
    });
    if (!company) {
      return this.platform.getLlmConfig();
    }
    // Super admin o'chirgichi o'z kalitidan ham ustun; keyin tarif; keyin
    // obuna: xodim yo'li guard bilan yopiq, lekin mijoz boti, Instagram va
    // haftalik xulosa sessiyasiz keladi — platforma puli shu yerda to'xtaydi.
    // Qaror `aiBlockReason` da (super admin ko'radigan holat ham shundan).
    const blocked = aiBlockReason({
      aiEnabled: company.aiEnabled,
      entitled: await this.features.has(companyId, feature),
      newWork: (await this.access.customerChannels(companyId)).newWork,
    });
    if (blocked) throw new AiDisabledException(blocked);

    const source = normalizeAiKeySource(company.aiKeySource);
    if (source !== 'own') {
      return this.platform.getLlmConfig();
    }

    const own = buildOwnLlmConfig(this.openFields(company));
    if (own) return own;

    throw new ServiceUnavailableException(
      'O‘z AI kalitingiz tanlangan, lekin kalit kiritilmagan yoki ochilmaydi. Sozlamalar → AI yordamchi.',
    );
  }

  /**
   * «Sinab ko'rish» uchun konfiguratsiya: formadagi kalit/model, bo'sh
   * bo'lsa saqlangani. Cleanet kalitiga o'tilmaydi va sarf yozilmaydi.
   */
  async testConfig(dto: TestCompanyAiKeyDto): Promise<LlmConfig> {
    const company = await this.requireCompany();
    const fields = this.openFields(company);
    const provider = normalizeCompanyLlmProvider(
      dto.llmProvider ?? company.aiLlmProvider,
    );
    const saved = {
      gemini: {
        key: fields.geminiApiKey,
        model: company.aiGeminiModel,
        def: DEFAULT_COMPANY_GEMINI_MODEL,
      },
      anthropic: {
        key: fields.anthropicApiKey,
        model: company.aiAnthropicModel,
        def: DEFAULT_ANTHROPIC_MODEL,
      },
      deepinfra: {
        key: fields.deepinfraApiKey,
        model: company.aiDeepinfraModel,
        def: DEFAULT_DEEPINFRA_MODEL,
      },
    }[provider];
    const apiKey = dto.apiKey?.trim() || saved.key;
    if (!apiKey) {
      throw new BadRequestException(
        'Sinash uchun tanlangan provayderning API kalitini kiriting.',
      );
    }
    return {
      provider,
      apiKey,
      model: dto.model?.trim() || saved.model?.trim() || saved.def,
      embed: null,
      speech: null,
      tts: null,
      keySource: 'own',
    };
  }

  /** Chegara va o‘chirgich uchun korxona holati (kalitlar o‘qilmaydi). */
  async control(companyId: string): Promise<CompanyAiControl> {
    const row = await this.companyRepo.findOne({
      where: { id: companyId },
      select: [
        'id',
        'aiKeySource',
        'aiEnabled',
        'aiMonthlyUsd',
        'aiDailyUserLimit',
        'aiRoleLimits',
        'aiTalkMinutes',
      ],
    });
    const plan = await this.features.limits(companyId);
    const monthly = inheritLimit(
      row?.aiMonthlyUsd != null ? Number(row.aiMonthlyUsd) : null,
      plan.aiMonthlyUsd,
    );
    const daily = inheritLimit(
      row?.aiDailyUserLimit != null ? Number(row.aiDailyUserLimit) : null,
      plan.aiDailyUserLimit,
    );
    return {
      enabled: row?.aiEnabled !== false,
      ownKey: normalizeAiKeySource(row?.aiKeySource) === 'own',
      monthlyUsd: monthly.value,
      monthlyUsdSource: monthly.source,
      dailyUser: daily.value,
      dailyUserSource: daily.source,
      roleLimits: resolveAiRoleLimits(row?.aiRoleLimits),
      talkMinutes: row?.aiTalkMinutes ?? 0,
    };
  }

  /**
   * Rahbar: rol bo‘yicha kunlik chegaralar. `limit` — rahbar qo‘ygani (yoki
   * standart), `effective` — AMALDA ishlaydigani: Cleanet maksimumidan
   * (korxonaga alohida yoki platformaniki) oshmaydi. Ekran `effective` ni
   * ko‘rsatadi — ilgari maydonda 30 turib, amalda 20 ishlardi.
   */
  async getRoleLimits(): Promise<{
    ceiling: number;
    roles: Array<{
      role: AiLimitedRole;
      limit: number;
      effective: number | null;
      defaultLimit: number;
    }>;
  }> {
    const company = await this.requireCompany();
    const resolved = resolveAiRoleLimits(company.aiRoleLimits);
    const ceiling = await this.personCeiling(company);
    return {
      ceiling,
      roles: AI_LIMITED_ROLES.map((role) => ({
        role,
        limit: resolved[role],
        effective: personDailyLimit(role, resolved, ceiling),
        defaultLimit: DEFAULT_AI_ROLE_LIMITS[role],
      })),
    };
  }

  /**
   * Bir kishiga kunlik maksimum (0 — cheklanmagan), qoida — `personCeilingFor`.
   * `control` orqali: rol chegaralari ekrani ham tekshiruv ko'rgan raqamni
   * (korxona → tarif → platforma) ko'rsin.
   */
  private async personCeiling(company: Company): Promise<number> {
    const [{ limits }, control] = await Promise.all([
      this.platform.getAiLimits(),
      this.control(company.id),
    ]);
    return personCeilingFor(control, limits.dailyUser);
  }

  async updateRoleLimits(limits: Record<string, number>) {
    const company = await this.requireCompany();
    const before = { aiRoleLimits: resolveAiRoleLimits(company.aiRoleLimits) };
    // Cleanet maksimumidan oshgan qiymat saqlanmaydi: ekranda ham, hisobda
    // ham bir raqam turishi kerak.
    const ceiling = await this.personCeiling(company);
    const capped: Record<string, number> = {};
    for (const [role, n] of Object.entries(limits)) {
      capped[role] = ceiling > 0 ? Math.min(Number(n), ceiling) : Number(n);
    }
    company.aiRoleLimits = sanitizeAiRoleLimits({
      ...before.aiRoleLimits,
      ...capped,
    });
    await this.companyRepo.save(company);
    // Kimga AI berilgani — korxona sozlamasi, nazorat jurnaliga tushadi.
    const after = { aiRoleLimits: resolveAiRoleLimits(company.aiRoleLimits) };
    const changes = diffFields(before, after);
    if (hasChanges(changes)) {
      await this.domainAudit.record({
        entityType: DomainAuditEntityType.COMPANY,
        entityId: company.id,
        action: DomainAuditAction.UPDATE,
        note: 'ai_role_limits',
        snapshot: { before, after, changes },
        companyId: company.id,
      });
    }
    return this.getRoleLimits();
  }

  private async toView(company: Company): Promise<CompanyAiSettingsView> {
    const fields = this.openFields(company);
    const platform = await this.platform.getLlmConfig();
    return {
      keySource: normalizeAiKeySource(company.aiKeySource),
      llmProvider: normalizeCompanyLlmProvider(company.aiLlmProvider),
      geminiApiKeyConfigured: Boolean(fields.geminiApiKey),
      geminiApiKeyHint: this.mask(fields.geminiApiKey),
      geminiModel:
        company.aiGeminiModel?.trim() || DEFAULT_COMPANY_GEMINI_MODEL,
      anthropicApiKeyConfigured: Boolean(fields.anthropicApiKey),
      anthropicApiKeyHint: this.mask(fields.anthropicApiKey),
      anthropicModel:
        company.aiAnthropicModel?.trim() || DEFAULT_ANTHROPIC_MODEL,
      deepinfraApiKeyConfigured: Boolean(fields.deepinfraApiKey),
      deepinfraApiKeyHint: this.mask(fields.deepinfraApiKey),
      deepinfraModel:
        company.aiDeepinfraModel?.trim() || DEFAULT_DEEPINFRA_MODEL,
      azureSpeechApiKeyConfigured: Boolean(fields.azureSpeechApiKey),
      azureSpeechApiKeyHint: this.mask(fields.azureSpeechApiKey),
      azureSpeechRegion: company.aiAzureSpeechRegion?.trim() || null,
      ownReady: companyOwnKeyReady(fields),
      platformReady: Boolean(platform),
      ownTasks: this.ownTasks(fields),
      moneyActions: company.aiMoneyActions === true,
    };
  }

  /** Tanlov hali saqlanmagan bo‘lsa ham — «o‘z kalitim» bo‘lsa nima ishlaydi. */
  private ownTasks(fields: ReturnType<CompanyAiSettingsService['openFields']>) {
    const cfg = buildOwnLlmConfig({ ...fields, aiKeySource: 'own' });
    return {
      embed: cfg?.embed?.provider ?? null,
      speech: cfg?.speech?.provider ?? null,
      tts: cfg?.tts?.provider ?? null,
    };
  }

  private openFields(company: Company) {
    return {
      aiKeySource: company.aiKeySource,
      aiLlmProvider: company.aiLlmProvider,
      geminiApiKey: this.open(company.aiGeminiApiKey),
      geminiModel: company.aiGeminiModel,
      anthropicApiKey: this.open(company.aiAnthropicApiKey),
      anthropicModel: company.aiAnthropicModel,
      deepinfraApiKey: this.open(company.aiDeepinfraApiKey),
      deepinfraModel: company.aiDeepinfraModel,
      azureSpeechApiKey: this.open(company.aiAzureSpeechApiKey),
      azureSpeechRegion: company.aiAzureSpeechRegion,
    };
  }

  private async requireCompany(): Promise<Company> {
    const companyId = this.tenantService.requireCompanyId();
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
    });
    if (!company) {
      throw new NotFoundException('Korxona topilmadi');
    }
    return company;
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

  private mask(key: string | null): string | null {
    if (!key) return null;
    if (key.length <= 8) return '••••••••';
    return `${'•'.repeat(Math.min(12, key.length - 4))}${key.slice(-4)}`;
  }
}
