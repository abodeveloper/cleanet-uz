import { normalizeAddonPricing } from '../../common/utils/addon-pricing.util';
import { CompanyFeaturesService } from '../../common/services/company-features.service';
import sharp from 'sharp';
import { tmpdir } from 'os';
import { join } from 'path';
import { unlink } from 'fs/promises';
import { sanitizeServiceArea } from '../../common/settings/service-area';
import {
  withWorkCalendar,
  workCalendarView,
} from '../../common/settings/work-calendar';
import { CUSTOMER_BOT_COMMANDS } from '../telegram-bot/telegram-customer-copy';
import { sanitizeContactLinks } from '../../common/settings/contact-links';
import { sanitizeNavigationApp } from '../../common/settings/navigation-app';
import { normalizeBonusProgram } from '../../common/settings/bonus-program';
import { sanitizePrintLocale } from '../../common/settings/print-locale';
import { withHoursChange } from '../../common/settings/attendance-history';
import {
  resolveAttendanceRules,
  withWorkshopLocation,
} from '../../common/settings/attendance-rules';
import { sanitizeCustomerBotSettings } from '../../common/settings/customer-bot';
import {
  mergeLeadDeclineReasons,
  readLeadDeclineReasons,
} from '../../common/settings/lead-decline-reasons';
import { createHash, randomBytes } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, IsNull, Not, Repository } from 'typeorm';
import {
  DomainAuditAction,
  DomainAuditEntityType,
  SubscriptionInvoiceStatus,
  SubscriptionSeverity,
  SecurityAuditEvent,
  SessionRevokeReason,
  SubscriptionState,
  SubscriptionStatus,
  UserRole,
} from '../../common/enums';
import {
  isWorkshopRole,
  workshopActingRoles,
} from '../../common/utils/workshop-labor.util';
import {
  buildPaginatedResult,
  resolvePagination,
} from '../../common/dto/pagination.dto';
import { TenantContext } from '../../common/context/tenant.context';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { TenantService } from '../../common/services/tenant.service';
import { DomainAuditService } from '../../common/services/domain-audit.service';
import { CompanyAccessService } from '../../common/services/company-access.service';
import { PlatformTenantService } from '../../common/services/platform-tenant.service';
import { SecurityAuditService } from '../../common/services/security-audit.service';
import type { ClientRequestMeta } from '../../common/utils/request-meta.util';
import { businessDayEndUtc } from '../../common/utils/business-time.util';
import { resolveDateRange } from '../../common/utils/date-range.util';
import { diffFields, hasChanges } from '../../common/utils/field-diff.util';
import { resolveSubscription } from '../../common/subscription/subscription-access';
import {
  deleteLocalUpload,
  resolveLocalUploadPath,
} from '../../common/utils/upload-files.util';
import { applyIlikeSearch } from '../../common/utils/list-search.util';
import { applyListSort } from '../../common/utils/list-sort.util';
import { Company } from '../../entities/company.entity';
import { orderTablesForPurge, PurgeFkEdge } from './company-purge-order';
import {
  resolveAllActionRoles,
  resolveAllowedActions,
  sanitizeActionPermissions,
} from '../../common/permissions/action-permissions';
import {
  resolveAllFieldModes,
  sanitizeFieldRules,
} from '../../common/settings/field-rules';
import {
  resolveAllTimings,
  sanitizeTimingRules,
} from '../../common/settings/timing-rules';
import {
  resolveExpressSlots,
  resolvePackagingRacks,
  resolveWarehouseLocations,
  sanitizeExpressSlots,
  sanitizePackagingRacks,
  sanitizeWarehouseLocations,
} from '../../common/settings/slot-layouts';
import { User } from '../../entities/user.entity';
import { AuthService } from '../auth/auth.service';
import { SessionsService } from '../auth/sessions.service';
import { NotificationSettingsService } from '../notifications/notification-settings.service';
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import { pickOnlineProvider } from '../rahmat/company-online-pay.service';
import { ONLINE_PAY_COLUMNS } from '../rahmat/company-rahmat.service';
import { TelegramApiService } from '../telegram-bot/telegram-api.service';
import { CreateCompanyDto, UpdateCompanyDto } from './dto/company.dto';
import {
  CreateCompanyAdminDto,
  ResetCompanyAdminPasswordDto,
} from './dto/company-admin.dto';
import { UpdateCompanyProfileDto } from './dto/company-profile.dto';
import { FaceAuthService } from '../face-auth/face-auth.service';
import { CompaniesListQueryDto } from './dto/companies-list-query.dto';
import {
  BOT_OWNED_ELSEWHERE_MESSAGE,
  companyBotDeepLink,
  companyHasCustomerBot,
  CUSTOMER_APP_MENU_TEXT,
  customerAppUrl,
  customerBotProfile,
  DEV_WEBHOOK_HOST,
} from './company-telegram.util';

type TelegramBotHealth = {
  status:
    'disabled' | 'ok' | 'mismatch' | 'missing_url' | 'no_public_url' | 'error';
  detail: string | null;
  telegramUrl: string | null;
  lastErrorMessage: string | null;
};

export type OverviewAlertSeverity = 'critical' | 'warning' | 'info';

export type OverviewAlertCode =
  | 'subscription_expired'
  | 'subscription_grace'
  | 'subscription_expiring'
  | 'subscription_suspended'
  | 'subscription_cancelled'
  | 'telegram_health'
  | 'telephony_incomplete'
  | 'archive_purge_ready'
  | 'archive_active';

export type OverviewAlert = {
  code: OverviewAlertCode;
  severity: OverviewAlertSeverity;
};

type TelegramBotSyncResult = {
  webhookOk: boolean | null;
  commandsOk: boolean | null;
  descriptionOk: boolean | null;
  nameOk: boolean | null;
  photoOk: boolean | null;
  message: string | null;
};

/**
 * Vaqtinchalik parol — har korxonaga o'zinikidan.
 *
 * Ilgari hamma yangi rahbarga bir xil `admin123` berilardi: bitta korxonada
 * parol almashtirilmasa, uni bilgan odam boshqa korxonaga ham kirib ko'rardi.
 * Parol yaratilgandan keyin bir marta ko'rsatiladi va saqlanmaydi (faqat hash).
 * Chalkashadigan belgilar (0/O, 1/l/I) ataylab yo'q — telefonda aytish oson.
 */
/**
 * Buyurtma/mijoz/to'lov/chiqimdan TASHQARI ish yozuvlari: bittasi bo'lsa ham
 * korxona «bo'sh» emas. Avtomatik ochiladigan qatorlar (kassalar, ish haqi
 * rejasi, sessiya, jurnal) bu yerga KIRMAYDI — aks holda rahbar bir marta
 * kirgan sinov korxonasini ham darrov o'chirib bo'lmasdi.
 */
const OTHER_BUSINESS_TABLES = [
  'ledger_entries',
  'money_transfers',
  'owner_movements',
  'cash_close_records',
  'cash_shift_counts',
  'employee_payments',
  'payroll_adjustments',
  'self_payout_requests',
  'employee_pay_receipts',
  'cash_handover_shorts',
  'payrolls',
  'staff_liabilities',
  'subscription_invoices',
  'sms_topups',
  'sms_balance_entries',
  'promo_sms_deliveries',
  'promo_sms_campaigns',
  'promo_sms_templates',
  'bonus_lots',
];

const TEMP_PASSWORD_ALPHABET =
  'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';

function generateTemporaryPassword(length = 10): string {
  const bytes = randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += TEMP_PASSWORD_ALPHABET[bytes[i] % TEMP_PASSWORD_ALPHABET.length];
  }
  return out;
}

/**
 * Sirning nazorat jurnaliga tushadigan ko'rinishi.
 *
 * Token/secret qiymati jurnalga tushmasligi kerak (jurnal super adminga
 * qaytadi va uzoq saqlanadi), lekin «almashtirildi» degan fakt ko'rinishi
 * shart — shuning uchun qaytarib bo'lmaydigan qisqa barmoq izi yoziladi.
 */
function secretFingerprint(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  return `••••${createHash('sha256').update(trimmed).digest('hex').slice(0, 8)}`;
}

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

/** Korxonaning birinchi faol rahbari (yaratilgan vaqt bo'yicha). */
export type PrimaryAdminContact = {
  fullName: string;
  phone: string;
};

/** Korxona nuqtasi (radiussiz) — aloqa kartasi va audit uchun. */
function workshopPointOf(
  company: Company,
): { lat: number; lng: number } | null {
  const location = resolveAttendanceRules(company.attendanceRules).location;
  return location ? { lat: location.lat, lng: location.lng } : null;
}

/**
 * Hudud ISHLAYDIGAN shaklda: radius ham, sex nuqtasi ham bor. Aks holda
 * `null` — ekran ogohlantirmaydi (hukm qiladigan narsa yo'q).
 */
function serviceAreaView(company: Company) {
  const area = sanitizeServiceArea(company.serviceArea);
  const center = workshopPointOf(company);
  if (area.radiusKm == null || !center) return null;
  return { radiusKm: area.radiusKm, outside: area.outside, center };
}

/**
 * Bot avatari logotipdan: 640×640 oq kvadrat, logotip o'rtada 70% — Telegram
 * aylana qilib kesganda chetlari yo'qolmasin. Vaqtinchalik JPEG fayl yo'li.
 */
