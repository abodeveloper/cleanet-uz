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
  In,
  IsNull,
  Not,
  Repository,
  type SelectQueryBuilder,
} from 'typeorm';
import { assertMoneyNotInFuture } from '../../common/utils/money-date.util';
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
  LedgerAccount,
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
import { LedgerEntry } from '../../entities/ledger-entry.entity';
import { MoneyPlace } from '../../entities/money-place.entity';
import { canManagePlace, isCashierHeld } from '../ledger/money-place-rules';
import { User } from '../../entities/user.entity';
import { isPayrollStaff } from '../../common/settings/role-pay';
import {
  CreateExpenseDto,
  ExpensesListQueryDto,
  ExpensesSummaryQueryDto,
  RejectExpenseDto,
  UpdateExpenseDto,
} from './dto/expense.dto';

export const FIELD_ROLES: UserRole[] = [
  UserRole.DRIVER,
  UserRole.WASHER,
  UserRole.PACKAGER,
  UserRole.ON_SITE_WASHER,
];

/** Kassadan berilishini kutayotgan chiqim. Tur ANIQ: tursiz ro'yxat build tartibiga qarab `never` bo'lib yiqilardi. */
type CashAckRow = {
  id: string;
  amount: string;
  category: ExpenseCategory;
  note: string | null;
  spentAt: Date;
  sourcePlaceId: string | null;
  createdById: string | null;
  createdByName: string | null;
  canAck: boolean;
};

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
          : kind === 'cash_ack'
            ? await this.cashAckRecipients(companyId, expense.sourcePlaceId)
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
      kind === 'cash_ack'
        ? 'Kassadan pul berilganini tasdiqlang'
        : kind === 'pending'
        ? 'Chiqim tasdiqlashni kutmoqda'
        : kind === 'approved'
          ? `${actorLabel} chiqimni tasdiqladi`
          : `${actorLabel} chiqimni rad etdi`;

    const body = [
      kind === 'pending' ? `Kiritgan: ${actorLabel}` : null,
      kind === 'cash_ack' ? `Yozdi: ${actorLabel}` : null,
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
          kind === 'cash_ack'
            ? '/finance/cashboxes'
            : kind === 'pending'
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

  /**
   * Odam shu kassaning pulini HAQIQATAN ushlab turadimi — ya'ni pulni o'zi
   * bera oladimi (`docs/agents/money/cash-model.md`, 2-qoida). Kassani boshqaradi
   * va u kassir ishlaydigan umumiy kassa emas (rahbar uchun, `isCashierHeld`).
   * Ushlab turgan odam yozsa — pul darhol chiqadi; boshqa odam yozsa — u
   * «Pul berildi» deguncha chiqmagan hisoblanadi.
   */
  private async holdsCash(
    manager: DataSource['manager'],
    companyId: string,
    placeId: string,
    user: Pick<AuthUser, 'userId' | 'role'>,
  ): Promise<boolean> {
    const place = await manager.findOne(MoneyPlace, {
      where: { id: placeId, companyId },
      select: { id: true, kind: true, userId: true },
    });
    if (!place || !canManagePlace(place, user)) return false;
    // Rahbar sexdagi umumiy kassaning pulini ushlab turmaydi (0-qoida).
    return !isCashierHeld(place, user);
  }

  /**
   * Chiqim holati — BITTA qoida:
   * - korxona puli (kassa/karta/bank): pulni ushlab turgan odam yozsa —
   *   `approved` (pul chiqdi), aks holda `pending` = «kassadan berilishi
   *   kutilmoqda» (beruvchi tasdiqlaydi);
   * - cho'ntagidan: rahbar (yoki sozlamada tasdiqlovchi) yozsa — `approved`,
   *   aks holda `pending` = «rahbar tasdig'i kutilmoqda» (bu QARZ qarori).
   */
  private async statusFor(
    manager: DataSource['manager'],
    companyId: string,
    expense: Pick<Expense, 'paidBy' | 'sourcePlaceId'>,
    user: AuthUser,
    canApprove: boolean,
  ): Promise<ExpenseStatus> {
    if (expense.paidBy !== ExpensePaidBy.EMPLOYEE && expense.sourcePlaceId) {
      return (await this.holdsCash(manager, companyId, expense.sourcePlaceId, user))
        ? ExpenseStatus.APPROVED
        : ExpenseStatus.PENDING;
    }
    return canApprove ? ExpenseStatus.APPROVED : ExpenseStatus.PENDING;
  }

  /** «Kassadan berilishi kutilmoqda» — kim beradi: shu kassaning pulini ushlab turganlar. */
  private async cashAckRecipients(companyId: string, placeId: string | null) {
    if (!placeId) return [];
    const staff = await this.userRepo.find({
      where: { companyId, isActive: true, role: In([UserRole.COMPANY_ADMIN, UserRole.CASHIER]) },
      select: { id: true, role: true },
    });
    const out: string[] = [];
    for (const u of staff) {
      if (await this.holdsCash(this.dataSource.manager, companyId, placeId, { userId: u.id, role: u.role })) {
        out.push(u.id);
      }
    }
    return out;
  }

  /** Korxona puli chiqimi «kassadan berilishi kutilmoqda» holatidami. */
  private awaitsCash(e: Pick<Expense, 'status' | 'paidBy'>): boolean {
    return e.status === ExpenseStatus.PENDING && e.paidBy !== ExpensePaidBy.EMPLOYEE;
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
    opts: {
      /**
       * Oldingi yozuv sanasi (tahrirda — o'zgarishdan OLDINGI `spentAt`):
       * teskari yozuv o'sha kunga tushsin, aks holda kechagi chiqim tahriri
       * bugungi kassa hisobida «manfiy chiqim» bo'lib chiqardi.
       */
      reverseAt?: Date;
      /**
       * Yopilgan kundagi chiqimni «Xato yozuv» qilish: teskari va yangi yozuv
       * o'sha kunga tushadi, naqd qatori sof 0 (`check`). Boshqa joyda — yo'q.
       */
      allowClosedDay?: boolean;
    } = {},
  ): Promise<void> {
    await this.fillCashSource(manager, expense);
    await this.ledgerService.reverseByRef(
      manager,
      LedgerRefType.EXPENSE,
      expense.id,
      {
        createdById: userId,
        note: 'Chiqim yangilandi (teskari)',
        occurredAt: opts.reverseAt,
        allowClosedDay: opts.allowClosedDay,
      },
    );
    await this.ledgerService.postSource(
      manager,
      LedgerService.deriveFromExpense(
        expense,
        await this.ledgerService.placeKind(manager, expense.sourcePlaceId),
      ),
      { createdById: userId, allowClosedDay: opts.allowClosedDay },
    );
  }

  /**
   * Korxona pulidan qilingan chiqimning kassasi — tanlanmagan bo'lsa YOZGAN
   * odamniki (pulni kassadan u olgan). Ilgari manba bo'sh qolar va kassa
   * TASDIQLOVCHIDAN aniqlanardi: operator sexdagi kassadan bergan pul rahbar
   * tasdiqlagach «Rahbar kassasi»dan ayirilardi — sexda kamomad chiqardi.
   * Eski yozuvlar ham birinchi tegilganda shu yerda to'ldiriladi.
   */
  private async fillCashSource(manager: DataSource['manager'], expense: Expense) {
    if (
      expense.sourcePlaceId ||
      expense.paidBy === ExpensePaidBy.EMPLOYEE ||
      expense.category === ExpenseCategory.SALARY
    ) {
      return;
    }
    // Avval daftar: pul QAYERDAN chiqqani allaqachon yozilgan bo'lsa — o'sha
    // (aks holda eski chiqim tahrirda boshqa kassaga ko'chib ketardi).
    const posted = expense.id
      ? await manager.findOne(LedgerEntry, {
          where: {
            companyId: expense.companyId,
            refType: LedgerRefType.EXPENSE,
            refId: expense.id,
            account: LedgerAccount.CASH,
            placeId: Not(IsNull()),
          },
          select: { id: true, placeId: true },
          order: { createdAt: 'ASC' },
        })
      : null;
    const placeId =
      posted?.placeId ??
      (await this.ledgerService.actorCashPlace(manager, expense.companyId, expense.createdById));
    if (!placeId) return;
    expense.sourcePlaceId = placeId;
    if (expense.id) {
      await manager.update(Expense, { id: expense.id }, { sourcePlaceId: placeId });
    }
  }

  /**
   * Tasdiqlanmagan naqd chiqim ham yopilgan kunning sanoqdan oldingi vaqtiga
   * yozilmasin: tasdiqlanganda u o'sha kunga tushadi va sanalgan pulda
   * aks etgan harakat ikkinchi marta ayiriladi.
   */
  private async assertPendingCashDayOpen(manager: DataSource['manager'], expense: Expense) {
    if (expense.status !== ExpenseStatus.PENDING) return;
    await this.fillCashSource(manager, expense);
    if (!expense.sourcePlaceId || expense.paidBy === ExpensePaidBy.EMPLOYEE) return;
    await this.ledgerService.assertCashDayOpen(
      manager,
      expense.companyId,
      expense.sourcePlaceId,
      expense.spentAt,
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
      select: ['id', 'role'],
    });
    if (!payer) {
      throw new BadRequestException("To'lovchi xodim topilmadi");
    }
    // Rahbar — egasi: uning puli korxonaning unga QARZI emas, «Rahbar
    // hisobi → Pul kiritish» (`isPayrollStaff`).
    if (!isPayrollStaff(payer.role)) {
      throw new BadRequestException(
        "Rahbarning o'z puli xodim chiqimi emas — avval «Rahbar hisobi» dagi «Pul kiritish» bilan kiriting, keyin chiqimni kassadan yozing",
      );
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
  /**
   * Shu xodim shu chiqimni yozsa pul DARHOL ketadimi (`approved`) yoki
   * kimningdir tasdig'ini kutadimi (`pending`) — `create` bilan BIR qoida
   * (`resolvePaidBy` → manba → `statusFor`), hech narsa yozmaydi. AI tasdiq
   * kartasi shu bilan aniq aytadi (2026-12-07): rahbar «Rahbar kassasi» dan
   * yozsa darhol, umumiy sex kassasidan — kassir «Pul berildi» ni kutadi.
   */
  async previewStatus(
    dto: { paidBy?: ExpensePaidBy; payerId?: string },
    user: AuthUser,
  ): Promise<'approved' | 'pending'> {
    const companyId = this.tenantService.requireCompanyId();
    const selfApproves = await this.canApprove(user, companyId);
    const { paidBy } = await this.resolvePaidBy(dto, user, companyId);
    const manager = this.dataSource.manager;
    const source =
      paidBy === ExpensePaidBy.EMPLOYEE
        ? null
        : await this.ledgerService.actorCashPlace(manager, companyId, user.userId);
    const status = await this.statusFor(
      manager,
      companyId,
      { paidBy, sourcePlaceId: source },
      user,
      selfApproves,
    );
    return status === ExpenseStatus.APPROVED ? 'approved' : 'pending';
  }

  async create(dto: CreateExpenseDto, user: AuthUser) {
    this.assertNotManualSalary(dto.category);
    const companyId = this.tenantService.requireCompanyId();
    let spentAt = dto.spentAt ? new Date(dto.spentAt) : new Date();
    assertMoneyNotInFuture(spentAt);
    await this.periodLock.assertOpen(spentAt, 'chiqim');
    const selfApproves = await this.canApprove(user, companyId);
    const { paidBy, payerId } = await this.resolvePaidBy(dto, user, companyId);
    let sourcePlaceId = await this.resolveSource(dto.sourcePlaceId, paidBy, user, companyId);
    // «Yopilgan kunni tuzatish» (4-qoida): unutilgan chiqim o'sha kunga,
    // o'sha kassaga, sanoqdan OLDINGI vaqt bilan — naqdga tegmaydi.
    if (dto.cashCloseId) {
      if (paidBy === ExpensePaidBy.EMPLOYEE) {
        throw new BadRequestException('Yopilgan kunni tuzatish — faqat kassadan berilgan chiqim uchun');
      }
      const target = await this.ledgerService.closeCorrectionTarget(
        this.dataSource.manager,
        companyId,
        dto.cashCloseId,
        user,
      );
      sourcePlaceId = target.placeId;
      spentAt = target.at;
    }
    // Tovon buyumga bog'langan bo'lsa — uni YO'QOTISH ISHIGA ham bog'laymiz.
    // Aks holda chiqim «Chiqimlar» sahifasidan yozilganda ish bo'yicha
    // ko'rinmay qolar va tergov «tovon berilmagan» bo'lib turaverardi.
    const lossCaseId = dto.orderItemId
      ? await this.lossCases.findCaseIdForItem(companyId, dto.orderItemId)
      : null;

    const saved = await this.dataSource.transaction(async (manager) => {
      // Manba tanlanmagan bo'lsa — pul bergan odamning odatiy joyi.
      const source =
        sourcePlaceId ??
        (paidBy === ExpensePaidBy.EMPLOYEE
          ? null
          : await this.ledgerService.actorCashPlace(manager, companyId, user.userId));
      // Tuzatish — pul allaqachon ketgan (sanoq ko'rgan): darhol o'tadi.
      const status = dto.cashCloseId
        ? ExpenseStatus.APPROVED
        : await this.statusFor(manager, companyId, { paidBy, sourcePlaceId: source }, user, selfApproves);
      const approved = status === ExpenseStatus.APPROVED;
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
          status,
          paidBy,
          payerId,
          sourcePlaceId: source,
          cashCloseId: dto.cashCloseId ?? null,
          reimbursedAt: null,
          reimbursedAmount: '0.00',
          reimbursementPaymentId: null,
          createdById: user.userId,
          createdByRole: user.role,
          reviewedById: approved ? user.userId : null,
          reviewedAt: approved ? new Date() : null,
          // Rahbar (ko'rib chiquvchi) o'zi yozgani — ko'rib chiqish shart emas.
          ...(selfApproves ? { checkedAt: new Date(), checkedById: user.userId, checkResult: 'ok' as const } : {}),
        }),
      );
      await this.assertPendingCashDayOpen(manager, expense);
      // Darhol tasdiqlangan bo'lsa — darhol defterga (aks holda PENDING, no-op).
      // Yopilgan kun tuzatishi naqdga tegmaydi — u yerda qoldiq so'ralmaydi.
      await this.ledgerService.withCashCover(
        manager,
        companyId,
        approved && !expense.cashCloseId ? [source] : [],
        () => this.syncExpenseLedger(manager, expense, user.userId),
      );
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
      await this.notifyExpense(
        companyId,
        saved,
        user,
        this.awaitsCash(saved) ? 'cash_ack' : 'pending',
      );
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
      assertMoneyNotInFuture(new Date(dto.spentAt));
      await this.periodLock.assertOpen(new Date(dto.spentAt), 'chiqim');
    }

    const before = this.expenseSnapshot(expense);
    const previousSpentAt = expense.spentAt;
    // Pul harakatini o'zgartiradigan maydonlar — o'zgarsa kassir qayta tasdiqlaydi.
    const cashKey = (e: Expense) =>
      `${Number(e.amount).toFixed(2)}|${e.sourcePlaceId}|${e.paidBy}|${new Date(e.spentAt).toISOString()}`;
    const cashBefore = cashKey(expense);
    const statusBefore = expense.status;
    // To'lovchi almashishi mumkin — eskisining hisobi ham qayta yig'ilsin.
    const previousPayerId = expense.payerId;

    if (dto.amount !== undefined) expense.amount = dto.amount.toFixed(2);
    if (dto.category !== undefined) expense.category = dto.category;
    if (dto.note !== undefined) expense.note = dto.note.trim() || null;
    if (dto.receiptUrl !== undefined) {
      expense.receiptUrl = dto.receiptUrl?.trim() || null;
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

    let notifyKind: 'cash_ack' | 'pending' | null =
      statusBefore === ExpenseStatus.REJECTED && expense.status === ExpenseStatus.PENDING
        ? this.awaitsCash(expense) ? 'cash_ack' : 'pending'
        : null;
    await this.dataSource.transaction(async (manager) => {
      // Pul tomoni o'zgarsa holat QAYTA hal qilinadi — tahrir qilgan odam
      // endi «yozgan» odam: pulni o'zi ushlab tursa chiqim darhol o'tadi,
      // aks holda pulni beradigan odam yana «Pul berildi» deydi. Izoh/chek
      // tuzatilsa holat o'zgarmaydi (kassir izohni tuzatib tasdiqni chetlab
      // o'ta olmaydi).
      const cashAfter = cashKey(expense);
      if (cashAfter !== cashBefore) {
        const status = await this.statusFor(manager, companyId, expense, user, canApprove);
        expense.status = status;
        expense.reviewedById = status === ExpenseStatus.APPROVED ? user.userId : null;
        expense.reviewedAt = status === ExpenseStatus.APPROVED ? new Date() : null;
        expense.rejectReason = null;
        notifyKind =
          status === ExpenseStatus.PENDING ? (this.awaitsCash(expense) ? 'cash_ack' : 'pending') : null;
      }
      await manager.save(expense);
      // Pul tomoni (summa, manba, kim to'lagani, sana) yoki holat o'zgargandagina
      // daftar va yopilgan kun tekshiruvi: izoh/chek tuzatilsa daftarga
      // tegilmaydi, ya'ni yopilgan kundagi chiqimning izohini ham tuzatsa bo'ladi.
      if (cashAfter !== cashBefore || expense.status !== statusBefore) {
        await this.assertPendingCashDayOpen(manager, expense);
        await this.ledgerService.withCashCover(
          manager,
          companyId,
          [before.sourcePlaceId as string | null, expense.sourcePlaceId],
          () =>
            this.syncExpenseLedger(manager, expense, user.userId, {
              reverseAt: previousSpentAt,
            }),
        );
      }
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
    if (notifyKind) await this.notifyExpense(companyId, expense, user, notifyKind);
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
        {
          createdById: user.userId,
          note: "Chiqim o'chirildi (teskari)",
          // Chiqimning O'Z kuniga: o'sha kun yopilgan bo'lsa daftar rad etadi
          // (sanalgan pulda chiqim allaqachon aks etgan), ochiq bo'lsa
          // bugungi kassa hisobida «manfiy chiqim» paydo bo'lmaydi.
          occurredAt: expense.spentAt,
        },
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
    if (query.paidBy) {
      qb.andWhere('e.paid_by = :paidBy', { paidBy: query.paidBy });
    }
    if (query.needsCheck) {
      // «Ko'rib chiqish» navbati (3-qoida): o'tgan, hali ko'rilmagan.
      qb.andWhere('e.status = :approved', { approved: ExpenseStatus.APPROVED })
        .andWhere('e.checked_at IS NULL')
        .andWhere('e.category != :salaryCat', { salaryCat: ExpenseCategory.SALARY });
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
    // Korxona puli: savol «pul berildimi?» — uni pulni USHLAB TURGAN odam
    // hal qiladi (kassirsiz sexda — rahbarning o'zi). Bitta qoida, ikki eshik.
    if (this.awaitsCash(expense)) {
      return this.cashAck(id, status === ExpenseStatus.APPROVED, reason, user);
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
      // Cho'ntak chiqimi: APPROVED bo'lsa xodim oldidagi qarz daftarga
      // yoziladi (kassaga tegmaydi); REJECTED — derive null (no-op).
      expense.checkedAt = status === ExpenseStatus.APPROVED ? new Date() : null;
      expense.checkedById = status === ExpenseStatus.APPROVED ? user.userId : null;
      expense.checkResult = status === ExpenseStatus.APPROVED ? 'ok' : null;
      await manager.save(expense);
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
      // Rahbarning navbati — faqat cho'ntak chiqimi (qarz qarori). Kassadan
      // berilishi kutilayotgani pulni beradigan odamning navbati.
      where: { companyId, status: ExpenseStatus.PENDING, paidBy: ExpensePaidBy.EMPLOYEE },
    });
    return { count };
  }

  /**
   * «Pul berildi» / «Berilmadi» — korxona puli chiqimini pulni USHLAB TURGAN
   * odam hal qiladi (`holdsCash`): kassir, kassirsiz sexda — rahbar.
   * Yozgan odam o'zi tasdiqlay olmaydi (u ushlab tursa chiqim darhol o'tgan).
   */
  async cashAck(id: string, accept: boolean, reason: string | undefined, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const note = reason?.trim() || null;
    if (!accept && !note) {
      throw new BadRequestException('Rad etish sababini yozing');
    }
    const expense = await this.dataSource.transaction(async (manager) => {
      const e = await manager.findOne(Expense, {
        where: { id, companyId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!e) throw new NotFoundException('Chiqim topilmadi');
      if (!this.awaitsCash(e)) {
        throw new BadRequestException('Bu chiqim kassadan berilishini kutmayapti');
      }
      await this.fillCashSource(manager, e);
      if (
        !e.sourcePlaceId ||
        e.createdById === user.userId ||
        !(await this.holdsCash(manager, companyId, e.sourcePlaceId, user))
      ) {
        throw new ForbiddenException('Bu chiqimni pulni bergan odam tasdiqlaydi');
      }
      e.status = accept ? ExpenseStatus.APPROVED : ExpenseStatus.REJECTED;
      e.reviewedById = user.userId;
      e.reviewedAt = new Date();
      e.rejectReason = accept ? null : note;
      await manager.save(e);
      // Yopilgan kunga tushmaydi: kutayotgan bunday chiqim bor kassa kuni
      // yopilmaydi (`CashCloseService.save`), kechroq yozilgani esa sanoqdan keyin.
      await this.ledgerService.withCashCover(
        manager,
        companyId,
        accept ? [e.sourcePlaceId] : [],
        () => this.syncExpenseLedger(manager, e, user.userId),
      );
      await this.audit.record(
        {
          entityType: FinancialAuditEntityType.EXPENSE,
          entityId: e.id,
          action: accept ? FinancialAuditAction.APPROVE : FinancialAuditAction.REJECT,
          actor: user,
          note: note ?? 'Pul kassadan berildi',
          snapshot: this.expenseSnapshot(e),
        },
        manager,
      );
      return e;
    });
    await this.notifyExpense(companyId, expense, user, accept ? 'approved' : 'rejected');
    return this.findOneMapped(id, user);
  }

  /**
   * Rahbar chiqimni KEYIN ko'rib chiqadi (3-qoida) — kassa hisobiga ta'sir
   * qilmaydi:
   * - `ok` — to'g'ri;
   * - `error` — «Xato yozuv»: pul kassadan CHIQMAGAN. Kun ochiq bo'lsa
   *   chiqim bekor bo'lib pul o'sha kunga qaytadi; kun YOPILGAN bo'lsa naqdga
   *   tegilmaydi (sanoq pulni ko'rgan, ortiqcha chiqqan) — xarajat kassa
   *   farqiga o'tadi va o'sha ortiqchani izohlaydi;
   * - `unjustified` — «Asossiz sarf»: pul haqiqatan ketgan, chiqim qoladi;
   *   jarimani rahbar oynadan yozadi (ish haqi qoidalari o'sha yo'lda).
   */
  async check(id: string, result: 'ok' | 'error' | 'unjustified', note: string | undefined, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const text = note?.trim() || null;
    if (result !== 'ok' && !text) {
      throw new BadRequestException('Sababini yozing');
    }
    await this.dataSource.transaction(async (manager) => {
      const e = await manager.findOne(Expense, {
        where: { id, companyId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!e) throw new NotFoundException('Chiqim topilmadi');
      if (e.status !== ExpenseStatus.APPROVED) {
        throw new BadRequestException('Faqat o‘tgan (tasdiqlangan) chiqim ko‘rib chiqiladi');
      }
      this.assertNotPayrollExpense(e);
      e.checkedAt = new Date();
      e.checkedById = user.userId;
      e.checkResult = result;
      e.checkNote = text;
      if (result === 'error') {
        const closed =
          e.paidBy !== ExpensePaidBy.EMPLOYEE && e.sourcePlaceId && !e.cashCloseId
            ? await this.ledgerService.closedRecordAt(manager, companyId, e.sourcePlaceId, e.spentAt)
            : null;
        e.status = ExpenseStatus.REJECTED;
        e.rejectReason = text;
        e.voidedCloseId = closed?.id ?? null;
        await manager.save(e);
        // Yopilgan kunda naqd o'zgarmaydi: teskari yozuv va yangi derive o'sha
        // kunga tushadi, kassa qatori esa o'zaro yeyiladi (sof 0).
        await this.syncExpenseLedger(manager, e, user.userId, {
          reverseAt: e.spentAt,
          allowClosedDay: !!closed,
        });
        await this.resyncReimbursements(manager, companyId, e.payerId);
      } else {
        await manager.save(e);
      }
      await this.audit.record(
        {
          entityType: FinancialAuditEntityType.EXPENSE,
          entityId: e.id,
          action: result === 'error' ? FinancialAuditAction.REJECT : FinancialAuditAction.APPROVE,
          actor: user,
          note: text ?? 'Rahbar ko‘rib chiqdi',
          snapshot: this.expenseSnapshot(e),
        },
        manager,
      );
    });
    return this.findOneMapped(id, user);
  }

  /** Menga kelgan «kassadan berilishi kutilmoqda» chiqimlar (men pulni ushlab turaman). */
  /**
   * AYNAN shu odam qaror bera oladigan kutayotgan chiqimlar — `review` bilan
   * bir qoida: korxona pulini uni USHLAB TURGAN odam (`cashAck`), cho'ntak
   * chiqimini `EXPENSE_APPROVE` huquqi bori. Faqat o'qiydi.
   */
  async listDecidable(user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const [mayReview, cash] = await Promise.all([
      this.permissions.can(
        companyId,
        user.userId,
        user.role,
        COMPANY_ACTIONS.EXPENSE_APPROVE,
      ),
      user.role === UserRole.COMPANY_ADMIN || user.role === UserRole.CASHIER
        ? this.listCashAcks(user)
        : Promise.resolve<CashAckRow[]>([]),
    ]);
    const pocket: Expense[] = mayReview
      ? await this.expenseRepo.find({
          where: {
            companyId,
            status: ExpenseStatus.PENDING,
            paidBy: ExpensePaidBy.EMPLOYEE,
          },
          relations: ['createdBy'],
          order: { spentAt: 'ASC' },
          take: 100,
        })
      : [];
    return [
      ...cash
        .filter((e) => e.canAck)
        .map((e) => ({
          id: e.id,
          amount: Number(e.amount),
          category: e.category as string,
          note: e.note,
          spentAt: e.spentAt,
          byId: e.createdById,
          byName: e.createdByName,
          fromCash: true,
        })),
      ...pocket.map((e) => ({
        id: e.id,
        amount: Number(e.amount),
        category: e.category as string,
        note: e.note,
        spentAt: e.spentAt,
        byId: e.createdById,
        byName: e.createdBy?.fullName ?? null,
        fromCash: false,
      })),
    ];
  }

  async listCashAcks(user: AuthUser): Promise<CashAckRow[]> {
    const companyId = this.tenantService.requireCompanyId();
    const manager = this.dataSource.manager;
    const rows = await this.expenseRepo.find({
      where: {
        companyId,
        status: ExpenseStatus.PENDING,
        paidBy: Not(ExpensePaidBy.EMPLOYEE),
      },
      relations: ['createdBy'],
      order: { spentAt: 'ASC' },
      take: 100,
    });
    const out: CashAckRow[] = [];
    for (const e of rows) {
      const placeId =
        e.sourcePlaceId ?? (await this.ledgerService.actorCashPlace(manager, companyId, e.createdById));
      const canAck =
        !!placeId &&
        e.createdById !== user.userId &&
        (await this.holdsCash(manager, companyId, placeId, user));
      out.push({
        id: e.id,
        amount: Number(e.amount).toFixed(2),
        category: e.category,
        note: e.note,
        spentAt: e.spentAt,
        sourcePlaceId: placeId,
        createdById: e.createdById,
        createdByName: e.createdBy?.fullName ?? null,
        canAck,
      });
    }
    return out;
  }

  /** «Ko'rib chiqish» tabining soni — qizil badge EMAS (ish to'xtamaydi). */
  async checkCount(): Promise<{ count: number }> {
    const companyId = this.tenantService.requireCompanyId();
    const count = await this.expenseRepo.count({
      where: {
        companyId,
        status: ExpenseStatus.APPROVED,
        checkedAt: IsNull(),
        category: Not(ExpenseCategory.SALARY),
      },
    });
    return { count };
  }

  /** Admin/kassir/operator: «Xodim to'ladi» uchun faol xodimlar. */
  async listPayers() {
    const companyId = this.tenantService.requireCompanyId();
    const users = await this.userRepo.find({
      where: { companyId, isActive: true },
      select: ['id', 'fullName', 'role'],
      order: { fullName: 'ASC' },
    });
    return users.filter((u) => isPayrollStaff(u.role));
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
      'e.checked_at AS "checkedAt"',
      'e.check_result AS "checkResult"',
      'e.check_note AS "checkNote"',
      'e.cash_close_id AS "cashCloseId"',
      'e.voided_close_id AS "voidedCloseId"',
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
      // «Kassadan berilishi kutilmoqda» (korxona puli) — pulni beruvchi hal qiladi.
      awaitingCash:
        status === ExpenseStatus.PENDING && (r.paidBy as string) !== ExpensePaidBy.EMPLOYEE,
      // Rahbar KEYIN ko'rib chiqadi (kassa hisobiga ta'sir qilmaydi).
      needsCheck:
        status === ExpenseStatus.APPROVED && !r.checkedAt && r.category !== ExpenseCategory.SALARY,
      checkResult: (r.checkResult as string) ?? null,
      checkNote: (r.checkNote as string) ?? null,
      // Yopilgan kunning kamomadini izohlagan (kechroq yozilgan) chiqim.
      cashCloseId: (r.cashCloseId as string) ?? null,
      voidedCloseId: (r.voidedCloseId as string) ?? null,
      payerName: (r.payerName as string) ?? null,
      reimbursedAt: (r.reimbursedAt as Date) ?? null,
      // Qisman qaytarilgan cho'ntak chiqimi — ro'yxatdagi «Qaytarish»
      // tugmasi QOLGAN summani taklif qiladi.
      reimbursedAmount: Number(r.reimbursedAmount ?? 0).toFixed(2),
      reimburseToClose:
        r.reimburseToClose == null ? null : Number(r.reimburseToClose).toFixed(2),
      rejectReason: (r.rejectReason as string) ?? null,
      createdById: (r.createdById as string) ?? null,
      createdByRole: (r.createdByRole as string) ?? null,
      createdByName: (r.createdByName as string) ?? null,
      reviewedByName: (r.reviewedByName as string) ?? null,
      reviewedAt: (r.reviewedAt as Date) ?? null,
      createdAt: r.createdAt as Date,
      canModify,
    };
  }
}
