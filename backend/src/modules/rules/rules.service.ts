import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'crypto';
import { Repository } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { CompanyRuleSection } from '../../entities/company-rule-section.entity';
import {
  DomainAuditAction,
  DomainAuditEntityType,
  NotificationCategory,
  UserRole,
} from '../../common/enums';
import { AuthUser } from '../../common/interfaces/auth.interface';
import { TenantService } from '../../common/services/tenant.service';
import { DomainAuditService } from '../../common/services/domain-audit.service';
import { CompanyPermissionsService } from '../../common/services/company-permissions.service';
import { diffFields } from '../../common/utils/field-diff.util';
import { DEFAULT_RULEBOOK } from '../../common/rules/default-rulebook';
import {
  resolveRulebook,
  sectionsForRole,
  templateSortOrder,
  type ResolvedRuleSection,
} from '../../common/rules/rulebook';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import type { RoutedNotification } from '../notifications/notification.types';
import {
  AnnounceRulesDto,
  CreateRuleSectionDto,
  ReorderRulesDto,
  UpsertRuleSectionDto,
} from './dto/rules.dto';

const TEMPLATE_KEYS = new Set(DEFAULT_RULEBOOK.map((s) => s.key));

@Injectable()
export class RulesService {
  constructor(
    @InjectRepository(CompanyRuleSection)
    private readonly sectionRepo: Repository<CompanyRuleSection>,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    private readonly tenantService: TenantService,
    private readonly permissions: CompanyPermissionsService,
    private readonly domainAudit: DomainAuditService,
    private readonly notifications: NotificationsService,
    private readonly recipients: NotificationRecipientsService,
  ) {}

  /**
   * Shablon + korxona override'lari.
   *
   * Sozlanadigan amalga bog'langan bo'lim auditoriyasi shu yerda hisoblanadi:
   * «Sexga qabul» qoidasini kim o'qishi kerakligi korxona sozlamasidan
   * keladi, shablondan emas.
   */
  async resolve(companyId: string): Promise<ResolvedRuleSection[]> {
    const [rows, actionRoles] = await Promise.all([
      this.sectionRepo.find({ where: { companyId } }),
      this.permissions.resolveAll(companyId),
    ]);
    return resolveRulebook(
      DEFAULT_RULEBOOK,
      rows,
      (action) => actionRoles[action] ?? [],
    );
  }

  /** Xodim ko'radigan ro'yxat: o'chirilgan bo'lsa bo'sh, aks holda FAQAT o'z roliniki. */
  async listForUser(user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const company = await this.requireCompany(companyId);
    if (!company.internalRulesEnabled) {
      return { enabled: false, version: company.rulesVersion, sections: [] };
    }

    // Xodimga FAQAT o'ziga tegishlisi: umumiy bo'limlar va o'z roliniki.
    // Ilgari hamma bo'lim yuborilar va sahifa «Menga tegishli / Hammasi»
    // deb ikkiga bo'linardi — haydovchiga kassir qoidasini ko'rsatish
    // shart emas, u o'z vazifasini izlaydi. To'liq ro'yxat faqat tahrir
    // ko'rinishida (`listForEditor`).
    // Tsex xodimi — bo'limlardagi ishi bo'yicha (egasi 2026-12-21).
    const roles = await this.permissions.actingRolesFor(
      companyId,
      user.userId,
      user.role,
    );
    const sections = roles.length
      ? sectionsForRole(await this.resolve(companyId), roles)
      : [];
    return {
      enabled: true,
      version: company.rulesVersion,
      // Eski mobil ilova «Menga tegishli» ni shu kalitlardan emas, rollardan
      // hisoblaydi; maydon shartnoma buzilmasin deb qoladi.
      mine: sections.map((s) => s.key),
      sections,
    };
  }

