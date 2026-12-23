import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Not, Repository, Brackets, SelectQueryBuilder } from 'typeorm';
import {
  PaginationQueryDto,
  buildPaginatedResult,
  resolvePagination,
} from '../../common/dto/pagination.dto';
import { paginateRepository } from '../../common/utils/paginate.util';
import {
  OrderActivityType,
  OrderLifecycleStatus,
  StaffLiabilitySettlementMethod,
  StaffLiabilityStatus,
  StaffPenaltyType,
  UserRole,
  WaiverRequestStatus,
  WaiverType,
} from '../../common/enums';
import { AuthUser } from '../../common/interfaces/auth.interface';
import { OrderActivityLogService } from '../../common/services/order-activity-log.service';
import { TenantService } from '../../common/services/tenant.service';
import { resolveDateRange } from '../../common/utils/date-range.util';
import { formatSom } from '../../common/utils/money.util';
import { Company } from '../../entities/company.entity';
import { Order } from '../../entities/order.entity';
import {
  PayrollAdjustment,
  PayrollAdjustmentType,
} from '../../entities/payroll-adjustment.entity';
import { StaffLiability } from '../../entities/staff-liability.entity';
import { WaiverRequest } from '../../entities/waiver-request.entity';
import { LedgerService } from '../ledger/ledger.service';
import {
  RejectWaiverRequestDto,
  SettleStaffLiabilityDto,
  StaffLiabilitiesQueryDto,
} from './dto/waiver-request.dto';

const FIELD_STAFF_ROLES = new Set<UserRole>([
  UserRole.DRIVER,
  UserRole.ON_SITE_WASHER,
  // Sex stoli (mijoz o‘zi olib keladi/ketadi) — haydovchi bilan bir xil kechish qoidasi.
  UserRole.WASHER,
  UserRole.PACKAGER,
]);

const DESK_STAFF_ROLES = new Set<UserRole>([
  UserRole.COMPANY_ADMIN,
  UserRole.CASHIER,
  UserRole.OPERATOR,
]);

/**
 * Buyurtmadagi kutilayotgan (rahbar tasdig'idagi) kechishlar yig'indisi —
 * `o` alias'li so'rov uchun. Qarz, Click havolasi va MIJOZ ko'radigan
 * qoldiq shu bitta ifodadan: aks holda mijoz ekrani serverdan boshqa
 * raqam ko'rsatardi (288 000 − 20 000 − 8 000 kutilayotgan kechish:
 * server 260 000 der, bot va ilova 268 000 derdi).
 */
export const PENDING_WAIVER_SUM_SQL = `(
      SELECT COALESCE(SUM(CAST(wr.amount AS DECIMAL)), 0)
      FROM waiver_requests wr
      WHERE wr.order_id = o.id AND wr.status = 'pending'
    )`;

@Injectable()
export class WaiverRequestsService {
  constructor(
    @InjectRepository(WaiverRequest)
    private readonly waiverRequestRepo: Repository<WaiverRequest>,
    @InjectRepository(StaffLiability)
    private readonly liabilityRepo: Repository<StaffLiability>,
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    private readonly tenantService: TenantService,
    private readonly dataSource: DataSource,
    private readonly activityLogService: OrderActivityLogService,
    private readonly ledgerService: LedgerService,
  ) {}

  autoLimit(company: Company): number {
    return Number(company.waiverCommentThreshold) || 0;
  }

  /** Maydondagi xodim limitdan oshsa — butun summa tasdiq kutadi. */
  requiresApproval(user: AuthUser | undefined, waiveAmount: number, company: Company): boolean {
    if (!user || !FIELD_STAFF_ROLES.has(user.role as UserRole)) {
      return false;
    }
    return waiveAmount > this.autoLimit(company) + 0.01;
  }

