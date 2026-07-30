import { randomBytes } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import {
  DomainAuditAction,
  DomainAuditEntityType,
  SubscriptionStatus,
  UserRole,
} from '../../common/enums';
import {
  buildPaginatedResult,
  resolvePagination,
} from '../../common/dto/pagination.dto';
import { TenantService } from '../../common/services/tenant.service';
import { DomainAuditService } from '../../common/services/domain-audit.service';
import { syncCompanyActiveFlag } from '../../common/utils/company-access.util';
import { resolveDateRange } from '../../common/utils/date-range.util';
import { deleteLocalUpload, resolveLocalUploadPath } from '../../common/utils/upload-files.util';
import { applyIlikeSearch } from '../../common/utils/list-search.util';
import { applyListSort } from '../../common/utils/list-sort.util';
import { Company } from '../../entities/company.entity';
import { User } from '../../entities/user.entity';
import { AuthService } from '../auth/auth.service';
import { TelegramApiService } from '../telegram-bot/telegram-api.service';
import { CreateCompanyDto, UpdateCompanyDto } from './dto/company.dto';
import { UpdateCompanyProfileDto } from './dto/company-profile.dto';
import { CompaniesListQueryDto } from './dto/companies-list-query.dto';
import {
  companyBotDeepLink,
  companyHasCustomerBot,
} from './company-telegram.util';

type TelegramBotHealth = {
  status:
    | 'disabled'
    | 'ok'
    | 'mismatch'
    | 'missing_url'
    | 'no_public_url'
    | 'error';
  detail: string | null;
  telegramUrl: string | null;
  lastErrorMessage: string | null;
};

type TelegramBotSyncResult = {
  webhookOk: boolean | null;
  commandsOk: boolean | null;
  descriptionOk: boolean | null;
  nameOk: boolean | null;
  photoOk: boolean | null;
  message: string | null;
};

const DEFAULT_ADMIN_PASSWORD = 'admin123';

export interface CreateCompanyResult {
  company: Company;
  initialAdmin: {
    id: string;
    fullName: string;
    phone: string;
    role: UserRole;
    temporaryPassword: string;
  };
}

@Injectable()
export class CompaniesService {
  private readonly logger = new Logger(CompaniesService.name);

  constructor(
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly authService: AuthService,
    private readonly tenantService: TenantService,
    private readonly telegramApi: TelegramApiService,
    private readonly domainAudit: DomainAuditService,
  ) {}

  private companyAuditSnapshot(company: Company): Record<string, unknown> {
    return {
      name: company.name,
      phone: company.phone,
      customerPhone: company.customerPhone,
      address: company.address,
      logoUrl: company.logoUrl,
      waiverMaxAmount: company.waiverMaxAmount,
      waiverCommentThreshold: company.waiverCommentThreshold,
      qualityCallEnabled: company.qualityCallEnabled,
      auditRetentionDays: company.auditRetentionDays,
      telegramBotUsername: company.telegramBotUsername,
      telegramBotDescription: company.telegramBotDescription,
      telegramBotToken: company.telegramBotToken,
      telegramWebhookSecret: company.telegramWebhookSecret,
    };
  }

  findAll(query: CompaniesListQueryDto) {
    const { page, limit, skip } = resolvePagination(query);

    const qb = this.companyRepo.createQueryBuilder('company');

    applyIlikeSearch(qb, query.search, ['company.name', 'company.phone']);

    if (query.subscriptionStatus) {
      qb.andWhere('company.subscriptionStatus = :subscriptionStatus', {
        subscriptionStatus: query.subscriptionStatus,
      });
    }

    const dateRange = resolveDateRange(query);
    if (dateRange) {
      qb.andWhere('company.createdAt BETWEEN :dateFrom AND :dateTo', {
        dateFrom: dateRange.from,
        dateTo: dateRange.to,
      });
    }

    applyListSort(
      qb,
      query.sortBy,
      query.sortOrder,
      {
        name: 'company.name',
        phone: 'company.phone',
        subscriptionStatus: 'company.subscriptionStatus',
        createdAt: 'company.createdAt',
      },
      { column: 'company.createdAt', direction: 'DESC' },
    );

    qb.skip(skip).take(limit);

    return qb
      .getManyAndCount()
      .then(([data, total]) => buildPaginatedResult(data, total, page, limit));
  }