  /**
   * AI yordamchi uchun: korxona qoidalari, rol bo'yicha filtrlangan.
   *
   * Tenant kontekstiga tayanmaydi va `companyId` ni ANIQ oladi — chaqiruvchi
   * (retriever) keshni korxona bo'yicha kalitlaydi va soxta foydalanuvchi
   * yasashi kerak bo'lmasin.
   */
  async forAssistant(
    companyId: string,
    role: UserRole,
    /** Bo'lsa — tsex xodimining ishlari bo'yicha (`actingRolesFor`). */
    userId?: string,
  ): Promise<{
    enabled: boolean;
    version: number;
    sections: ResolvedRuleSection[];
  }> {
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
      select: ['id', 'internalRulesEnabled', 'rulesVersion'],
    });
    if (!company?.internalRulesEnabled) {
      return {
        enabled: false,
        version: company?.rulesVersion ?? 0,
        sections: [],
      };
    }
    const all = await this.resolve(companyId);
    return {
      enabled: true,
      version: company.rulesVersion,
      sections: sectionsForRole(
        all,
        await this.permissions.actingRolesFor(companyId, userId, role),
      ),
    };
  }

  /** Tahrir ko'rinishi: yashirilgan shablon bo'limlari ham qaytadi. */
  async listForEditor() {
    const companyId = this.tenantService.requireCompanyId();
    const company = await this.requireCompany(companyId);
    const [rows, sections] = await Promise.all([
      this.sectionRepo.find({ where: { companyId } }),
      this.resolve(companyId),
    ]);

    const hidden = rows
      .filter((row) => row.isHidden)
      .map((row) => ({
        key: row.key,
        title:
          row.title ||
          DEFAULT_RULEBOOK.find((s) => s.key === row.key)?.title ||
          row.key,
        fromTemplate: TEMPLATE_KEYS.has(row.key),
      }));

    return {
      enabled: company.internalRulesEnabled,
      version: company.rulesVersion,
      sections,
      hidden,
    };
  }

  async update(key: string, dto: UpsertRuleSectionDto, actor: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const before = await this.snapshot(companyId, key);
    const row = await this.loadOrCreateRow(companyId, key);

    if (dto.title !== undefined) row.title = dto.title.trim() || null;
    if (dto.body !== undefined) row.body = dto.body.trim() || null;
    if (dto.roles !== undefined) row.roles = dto.roles;
    if (dto.sortOrder !== undefined) row.sortOrder = dto.sortOrder;
    row.updatedById = actor.userId ?? null;
    // Yashirilgan bo'lim tahrirlansa — u yana ko'rinadi. Aks holda odam
    // matnni yozib, sahifada topa olmasdi.
    row.isHidden = false;

    // Bo'sh qolgan maydon shablondan to'ldiriladi, shuning uchun tekshiruv
    // XOM ustun ustida emas, HAQIQIY (ko'rinadigan) qiymat ustida.
    const template = DEFAULT_RULEBOOK.find((s) => s.key === key);
    if (!(row.title ?? template?.title) || !(row.body ?? template?.body)) {
      throw new BadRequestException(
        "Bo'lim sarlavhasi va matni bo'sh bo'lishi mumkin emas",
      );
    }

    await this.sectionRepo.save(row);
    await this.bumpVersion(companyId);
    await this.audit(companyId, key, DomainAuditAction.UPDATE, actor, before);
    return this.listForEditor();
  }

  async create(dto: CreateRuleSectionDto, actor: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const sections = await this.resolve(companyId);
    const lastOrder = sections.length
      ? Math.max(...sections.map((s) => s.sortOrder))
      : 0;

    const row = this.sectionRepo.create({
      companyId,
      // Kalit SERVERDA yaratiladi: mijoz shablon kalitini yuborib, uni
      // «o'ziniki» qilib olishi mumkin bo'lmasin.
      key: `custom_${randomBytes(6).toString('hex')}`,
      title: dto.title.trim(),
      body: dto.body.trim(),
      roles: dto.roles ?? [],
      sortOrder: dto.sortOrder ?? lastOrder + 1,
      origin: 'custom',
      isHidden: false,
      updatedById: actor.userId ?? null,
    });

    await this.sectionRepo.save(row);
    await this.bumpVersion(companyId);
    await this.audit(companyId, row.key, DomainAuditAction.CREATE, actor, null);
    return this.listForEditor();
  }

  /**
   * Bo'limni ro'yxatdan olib tashlash.
   *
   * Shablon bo'limi O'CHIRILMAYDI, yashiriladi: keyin qaytarilsa matn
   * joyida turadi. Korxonaning o'z bo'limi esa butunlay o'chadi — uni
   * shablondan tiklab bo'lmaydi, «yashirilgan» holatda saqlash esa
   * ro'yxatni ko'rinmas yozuvlar bilan to'ldirardi.
   */
  async remove(key: string, actor: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const before = await this.snapshot(companyId, key);

    if (TEMPLATE_KEYS.has(key)) {
      const row = await this.loadOrCreateRow(companyId, key);
      row.isHidden = true;
      row.updatedById = actor.userId ?? null;
      await this.sectionRepo.save(row);
    } else {
      const row = await this.sectionRepo.findOne({ where: { companyId, key } });
      if (!row) throw new NotFoundException("Bo'lim topilmadi");
      await this.sectionRepo.remove(row);
    }

    await this.bumpVersion(companyId);
    await this.audit(companyId, key, DomainAuditAction.DELETE, actor, before);
    return this.listForEditor();
  }

  /**
   * Shablonga qaytarish — override qatorini O'CHIRISH, boshqa hech narsa emas.
   * Shu sababli keyinchalik shablon yaxshilansa, bo'lim yangilanishini
   * o'zi kuzatib boradi.
   */
  async reset(key: string, actor: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    if (!TEMPLATE_KEYS.has(key)) {
      throw new BadRequestException(
        "Bu bo'lim shablonda yo'q — uni tiklab bo'lmaydi",
      );
    }
    const before = await this.snapshot(companyId, key);
    const row = await this.sectionRepo.findOne({ where: { companyId, key } });
    if (row) await this.sectionRepo.remove(row);

    await this.bumpVersion(companyId);
    await this.audit(companyId, key, DomainAuditAction.UPDATE, actor, before, {
      reset: true,
    });
    return this.listForEditor();
  }

  /** Butun qo'llanmani shablonga qaytarish. */
  async resetAll(actor: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const rows = await this.sectionRepo.find({ where: { companyId } });
    if (rows.length) await this.sectionRepo.remove(rows);

    await this.bumpVersion(companyId);
    await this.domainAudit.record({
      entityType: DomainAuditEntityType.COMPANY_RULES,
      entityId: companyId,
      action: DomainAuditAction.UPDATE,
      actor,
      note: 'reset_all',
      snapshot: { removedSections: rows.length },
    });
    return this.listForEditor();
  }

  async reorder(dto: ReorderRulesDto, actor: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    for (const item of dto.items) {
      const row = await this.loadOrCreateRow(companyId, item.key);
      row.sortOrder = item.sortOrder;
      row.updatedById = actor.userId ?? null;
      await this.sectionRepo.save(row);
    }

    await this.bumpVersion(companyId);
    await this.domainAudit.record({
      entityType: DomainAuditEntityType.COMPANY_RULES,
      entityId: companyId,
      action: DomainAuditAction.UPDATE,
      actor,
      note: 'reorder',
      snapshot: { sections: dto.items.length },
    });
    return this.listForEditor();
  }

  /**
   * Xodimlarga «qoidalar yangilandi» xabari.
   *
   * ATAYLAB alohida amal, har saqlashda avtomatik emas: rahbar matnni bir
   * necha marta tahrirlaydi va har tahrirda butun jamoaga xabar ketsa,
   * xabarnoma qiymatini yo'qotardi. Xabar qachon yuborilishini matnni
   * yozgan odam hal qiladi.
   */
  async announce(dto: AnnounceRulesDto, actor: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const company = await this.requireCompany(companyId);
    if (!company.internalRulesEnabled) {
      throw new BadRequestException(
        "Tartib-qoidalar bo'limi o'chirilgan — xabar yuborilmaydi",
      );
    }

    const sections = await this.resolve(companyId);
    // Faqat qoidalar TEGISHLI bo'lgan rollarga: bo'sh `roles` bo'lgan
    // bo'lim bo'lsa — hammaga.
    const universal = sections.some((s) => s.roles.length === 0);
    const roles = universal
      ? [...new Set(Object.values(UserRole))].filter(
          (role) => role !== UserRole.SUPER_ADMIN,
        )
      : [...new Set(sections.flatMap((s) => s.roles))];

    // Ish bo'yicha: yuvish qoidasi asosiy ishi qadoqlash bo'lgan, lekin
    // yuvadigan odamga ham boradi.
    const recipientIds = await this.recipients.byActingRoles(companyId, roles);
    const targets = recipientIds.filter((id) => id !== actor.userId);
    if (targets.length) {
      const note = dto.note?.trim() || '';
      const inApp: RoutedNotification[] = targets.map((recipientId) => ({
        recipientId,
        category: NotificationCategory.SYSTEM,
        type: 'rules_updated',
        title: 'Ichki tartib-qoidalar yangilandi',
        body: note || "O'zgarishlar bilan tanishib chiqing",
        data: {
          msg: note ? 'rules_updated_note' : 'rules_updated',
          url: '/rules',
          version: company.rulesVersion,
          note: note || undefined,
          actorRole: actor.role,
          actorName: actor.fullName || undefined,
        },
      }));
      await this.notifications.deliver(companyId, inApp, [], actor.userId);
    }

    await this.domainAudit.record({
      entityType: DomainAuditEntityType.COMPANY_RULES,
      entityId: companyId,
      action: DomainAuditAction.UPDATE,
      actor,
      note: 'announce',
      snapshot: { recipients: targets.length, version: company.rulesVersion },
    });

    return { notified: targets.length };
  }

  private async requireCompany(companyId: string): Promise<Company> {
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
      select: ['id', 'internalRulesEnabled', 'rulesVersion'],
    });
    if (!company) throw new NotFoundException('Korxona topilmadi');
    return company;
  }

  private async loadOrCreateRow(
    companyId: string,
    key: string,
  ): Promise<CompanyRuleSection> {
    const existing = await this.sectionRepo.findOne({
      where: { companyId, key },
    });
    if (existing) return existing;

    const templateIndex = DEFAULT_RULEBOOK.findIndex((s) => s.key === key);
    if (templateIndex < 0) {
      throw new NotFoundException("Bo'lim topilmadi");
    }
    // Matn ATAYLAB ko'chirilmaydi: `null` = «shablonnikini ol». Aks holda
    // bo'limni shunchaki YUQORIGA SURISH ham uning matnini muzlatib
    // qo'yardi va shablon yaxshilanganda bu korxonada eski matn qolardi.
    return this.sectionRepo.create({
      companyId,
      key,
      title: null,
      body: null,
      roles: null,
      sortOrder: templateSortOrder(templateIndex),
      origin: 'template',
      isHidden: false,
    });
  }

  /** Nazorat jurnali uchun: o'zgarishdan OLDINGI holat. */
  private async snapshot(
    companyId: string,
    key: string,
  ): Promise<Record<string, unknown> | null> {
    const sections = await this.resolve(companyId);
    const section = sections.find((s) => s.key === key);
    if (!section) return null;
    return {
      title: section.title,
      body: section.body,
      roles: section.roles,
      sortOrder: section.sortOrder,
    };
  }

  private async audit(
    companyId: string,
    key: string,
    action: DomainAuditAction,
    actor: AuthUser,
    before: Record<string, unknown> | null,
    extra?: Record<string, unknown>,
  ): Promise<void> {
    const sections = await this.resolve(companyId);
    const after = sections.find((s) => s.key === key);
    const snapshotAfter = after
      ? {
          title: after.title,
          body: after.body,
          roles: after.roles,
          sortOrder: after.sortOrder,
        }
      : null;

    await this.domainAudit.record({
      entityType: DomainAuditEntityType.COMPANY_RULES,
      entityId: companyId,
      action,
      actor,
      note: key,
      snapshot: {
        section: key,
        before,
        after: snapshotAfter,
        // Tarixdan foyda bo'lishi uchun har doim `from`/`to` shaklida.
        changes: diffFields(before ?? {}, snapshotAfter ?? {}),
        ...extra,
      },
    });
  }

  /**
   * Nashr raqami — AI yordamchining embedding keshi shu bo'yicha eskiradi.
   * Bitta UPDATE, o'qishsiz: parallel tahrirda ham raqam yo'qolmaydi.
   */
  private async bumpVersion(companyId: string): Promise<void> {
    await this.companyRepo.increment({ id: companyId }, 'rulesVersion', 1);
  }
}