  /** Mijoz qarzi hisobida pending kechishni ayirish uchun. */
  async sumPendingForOrder(
    manager: DataSource['manager'],
    orderId: string,
  ): Promise<number> {
    const row = await manager
      .getRepository(WaiverRequest)
      .createQueryBuilder('wr')
      .select('COALESCE(SUM(CAST(wr.amount AS DECIMAL)), 0)', 'total')
      .where('wr.order_id = :orderId', { orderId })
      .andWhere('wr.status = :status', { status: WaiverRequestStatus.PENDING })
      .getRawOne<{ total: string }>();
    return Number(row?.total ?? 0);
  }

  orderRemainingBalance(
    order: Pick<Order, 'totalAmount' | 'paidAmount' | 'waivedAmount'>,
    pendingWaivers = 0,
  ): number {
    return Math.max(
      0,
      Number(order.totalAmount) -
        Number(order.paidAmount) -
        Number(order.waivedAmount) -
        pendingWaivers,
    );
  }

  /**
   * Kechishni qo'llash yoki (maydon xodimi + limitdan oshsa) navbatga qo'yish.
   * `maxWaivable` — shu operatsiyada kechirish mumkin bo'lgan qoldiq.
   */
  async processWaiver(
    manager: DataSource['manager'],
    order: Order,
    company: Company,
    waiveAmount: number | undefined,
    waiveReason: string | undefined,
    maxWaivable: number,
    user?: AuthUser,
    waiveType?: WaiverType,
  ): Promise<{ applied: number; pending: number; requestId?: string }> {
    if (!waiveAmount || waiveAmount <= 0) {
      return { applied: 0, pending: 0 };
    }

    if (waiveAmount > maxWaivable + 0.01) {
      throw new BadRequestException(
        `Kechish summasi qoldiqdan (${maxWaivable.toFixed(2)}) oshmasligi kerak`,
      );
    }

    if (this.requiresApproval(user!, waiveAmount, company)) {
      const reason = this.resolveWaiverComment(
        company,
        waiveAmount,
        waiveReason,
        waiveType,
        user,
        { requireTypeComment: true },
      );

      const existing = await manager.findOne(WaiverRequest, {
        where: {
          orderId: order.id,
          companyId: order.companyId,
          status: WaiverRequestStatus.PENDING,
        },
      });
      if (existing) {
        throw new BadRequestException(
          'Bu buyurtmada allaqachon kutilayotgan kechish so‘rovi bor',
        );
      }

      const request = await manager.save(
        manager.create(WaiverRequest, {
          companyId: order.companyId,
          orderId: order.id,
          requestedById: user!.userId,
          requestedByRole: user!.role,
          amount: waiveAmount.toFixed(2),
          reason,
          waiveType: waiveType ?? null,
          status: WaiverRequestStatus.PENDING,
        }),
      );

      await this.activityLogService.log({
        orderId: order.id,
        activityType: OrderActivityType.WAIVER_REQUESTED,
        performedById: user?.userId ?? null,
        performedByRole: user?.role ?? null,
        metadata: {
          amount: request.amount,
          reason,
          requestId: request.id,
          ...(waiveType ? { waiveType } : {}),
        },
      }, manager);

      return { applied: 0, pending: waiveAmount, requestId: request.id };
    }

    await this.applyImmediateWaiver(
      manager,
      order,
      company,
      waiveAmount,
      waiveReason,
      user,
      waiveType,
    );
    return { applied: waiveAmount, pending: 0 };
  }