  async getStats() {
    const [total, active, trial] = await Promise.all([
      this.companyRepo.count(),
      this.companyRepo.count({
        where: { subscriptionStatus: SubscriptionStatus.ACTIVE },
      }),
      this.companyRepo.count({
        where: { subscriptionStatus: SubscriptionStatus.TRIAL },
      }),
    ]);
    return { total, active, trial };
  }

  async findOne(id: string) {
    const company = await this.companyRepo.findOne({ where: { id } });
    if (!company) {
      throw new NotFoundException('Korxona topilmadi');
    }
    return company;
  }

  async findMyCompany() {
    const companyId = this.tenantService.requireCompanyId();
    const company = await this.findOne(companyId);
    return this.toCompanyProfileView(company, await this.probeTelegramHealth(company));
  }

  async getBranding() {
    const companyId = this.tenantService.requireCompanyId();
    const company = await this.findOne(companyId);
    return {
      name: company.name,
      logoUrl: company.logoUrl,
      waiverMaxAmount: company.waiverMaxAmount,
      waiverCommentThreshold: company.waiverCommentThreshold,
    };
  }

  async updateMyCompany(dto: UpdateCompanyProfileDto) {
    const companyId = this.tenantService.requireCompanyId();
    const company = await this.findOne(companyId);
    const before = this.companyAuditSnapshot(company);
    const hadBot = companyHasCustomerBot(company);
    const previousToken = company.telegramBotToken?.trim() || null;

    if (dto.name !== undefined) {
      company.name = dto.name;
    }

    if (dto.phone !== undefined) {
      company.phone = dto.phone || null;
    }

    if (dto.customerPhone !== undefined) {
      company.customerPhone = dto.customerPhone?.trim() || null;
    }

    if (dto.address !== undefined) {
      company.address = dto.address?.trim() || null;
    }

    if (dto.waiverMaxAmount !== undefined) {
      company.waiverMaxAmount = dto.waiverMaxAmount.toFixed(2);
    }

    if (dto.waiverCommentThreshold !== undefined) {
      company.waiverCommentThreshold = dto.waiverCommentThreshold.toFixed(2);
    }

    if (dto.qualityCallEnabled !== undefined) {
      company.qualityCallEnabled = dto.qualityCallEnabled;
    }

    if (dto.auditRetentionDays !== undefined) {
      company.auditRetentionDays = dto.auditRetentionDays;
    }

    if (dto.telegramBotUsername !== undefined) {
      company.telegramBotUsername =
        dto.telegramBotUsername?.trim().replace(/^@/, '') || null;
    }
    if (dto.telegramBotDescription !== undefined) {
      company.telegramBotDescription =
        dto.telegramBotDescription?.trim().slice(0, 512) || null;
    }
    if (dto.telegramBotToken !== undefined) {
      if (dto.telegramBotToken === '') {
        company.telegramBotToken = null;
      } else {
        const t = dto.telegramBotToken.trim();
        if (t && !t.includes('•') && !t.includes('*')) {
          company.telegramBotToken = t;
        }
      }
    }
    if (dto.telegramWebhookSecret !== undefined) {
      if (dto.telegramWebhookSecret === '') {
        company.telegramWebhookSecret = null;
      } else {
        const s = dto.telegramWebhookSecret.trim();
        if (s && !s.includes('•') && !s.includes('*')) {
          company.telegramWebhookSecret = s;
        }
      }
    }

    // Username bo‘sh = bot o‘chiriladi — description ham tozalanadi
    if (
      dto.telegramBotUsername !== undefined &&
      !company.telegramBotUsername
    ) {
      company.telegramBotDescription = null;
    }

    // Token + username bor, secret yo‘q → avtomatik yaratish
    const willHaveBot =
      Boolean(company.telegramBotToken?.trim()) &&
      Boolean(company.telegramBotUsername?.trim());
    if (willHaveBot && !company.telegramWebhookSecret?.trim()) {
      company.telegramWebhookSecret = randomBytes(24).toString('hex');
    }

    if (
      Number(company.waiverCommentThreshold) > Number(company.waiverMaxAmount)
    ) {
      throw new BadRequestException(
        'Izohsiz kechish chegarasi maksimal summadan oshmasligi kerak',
      );
    }

    const saved = await this.companyRepo.save(company);
    const hasBot = companyHasCustomerBot(saved);

    await this.domainAudit.record({
      entityType: DomainAuditEntityType.COMPANY,
      entityId: saved.id,
      action: DomainAuditAction.UPDATE,
      snapshot: { before, after: this.companyAuditSnapshot(saved) },
    });

    // Bot yoqilganda yoki o‘zgarganda — mijozlar qayta bog‘lashi kerak
    if (hasBot && (!hadBot || dto.telegramBotToken || dto.telegramBotUsername)) {
      await this.clearCustomerTelegramLinks(saved.id);
    }
    if (!hasBot && hadBot) {
      await this.clearCustomerTelegramLinks(saved.id);
    }

    const telegramTouched =
      dto.telegramBotUsername !== undefined ||
      dto.telegramBotDescription !== undefined ||
      dto.telegramBotToken !== undefined ||
      dto.telegramWebhookSecret !== undefined ||
      dto.name !== undefined ||
      dto.phone !== undefined ||
      dto.customerPhone !== undefined ||
      dto.address !== undefined ||
      hadBot !== hasBot;

    const sync = telegramTouched
      ? await this.syncCompanyTelegramBot(saved, hadBot, previousToken)
      : null;
    const health = await this.probeTelegramHealth(saved);

    return {
      ...this.toCompanyProfileView(saved, health),
      telegramBotSync: sync,
    };
  }

