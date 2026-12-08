import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  DomainAuditAction,
  DomainAuditEntityType,
  ServiceFulfillmentScope,
} from '../../common/enums';
import { TenantService } from '../../common/services/tenant.service';
import { DomainAuditService } from '../../common/services/domain-audit.service';
import {
  buildPaginatedResult,
  resolvePagination,
} from '../../common/dto/pagination.dto';
import { applyIlikeSearch } from '../../common/utils/list-search.util';
import { applyListSort } from '../../common/utils/list-sort.util';
import { ServicesListQueryDto } from './dto/services-list-query.dto';
import { Service } from '../../entities/service.entity';
import { OrderItem } from '../../entities/order-item.entity';
import {
  CreateFromTemplatesDto,
  CreateServiceDto,
  UpdateServiceCategoryDto,
  UpdateServiceDto,
} from './dto/service.dto';
import {
  autoServiceName,
  hasAutoServiceName,
  isServiceItemKind,
  missingServiceTemplates,
  sanitizeServiceTranslations,
  serviceBaseItemName,
  serviceGroupKey,
  serviceItemKind,
  serviceTemplate,
  serviceVariantKey,
  type ServiceTranslation,
} from '../../common/settings/service-catalog';
import {
  applyCategoryAddons,
  sanitizeServiceAddons,
} from '../../common/utils/service-addons.util';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import {
  PayRateChangeService,
  type RateChangeOutcome,
} from '../payroll/rate-change/pay-rate-change.service';

/**
 * Joyida yuvish narxi faqat «ikkalasi» doirasida ma'noli: faqat sexdagi
 * xizmatda u hech qachon ishlatilmaydi, faqat joyidagida esa narxning o'zi
 * `pricePerUnit`. Doira o'zgarganda eski qiymat qolsa — doira qaytib
 * «ikkalasi» bo'lganda unutilgan narx jimgina tirilardi. Sex narxiga teng
 * qiymat ham saqlanmaydi: «alohida narx yo'q» bilan bir xil ma'no.
 */
function normalizeOnSitePrice(service: Service): void {
  if (
    service.fulfillmentScope !== ServiceFulfillmentScope.BOTH ||
    service.onSitePricePerUnit == null ||
    Number(service.onSitePricePerUnit) === Number(service.pricePerUnit)
  ) {
    service.onSitePricePerUnit = null;
  }
}

/**
 * Tezkor narx faqat SEXDA ma'noli: joyida yuvishda standart/tezkor tur yo'q.
 * Doira «faqat joyida» bo'lsa yoki narx standartga teng bo'lsa — saqlanmaydi
 * (`normalizeOnSitePrice` bilan bir xil sabab).
 */
function normalizeExpressPrice(service: Service): void {
  if (
    service.fulfillmentScope === ServiceFulfillmentScope.ON_SITE ||
    service.expressPricePerUnit == null ||
    Number(service.expressPricePerUnit) === Number(service.pricePerUnit)
  ) {
    service.expressPricePerUnit = null;
  }
}

/** Faqat joyida bajariladigan xizmatda qo'shimcha yo'q — gilam ko'chmaydi. */
function normalizeAddons(service: Service): void {
  if (service.fulfillmentScope === ServiceFulfillmentScope.ON_SITE)
    service.addons = [];
}

@Injectable()
export class ServicesService {
  constructor(
    @InjectRepository(Service)
    private readonly serviceRepo: Repository<Service>,
    private readonly tenantService: TenantService,
    private readonly domainAudit: DomainAuditService,
    private readonly rateChanges: PayRateChangeService,
  ) {}

  private serviceSnapshot(service: Service): Record<string, unknown> {
    return {
      name: service.name,
      pricePerUnit: service.pricePerUnit,
      onSitePricePerUnit: service.onSitePricePerUnit,
      expressPricePerUnit: service.expressPricePerUnit,
      unitType: service.unitType,
      fulfillmentScope: service.fulfillmentScope,
      washerRate: service.washerRate,
      packagerRate: service.packagerRate,
      onSiteWasherRate: service.onSiteWasherRate,
      isActive: service.isActive,
      description: service.description,
      itemName: service.itemName,
      variantName: service.variantName,
      addons: service.addons,
      itemKind: service.itemKind,
      translations: service.translations,
    };
  }