  private async applyImmediateWaiver(
    manager: DataSource['manager'],
    order: Order,
    company: Company,
    waiveAmount: number,
    waiveReason: string | undefined,
    user?: AuthUser,
    waiveType?: WaiverType,
  ): Promise<void> {
    const threshold = this.autoLimit(company);
    /*
     * Limit ichida tur so‘ralmaydi — tizim `threshold` qo‘yadi.
     * Limitdan ortiq (va tasdiqsiz darhol kechiladigan) maydon xodimi
     * uchun tur majburiy. Ilgari har qanday >0 maydon kechishida tur
     * so‘rar edi — frontend 5 minggacha yashirgani bilan backend 400 berardi.
     */
    const needsManualType = waiveAmount > threshold + 0.01;
    const reason = this.resolveWaiverComment(
      company,
      waiveAmount,
      waiveReason,
      waiveType,
      user,
      user &&
        FIELD_STAFF_ROLES.has(user.role as UserRole) &&
        needsManualType
        ? { requireTypeComment: true }
        : undefined,
    );
    const effectiveType =
      waiveType ??
      (waiveAmount <= threshold + 0.01 ? WaiverType.THRESHOLD : undefined);

    order.waivedAmount = (Number(order.waivedAmount) + waiveAmount).toFixed(2);
    order.waiveReason = reason;
    await manager.save(order);

    await this.activityLogService.log(
      {
        orderId: order.id,
        activityType: OrderActivityType.AMOUNT_WAIVED,
        performedById: user?.userId ?? null,
        performedByRole: user?.role ?? null,
        metadata: {
          amount: waiveAmount.toFixed(2),
          reason,
          ...(effectiveType ? { waiveType: effectiveType } : {}),
        },
      },
      manager,
    );
  }

  private resolveWaiverComment(
    company: Company,
    waiveAmount: number,
    waiveReason?: string,
    waiveType?: WaiverType,
    user?: AuthUser,
    opts?: { requireTypeComment?: boolean },
  ): string {
    const reason = (waiveReason ?? '').trim();
    const threshold = this.autoLimit(company);
    const typeHints: Record<WaiverType, string> = {
      [WaiverType.THRESHOLD]: 'Izohsiz limit ichidagi kichik kechish',
      [WaiverType.UNCOLLECTIBLE]: 'Mijozdan undirib bo‘lmadi yoki topilmadi',
      [WaiverType.GOODWILL]: 'Mijoz uchun ataylab kechildi',
      [WaiverType.QUALITY]: 'Sifat muammosi yoki shikoyat sababli',
      [WaiverType.ERROR]: 'Noto‘g‘ri hisob yoki xato yozuv',
      [WaiverType.OTHER]: 'Boshqa sabab',
    };

    const deskStaff = user && DESK_STAFF_ROLES.has(user.role as UserRole);
    const needsComment =
      waiveAmount > threshold + 0.01 && !FIELD_STAFF_ROLES.has(user?.role as UserRole);

    if (opts?.requireTypeComment) {
      if (!waiveType) {
        throw new BadRequestException('Kechish turi tanlanishi shart');
      }
      if (waiveType === WaiverType.OTHER && !reason) {
        throw new BadRequestException('«Boshqa» turi uchun izoh majburiy');
      }
      if (waiveType === WaiverType.OTHER) return reason;
      const hint = typeHints[waiveType];
      return reason ? `${hint}: ${reason}` : hint;
    }

    if (waiveType) {
      if (waiveType === WaiverType.OTHER && !reason) {
        throw new BadRequestException('«Boshqa» turi uchun izoh majburiy');
      }
      if (waiveType === WaiverType.OTHER) return reason;
      const hint = typeHints[waiveType];
      if (reason) return `${hint}: ${reason}`;
      if (deskStaff && needsComment && !reason) {
        throw new BadRequestException('Kechish uchun izoh kiritilishi shart');
      }
      return hint;
    }

    if (deskStaff && needsComment && !reason) {
      throw new BadRequestException('Kechish uchun izoh kiritilishi shart');
    }

    if (waiveAmount > threshold + 0.01 && !reason && !deskStaff) {
      throw new BadRequestException('Kechish uchun izoh kiritilishi shart');
    }

    return reason || `Kichik summa (${formatSom(waiveAmount)}) kechildi`;
  }

  async findPendingRequests() {
    const companyId = this.tenantService.requireCompanyId();
    const rows = await this.waiverRequestRepo.find({
      where: { companyId, status: WaiverRequestStatus.PENDING },
      relations: ['order', 'order.customer', 'requestedBy'],
      order: { createdAt: 'ASC' },
    });
    return rows.map((r) => this.toRequestDto(r));
  }

  async countPending(): Promise<number> {
    const companyId = this.tenantService.requireCompanyId();
    return this.waiverRequestRepo.count({
      where: { companyId, status: WaiverRequestStatus.PENDING },
    });
  }

