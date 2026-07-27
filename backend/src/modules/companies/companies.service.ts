import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { SubscriptionStatus, UserRole } from '../../common/enums';
import {
  buildPaginatedResult,
  resolvePagination,
} from '../../common/dto/pagination.dto';
import { TenantService } from '../../common/services/tenant.service';
import { syncCompanyActiveFlag } from '../../common/utils/company-access.util';
import { resolveDateRange } from '../../common/utils/date-range.util';
import { deleteLocalUpload } from '../../common/utils/upload-files.util';
import { applyIlikeSearch } from '../../common/utils/list-search.util';
import { applyListSort } from '../../common/utils/list-sort.util';
import { Company } from '../../entities/company.entity';
import { User } from '../../entities/user.entity';
import { AuthService } from '../auth/auth.service';
import { CreateCompanyDto, UpdateCompanyDto } from './dto/company.dto';
import { UpdateCompanyProfileDto } from './dto/company-profile.dto';
import { CompaniesListQueryDto } from './dto/companies-list-query.dto';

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
  constructor(
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly authService: AuthService,
    private readonly tenantService: TenantService,
  ) {}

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
    return this.findOne(companyId);
  }

  async getBranding() {
    const companyId = this.tenantService.requireCompanyId();
    const company = await this.findOne(companyId);
    return {
      name: company.name,
      logoUrl: company.logoUrl,
      // Kechib yuborish sozlamalari — barcha rollarga (haydovchi/operator UI uchun)
      waiverMaxAmount: company.waiverMaxAmount,
      waiverCommentThreshold: company.waiverCommentThreshold,
    };
  }

  async updateMyCompany(dto: UpdateCompanyProfileDto) {
    const companyId = this.tenantService.requireCompanyId();
    const company = await this.findOne(companyId);

    if (dto.name !== undefined) {
      company.name = dto.name;
    }

    if (dto.phone !== undefined) {
      company.phone = dto.phone || null;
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

    // Izohsiz kechish chegarasi maksimal summadan oshmasligi kerak
    if (
      Number(company.waiverCommentThreshold) > Number(company.waiverMaxAmount)
    ) {
      throw new BadRequestException(
        'Izohsiz kechish chegarasi maksimal summadan oshmasligi kerak',
      );
    }

    return this.companyRepo.save(company);
  }

  async updateMyLogo(logoUrl: string) {
    const companyId = this.tenantService.requireCompanyId();
    const company = await this.findOne(companyId);

    if (company.logoUrl && company.logoUrl !== logoUrl) {
      deleteLocalUpload(company.logoUrl);
    }

    company.logoUrl = logoUrl;
    return this.companyRepo.save(company);
  }

  async removeMyLogo() {
    const companyId = this.tenantService.requireCompanyId();
    const company = await this.findOne(companyId);

    deleteLocalUpload(company.logoUrl);
    company.logoUrl = null;
    return this.companyRepo.save(company);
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