  private async clearCustomerTelegramLinks(companyId: string): Promise<void> {
    await this.dataSource.query(
      `UPDATE customers SET telegram_chat_id = NULL
       WHERE company_id = $1 AND telegram_chat_id IS NOT NULL`,
      [companyId],
    );
  }

  private publicApiBase(): string | null {
    return process.env.PUBLIC_API_BASE_URL?.replace(/\/$/, '') || null;
  }

  private companyWebhookUrl(companyId: string): string | null {
    const base = this.publicApiBase();
    return base ? `${base}/telegram/webhook/company/${companyId}` : null;
  }

  private async syncCompanyTelegramBot(
    company: Company,
    hadBot: boolean,
    previousToken: string | null,
  ): Promise<TelegramBotSyncResult> {
    const hasBot = companyHasCustomerBot(company);
    const token = company.telegramBotToken?.trim() || null;
    const secret = company.telegramWebhookSecret?.trim() || null;

    if (!hasBot) {
      if (hadBot && previousToken) {
        const del = await this.telegramApi.deleteWebhook(previousToken);
        return {
          webhookOk: del.ok,
          commandsOk: null,
          descriptionOk: null,
          nameOk: null,
          photoOk: null,
          message: del.ok
            ? 'Mijoz boti o‘chirildi, webhook bekor qilindi.'
            : `Webhook o‘chirishda xato: ${del.description ?? 'noma’lum'}`,
        };
      }
      return {
        webhookOk: null,
        commandsOk: null,
        descriptionOk: null,
        nameOk: null,
        photoOk: null,
        message: null,
      };
    }

    if (!token || !secret) {
      return {
        webhookOk: false,
        commandsOk: null,
        descriptionOk: null,
        nameOk: null,
        photoOk: null,
        message: 'Bot token yoki webhook secret yetarli emas.',
      };
    }

    const url = this.companyWebhookUrl(company.id);
    let webhookOk: boolean | null = null;
    let webhookMessage: string | null = null;

    if (!url) {
      webhookOk = false;
      webhookMessage =
        'PUBLIC_API_BASE_URL sozlanmagan — webhook avtomatik ulanmadi. Profil (nom/description) baribir yangilanadi.';
    } else {
      const webhook = await this.telegramApi.setWebhook(url, secret, token);
      webhookOk = webhook.ok;
      if (!webhook.ok) {
        this.logger.warn(
          `Company ${company.id} setWebhook failed: ${webhook.description}`,
        );
        webhookMessage = `Webhook ulanmadi: ${webhook.description ?? 'noma’lum xato'}`;
      }
    }

    const commands = await this.telegramApi.setMyCommands(
      [
        { command: 'start', description: 'Botni boshlash / bog‘lash' },
        { command: 'yordam', description: 'Yordam' },
        { command: 'buyurtmalar', description: 'Mening buyurtmalarim' },
        { command: 'aloqa', description: 'Korxona telefoni va manzili' },
        { command: 'bekor', description: 'Joriy amalni bekor qilish' },
      ],
      token,
    );

    const contactBits = [
      (company.customerPhone?.trim() || company.phone?.trim())
        ? `Tel: ${(company.customerPhone?.trim() || company.phone?.trim())!}`
        : null,
      company.address?.trim() ? `Manzil: ${company.address.trim()}` : null,
    ].filter(Boolean);
    const contactHint = contactBits.length
      ? ` ${contactBits.join('. ')}.`
      : '';
    const customDesc = company.telegramBotDescription?.trim() || '';
    const botDescription =
      customDesc ||
      `${company.name} mijozlari uchun rasmiy yordamchi bot.${contactHint} Buyurtma holati va joylashuvni shu yerdan kuzating.`;
    // Qisqa description (chat ro‘yxati / profil ostidagi matn) — custom bo‘lsa undan
    const shortDescription = customDesc
      ? customDesc.slice(0, 120)
      : `${company.name} — mijoz boti`;

    const description = await this.telegramApi.setMyDescription(
      botDescription,
      token,
    );
    const short = await this.telegramApi.setMyShortDescription(
      shortDescription,
      token,
    );
    const nameResult = await this.telegramApi.setMyName(company.name, token);
    const photoResult = await this.syncCompanyBotPhoto(company, token);

    const profileOk = description.ok && short.ok;
    if (!profileOk) {
      this.logger.warn(
        `Company ${company.id} description sync: long=${description.description ?? 'ok'} short=${short.description ?? 'ok'}`,
      );
    }

    return {
      webhookOk,
      commandsOk: commands,
      descriptionOk: profileOk,
      nameOk: nameResult.ok,
      photoOk: photoResult,
      message:
        webhookMessage ??
        (webhookOk
          ? profileOk
            ? 'Webhook va bot description yangilandi.'
            : `Webhook OK, lekin description yangilanmadi: ${description.description ?? short.description ?? 'xato'}`
          : webhookOk === false && url
            ? `Webhook xato. Description: ${profileOk ? 'OK' : 'xato'}`
            : null),
    };
  }