  /** Tasdiqlangan va rad etilgan so‘rovlar — o‘zgartirishsiz tarix. */
  async findReviewedRequests(query: PaginationQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const result = await paginateRepository(this.waiverRequestRepo, query, {
      where: {
        companyId,
        status: In([
          WaiverRequestStatus.APPROVED,
          WaiverRequestStatus.REJECTED,
        ]),
      },
      relations: ['order', 'order.customer', 'requestedBy', 'reviewedBy'],
      order: { reviewedAt: 'DESC', createdAt: 'DESC' },
    });
    return {
      ...result,
      data: result.data.map((r) => this.toRequestDto(r)),
    };
  }

  async approveRequest(requestId: string, user: AuthUser) {
    this.assertReviewer(user);
    const companyId = this.tenantService.requireCompanyId();

    return this.dataSource.transaction(async (manager) => {
      const request = await manager.findOne(WaiverRequest, {
        where: { id: requestId, companyId },
        lock: { mode: 'for_no_key_update' },
      });
      if (!request) throw new NotFoundException('Kechish so‘rovi topilmadi');
      if (request.status !== WaiverRequestStatus.PENDING) {
        throw new BadRequestException('So‘rov allaqachon ko‘rib chiqilgan');
      }

      const order = await manager.findOne(Order, {
        where: { id: request.orderId, companyId },
        lock: { mode: 'for_no_key_update' },
      });
      if (!order) throw new NotFoundException('Buyurtma topilmadi');

      const amount = Number(request.amount);
      order.waivedAmount = (Number(order.waivedAmount) + amount).toFixed(2);
      order.waiveReason = request.reason;
      await manager.save(order);

      request.status = WaiverRequestStatus.APPROVED;
      request.reviewedById = user.userId;
      request.reviewedAt = new Date();
      await manager.save(request);

      await this.activityLogService.log({
        orderId: order.id,
        activityType: OrderActivityType.WAIVER_APPROVED,
        performedById: user.userId,
        performedByRole: user.role,
        metadata: {
          amount: request.amount,
          reason: request.reason,
          requestId: request.id,
          requestedById: request.requestedById,
        },
      }, manager);

      await this.activityLogService.log({
        orderId: order.id,
        activityType: OrderActivityType.AMOUNT_WAIVED,
        performedById: user.userId,
        performedByRole: user.role,
        metadata: {
          amount: request.amount,
          reason: request.reason,
          requestId: request.id,
          ...(request.waiveType ? { waiveType: request.waiveType } : {}),
        },
      }, manager);

      const refreshed = await manager.findOne(WaiverRequest, {
        where: { id: request.id },
        relations: ['order', 'order.customer', 'requestedBy', 'reviewedBy'],
      });
      if (!refreshed) throw new NotFoundException('Kechish so‘rovi topilmadi');
      return this.toRequestDto(refreshed);
    });
  }

