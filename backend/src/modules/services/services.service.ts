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
import { CreateServiceDto, UpdateServiceDto } from './dto/service.dto';

@Injectable()
export class ServicesService {
  constructor(
    @InjectRepository(Service)
    private readonly serviceRepo: Repository<Service>,
    private readonly tenantService: TenantService,
    private readonly domainAudit: DomainAuditService,
  ) {}

  private serviceSnapshot(service: Service): Record<string, unknown> {
    return {
      name: service.name,
      pricePerUnit: service.pricePerUnit,
      unitType: service.unitType,
      fulfillmentScope: service.fulfillmentScope,
      washerRate: service.washerRate,
      packagerRate: service.packagerRate,
      onSiteWasherRate: service.onSiteWasherRate,
      isActive: service.isActive,
    };
  }

  findAll(query: ServicesListQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const { page, limit, skip } = resolvePagination(query);

    const qb = this.serviceRepo
      .createQueryBuilder('service')
      .where('service.companyId = :companyId', { companyId });

    applyIlikeSearch(qb, query.search, ['service.name']);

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
      washerRate: (dto.washerRate ?? 0).toString(),
      packagerRate: (dto.packagerRate ?? 0).toString(),
      onSiteWasherRate: (dto.onSiteWasherRate ?? 0).toString(),
    });
    const saved = await this.serviceRepo.save(service);
    await this.domainAudit.record({
      entityType: DomainAuditEntityType.SERVICE,
      entityId: saved.id,
      action: DomainAuditAction.CREATE,
      snapshot: { after: this.serviceSnapshot(saved) },
    });
    return saved;
  }

  async update(id: string, dto: UpdateServiceDto) {
    const service = await this.findOne(id);
    const before = this.serviceSnapshot(service);
    if (dto.pricePerUnit !== undefined) {
      service.pricePerUnit = dto.pricePerUnit.toString();
    }
    if (dto.washerRate !== undefined) {
      service.washerRate = dto.washerRate.toString();
    }
    if (dto.packagerRate !== undefined) {
      service.packagerRate = dto.packagerRate.toString();
    }
    if (dto.onSiteWasherRate !== undefined) {
      service.onSiteWasherRate = dto.onSiteWasherRate.toString();
    }
    Object.assign(service, {
      name: dto.name ?? service.name,
      unitType: dto.unitType ?? service.unitType,
      fulfillmentScope: dto.fulfillmentScope ?? service.fulfillmentScope,
      isActive: dto.isActive ?? service.isActive,
    });
    const saved = await this.serviceRepo.save(service);
    await this.domainAudit.record({
      entityType: DomainAuditEntityType.SERVICE,
      entityId: saved.id,
      action: DomainAuditAction.UPDATE,
      snapshot: { before, after: this.serviceSnapshot(saved) },
    });
    return saved;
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
