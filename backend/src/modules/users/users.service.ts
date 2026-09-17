import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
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
import { SecurityAuditService } from '../../common/services/security-audit.service';
import { SecurityAuditEvent, UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import type { ClientRequestMeta } from '../../common/utils/request-meta.util';
import { User } from '../../entities/user.entity';
import { Company } from '../../entities/company.entity';
import {
  CompensationPlan,
  WageType,
} from '../../entities/compensation-plan.entity';
import { CreateUserDto, UpdateUserDto } from './dto/user.dto';
import { isUserOnline } from '../../common/utils/user-presence.util';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    @InjectRepository(CompensationPlan)
    private readonly planRepo: Repository<CompensationPlan>,
    private readonly tenantService: TenantService,
    private readonly authService: AuthService,
    private readonly securityAudit: SecurityAuditService,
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
        'user.telegramChatId',
        'user.telegramUsername',
        'user.telephonyExtension',
        'user.lastSeenAt',
        'user.createdAt',
      ])
      .where('user.companyId = :companyId', { companyId })
      // Platforma hisobi (agar shu korxonada bo'lsa) xodimlar ro'yxatiga
      // kirmaydi — u korxonaning xodimi emas.
      .andWhere('user.role != :platformRole', {
        platformRole: UserRole.SUPER_ADMIN,
      });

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

    return qb.getManyAndCount().then(([data, total]) =>
      buildPaginatedResult(
        data.map((user) => this.withPresence(user)),
        total,
        page,
        limit,
      ),
    );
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
        'telephonyExtension',
        'telegramChatId',
        'telegramUsername',
        'lastSeenAt',
        'createdAt',
      ],
    });
    if (!user) {
      throw new NotFoundException('Xodim topilmadi');
    }
    return this.withPresence(user);
  }

  /** Oxirgi faollik oynasi ichida bo‘lsa onlayn (SSE zombie emas). */
  private withPresence(user: User) {
    return {
      ...user,
      isOnline: isUserOnline(user.lastSeenAt),
    };
  }

  /**
   * Korxona ichida faqat korxona rollari beriladi.
   *
   * DTO ham buni tekshiradi, lekin qoida bitta joyda qolib ketmasin: rol
   * bilan ishlaydigan har qanday yangi yo'l (import, seed, boshqa servis)
   * shu tekshiruvdan o'tsin. `super_admin` — platforma roli: uni korxona
   * rahbari bera olsa, o'ziga platforma huquqini ochib olardi.
   */
  private assertCompanyRole(role: UserRole): void {
    if (role === UserRole.SUPER_ADMIN) {
      throw new ForbiddenException(
        "Bu rolni korxona ichida tayinlab bo'lmaydi",
      );
    }
  }

  async create(dto: CreateUserDto, actor: AuthUser, meta: ClientRequestMeta) {
    const companyId = this.tenantService.requireCompanyId();
    this.assertCompanyRole(dto.role);
    const exists = await this.userRepo.findOne({
      where: { phone: dto.phone },
    });
    if (exists) {
      throw new ConflictException(
        "Bu telefon raqam boshqa foydalanuvchida ro'yxatdan o'tgan",
      );
    }

    const passwordHash = await this.authService.hashPassword(dto.password);
    // Oylik yaratishda so'ralmaydi — keyin xodim sahifasidan tayinlanadi.
    const user = this.userRepo.create({
      ...dto,
      companyId,
      passwordHash,
      monthlySalary: '0.00',
    });
    const saved = await this.userRepo.save(user);
    await this.syncPlanBase(saved.companyId, saved.id, saved.monthlySalary);

    await this.securityAudit.record({
      event: SecurityAuditEvent.USER_CREATED,
      success: true,
      companyId,
      actorId: actor.userId,
      actorRole: actor.role,
      targetUserId: saved.id,
      phoneAttempt: saved.phone,
      meta,
      metadata: {
        fullName: saved.fullName,
        role: saved.role,
        phone: saved.phone,
      },
    });

    const { passwordHash: _, ...result } = saved;
    return result;
  }

  async update(
    id: string,
    dto: UpdateUserDto,
    actor: AuthUser,
    meta: ClientRequestMeta,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    if (dto.role !== undefined) this.assertCompanyRole(dto.role);
    const user = await this.userRepo.findOne({ where: { id, companyId } });
    if (!user) {
      throw new NotFoundException('Xodim topilmadi');
    }
    // Platforma hisobiga korxona ichidan tegib bo'lmaydi.
    this.assertCompanyRole(user.role);

    const before = {
      fullName: user.fullName,
      phone: user.phone,
      role: user.role,
      isActive: user.isActive,
    };

    let passwordReset = false;
    if (dto.password) {
      user.passwordHash = await this.authService.hashPassword(dto.password);
      passwordReset = true;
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

    // Ichki raqam faqat IP telefoniya yoqilganda sozlanadi — o'chirilgan
    // korxonada maydonni qabul qilish soxta sozlama qoldirardi.
    if (dto.telephonyExtension !== undefined) {
      const company = await this.companyRepo.findOne({
        where: { id: companyId },
        select: ['id', 'telephonyEnabled'],
      });
      if (!company?.telephonyEnabled) {
        throw new BadRequestException(
          'IP telefoniya o‘chirilgan — ichki raqamni sozlash mumkin emas',
        );
      }
    }

    // Ichki raqam korxona ichida yagona bo'lishi shart — aks holda kiruvchi
    // qo'ng'iroq qaysi xodimga tegishli ekani noaniq bo'lib qoladi.
    const extension = dto.telephonyExtension?.trim();
    if (extension && extension !== user.telephonyExtension) {
      const extensionTaken = await this.userRepo.findOne({
        where: { companyId, telephonyExtension: extension },
        select: ['id', 'fullName'],
      });
      if (extensionTaken) {
        throw new ConflictException(
          `Bu ichki raqam allaqachon band: ${extensionTaken.fullName}`,
        );
      }
    }

    const { monthlySalary, telephonyExtension: _ext, ...rest } = dto;
    Object.assign(user, rest);
    if (dto.telephonyExtension !== undefined) {
      user.telephonyExtension = extension || null;
    }
    if (monthlySalary != null) user.monthlySalary = monthlySalary.toFixed(2);
    const saved = await this.userRepo.save(user);
    if (monthlySalary != null) {
      await this.syncPlanBase(companyId, saved.id, saved.monthlySalary);
    }

    const changes: Record<string, { from: unknown; to: unknown }> = {};
    if (before.fullName !== saved.fullName) {
      changes.fullName = { from: before.fullName, to: saved.fullName };
    }
    if (before.phone !== saved.phone) {
      changes.phone = { from: before.phone, to: saved.phone };
    }
    if (before.role !== saved.role) {
      changes.role = { from: before.role, to: saved.role };
    }
    if (before.isActive !== saved.isActive) {
      changes.isActive = { from: before.isActive, to: saved.isActive };
    }

    if (passwordReset) {
      await this.securityAudit.record({
        event: SecurityAuditEvent.USER_PASSWORD_RESET,
        success: true,
        companyId,
        actorId: actor.userId,
        actorRole: actor.role,
        targetUserId: saved.id,
        phoneAttempt: saved.phone,
        meta,
      });
    }

    if (Object.keys(changes).length > 0) {
      await this.securityAudit.record({
        event: SecurityAuditEvent.USER_UPDATED,
        success: true,
        companyId,
        actorId: actor.userId,
        actorRole: actor.role,
        targetUserId: saved.id,
        phoneAttempt: saved.phone,
        meta,
        metadata: { changes },
      });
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

  async remove(
    id: string,
    currentUserId: string,
    actor: AuthUser,
    meta: ClientRequestMeta,
  ) {
    if (id === currentUserId) {
      throw new BadRequestException("O'zingizni o'chirib bo'lmaydi");
    }
    const companyId = this.tenantService.requireCompanyId();
    const user = await this.userRepo.findOne({ where: { id, companyId } });
    if (!user) {
      throw new NotFoundException('Xodim topilmadi');
    }

    const snapshot = {
      fullName: user.fullName,
      phone: user.phone,
      role: user.role,
    };

    await this.userRepo.remove(user);

    await this.securityAudit.record({
      event: SecurityAuditEvent.USER_DELETED,
      success: true,
      companyId,
      actorId: actor.userId,
      actorRole: actor.role,
      phoneAttempt: snapshot.phone,
      meta,
      metadata: snapshot,
    });

    return { success: true };
  }
}