  async rejectRequest(requestId: string, dto: RejectWaiverRequestDto, user: AuthUser) {
    this.assertReviewer(user);
    const companyId = this.tenantService.requireCompanyId();
    const rejectReason = dto.rejectReason?.trim();
    if (!rejectReason) {
      throw new BadRequestException('Rad etish sababi majburiy');
    }

    return this.dataSource.transaction(async (manager) => {
      const request = await manager.findOne(WaiverRequest, {
        where: { id: requestId, companyId },
        lock: { mode: 'for_no_key_update' },
      });
      if (!request) throw new NotFoundException('Kechish so‘rovi topilmadi');
      if (request.status !== WaiverRequestStatus.PENDING) {
        throw new BadRequestException('So‘rov allaqachon ko‘rib chiqilgan');
      }

      const now = new Date();
      request.status = WaiverRequestStatus.REJECTED;
      request.reviewedById = user.userId;
      request.reviewedAt = now;
      request.rejectReason = rejectReason;
      await manager.save(request);

      const order = await manager.findOne(Order, {
        where: { id: request.orderId, companyId },
        select: ['id', 'orderNumber'],
      });
      const note =
        rejectReason ||
        (order?.orderNumber != null
          ? `Kechish jarimasi (№ ${order.orderNumber})`
          : 'Kechish jarimasi');

      // Darhol hisobga: qo‘lda jarima bilan bir xil yo‘l (ledger + qoldiq).
      const adjustment = await manager.save(
        manager.create(PayrollAdjustment, {
          companyId,
          workerId: request.requestedById,
          type: PayrollAdjustmentType.PENALTY,
          amount: Number(request.amount).toFixed(2),
          note,
          penaltyType: StaffPenaltyType.WAIVER_REJECTED,
          recordedAt: now,
          recordedById: user.userId,
        }),
      );
      await this.ledgerService.postSource(
        manager,
        LedgerService.deriveFromAdjustment(adjustment),
        { createdById: user.userId },
      );

      const liability = await manager.save(
        manager.create(StaffLiability, {
          companyId,
          workerId: request.requestedById,
          orderId: request.orderId,
          waiverRequestId: request.id,
          amount: request.amount,
          penaltyType: StaffPenaltyType.WAIVER_REJECTED,
          status: StaffLiabilityStatus.SETTLED,
          settlementMethod: StaffLiabilitySettlementMethod.ACCOUNT,
          settledAt: now,
          settledById: user.userId,
          settlementNote: 'Xodim hisobiga yozildi',
        }),
      );

      await this.activityLogService.log({
        orderId: request.orderId,
        activityType: OrderActivityType.WAIVER_REJECTED,
        performedById: user.userId,
        performedByRole: user.role,
        metadata: {
          amount: request.amount,
          requestId: request.id,
          rejectReason,
          requestedById: request.requestedById,
        },
      }, manager);

      await this.activityLogService.log({
        orderId: request.orderId,
        activityType: OrderActivityType.STAFF_LIABILITY_CREATED,
        performedById: user.userId,
        performedByRole: user.role,
        metadata: {
          amount: request.amount,
          liabilityId: liability.id,
          workerId: request.requestedById,
          requestId: request.id,
          adjustmentId: adjustment.id,
          settlementMethod: StaffLiabilitySettlementMethod.ACCOUNT,
        },
      }, manager);

      await this.activityLogService.log({
        orderId: request.orderId,
        activityType: OrderActivityType.STAFF_LIABILITY_SETTLED,
        performedById: user.userId,
        performedByRole: user.role,
        metadata: {
          amount: request.amount,
          liabilityId: liability.id,
          workerId: request.requestedById,
          method: StaffLiabilitySettlementMethod.ACCOUNT,
          adjustmentId: adjustment.id,
        },
      }, manager);

      const refreshed = await manager.findOne(WaiverRequest, {
        where: { id: request.id },
        relations: ['order', 'order.customer', 'requestedBy', 'reviewedBy'],
      });
      if (!refreshed) throw new NotFoundException('Kechish so‘rovi topilmadi');

      return {
        request: this.toRequestDto(refreshed),
        liabilityId: liability.id,
      };
    });
  }

  /** Haydovchi/joyida yuvuvchi: ochiq jarimalar jamlanmasi (sahifalashsiz). */
  async summarizeMyLiabilities(user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const raw = await this.liabilityRepo
      .createQueryBuilder('l')
      .select('COUNT(*)', 'openCount')
      .addSelect('COALESCE(SUM(l.amount), 0)', 'openTotal')
      .where('l.company_id = :companyId', { companyId })
      .andWhere('l.worker_id = :workerId', { workerId: user.userId })
      .andWhere('l.status = :status', { status: StaffLiabilityStatus.OPEN })
      .getRawOne<{ openCount: string; openTotal: string }>();

    return {
      openCount: Number(raw?.openCount ?? 0),
      openTotal: Number(raw?.openTotal ?? 0),
    };
  }

  async findMyLiabilities(user: AuthUser, query: PaginationQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const result = await paginateRepository(this.liabilityRepo, query, {
      where: { companyId, workerId: user.userId },
      relations: [
        'order',
        'order.customer',
        'waiverRequest',
        'waiverRequest.reviewedBy',
      ],
      order: { createdAt: 'DESC' },
    });
    return {
      ...result,
      data: result.data.map((r) => this.toLiabilityDto(r)),
    };
  }