  findAll(query: ServicesListQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const { page, limit, skip } = resolvePagination(query);

    const qb = this.serviceRepo
      .createQueryBuilder('service')
      .where('service.companyId = :companyId', { companyId });

    applyIlikeSearch(qb, query.search, [
      'service.name',
      'service.itemName',
      'service.variantName',
    ]);

    if (query.isActive === 'true') {
      qb.andWhere('service.isActive = true');
    } else if (query.isActive === 'false') {
      qb.andWhere('service.isActive = false');
    }

    if (query.fulfillmentScope) {
      qb.andWhere('service.fulfillmentScope = :fulfillmentScope', {
        fulfillmentScope: query.fulfillmentScope,
      });
    }

    applyListSort(
      qb,
      query.sortBy,
      query.sortOrder,
      {
        name: 'service.name',
        pricePerUnit: 'CAST(service.pricePerUnit AS DECIMAL)',
        unitType: 'service.unitType',
        fulfillmentScope: 'service.fulfillmentScope',
        isActive: 'service.isActive',
        createdAt: 'service.createdAt',
      },
      { column: 'service.name', direction: 'ASC' },
    );

    qb.skip(skip).take(limit);

    return qb
      .getManyAndCount()
      .then(([data, total]) => buildPaginatedResult(data, total, page, limit));
  }

  /** Hamma xizmat kategoriya kaliti bilan — sahifa turlarni shundan yig'adi. */
  async catalog() {
    const companyId = this.tenantService.requireCompanyId();
    const rows = await this.serviceRepo.find({
      where: { companyId },
      order: { name: 'ASC' },
    });
    return rows.map((s) => ({
      ...s,
      groupKey: serviceGroupKey(s),
      categoryName: serviceBaseItemName(s),
      categoryKind: serviceItemKind(s),
      autoNamed: hasAutoServiceName(s),
    }));
  }

  /**
   * Kategoriyaning umumiy qismi hamma turiga birdan: nomi, rasmi, tarjimasi
   * va qo'shimcha xizmatlari. Kategoriya alohida jadval EMAS — buyum nomi bir
   * xil xizmatlar; narx va ish haqi har turda o'ziniki qoladi.
   */
  async updateCategory(dto: UpdateServiceCategoryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const itemName = cleanItemName(dto.itemName);
    if (!itemName) throw new BadRequestException('Kategoriya nomini kiriting');
    return this.serviceRepo.manager
      .transaction(async (manager) => {
        const repo = manager.getRepository(Service);
        const all = await repo.find({ where: { companyId } });
        const group = all.filter((s) => serviceGroupKey(s) === dto.key);
        if (!group.length) {
          throw new NotFoundException(
            'Kategoriya topilmadi — sahifani yangilang',
          );
        }
        const nextKey = serviceGroupKey({ name: itemName, itemName });
        if (
          nextKey !== dto.key &&
          all.some((s) => serviceGroupKey(s) === nextKey)
        ) {
          throw new ConflictException('Bunday kategoriya bor');
        }
        const addons =
          dto.addons === undefined ? null : sanitizeServiceAddons(dto.addons);
        const names = new Set(all.map((s) => s.name));
        const audits: { id: string; before: object; after: object }[] = [];
        for (const service of group) {
          const before = this.serviceSnapshot(service);
          const autoNamed = hasAutoServiceName(service);
          service.itemName = itemName;
          if (dto.itemKind) service.itemKind = dto.itemKind;
          service.translations = sanitizeServiceTranslations({
            ru: {
              ...service.translations?.ru,
              ...(dto.itemNameRu !== undefined
                ? { itemName: dto.itemNameRu }
                : {}),
            },
            en: {
              ...service.translations?.en,
              ...(dto.itemNameEn !== undefined
                ? { itemName: dto.itemNameEn }
                : {}),
            },
          });
          if (addons)
            service.addons = applyCategoryAddons(addons, service.addons);
          normalizeAddons(service);
          const name = autoServiceName({
            itemName,
            variantName: service.variantName,
          });
          if (autoNamed && !names.has(name)) {
            names.delete(service.name);
            names.add(name);
            service.name = name;
          }
          await repo.save(service);
          audits.push({
            id: service.id,
            before,
            after: this.serviceSnapshot(service),
          });
        }
        return { audits, key: nextKey };
      })
      .then(async ({ audits, key }) => {
        for (const a of audits) {
          await this.domainAudit.record({
            entityType: DomainAuditEntityType.SERVICE,
            entityId: a.id,
            action: DomainAuditAction.UPDATE,
            snapshot: { before: a.before, after: a.after },
          } as Parameters<DomainAuditService['record']>[0]);
        }
        return { key, updated: audits.length };
      });
  }

