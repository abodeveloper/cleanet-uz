import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, DataSource, Repository } from 'typeorm';
import { TenantService } from '../../common/services/tenant.service';
import {
  buildPaginatedResult,
  resolvePagination,
} from '../../common/dto/pagination.dto';
import {
  ExpenseStatus,
  ExpenseCategory,
  ExpensePaidBy,
  FinancialAuditAction,
  FinancialAuditEntityType,
  LedgerRefType,
  UserRole,
} from '../../common/enums';
import { LedgerService } from '../ledger/ledger.service';
import { PeriodLockService } from '../../common/services/period-lock.service';
import { FinancialAuditService } from '../../common/services/financial-audit.service';
import { resolveDateRange } from '../../common/utils/date-range.util';
import { AuthUser } from '../../common/interfaces/auth.interface';
import { Expense } from '../../entities/expense.entity';
import { User } from '../../entities/user.entity';
import {
  CreateExpenseDto,
  ExpensesListQueryDto,
  RejectExpenseDto,
  UpdateExpenseDto,
} from './dto/expense.dto';

const FIELD_ROLES: UserRole[] = [
  UserRole.DRIVER,
  UserRole.WASHER,
  UserRole.PACKAGER,
  UserRole.ON_SITE_WASHER,
];

@Injectable()
export class ExpensesService {
  constructor(
    @InjectRepository(Expense)
    private readonly expenseRepo: Repository<Expense>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly tenantService: TenantService,
    private readonly dataSource: DataSource,
    private readonly ledgerService: LedgerService,
    private readonly periodLock: PeriodLockService,
    private readonly audit: FinancialAuditService,
  ) {}

  /** Chiqim audit snapshoti (asosiy maydonlar). */
  private expenseSnapshot(e: Expense): Record<string, unknown> {
    return {
      amount: e.amount,
      category: e.category,
      status: e.status,
      paidBy: e.paidBy,
      payerId: e.payerId,
      spentAt: e.spentAt,
      note: e.note,
    };
  }

  /**
   * Chiqimning defter yozuvini joriy holatiga moslaydi: avval shu chiqimga oid
   * yozuvlarni teskari qiladi (net 0), so'ng APPROVED bo'lsa qayta yozadi.
   * Yaratish/tasdiqlash/tahrirda ishlatiladi (idempotent).
   */
  private async syncExpenseLedger(
    manager: DataSource['manager'],
    expense: Expense,
    userId?: string | null,
  ): Promise<void> {
    await this.ledgerService.reverseByRef(
      manager,
      LedgerRefType.EXPENSE,
      expense.id,
      { createdById: userId, note: 'Chiqim yangilandi (teskari)' },
    );
    await this.ledgerService.postSource(
      manager,
      LedgerService.deriveFromExpense(expense),
      { createdById: userId },
    );
  }

  /** Ish haqi faqat oylik yopish / xodim hisobi orqali — qo'lda chiqim emas. */
  private assertNotManualSalary(category: string | undefined) {
    if (category === ExpenseCategory.SALARY) {
      throw new BadRequestException(
        'Ish haqini chiqim sifatida yozmang. Avval «Ish haqi»da davrni yoping, so‘ng «Xodim hisoblari»dan to‘lang.',
      );
    }
  }

  /**
   * paidBy / payerId ni aniqlaydi.
   * Field rollar: default employee (o'zi to'lagan).
   * Admin/kassir: default company_cash; employee tanlansa — payerId shart.
   */
  private async resolvePaidBy(
    dto: { paidBy?: ExpensePaidBy; payerId?: string | null },
    user: AuthUser,
    companyId: string,
  ): Promise<{ paidBy: ExpensePaidBy; payerId: string | null }> {
    const isField = FIELD_ROLES.includes(user.role);
    const paidBy =
      dto.paidBy ??
      (isField ? ExpensePaidBy.EMPLOYEE : ExpensePaidBy.COMPANY_CASH);

    if (paidBy === ExpensePaidBy.COMPANY_CASH) {
      return { paidBy, payerId: null };
    }

    // Field rollar: doim o'zi. Admin/kassir: qaysi xodimni aniq tanlashi shart.
    if (!isField && !dto.payerId) {
      throw new BadRequestException("Qaysi xodim to'laganini tanlang");
    }

    const payerId = dto.payerId ?? user.userId;
    if (isField && payerId !== user.userId) {
      throw new ForbiddenException(
        "Faqat o'zingiz to'lagan chiqimni yozishingiz mumkin",
      );
    }

    const payer = await this.userRepo.findOne({
      where: { id: payerId, companyId },
      select: ['id'],
    });
    if (!payer) {
      throw new BadRequestException("To'lovchi xodim topilmadi");
    }

    return { paidBy, payerId };
  }