  /** Haydovchi/joyida yuvuvchi: kutilayotgan kechish so‘rovlari (odatda kam). */
  async findMyPendingWaivers(user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const rows = await this.waiverRequestRepo.find({
      where: {
        companyId,
        requestedById: user.userId,
        status: WaiverRequestStatus.PENDING,
      },
      relations: ['order', 'order.customer', 'reviewedBy'],
      order: { createdAt: 'DESC' },
      take: 100,
    });
    return rows.map((r) => this.toRequestDto(r));
  }

  /** Haydovchi/joyida yuvuvchi: ko‘rib chiqilgan kechishlar tarixi. */
  async findMyWaiverHistory(user: AuthUser, query: PaginationQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const result = await paginateRepository(this.waiverRequestRepo, query, {
      where: {
        companyId,
        requestedById: user.userId,
        status: Not(WaiverRequestStatus.PENDING),
      },
      relations: ['order', 'order.customer', 'reviewedBy'],
      order: { createdAt: 'DESC' },
    });
    return {
      ...result,
      data: result.data.map((r) => this.toRequestDto(r)),
    };
  }

  async countMyPendingWaivers(user: AuthUser): Promise<number> {
    const companyId = this.tenantService.requireCompanyId();
    return this.waiverRequestRepo.count({
      where: {
        companyId,
        requestedById: user.userId,
        status: WaiverRequestStatus.PENDING,
      },
    });
  }

  /**
   * Kassir/admin: kechishdan kelgan jarimalar.
   * `total*` — hammasi (hisobga yozilganlar ham); `open*` — faqat eski
   * ochiq yozuvlar (naqd/oylik bilan qo‘lda yopish kerak).
   */
  async summarizeStaffLiabilities(workerId?: string) {
    const companyId = this.tenantService.requireCompanyId();
    const qb = this.liabilityRepo
      .createQueryBuilder('l')
      .select('COUNT(*)', 'totalCount')
      .addSelect('COALESCE(SUM(l.amount), 0)', 'totalAmount')
      .addSelect(
        'COUNT(*) FILTER (WHERE l.status = :openStatus)',
        'openCount',
      )
      .addSelect(
        'COALESCE(SUM(l.amount) FILTER (WHERE l.status = :openStatus), 0)',
        'openTotal',
      )
      .where('l.company_id = :companyId', { companyId })
      .setParameter('openStatus', StaffLiabilityStatus.OPEN);

    if (workerId) {
      qb.andWhere('l.worker_id = :workerId', { workerId });
    }

    const raw = await qb.getRawOne<{
      totalCount: string;
      totalAmount: string;
      openCount: string;
      openTotal: string;
    }>();
    return {
      totalCount: Number(raw?.totalCount ?? 0),
      totalAmount: Number(raw?.totalAmount ?? 0),
      openCount: Number(raw?.openCount ?? 0),
      openTotal: Number(raw?.openTotal ?? 0),
    };
  }

  /** Filtr optionlari — jarimasi bo‘lgan xodimlar. */
  async listStaffLiabilityWorkers() {
    const companyId = this.tenantService.requireCompanyId();
    return this.liabilityRepo
      .createQueryBuilder('l')
      .innerJoin('l.worker', 'worker')
      .where('l.company_id = :companyId', { companyId })
      .select([
        'worker.id AS id',
        'worker.full_name AS "fullName"',
        'worker.role AS role',
      ])
      .distinct(true)
      .orderBy('worker.full_name', 'ASC')
      .getRawMany<{ id: string; fullName: string; role: string }>();
  }

