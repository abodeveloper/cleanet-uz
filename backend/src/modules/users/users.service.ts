import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuthService } from '../auth/auth.service';
import {
  buildPaginatedResult,
  resolvePagination,
} from '../../common/dto/pagination.dto';
import { applyIlikeSearch } from '../../common/utils/list-search.util';
import { applyListSort } from '../../common/utils/list-sort.util';
import { resolveDateRange } from '../../common/utils/date-range.util';
import { UsersListQueryDto } from './dto/users-list-query.dto';
import { TenantService } from '../../common/services/tenant.service';
import { User } from '../../entities/user.entity';
import {
  CompensationPlan,
  WageType,
} from '../../entities/compensation-plan.entity';
import { CreateUserDto, UpdateUserDto } from './dto/user.dto';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(CompensationPlan)
    private readonly planRepo: Repository<CompensationPlan>,
    private readonly tenantService: TenantService,
    private readonly authService: AuthService,
  ) {}

  findAll(query: UsersListQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const { page, limit, skip } = resolvePagination(query);

    const qb = this.userRepo
      .createQueryBuilder('user')
      .select([
        'user.id',
        'user.fullName',
        'user.phone',
        'user.role',
        'user.isActive',
        'user.avatarUrl',
        'user.monthlySalary',
        'user.createdAt',
      ])
      .where('user.companyId = :companyId', { companyId });

    if (query.role) {
      qb.andWhere('user.role = :role', { role: query.role });
    }

    if (query.isActive === 'true') {
      qb.andWhere('user.isActive = true');
    } else if (query.isActive === 'false') {
      qb.andWhere('user.isActive = false');
    }

    const dateRange = resolveDateRange(query);
    if (dateRange) {
      qb.andWhere('user.createdAt BETWEEN :dateFrom AND :dateTo', {
        dateFrom: dateRange.from,
        dateTo: dateRange.to,
      });
    }

    applyIlikeSearch(qb, query.search, ['user.fullName', 'user.phone']);

    applyListSort(
      qb,
      query.sortBy,
      query.sortOrder,
      {
        fullName: 'user.fullName',
        phone: 'user.phone',
        role: 'user.role',
        isActive: 'user.isActive',
        createdAt: 'user.createdAt',
      },
      { column: 'user.createdAt', direction: 'DESC' },
    );

    qb.skip(skip).take(limit);

    return qb
      .getManyAndCount()
      .then(([data, total]) => buildPaginatedResult(data, total, page, limit));
  }

  async findOne(id: string) {
    const companyId = this.tenantService.requireCompanyId();
    const user = await this.userRepo.findOne({
      where: { id, companyId },
      select: [
        'id',
        'fullName',
        'phone',
        'role',
        'isActive',
        'avatarUrl',
        'monthlySalary',
        'createdAt',
      ],
    });
    if (!user) {
      throw new NotFoundException('Xodim topilmadi');
    }
    return user;
  }

  async create(dto: CreateUserDto) {
    const companyId = this.tenantService.requireCompanyId();
    const exists = await this.userRepo.findOne({
      where: { phone: dto.phone },
    });
    if (exists) {
      throw new ConflictException(
        "Bu telefon raqam boshqa foydalanuvchida ro'yxatdan o'tgan",
      );
    }

    const passwordHash = await this.authService.hashPassword(dto.password);
    const { monthlySalary, ...rest } = dto;
    const user = this.userRepo.create({
      ...rest,
      companyId,
      passwordHash,
      ...(monthlySalary != null
        ? { monthlySalary: monthlySalary.toFixed(2) }
        : {}),
    });
    const saved = await this.userRepo.save(user);
    await this.syncPlanBase(saved.companyId, saved.id, saved.monthlySalary);
    const { passwordHash: _, ...result } = saved;
    return result;
  }

  async update(id: string, dto: UpdateUserDto) {
    const companyId = this.tenantService.requireCompanyId();
    const user = await this.userRepo.findOne({ where: { id, companyId } });
    if (!user) {
      throw new NotFoundException('Xodim topilmadi');
    }

    if (dto.password) {
      user.passwordHash = await this.authService.hashPassword(dto.password);
      delete dto.password;
    }

    if (dto.phone && dto.phone !== user.phone) {
      const phoneTaken = await this.userRepo.findOne({
        where: { phone: dto.phone },
      });
      if (phoneTaken) {
        throw new ConflictException(
          "Bu telefon raqam boshqa foydalanuvchida ro'yxatdan o'tgan",
        );
      }
    }

    const { monthlySalary, ...rest } = dto;
    Object.assign(user, rest);
    if (monthlySalary != null) user.monthlySalary = monthlySalary.toFixed(2);
    const saved = await this.userRepo.save(user);
    if (monthlySalary != null) {
      await this.syncPlanBase(companyId, saved.id, saved.monthlySalary);
    }
    const { passwordHash: _, ...result } = saved;
    return result;
  }

  /** Oklad o'zgarsa kompensatsiya rejasidagi baza ham yangilanadi. */
  private async syncPlanBase(
    companyId: string,
    workerId: string,
    baseMonthly: string,
  ) {
    let plan = await this.planRepo.findOne({ where: { companyId, workerId } });
    if (!plan) {
      plan = this.planRepo.create({
        companyId,
        workerId,
        wageType: WageType.MONTHLY,
        baseMonthly,
        inheritRates: true,
      });
    } else {
      plan.baseMonthly = baseMonthly;
    }
    await this.planRepo.save(plan);
  }

  async remove(id: string, currentUserId: string) {
    if (id === currentUserId) {
      throw new BadRequestException("O'zingizni o'chirib bo'lmaydi");
    }
    const companyId = this.tenantService.requireCompanyId();
    const user = await this.userRepo.findOne({ where: { id, companyId } });
    if (!user) {
      throw new NotFoundException('Xodim topilmadi');
    }
    await this.userRepo.remove(user);
    return { success: true };
  }
}