  /** Chiqim qo'shish. Admin — darrov tasdiqlangan, boshqalar — kutilmoqda. */
  async create(dto: CreateExpenseDto, user: AuthUser) {
    this.assertNotManualSalary(dto.category);
    const companyId = this.tenantService.requireCompanyId();
    const spentAt = dto.spentAt ? new Date(dto.spentAt) : new Date();
    await this.periodLock.assertOpen(spentAt, 'chiqim');
    const isAdmin = user.role === UserRole.COMPANY_ADMIN;
    const { paidBy, payerId } = await this.resolvePaidBy(dto, user, companyId);

    const saved = await this.dataSource.transaction(async (manager) => {
      const expense = await manager.save(
        manager.create(Expense, {
          companyId,
          amount: dto.amount.toFixed(2),
          category: dto.category,
          note: dto.note?.trim() || null,
          receiptUrl: dto.receiptUrl?.trim() || null,
          spentAt,
          status: isAdmin ? ExpenseStatus.APPROVED : ExpenseStatus.PENDING,
          paidBy,
          payerId,
          reimbursedAt: null,
          reimbursedAmount: '0.00',
          reimbursementPaymentId: null,
          createdById: user.userId,
          createdByRole: user.role,
          reviewedById: isAdmin ? user.userId : null,
          reviewedAt: isAdmin ? new Date() : null,
        }),
      );
      // Admin darhol tasdiqlaganda — darhol defterga (aks holda PENDING, no-op).
      await this.syncExpenseLedger(manager, expense, user.userId);
      return expense;
    });
    return this.findOneMapped(saved.id, user);
  }

