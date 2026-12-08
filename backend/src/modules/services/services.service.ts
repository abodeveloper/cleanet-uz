import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, IsNull, Not, Repository } from 'typeorm';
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
import { Company } from '../../entities/company.entity';
import { User } from '../../entities/user.entity';
import { Order } from '../../entities/order.entity';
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
  splitAddonPay,
  workKey,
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

type AddonPayChange = { serviceId: string; addonId: string; pay: number };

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
      archived: Boolean(service.archivedAt),
      description: service.description,
      itemName: service.itemName,
      variantName: service.variantName,
      addons: service.addons,
      washLineId: service.washLineId,
      itemKind: service.itemKind,
      translations: service.translations,
    };
  }

  findAll(query: ServicesListQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const { page, limit, skip } = resolvePagination(query);

    const qb = this.serviceRepo
      .createQueryBuilder('service')
      .where('service.companyId = :companyId', { companyId })
      .andWhere('service.archivedAt IS NULL');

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
    return this.withCategory(
      await this.serviceRepo.find({
        where: { companyId, archivedAt: IsNull() },
        order: { name: 'ASC' },
      }),
    );
  }

  async archive() {
    const companyId = this.tenantService.requireCompanyId();
    return this.withCategory(
      await this.serviceRepo.find({
        where: { companyId, archivedAt: Not(IsNull()) },
        order: { archivedAt: 'DESC', name: 'ASC' },
      }),
    );
  }

  private withCategory(rows: Service[]) {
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
  async updateCategory(dto: UpdateServiceCategoryDto, actor: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const itemName = cleanItemName(dto.itemName);
    if (!itemName) throw new BadRequestException('Kategoriya nomini kiriting');
    return this.serviceRepo.manager
      .transaction(async (manager) => {
        const repo = manager.getRepository(Service);
        const rows = await repo.find({ where: { companyId } });
        const all = rows.filter((s) => !s.archivedAt);
        // Arxivdagi turlari ham: qaytarilsa o'z kategoriyasida chiqsin.
        const group = rows.filter((s) => serviceGroupKey(s) === dto.key);
        if (!group.some((s) => !s.archivedAt)) {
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
        if (dto.washLineId) {
          const company = await manager.findOne(Company, {
            where: { id: companyId },
            select: ['id', 'washLines'],
          });
          if (!company?.washLines?.some((l) => l.id === dto.washLineId)) {
            throw new BadRequestException(
              'Yuvish bo‘limi topilmadi — sahifani yangilang',
            );
          }
        }
        const addons =
          dto.addons === undefined ? null : sanitizeServiceAddons(dto.addons);
        const names = new Set(all.map((s) => s.name));
        const audits: { id: string; before: object; after: object }[] = [];
        const pay: AddonPayChange[] = [];
        const renamed = new Map<string, string>();
        for (const service of group) {
          const before = this.serviceSnapshot(service);
          const autoNamed = hasAutoServiceName(service);
          service.itemName = itemName;
          if (dto.itemKind) service.itemKind = dto.itemKind;
          if (dto.washLineId !== undefined) {
            service.washLineId = dto.washLineId;
          }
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
          if (addons) {
            const next = splitAddonPay(
              applyCategoryAddons(addons, service.addons),
              service.addons,
            );
            for (const a of next.addons) {
              const was = service.addons?.find((o) => o.id === a.id)?.name;
              if (was && workKey(was) !== workKey(a.name)) {
                renamed.set(workKey(was), workKey(a.name));
              }
            }
            service.addons = next.addons;
            if (!service.archivedAt) {
              pay.push(
                ...next.changes.map((c) => ({ ...c, serviceId: service.id })),
              );
            }
          }
          normalizeAddons(service);
          const name = autoServiceName({
            itemName,
            variantName: service.variantName,
          });
          if (autoNamed && service.archivedAt) {
            service.name = name;
          } else if (autoNamed && !names.has(name)) {
            names.delete(service.name);
            names.add(name);
            service.name = name;
          }
          await repo.save(service);
          if (service.archivedAt) continue;
          audits.push({
            id: service.id,
            before,
            after: this.serviceSnapshot(service),
          });
        }
        await this.renameWorks(manager, companyId, renamed);
        return { audits, key: nextKey, pay };
      })
      .then(async ({ audits, key, pay }) => {
        for (const a of audits) {
          await this.domainAudit.record({
            entityType: DomainAuditEntityType.SERVICE,
            entityId: a.id,
            action: DomainAuditAction.UPDATE,
            snapshot: { before: a.before, after: a.after },
          } as Parameters<DomainAuditService['record']>[0]);
        }
        await this.changeAddonPay(pay, actor);
        return { key, updated: audits.length };
      });
  }

  /**
   * Bor ishning haqi — tarif yo'lidan: oshgani darhol, kamaygani ertadan
   * (xodim bugun eski haqni bilib ishlagan). Ikkalasida ham xodimga xabar.
   */
  private async changeAddonPay(
    changes: AddonPayChange[],
    actor: AuthUser,
  ): Promise<void> {
    if (!changes.length) return;
    const services = await this.serviceRepo.find({
      where: { id: In(changes.map((c) => c.serviceId)) },
    });
    const isRaise = (c: AddonPayChange) =>
      c.pay >
      (services
        .find((s) => s.id === c.serviceId)
        ?.addons?.find((a) => a.id === c.addonId)?.pay ?? 0);
    for (const [rows, from] of [
      [changes.filter(isRaise), 'now'],
      [changes.filter((c) => !isRaise(c)), 'tomorrow'],
    ] as const) {
      if (!rows.length) continue;
      await this.rateChanges.changeServiceRates(
        [...new Set(rows.map((c) => c.serviceId))].map((serviceId) => ({
          serviceId,
          addonPay: Object.fromEntries(
            rows
              .filter((c) => c.serviceId === serviceId)
              .map((c) => [c.addonId, c.pay]),
          ),
        })),
        from,
        actor,
      );
    }
  }

  /** Ish nomi o'zgarsa xodimga biriktirilgani yo'qolmasin (eski nom boshqa joyda qolmagan bo'lsa). */
  private async renameWorks(
    manager: EntityManager,
    companyId: string,
    renamed: Map<string, string>,
  ): Promise<void> {
    if (!renamed.size) return;
    const services = await manager.find(Service, {
      where: { companyId, archivedAt: IsNull() },
      select: ['id', 'addons'],
    });
    const used = new Set(
      services.flatMap((s) => (s.addons ?? []).map((a) => workKey(a.name))),
    );
    const workers = await manager.find(User, {
      where: { companyId },
      select: ['id', 'workshopWorks'],
    });
    for (const w of workers) {
      const next = new Set(w.workshopWorks ?? []);
      for (const [from, to] of renamed) {
        if (!next.has(from)) continue;
        next.add(to);
        if (!used.has(from)) next.delete(from);
      }
      if (
        next.size !== (w.workshopWorks ?? []).length ||
        (w.workshopWorks ?? []).some((k) => !next.has(k))
      ) {
        await manager.update(User, w.id, { workshopWorks: [...next] });
      }
    }
  }

  private async assertNameFree(
    companyId: string,
    name: string,
    exceptId?: string,
  ): Promise<void> {
    const exists = await this.serviceRepo.findOne({
      where: { companyId, name, archivedAt: IsNull() },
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
      await this.serviceRepo.find({
        where: { companyId: service.companyId, archivedAt: IsNull() },
      })
    ).filter((s) => s.id !== service.id && serviceGroupKey(s) === key);
    if (!group.length) return;
    // Qo'shimchasi bori ustun: faqat joyidagi turda ular bo'lmaydi.
    const from = group.find((s) => s.addons?.length) ?? group[0];
    service.itemName = serviceBaseItemName(from);
    service.itemKind = serviceItemKind(from);
    service.washLineId = from.washLineId;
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
    // Aks holda `isActive: true` uni ro'yxatda ko'rinmay turib buyurtmaga ochardi.
    if (service.archivedAt) {
      throw new BadRequestException('Xizmat arxivda — avval qaytaring');
    }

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
    let addonPay: AddonPayChange[] = [];
    if (dto.addons !== undefined) {
      const next = splitAddonPay(
        sanitizeServiceAddons(dto.addons),
        fresh.addons,
      );
      fresh.addons = next.addons;
      addonPay = next.changes.map((c) => ({ ...c, serviceId: fresh.id }));
    }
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
    await this.changeAddonPay(addonPay, actor);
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
        where: { companyId, archivedAt: IsNull() },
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
          where: { companyId, archivedAt: IsNull() },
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

  /**
   * «O'chirish» har doim ishlaydi: ishlatilmagan tur butunlay o'chadi,
   * ishlatilgani arxivga o'tadi — eski buyurtma, hisobot va ish haqi unga
   * bog'langan. Rad etish ilgari rahbarni boshi berk ko'chaga kiritardi.
   */
  async remove(id: string) {
    const { companyId } = await this.findOne(id);
    const { archived } = await this.removeAll(companyId, () => [id]);
    return { success: true, archived: archived > 0 };
  }

  async removeCategory(key: string) {
    const companyId = this.tenantService.requireCompanyId();
    return this.removeAll(companyId, (live) =>
      live.filter((s) => serviceGroupKey(s) === key).map((s) => s.id),
    );
  }

  private async removeAll(
    companyId: string,
    pick: (live: Service[]) => string[],
  ): Promise<{ deleted: number; archived: number }> {
    const done = await this.serviceRepo.manager.transaction(async (manager) => {
      const repo = manager.getRepository(Service);
      const live = await repo.find({
        where: { companyId, archivedAt: IsNull() },
      });
      const ids = new Set(pick(live));
      const found = live.filter((s) => ids.has(s.id)).map((s) => s.id);
      if (!found.length) {
        throw new NotFoundException('Xizmat topilmadi — sahifani yangilang');
      }
      // Qulf: tekshiruv bilan o'chirish orasida shu turga buyum yozilmasin.
      const services = await repo.find({
        where: { id: In(found), companyId, archivedAt: IsNull() },
        order: { id: 'ASC' },
        lock: { mode: 'pessimistic_write' },
      });
      const result: { id: string; before: object; after: object | null }[] = [];
      for (const service of services) {
        const { id } = service;
        const before = this.serviceSnapshot(service);
        if (await this.isUsed(manager, service)) {
          service.archivedAt = new Date();
          service.isActive = false;
          await repo.save(service);
          result.push({ id, before, after: this.serviceSnapshot(service) });
        } else {
          await repo.remove(service);
          result.push({ id, before, after: null });
        }
      }
      return result;
    });
    for (const { id, before, after } of done) {
      await this.domainAudit.record({
        entityType: DomainAuditEntityType.SERVICE,
        entityId: id,
        action: after ? DomainAuditAction.UPDATE : DomainAuditAction.DELETE,
        snapshot: after ? { before, after } : { before },
      } as Parameters<DomainAuditService['record']>[0]);
    }
    const archived = done.filter((d) => d.after).length;
    return { deleted: done.length - archived, archived };
  }

  /** Buyumda yoki buyumi hali yozilmagan buyurtmaning kelishuvida bor. */
  private async isUsed(manager: EntityManager, service: Service) {
    const { id, companyId } = service;
    if (
      await manager.exists(OrderItem, { where: { serviceId: id, companyId } })
    ) {
      return true;
    }
    return manager
      .createQueryBuilder(Order, 'o')
      .where('o.companyId = :companyId', { companyId })
      .andWhere(
        `(o.servicePriceRules @> :ref::jsonb
          OR o.servicePriceOverrides @> :ref::jsonb
          OR o.serviceAddons @> :ref::jsonb)`,
        { ref: JSON.stringify([{ serviceId: id }]) },
      )
      .getExists();
  }

  /** Switch'i o'chiq qaytadi: narxi eskirgan bo'lishi mumkin, rahbar ko'rib yoqadi. */
  async restore(id: string) {
    const service = await this.findOne(id);
    if (!service.archivedAt) return service;
    const before = this.serviceSnapshot(service);
    const live = await this.serviceRepo.find({
      where: { companyId: service.companyId, archivedAt: IsNull() },
      select: ['id', 'name', 'itemName', 'variantName'],
    });
    const key = serviceVariantKey(service);
    if (
      live.some((s) => s.name === service.name || serviceVariantKey(s) === key)
    ) {
      throw new ConflictException('Ro‘yxatda xuddi shunday tur bor');
    }
    await this.joinCategory(service, { keepAddons: false });
    normalizeAddons(service);
    service.archivedAt = null;
    service.isActive = false;
    const saved = await this.serviceRepo.save(service);
    await this.domainAudit.record({
      entityType: DomainAuditEntityType.SERVICE,
      entityId: id,
      action: DomainAuditAction.UPDATE,
      snapshot: { before, after: this.serviceSnapshot(saved) },
    });
    return saved;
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
