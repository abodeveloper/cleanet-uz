import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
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
import { hasWorkRates } from '../../common/settings/role-pay';
import { PayrollService } from '../payroll/payroll.service';

/** Jadval / karta uchun maosh turi (dialogdagi 3 ChoiceCard). */
export type UserPayStructure = 'work_only' | 'base_only' | 'base_and_work';

function resolvePayStructure(
  plan: Pick<CompensationPlan, 'wageType' | 'workRatesEnabled'> | null | undefined,
): UserPayStructure | null {
  if (!plan) return null;
  if (plan.wageType === WageType.NONE) return 'work_only';
  if (plan.workRatesEnabled === false) return 'base_only';
  return 'base_and_work';
}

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
    private readonly payrollService: PayrollService,
  ) {}

  async findAll(query: UsersListQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const { page, limit, skip } = resolvePagination(query);

    const qb = this.userRepo
      .createQueryBuilder('user')
      .leftJoin(
        CompensationPlan,
        'plan',
        'plan.worker_id = user.id AND plan.company_id = :companyId',
        { companyId },
      )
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

    if (query.payStructure === 'unset') {
      qb.andWhere('plan.id IS NULL');
    } else if (query.payStructure === 'work_only') {
      qb.andWhere('plan.wage_type = :wageNone', { wageNone: WageType.NONE });
    } else if (query.payStructure === 'base_only') {
      qb
        .andWhere('plan.wage_type IN (:...baseWages)', {
          baseWages: [WageType.MONTHLY, WageType.DAILY],
        })
        .andWhere('plan.work_rates_enabled = false');
    } else if (query.payStructure === 'base_and_work') {
      qb
        .andWhere('plan.wage_type IN (:...baseWages)', {
          baseWages: [WageType.MONTHLY, WageType.DAILY],
        })
        .andWhere('plan.work_rates_enabled = true');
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

    const [data, total] = await qb.getManyAndCount();
    const workerIds = data.map((u) => u.id);
    const plans =
      workerIds.length === 0
        ? []
        : await this.planRepo.find({
            where: { companyId, workerId: In(workerIds) },
            select: ['workerId', 'wageType', 'workRatesEnabled'],
          });
    const planByWorker = new Map(plans.map((p) => [p.workerId, p]));

    return buildPaginatedResult(
      data.map((user) => ({
        ...this.withPresence(user),
        payStructure: resolvePayStructure(planByWorker.get(user.id)),
      })),
      total,
      page,
      limit,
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

    // ROL o'zgarishi ish tariflarini O'CHIRIB yuborishi mumkin
    // (yuvuvchi → kassir): `resolveRates` yangi rolda
    // `workRatesEnabled: false` qaytaradi va TO'LANMAGAN o'zgaruvchi haq
    // jonli qoldiqdan jimgina tushib ketardi. Reja oynasida bu himoya
    // bor edi (`settleUnpaidWorkPay`), rol o'zgarishida esa yo'q edi.
    //
    // Settle xodimning ESKI roli bazada turgan paytda chaqirilishi shart,
    // shuning uchun saqlashdan OLDIN.
    if (
      dto.role !== undefined &&
      dto.role !== user.role &&
      hasWorkRates(user.role) &&
      !hasWorkRates(dto.role)
    ) {
      await this.payrollService.settleUnpaidWorkPay(user.id, actor.userId);
    }

    const { telephonyExtension: _ext, ...rest } = dto;
    Object.assign(user, rest);
    if (dto.telephonyExtension !== undefined) {
      user.telephonyExtension = extension || null;
    }
    // Ish davri — VAQT o'qida. `is_active` faqat «kira oladimi» deydi,
    // ish haqi esa sana talab qiladi: asosiy maosh shu kungacha
    // hisoblanadi. Busiz ketgan xodim har oy muhrlanganda to'liq oklad
    // olar, jonli qoldiqda esa nofaol qilingan zahoti o'sha oyning
    // ishlangan kunlari ham yo'qolardi.
    if (before.isActive !== user.isActive) {
      user.terminatedAt = user.isActive ? null : new Date();
    }
    const saved = await this.userRepo.save(user);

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

  /**
   * Yangi xodimga BO'SH kompensatsiya rejasi yaratadi (faqat `create`).
   *
   * Oklad SUMMASI bu yerdan O'ZGARTIRILMAYDI va bu ataylab: u yerda
   * tarif tarixi (`compensation_base_rates`) yozilmas, domain auditga
   * tushmas va to'lanmagan ish haqi saqlanmas edi. Oqibati ikki xil va
   * ikkalasi ham jimgina bo'lardi — tarixi bor xodimda o'zgarish umuman
   * ISHLAMASDI (hisob eski timeline qiymatini olardi), tarixi yo'q
   * xodimda esa butun ochiq oynaga RETROAKTIV tushardi.
   *
   * Oklad yagona yo'ldan o'zgaradi: `PATCH /payroll/plans/:workerId`
   * (`PayrollService.updateCompensationPlan`).
   */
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

    await this.assertUserRemovable(id, companyId);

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

  /**
   * Ish tarixi (buyurtma, yuvish, to'lov, ish haqi…) bo'lgan xodimni
   * o'chirish taqiqlanadi — izlar yo'qolmasin. Kirishni to'xtatish uchun
   * bloklash ishlatiladi. Faqat xato yaratilgan / hech narsa qilmagan
   * yozuvni tozalash mumkin.
   */
  private async assertUserRemovable(userId: string, companyId: string) {
    const rows: Array<{ busy: boolean }> = await this.userRepo.manager.query(
      `
      SELECT (
        EXISTS (
          SELECT 1 FROM orders
          WHERE company_id = $1 AND (
            operator_id = $2
            OR driver_id = $2
            OR delivery_driver_id = $2
            OR on_site_washer_id = $2
          )
        )
        OR EXISTS (
          SELECT 1 FROM order_items oi
          INNER JOIN orders o ON o.id = oi.order_id
          WHERE o.company_id = $1 AND (
            oi.worker_id = $2 OR oi.packager_id = $2
          )
        )
        OR EXISTS (
          SELECT 1 FROM order_item_washers
          WHERE company_id = $1 AND worker_id = $2
        )
        OR EXISTS (
          SELECT 1 FROM order_item_packagers
          WHERE company_id = $1 AND worker_id = $2
        )
        OR EXISTS (
          SELECT 1 FROM order_item_work_logs
          WHERE company_id = $1 AND worker_id = $2
        )
        OR EXISTS (
          SELECT 1 FROM order_activity_logs
          WHERE company_id = $1 AND performed_by_id = $2
        )
        OR EXISTS (
          SELECT 1 FROM payroll_entries
          WHERE company_id = $1 AND worker_id = $2
        )
        OR EXISTS (
          SELECT 1 FROM payroll_adjustments
          WHERE company_id = $1 AND worker_id = $2
        )
        OR EXISTS (
          SELECT 1 FROM employee_payments
          WHERE company_id = $1 AND worker_id = $2
        )
        OR EXISTS (
          SELECT 1 FROM staff_liabilities
          WHERE company_id = $1 AND worker_id = $2
        )
        OR EXISTS (
          SELECT 1 FROM payments
          WHERE company_id = $1 AND (
            collected_by_id = $2 OR confirmed_by_id = $2
          )
        )
        OR EXISTS (
          SELECT 1 FROM expenses
          WHERE company_id = $1 AND payer_id = $2
        )
      ) AS busy
      `,
      [companyId, userId],
    );

    if (rows[0]?.busy) {
      throw new BadRequestException(
        "Ish tarixi bor xodimni o'chirib bo'lmaydi — o'rniga bloklang",
      );
    }
  }
}
