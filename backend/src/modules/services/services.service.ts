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
  UpdateServiceDto,
} from './dto/service.dto';
import {
  SERVICE_TEMPLATES,
  isServiceItemKind,
  sanitizeServiceTranslations,
  serviceTemplate,
} from '../../common/settings/service-catalog';
import { sanitizeServiceAddons } from '../../common/utils/service-addons.util';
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
    const exists = await this.serviceRepo.findOne({
      where: { companyId, name: dto.name },
    });
    if (exists) {
      throw new ConflictException('Bu nomdagi xizmat mavjud');
    }

    const service = this.serviceRepo.create({
      companyId,
      name: dto.name,
      pricePerUnit: dto.pricePerUnit.toString(),
      unitType: dto.unitType,
      fulfillmentScope: dto.fulfillmentScope ?? ServiceFulfillmentScope.BOTH,
      onSitePricePerUnit: dto.onSitePricePerUnit?.toString() ?? null,
      expressPricePerUnit: dto.expressPricePerUnit?.toString() ?? null,
      washerRate: (dto.washerRate ?? 0).toString(),
      packagerRate: (dto.packagerRate ?? 0).toString(),
      onSiteWasherRate: (dto.onSiteWasherRate ?? 0).toString(),
      description: cleanDescription(dto.description),
      itemName: cleanItemName(dto.itemName),
      variantName: cleanItemName(dto.variantName),
      addons: sanitizeServiceAddons(dto.addons),
      itemKind: isServiceItemKind(dto.itemKind) ? dto.itemKind : null,
      translations: sanitizeServiceTranslations(dto.translations),
    });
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
    if (dto.pricePerUnit !== undefined) {
      fresh.pricePerUnit = dto.pricePerUnit.toString();
    }
    Object.assign(fresh, {
      name: dto.name ?? fresh.name,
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
   * Tayyor xizmatlar — korxonada SHU NOMLI xizmat bo'lsa ro'yxatda yo'q.
   * Narx va tarif shablonda ATAYLAB yo'q (faqat korxonaniki).
   */
  async templates() {
    const companyId = this.tenantService.requireCompanyId();
    const rows = await this.serviceRepo.find({
      where: { companyId },
      select: ['id', 'name'],
    });
    const taken = new Set(rows.map((r) => r.name.trim().toLowerCase()));
    return SERVICE_TEMPLATES.filter((t) => !taken.has(t.name.toLowerCase()));
  }

  /** Shablondan bir nechta xizmat — har biri oddiy `create` yo'lidan (audit o'sha). */
  async createFromTemplates(dto: CreateFromTemplatesDto) {
    const created: Service[] = [];
    for (const item of dto.items) {
      const t = serviceTemplate(item.key);
      if (!t) throw new BadRequestException('Noma’lum shablon');
      created.push(
        await this.create({
          name: t.name,
          itemName: t.itemName,
          itemKind: t.itemKind,
          unitType: t.unitType,
          fulfillmentScope: t.scope,
          description: t.description,
          translations: t.translations as Record<string, unknown>,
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
