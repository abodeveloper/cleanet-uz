import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { FACE_MODEL_VERSION } from '../face-auth/face-rules';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { AuthService } from '../auth/auth.service';
import { SessionsService } from '../auth/sessions.service';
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
import {
  SecurityAuditEvent,
  SessionRevokeReason,
  UserRole,
} from '../../common/enums';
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
import {
  convertBaseWage,
  hasWorkRates,
  initialWageType,
} from '../../common/settings/role-pay';
import { PayrollService } from '../payroll/payroll.service';
import { EmploymentService } from './employment.service';
import { EmploymentPeriod } from '../../entities/employment-period.entity';
import { leftOnOf, toDayKey } from '../payroll/employment';
import {
  isAttendanceTracked,
  isLocationBound,
  resolveAttendanceRules,
} from '../../common/settings/attendance-rules';
import {
  isPayPlanConfigured,
  requiresPayPlan,
} from '../../common/settings/company-readiness';

/** Jadval / karta uchun maosh turi (dialogdagi 3 ChoiceCard). */
export type UserPayStructure = 'work_only' | 'base_only' | 'base_and_work';

function resolvePayStructure(
  plan:
    | Pick<CompensationPlan, 'wageType' | 'workRatesEnabled' | 'configuredAt'>
    | null
    | undefined,
): UserPayStructure | null {
  // Xodim yaratilganda yozilgan nol stavkali qator — rahbar hali
  // belgilamagan (`company-readiness.ts`), «Belgilanmagan» bo'lib ko'rinadi.
  if (!isPayPlanConfigured(plan)) return null;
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
    @InjectRepository(EmploymentPeriod)
    private readonly periodRepo: Repository<EmploymentPeriod>,
    private readonly tenantService: TenantService,
    private readonly authService: AuthService,
    private readonly securityAudit: SecurityAuditService,
    private readonly payrollService: PayrollService,
    private readonly employment: EmploymentService,
    private readonly sessions: SessionsService,
  ) {}

  /**
   * Ro'yxat DOIRASI — qidiruv, hisob holati, to'lov shakli va sana. Rol
   * bu yerda YO'Q: rol chiplari sonlari (`roleCounts`) ham shu doiradan
   * olinadi, ya'ni «Haydovchi (3)» bosilgandan keyingi ro'yxat bilan mos.
   */
  private scopedListQuery(companyId: string, query: UsersListQueryDto) {
    const qb = this.userRepo
      .createQueryBuilder('user')
      .leftJoin(
        CompensationPlan,
        'plan',
        'plan.worker_id = user.id AND plan.company_id = :companyId',
        { companyId },
      )
      .where('user.companyId = :companyId', { companyId })
      // Platforma hisobi (agar shu korxonada bo'lsa) xodimlar ro'yxatiga
      // kirmaydi — u korxonaning xodimi emas.
      .andWhere('user.role != :platformRole', {
        platformRole: UserRole.SUPER_ADMIN,
      });

    if (query.isActive === 'true') {
      qb.andWhere('user.isActive = true');
    } else if (query.isActive === 'false') {
      qb.andWhere('user.isActive = false');
    } else if (query.isActive === 'no_face') {
      qb.andWhere('user.isActive = true').andWhere(
        `NOT EXISTS (SELECT 1 FROM user_face_profiles f
                      WHERE f.user_id = user.id AND f.model_version = :faceVersion)`,
        { faceVersion: FACE_MODEL_VERSION },
      );
    }

    // «Belgilangan» — rahbar saqlagan reja (`configured_at`), qator borligi
    // emas: xodim yaratilganda nol stavkali qator o'zi yoziladi.
    if (query.payStructure === 'unset') {
      qb.andWhere('(plan.id IS NULL OR plan.configured_at IS NULL)');
    } else if (query.payStructure) {
      qb.andWhere('plan.configured_at IS NOT NULL');
    }
    if (query.payStructure === 'work_only') {
      qb.andWhere('plan.wage_type = :wageNone', { wageNone: WageType.NONE });
    } else if (query.payStructure === 'base_only') {
      qb.andWhere('plan.wage_type IN (:...baseWages)', {
        baseWages: [WageType.MONTHLY, WageType.DAILY, WageType.DAILY_FIXED],
      }).andWhere('plan.work_rates_enabled = false');
    } else if (query.payStructure === 'base_and_work') {
      qb.andWhere('plan.wage_type IN (:...baseWages)', {
        baseWages: [WageType.MONTHLY, WageType.DAILY, WageType.DAILY_FIXED],
      }).andWhere('plan.work_rates_enabled = true');
    }

    const dateRange = resolveDateRange(query);
    if (dateRange) {
      qb.andWhere('user.createdAt BETWEEN :dateFrom AND :dateTo', {
        dateFrom: dateRange.from,
        dateTo: dateRange.to,
      });
    }

    applyIlikeSearch(qb, query.search, ['user.fullName', 'user.phone']);

    return qb;
  }

  /** Rol chiplari uchun sonlar — ro'yxat bilan BIR doira, rolsiz. */
  async roleCounts(query: UsersListQueryDto): Promise<Record<string, number>> {
    const companyId = this.tenantService.requireCompanyId();
    const rows: { role: string; count: string }[] = await this.scopedListQuery(
      companyId,
      query,
    )
      .select('user.role', 'role')
      .addSelect('COUNT(DISTINCT user.id)', 'count')
      .groupBy('user.role')
      .getRawMany();
    return Object.fromEntries(rows.map((r) => [r.role, Number(r.count)]));
  }

  async findAll(query: UsersListQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const { page, limit, skip } = resolvePagination(query);

    const qb = this.scopedListQuery(companyId, query)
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
        'user.firstLoginAt',
        'user.createdAt',
        'user.attendanceSchedule',
      ]);

    if (query.role === 'workshop') {
      qb.andWhere('user.role IN (:...workshopRoles)', {
        workshopRoles: [UserRole.WASHER, UserRole.PACKAGER],
      });
    } else if (query.role) {
      qb.andWhere('user.role = :role', { role: query.role });
    }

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
            select: [
              'workerId',
              'wageType',
              'workRatesEnabled',
              'configuredAt',
            ],
          });
    const planByWorker = new Map(plans.map((p) => [p.workerId, p]));
    // «Ishdan ketgan» — bloklanganidan ALOHIDA belgi: ochiq davri yo'q
    // xodimning oxirgi ish kuni. Davri umuman yo'q xodim ishlayapti deb
    // o'qiladi (hisob-kitobdagi zaxira bilan bir xil).
    const periods =
      workerIds.length === 0
        ? []
        : await this.periodRepo.find({
            where: { companyId, workerId: In(workerIds) },
            select: ['workerId', 'startedOn', 'endedOn'],
          });
    const leftOnByWorker = new Map<string, string | null>();
    for (const id of workerIds) {
      leftOnByWorker.set(
        id,
        leftOnOf(
          periods
            .filter((p) => p.workerId === id)
            .map((p) => ({
              startedOn: toDayKey(p.startedOn),
              endedOn: p.endedOn ? toDayKey(p.endedOn) : null,
            })),
        ),
      );
    }

    // «Yuz orqali kirish» yoqilgan korxonada yuzi yo'q xodim KIRA OLMAYDI —
    // bu hisob holati («bloklangan» bilan bir daraja), ro'yxatda ko'rinsin.
    // Sozlama o'chiq bo'lsa maydon yuborilmaydi: yuz u yerda kirishga ta'sir
    // qilmaydi (davomat uchun kerakligi «Davomat» da ko'rinadi).
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
      select: ['id', 'faceLoginRequired', 'attendanceEnabled', 'attendanceRules'],
    });
    const extras = await this.roleExtras(companyId, data, company);
    let withFace: Set<string> | null = null;
    if (company?.faceLoginRequired && workerIds.length > 0) {
      const rows: { user_id: string }[] = await this.userRepo.manager.query(
        `SELECT user_id FROM user_face_profiles
          WHERE user_id = ANY($1::uuid[]) AND model_version = $2`,
        [workerIds, FACE_MODEL_VERSION],
      );
      withFace = new Set(rows.map((r) => r.user_id));
    }

    return buildPaginatedResult(
      data.map((user) => ({
        ...this.withPresence(user),
        ...(withFace ? { faceMissing: !withFace.has(user.id) } : {}),
        payStructure: resolvePayStructure(planByWorker.get(user.id)),
        // Ishga qo'yilmaydi (to'siq) — ro'yxatda ogohlantirish bo'lib chiqadi.
        payPlanMissing:
          requiresPayPlan(user.role) &&
          !isPayPlanConfigured(planByWorker.get(user.id)),
        leftOn: leftOnByWorker.get(user.id) ?? null,
        ...extras(user),
      })),
      total,
      page,
      limit,
    );
  }

  /**
   * Rol bo'limidagi ustunlar uchun SOZLAMA (holat emas — nazorat o'z
   * sahifasida: davomat, logistika, kassalar):
   * - haydovchi — doimiy mashinasi (`vehicles.default_driver_id`);
   * - kassir — mas'ul kassasi (`money_places`, `cash_drawer`);
   * - davomat yoqilgan korxonada — amaldagi ish vaqti va joy tekshiruvi
   *   (davomat sozlamalaridagi xodimlar jadvali bilan BIR qoida).
   * So'rovlar faqat sahifadagi xodimlar bo'yicha va faqat kerak bo'lsa.
   */
  private async roleExtras(
    companyId: string,
    users: User[],
    company: Pick<Company, 'attendanceEnabled' | 'attendanceRules'> | null,
  ) {
    const idsOf = (role: UserRole) =>
      users.filter((u) => u.role === role).map((u) => u.id);
    const driverIds = idsOf(UserRole.DRIVER);
    const cashierIds = idsOf(UserRole.CASHIER);

    const vehicles: {
      id: string;
      name: string;
      plate_number: string | null;
      default_driver_id: string;
    }[] =
      driverIds.length === 0
        ? []
        : await this.userRepo.manager.query(
            `SELECT id, name, plate_number, default_driver_id FROM vehicles
              WHERE company_id = $1 AND archived_at IS NULL
                AND default_driver_id = ANY($2::uuid[])`,
            [companyId, driverIds],
          );
    const vehicleBy = new Map(
      vehicles.map((v) => [
        v.default_driver_id,
        { id: v.id, name: v.name, plateNumber: v.plate_number },
      ]),
    );

    const drawers: { id: string; name: string | null; user_id: string }[] =
      cashierIds.length === 0
        ? []
        : await this.userRepo.manager.query(
            `SELECT id, name, user_id FROM money_places
              WHERE company_id = $1 AND kind = 'cash_drawer'
                AND archived_at IS NULL AND user_id = ANY($2::uuid[])`,
            [companyId, cashierIds],
          );
    const drawerBy = new Map(
      drawers.map((d) => [d.user_id, { id: d.id, name: d.name }]),
    );

    const rules = company?.attendanceEnabled
      ? resolveAttendanceRules(company.attendanceRules)
      : null;
    // Joy faqat telefon usuli yoniq va sex nuqtasi belgilangan bo'lsa
    // tekshiriladi — aks holda ustun ma'nosiz.
    const locationApplies = Boolean(rules?.methods.phone && rules.location);

    return (user: User) => {
      const own = user.attendanceSchedule;
      const tracked = rules ? isAttendanceTracked(user.role, own) : false;
      return {
        defaultVehicle: vehicleBy.get(user.id) ?? null,
        cashDrawer: drawerBy.get(user.id) ?? null,
        attendance:
          rules && user.role !== UserRole.COMPANY_ADMIN
            ? {
                exempt: !tracked,
                workStart: own?.workStart ?? rules.workStart,
                workEnd: own?.workEnd ?? rules.workEnd,
                workDays: own?.workDays ?? rules.workDays,
                ownHours:
                  (own?.workStart != null && own.workStart !== rules.workStart) ||
                  (own?.workEnd != null && own.workEnd !== rules.workEnd),
                ownDays:
                  own?.workDays != null &&
                  [...own.workDays].sort().join(',') !==
                    [...rules.workDays].sort().join(','),
                locationChecked:
                  locationApplies && tracked
                    ? isLocationBound(
                        user.role,
                        rules.locationFreeRoles,
                        own?.location,
                      )
                    : null,
                locationOwn: own?.location != null,
              }
            : null,
      };
    };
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
        'firstLoginAt',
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

  // ── Xodimning qurilmalari (faqat rahbar) ──────────────────────────────

  /** Korxonadagi xodim; platforma hisobiga korxona ichidan tegilmaydi. */
  private async requireStaff(id: string): Promise<User> {
    const companyId = this.tenantService.requireCompanyId();
    const user = await this.userRepo.findOne({
      where: { id, companyId },
      select: ['id', 'companyId', 'role'],
    });
    if (!user) throw new NotFoundException('Xodim topilmadi');
    this.assertCompanyRole(user.role);
    return user;
  }

  async listSessions(id: string, actor: AuthUser) {
    const user = await this.requireStaff(id);
    // Rahbar o'z sahifasini ochsa joriy qurilmasi belgilanib tursin.
    return this.sessions.list(
      user.id,
      user.id === actor.userId ? (actor.sid ?? null) : null,
    );
  }

  async revokeSession(
    id: string,
    sessionId: string,
    actor: AuthUser,
    meta: ClientRequestMeta,
  ) {
    const user = await this.requireStaff(id);
    await this.sessions.revokeOne(
      user.id,
      sessionId,
      SessionRevokeReason.ADMIN,
      actor,
      meta,
    );
  }

  /** Rahbar o'z sahifasida bossa — joriy qurilmasi qoladi. */
  async revokeAllSessions(id: string, actor: AuthUser, meta: ClientRequestMeta) {
    const user = await this.requireStaff(id);
    const revoked = await this.sessions.revokeAllByHand(
      { id: user.id, companyId: user.companyId },
      SessionRevokeReason.ADMIN,
      actor,
      meta,
      user.id === actor.userId ? (actor.sid ?? null) : null,
    );
    return { revoked };
  }

  async create(dto: CreateUserDto, actor: AuthUser, meta: ClientRequestMeta) {
    const companyId = this.tenantService.requireCompanyId();
    this.assertCompanyRole(dto.role);
    // Telefon butun tizimda noyob (kirish telefon bilan). `exists` — yozuvni
    // YUKLAMAYDI: `findOne` boshqa korxonadagi egasini yuklab olar va
    // `TenantSubscriber` uni «boshqa korxona ma'lumoti» deb 403 berardi.
    const exists = await this.userRepo.exists({
      where: { phone: dto.phone },
    });
    if (exists) {
      throw new ConflictException(
        "Bu telefon raqam boshqa foydalanuvchida ro'yxatdan o'tgan",
      );
    }

    const passwordHash = await this.authService.hashPassword(dto.password);
    // Oylik yaratishda so'ralmaydi — keyin xodim sahifasidan tayinlanadi.
    // Ishga kirgan kun esa so'raladi: tizimga kechroq kiritilgan xodimning
    // oyligi o'sha kundan hisoblanadi (`employment_periods`).
    const { startedOn, ...fields } = dto;
    const saved = await this.userRepo.manager.transaction(async (manager) => {
      const user = await manager.save(
        manager.create(User, {
          ...fields,
          companyId,
          passwordHash,
          monthlySalary: '0.00',
        }),
      );
      await this.employment.openInitial(user, startedOn, manager);
      return user;
    });
    await this.syncPlanBase(
      saved.companyId,
      saved.id,
      saved.monthlySalary,
      saved.role,
    );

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
      // Telefon butun tizimda noyob (kirish telefon bilan). `exists` — yozuvni
      // YUKLAMAYDI: `findOne` boshqa korxonadagi egasini yuklab olar va
      // `TenantSubscriber` uni «boshqa korxona ma'lumoti» deb 403 berardi.
      const phoneTaken = await this.userRepo.exists({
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
    // Sexdagi ruxsatlar eski lavozimga berilgan edi.
    if (before.role !== user.role) {
      user.workshopJobs = null;
      user.workshopWorks = [];
    }
    // `is_active` — faqat «tizimga kira oladimi». Oylikka TEGMAYDI: ish
    // davri alohida (`EmploymentService` — ishdan bo'shatish / qayta
    // ishga olish). Ilgari bloklash ish davrini ham yopardi va vaqtincha
    // bloklangan xodimning oyligi to'xtardi.
    const saved = await this.userRepo.save(user);

    // Yangi rolda eski maosh TURI bo'lmasligi mumkin (yuvuvchi kunlik →
    // kassir faqat oylik). Summa aylantiriladi va YAGONA eshikdan
    // yoziladi — tarif tarixi, audit va xabar o'sha yerda.
    if (before.role !== saved.role) {
      const plan = await this.planRepo.findOne({
        where: { companyId, workerId: saved.id },
      });
      const next = plan
        ? convertBaseWage(
            {
              wageType: plan.wageType,
              baseMonthly: Number(plan.baseMonthly) || 0,
              dailyRate: Number(plan.dailyRate) || 0,
            },
            saved.role,
          )
        : null;
      if (next) {
        await this.payrollService.updateCompensationPlan(
          saved.id,
          {
            wageType: next.wageType as WageType,
            baseMonthly: next.baseMonthly,
            dailyRate: next.dailyRate,
            baseRateNote:
              "Lavozim o'zgardi — maosh turi yangi lavozimga moslandi",
          },
          actor,
        );
      }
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

    // Yangi parol berildi yoki hisob bloklandi — eski qurilmalarga ishonch
    // yo'q. Bloklashda ham yopiladi: aks holda qayta ochilganda o'g'irlangan
    // eski sessiya yana tirilardi.
    let revokedSessions = 0;
    if (before.isActive && !saved.isActive) {
      revokedSessions = await this.sessions.revokeAll(
        saved.id,
        SessionRevokeReason.DEACTIVATED,
        { actorId: actor.userId },
      );
    } else if (passwordReset) {
      revokedSessions = await this.sessions.revokeAll(
        saved.id,
        SessionRevokeReason.ADMIN_PASSWORD_RESET,
        { actorId: actor.userId },
      );
    } else if (before.role !== saved.role) {
      // Ruxsatlar tokendagi rol bo'yicha beriladi: ilgari menejerlikdan
      // olingan xodim eski token bilan yana 7 kungacha menejer bo'lib qolardi.
      revokedSessions = await this.sessions.revokeAll(
        saved.id,
        SessionRevokeReason.ROLE_CHANGED,
        { actorId: actor.userId },
      );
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
        metadata: { revokedSessions },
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
    role: UserRole,
  ) {
    let plan = await this.planRepo.findOne({ where: { companyId, workerId } });
    if (!plan) {
      plan = this.planRepo.create({
        companyId,
        workerId,
        // Sozlanmagan reja — ish tarifi bor rolda «faqat ish bo'yicha»
        // (`initialWageType`), rahbar o'zi asosiy maosh qo'shadi.
        wageType: initialWageType(role) as WageType,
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