  /** Logo bor bo‘lsa Telegram profil rasmini yangilaydi; yo‘q bo‘lsa o‘chiradi. */
  private async syncCompanyBotPhoto(
    company: Company,
    token: string,
  ): Promise<boolean | null> {
    const path = resolveLocalUploadPath(company.logoUrl);
    if (!path) {
      if (!company.logoUrl) {
        const removed = await this.telegramApi.removeMyProfilePhoto(token);
        return removed.ok;
      }
      // SVG yoki tashqi URL — Telegram JPG/PNG kutadi
      this.logger.warn(
        `Company ${company.id}: logo Telegramga yuborilmadi (${company.logoUrl})`,
      );
      return null;
    }
    const lower = path.toLowerCase();
    if (lower.endsWith('.svg') || lower.endsWith('.webp')) {
      this.logger.warn(
        `Company ${company.id}: SVG/WEBP logo Telegram profil uchun mos emas`,
      );
      return null;
    }
    const result = await this.telegramApi.setMyProfilePhoto(path, token);
    return result.ok;
  }

  private async probeTelegramHealth(
    company: Company,
  ): Promise<TelegramBotHealth> {
    if (!companyHasCustomerBot(company)) {
      return {
        status: 'disabled',
        detail: null,
        telegramUrl: null,
        lastErrorMessage: null,
      };
    }

    const expectedUrl = this.companyWebhookUrl(company.id);
    if (!expectedUrl) {
      return {
        status: 'no_public_url',
        detail:
          'PUBLIC_API_BASE_URL yo‘q — avtomatik webhook ishlamaydi (ngrok/production URL qo‘ying).',
        telegramUrl: null,
        lastErrorMessage: null,
      };
    }

    const token = company.telegramBotToken!.trim();
    const info = await this.telegramApi.getWebhookInfo(token);
    if (!info) {
      return {
        status: 'error',
        detail: 'Telegram getWebhookInfo javob bermadi (token yoki tarmoq).',
        telegramUrl: null,
        lastErrorMessage: null,
      };
    }

    const telegramUrl =
      typeof info.url === 'string' && info.url.length > 0 ? info.url : null;
    const lastError =
      typeof info.last_error_message === 'string'
        ? info.last_error_message
        : null;

    if (!telegramUrl) {
      return {
        status: 'missing_url',
        detail: 'Telegramda webhook URL bo‘sh — qayta saqlang.',
        telegramUrl: null,
        lastErrorMessage: lastError,
      };
    }

    if (telegramUrl !== expectedUrl) {
      return {
        status: 'mismatch',
        detail: `Telegram boshqa URL ga ulangan: ${telegramUrl}`,
        telegramUrl,
        lastErrorMessage: lastError,
      };
    }

    // URL to‘g‘ri — oxirgi Telegram xatosi eski bo‘lishi mumkin (restart/ngrok).
    // Endpoint ishlayotgan bo‘lsa status "ok"; detail da ogohlantirish qoladi.
    return {
      status: 'ok',
      detail: lastError
        ? `Webhook ulangan. Telegram oxirgi eslatmasi: ${lastError} (botga /start yuborib yangilang)`
        : 'Webhook to‘g‘ri ulangan.',
      telegramUrl,
      lastErrorMessage: lastError,
    };
  }