  private async assertNameFree(
    companyId: string,
    name: string,
    exceptId?: string,
  ): Promise<void> {
    const exists = await this.serviceRepo.findOne({
      where: { companyId, name },
      select: ['id'],
    });
    if (exists && exists.id !== exceptId) {
      throw new ConflictException('Bu nomdagi xizmat mavjud');
    }
  }

  /** Mavjud kategoriyaga qo'shilgan tur uning rasmi, tarjimasi va qo'shimchalarini oladi. */
  private async joinCategory(
    service: Service,
    opts: { keepAddons: boolean },
  ): Promise<void> {
    if (!service.itemName) return;
    const key = serviceGroupKey(service);
    const group = (
      await this.serviceRepo.find({ where: { companyId: service.companyId } })
    ).filter((s) => s.id !== service.id && serviceGroupKey(s) === key);
    if (!group.length) return;
    // Qo'shimchasi bori ustun: faqat joyidagi turda ular bo'lmaydi.
    const from = group.find((s) => s.addons?.length) ?? group[0];
    service.itemName = serviceBaseItemName(from);
    service.itemKind = serviceItemKind(from);
    service.translations = sanitizeServiceTranslations({
      ru: {
        ...service.translations?.ru,
        itemName: from.translations?.ru?.itemName,
      },
      en: {
        ...service.translations?.en,
        itemName: from.translations?.en?.itemName,
      },
    });
    if (!opts.keepAddons) {
      service.addons = applyCategoryAddons(from.addons ?? [], service.addons);
    }
  }

  async findOne(id: string) {
    const companyId = this.tenantService.requireCompanyId();
    const service = await this.serviceRepo.findOne({
      where: { id, companyId },
    });
    if (!service) {
      throw new NotFoundException('Xizmat topilmadi');
    }
    return service;
  }

  async create(dto: CreateServiceDto) {
    const companyId = this.tenantService.requireCompanyId();
    const itemName = cleanItemName(dto.itemName);

    const service = this.serviceRepo.create({
      companyId,
      name: dto.name?.trim() ?? '',
      pricePerUnit: dto.pricePerUnit.toString(),
      unitType: dto.unitType,
      fulfillmentScope: dto.fulfillmentScope ?? ServiceFulfillmentScope.BOTH,
      onSitePricePerUnit: dto.onSitePricePerUnit?.toString() ?? null,
      expressPricePerUnit: dto.expressPricePerUnit?.toString() ?? null,
      washerRate: (dto.washerRate ?? 0).toString(),
      packagerRate: (dto.packagerRate ?? 0).toString(),
      onSiteWasherRate: (dto.onSiteWasherRate ?? 0).toString(),
      description: cleanDescription(dto.description),
      itemName,
      variantName: cleanItemName(dto.variantName),
      addons: sanitizeServiceAddons(dto.addons),
      itemKind: isServiceItemKind(dto.itemKind) ? dto.itemKind : null,
      translations: sanitizeServiceTranslations(dto.translations),
    });
    await this.joinCategory(service, { keepAddons: dto.addons !== undefined });
    // Kategoriyaga qo'shilgach: nom uning yozilishi bilan («ko'rpa» emas, «Ko‘rpa»).
    if (!dto.name?.trim() && service.itemName) {
      service.name = autoServiceName({
        itemName: service.itemName,
        variantName: service.variantName,
      });
    }
    await this.assertNameFree(companyId, service.name);
    normalizeOnSitePrice(service);
    normalizeExpressPrice(service);
    normalizeAddons(service);
    const saved = await this.serviceRepo.save(service);
    await this.domainAudit.record({
      entityType: DomainAuditEntityType.SERVICE,
      entityId: saved.id,
      action: DomainAuditAction.CREATE,
      snapshot: { after: this.serviceSnapshot(saved) },
    });
    return saved;
  }

