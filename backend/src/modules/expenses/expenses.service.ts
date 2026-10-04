import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Brackets,
  DataSource,
  Repository,
  type SelectQueryBuilder,
} from 'typeorm';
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
import { ExpenseReimbursementService } from './expense-reimbursement.service';
import { LossCaseService } from '../losses/loss-case.service';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import type { RoutedNotification } from '../notifications/notification.types';
import {
  actorLabelUz,
  expenseCategoryLabelUz,
} from '../notifications/notification-actor';
import { formatSom } from '../../common/utils/money.util';
import {
  EXPENSE_NOTIFICATION_TYPES,
  expenseMessageKey,
  expenseRecipients,
  type ExpenseNotifyKind,
} from './expense-notification';
import { NotificationCategory } from '../../common/enums';
import { CompanyPermissionsService } from '../../common/services/company-permissions.service';
import { COMPANY_ACTIONS } from '../../common/permissions/action-permissions';
import { PeriodLockService } from '../../common/services/period-lock.service';
import { FinancialAuditService } from '../../common/services/financial-audit.service';
import { resolveDateRange } from '../../common/utils/date-range.util';
import { AuthUser } from '../../common/interfaces/auth.interface';
import { Expense } from '../../entities/expense.entity';
import { User } from '../../entities/user.entity';
import {
  CreateExpenseDto,
  ExpensesListQueryDto,
  ExpensesSummaryQueryDto,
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
    private readonly permissions: CompanyPermissionsService,
    private readonly notifications: NotificationsService,
    private readonly recipients: NotificationRecipientsService,
    private readonly reimbursements: ExpenseReimbursementService,
    private readonly lossCases: LossCaseService,
  ) {}

  /**
   * Cho'ntak chiqimi o'zgardi — qaytarish taqsimotini qayta yig'adi.
   *
   * Chaqirilmasa taqsimot faqat xodimga PUL BERILGANDA yangilanardi: xodimda
   * ortiqcha to'langan qoldiq tursa ham, yangi tasdiqlangan chiqim
   * «Qaytarilmagan» bo'lib qolaverardi. To'lovchi almashgan bo'lsa ikkala
   * xodimniki ham qayta hisoblanadi.
   */
  private async resyncReimbursements(
    manager: DataSource['manager'],
    companyId: string,
    ...payerIds: (string | null | undefined)[]
  ): Promise<void> {
    const unique = [...new Set(payerIds.filter((id): id is string => !!id))];
    for (const payerId of unique) {
      await this.reimbursements.reallocate(manager, companyId, payerId);
    }
  }

  /**
   * Chiqim bo'yicha xabar yuboradi.
   *
   * Nega navbat (outbox) emas: navbat `order_activity_logs` yozuviga
   * bog'langan, chiqim esa buyurtma hodisasi emas. Shuning uchun bu yerda
   * ham `follow-ups` / `subscriptions` dagi kabi to'g'ridan-to'g'ri
   * yetkaziladi — tranzaksiya YAKUNLANGANDAN keyin.
   */
  private async notifyExpense(
    companyId: string,
    expense: Expense,
    actor: AuthUser,
    kind: ExpenseNotifyKind,
  ): Promise<void> {
    const recipients = expenseRecipients(kind, {
      approverIds:
        kind === 'pending'
          ? await this.recipients.byAction(
              companyId,
              COMPANY_ACTIONS.EXPENSE_APPROVE,
            )
          : [],
      createdById: expense.createdById,
      payerId: expense.payerId,
      actorId: actor.userId,
    });
    if (recipients.length === 0) return;

    const { name: actorName, role: actorRole } =
      await this.recipients.actorById(companyId, actor.userId);
    const payerName = expense.payerId
      ? await this.recipients.nameById(companyId, expense.payerId)
      : null;

    const msgKey = expenseMessageKey(
      kind,
      expense.paidBy === ExpensePaidBy.EMPLOYEE,
    );

    // Bu matn ILOVA ICHIDA ko'rinmaydi (mijoz `data.msg` bo'yicha o'z tilida
    // chizadi), lekin Telegram/push AYNAN shuni yuboradi — shuning uchun xom
    // kod emas, to'liq o'zbekcha nom bo'lishi kerak.
    const actorLabel = actorLabelUz(actorRole, actorName);
    const title =
      kind === 'pending'
        ? 'Chiqim tasdiqlashni kutmoqda'
        : kind === 'approved'
          ? `${actorLabel} chiqimni tasdiqladi`
          : `${actorLabel} chiqimni rad etdi`;

    const body = [
      kind === 'pending' ? `Kiritgan: ${actorLabel}` : null,
      `Turi: ${expenseCategoryLabelUz(expense.category)}`,
      `Summa: ${formatSom(expense.amount)}`,
      kind === 'pending' && payerName
        ? `Cho'ntagidan to'lagan: ${payerName}`
        : null,
      kind === 'rejected' && expense.rejectReason
        ? `Sabab: ${expense.rejectReason}`
        : null,
    ]
      .filter(Boolean)
      .join(' · ');

    const inApp: RoutedNotification[] = recipients.map((recipientId) => ({
      recipientId,
      category: NotificationCategory.SYSTEM,
      type: EXPENSE_NOTIFICATION_TYPES[kind],
      title,
      body,
      data: {
        msg: msgKey,
        expenseId: expense.id,
        // Kutayotgan chiqim — to'g'ridan-to'g'ri navbat tabiga.
        url:
          kind === 'pending'
            ? '/finance/expenses?tab=queue'
            : '/finance/expenses',
        // Xom qiymatlar — nom va formatlash mijoz tilida bo'ladi.
        category: expense.category,
        amount: expense.amount,
        actorRole,
        actorName,
        ...(payerName ? { payer: payerName } : {}),
        ...(kind === 'rejected' && expense.rejectReason
          ? { reason: expense.rejectReason }
          : {}),
      },
    }));

    await this.notifications.deliver(companyId, inApp, [], actor.userId);
  }

  /**
   * Foydalanuvchi chiqimni tasdiqlay oladimi — korxona sozlamasidan
   * (`EXPENSE_APPROVE`). Rahbar har doim, kassir sozlamaga qarab.
   *
   * Bu bitta savol uchta joyda kerak: yaratishda darhol tasdiqlashmi,
   * tahrir/o'chirish huquqi va mijozga qaytadigan `canModify` bayrog'i.
   */
  private canApprove(user: AuthUser, companyId: string): Promise<boolean> {
    return this.permissions.can(
      companyId,
      user.userId,
      user.role,
      COMPANY_ACTIONS.EXPENSE_APPROVE,
    );
  }

  /** Chiqim audit snapshoti (asosiy maydonlar). */
  private expenseSnapshot(e: Expense): Record<string, unknown> {
    return {
      amount: e.amount,
      category: e.category,
      status: e.status,
      paidBy: e.paidBy,
      payerId: e.payerId,
      sourcePlaceId: e.sourcePlaceId,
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
      LedgerService.deriveFromExpense(
        expense,
        await this.ledgerService.placeKind(manager, expense.sourcePlaceId),
      ),
      { createdById: userId },
    );
  }

  /**
   * Korxona puli qayerdan to'landi. Faqat kassadan to'langanda ma'noli
   * (xodim cho'ntagidan to'langanda — yo'q) va faqat o'zi boshqaradigan joy:
   * aks holda kassir rahbarning kartasidan to'lagan bo'lib yozib qo'yardi.
   */
  private async resolveSource(
    sourcePlaceId: string | null | undefined,
    paidBy: ExpensePaidBy,
    user: AuthUser,
    companyId: string,
  ): Promise<string | null> {
    if (paidBy !== ExpensePaidBy.COMPANY_CASH || !sourcePlaceId) return null;
    await this.ledgerService.assertUsableSource(
      this.dataSource.manager,
      companyId,
      sourcePlaceId,
      user,
    );
    return sourcePlaceId;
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
   * Oylik/bonus chiqimi — «Ish haqi» modulining yozuvi, bu sahifaniki emas.
   *
   * U `payroll.expense_id` / `payroll_adjustments.expense_id` bilan bog'langan
   * va bog'lanish `SET NULL`. Ya'ni shu ro'yxatdan o'chirilsa, defterdagi
   * hisoblash teskari bo'lib, payroll esa `finalized` bo'lib qolar edi —
   * jimgina buziladigan holat. Shuning uchun tahrir/o'chirish shu yerda
   * to'siladi.
   */
  private assertNotPayrollExpense(expense: Expense) {
    if (expense.category === ExpenseCategory.SALARY) {
      throw new BadRequestException(
        'Ish haqi chiqimi «Ish haqi» bo‘limidan boshqariladi — bu yerdan o‘zgartirib bo‘lmaydi.',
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
    // Field rolda kassa yo'q — u faqat o'z cho'ntagidan to'laydi. Formada
    // tanlov o'chirilgan, lekin himoya so'rovda bo'lishi kerak.
    const paidBy = isField
      ? ExpensePaidBy.EMPLOYEE
      : (dto.paidBy ?? ExpensePaidBy.COMPANY_CASH);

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

  /**
   * Chiqim qo'shish.
   *
   * Tasdiqlash huquqi bor odam (rahbar, sozlamada — kassir) yozsa chiqim
   * DARHOL tasdiqlanadi: aks holda kassadan pul chiqib ketgan, hisobda esa
   * yo'q bo'lardi va kun yopishda kassa kamomad ko'rsatardi. Qolganlar uchun
   * — `pending`.
   */
  async create(dto: CreateExpenseDto, user: AuthUser) {
    this.assertNotManualSalary(dto.category);
    const companyId = this.tenantService.requireCompanyId();
    const spentAt = dto.spentAt ? new Date(dto.spentAt) : new Date();
    await this.periodLock.assertOpen(spentAt, 'chiqim');
    const selfApproves = await this.canApprove(user, companyId);
    const { paidBy, payerId } = await this.resolvePaidBy(dto, user, companyId);
    const sourcePlaceId = await this.resolveSource(dto.sourcePlaceId, paidBy, user, companyId);
    // Tovon buyumga bog'langan bo'lsa — uni YO'QOTISH ISHIGA ham bog'laymiz.
    // Aks holda chiqim «Chiqimlar» sahifasidan yozilganda ish bo'yicha
    // ko'rinmay qolar va tergov «tovon berilmagan» bo'lib turaverardi.
    const lossCaseId = dto.orderItemId
      ? await this.lossCases.findCaseIdForItem(companyId, dto.orderItemId)
      : null;

    const saved = await this.dataSource.transaction(async (manager) => {
      const expense = await manager.save(
        manager.create(Expense, {
          companyId,
          amount: dto.amount.toFixed(2),
          category: dto.category,
          note: dto.note?.trim() || null,
          orderItemId: dto.orderItemId ?? null,
          lossCaseId,
          receiptUrl: dto.receiptUrl?.trim() || null,
          spentAt,
          status: selfApproves ? ExpenseStatus.APPROVED : ExpenseStatus.PENDING,
          paidBy,
          payerId,
          sourcePlaceId,
          reimbursedAt: null,
          reimbursedAmount: '0.00',
          reimbursementPaymentId: null,
          createdById: user.userId,
          createdByRole: user.role,
          reviewedById: selfApproves ? user.userId : null,
          reviewedAt: selfApproves ? new Date() : null,
        }),
      );
      // Darhol tasdiqlangan bo'lsa — darhol defterga (aks holda PENDING, no-op).
      await this.syncExpenseLedger(manager, expense, user.userId);
      if (expense.status === ExpenseStatus.APPROVED) {
        await this.resyncReimbursements(manager, companyId, expense.payerId);
      }
      // Moliyaviy yozuvning paydo bo'lishi ham izsiz qolmasin.
      await this.audit.record(
        {
          entityType: FinancialAuditEntityType.EXPENSE,
          entityId: expense.id,
          action: FinancialAuditAction.CREATE,
          actor: user,
          snapshot: this.expenseSnapshot(expense),
        },
        manager,
      );
      return expense;
    });
    // Tasdiq kutayotgan chiqim ko'rinmay qolmasin: ilgari uni faqat
    // dashboardga tasodifan ko'z tushgan odam sezardi.
    if (saved.status === ExpenseStatus.PENDING) {
      await this.notifyExpense(companyId, saved, user, 'pending');
    }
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
    const canApprove = await this.canApprove(user, companyId);
    this.assertCanModify(expense, user, canApprove);

    if (Number(expense.reimbursedAmount) > 0) {
      throw new BadRequestException(
        "Xodimga qaytarilgan chiqimni tahrirlab bo'lmaydi. Avval qaytarish to‘lovini bekor qiling.",
      );
    }

    // Yopilgan kunga tegib bo'lmaydi (joriy kun ham, ko'chiriladigan yangi kun ham).
    await this.periodLock.assertOpen(expense.spentAt, 'chiqim');
    if (dto.spentAt !== undefined) {
      await this.periodLock.assertOpen(new Date(dto.spentAt), 'chiqim');
    }

    const before = this.expenseSnapshot(expense);
    // To'lovchi almashishi mumkin — eskisining hisobi ham qayta yig'ilsin.
    const previousPayerId = expense.payerId;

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
    if (dto.sourcePlaceId !== undefined || expense.paidBy !== ExpensePaidBy.COMPANY_CASH) {
      expense.sourcePlaceId = await this.resolveSource(
        dto.sourcePlaceId !== undefined ? dto.sourcePlaceId : expense.sourcePlaceId,
        expense.paidBy,
        user,
        companyId,
      );
    }

    // Yaratuvchi rad etilgan chiqimni tahrirlasa — qayta ko'rib chiqishga qaytadi
    if (!canApprove && expense.status === ExpenseStatus.REJECTED) {
      expense.status = ExpenseStatus.PENDING;
      expense.reviewedById = null;
      expense.reviewedAt = null;
      expense.rejectReason = null;
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.save(expense);
      // Summa/usul/holat o'zgargan bo'lsa — defter yozuvini moslaymiz.
      await this.syncExpenseLedger(manager, expense, user.userId);
      await this.resyncReimbursements(
        manager,
        companyId,
        previousPayerId,
        expense.payerId,
      );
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
    this.assertCanModify(expense, user, await this.canApprove(user, companyId));
    if (Number(expense.reimbursedAmount) > 0) {
      throw new BadRequestException(
        "Xodimga qaytarilgan chiqimni o'chirib bo'lmaydi. Avval qaytarish to‘lovini bekor qiling.",
      );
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
      const payerId = expense.payerId;
      await manager.remove(expense);
      await this.resyncReimbursements(manager, companyId, payerId);
    });
    return { id };
  }

  /**
   * Tasdiqlash huquqi bor odam — istalgan chiqimni (o'z tasdig'ini o'zi
   * tuzatishi ham kerak). Yaratuvchi — o'zinikini, faqat tasdiqlanmagan
   * (pending/rejected) holatda.
   */
  private assertCanModify(
    expense: Expense,
    user: AuthUser,
    canApprove: boolean,
  ) {
    this.assertNotPayrollExpense(expense);
    if (canApprove) return;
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
      // Navbat ko'rinishida eng uzoq kutgani tepada bo'lishi kerak, oddiy
      // ro'yxatda esa eng yangisi — shuning uchun yo'nalish so'rovdan.
      .orderBy('e.created_at', query.sortOrder === 'asc' ? 'ASC' : 'DESC')
      .limit(limit)
      .offset(skip)
      .getRawMany<Record<string, unknown>>();

    const canApprove = await this.canApprove(user, companyId);
    const data = rows.map((r) => this.mapRaw(r, user, canApprove));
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
    // Ruxsat `ActionPermissionGuard` da (`EXPENSE_APPROVE`) tekshiriladi —
    // rollar korxona sozlamasidan keladi, shuning uchun bu yerda qotirilmaydi.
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
      await this.resyncReimbursements(manager, companyId, expense.payerId);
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
    await this.notifyExpense(
      companyId,
      expense,
      user,
      status === ExpenseStatus.APPROVED ? 'approved' : 'rejected',
    );
    return this.findOneMapped(id, user);
  }

  /**
   * Sidebar badge'i uchun tasdiq kutayotganlar soni.
   *
   * Jamlanmadan alohida: badge har sahifada so'raladi, jamlanma esa to'rtta
   * agregat so'rov qiladi. Bu yerda bitta COUNT yetarli.
   */
  async pendingCount(): Promise<{ count: number }> {
    const companyId = this.tenantService.requireCompanyId();
    const count = await this.expenseRepo.count({
      where: { companyId, status: ExpenseStatus.PENDING },
    });
    return { count };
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

  /**
   * Moliya «Chiqim» sahifasi jamlanmasi.
   *
   * Sana oralig'i berilsa kartalar ham RO'YXAT bilan bir davrni ko'rsatadi —
   * ilgari jadval filtrlanardi-yu, tepadagi «Chiqimlar» kartasi butun tarix
   * bo'yicha summa ko'rsatib turardi.
   */
  async getSummary(query: ExpensesSummaryQueryDto = {}) {
    const companyId = this.tenantService.requireCompanyId();
    const range = resolveDateRange(query);
    // Uch karta ham bitta davrni ko'rsatadi — biri jadval bilan, ikkinchisi
    // butun tarix bo'yicha bo'lsa raqamlarni solishtirib bo'lmaydi.
    const applyRange = (
      qb: SelectQueryBuilder<Expense>,
    ): SelectQueryBuilder<Expense> =>
      range
        ? qb.andWhere('e.spent_at BETWEEN :dateFrom AND :dateTo', {
            dateFrom: range.from,
            dateTo: range.to,
          })
        : qb;

    const [approvedRow, pendingRow, categoryRows, unreimbursedRow] =
      await Promise.all([
        applyRange(
          this.expenseRepo
            .createQueryBuilder('e')
            .select('COALESCE(SUM(CAST(e.amount AS DECIMAL)), 0)', 'total')
            .where('e.company_id = :companyId', { companyId })
            .andWhere('e.status = :status', { status: ExpenseStatus.APPROVED }),
        ).getRawOne<{ total: string }>(),
        applyRange(
          this.expenseRepo
            .createQueryBuilder('e')
            .select('COALESCE(SUM(CAST(e.amount AS DECIMAL)), 0)', 'total')
            .addSelect('COUNT(*)', 'count')
            .where('e.company_id = :companyId', { companyId })
            .andWhere('e.status = :status', { status: ExpenseStatus.PENDING }),
        ).getRawOne<{ total: string; count: string }>(),
        applyRange(
          this.expenseRepo
            .createQueryBuilder('e')
            .select('e.category', 'category')
            .addSelect('COALESCE(SUM(CAST(e.amount AS DECIMAL)), 0)', 'total')
            .where('e.company_id = :companyId', { companyId })
            .andWhere('e.status = :status', { status: ExpenseStatus.APPROVED }),
        )
          .groupBy('e.category')
          .getRawMany<{ category: string; total: string }>(),
        applyRange(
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
            .andWhere('e.reimbursed_at IS NULL'),
        ).getRawOne<{ total: string; count: string }>(),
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
    if (!row) return null;
    return this.mapRaw(row, user, await this.canApprove(user, companyId));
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
      'e.source_place_id AS "sourcePlaceId"',
      'e.reimbursed_at AS "reimbursedAt"',
      'e.reimbursed_amount AS "reimbursedAmount"',
      // Shu xarajatni YOPISH uchun qancha berish kerak. Qaytarish eng
      // eskisidan taqsimlanadi (`ExpenseReimbursementService.reallocate`:
      // spent_at, created_at), ya'ni faqat shu qatorning qoldig'ini bersa
      // pul undan OLDINGI xarajatga tushardi va bosilgan qator «kutilmoqda»
      // bo'lib qolaverardi. Shuning uchun — shu tartibda undan oldingi va
      // o'zining qolgan summasi yig'indisi.
      `CASE WHEN e.paid_by = 'employee' AND e.status = 'approved'
            AND e.reimbursed_at IS NULL AND e.payer_id IS NOT NULL THEN (
         SELECT COALESCE(SUM(GREATEST(
                  CAST(x.amount AS DECIMAL)
                  - CAST(COALESCE(x.reimbursed_amount, 0) AS DECIMAL), 0)), 0)
           FROM expenses x
          WHERE x.company_id = e.company_id
            AND x.payer_id = e.payer_id
            AND x.paid_by = 'employee'
            AND x.status = 'approved'
            AND x.reimbursed_at IS NULL
            AND (x.spent_at, x.created_at) <= (e.spent_at, e.created_at)
       ) END AS "reimburseToClose"`,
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

  private mapRaw(
    r: Record<string, unknown>,
    user: AuthUser,
    canApprove: boolean,
  ) {
    const status = r.status as ExpenseStatus;
    const isMine = r.createdById === user.userId;
    // Oylik chiqimi «Ish haqi» modulining yozuvi — bu yerdan tegilmaydi.
    const isPayroll = r.category === ExpenseCategory.SALARY;
    const canModify =
      !isPayroll &&
      (canApprove || (isMine && status !== ExpenseStatus.APPROVED));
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
      sourcePlaceId: (r.sourcePlaceId as string) ?? null,
      payerName: (r.payerName as string) ?? null,
      reimbursedAt: (r.reimbursedAt as Date) ?? null,
      // Qisman qaytarilgan cho'ntak chiqimi — ro'yxatdagi «Qaytarish»
      // tugmasi QOLGAN summani taklif qiladi.
      reimbursedAmount: Number(r.reimbursedAmount ?? 0).toFixed(2),
      reimburseToClose:
        r.reimburseToClose == null ? null : Number(r.reimburseToClose).toFixed(2),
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