  private toCompanyProfileView(
    company: Company,
    health?: TelegramBotHealth,
  ) {
    const hasBot = companyHasCustomerBot(company);
    const token = company.telegramBotToken?.trim() || null;
    const secret = company.telegramWebhookSecret?.trim() || null;
    const publicBase = this.publicApiBase();
    return {
      id: company.id,
      name: company.name,
      phone: company.phone,
      customerPhone: company.customerPhone,
      address: company.address,
      logoUrl: company.logoUrl,
      subscriptionStatus: company.subscriptionStatus,
      isActive: company.isActive,
      waiverMaxAmount: company.waiverMaxAmount,
      waiverCommentThreshold: company.waiverCommentThreshold,
      qualityCallEnabled: company.qualityCallEnabled,
      auditRetentionDays: company.auditRetentionDays,
      createdAt: company.createdAt,
      updatedAt: company.updatedAt,
      telegramCustomerBotEnabled: hasBot,
      telegramBotUsername: company.telegramBotUsername,
      telegramBotDescription: company.telegramBotDescription,
      telegramBotTokenConfigured: Boolean(token),
      telegramBotTokenHint: token ? this.maskSecret(token) : null,
      telegramWebhookSecretConfigured: Boolean(secret),
      telegramWebhookSecretHint: secret ? this.maskSecret(secret) : null,
      telegramWebhookPath: `/telegram/webhook/company/${company.id}`,
      telegramWebhookUrl: publicBase
        ? `${publicBase}/telegram/webhook/company/${company.id}`
        : null,
      telegramBotDeepLink: companyBotDeepLink(company.telegramBotUsername),
      telegramBotHealth: health ?? null,
    };
  }