  async update(id: string, dto: UpdateServiceDto, actor: AuthUser) {
    const service = await this.findOne(id);

    // Xodim tarifi (yuvuvchi/qadoqlovchi/joyida) bu yerda YOZILMAYDI —
    // u «qachondan» ga bo'ysunadi va tarifi o'zgargan xodimga xabar
    // boradi. Ilgari shu yerda to'g'ridan-to'g'ri yozilar va ish haqi
    // sozlamasidagi jadvaldan farqli ravishda hech kim bilmay qolardi.
    // Qolgan maydonlardan OLDIN: pasaytirish rad etilsa forma yarim
    // saqlanib qolmasin.
    let rateChange: RateChangeOutcome | null = null;
    if (
      dto.washerRate !== undefined ||
      dto.packagerRate !== undefined ||
      dto.onSiteWasherRate !== undefined
    ) {
      rateChange = await this.rateChanges.changeServiceRates(
        [
          {
            serviceId: service.id,
            washerRate: dto.washerRate,
            packagerRate: dto.packagerRate,
            onSiteWasherRate: dto.onSiteWasherRate,
          },
        ],
        dto.rateEffectiveFrom,
        actor,
      );
    }

    // Tarif «hozirdan» qo'llangan bo'lsa ustun yangilangan — qaytadan o'qiladi.
    const fresh = await this.findOne(id);
    const before = this.serviceSnapshot(fresh);
    const beforeKey = serviceGroupKey(fresh);
    const autoNamed = hasAutoServiceName(fresh);
    if (dto.pricePerUnit !== undefined) {
      fresh.pricePerUnit = dto.pricePerUnit.toString();
    }
    Object.assign(fresh, {
      name: dto.name?.trim() || fresh.name,
      unitType: dto.unitType ?? fresh.unitType,
      fulfillmentScope: dto.fulfillmentScope ?? fresh.fulfillmentScope,
      isActive: dto.isActive ?? fresh.isActive,
    });
    if (dto.description !== undefined) {
      fresh.description = cleanDescription(dto.description);
    }
    if (dto.itemName !== undefined)
      fresh.itemName = cleanItemName(dto.itemName);
    if (dto.variantName !== undefined)
      fresh.variantName = cleanItemName(dto.variantName);
    if (dto.addons !== undefined)
      fresh.addons = sanitizeServiceAddons(dto.addons);
    if (dto.itemKind !== undefined) {
      fresh.itemKind = isServiceItemKind(dto.itemKind) ? dto.itemKind : null;
    }
    if (dto.translations !== undefined) {
      fresh.translations = sanitizeServiceTranslations(dto.translations);
    }
    if (dto.onSitePricePerUnit !== undefined) {
      fresh.onSitePricePerUnit = dto.onSitePricePerUnit?.toString() ?? null;
    }
    if (dto.expressPricePerUnit !== undefined) {
      fresh.expressPricePerUnit = dto.expressPricePerUnit?.toString() ?? null;
    }
    if (serviceGroupKey(fresh) !== beforeKey) {
      await this.joinCategory(fresh, { keepAddons: dto.addons !== undefined });
    }
    // Nom yozilmagan (yoki tozalangan) bo'lsa kategoriya va turiga ergashadi;
    // rahbar O'ZI yozgan nom tegilmaydi.
    if (!dto.name?.trim() && (autoNamed || dto.name !== undefined)) {
      fresh.name = autoServiceName({
        itemName: serviceBaseItemName(fresh),
        variantName: fresh.variantName,
      });
    }
    if (fresh.name !== before.name) {
      await this.assertNameFree(fresh.companyId, fresh.name, fresh.id);
    }
    normalizeOnSitePrice(fresh);
    normalizeExpressPrice(fresh);
    normalizeAddons(fresh);
    const saved = await this.serviceRepo.save(fresh);
    await this.domainAudit.record({
      entityType: DomainAuditEntityType.SERVICE,
      entityId: saved.id,
      action: DomainAuditAction.UPDATE,
      snapshot: { before, after: this.serviceSnapshot(saved) },
    });
    return { ...saved, rateChange };
  }