  /** Kechish jarimalari jurnali — ochiqlar birinchi, keyin yangilari. */
  async findStaffLiabilities(query: StaffLiabilitiesQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const { page, limit, skip } = resolvePagination(query);

    // Count joinsiz emas — qidiruv join talab qiladi; CASE orderBy bilan
    // getManyAndCount bo‘sh qaytarishi mumkin, shuning uchun alohida count.
    const countQb = this.liabilityRepo
      .createQueryBuilder('l')
      .leftJoin('l.order', 'ord')
      .leftJoin('ord.customer', 'customer')
      .leftJoin('l.worker', 'worker')
      .leftJoin('l.waiverRequest', 'waiverRequest')
      .where('l.companyId = :companyId', { companyId });
    this.applyStaffLiabilityFilters(countQb, query);
    const total = await countQb.getCount();

    const qb = this.liabilityRepo
      .createQueryBuilder('l')
      .leftJoinAndSelect('l.order', 'ord')
      .leftJoinAndSelect('ord.customer', 'customer')
      .leftJoinAndSelect('l.worker', 'worker')
      .leftJoinAndSelect('l.waiverRequest', 'waiverRequest')
      .leftJoinAndSelect('waiverRequest.reviewedBy', 'reviewedBy')
      .where('l.companyId = :companyId', { companyId })
      .addSelect(
        `CASE WHEN l.status = :openStatus THEN 0 ELSE 1 END`,
        'open_rank',
      )
      .orderBy('open_rank', 'ASC')
      .addOrderBy('l.createdAt', 'DESC')
      .setParameter('openStatus', StaffLiabilityStatus.OPEN)
      .skip(skip)
      .take(limit);
    this.applyStaffLiabilityFilters(qb, query);

    const data = await qb.getMany();
    return buildPaginatedResult(
      data.map((r) => this.toLiabilityDto(r)),
      total,
      page,
      limit,
    );
  }

  private applyStaffLiabilityFilters(
    qb: SelectQueryBuilder<StaffLiability>,
    query: StaffLiabilitiesQueryDto,
  ) {
    if (query.workerId) {
      qb.andWhere('l.workerId = :workerId', { workerId: query.workerId });
    }

    const dateRange = resolveDateRange(query);
    if (dateRange) {
      qb.andWhere('l.createdAt BETWEEN :dateFrom AND :dateTo', {
        dateFrom: dateRange.from,
        dateTo: dateRange.to,
      });
    }

    if (query.search?.trim()) {
      const pattern = `%${query.search.trim()}%`;
      qb.andWhere(
        new Brackets((sub) => {
          sub
            .where('worker.fullName ILIKE :pattern', { pattern })
            .orWhere('customer.fullName ILIKE :pattern', { pattern })
            .orWhere('CAST(ord.orderNumber AS TEXT) LIKE :pattern', { pattern })
            .orWhere('waiverRequest.rejectReason ILIKE :pattern', { pattern });
        }),
      );
    }
  }

  async settleLiability(id: string, dto: SettleStaffLiabilityDto, user: AuthUser) {
    if (
      user.role !== UserRole.COMPANY_ADMIN &&
      user.role !== UserRole.CASHIER
    ) {
      throw new ForbiddenException(
        'Faqat admin yoki kassir majburiyatni yopishi mumkin',
      );
    }
    // Naqd bilan yopish — xodimdan PUL QABUL QILISH: faqat kassir (0-qoida).
    // Oylikdan ushlash — qaror, pul emas: rahbar ham.
    if (dto.method === StaffLiabilitySettlementMethod.CASH && user.role !== UserRole.CASHIER) {
      throw new ForbiddenException('Xodimdan naqd pulni kassir qabul qiladi');
    }
    const companyId = this.tenantService.requireCompanyId();

    return this.dataSource.transaction(async (manager) => {
      const liability = await manager.findOne(StaffLiability, {
        where: { id, companyId },
        lock: { mode: 'for_no_key_update' },
      });
      if (!liability) throw new NotFoundException('Majburiyat topilmadi');
      if (liability.status !== StaffLiabilityStatus.OPEN) {
        throw new BadRequestException('Majburiyat allaqachon yopilgan');
      }

      liability.status = StaffLiabilityStatus.SETTLED;
      liability.settlementMethod = dto.method;
      liability.settledAt = new Date();
      liability.settledById = user.userId;
      liability.settlementNote = dto.note?.trim() || null;
      await manager.save(liability);

      await this.activityLogService.log(
        {
          orderId: liability.orderId,
          activityType: OrderActivityType.STAFF_LIABILITY_SETTLED,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: {
            amount: liability.amount,
            liabilityId: liability.id,
            workerId: liability.workerId,
            method: dto.method,
          },
        },
        manager,
      );

      const refreshedLiability = await manager.findOne(StaffLiability, {
        where: { id: liability.id },
        relations: [
          'order',
          'order.customer',
          'worker',
          'waiverRequest',
          'waiverRequest.reviewedBy',
        ],
      });
      if (!refreshedLiability) {
        throw new NotFoundException('Majburiyat topilmadi');
      }
      return this.toLiabilityDto(refreshedLiability);
    });
  }