  private maskSecret(value: string): string {
    if (value.length <= 8) return '••••••••';
    return `${'•'.repeat(Math.min(12, value.length - 4))}${value.slice(-4)}`;
  }

  async updateMyLogo(logoUrl: string) {
    const companyId = this.tenantService.requireCompanyId();
    const company = await this.findOne(companyId);
    const before = this.companyAuditSnapshot(company);

    if (company.logoUrl && company.logoUrl !== logoUrl) {
      deleteLocalUpload(company.logoUrl);
    }

    company.logoUrl = logoUrl;
    const saved = await this.companyRepo.save(company);
    await this.domainAudit.record({
      entityType: DomainAuditEntityType.COMPANY,
      entityId: saved.id,
      action: DomainAuditAction.UPDATE,
      note: 'logo',
      snapshot: { before, after: this.companyAuditSnapshot(saved) },
    });
    if (companyHasCustomerBot(saved) && saved.telegramBotToken) {
      await this.syncCompanyBotPhoto(saved, saved.telegramBotToken.trim());
    }
    return saved;
  }

  async removeMyLogo() {
    const companyId = this.tenantService.requireCompanyId();
    const company = await this.findOne(companyId);
    const before = this.companyAuditSnapshot(company);

    deleteLocalUpload(company.logoUrl);
    company.logoUrl = null;
    const saved = await this.companyRepo.save(company);
    await this.domainAudit.record({
      entityType: DomainAuditEntityType.COMPANY,
      entityId: saved.id,
      action: DomainAuditAction.UPDATE,
      note: 'logo_removed',
      snapshot: { before, after: this.companyAuditSnapshot(saved) },
    });
    if (companyHasCustomerBot(saved) && saved.telegramBotToken) {
      await this.telegramApi.removeMyProfilePhoto(
        saved.telegramBotToken.trim(),
      );
    }
    return saved;
  }

  async create(dto: CreateCompanyDto): Promise<CreateCompanyResult> {
    const existingUser = await this.userRepo.findOne({
      where: { phone: dto.adminPhone },
    });

    if (existingUser) {
      throw new ConflictException(
        "Bu telefon raqam boshqa foydalanuvchida ro'yxatdan o'tgan",
      );
    }

    const temporaryPassword =
      dto.adminPassword?.trim() || DEFAULT_ADMIN_PASSWORD;
    const adminFullName = dto.adminFullName?.trim() || `${dto.name} Admin`;
    const passwordHash = await this.authService.hashPassword(temporaryPassword);

    return this.dataSource.transaction(async (manager) => {
      const company = manager.create(Company, {
        name: dto.name,
        phone: dto.phone ?? null,
        subscriptionStatus: dto.subscriptionStatus,
        isActive: dto.subscriptionStatus
          ? syncCompanyActiveFlag(dto.subscriptionStatus)
          : true,
      });
      const savedCompany = await manager.save(company);

      const admin = manager.create(User, {
        companyId: savedCompany.id,
        fullName: adminFullName,
        phone: dto.adminPhone,
        passwordHash,
        role: UserRole.COMPANY_ADMIN,
        isActive: true,
      });
      const savedAdmin = await manager.save(admin);

      return {
        company: savedCompany,
        initialAdmin: {
          id: savedAdmin.id,
          fullName: savedAdmin.fullName,
          phone: savedAdmin.phone,
          role: savedAdmin.role,
          temporaryPassword,
        },
      };
    });
  }

  async update(id: string, dto: UpdateCompanyDto) {
    const company = await this.findOne(id);
    Object.assign(company, dto);

    if (dto.subscriptionStatus !== undefined) {
      company.isActive = syncCompanyActiveFlag(dto.subscriptionStatus);
    }

    return this.companyRepo.save(company);
  }
}