async function botAvatarFromLogo(path: string): Promise<string> {
  const size = 640;
  const inner = Math.round(size * 0.7);
  const logo = await sharp(path, { density: 300 })
    .resize(inner, inner, {
      fit: 'contain',
      background: { r: 255, g: 255, b: 255, alpha: 1 },
    })
    .flatten({ background: '#ffffff' })
    .png()
    .toBuffer();
  const out = join(
    tmpdir(),
    `bot-avatar-${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`,
  );
  await sharp({
    create: { width: size, height: size, channels: 3, background: '#ffffff' },
  })
    .composite([{ input: logo, gravity: 'center' }])
    .jpeg({ quality: 90 })
    .toFile(out);
  return out;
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
    private readonly companyAccess: CompanyAccessService,
    private readonly platformTenant: PlatformTenantService,
    private readonly securityAudit: SecurityAuditService,
    private readonly notificationSettings: NotificationSettingsService,
    private readonly platformSettings: PlatformSettingsService,
    private readonly faceAuth: FaceAuthService,
    private readonly sessions: SessionsService,
    private readonly config: ConfigService,
    private readonly features: CompanyFeaturesService,
  ) {}

  private companyAuditSnapshot(company: Company): Record<string, unknown> {
    return {
      name: company.name,
      isDemo: company.isDemo,
      phone: company.phone,
      customerPhone: company.customerPhone,
      address: company.address,
      contactLinks: sanitizeContactLinks(company.contactLinks),
      workshopLocation: workshopPointOf(company),
      workCalendar: workCalendarView(company.attendanceRules),
      navigationApp: sanitizeNavigationApp(company.navigationApp),
      leadAutoAssign: company.leadAutoAssign,
      leadDeclineReasons: readLeadDeclineReasons(company.leadDeclineReasons),
      printLocale: sanitizePrintLocale(company.printLocale),
      serviceArea: sanitizeServiceArea(company.serviceArea),
      logoUrl: company.logoUrl,
      waiverMaxAmount: company.waiverMaxAmount,
      waiverCommentThreshold: company.waiverCommentThreshold,
      qualityCallEnabled: company.qualityCallEnabled,
      autoPromiseEnabled: company.autoPromiseEnabled,
      internalRulesEnabled: company.internalRulesEnabled,
      addonPricing: normalizeAddonPricing(company.addonPricing),
      itemLabelsEnabled: company.itemLabelsEnabled,
      itemLabelBadLimit: company.itemLabelBadLimit,
      itemLabelBadWindowMinutes: company.itemLabelBadWindowMinutes,
      pickupContractRequired: company.pickupContractRequired,
      faceLoginRequired: company.faceLoginRequired,
      aiEnabled: company.aiEnabled,
      aiMonthlyUsd: company.aiMonthlyUsd,
      aiDailyUserLimit: company.aiDailyUserLimit,
      aiRoleLimits: company.aiRoleLimits,
      aiTalkMinutes: company.aiTalkMinutes,
      smsAllowed: company.smsAllowed,
      rahmatAllowed: company.rahmatAllowed,
      rahmatOnlineEnabled: company.rahmatOnlineEnabled,
      smsMonthlyLimit: company.smsMonthlyLimit,
      smsBilling: company.smsBilling,
      smsMarkupPct: company.smsMarkupPct,
      smsPromoMonthlyMax: company.smsPromoMonthlyMax,
      customerSmsEnabled: company.customerSmsEnabled,
      customerSmsGroups: company.customerSmsGroups,
      auditRetentionDays: company.auditRetentionDays,
      orderHistoryRetentionDays: company.orderHistoryRetentionDays,
      attendancePhotoRetentionDays: company.attendancePhotoRetentionDays,
      actionPermissions: company.actionPermissions,
      fieldRules: company.fieldRules,
      timingRules: resolveAllTimings(company.timingRules),
      customerBotSettings: sanitizeCustomerBotSettings(
        company.customerBotSettings,
      ),
      packagingRacks: resolvePackagingRacks(company.packagingRacks),
      dryingLocations: resolveExpressSlots(company.dryingLocations),
      intakeLocations: resolveExpressSlots(company.intakeLocations),
      warehouseLocations: resolveWarehouseLocations(company.warehouseLocations),
      telegramBotUsername: company.telegramBotUsername,
      telegramBotDescription: company.telegramBotDescription,
      // Sir qiymatlar jurnalga XOM holda yozilmaydi: `getOverview` bu
      // snapshotni super adminga qaytaradi, jurnal esa yillab saqlanadi.
      // Barmoq izi tokenni oshkor qilmaydi, lekin almashtirilgani ko'rinadi.
      telegramBotToken: secretFingerprint(company.telegramBotToken),
      telegramWebhookSecret: secretFingerprint(company.telegramWebhookSecret),
    };
  }

  async findAll(query: CompaniesListQueryDto) {
    const { page, limit, skip } = resolvePagination(query);
    const warnDays = await this.companyAccess.getWarnDays();

    const qb = this.companyRepo.createQueryBuilder('company').select([
      // Ro'yxatga faqat kerakli ustunlar. Xom entity qaytarilsa javobda har
      // bir korxonaning bot tokeni va telefoniya kalitlari ham ketardi —
      // ular hech qachon brauzerga chiqmasligi kerak.
      'company.id',
      'company.name',
      'company.phone',
      'company.logoUrl',
      'company.subscriptionStatus',
      'company.isActive',
      'company.subscriptionExpiresAt',
      'company.isUnlimited',
      'company.suspendedAt',
      'company.graceDays',
      'company.archivedAt',
      'company.monthlyFee',
      'company.createdAt',
    ]);

    // Platformaning o'z korxonasi mijoz emas — ro'yxatda ko'rinmaydi.
    await this.platformTenant.applyCustomerScope(qb, 'company');

    applyIlikeSearch(qb, query.search, ['company.name', 'company.phone']);

    // Arxivlangan korxona standart ro'yxatda ko'rinmaydi — ular endi mijoz
    // emas, lekin ma'lumoti saqlanib turadi.
    if (query.archived === 'only') {
      qb.andWhere('company.isActive = false');
    } else if (query.archived === 'cleanup') {
      // Arxivda saqlash muddatini o'tab bo'lganlar — tozalash navbati.
      const { purgeAfterDays } = await this.companyAccess.getRetention();
      const threshold = new Date(
        Date.now() - purgeAfterDays * 24 * 60 * 60 * 1000,
      );
      qb.andWhere('company.isActive = false').andWhere(
        'company.archivedAt <= :purgeThreshold',
        { purgeThreshold: threshold },
      );
    } else if (query.archived !== 'all') {
      qb.andWhere('company.isActive = true');
    }

    if (query.plan) {
      qb.andWhere('company.planCode = :plan', { plan: query.plan });
    }

    if (query.subscriptionStatus) {
      qb.andWhere('company.subscriptionStatus = :subscriptionStatus', {
        subscriptionStatus: query.subscriptionStatus,
      });
    }

    if (query.expiry) {
      const now = new Date();
      // Qoida `resolveSubscription` bilan bir xil bo'lishi shart: bayroq
      // yoqilgan YOKI sana umuman yo'q — ikkalasi ham cheksiz. Aks holda
      // ro'yxat «Cheksiz» deb ko'rsatgan korxona cheksizlar filtriga tushmaydi.
      const UNLIMITED =
        '(company.isUnlimited = true OR company.subscriptionExpiresAt IS NULL)';
      const LIMITED =
        '(company.isUnlimited = false AND company.subscriptionExpiresAt IS NOT NULL)';

      // Imtiyozli muhlat korxonaga xos bo'lishi mumkin (`grace_days`),
      // shuning uchun chegara SQL'da har bir qator uchun hisoblanadi —
      // `resolveSubscription` bilan bir xil qoida.
      const GRACE_END =
        "company.subscriptionExpiresAt + (COALESCE(company.graceDays, :defaultGraceDays) || ' days')::interval";
      const defaultGraceDays = (await this.companyAccess.getDefaults())
        .graceDays;

      if (query.expiry === 'unlimited') {
        qb.andWhere(UNLIMITED);
      } else if (query.expiry === 'grace') {
        // Muddati o'tgan, lekin muhlat hali tugamagan — ish davom etyapti.
        qb.andWhere(LIMITED)
          .andWhere('company.subscriptionExpiresAt < :now', { now })
          .andWhere(`${GRACE_END} > :now`, { now, defaultGraceDays });
      } else if (query.expiry === 'expired') {
        // Muhlat ham tugagan — tizim faqat ko'rish rejimida.
        qb.andWhere(LIMITED).andWhere(`${GRACE_END} <= :now`, {
          now,
          defaultGraceDays,
        });
      } else {
        // Ogohlantirish oynasi ichida: muddati hali bor, lekin yaqin.
        qb.andWhere(LIMITED).andWhere(
          'company.subscriptionExpiresAt BETWEEN :now AND :warnUntil',
          { now, warnUntil: this.warnUntil(now, warnDays) },
        );
      }
    }

    if (query.admin === 'none') {
      // Faol rahbari yo'q korxona — hech kim tizimga kira olmaydi, super
      // admin uni ko'rib, rahbar tayinlashi kerak.
      qb.andWhere(
        `NOT EXISTS (
           SELECT 1 FROM "users" u
           WHERE u.company_id = company.id
             AND u.role = :adminRole
             AND u.is_active = true
         )`,
        { adminRole: UserRole.COMPANY_ADMIN },
      );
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
        subscriptionExpiresAt: 'company.subscriptionExpiresAt',
        createdAt: 'company.createdAt',
      },
      { column: 'company.createdAt', direction: 'DESC' },
    );

    qb.skip(skip).take(limit);

    const [data, total] = await qb.getManyAndCount();

    // Ro'yxatdagi «Holat» — XOM ustun emas, HISOBLANGAN holat. Arxivlanganlik,
    // muddat tugashi va to'xtatilganlik turli ustunlarda yotadi; ularni
    // ro'yxatda qaytadan birlashtirish ikki xil haqiqat yaratadi va sahifa
    // bilan ro'yxat bir-biriga zid ko'rsata boshlaydi.
    const defaults = await this.companyAccess.getDefaults();
    const companyIds = data.map((c) => c.id);
    const [admins, usagePreview] = await Promise.all([
      this.findPrimaryAdmins(companyIds),
      this.getUsagePreview(companyIds),
    ]);
    const rows = data.map((company) => ({
      ...company,
      state: resolveSubscription(company, defaults).state,
      primaryAdmin: admins.get(company.id) ?? null,
      usagePreview: usagePreview.get(company.id) ?? { orders: 0, users: 0 },
    }));

    return buildPaginatedResult(rows, total, page, limit);
  }

  /** Ro‘yxat uchun engil preview — faqat buyurtma va xodim soni. */
  private async getUsagePreview(
    companyIds: string[],
  ): Promise<Map<string, { orders: number; users: number }>> {
    const map = new Map<string, { orders: number; users: number }>();
    if (companyIds.length === 0) return map;

    for (const id of companyIds) {
      map.set(id, { orders: 0, users: 0 });
    }

    const [orderRows, userRows] = (await Promise.all([
      this.dataSource.query(
        `SELECT company_id AS id, COUNT(*)::int AS count
         FROM "orders"
         WHERE company_id = ANY($1::uuid[])
         GROUP BY company_id`,
        [companyIds],
      ),
      this.dataSource.query(
        `SELECT company_id AS id, COUNT(*)::int AS count
         FROM "users"
         WHERE company_id = ANY($1::uuid[])
         GROUP BY company_id`,
        [companyIds],
      ),
    ])) as [
      Array<{ id: string; count: number }>,
      Array<{ id: string; count: number }>,
    ];

    for (const row of orderRows) {
      const current = map.get(row.id) ?? { orders: 0, users: 0 };
      current.orders = Number(row.count) || 0;
      map.set(row.id, current);
    }
    for (const row of userRows) {
      const current = map.get(row.id) ?? { orders: 0, users: 0 };
      current.users = Number(row.count) || 0;
      map.set(row.id, current);
    }

    return map;
  }

  /**
   * Har korxonaning birinchi faol rahbarini qaytaradi (yaratilgan vaqt bo'yicha).
   * Ro'yxat va super admin kartasi shu ma'lumotdan foydalanadi.
   */
  async findPrimaryAdmins(
    companyIds: string[],
  ): Promise<Map<string, PrimaryAdminContact>> {
    if (companyIds.length === 0) return new Map();

    const users = await this.userRepo.find({
      where: {
        companyId: In(companyIds),
        role: UserRole.COMPANY_ADMIN,
        isActive: true,
      },
      select: ['companyId', 'fullName', 'phone', 'createdAt'],
      order: { createdAt: 'ASC' },
    });

    const map = new Map<string, PrimaryAdminContact>();
    for (const user of users) {
      if (!user.companyId || map.has(user.companyId)) continue;
      map.set(user.companyId, {
        fullName: user.fullName,
        phone: user.phone,
      });
    }
    return map;
  }

  /** Ogohlantirish oynasining oxirgi nuqtasi. */
  private warnUntil(now: Date, warnDays = 7): Date {
    return new Date(now.getTime() + warnDays * 24 * 60 * 60 * 1000);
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
    return this.toCompanyProfileView(
      company,
      await this.probeTelegramHealth(company),
    );
  }

  private async actingRolesOf(
    companyId: string,
    user: AuthUser,
  ): Promise<UserRole[] | undefined> {
    if (!isWorkshopRole(user.role)) return undefined;
    const row = await this.userRepo.findOne({
      where: { id: user.userId, companyId },
      select: ['id', 'role', 'workshopJobs'],
    });
    return row ? workshopActingRoles(row) : undefined;
  }

  async getBranding(user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const company = await this.findOne(companyId);
    const onlinePayProvider = pickOnlineProvider(
      await this.companyRepo.findOne({
        where: { id: companyId },
        select: [...ONLINE_PAY_COLUMNS],
      }),
      await this.platformSettings.getPublicApiBaseUrl(),
    );
    return {
      name: company.name,
      logoUrl: company.logoUrl,
      // AI yordamchi tugmasi — faqat `false` da yashiriladi (eski mijoz
      // maydonni bilmaydi va tugmani ko‘rsataveradi; server baribir rad etadi).
      // Tarif ham (`ai_assistant`) — server eshigi bilan bir qoida.
      aiEnabled:
        company.aiEnabled !== false &&
        (await this.features.has(companyId, 'ai_assistant')),
      waiverMaxAmount: company.waiverMaxAmount,
      waiverCommentThreshold: company.waiverCommentThreshold,
      // Menyu va sahifa ruxsatlari uchun — hisoblangan holda (rahbar ichida).
      actionPermissions: resolveAllActionRoles(company.actionPermissions),
      // Joriy foydalanuvchi bajara oladigan amallar (userIds filtri bilan).
      // Tsex xodimi — bo'limlardagi ishlari bo'yicha (`workshopActingRoles`).
      allowedActions: resolveAllowedActions(
        user.userId,
        user.role,
        company.actionPermissions,
        await this.actingRolesOf(companyId, user),
      ),
      // Maydon rejimlari — dialoglarda maydonni ko'rsatish/majburlash uchun.
      fieldRules: resolveAllFieldModes(company.fieldRules),
      timingRules: resolveAllTimings(company.timingRules),
      // Voz kechish sabablari: operator tanlovi va hisobotdagi nomlar.
      leadDeclineReasons: readLeadDeclineReasons(company.leadDeclineReasons),
      // Menyu bandi va marshrut shu bayroqqa qaraydi.
      internalRulesEnabled: company.internalRulesEnabled,
      addonPricing: normalizeAddonPricing(company.addonPricing),
      // Sarlavhadagi «Mijoz QR'i» — Kabinetdagi «Bonus» QR'i shunda bor.
      bonusProgramEnabled: normalizeBonusProgram(company.bonusProgram).enabled,
      itemLabelsEnabled: company.itemLabelsEnabled,
      itemLabelBadLimit: company.itemLabelBadLimit,
      itemLabelBadWindowMinutes: company.itemLabelBadWindowMinutes,
      pickupContractRequired: company.pickupContractRequired,
      // «Yo'l» / «Xaritada ochish» tugmalari — haydovchiga ham kerak.
      navigationApp: sanitizeNavigationApp(company.navigationApp),
      // Buyurtma formasidagi «aksiya SMS'iga rozi» katagi — Cleanet SMS'ga
      // ruxsat bergan bo'lsa. Rahbarning buyurtma SMS'i o'chirgichi aksiyaga
      // tegmaydi (owner 2026-12-06).
      promoSmsOn: company.smsAllowed !== false,
      printLocale: sanitizePrintLocale(company.printLocale),
      // Xizmat hududi — forma ogohlantirishi uchun markazi (sex nuqtasi) bilan.
      serviceArea: serviceAreaView(company),
      // «Davomat» menyu bandi va ertalabki eslatma shu bayroqqa qaraydi.
      attendanceEnabled: company.attendanceEnabled,
      // «Murojaatlar» menyu bandi — mijoz botidan buyurtma qabul qilinsa
      // (yoki telefoniya yoqilgan bo'lsa — `telephonyEnabled`, frontendda).
      botOrderingEnabled:
        sanitizeCustomerBotSettings(company.customerBotSettings).ordering &&
        (await this.features.has(companyId, 'bot_ordering')),
      // «AI suhbatlar» menyu bandi — mijoz botida AI yoqilgan (super admin
      // o'chirgichi ham).
      botAiChatEnabled:
        company.aiEnabled !== false &&
        sanitizeCustomerBotSettings(company.customerBotSettings).ai.enabled &&
        (await this.features.has(companyId, 'customer_bot_ai')),
      // «Yozishmalar» menyu bandi — korxonaga Instagram ulangan.
      instagramConnected: await this.hasInstagram(companyId),
      // IP telefoniya yoqilganmi — xodimda ichki raqam maydoni shu bayroqqa qaraydi.
      telephonyEnabled: company.telephonyEnabled,
      // Onlayn to'lov (Click yoki Rahmat) — tenderda QR/havola; yo'q bo'lsa qo'lda
      // Click. Nomi eski: mobil ilova shu maydonni o'qiydi.
      clickOnlineReady: onlinePayProvider !== null,
      // Qaysi tizim — ekrandagi nom uchun.
      onlinePayProvider,
    };
  }

  /** Korxonada ulangan (uzilmagan) Instagram hisobi bormi. */
  private async hasInstagram(companyId: string): Promise<boolean> {
    const rows: unknown[] = await this.dataSource.query(
      `SELECT 1 FROM company_instagram_accounts
        WHERE company_id = $1 AND disconnected_at IS NULL LIMIT 1`,
      [companyId],
    );
    return rows.length > 0;
  }

  /**
   * «Ichida» ga qaytishda donasiga narxlangan ish qolmasin: dona narxini m²
   * narxining ichiga qo'shib bo'lmaydi, mijoz esa bitta narx ko'rishi kerak.
   */
  private async assertNoPiecePricedWorks(companyId: string): Promise<void> {
    const rows: { name: string; works: string }[] = await this.dataSource.query(
      `SELECT COALESCE(s.item_name, s.name) AS name,
              string_agg(DISTINCT a->>'name', ', ') AS works
         FROM services s, jsonb_array_elements(s.addons) a
        WHERE s.company_id = $1 AND s.archived_at IS NULL
          AND a->>'per' = 'piece'
        GROUP BY 1 ORDER BY 1`,
      [companyId],
    );
    if (!rows.length) return;
    throw new BadRequestException(
      `Avval «Xizmatlar» da donasiga narxlangan ishlarni m² yoki kg narxiga o‘tkazing: ${rows
        .map((r) => `${r.name} (${r.works})`)
        .join('; ')}`,
    );
  }

  async updateMyCompany(dto: UpdateCompanyProfileDto) {
    const companyId = this.tenantService.requireCompanyId();
    const company = await this.findOne(companyId);
    const before = this.companyAuditSnapshot(company);
    const hadBot = companyHasCustomerBot(company);
    const previousToken = company.telegramBotToken?.trim() || null;
    const previousUsername = company.telegramBotUsername?.trim() || null;
    // Bot profiliga (tavsif, nom, aloqa) kiradigan qiymatlar — saqlashdan
    // keyin solishtiriladi: forma bitta va har «Saqlash» hammasini yuboradi.
    const profileBefore = JSON.stringify(customerBotProfile(company));
    const secretBefore = company.telegramWebhookSecret ?? null;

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

    if (dto.autoPromiseEnabled !== undefined) {
      company.autoPromiseEnabled = dto.autoPromiseEnabled;
    }

    if (dto.internalRulesEnabled !== undefined) {
      company.internalRulesEnabled = dto.internalRulesEnabled;
    }

    if (dto.addonPricing !== undefined) {
      const next = normalizeAddonPricing(dto.addonPricing);
      if (
        next.mode === 'included' &&
        normalizeAddonPricing(company.addonPricing).mode === 'separate'
      ) {
        await this.assertNoPiecePricedWorks(company.id);
      }
      company.addonPricing = next;
    }

    if (dto.itemLabelsEnabled !== undefined) {
      // Boshlanish vaqti faqat yoqilganda: har saqlashda surilmasin.
      if (dto.itemLabelsEnabled && !company.itemLabelsEnabled) {
        company.itemLabelsEnabledAt = new Date();
      }
      company.itemLabelsEnabled = dto.itemLabelsEnabled;
    }

    if (dto.pickupContractRequired !== undefined) {
      if (dto.pickupContractRequired && !company.pickupContractRequired) {
        company.pickupContractRequiredAt = new Date();
      }
      company.pickupContractRequired = dto.pickupContractRequired;
    }

    if (dto.printLocale !== undefined) {
      company.printLocale = sanitizePrintLocale(dto.printLocale);
    }

    if (dto.itemLabelBadLimit !== undefined) {
      company.itemLabelBadLimit = dto.itemLabelBadLimit;
    }

    if (dto.itemLabelBadWindowMinutes !== undefined) {
      company.itemLabelBadWindowMinutes = dto.itemLabelBadWindowMinutes;
    }

    if (dto.faceLoginRequired !== undefined) {
      if (dto.faceLoginRequired && !company.faceLoginRequired) {
        await this.faceAuth.assertCanEnable(TenantContext.getUserId());
        await this.features.assert(companyId, 'face_login');
      }
      company.faceLoginRequired = dto.faceLoginRequired;
    }

    if (dto.auditRetentionDays !== undefined) {
      company.auditRetentionDays = dto.auditRetentionDays;
    }

    if (dto.orderHistoryRetentionDays !== undefined) {
      company.orderHistoryRetentionDays = dto.orderHistoryRetentionDays;
    }

    if (dto.attendancePhotoRetentionDays !== undefined) {
      company.attendancePhotoRetentionDays = dto.attendancePhotoRetentionDays;
    }

    if (dto.actionPermissions !== undefined) {
      // Noma'lum amal/rol tashlanadi; bo'sh ro'yxat = defaultga qaytish.
      company.actionPermissions = sanitizeActionPermissions(
        dto.actionPermissions,
      );
    }

    if (dto.fieldRules !== undefined) {
      // Qo'shiladi, almashtirilmaydi: qabul/quritish/javon rejimini
      // «Sexdagi joylar» (`PlaceAreasService`) yozadi, bu forma esa faqat
      // ombor rejimini yuboradi. Butun obyektni almashtirish o'sha uch
      // rejimni jim defaultga qaytarar edi.
      company.fieldRules = {
        ...(company.fieldRules ?? {}),
        ...sanitizeFieldRules(dto.fieldRules),
      };
    }

    if (dto.contactLinks !== undefined) {
      company.contactLinks = sanitizeContactLinks(dto.contactLinks);
    }

    if (dto.leadAutoAssign !== undefined) {
      company.leadAutoAssign = dto.leadAutoAssign;
    }
    if (dto.leadDeclineReasons !== undefined) {
      company.leadDeclineReasons = mergeLeadDeclineReasons(
        company.leadDeclineReasons,
        dto.leadDeclineReasons,
      );
    }
    if (dto.navigationApp !== undefined) {
      company.navigationApp = sanitizeNavigationApp(dto.navigationApp);
    }

    if (dto.serviceArea !== undefined) {
      company.serviceArea = sanitizeServiceArea(dto.serviceArea);
    }

    if (dto.workCalendar !== undefined) {
      const before = company.attendanceRules;
      company.attendanceRules = withWorkCalendar(
        before,
        dto.workCalendar,
      ) as Company['attendanceRules'];
      // Ish kunlari davomatniki bilan bitta — o'tgan kunlar o'zgarmasin.
      if (company.attendanceEnabledAt) {
        company.attendanceHistory = withHoursChange(
          company.attendanceHistory,
          before,
          company.attendanceRules,
          new Date(),
        );
      }
    }

    if (dto.workshopLocation !== undefined) {
      company.attendanceRules = withWorkshopLocation(
        company.attendanceRules,
        dto.workshopLocation,
      ) as Company['attendanceRules'];
    }

    if (dto.customerBotSettings !== undefined) {
      company.customerBotSettings = sanitizeCustomerBotSettings(
        keepStoredCabinet(
          keepStoredFaq(dto.customerBotSettings, company.customerBotSettings),
          company.customerBotSettings,
        ),
      );
    }
    if (dto.timingRules !== undefined) {
      company.timingRules = sanitizeTimingRules(dto.timingRules);
    }

    if (dto.warehouseLocations !== undefined) {
      company.warehouseLocations = sanitizeWarehouseLocations(
        dto.warehouseLocations,
      );
    }

    if (dto.intakeLocations !== undefined) {
      company.intakeLocations = sanitizeExpressSlots(dto.intakeLocations);
    }

    if (dto.dryingLocations !== undefined) {
      // Joylar soni kamaytirilsa eski yozuvlar tegilmaydi (buyum jismonan
      // o'sha yerda), sxemadan tashqarida qolgan «tezkor» belgisi esa
      // tashlanadi — u hech qachon ko'rinmaydigan o'lik belgi bo'lardi.
      company.dryingLocations = sanitizeExpressSlots(dto.dryingLocations);
    }

    if (dto.packagingRacks !== undefined) {
      // O'lcham kichraytirilsa eski javondagi buyumlar tegilmaydi: ular
      // JISMONAN o'sha yerda turibdi. Tanlov oynasi to'rdan tashqarida
      // qolgan joyni alohida ko'rsatadi.
      company.packagingRacks = sanitizePackagingRacks(dto.packagingRacks);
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

    // Bot uzilsa ham tavsif QOLADI: ilgari u shu yerda tozalanardi va bot
    // ulanmagan korxonada istalgan sozlamani saqlash yozilgan matnni o'chirardi.

    // Token + username bor, secret yo‘q → avtomatik yaratish
    const willHaveBot =
      Boolean(company.telegramBotToken?.trim()) &&
      Boolean(company.telegramBotUsername?.trim());
    if (willHaveBot && !company.telegramWebhookSecret?.trim()) {
      company.telegramWebhookSecret = randomBytes(24).toString('hex');
    }

    const saved = await this.companyRepo.save(company);
    const hasBot = companyHasCustomerBot(saved);

    // Sozlamalar bir nechta bo'limga bo'lingan, lekin forma bitta —
    // «Saqlash» bosilgani hali o'zgarish degani emas. Faqat haqiqiy
    // o'zgarish yoziladi va u `changes` shaklida ko'rinadi.
    const after = this.companyAuditSnapshot(saved);
    const changes = diffFields(before, after);
    if (hasChanges(changes)) {
      await this.domainAudit.record({
        entityType: DomainAuditEntityType.COMPANY,
        entityId: saved.id,
        action: DomainAuditAction.UPDATE,
        snapshot: { before, after, changes },
      });
    }

    // Bot yoqilganda yoki BOSHQA botga almashganda — mijozlar qayta
    // bog'lashi kerak. Faqat HAQIQIY o'zgarish: sozlamalar formasi bitta va
    // har saqlashda username yuboriladi — ilgari shu sababdan istalgan
    // sozlamani (muddat, javon…) saqlash BARCHA mijozlarni botdan uzardi.
    const botChanged =
      (saved.telegramBotToken?.trim() || null) !== previousToken ||
      (saved.telegramBotUsername?.trim() || null) !== previousUsername;
    if (hasBot && (!hadBot || botChanged)) {
      await this.clearCustomerTelegramLinks(saved.id);
    }
    if (!hasBot && hadBot) {
      await this.clearCustomerTelegramLinks(saved.id);
    }

    // Telegram'ga faqat o'zgarganda yoziladi (`setMyName` qattiq
    // cheklangan) — maydon YUBORILGANI emas, QIYMATI o'zgargani.
    const telegramTouched =
      botChanged ||
      (saved.telegramWebhookSecret ?? null) !== secretBefore ||
      JSON.stringify(customerBotProfile(saved)) !== profileBefore ||
      hadBot !== hasBot;

    const sync = telegramTouched
      ? await this.syncCompanyTelegramBot(saved, hadBot, previousToken)
      : null;
    const health = await this.probeTelegramHealth(saved);

    return {
      ...(await this.toCompanyProfileView(saved, health)),
      telegramBotSync: sync,
    };
  }

  /**
   * «Qayta ulash» — webhook'ni majburan qayta yozadi. O'zgarishsiz «Saqlash»
   * buni qilmaydi (`telegramTouched`), shuning uchun nosoz botda alohida amal
   * kerak. Mijozlar bog'lanishi va bot profili tegilmaydi.
   */
  async reconnectMyBot() {
    const companyId = this.tenantService.requireCompanyId();
    const company = await this.findOne(companyId);
    if (!companyHasCustomerBot(company)) {
      throw new BadRequestException('Avval bot nomi va tokenini kiriting');
    }
    if (!company.telegramWebhookSecret?.trim()) {
      company.telegramWebhookSecret = randomBytes(24).toString('hex');
      await this.companyRepo.save(company);
    }
    const link = await this.linkCompanyWebhook(
      company.id,
      company.telegramBotToken!.trim(),
      company.telegramWebhookSecret,
    );
    return {
      ...(await this.toCompanyProfileView(
        company,
        await this.probeTelegramHealth(company),
      )),
      telegramBotSync: {
        webhookOk: link.ok,
        commandsOk: null,
        descriptionOk: null,
        nameOk: null,
        photoOk: null,
        message: link.ok ? 'Bot qayta ulandi' : link.message,
      } satisfies TelegramBotSyncResult,
    };
  }

  /** Webhook'ni yozadi — saqlash ham, «Qayta ulash» ham shu yerdan. */
  private async linkCompanyWebhook(
    companyId: string,
    token: string,
    secret: string,
  ): Promise<{ ok: boolean; message: string | null }> {
    const url = await this.companyWebhookUrl(companyId);
    if (!url) {
      return {
        ok: false,
        message:
          'Ulanish avtomatik sozlanmadi — Cleanet yordamiga murojaat qiling.',
      };
    } else if (await this.webhookOwnedElsewhere(token, url)) {
      // Lokal muhitda ishlayotgan serverning botini o'g'irlamaslik uchun.
      return { ok: false, message: BOT_OWNED_ELSEWHERE_MESSAGE };
    } else {
      const webhook = await this.telegramApi.setWebhook(url, secret, token);
      if (webhook.ok) return { ok: true, message: null };
      this.logger.warn(
        `Company ${companyId} setWebhook failed: ${webhook.description}`,
      );
      return {
        ok: false,
        message:
          'Telegram botni ulamadi. Bot nomi va tokeni BotFather dagidek yozilganini tekshiring.',
      };
    }
  }

  private async clearCustomerTelegramLinks(companyId: string): Promise<void> {
    await this.dataSource.query(
      `UPDATE customers SET telegram_chat_id = NULL
       WHERE company_id = $1 AND telegram_chat_id IS NOT NULL`,
      [companyId],
    );
  }

  private async publicApiBase(): Promise<string | null> {
    return this.platformSettings.getPublicApiBaseUrl();
  }

  /**
   * Menyudagi «Kabinet» — mijozning buyurtmalari va hisobi (Mini App).
   * HTTPS manzil bo'lmasa (lokal) tugmaga tegilmaydi.
   */
  private async syncCustomerAppButton(companyId: string, token: string) {
    const url = customerAppUrl(
      this.config.get<string>('FRONTEND_URL'),
      companyId,
    );
    if (!url) return;
    // Tarifda Kabinet yo'q — odatiy buyruqlar menyusi (`null`).
    const open = await this.features.has(companyId, 'kabinet');
    const res = await this.telegramApi.setChatMenuButton(
      open ? url : null,
      CUSTOMER_APP_MENU_TEXT,
      token,
    );
    if (!res.ok) {
      this.logger.warn(
        `Company ${companyId}: setChatMenuButton — ${res.description}`,
      );
    }
  }

  private async companyWebhookUrl(companyId: string): Promise<string | null> {
    const base = await this.publicApiBase();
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
            ? 'Bot uzildi'
            : 'Bot Cleanet dan uzildi, lekin Telegram javob bermadi',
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
        message: 'Bot nomi yoki tokeni yetarli emas',
      };
    }

    const link = await this.linkCompanyWebhook(company.id, token, secret);

    // Ro'yxat bot bilan BITTA manbadan — aks holda yangi buyruq botda
    // ishlaydi-yu, menyuda ko'rinmaydi.
    const commands = await this.telegramApi.setMyCommands(
      CUSTOMER_BOT_COMMANDS.uz,
      token,
    );
    await this.telegramApi.setMyCommands(CUSTOMER_BOT_COMMANDS.ru, token, 'ru');
    await this.syncCustomerAppButton(company.id, token);

    const profile = customerBotProfile(company);
    const description = await this.telegramApi.setMyDescription(
      profile.description,
      token,
    );
    const short = await this.telegramApi.setMyShortDescription(
      profile.shortDescription,
      token,
    );
    // Ruscha Telegram'li mijoz tavsifni o'z tilida ko'rsin.
    await this.telegramApi.setMyDescription(profile.descriptionRu, token, 'ru');
    await this.telegramApi.setMyShortDescription(
      profile.shortDescriptionRu,
      token,
      'ru',
    );
    const nameResult = await this.telegramApi.setMyName(profile.name, token);
    const photoResult = await this.syncCompanyBotPhoto(company, token);

    const profileOk = description.ok && short.ok;
    if (!profileOk) {
      this.logger.warn(
        `Company ${company.id} description sync: long=${description.description ?? 'ok'} short=${short.description ?? 'ok'}`,
      );
    }

    return {
      webhookOk: link.ok,
      commandsOk: commands,
      descriptionOk: profileOk,
      nameOk: nameResult.ok,
      photoOk: photoResult,
      message:
        link.message ??
        (profileOk
          ? 'Saqlandi, bot yangilandi'
          : 'Saqlandi, lekin Telegram bot tavsifini yangilamadi. Birozdan keyin qayta saqlang.'),
    };
  }

  /**
   * Lokal (production bo'lmagan) server ishlayotgan serverning botiga
   * ulanmoqchimi? Bitta bot tokenida webhook BITTA: lokal bazada production
   * botining tokeni bo'lsa, lokalda «Saqlash» webhook'ni o'ziga ko'chirib,
   * haqiqiy mijozlarning xabarlari serverga yetmay qolardi (production'da
   * bot «eski» bo'lib qolgan, faqat serverda qayta saqlash tuzatardi).
   * Bo'sh, xuddi shu yoki vaqtinchalik (ngrok, localhost) manzildan
   * ko'chirishga ruxsat — test bot bilan ishlash odatdagidek.
   */
  private async webhookOwnedElsewhere(
    token: string,
    expectedUrl: string,
  ): Promise<boolean> {
    if (process.env.NODE_ENV === 'production') return false;
    const info = await this.telegramApi.getWebhookInfo(token);
    const current = typeof info?.url === 'string' ? info.url : '';
    if (!current) return false;
    const host = (u: string) => {
      try {
        return new URL(u).hostname;
      } catch {
        return '';
      }
    };
    const currentHost = host(current);
    if (currentHost === host(expectedUrl)) return false;
    return !DEV_WEBHOOK_HOST.test(currentHost);
  }

  /**
   * Production server ishga tushganda korxona botlarini o'zi tuzatadi:
   * webhook manzili, buyruqlar menyusi, tavsif va nom. Ilgari bular faqat
   * rahbar «Botni saqlash» ni bosganda yozilardi — deploy'dan keyin bot
   * eski holatda qolib ketardi. Profil maydonlari faqat FARQ bo'lsa
   * yoziladi (`setMyName` Telegramda qattiq cheklangan); profil rasmi
   * yuklanmaydi — u faqat saqlashda.
   */
  async healCustomerBots(): Promise<{ checked: number; fixed: number }> {
    const companies = await this.companyRepo.find({
      where: { telegramBotToken: Not(IsNull()), isActive: true },
    });
    let checked = 0;
    let fixed = 0;
    for (const company of companies) {
      if (!companyHasCustomerBot(company)) continue;
      checked += 1;
      const token = company.telegramBotToken!.trim();
      const secret = company.telegramWebhookSecret?.trim() || null;
      let changed = false;

      const url = await this.companyWebhookUrl(company.id);
      if (url && secret) {
        const info = await this.telegramApi.getWebhookInfo(token);
        if (info && info.url !== url) {
          const res = await this.telegramApi.setWebhook(url, secret, token);
          if (res.ok) changed = true;
          this.logger.warn(
            `Company ${company.id}: webhook ${String(info.url || "(bo'sh)")} → ${url} (${res.ok ? 'tuzatildi' : res.description})`,
          );
        }
      }

      await this.telegramApi.setMyCommands(CUSTOMER_BOT_COMMANDS.uz, token);
      await this.telegramApi.setMyCommands(
        CUSTOMER_BOT_COMMANDS.ru,
        token,
        'ru',
      );
      await this.syncCustomerAppButton(company.id, token);
      // Logotip bor-u, botda rasm yo'q (Telegram harf ko'rsatadi) — o'rnatamiz.
      // Rasm bo'lsa tegilmaydi: har deploy'da yangi rasm tarixga qo'shilmasin.
      if (
        company.logoUrl &&
        (await this.telegramApi.botPhotoCount(token)) === 0
      ) {
        if (await this.syncCompanyBotPhoto(company, token)) changed = true;
      }

      const profile = customerBotProfile(company);
      const fields: [
        'name' | 'description' | 'short_description',
        string,
        () => Promise<{ ok: boolean }>,
        string | undefined,
      ][] = [
        [
          'description',
          profile.description,
          () => this.telegramApi.setMyDescription(profile.description, token),
          undefined,
        ],
        [
          'short_description',
          profile.shortDescription,
          () =>
            this.telegramApi.setMyShortDescription(
              profile.shortDescription,
              token,
            ),
          undefined,
        ],
        [
          'name',
          profile.name,
          () => this.telegramApi.setMyName(profile.name, token),
          undefined,
        ],
        [
          'description',
          profile.descriptionRu,
          () =>
            this.telegramApi.setMyDescription(
              profile.descriptionRu,
              token,
              'ru',
            ),
          'ru',
        ],
        [
          'short_description',
          profile.shortDescriptionRu,
          () =>
            this.telegramApi.setMyShortDescription(
              profile.shortDescriptionRu,
              token,
              'ru',
            ),
          'ru',
        ],
      ];
      for (const [field, expected, write, lang] of fields) {
        const current = await this.telegramApi.getMyProfileText(
          field,
          token,
          lang,
        );
        if (current !== null && current !== expected) {
          if ((await write()).ok) changed = true;
        }
      }
      if (changed) fixed += 1;
    }
    return { checked, fixed };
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
    // Telegram rasmni AYLANA qilib kesadi: logotip oq kvadrat o'rtasiga,
    // aylanaga sig'adigan o'lchamda joylanadi (burchaklari kesilmasin). SVG/WEBP
    // ham — JPEG'ga o'giriladi (ilgari ular yuborilmas, bot «C» harfi bilan qolardi).
    let jpeg: string;
    try {
      jpeg = await botAvatarFromLogo(path);
    } catch (err) {
      this.logger.warn(
        `Company ${company.id}: logo rasmga o'girilmadi (${String(err)})`,
      );
      return null;
    }
    try {
      const result = await this.telegramApi.setMyProfilePhoto(jpeg, token);
      return result.ok;
    } finally {
      await unlink(jpeg).catch(() => undefined);
    }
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

    const expectedUrl = await this.companyWebhookUrl(company.id);
    if (!expectedUrl) {
      return {
        status: 'no_public_url',
        detail: 'Ulanish sozlanmagan — Cleanet yordamiga murojaat qiling.',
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

    /*
     * URL to‘g‘ri = ulanish sozlangan. Telegram `last_error_message` ni
     * muvaffaqiyatli yetkazishdan KEYIN ham saqlab qoladi (masalan, eski
     * 502 / tunnel uzilishi) — bu JORIY nosozlik emas. Bot ishlayotgan
     * bo‘lsa ham qizil xato ko‘rsatmaslik uchun bu yerda yutib yuboriladi.
     */
    return {
      status: 'ok',
      detail: 'Webhook to‘g‘ri ulangan.',
      telegramUrl,
      lastErrorMessage: null,
    };
  }

  private async toCompanyProfileView(
    company: Company,
    health?: TelegramBotHealth,
  ) {
    const hasBot = companyHasCustomerBot(company);
    const token = company.telegramBotToken?.trim() || null;
    const secret = company.telegramWebhookSecret?.trim() || null;
    return {
      id: company.id,
      name: company.name,
      phone: company.phone,
      customerPhone: company.customerPhone,
      address: company.address,
      contactLinks: sanitizeContactLinks(company.contactLinks),
      workshopLocation: workshopPointOf(company),
      workCalendar: workCalendarView(company.attendanceRules),
      navigationApp: sanitizeNavigationApp(company.navigationApp),
      leadAutoAssign: company.leadAutoAssign,
      leadDeclineReasons: readLeadDeclineReasons(company.leadDeclineReasons),
      printLocale: sanitizePrintLocale(company.printLocale),
      serviceArea: sanitizeServiceArea(company.serviceArea),
      logoUrl: company.logoUrl,
      subscriptionStatus: company.subscriptionStatus,
      isActive: company.isActive,
      waiverMaxAmount: company.waiverMaxAmount,
      waiverCommentThreshold: company.waiverCommentThreshold,
      qualityCallEnabled: company.qualityCallEnabled,
      autoPromiseEnabled: company.autoPromiseEnabled,
      internalRulesEnabled: company.internalRulesEnabled,
      addonPricing: normalizeAddonPricing(company.addonPricing),
      itemLabelsEnabled: company.itemLabelsEnabled,
      itemLabelBadLimit: company.itemLabelBadLimit,
      itemLabelBadWindowMinutes: company.itemLabelBadWindowMinutes,
      pickupContractRequired: company.pickupContractRequired,
      faceLoginRequired: company.faceLoginRequired,
      // Xom holda (rahbarsiz) — sozlamalar formasi aynan shu qiymatni ko'rsatadi.
      actionPermissions: company.actionPermissions ?? {},
      fieldRules: company.fieldRules ?? {},
      timingRules: resolveAllTimings(company.timingRules),
      customerBotSettings: sanitizeCustomerBotSettings(
        company.customerBotSettings,
      ),
      packagingRacks: resolvePackagingRacks(company.packagingRacks),
      dryingLocations: resolveExpressSlots(company.dryingLocations),
      intakeLocations: resolveExpressSlots(company.intakeLocations),
      warehouseLocations: resolveWarehouseLocations(company.warehouseLocations),
      auditRetentionDays: company.auditRetentionDays,
      orderHistoryRetentionDays: company.orderHistoryRetentionDays,
      attendancePhotoRetentionDays: company.attendancePhotoRetentionDays,
      createdAt: company.createdAt,
      updatedAt: company.updatedAt,
      telegramCustomerBotEnabled: hasBot,
      telegramBotUsername: company.telegramBotUsername,
      telegramBotDescription: company.telegramBotDescription,
      telegramBotTokenConfigured: Boolean(token),
      telegramBotTokenHint: token ? this.maskSecret(token) : null,
      telegramWebhookSecretConfigured: Boolean(secret),
      // Secret hint va to‘liq webhook URL tenant UI da ko‘rsatilmaydi —
      // tizim o‘zi ulaydi; faqat holat badge’i yetarli.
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

  async create(
    dto: CreateCompanyDto,
    actor?: AuthUser,
  ): Promise<CreateCompanyResult> {
    const existingUser = await this.userRepo.findOne({
      where: { phone: dto.adminPhone },
    });

    if (existingUser) {
      throw new ConflictException(
        "Bu telefon raqam boshqa foydalanuvchida ro'yxatdan o'tgan",
      );
    }

    const temporaryPassword =
      dto.adminPassword?.trim() || generateTemporaryPassword();
    const adminFullName = dto.adminFullName?.trim() || `${dto.name} Admin`;
    const passwordHash = await this.authService.hashPassword(temporaryPassword);

    const now = new Date();
    const isTrial =
      (dto.subscriptionStatus ?? SubscriptionStatus.TRIAL) ===
      SubscriptionStatus.TRIAL;
    // Sinov muddati super admin tanlaydi: bir korxonaga 3 kun, boshqasiga
    // bir oy berish odatiy hol. Tanlanmasa — platforma sozlamasidagi qiymat.
    const trialDays =
      dto.trialDays ?? (await this.companyAccess.getTrialDays());
    // AI yoqiq tug'iladimi — platforma sozlamasi (keyin pullik bo'lsa o'chiq).
    const aiEnabled = await this.platformSettings.aiEnabledForNew();
    // Tarif — belgilangan asosiy tarif (baza sukuti `'basic'` o'chgan bo'lishi mumkin).
    const planCode = await this.features.defaultPlanCode();

    return this.dataSource.transaction(async (manager) => {
      const company = manager.create(Company, {
        name: dto.name,
        phone: dto.phone ?? null,
        subscriptionStatus: dto.subscriptionStatus,
        subscriptionStartedAt: now,
        // Sinov holatida ochilgan korxonaga darhol muddat qo'yiladi — aks holda
        // «sinov» nomi bilan cheksiz ishlab ketadi. To'lovli qilib ochilsa
        // muddatni super admin uzaytirish orqali beradi.
        subscriptionExpiresAt:
          isTrial && trialDays > 0
            ? businessDayEndUtc(
                new Date(now.getTime() + trialDays * 24 * 60 * 60 * 1000),
              )
            : null,
        // Muddatsiz ochilgan korxona (sinov 0 yoki to'lovli) — cheksiz rejim.
        isUnlimited: !isTrial || trialDays === 0,
        isActive: true,
        isDemo: dto.isDemo === true,
        aiEnabled,
        ...(planCode ? { planCode } : {}),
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

      // Korxona ochilishi ham platforma izi: kim, qachon, qanday shart bilan.
      // Tranzaksiya ichida — ochilmagan korxona haqida yozuv qolmasin.
      await this.domainAudit.record(
        {
          entityType: DomainAuditEntityType.COMPANY,
          entityId: savedCompany.id,
          action: DomainAuditAction.CREATE,
          actor,
          note: 'create',
          snapshot: {
            name: savedCompany.name,
            phone: savedCompany.phone,
            subscriptionStatus: savedCompany.subscriptionStatus,
            subscriptionExpiresAt: savedCompany.subscriptionExpiresAt,
            isUnlimited: savedCompany.isUnlimited,
            isDemo: savedCompany.isDemo,
            adminFullName: savedAdmin.fullName,
            adminPhone: savedAdmin.phone,
          },
          companyId: savedCompany.id,
        },
        manager,
      );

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

  /**
   * Korxonada ish ma'lumoti bormi — o'chirish mumkinligini shu hal qiladi.
   * Xizmatlar/sozlamalar hisobga olinmaydi: ular konfiguratsiya, biznes yozuvi emas.
   *
   * Buyurtmasi yo'q korxonada ham PUL izi bo'lishi mumkin (kassa o'tkazmasi,
   * oylik, rahbar olgan pul, obuna to'lovi) — u `otherRecords` da sanaladi.
   * Ilgari bunday korxona «bo'sh» hisoblanib, arxiv muddatisiz va nom
   * tasdig'isiz o'chirilardi.
   */
  async getUsage(companyId: string) {
    const count = async (table: string): Promise<number> => {
      const rows = await this.dataSource.query(
        `SELECT COUNT(*)::int AS c FROM "${table}" WHERE company_id = $1`,
        [companyId],
      );
      return rows[0]?.c ?? 0;
    };

    const [orders, customers, payments, expenses, users, ...other] =
      await Promise.all([
        count('orders'),
        count('customers'),
        count('payments'),
        count('expenses'),
        count('users'),
        ...OTHER_BUSINESS_TABLES.map(count),
      ]);
    const otherRecords = other.reduce((sum, c) => sum + c, 0);

    const company = await this.findOne(companyId);
    const { purgeAfterDays } = await this.companyAccess.getRetention();
    const daysArchived = company.archivedAt
      ? Math.floor(
          (Date.now() - company.archivedAt.getTime()) / (24 * 60 * 60 * 1000),
        )
      : null;
    const eligible = await this.isPurgeEligible(company);

    return {
      orders,
      customers,
      payments,
      expenses,
      // Korxona yaratilganda rahbar avtomatik ochiladi — u «ish ma'lumoti» emas.
      users,
      otherRecords,
      isDemo: company.isDemo,
      hasBusinessData:
        orders + customers + payments + expenses + otherRecords > 0,
      archivedAt: company.archivedAt,
      daysArchived,
      purgeAfterDays,
      // Ma'lumotlari bilan o'chirish mumkinmi (arxiv muddati o'tganmi).
      canPurge: eligible.ok,
      purgeBlockedReason: eligible.reason ?? null,
    };
  }

  /**
   * Super admin korxona kartochkasi — faqat ko'rish uchun aggregatsiya.
   * Maxfiy token/kalitlar ochiq qaytmaydi (`toCompanyProfileView` qoidalari).
   */
  async getOverview(companyId: string) {
    const company = await this.findOne(companyId);
    const [
      usage,
      primaryAdminMap,
      health,
      userStats,
      defaults,
      notifications,
      activity,
      recentSettingsChanges,
    ] = await Promise.all([
      this.getUsage(companyId),
      this.findPrimaryAdmins([companyId]),
      this.probeTelegramHealth(company),
      this.getUserStats(companyId),
      this.companyAccess.getDefaults(),
      this.notificationSettings.getOverviewSummary(companyId),
      this.getActivityTimestamps(companyId),
      this.domainAudit.findRecentForCompany(companyId, 8),
    ]);

    const profileView = await this.toCompanyProfileView(company, health);
    const telephonyCredentialsConfigured = Boolean(
      company.telephonyApiKey?.trim() && company.telephonyApiSecret?.trim(),
    );

    const subscription = resolveSubscription(company, {
      graceDays: company.graceDays ?? defaults.graceDays,
      warnDays: defaults.warnDays,
    });

    const alerts = this.buildOverviewAlerts({
      subscription,
      usage,
      telegram: {
        enabled: profileView.telegramCustomerBotEnabled,
        health: profileView.telegramBotHealth,
      },
      telephony: {
        enabled: company.telephonyEnabled,
        credentialsConfigured: telephonyCredentialsConfigured,
      },
    });

    return {
      profile: {
        id: company.id,
        name: company.name,
        logoUrl: company.logoUrl,
        phone: company.phone,
        customerPhone: company.customerPhone,
        address: company.address,
        isActive: company.isActive,
        archivedAt: company.archivedAt,
        createdAt: company.createdAt,
        updatedAt: company.updatedAt,
        primaryAdmin: primaryAdminMap.get(companyId) ?? null,
        // Platforma ko'rishi shart: yuzi kiritilmagan rahbar qulflanib qolsa
        // korxonani faqat shu yerdan qutqarish mumkin.
        faceLoginRequired: company.faceLoginRequired,
        // AI — platforma qarori (yoqish/o‘chirish va korxona hisobi).
        rahmatAllowed: company.rahmatAllowed,
        rahmatEnabled: company.rahmatOnlineEnabled,
        aiEnabled: company.aiEnabled !== false,
        aiMonthlyUsd:
          company.aiMonthlyUsd != null ? Number(company.aiMonthlyUsd) : null,
        // Tarif qiymati: alohida bo'sh bo'lsa shu ishlaydi (`inheritLimit`).
        aiPlanMonthlyUsd: (await this.features.limits(companyId)).aiMonthlyUsd,
        aiDailyUserLimit: company.aiDailyUserLimit,
        aiTalkMinutes: company.aiTalkMinutes,
        aiPlanDailyUserLimit: (await this.features.limits(companyId))
          .aiDailyUserLimit,
        // O'z kalitida Cleanet chegaralari ishlamaydi — kartada aytiladi.
        aiOwnKey: company.aiKeySource === 'own',
      },
      usage,
      settings: {
        retention: {
          auditDays: company.auditRetentionDays,
          orderHistoryDays: company.orderHistoryRetentionDays,
          recordingDays: company.recordingRetentionDays,
        },
        workRules: {
          actionPermissions: resolveAllActionRoles(company.actionPermissions),
          fieldRules: resolveAllFieldModes(company.fieldRules),
          timingRules: resolveAllTimings(company.timingRules),
          packagingRacks: resolvePackagingRacks(company.packagingRacks),
          dryingLocations: resolveExpressSlots(company.dryingLocations),
          intakeLocations: resolveExpressSlots(company.intakeLocations),
          warehouseLocations: resolveWarehouseLocations(
            company.warehouseLocations,
          ),
        },
        finance: {
          waiverMaxAmount: company.waiverMaxAmount,
          waiverCommentThreshold: company.waiverCommentThreshold,
        },
        quality: {
          qualityCallEnabled: company.qualityCallEnabled,
          autoPromiseEnabled: company.autoPromiseEnabled,
        },
        notifications,
      },
      integrations: {
        telegram: {
          enabled: profileView.telegramCustomerBotEnabled,
          username: profileView.telegramBotUsername,
          health: profileView.telegramBotHealth,
          tokenConfigured: profileView.telegramBotTokenConfigured,
          webhookConfigured: profileView.telegramWebhookSecretConfigured,
        },
        telephony: {
          enabled: company.telephonyEnabled,
          provider: company.telephonyProvider,
          credentialsConfigured: telephonyCredentialsConfigured,
          webhookConfigured: Boolean(company.telephonyWebhookToken),
          recordingRetentionDays: company.recordingRetentionDays,
        },
      },
      users: userStats,
      alerts,
      activity,
      recentSettingsChanges: recentSettingsChanges.map((row) => ({
        id: row.id,
        entityType: row.entityType,
        entityId: row.entityId,
        action: row.action,
        actorName: row.actor?.fullName ?? null,
        actorRole: row.actorRole,
        note: row.note,
        snapshot: row.snapshot,
        createdAt: row.createdAt,
      })),
      platformDefaults: {
        graceDays: defaults.graceDays,
      },
      companyGraceDays: company.graceDays,
    };
  }

  private async getActivityTimestamps(companyId: string) {
    type LastAtRow = { lastAt: Date | string | null };
    const [orderRows, loginRows] = (await Promise.all([
      this.dataSource.query(
        `SELECT MAX(created_at) AS "lastAt" FROM "orders" WHERE company_id = $1`,
        [companyId],
      ),
      this.dataSource.query(
        `SELECT MAX(created_at) AS "lastAt"
         FROM "security_audit_logs"
         WHERE company_id = $1
           AND event = 'login_success'
           AND success = true`,
        [companyId],
      ),
    ])) as [LastAtRow[], LastAtRow[]];

    return {
      lastOrderAt: orderRows[0]?.lastAt ?? null,
      lastLoginAt: loginRows[0]?.lastAt ?? null,
    };
  }

  private buildOverviewAlerts(input: {
    subscription: ReturnType<typeof resolveSubscription>;
    usage: Awaited<ReturnType<CompaniesService['getUsage']>>;
    telegram: {
      enabled: boolean;
      health: TelegramBotHealth | null;
    };
    telephony: {
      enabled: boolean;
      credentialsConfigured: boolean;
    };
  }): OverviewAlert[] {
    const alerts: OverviewAlert[] = [];
    const { subscription, usage, telegram, telephony } = input;

    if (subscription.state === SubscriptionState.ARCHIVED) {
      alerts.push({
        code: usage.canPurge ? 'archive_purge_ready' : 'archive_active',
        severity: usage.canPurge ? 'warning' : 'info',
      });
    } else if (subscription.state === SubscriptionState.CANCELLED) {
      alerts.push({ code: 'subscription_cancelled', severity: 'critical' });
    } else if (subscription.state === SubscriptionState.EXPIRED) {
      alerts.push({ code: 'subscription_expired', severity: 'critical' });
    } else if (subscription.state === SubscriptionState.SUSPENDED) {
      alerts.push({ code: 'subscription_suspended', severity: 'warning' });
    } else if (subscription.state === SubscriptionState.GRACE) {
      alerts.push({ code: 'subscription_grace', severity: 'warning' });
    } else if (
      subscription.state === SubscriptionState.EXPIRING_SOON ||
      subscription.severity === SubscriptionSeverity.WARNING ||
      subscription.severity === SubscriptionSeverity.CRITICAL
    ) {
      alerts.push({ code: 'subscription_expiring', severity: 'warning' });
    }

    if (
      telegram.enabled &&
      telegram.health &&
      telegram.health.status !== 'ok' &&
      telegram.health.status !== 'disabled'
    ) {
      alerts.push({ code: 'telegram_health', severity: 'warning' });
    }

    if (telephony.enabled && !telephony.credentialsConfigured) {
      alerts.push({ code: 'telephony_incomplete', severity: 'warning' });
    }

    return alerts;
  }

  private async getUserStats(companyId: string) {
    const users = await this.userRepo.find({
      where: { companyId },
      select: ['role', 'isActive', 'telegramChatId'],
    });

    const byRole: Record<string, number> = {};
    let active = 0;
    let telegramLinked = 0;

    for (const user of users) {
      byRole[user.role] = (byRole[user.role] ?? 0) + 1;
      if (user.isActive) active += 1;
      if (user.telegramChatId) telegramLinked += 1;
    }

    return {
      total: users.length,
      active,
      byRole,
      telegramLinked,
    };
  }

  /**
   * Korxonaning barcha ish ma'lumotini bitta JSON'ga yig'adi.
   *
   * Tozalashdan OLDIN nusxa olish uchun: mijozning buyurtma va to'lov tarixini
   * qaytarib bo'lmaydigan tarzda o'chirishdan avval unga (yoki o'zimizga)
   * nusxa qolishi kerak. Arxivlangan korxonada ham ishlaydi.
   */
  async exportData(companyId: string) {
    const company = await this.findOne(companyId);

    const table = async <T>(sql: string): Promise<T[]> =>
      await this.dataSource.query(sql, [companyId]);

    const [orders, orderItems, customers, payments, expenses, users, invoices] =
      await Promise.all([
        table(
          `SELECT * FROM "orders" WHERE company_id = $1 ORDER BY created_at`,
        ),
        table(
          `SELECT i.* FROM "order_items" i
           JOIN "orders" o ON o.id = i.order_id
           WHERE o.company_id = $1 ORDER BY i.created_at`,
        ),
        table(
          `SELECT * FROM "customers" WHERE company_id = $1 ORDER BY created_at`,
        ),
        table(
          `SELECT * FROM "payments" WHERE company_id = $1 ORDER BY created_at`,
        ),
        table(
          `SELECT * FROM "expenses" WHERE company_id = $1 ORDER BY created_at`,
        ),
        // Parol xeshi eksportga tushmasin.
        table(
          `SELECT id, full_name, phone, role, is_active, created_at
           FROM "users" WHERE company_id = $1 ORDER BY created_at`,
        ),
        table(
          `SELECT * FROM "subscription_invoices" WHERE company_id = $1 ORDER BY period_end`,
        ),
      ]);

    return {
      exportedAt: new Date().toISOString(),
      company: {
        id: company.id,
        name: company.name,
        phone: company.phone,
        address: company.address,
        createdAt: company.createdAt,
        archivedAt: company.archivedAt,
      },
      counts: {
        orders: orders.length,
        orderItems: orderItems.length,
        customers: customers.length,
        payments: payments.length,
        expenses: expenses.length,
        users: users.length,
        subscriptionInvoices: invoices.length,
      },
      orders,
      orderItems,
      customers,
      payments,
      expenses,
      users,
      subscriptionInvoices: invoices,
    };
  }

  /**
   * Ma'lumotli korxonani o'chirish mumkinmi.
   *
   * Shart: arxivlangan bo'lishi va arxivda saqlash muddatini o'tagan bo'lishi.
   * Bu — mijoz ketgandan keyingi tozalash yo'li, adashib bosishdan himoya.
   */
  private async isPurgeEligible(
    company: Company,
  ): Promise<{ ok: boolean; reason?: string }> {
    // Demo korxona ichidagi ma'lumot haqiqiy mijozniki emas — saqlash
    // muddatini kutishning ma'nosi yo'q. Nom tasdig'i baribir so'raladi.
    // To'lov qilgan bo'lsa belgi kuchini yo'qotadi: demo keyin haqiqiy
    // mijozga aylangan bo'lishi mumkin va uning ma'lumoti oddiy yo'ldan o'tadi.
    if (company.isDemo && !(await this.hasPaidInvoice(company.id))) {
      return { ok: true };
    }

    if (company.isActive) {
      return {
        ok: false,
        reason:
          "Korxona arxivlanmagan. Ma'lumotlari bilan o'chirish uchun avval arxivlang — saqlash muddati o'tgach o'chirish mumkin bo'ladi.",
      };
    }

    const { purgeAfterDays } = await this.companyAccess.getRetention();
    const archivedAt = company.archivedAt;
    if (!archivedAt) {
      return { ok: false, reason: "Arxivlangan sana noma'lum" };
    }

    const daysArchived = Math.floor(
      (Date.now() - archivedAt.getTime()) / (24 * 60 * 60 * 1000),
    );
    if (daysArchived < purgeAfterDays) {
      const left = purgeAfterDays - daysArchived;
      return {
        ok: false,
        reason: `Korxona arxivda ${daysArchived} kun turibdi. Ma'lumotlari bilan o'chirish uchun yana ${left} kun kutish kerak (saqlash muddati ${purgeAfterDays} kun).`,
      };
    }

    return { ok: true };
  }

  /**
   * Arxivlash — mijoz ishlashni to'xtatgan.
   *
   * Ma'lumot butunlay saqlanadi va qaytarish mumkin. Kirish yopiladi
   * (`is_active = false` → `resolveSubscription` uni bloklaydi), korxona
   * standart ro'yxatdan yashiriladi.
   */
  async archive(id: string, actor: AuthUser, archived: boolean) {
    const company = await this.findOne(id);
    await this.assertNotPlatform(company, 'arxivlash');
    if (company.isActive !== archived) {
      // Allaqachon kerakli holatda — qayta yozmaymiz.
      return company;
    }

    company.isActive = !archived;
    // Tozalash muddati shu sanadan sanaladi.
    company.archivedAt = archived ? new Date() : null;
    const saved = await this.companyRepo.save(company);
    this.companyAccess.invalidate(id);

    await this.domainAudit.record({
      entityType: DomainAuditEntityType.COMPANY,
      entityId: id,
      action: DomainAuditAction.UPDATE,
      actor,
      note: archived ? 'archive' : 'restore',
      snapshot: { name: company.name, archived },
      companyId: id,
    });

    return saved;
  }

  /**
   * Korxonaga rahbar tayinlash (super admin).
   *
   * Rahbari yo'q korxonaga hech kim kira olmaydi — xodim qo'shish ham,
   * sozlash ham rahbar orqali bo'ladi. Shu sababli tuzatish yo'li faqat
   * platformada bo'lishi kerak.
   */
  async createCompanyAdmin(
    companyId: string,
    dto: CreateCompanyAdminDto,
    actor: AuthUser,
    meta: ClientRequestMeta,
  ) {
    const company = await this.findOne(companyId);
    const phone = dto.phone.trim();

    const exists = await this.userRepo.findOne({ where: { phone } });
    if (exists) {
      throw new ConflictException(
        "Bu telefon raqam boshqa foydalanuvchida ro'yxatdan o'tgan",
      );
    }

    const temporaryPassword =
      dto.password?.trim() || generateTemporaryPassword();
    const user = await this.userRepo.save(
      this.userRepo.create({
        companyId: company.id,
        fullName: dto.fullName?.trim() || `${company.name} rahbari`,
        phone,
        passwordHash: await this.authService.hashPassword(temporaryPassword),
        role: UserRole.COMPANY_ADMIN,
        isActive: true,
      }),
    );

    await this.securityAudit.record({
      event: SecurityAuditEvent.USER_CREATED,
      success: true,
      companyId: company.id,
      actorId: actor.userId,
      actorRole: actor.role,
      targetUserId: user.id,
      phoneAttempt: user.phone,
      meta,
      metadata: { fullName: user.fullName, role: user.role, byPlatform: true },
    });

    await this.domainAudit.record({
      entityType: DomainAuditEntityType.COMPANY,
      entityId: company.id,
      action: DomainAuditAction.UPDATE,
      actor,
      note: 'admin_created',
      snapshot: { fullName: user.fullName, phone: user.phone },
      companyId: company.id,
    });

    return {
      id: user.id,
      fullName: user.fullName,
      phone: user.phone,
      temporaryPassword,
    };
  }

  /**
   * Rahbar parolini tiklash (super admin).
   *
   * Korxona rahbari parolini unutsa va SMS/Telegram orqali tiklay olmasa —
   * platformadan boshqa yo'l qolmaydi. Yangi parol bir marta ko'rsatiladi.
   */
  async resetCompanyAdminPassword(
    companyId: string,
    dto: ResetCompanyAdminPasswordDto,
    actor: AuthUser,
    meta: ClientRequestMeta,
  ) {
    const company = await this.findOne(companyId);

    const admin = dto.userId
      ? await this.userRepo.findOne({
          where: {
            id: dto.userId,
            companyId: company.id,
            role: UserRole.COMPANY_ADMIN,
          },
        })
      : await this.userRepo.findOne({
          where: {
            companyId: company.id,
            role: UserRole.COMPANY_ADMIN,
            isActive: true,
          },
          order: { createdAt: 'ASC' },
        });

    if (!admin) {
      throw new NotFoundException('Korxonada faol rahbar topilmadi');
    }

    const temporaryPassword =
      dto.password?.trim() || generateTemporaryPassword();
    admin.passwordHash = await this.authService.hashPassword(temporaryPassword);
    // Bloklangan rahbarga parol tiklanmaydi: uni avval faollashtirish kerak,
    // aks holda «parol berdim, baribir kira olmayapti» degan holat chiqadi.
    if (!admin.isActive) {
      throw new BadRequestException(
        'Rahbar hisobi bloklangan — avval uni faollashtirish kerak',
      );
    }
    await this.userRepo.save(admin);
    const revokedSessions = await this.sessions.revokeAll(
      admin.id,
      SessionRevokeReason.ADMIN_PASSWORD_RESET,
      { actorId: actor.userId },
    );

    await this.securityAudit.record({
      event: SecurityAuditEvent.USER_PASSWORD_RESET,
      success: true,
      companyId: company.id,
      actorId: actor.userId,
      actorRole: actor.role,
      targetUserId: admin.id,
      phoneAttempt: admin.phone,
      meta,
      metadata: { byPlatform: true, revokedSessions },
    });

    await this.domainAudit.record({
      entityType: DomainAuditEntityType.COMPANY,
      entityId: company.id,
      action: DomainAuditAction.UPDATE,
      actor,
      note: 'admin_password_reset',
      snapshot: { fullName: admin.fullName, phone: admin.phone },
      companyId: company.id,
    });

    return {
      id: admin.id,
      fullName: admin.fullName,
      phone: admin.phone,
      temporaryPassword,
    };
  }

  /**
   * Platformaning o'z korxonasiga tegib bo'lmaydi.
   *
   * U super admin hisobini saqlaydi: arxivlash uni bloklangan holatga
   * tushiradi, o'chirish esa super adminni ham o'chirib yuboradi va
   * platformaga kirishning imkoni qolmaydi (qaytarib bo'lmaydigan xato).
   */
  private async assertNotPlatform(
    company: Company,
    action: string,
  ): Promise<void> {
    if (await this.platformTenant.isPlatform(company.id)) {
      throw new BadRequestException(
        `«${company.name}» — platformaning o'z korxonasi, uni ${action} mumkin emas.`,
      );
    }
  }

  /**
   * Demo belgisini qo'yish mumkinmi.
   *
   * Belgi korxonani ma'lumotlari bilan darrov o'chiriladigan qiladi, shuning
   * uchun u haqiqiy mijozga tushmasligi kerak. Yagona aniq belgi — obuna
   * to'lovi: pul to'lagan korxona demo emas.
   */
  private async assertCanBeDemo(company: Company): Promise<void> {
    await this.assertNotPlatform(company, 'demo deb belgilash');
    if (await this.hasPaidInvoice(company.id)) {
      throw new BadRequestException(
        "Bu korxona obuna to'lagan — uni demo deb belgilab bo'lmaydi.",
      );
    }
  }

  private async hasPaidInvoice(companyId: string): Promise<boolean> {
    const rows = (await this.dataSource.query(
      `SELECT 1 FROM "subscription_invoices"
       WHERE company_id = $1 AND status = $2
       UNION ALL
       SELECT 1 FROM "sms_topups"
       WHERE company_id = $1 AND status = 'paid' AND method = 'click'
       LIMIT 1`,
      [companyId, SubscriptionInvoiceStatus.PAID],
    )) as unknown[];
    return rows.length > 0;
  }

  /**
   * Korxonani butunlay o'chirish — FAQAT ish ma'lumoti bo'lmaganda.
   *
   * Demo korxona (`is_demo`) bundan mustasno: u ma'lumotlari bilan istalgan
   * payt o'chiriladi, faqat nom tasdig'i so'raladi.
   *
   * Noto'g'ri kiritilgan (xato nom, dubl, sinov) korxonalar uchun. Ichida
   * buyurtma, mijoz, to'lov yoki chiqim bo'lsa o'chirilmaydi: bu yozuvlar
   * nizoda va hisobotda kerak bo'ladi, ularni yo'qotib bo'lmaydi —
   * bunday korxona arxivlanadi.
   */
  async remove(id: string, actor: AuthUser, confirmName?: string) {
    const company = await this.findOne(id);
    await this.assertNotPlatform(company, "o'chirish");
    const usage = await this.getUsage(id);

    if (usage.hasBusinessData) {
      // Ma'lumotli korxonani o'chirish — ATAYLAB og'ir yo'l: u faqat
      // arxivda saqlash muddatini o'tab bo'lgan bo'lsa va super admin
      // korxona nomini qo'lda yozib tasdiqlasa mumkin.
      const eligible = await this.isPurgeEligible(company);
      if (!eligible.ok) {
        throw new BadRequestException(eligible.reason);
      }
      if (confirmName?.trim() !== company.name) {
        throw new BadRequestException(
          `Tasdiqlash uchun korxona nomini aynan yozing: «${company.name}»`,
        );
      }
    }

    await this.dataSource.transaction(async (manager) => {
      // Ko'p tenant jadvalida `companies` ga FK yo'q — shunchaki `company_id`
      // ustuni bor. Qo'lda yozilgan ro'yxat vaqt o'tishi bilan eskiradi va
      // jimgina yetim qatorlar qoldiradi, shuning uchun jadvallar sxemadan
      // o'qiladi (faqat haqiqiy jadvallar — view emas).
      const tableRows: Array<{ table_name: string }> = await manager.query(
        `SELECT c.table_name FROM information_schema.columns c
         JOIN information_schema.tables t
           ON t.table_schema = c.table_schema AND t.table_name = c.table_name
         WHERE c.column_name = 'company_id' AND c.table_schema = 'public'
           AND t.table_type = 'BASE TABLE'
         ORDER BY c.table_name`,
      );
      // Tartib bog'lanishlardan: bola otadan oldin (`orderTablesForPurge`).
      const edges: PurgeFkEdge[] = await manager.query(
        `SELECT child.relname AS child, parent.relname AS parent
         FROM pg_constraint fk
         JOIN pg_class child ON child.oid = fk.conrelid
         JOIN pg_class parent ON parent.oid = fk.confrelid
         JOIN pg_namespace ns ON ns.oid = fk.connamespace
         WHERE fk.contype = 'f' AND fk.confdeltype IN ('a', 'r')
           AND ns.nspname = 'public'`,
      );
      const tables = orderTablesForPurge(
        tableRows.map((row) => row.table_name),
        edges ?? [],
      );

      for (const table of tables) {
        await manager.query(`DELETE FROM "${table}" WHERE company_id = $1`, [
          id,
        ]);
      }

      // Iz o'chib ketmasin: yozuv maqsad korxonaga emas, amalni bajargan
      // platformaga yoziladi — aks holda korxona bilan birga o'chib ketardi.
      // Tranzaksiya ICHIDA va tozalashdan KEYIN: o'chirish yiqilsa jurnalda
      // «o'chirildi» degan yolg'on yozuv qolmasin.
      await this.domainAudit.record(
        {
          entityType: DomainAuditEntityType.COMPANY,
          entityId: id,
          action: DomainAuditAction.DELETE,
          actor,
          note: 'delete',
          snapshot: { name: company.name, phone: company.phone, usage },
          companyId: actor.companyId ?? id,
        },
        manager,
      );

      await manager.query(`DELETE FROM "companies" WHERE id = $1`, [id]);
    });

    this.companyAccess.invalidate(id);
    this.logger.warn(`Korxona o'chirildi: ${company.name} (${id})`);

    return { deleted: true, name: company.name };
  }

  async update(id: string, dto: UpdateCompanyDto, actor?: AuthUser) {
    const company = await this.findOne(id);
    const before = this.companyAuditSnapshot(company);

    if (dto.name !== undefined) company.name = dto.name;
    if (dto.phone !== undefined) company.phone = dto.phone?.trim() || null;
    if (dto.customerPhone !== undefined) {
      company.customerPhone = dto.customerPhone?.trim() || null;
    }
    if (dto.address !== undefined) {
      company.address = dto.address?.trim() || null;
    }
    if (dto.faceLoginRequired === true && !company.faceLoginRequired) {
      throw new BadRequestException(
        'Yuz orqali kirishni faqat korxona rahbari yoqadi — u avval o‘z yuzini kiritishi kerak.',
      );
    }
    if (dto.faceLoginRequired === false) {
      company.faceLoginRequired = false;
    }
    if (dto.isDemo !== undefined && dto.isDemo !== company.isDemo) {
      if (dto.isDemo) await this.assertCanBeDemo(company);
      company.isDemo = dto.isDemo;
    }
    if (dto.aiEnabled !== undefined) company.aiEnabled = dto.aiEnabled;
    if (dto.aiMonthlyUsd !== undefined) {
      company.aiMonthlyUsd =
        dto.aiMonthlyUsd == null ? null : dto.aiMonthlyUsd.toFixed(2);
    }
    if (dto.aiDailyUserLimit !== undefined) {
      company.aiDailyUserLimit = dto.aiDailyUserLimit;
    }
    if (dto.aiTalkMinutes !== undefined) {
      company.aiTalkMinutes = dto.aiTalkMinutes ?? 0;
    }
    if (dto.smsAllowed !== undefined) {
      company.smsAllowed = dto.smsAllowed;
      // Ruxsat olinsa korxonaning o'z o'chirgichi ham o'chadi — qayta
      // ruxsat berilganda SMS o'z-o'zidan yana ketib qolmasin.
      if (!dto.smsAllowed) company.customerSmsEnabled = false;
    }
    if (dto.rahmatAllowed !== undefined) {
      company.rahmatAllowed = dto.rahmatAllowed;
      // Ruxsat olinsa to'lov tugmasi ham yo'qoladi (Click bo'lsa o'rniga u chiqadi);
      // qayta ochilganda rahbar o'zi yoqadi. Kalitlar va yo'ldagi to'lov qoladi.
      if (!dto.rahmatAllowed) company.rahmatOnlineEnabled = false;
    }
    if (dto.smsMonthlyLimit !== undefined) {
      company.smsMonthlyLimit = dto.smsMonthlyLimit;
    }
    if (dto.smsBilling !== undefined) company.smsBilling = dto.smsBilling;
    if (dto.smsMarkupPct !== undefined) company.smsMarkupPct = dto.smsMarkupPct;
    if (dto.smsPromoMonthlyMax !== undefined) {
      company.smsPromoMonthlyMax = dto.smsPromoMonthlyMax;
    }

    // `isActive` ataylab sinxronlanmaydi: u arxivlash uchun alohida richag,
    // obuna holati esa muddat bilan birga hisoblanadi.
    const saved = await this.companyRepo.save(company);
    this.companyAccess.invalidate(id);

    const after = this.companyAuditSnapshot(company);
    const changes = diffFields(before, after);
    if (hasChanges(changes)) {
      await this.domainAudit.record({
        entityType: DomainAuditEntityType.COMPANY,
        entityId: id,
        action: DomainAuditAction.UPDATE,
        actor,
        note: 'platform_update',
        snapshot: { before, after, changes },
        companyId: id,
      });
    }

    return saved;
  }
}

/**
 * Savol-javoblarni bilmaydigan eski mijoz (o'rnatilgan mobil ilova, eski
 * sahifa) sozlamani `ai.faq` siz yuboradi — saqlangani o'chib ketmasin.
 * Kalit BERILGAN bo'lsa (bo'sh ro'yxat ham) — o'sha yoziladi.
 */
/**
 * Kabinet ko'rinishi (logotip, rang, shior) ham — uni bilmaydigan eski
 * forma (mobil, eski sahifa) saqlaganda o'chib ketmasin.
 */
export function keepStoredCabinet(
  incoming: Record<string, unknown>,
  stored: unknown,
): Record<string, unknown> {
  if ('cabinet' in incoming) return incoming;
  const cabinet =
    stored && typeof stored === 'object'
      ? (stored as Record<string, unknown>).cabinet
      : undefined;
  return cabinet === undefined ? incoming : { ...incoming, cabinet };
}

/**
 * AI bilim maydonlari (savol-javob, ochilgan yil, mo'ljal) — ularni
 * bilmaydigan eski forma `ai` ni faqat `enabled` bilan yuborsa, saqlangani
 * qoladi. Kalit berilgan bo'lsa (bo'sh / `null` ham) — o'sha yoziladi.
 */
const AI_KEPT_KEYS = ['faq', 'foundedYear', 'landmark', 'nudge'] as const;

export function keepStoredFaq(
  incoming: Record<string, unknown>,
  stored: unknown,
): Record<string, unknown> {
  const ai = incoming.ai;
  if (!ai || typeof ai !== 'object') return incoming;
  const storedAi =
    stored && typeof stored === 'object'
      ? (stored as Record<string, unknown>).ai
      : null;
  if (!storedAi || typeof storedAi !== 'object') return incoming;
  const kept: Record<string, unknown> = {};
  for (const key of AI_KEPT_KEYS) {
    const value = (storedAi as Record<string, unknown>)[key];
    if (!(key in ai) && value !== undefined) kept[key] = value;
  }
  return Object.keys(kept).length
    ? { ...incoming, ai: { ...ai, ...kept } }
    : incoming;
}