  /** Qarz qayta hisoblashda ishlatiladi — pending kechishni ayirish. */
  recomputeCustomerDebtSql(): string {
    return PENDING_WAIVER_SUM_SQL;
  }

  resolveRepayWaiverComment(
    company: Company,
    waiveAmount: number,
    waiveReason?: string,
    waiveType?: WaiverType,
  ): string {
    return this.resolveWaiverComment(
      company,
      waiveAmount,
      waiveReason,
      waiveType,
      undefined,
      { requireTypeComment: true },
    );
  }

  async recordRepayWaiver(
    manager: DataSource['manager'],
    order: Order,
    waiveAmount: number,
    reason: string,
    user: AuthUser,
    waiveType?: WaiverType,
  ): Promise<void> {
    order.waivedAmount = (Number(order.waivedAmount) + waiveAmount).toFixed(2);
    order.waiveReason = reason;
    await manager.save(order);

    await this.activityLogService.log(
      {
        orderId: order.id,
        activityType: OrderActivityType.AMOUNT_WAIVED,
        performedById: user.userId,
        performedByRole: user.role,
        metadata: {
          amount: waiveAmount.toFixed(2),
          reason,
          ...(waiveType ? { waiveType } : {}),
        },
      },
      manager,
    );
  }

  private assertReviewer(user: AuthUser) {
    if (
      user.role !== UserRole.COMPANY_ADMIN &&
      user.role !== UserRole.CASHIER
    ) {
      throw new ForbiddenException(
        'Faqat admin yoki kassir kechish so‘rovini ko‘rib chiqa oladi',
      );
    }
  }

  private toRequestDto(r: WaiverRequest) {
    return {
      id: r.id,
      orderId: r.orderId,
      orderNumber: r.order?.orderNumber ?? null,
      customerName: r.order?.customer?.fullName ?? null,
      customerId: r.order?.customerId ?? null,
      amount: r.amount,
      reason: r.reason,
      waiveType: r.waiveType,
      status: r.status,
      requestedById: r.requestedById,
      requestedByName: r.requestedBy?.fullName ?? null,
      requestedByRole: r.requestedByRole,
      reviewedByName: r.reviewedBy?.fullName ?? null,
      reviewedAt: r.reviewedAt?.toISOString() ?? null,
      rejectReason: r.rejectReason,
      createdAt: r.createdAt.toISOString(),
    };
  }

  private toLiabilityDto(r: StaffLiability) {
    const reviewer = r.waiverRequest?.reviewedBy;
    return {
      id: r.id,
      workerId: r.workerId,
      workerName: r.worker?.fullName ?? null,
      orderId: r.orderId,
      orderNumber: r.order?.orderNumber ?? null,
      customerName: r.order?.customer?.fullName ?? null,
      amount: r.amount,
      penaltyType: r.penaltyType,
      status: r.status,
      settlementMethod: r.settlementMethod,
      settledAt: r.settledAt?.toISOString() ?? null,
      settlementNote: r.settlementNote,
      waiverRequestId: r.waiverRequestId,
      reviewedByName: reviewer?.fullName ?? null,
      reviewedByRole: reviewer?.role ?? null,
      rejectReason: r.waiverRequest?.rejectReason ?? null,
      reviewedAt: r.waiverRequest?.reviewedAt?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
    };
  }
}