  async update(id: string, dto: UpdateExpenseDto, user: AuthUser) {
    this.assertNotManualSalary(dto.category);
    const companyId = this.tenantService.requireCompanyId();
    const expense = await this.expenseRepo.findOne({
      where: { id, companyId },
    });
    if (!expense) {
      throw new NotFoundException('Chiqim topilmadi');
    }
    this.assertCanModify(expense, user);

    if (expense.reimbursedAt) {
      throw new BadRequestException("Qaytarilgan chiqimni tahrirlab bo'lmaydi");
    }

    // Yopilgan kunga tegib bo'lmaydi (joriy kun ham, ko'chiriladigan yangi kun ham).
    await this.periodLock.assertOpen(expense.spentAt, 'chiqim');
    if (dto.spentAt !== undefined) {
      await this.periodLock.assertOpen(new Date(dto.spentAt), 'chiqim');
    }

    const before = this.expenseSnapshot(expense);

    if (dto.amount !== undefined) expense.amount = dto.amount.toFixed(2);
    if (dto.category !== undefined) expense.category = dto.category;
    if (dto.note !== undefined) expense.note = dto.note.trim() || null;
    if (dto.receiptUrl !== undefined) {
      expense.receiptUrl = dto.receiptUrl.trim() || null;
    }
    if (dto.spentAt !== undefined) expense.spentAt = new Date(dto.spentAt);

    if (dto.paidBy !== undefined || dto.payerId !== undefined) {
      const resolved = await this.resolvePaidBy(
        {
          paidBy: dto.paidBy ?? expense.paidBy,
          payerId: dto.payerId !== undefined ? dto.payerId : expense.payerId,
        },
        user,
        companyId,
      );
      expense.paidBy = resolved.paidBy;
      expense.payerId = resolved.payerId;
    }

    // Yaratuvchi rad etilgan chiqimni tahrirlasa — qayta ko'rib chiqishga qaytadi
    const isAdmin = user.role === UserRole.COMPANY_ADMIN;
    if (!isAdmin && expense.status === ExpenseStatus.REJECTED) {
      expense.status = ExpenseStatus.PENDING;
      expense.reviewedById = null;
      expense.reviewedAt = null;
      expense.rejectReason = null;
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.save(expense);
      // Summa/usul/holat o'zgargan bo'lsa — defter yozuvini moslaymiz.
      await this.syncExpenseLedger(manager, expense, user.userId);
      await this.audit.record(
        {
          entityType: FinancialAuditEntityType.EXPENSE,
          entityId: expense.id,
          action: FinancialAuditAction.UPDATE,
          actor: user,
          snapshot: {
            before,
            after: this.expenseSnapshot(expense),
          },
        },
        manager,
      );
    });
    return this.findOneMapped(id, user);
  }

  async remove(id: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const expense = await this.expenseRepo.findOne({
      where: { id, companyId },
    });
    if (!expense) {
      throw new NotFoundException('Chiqim topilmadi');
    }
    this.assertCanModify(expense, user);
    if (expense.reimbursedAt) {
      throw new BadRequestException("Qaytarilgan chiqimni o'chirib bo'lmaydi");
    }
    await this.periodLock.assertOpen(expense.spentAt, 'chiqim');
    const snapshot = this.expenseSnapshot(expense);
    await this.dataSource.transaction(async (manager) => {
      // Tasdiqlangan chiqim defterda edi — teskari qilamiz, so'ng o'chiramiz.
      await this.ledgerService.reverseByRef(
        manager,
        LedgerRefType.EXPENSE,
        expense.id,
        { createdById: user.userId, note: "Chiqim o'chirildi (teskari)" },
      );
      // Audit: o'chirilgan yozuv snapshoti tarixda qoladi.
      await this.audit.record(
        {
          entityType: FinancialAuditEntityType.EXPENSE,
          entityId: expense.id,
          action: FinancialAuditAction.DELETE,
          actor: user,
          snapshot,
        },
        manager,
      );
      await manager.remove(expense);
    });
    return { id };
  }

  /**
   * Admin — istalgan chiqimni. Yaratuvchi — o'zinikini, faqat tasdiqlanmagan
   * (pending/rejected) holatda.
   */
  private assertCanModify(expense: Expense, user: AuthUser) {
    if (user.role === UserRole.COMPANY_ADMIN) return;
    const isMine = expense.createdById === user.userId;
    if (isMine && expense.status !== ExpenseStatus.APPROVED) return;
    throw new ForbiddenException("Bu chiqimni o'zgartirishga ruxsat yo'q");
  }

  async list(query: ExpensesListQueryDto, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const { page, limit, skip } = resolvePagination(query);

    const qb = this.expenseRepo
      .createQueryBuilder('e')
      .leftJoin('e.createdBy', 'createdBy')
      .leftJoin('e.reviewedBy', 'reviewedBy')
      .leftJoin('e.payer', 'payer')
      .where('e.company_id = :companyId', { companyId });

    // Field rollar faqat o'zining chiqimlarini ko'radi
    if (FIELD_ROLES.includes(user.role)) {
      qb.andWhere('e.created_by_id = :userId', { userId: user.userId });
    }

    if (query.status) {
      qb.andWhere('e.status = :status', { status: query.status });
    }
    if (query.category) {
      qb.andWhere('e.category = :category', { category: query.category });
    }

    const dateRange = resolveDateRange(query);
    if (dateRange) {
      qb.andWhere('e.spent_at BETWEEN :dateFrom AND :dateTo', {
        dateFrom: dateRange.from,
        dateTo: dateRange.to,
      });
    }

    if (query.search?.trim()) {
      const pattern = `%${query.search.trim()}%`;
      qb.andWhere(
        new Brackets((sub) => {
          sub
            .where('e.note ILIKE :pattern', { pattern })
            .orWhere('createdBy.full_name ILIKE :pattern', { pattern })
            .orWhere('payer.full_name ILIKE :pattern', { pattern });
        }),
      );
    }

    const total = await qb.getCount();

    const rows = await qb
      .select(this.rawColumns())
      .orderBy('e.created_at', 'DESC')
      .limit(limit)
      .offset(skip)
      .getRawMany<Record<string, unknown>>();

    const data = rows.map((r) => this.mapRaw(r, user));
    return buildPaginatedResult(data, total, page, limit);
  }

  async approve(id: string, user: AuthUser) {
    return this.review(id, user, ExpenseStatus.APPROVED);
  }

  async reject(id: string, dto: RejectExpenseDto, user: AuthUser) {
    return this.review(id, user, ExpenseStatus.REJECTED, dto.reason);
  }

  private async review(
    id: string,
    user: AuthUser,
    status: ExpenseStatus.APPROVED | ExpenseStatus.REJECTED,
    reason?: string,
  ) {
    if (user.role !== UserRole.COMPANY_ADMIN) {
      throw new ForbiddenException('Faqat admin tasdiqlashi mumkin');
    }
    const companyId = this.tenantService.requireCompanyId();
    const expense = await this.expenseRepo.findOne({
      where: { id, companyId },
    });
    if (!expense) {
      throw new NotFoundException('Chiqim topilmadi');
    }
    if (expense.status !== ExpenseStatus.PENDING) {
      throw new BadRequestException("Bu chiqim allaqachon ko'rib chiqilgan");
    }
    // Tasdiqlash/rad etish shu kun hisobiga ta'sir qiladi — yopilgan bo'lsa bloklaymiz.
    await this.periodLock.assertOpen(expense.spentAt, 'chiqim');

    expense.status = status;
    expense.reviewedById = user.userId;
    expense.reviewedAt = new Date();
    expense.rejectReason =
      status === ExpenseStatus.REJECTED ? reason?.trim() || null : null;

    await this.dataSource.transaction(async (manager) => {
      await manager.save(expense);
      // APPROVED bo'lsa defterga yoziladi; REJECTED bo'lsa derive null (no-op).
      await this.syncExpenseLedger(manager, expense, user.userId);
      await this.audit.record(
        {
          entityType: FinancialAuditEntityType.EXPENSE,
          entityId: expense.id,
          action:
            status === ExpenseStatus.APPROVED
              ? FinancialAuditAction.APPROVE
              : FinancialAuditAction.REJECT,
          actor: user,
          note: reason ?? null,
          snapshot: this.expenseSnapshot(expense),
        },
        manager,
      );
    });
    return this.findOneMapped(id, user);
  }

  /** Admin/kassir/operator: «Xodim to'ladi» uchun faol xodimlar. */
  async listPayers() {
    const companyId = this.tenantService.requireCompanyId();
    return this.userRepo.find({
      where: { companyId, isActive: true },
      select: ['id', 'fullName', 'role'],
      order: { fullName: 'ASC' },
    });
  }

  /** Moliya "Chiqim" sahifasi jamlanmasi (admin/operator). */
  async getSummary() {
    const companyId = this.tenantService.requireCompanyId();

    const [approvedRow, pendingRow, categoryRows, unreimbursedRow] =
      await Promise.all([
        this.expenseRepo
          .createQueryBuilder('e')
          .select('COALESCE(SUM(CAST(e.amount AS DECIMAL)), 0)', 'total')
          .where('e.company_id = :companyId', { companyId })
          .andWhere('e.status = :status', { status: ExpenseStatus.APPROVED })
          .getRawOne<{ total: string }>(),
        this.expenseRepo
          .createQueryBuilder('e')
          .select('COALESCE(SUM(CAST(e.amount AS DECIMAL)), 0)', 'total')
          .addSelect('COUNT(*)', 'count')
          .where('e.company_id = :companyId', { companyId })
          .andWhere('e.status = :status', { status: ExpenseStatus.PENDING })
          .getRawOne<{ total: string; count: string }>(),
        this.expenseRepo
          .createQueryBuilder('e')
          .select('e.category', 'category')
          .addSelect('COALESCE(SUM(CAST(e.amount AS DECIMAL)), 0)', 'total')
          .where('e.company_id = :companyId', { companyId })
          .andWhere('e.status = :status', { status: ExpenseStatus.APPROVED })
          .groupBy('e.category')
          .getRawMany<{ category: string; total: string }>(),
        this.expenseRepo
          .createQueryBuilder('e')
          .select(
            `COALESCE(SUM(
              GREATEST(
                CAST(e.amount AS DECIMAL) - CAST(COALESCE(e.reimbursed_amount, 0) AS DECIMAL),
                0
              )
            ), 0)`,
            'total',
          )
          .addSelect('COUNT(*)', 'count')
          .where('e.company_id = :companyId', { companyId })
          .andWhere('e.status = :status', { status: ExpenseStatus.APPROVED })
          .andWhere('e.paid_by = :paidBy', { paidBy: ExpensePaidBy.EMPLOYEE })
          .andWhere('e.reimbursed_at IS NULL')
          .getRawOne<{ total: string; count: string }>(),
      ]);

    return {
      totalApproved: Number(approvedRow?.total ?? 0).toFixed(2),
      pendingAmount: Number(pendingRow?.total ?? 0).toFixed(2),
      pendingCount: Number(pendingRow?.count ?? 0),
      unreimbursedAmount: Number(unreimbursedRow?.total ?? 0).toFixed(2),
      unreimbursedCount: Number(unreimbursedRow?.count ?? 0),
      byCategory: categoryRows.map((r) => ({
        category: r.category,
        total: Number(r.total).toFixed(2),
      })),
    };
  }

  private async findOneMapped(id: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const row = await this.expenseRepo
      .createQueryBuilder('e')
      .leftJoin('e.createdBy', 'createdBy')
      .leftJoin('e.reviewedBy', 'reviewedBy')
      .leftJoin('e.payer', 'payer')
      .where('e.id = :id', { id })
      .andWhere('e.company_id = :companyId', { companyId })
      .select(this.rawColumns())
      .getRawOne<Record<string, unknown>>();
    return row ? this.mapRaw(row, user) : null;
  }

  private rawColumns(): string[] {
    return [
      'e.id AS id',
      'e.amount AS amount',
      'e.category AS category',
      'e.note AS note',
      'e.receipt_url AS "receiptUrl"',
      'e.spent_at AS "spentAt"',
      'e.status AS status',
      'e.paid_by AS "paidBy"',
      'e.payer_id AS "payerId"',
      'e.reimbursed_at AS "reimbursedAt"',
      'e.reject_reason AS "rejectReason"',
      'e.created_by_id AS "createdById"',
      'e.created_by_role AS "createdByRole"',
      'e.created_at AS "createdAt"',
      'e.reviewed_at AS "reviewedAt"',
      'createdBy.full_name AS "createdByName"',
      'reviewedBy.full_name AS "reviewedByName"',
      'payer.full_name AS "payerName"',
    ];
  }

  private mapRaw(r: Record<string, unknown>, user: AuthUser) {
    const status = r.status as ExpenseStatus;
    const isAdmin = user.role === UserRole.COMPANY_ADMIN;
    const isMine = r.createdById === user.userId;
    const canModify = isAdmin || (isMine && status !== ExpenseStatus.APPROVED);
    return {
      id: r.id as string,
      amount: Number(r.amount).toFixed(2),
      category: r.category as string,
      note: (r.note as string) ?? null,
      receiptUrl: (r.receiptUrl as string) ?? null,
      spentAt: r.spentAt as Date,
      status: status as string,
      paidBy: (r.paidBy as string) ?? ExpensePaidBy.COMPANY_CASH,
      payerId: (r.payerId as string) ?? null,
      payerName: (r.payerName as string) ?? null,
      reimbursedAt: (r.reimbursedAt as Date) ?? null,
      rejectReason: (r.rejectReason as string) ?? null,
      createdByRole: (r.createdByRole as string) ?? null,
      createdByName: (r.createdByName as string) ?? null,
      reviewedByName: (r.reviewedByName as string) ?? null,
      reviewedAt: (r.reviewedAt as Date) ?? null,
      createdAt: r.createdAt as Date,
      canModify,
    };
  }
}
