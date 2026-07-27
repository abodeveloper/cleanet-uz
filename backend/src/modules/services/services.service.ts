import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TenantService } from '../../common/services/tenant.service';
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
  ) {}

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

    applyListSort(
      qb,
      query.sortBy,
      query.sortOrder,
      {
        name: 'service.name',
        pricePerUnit: 'CAST(service.pricePerUnit AS DECIMAL)',
        unitType: 'service.unitType',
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
      washerRate: (dto.washerRate ?? 0).toString(),
      packagerRate: (dto.packagerRate ?? 0).toString(),
    });
    return this.serviceRepo.save(service);
  }

  async update(id: string, dto: UpdateServiceDto) {
    const service = await this.findOne(id);
    if (dto.pricePerUnit !== undefined) {
      service.pricePerUnit = dto.pricePerUnit.toString();
    }
    if (dto.washerRate !== undefined) {
      service.washerRate = dto.washerRate.toString();
    }
    if (dto.packagerRate !== undefined) {
      service.packagerRate = dto.packagerRate.toString();
    }
    Object.assign(service, {
      name: dto.name ?? service.name,
      unitType: dto.unitType ?? service.unitType,
      isActive: dto.isActive ?? service.isActive,
    });
    return this.serviceRepo.save(service);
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
    await this.serviceRepo.remove(service);
    return { success: true };
  }
}
