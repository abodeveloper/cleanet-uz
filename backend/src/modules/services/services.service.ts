import { isSeparateAddons } from '../../common/utils/addon-pricing.util';
import { defaultDryingMinutesFor } from '../../common/utils/drying-ready.util';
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
  UpdateServicePricesDto,
} from './dto/service.dto';
import {
  autoServiceName,
  composeVariant,
  hasAutoServiceName,
  isServiceItemKind,
  SERVICE_TEMPLATES,
  missingServiceTemplates,
  sanitizeServiceTranslations,
  serviceBaseItemName,
  serviceGroupKey,
  serviceItemKind,
  serviceTemplate,
  serviceVariantKey,
  setVariantParts,
  variantPartTranslations,
} from '../../common/settings/service-catalog';
import {
  applyCategoryAddons,
  isPiecePriced,
  type ServiceAddon,
  sanitizeServiceAddons,
  splitAddonPay,
  workGrant,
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
      sizeName: service.sizeName,
      typeName: service.typeName,
      addons: service.addons,
      washLineId: service.washLineId,
      dryingMinutes: service.dryingMinutes,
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
        pricePerUnit: 'service.pricePerUnit',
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
        await this.assertPiecePricingAllowed(manager, companyId, addons);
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
          if (dto.dryingMinutes !== undefined) {
            service.dryingMinutes = dto.dryingMinutes || null;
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
        await this.renameWorks(
          manager,
          companyId,
          dto.key,
          nextKey,
          renamed,
          new Set(
            group.flatMap((g) => (g.addons ?? []).map((a) => workKey(a.name))),
          ),
        );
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

  /**
   * Kategoriya yoki ish nomi o'zgarsa xodimga berilgan ruxsat yo'qolmasin
   * (kalit — `workGrant`). Eski ish shu kategoriyada qolgan bo'lsa, ruxsati ham.
   */
  private async renameWorks(
    manager: EntityManager,
    companyId: string,
    from: string,
    to: string,
    renamed: Map<string, string>,
    kept: Set<string>,
  ): Promise<void> {
    if (from === to && !renamed.size) return;
    const workers = await manager.find(User, {
      where: { companyId },
      select: ['id', 'workshopWorks'],
    });
    for (const w of workers) {
      const before = w.workshopWorks ?? [];
      const next = new Set<string>();
      for (const grant of before) {
        const work = grant.startsWith(`${from}|`)
          ? grant.slice(from.length + 1)
          : null;
        if (work === null) {
          next.add(grant);
          continue;
        }
        const name = renamed.get(work);
        if (name) next.add(workGrant(to, name));
        if (!name || kept.has(work)) next.add(workGrant(to, work));
      }
      if (next.size !== before.length || before.some((g) => !next.has(g))) {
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
    service.dryingMinutes = from.dryingMinutes;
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
    // «2 kishilik» boshqa turda tarjima qilingan bo'lsa qayta so'ralmaydi.
    if (service.sizeName || service.typeName) {
      setVariantParts(
        service,
        service.sizeName,
        service.typeName,
        variantPartTranslations([service, ...group]),
      );
    }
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

    const addons = sanitizeServiceAddons(dto.addons);
    await this.assertPiecePricingAllowed(
      this.serviceRepo.manager,
      companyId,
      addons,
    );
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
      addons,
      itemKind: isServiceItemKind(dto.itemKind) ? dto.itemKind : null,
      translations: sanitizeServiceTranslations(dto.translations),
    });
    if (dto.sizeName !== undefined || dto.typeName !== undefined) {
      setVariantParts(
        service,
        cleanItemName(dto.sizeName),
        cleanItemName(dto.typeName),
      );
    }
    await this.joinCategory(service, { keepAddons: dto.addons !== undefined });
    // Kategoriyaga qo'shilgach: nom uning yozilishi bilan («ko'rpa» emas, «Ko‘rpa»).
    if (!dto.name?.trim() && service.itemName) {
      service.name = autoServiceName({
        itemName: service.itemName,
        variantName: service.variantName,
      });
    }
    // Sex: quritish vaqti bo'sh qolmasin — turi bo‘yicha (gilam ≠ matras).
    if (
      service.dryingMinutes == null &&
      service.fulfillmentScope !== ServiceFulfillmentScope.ON_SITE
    ) {
      service.dryingMinutes = defaultDryingMinutesFor(
        service.itemKind ?? serviceItemKind(service),
      );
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
    let addonPay: AddonPayChange[] = [];
    if (dto.addons !== undefined) {
      const addons = sanitizeServiceAddons(dto.addons);
      await this.assertPiecePricingAllowed(
        this.serviceRepo.manager,
        fresh.companyId,
        addons,
      );
      const next = splitAddonPay(addons, fresh.addons);
      fresh.addons = next.addons;
      addonPay = next.changes.map((c) => ({ ...c, serviceId: fresh.id }));
    }
    if (dto.itemKind !== undefined) {
      fresh.itemKind = isServiceItemKind(dto.itemKind) ? dto.itemKind : null;
    }
    if (dto.translations !== undefined) {
      fresh.translations = sanitizeServiceTranslations(dto.translations);
    }
    // Tarjimadan KEYIN: to'liq nomning tarjimasi qismlarnikidan tuziladi.
    if (dto.sizeName !== undefined || dto.typeName !== undefined) {
      setVariantParts(
        fresh,
        dto.sizeName === undefined
          ? fresh.sizeName
          : cleanItemName(dto.sizeName),
        dto.typeName === undefined
          ? fresh.typeName
          : cleanItemName(dto.typeName),
      );
    } else if (dto.variantName !== undefined) {
      // Eski oyna faqat to'liq nomni biladi; o'zgarmagan bo'lsa qismlar qoladi.
      const variantName = cleanItemName(dto.variantName);
      if (variantName !== fresh.variantName) {
        Object.assign(fresh, { variantName, sizeName: null, typeName: null });
      }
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
   * «Narxlar» oynasi: o'lcham × tur, har katak — alohida xizmat. Bori `id` si
   * bilan qoladi (nomi va narxi yangilanadi), bo'shagani o'chadi yoki arxivga
   * o'tadi, yangisi birligi, joyi va yuborilmagan haqini o'xshash turdan oladi.
   * Narxlar bitta tranzaksiyada: yarim saqlangani qolmasin.
   *
   * Bor turning haqi bu yerda YOZILMAYDI — tarif yo'lidan o'tadi (qachondan,
   * xodimga xabar). Tartib: tekshiruv → haq → narxlar. Haq rad etilsa narx
   * ham saqlanmaydi; narx xatosi esa xodimga xabar ketmasdan oldin chiqadi.
   */
  async updatePrices(dto: UpdateServicePricesDto, actor: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    await this.planPrices(this.serviceRepo, companyId, dto, false);
    const rates = dto.cells.flatMap((c) =>
      c.id &&
      [c.washerRate, c.packagerRate, c.onSiteWasherRate].some(
        (v) => v !== undefined,
      )
        ? [
            {
              serviceId: c.id,
              washerRate: c.washerRate,
              packagerRate: c.packagerRate,
              onSiteWasherRate: c.onSiteWasherRate,
            },
          ]
        : [],
    );
    const rateChange: RateChangeOutcome | null = rates.length
      ? await this.rateChanges.changeServiceRates(
          rates,
          dto.rateEffectiveFrom,
          actor,
        )
      : null;
    const done = await this.serviceRepo.manager.transaction(async (manager) => {
      const repo = manager.getRepository(Service);
      const { ids, changed } = await this.planPrices(
        repo,
        companyId,
        dto,
        true,
      );
      const audits: {
        id: string;
        before: object | null;
        after: object | null;
      }[] = [];
      if (dto.removeIds.length) {
        audits.push(
          ...(await this.removeIn(manager, companyId, dto.removeIds)),
        );
      }
      // Ikki tur nomi almashsa yagona nom indeksi oraliqda to'qnashadi.
      for (const id of ids) await repo.update({ id, companyId }, { name: id });
      for (const { service, before } of changed) {
        const saved = await repo.save(service);
        audits.push({
          id: saved.id,
          before,
          after: this.serviceSnapshot(saved),
        });
      }
      return audits;
    });
    for (const { id, before, after } of done) {
      await this.domainAudit.record({
        entityType: DomainAuditEntityType.SERVICE,
        entityId: id,
        action: !before
          ? DomainAuditAction.CREATE
          : after
            ? DomainAuditAction.UPDATE
            : DomainAuditAction.DELETE,
        snapshot: {
          ...(before ? { before } : {}),
          ...(after ? { after } : {}),
        },
      } as Parameters<DomainAuditService['record']>[0]);
    }
    return {
      archived: done.filter((d) => dto.removeIds.includes(d.id) && d.after)
        .length,
      rateChange,
    };
  }

  /** Narxlar so'rovini tekshiradi va saqlanadigan qatorlarni tuzadi; hech narsa yozmaydi. */
  private async planPrices(
    repo: Repository<Service>,
    companyId: string,
    dto: UpdateServicePricesDto,
    lock: boolean,
  ) {
    const live = await repo.find({
      where: { companyId, archivedAt: IsNull() },
      order: { name: 'ASC' },
      ...(lock ? { lock: { mode: 'pessimistic_write' as const } } : {}),
    });
    const group = live.filter((s) => serviceGroupKey(s) === dto.key);
    const byId = new Map(group.map((s) => [s.id, s]));
    const ids = dto.cells.flatMap((c) => c.id ?? []);
    const asked = [...ids, ...dto.removeIds];
    if (
      !group.length ||
      new Set(asked).size !== asked.length ||
      asked.some((id) => !byId.has(id))
    ) {
      throw new ConflictException('Turlar o‘zgargan — sahifani yangilang');
    }
    const cells = dto.cells.map((c) => {
      const size = cleanItemName(c.sizeName);
      const type = cleanItemName(c.typeName);
      return { ...c, size, type, variantName: composeVariant(size, type) };
    });
    const itemName = serviceBaseItemName(group[0]);
    const keyOf = (variantName: string | null) =>
      serviceVariantKey({ name: itemName, itemName, variantName });
    const keys = [
      ...cells.map((c) => c.variantName),
      ...group.filter((s) => !asked.includes(s.id)).map((s) => s.variantName),
    ];
    if (keys.length > 1 && cells.some((c) => !c.variantName)) {
      throw new BadRequestException('O‘lchami yoki turini yozing');
    }
    const seen = new Set<string>();
    for (const variantName of keys) {
      const key = keyOf(variantName);
      if (seen.has(key)) {
        throw new ConflictException(`«${variantName ?? itemName}» ikki marta`);
      }
      seen.add(key);
    }

    const translate = variantPartTranslations([
      ...group,
      ...SERVICE_TEMPLATES.filter((t) => serviceGroupKey(t) === dto.key),
    ]);
    /** Ishchi haqi ko'proq turiga bog'liq (qalin og'irroq), keyin o'lchamiga. */
    const alike = (size: string | null, type: string | null) => {
      const same = (a: string | null, b: string | null) =>
        Boolean(a && b && workKey(a) === workKey(b));
      return (
        group.find((s) => same(type, s.typeName ?? s.variantName)) ??
        group.find((s) => same(size, s.sizeName ?? s.variantName)) ??
        group[0]
      );
    };
    const changed: { service: Service; before: object | null }[] = [];
    // Nusxa nomlar o'zgarishidan OLDIN: `group` dagi obyektlar pastda yangilanadi.
    const fresh = cells
      .filter((c) => !c.id)
      .map((c) => {
        const from = alike(c.size, c.type);
        const service = repo.create({
          companyId,
          itemName,
          itemKind: serviceItemKind(from),
          unitType: from.unitType,
          fulfillmentScope: from.fulfillmentScope,
          washerRate: c.washerRate?.toString() ?? from.washerRate,
          packagerRate: c.packagerRate?.toString() ?? from.packagerRate,
          onSiteWasherRate:
            c.onSiteWasherRate?.toString() ?? from.onSiteWasherRate,
          description: from.description,
          washLineId: from.washLineId,
          dryingMinutes:
            from.dryingMinutes ??
            (from.fulfillmentScope === ServiceFulfillmentScope.ON_SITE
              ? null
              : defaultDryingMinutesFor(serviceItemKind(from))),
          // Yangi xizmatga qo'shimchaning o'z `id` si kerak.
          addons: sanitizeServiceAddons(
            (from.addons ?? []).map((a) => ({ ...a, id: undefined })),
          ),
          translations: {
            ru: { ...from.translations?.ru, name: null },
            en: { ...from.translations?.en, name: null },
          },
          pricePerUnit: c.pricePerUnit.toString(),
          expressPricePerUnit: c.expressPricePerUnit?.toString() ?? null,
          onSitePricePerUnit: c.onSitePricePerUnit?.toString() ?? null,
        });
        setVariantParts(service, c.size, c.type, translate);
        service.name = autoServiceName({
          itemName,
          variantName: service.variantName,
        });
        normalizeAddons(service);
        normalizeOnSitePrice(service);
        normalizeExpressPrice(service);
        return service;
      });
    for (const c of cells) {
      const service = c.id ? byId.get(c.id) : undefined;
      if (!service) continue;
      const before = this.serviceSnapshot(service);
      const autoNamed = hasAutoServiceName(service);
      service.pricePerUnit = c.pricePerUnit.toString();
      if (c.expressPricePerUnit !== undefined) {
        service.expressPricePerUnit = c.expressPricePerUnit?.toString() ?? null;
      }
      if (c.onSitePricePerUnit !== undefined) {
        service.onSitePricePerUnit = c.onSitePricePerUnit?.toString() ?? null;
      }
      setVariantParts(service, c.size, c.type, translate);
      if (autoNamed) {
        service.name = autoServiceName({
          itemName: serviceBaseItemName(service),
          variantName: service.variantName,
        });
      }
      normalizeOnSitePrice(service);
      normalizeExpressPrice(service);
      changed.push({ service, before });
    }
    changed.push(...fresh.map((service) => ({ service, before: null })));

    const names = live
      .filter((s) => !asked.includes(s.id))
      .map((s) => s.name)
      .concat(changed.map(({ service }) => service.name));
    const twice = names.find((n, i) => names.indexOf(n) !== i);
    if (twice) throw new ConflictException(`«${twice}» nomli xizmat bor`);

    return { ids, changed };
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
      // Rahbar o'zgartirgani shablonning o'sha savoliga tushadi: matrasda
      // o'lcham, gilamda tur.
      const own = cleanItemName(item.variantName);
      const [size, type] =
        item.sizeName !== undefined || item.typeName !== undefined
          ? [cleanItemName(item.sizeName), cleanItemName(item.typeName)]
          : item.variantName === undefined || own === t.variantName
            ? [t.sizeName, t.typeName]
            : t.sizeName && !t.typeName
              ? [own, null]
              : [null, own];
      return { item, t, size, type, variantName: composeVariant(size, type) };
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
    for (const { item, t, size, type } of rows) {
      // Tarjima NOMIDAN: o'zgartirilgan nomga shablonniki to'g'ri kelmaydi.
      const named: Pick<Service, 'translations'> = {
        translations: t.translations,
      };
      setVariantParts(
        named,
        size,
        type,
        variantPartTranslations(
          SERVICE_TEMPLATES.filter((x) => x.category === t.category),
        ),
      );
      created.push(
        await this.create({
          // Nom yuborilmaydi: tizim tuzgani kategoriya va turiga ergashsin.
          itemName: t.itemName,
          sizeName: size,
          typeName: type,
          itemKind: t.itemKind,
          unitType: t.unitType,
          fulfillmentScope: item.scope ?? t.scope,
          description: t.description,
          translations: named.translations,
          pricePerUnit: item.pricePerUnit,
          onSitePricePerUnit: item.onSitePricePerUnit ?? null,
          expressPricePerUnit: item.expressPricePerUnit ?? null,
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
      return this.removeIn(manager, companyId, found);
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

  /** Ishlatilmagani o'chadi (`after: null`), ishlatilgani arxivga. */
  private async removeIn(
    manager: EntityManager,
    companyId: string,
    ids: string[],
  ) {
    const repo = manager.getRepository(Service);
    // Qulf: tekshiruv bilan o'chirish orasida shu turga buyum yozilmasin.
    const services = await repo.find({
      where: { id: In(ids), companyId, archivedAt: IsNull() },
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
          OR EXISTS (
            SELECT 1 FROM jsonb_array_elements(
              CASE WHEN jsonb_typeof(o.serviceAddons) = 'array' THEN o.serviceAddons ELSE '[]' END
            ) a
            WHERE a->>'serviceId' = :serviceId
              -- «Odatda» ishi hamma buyurtmaga oldindan yoziladi, kelishuv emas:
              -- sanalsa, ishlatilmagan tur ham hech qachon o'chmasdi.
              AND a->>'usual' IS DISTINCT FROM 'true'))`,
        { ref: JSON.stringify([{ serviceId: id }]), serviceId: id },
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

  /**
   * Donasiga narx faqat «Alohida qator» hisobida: «ichida» da ish narxi m²
   * narxiga qo'shiladi va dona narxi gilam bilan birga kattalashib ketardi.
   */
  private async assertPiecePricingAllowed(
    manager: EntityManager,
    companyId: string,
    addons: ServiceAddon[] | null,
  ): Promise<void> {
    if (!addons?.some(isPiecePriced)) return;
    const company = await manager.findOne(Company, {
      where: { id: companyId },
      select: ['id', 'addonPricing'],
    });
    if (isSeparateAddons(company?.addonPricing)) return;
    throw new BadRequestException(
      'Donasiga narx «Sozlamalar → Buyurtma va muddatlar» da «Alohida qator» tanlanganda ishlaydi',
    );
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