  /**
   * Tayyor kategoriya va turlar — korxonada hali yo'qlari (`missingServiceTemplates`).
   * Narx va tarif shablonda ATAYLAB yo'q (faqat korxonaniki).
   */
  async templates() {
    const companyId = this.tenantService.requireCompanyId();
    return missingServiceTemplates(
      await this.serviceRepo.find({
        where: { companyId },
        select: ['id', 'name', 'itemName', 'variantName'],
      }),
    );
  }

  /**
   * Shablondan bir nechta xizmat — har biri oddiy `create` yo'lidan (audit
   * o'sha). Hammasi OLDIN tekshiriladi: uchinchisi band chiqsa, birinchi
   * ikkitasi qo'shilib, oyna xato bilan qolardi.
   */
  async createFromTemplates(dto: CreateFromTemplatesDto) {
    const companyId = this.tenantService.requireCompanyId();
    const rows = dto.items.map((item) => {
      const t = serviceTemplate(item.key);
      if (!t) throw new BadRequestException('Noma’lum shablon');
      const variantName =
        item.variantName === undefined
          ? t.variantName
          : cleanItemName(item.variantName);
      return { item, t, variantName };
    });
    const taken = new Set(
      (
        await this.serviceRepo.find({
          where: { companyId },
          select: ['id', 'name', 'itemName', 'variantName'],
        })
      ).flatMap((s) => [serviceVariantKey(s), `nom:${s.name}`]),
    );
    for (const { t, variantName } of rows) {
      const service = { name: t.name, itemName: t.itemName, variantName };
      const key = serviceVariantKey(service);
      if (taken.has(key) || taken.has(`nom:${autoServiceName(service)}`)) {
        throw new ConflictException(
          `«${t.itemName}» kategoriyasida «${variantName ?? 'turi yozilmagan'}» allaqachon bor`,
        );
      }
      taken.add(key);
    }
    const created: Service[] = [];
    for (const { item, t, variantName } of rows) {
      // Nomi o'zgargan turga shablon tarjimasi to'g'ri kelmaydi.
      const own = variantName !== t.variantName;
      const lang = (v: ServiceTranslation | undefined) =>
        own ? { ...v, variantName: null } : v;
      created.push(
        await this.create({
          // Nom yuborilmaydi: tizim tuzgani kategoriya va turiga ergashsin.
          itemName: t.itemName,
          variantName,
          itemKind: t.itemKind,
          unitType: t.unitType,
          fulfillmentScope: item.scope ?? t.scope,
          description: t.description,
          translations: {
            ru: lang(t.translations.ru),
            en: lang(t.translations.en),
          },
          pricePerUnit: item.pricePerUnit,
          onSitePricePerUnit: item.onSitePricePerUnit ?? null,
          washerRate: item.washerRate,
          packagerRate: item.packagerRate,
          onSiteWasherRate: item.onSiteWasherRate,
        }),
      );
    }
    return created;
  }

  async remove(id: string) {
    const service = await this.findOne(id);
    const usageCount = await this.serviceRepo.manager.count(OrderItem, {
      where: { serviceId: id, companyId: service.companyId },
    });
    if (usageCount > 0) {
      throw new BadRequestException(
        "Buyurtmalarda ishlatilgan xizmatni o'chirib bo'lmaydi",
      );
    }
    const snapshot = this.serviceSnapshot(service);
    await this.serviceRepo.remove(service);
    await this.domainAudit.record({
      entityType: DomainAuditEntityType.SERVICE,
      entityId: id,
      action: DomainAuditAction.DELETE,
      snapshot: { before: snapshot },
    });
    return { success: true };
  }
}

/** Tavsif: bo'shliqlar tozalanadi, bo'sh — `null`. */
function cleanDescription(v: string | null | undefined): string | null {
  const t = (v ?? '').replace(/[ \t]+/g, ' ').trim();
  return t ? t : null;
}

function cleanItemName(v: string | null | undefined): string | null {
  const t = (v ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
  return t || null;
}
