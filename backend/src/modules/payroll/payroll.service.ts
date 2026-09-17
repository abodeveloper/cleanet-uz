import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Between,
  DataSource,
  In,
  IsNull,
  LessThanOrEqual,
  MoreThanOrEqual,
  Not,
  Repository,
} from 'typeorm';
import { TenantService } from '../../common/services/tenant.service';
import { AuthUser } from '../../common/interfaces/auth.interface';
import {
  ExpenseCategory,
  ExpensePaidBy,
  ExpenseStatus,
  NotificationCategory,
  OrderLifecycleStatus,
  PayrollRole,
  ServiceUnitType,
  UserRole,
  WorkLogRole,
  WorkLogStatus,
  PayrollPaymentType,
  LedgerRefType,
  FinancialAuditAction,
  FinancialAuditEntityType,
  DomainAuditAction,
  DomainAuditEntityType,
  OrderActivityType,
  OrderFulfillmentMode,
  ServiceFulfillmentScope,
  StaffLiabilitySettlementMethod,
  StaffLiabilityStatus,
  StaffPenaltyType,
} from '../../common/enums';
import { assertManualPenaltyForRole } from '../../common/settings/penalty-types';
import {
  findServiceRateOverride,
  hasWorkRates,
  laborSideFromWorkLogRole,
  rolePayFor,
  type LaborSide,
} from '../../common/settings/role-pay';
import { LedgerService } from '../ledger/ledger.service';
import { PeriodLockService } from '../../common/services/period-lock.service';
import { ExpenseReimbursementService } from '../expenses/expense-reimbursement.service';
import { FinancialAuditService } from '../../common/services/financial-audit.service';
import { DomainAuditService } from '../../common/services/domain-audit.service';
import { OrderActivityLogService } from '../../common/services/order-activity-log.service';
import { LossCaseService } from '../losses/loss-case.service';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import { actorLabelUz, penaltyTypeLabelUz } from '../notifications/notification-actor';
import { RoutedNotification } from '../notifications/notification.types';
import { computeItemLineTotal } from '../../common/utils/order-pricing.util';
import { formatSom, roundMoney, sumMoney } from '../../common/utils/money.util';
import { serviceMatchesFulfillment } from '../../common/utils/service-fulfillment.util';
import {
  PayModel,
  PayrollSettings,
  RewashPenaltyMode,
} from '../../entities/payroll-settings.entity';
import {
  CompensationPlan,
  WageType,
} from '../../entities/compensation-plan.entity';
import {
  Payroll,
  PayrollScope,
  PayrollStatus,
} from '../../entities/payroll.entity';
import { PayrollEntry } from '../../entities/payroll-entry.entity';
import { OrderItemWorkLog } from '../../entities/order-item-work-log.entity';
import { OrderItem } from '../../entities/order-item.entity';
import { Service } from '../../entities/service.entity';
import { Order } from '../../entities/order.entity';
import { User } from '../../entities/user.entity';
import { Expense } from '../../entities/expense.entity';
import { EmployeePayment } from '../../entities/employee-payment.entity';
import {
  PayrollAdjustment,
  PayrollAdjustmentType,
} from '../../entities/payroll-adjustment.entity';
import { StaffLiability } from '../../entities/staff-liability.entity';
import {
  RecordEmployeePaymentDto,
  RecordPayrollAdjustmentDto,
  UpdateCompensationPlanDto,
  UpdateEmployeePaymentDto,
  UpdatePayrollSettingsDto,
  UpdateServiceRatesDto,
} from './dto/payroll.dto';

/** Hisoblash uchun xodimning yechilgan stavkalari. */
export interface ResolvedRates {
  wageType: WageType;
  baseMonthly: number;
  dailyRate: number;
  payModel: PayModel;
  percent: number;
  driverPickupPercent: number;
  driverDeliveryPercent: number;
  operatorCommissionPercent: number;
  operatorPerOrder: number;
  operatorMinOrderAmount: number;
  pendingBonus: number;
}

/** Bitta xodimning davr bo'yicha to'liq haqi. */
interface EmployeePay {
  workerId: string;
  workerName: string;
  role: string;
  baseAmount: number;
  variableAmount: number;
  bonusAmount: number;
  penaltyAmount: number;
  rewashCount: number;
  workCount: number;
  totalMeasure: number;
  measureSqm: number;
  measureKg: number;
  measurePiece: number;
  pickupCount: number;
  deliveryCount: number;
  orderCount: number;
  workDays: number;
  logIds: string[];
  penaltyLogIds: string[];
  /** Qayta yuvish jarimasi qatorlari (manba). */
  penaltyLines: PenaltyLine[];
  /** Rad etilgan kechish jarimasi (hisobga yozilgan yoki eski ochiq qoldiq). */
  waiverPenaltyAmount: number;
  staffLiabilityIds: string[];
  waiverPenaltyLines: WaiverPenaltyLine[];
  pickupOrderIds: string[];
  deliveryOrderIds: string[];
  operatorOrderIds: string[];
  earned: number;
}

interface PenaltyLine {
  workLogId: string;
  orderId: string;
  orderNumber: number;
  serviceName: string;
  /** Erkin matn izoh (rewashReason). */
  reason: string | null;
  /** Asosiy qayta yuvish turi (stain, odor, …). */
  category: string | null;
  /** Qo‘shimcha turlar. */
  extraCategories: string[];
  returnedAt: string;
  share: number;
  amount: number;
  /** Qaysi sozlama rejimi bo‘yicha hisoblangan. */
  ruleMode: RewashPenaltyMode;
  ruleFixedAmount: number;
  /** rate_threshold: xodimning davrdagi qayta yuvish foizi. */
  workerRewashRate: number | null;
  ruleThresholdPercent: number | null;
  ruleFreeQuota: number | null;
  returnedByRole: string | null;
  returnedByName: string | null;
  returnSource: 'client' | 'shop' | null;
  /** true — yopilgan oylikdagi qotgan summa (joriy sozlama emas). */
  locked: boolean;
  /** Yopilgan oylik id (ochiq qatorlarda null). */
  payrollId: string | null;
  periodFrom: string | null;
  periodTo: string | null;
}

interface WaiverPenaltyLine {
  liabilityId: string;
  orderId: string;
  orderNumber: number | null;
  amount: number;
  createdAt: string;
  /** Yopilgan oylikdagi qator — ochiq emas. */
  locked: boolean;
  payrollId: string | null;
}

const DAY_MS = 86_400_000;
const BUSINESS_OFFSET_MS = 5 * 3_600_000; // UTC+5

@Injectable()
export class PayrollService {
  constructor(
    @InjectRepository(PayrollSettings)
    private readonly settingsRepo: Repository<PayrollSettings>,
    @InjectRepository(CompensationPlan)
    private readonly planRepo: Repository<CompensationPlan>,
    @InjectRepository(Payroll)
    private readonly payrollRepo: Repository<Payroll>,
    @InjectRepository(PayrollEntry)
    private readonly entryRepo: Repository<PayrollEntry>,
    @InjectRepository(OrderItemWorkLog)
    private readonly workLogRepo: Repository<OrderItemWorkLog>,
    @InjectRepository(OrderItem)
    private readonly itemRepo: Repository<OrderItem>,
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Expense)
    private readonly expenseRepo: Repository<Expense>,
    @InjectRepository(EmployeePayment)
    private readonly employeePaymentRepo: Repository<EmployeePayment>,
    @InjectRepository(PayrollAdjustment)
    private readonly adjustmentRepo: Repository<PayrollAdjustment>,
    @InjectRepository(StaffLiability)
    private readonly staffLiabilityRepo: Repository<StaffLiability>,
    @InjectRepository(Service)
    private readonly serviceRepo: Repository<Service>,
    private readonly tenantService: TenantService,
    private readonly dataSource: DataSource,
    private readonly ledgerService: LedgerService,
    private readonly periodLock: PeriodLockService,
    private readonly reimbursements: ExpenseReimbursementService,
    private readonly audit: FinancialAuditService,
    private readonly domainAudit: DomainAuditService,
    private readonly activityLogService: OrderActivityLogService,
    private readonly lossCases: LossCaseService,
    private readonly notifications: NotificationsService,
    private readonly notifRecipients: NotificationRecipientsService,
  ) {}

  private payrollSettingsSnapshot(
    settings: PayrollSettings,
  ): Record<string, unknown> {
    return {
      payModel: settings.payModel,
      washerPercent: settings.washerPercent,
      packagerPercent: settings.packagerPercent,
      onSiteWasherPercent: settings.onSiteWasherPercent,
      driverPickupPercent: settings.driverPickupPercent,
      driverDeliveryPercent: settings.driverDeliveryPercent,
      operatorCommissionPercent: settings.operatorCommissionPercent,
      operatorPerOrder: settings.operatorPerOrder,
      operatorMinOrderAmount: settings.operatorMinOrderAmount,
      rewashPenaltyMode: settings.rewashPenaltyMode,
      rewashPenaltyEnabled: settings.rewashPenaltyEnabled,
      rewashPenaltyFixed: settings.rewashPenaltyFixed,
      rewashFreeQuota: settings.rewashFreeQuota,
      rewashRateThresholdPercent: settings.rewashRateThresholdPercent,
      rewashSplitInternalWasherPercent: settings.rewashSplitInternalWasherPercent,
      rewashSplitClientWasherPercent: settings.rewashSplitClientWasherPercent,
    };
  }

  private compensationPlanSnapshot(
    plan: CompensationPlan,
  ): Record<string, unknown> {
    return {
      workerId: plan.workerId,
      wageType: plan.wageType,
      baseMonthly: plan.baseMonthly,
      dailyRate: plan.dailyRate,
      inheritRates: plan.inheritRates,
      payModel: plan.payModel,
      percent: plan.percent,
      serviceRateOverrides: plan.serviceRateOverrides,
      driverPickupPercent: plan.driverPickupPercent,
      driverDeliveryPercent: plan.driverDeliveryPercent,
      operatorCommissionPercent: plan.operatorCommissionPercent,
      operatorPerOrder: plan.operatorPerOrder,
      operatorMinOrderAmount: plan.operatorMinOrderAmount,
      pendingBonus: plan.pendingBonus,
    };
  }

  // ─── Xodim hisobi (buxgalteriya) ──────────────────────────────

  /** Istalgan paytda bonus/jarima. Bonusda default: naqd berilgan (to'lov ham yoziladi). */
  async recordAdjustment(dto: RecordPayrollAdjustmentDto, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const worker = await this.userRepo.findOne({
      where: { id: dto.workerId, companyId },
    });
    if (!worker) throw new NotFoundException('Xodim topilmadi');

    const note = dto.note?.trim() || null;
    if (!note || note.length < 2) {
      throw new BadRequestException(
        'Bonus/jarima uchun izoh majburiy (kamida 2 belgi)',
      );
    }

    if (dto.type === PayrollAdjustmentType.PENALTY) {
      if (!dto.penaltyType) {
        throw new BadRequestException('Jarima turi majburiy');
      }
      try {
        assertManualPenaltyForRole(worker.role as UserRole, dto.penaltyType);
      } catch (e) {
        const code = e instanceof Error ? e.message : '';
        if (code === 'INVALID_PENALTY_TYPE') {
          throw new BadRequestException('Noto‘g‘ri jarima turi');
        }
        if (code === 'PENALTY_TYPE_ROLE_MISMATCH') {
          throw new BadRequestException(
            'Bu jarima turi xodim roli uchun mos emas',
          );
        }
        throw e;
      }
    }

    // Bonus: odatiy holatda naqd berildi (foydalanuvchi "bonus berdim" deb o'ylaydi).
    const paidInCash =
      dto.type === PayrollAdjustmentType.BONUS
        ? dto.paidInCash !== false
        : false;

    const now = dto.recordedAt ? new Date(dto.recordedAt) : new Date();
    await this.periodLock.assertOpen(now, 'bonus/jarima');

    // Buyumga bog'langan jarima — yo'qotish ISHIGA ham bog'lanadi, aks holda
    // ish bo'yicha «xodimdan undirilgan» ustuni bo'sh qolib, sof zarar
    // yolg'on ko'rsatilardi.
    const lossCaseId = dto.orderItemId
      ? await this.lossCases.findCaseIdForItem(companyId, dto.orderItemId)
      : null;

    const adjustment = await this.dataSource.transaction(async (manager) => {
      let expenseId: string | null = null;
      let paymentId: string | null = null;

      if (dto.type === PayrollAdjustmentType.BONUS) {
        const expense = await manager.save(
          manager.create(Expense, {
            companyId,
            amount: dto.amount.toFixed(2),
            category: ExpenseCategory.SALARY,
            note: `Bonus: ${worker.fullName} — ${note}`,
            spentAt: now,
            status: ExpenseStatus.APPROVED,
            createdById: user.userId,
            createdByRole: user.role,
            reviewedById: user.userId,
            reviewedAt: now,
          }),
        );
        expenseId = expense.id;
      }

      if (paidInCash) {
        const payment = await manager.save(
          manager.create(EmployeePayment, {
            companyId,
            workerId: dto.workerId,
            amount: dto.amount.toFixed(2),
            type: PayrollPaymentType.SETTLEMENT,
            paidAt: now,
            note: `Bonus to'lovi: ${note}`,
            recordedById: user.userId,
          }),
        );
        paymentId = payment.id;
      }

      const saved = await manager.save(
        manager.create(PayrollAdjustment, {
          companyId,
          workerId: dto.workerId,
          type: dto.type,
          amount: dto.amount.toFixed(2),
          note,
          penaltyType:
            dto.type === PayrollAdjustmentType.PENALTY
              ? (dto.penaltyType as StaffPenaltyType)
              : null,
          recordedAt: now,
          recordedById: user.userId,
          orderItemId: dto.orderItemId ?? null,
          lossCaseId,
          expenseId,
          paymentId,
        }),
      );

      // Defter: BONUS — SALARY accrual (chiqim) + naqd berilsa xodim to'lovi;
      // PENALTY — majburiyat/xarajatni kamaytirish.
      if (expenseId) {
        const expense = await manager.findOneByOrFail(Expense, {
          id: expenseId,
        });
        await this.ledgerService.postSource(
          manager,
          LedgerService.deriveFromExpense(expense),
          { createdById: user.userId },
        );
      }
      if (paymentId) {
        const payment = await manager.findOneByOrFail(EmployeePayment, {
          id: paymentId,
        });
        await this.ledgerService.postSource(
          manager,
          LedgerService.deriveFromEmployeePayment(payment),
          { createdById: user.userId },
        );
      }
      await this.ledgerService.postSource(
        manager,
        LedgerService.deriveFromAdjustment(saved),
        { createdById: user.userId },
      );

      return saved;
    });

    // Xodim o'z hisobidagi o'zgarishni ko'rsin — chiqim kabi buyurtma
    // jurnali emas, shuning uchun to'g'ridan-to'g'ri yetkaziladi.
    await this.notifyAdjustment(companyId, adjustment, user, 'recorded');

    return adjustment;
  }

  /**
   * Qo'lda yozilgan mukofot/jarima — xodimga xabar.
   *
   * Nega outbox emas: navbat `order_activity_logs` ga bog'langan, bu yozuv
   * esa buyurtma hodisasi emas (chiqim / follow-up bilan bir xil yo'l).
   */
  private async notifyAdjustment(
    companyId: string,
    adjustment: Pick<
      PayrollAdjustment,
      'id' | 'workerId' | 'type' | 'amount' | 'note' | 'penaltyType'
    >,
    actor: AuthUser,
    action: 'recorded' | 'deleted',
  ): Promise<void> {
    if (adjustment.workerId === actor.userId) return;

    const { name: actorName, role: actorRole } =
      await this.notifRecipients.actorById(companyId, actor.userId);
    const actorLabel = actorLabelUz(actorRole, actorName);
    const amountLabel = formatSom(adjustment.amount);
    const isPenalty = adjustment.type === PayrollAdjustmentType.PENALTY;
    const type =
      action === 'recorded'
        ? isPenalty
          ? 'payroll_penalty_recorded'
          : 'payroll_bonus_recorded'
        : isPenalty
          ? 'payroll_penalty_deleted'
          : 'payroll_bonus_deleted';
    const msg = type;
    const penaltyType = adjustment.penaltyType ?? null;

    const title =
      action === 'recorded'
        ? isPenalty
          ? `${actorLabel} sizga jarima yozdi: ${amountLabel}`
          : `${actorLabel} sizga mukofot yozdi: ${amountLabel}`
        : isPenalty
          ? `${actorLabel} sizdagi jarimani olib tashladi: ${amountLabel}`
          : `${actorLabel} sizdagi mukofotni olib tashladi: ${amountLabel}`;
    const body =
      action === 'recorded'
        ? [
            isPenalty && penaltyType
              ? `Turi: ${penaltyTypeLabelUz(penaltyType)}`
              : null,
            adjustment.note ? `Sabab: ${adjustment.note}` : null,
            isPenalty ? 'Summa hisobingizdan ayrildi' : null,
          ]
            .filter(Boolean)
            .join(' · ')
        : [
            isPenalty && penaltyType
              ? `Turi: ${penaltyTypeLabelUz(penaltyType)}`
              : null,
            adjustment.note ? `Sabab: ${adjustment.note}` : null,
            isPenalty
              ? 'Summa hisobingizga qaytarildi'
              : 'Summa hisobingizdan ayrildi',
          ]
            .filter(Boolean)
            .join(' · ');

    const inApp: RoutedNotification[] = [
      {
        recipientId: adjustment.workerId,
        category: NotificationCategory.PAYMENT,
        type,
        title,
        body: body || null,
        data: {
          msg,
          adjustmentId: adjustment.id,
          url: isPenalty ? '/my-penalties' : '/my-account',
          amount: adjustment.amount,
          actorRole,
          actorName,
          ...(adjustment.note ? { note: adjustment.note } : {}),
          ...(penaltyType ? { penaltyType } : {}),
        },
      },
    ];

    await this.notifications.deliver(companyId, inApp, [], actor.userId);
  }

  async deleteAdjustment(id: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const removed = await this.dataSource.transaction(async (manager) => {
      const adj = await manager.findOne(PayrollAdjustment, {
        where: { id, companyId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!adj) throw new NotFoundException('Yozuv topilmadi');
      await this.periodLock.assertOpen(adj.recordedAt, 'bonus/jarima');

      if (adj.expenseId) {
        await manager.update(
          Expense,
          { id: adj.expenseId, companyId },
          {
            status: ExpenseStatus.REJECTED,
            rejectReason: "Bonus yozuvi o'chirildi",
            reviewedById: user.userId,
            reviewedAt: new Date(),
          },
        );
        await this.ledgerService.reverseByRef(
          manager,
          LedgerRefType.EXPENSE,
          adj.expenseId,
          { createdById: user.userId, note: "Bonus o'chirildi (teskari)" },
        );
      }
      if (adj.paymentId) {
        await this.ledgerService.reverseByRef(
          manager,
          LedgerRefType.EMPLOYEE_PAYMENT,
          adj.paymentId,
          { createdById: user.userId, note: "Bonus to'lovi o'chirildi (teskari)" },
        );
        await manager.delete(EmployeePayment, {
          id: adj.paymentId,
          companyId,
        });
      }
      // PENALTY tuzatishning teskarisi (bonusda derive null edi — no-op).
      await this.ledgerService.reverseByRef(
        manager,
        LedgerRefType.PAYROLL_ADJUSTMENT,
        adj.id,
        { createdById: user.userId, note: "Jarima o'chirildi (teskari)" },
      );
      await this.audit.record(
        {
          entityType: FinancialAuditEntityType.PAYROLL_ADJUSTMENT,
          entityId: adj.id,
          action: FinancialAuditAction.DELETE,
          actor: user,
          snapshot: {
            workerId: adj.workerId,
            type: adj.type,
            amount: adj.amount,
            note: adj.note,
            recordedAt: adj.recordedAt,
          },
        },
        manager,
      );
      const snapshot = {
        id: adj.id,
        workerId: adj.workerId,
        type: adj.type,
        amount: adj.amount,
        note: adj.note,
        penaltyType: adj.penaltyType,
      };
      await manager.remove(adj);
      return snapshot;
    });

    await this.notifyAdjustment(companyId, removed, user, 'deleted');
    return { ok: true };
  }
  /** Xodimga avans/to'lov yozish (qoldiqdan ayiriladi; qayta xarajat bo'lmaydi). */
  async recordPayment(dto: RecordEmployeePaymentDto, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const worker = await this.userRepo.findOne({
      where: { id: dto.workerId, companyId },
    });
    if (!worker) throw new NotFoundException('Xodim topilmadi');

    const paidAt = dto.paidAt ? new Date(dto.paidAt) : new Date();
    await this.periodLock.assertOpen(paidAt, "xodim to'lovi");

    return this.dataSource.transaction(async (manager) => {
      const payment = await manager.save(
        manager.create(EmployeePayment, {
          companyId,
          workerId: dto.workerId,
          amount: dto.amount.toFixed(2),
          type: dto.type,
          paidAt,
          note: dto.note ?? null,
          recordedById: user.userId,
        }),
      );

      await this.reimbursements.reallocate(
        manager,
        companyId,
        dto.workerId,
      );

      // Defter: xodim majburiyatini kamaytiradi, kassadan chiqadi.
      await this.ledgerService.postSource(
        manager,
        LedgerService.deriveFromEmployeePayment(payment),
        { createdById: user.userId },
      );

      return payment;
    });
  }

  /** To'lovni tahrirlash: yangilaydi va qaytarishlarni qayta taqsimlaydi. */
  async updatePayment(
    id: string,
    dto: UpdateEmployeePaymentDto,
    user: AuthUser,
  ) {
    const companyId = this.tenantService.requireCompanyId();

    return this.dataSource.transaction(async (manager) => {
      const payment = await manager.findOne(EmployeePayment, {
        where: { id, companyId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!payment) throw new NotFoundException("To'lov topilmadi");

      // Joriy va (o'zgarsa) yangi sana yopilgan kunga tushmasin.
      await this.periodLock.assertOpen(payment.paidAt, "xodim to'lovi");
      if (dto.paidAt !== undefined) {
        await this.periodLock.assertOpen(new Date(dto.paidAt), "xodim to'lovi");
      }

      const before = {
        workerId: payment.workerId,
        amount: payment.amount,
        type: payment.type,
        paidAt: payment.paidAt,
        note: payment.note,
      };

      if (dto.amount !== undefined) payment.amount = dto.amount.toFixed(2);
      if (dto.type !== undefined) payment.type = dto.type;
      if (dto.note !== undefined) payment.note = dto.note.trim() || null;
      if (dto.paidAt !== undefined) payment.paidAt = new Date(dto.paidAt);

      const saved = await manager.save(payment);

      await this.reimbursements.reallocate(
        manager,
        companyId,
        saved.workerId,
      );

      // Defter yozuvini yangi summaga moslaymiz (teskari + qayta).
      await this.ledgerService.reverseByRef(
        manager,
        LedgerRefType.EMPLOYEE_PAYMENT,
        saved.id,
        { note: "To'lov yangilandi (teskari)" },
      );
      await this.ledgerService.postSource(
        manager,
        LedgerService.deriveFromEmployeePayment(saved),
      );

      await this.audit.record(
        {
          entityType: FinancialAuditEntityType.EMPLOYEE_PAYMENT,
          entityId: saved.id,
          action: FinancialAuditAction.UPDATE,
          actor: user,
          snapshot: {
            before,
            after: {
              workerId: saved.workerId,
              amount: saved.amount,
              type: saved.type,
              paidAt: saved.paidAt,
              note: saved.note,
            },
          },
        },
        manager,
      );

      return saved;
    });
  }

  async deletePayment(id: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();

    return this.dataSource.transaction(async (manager) => {
      const payment = await manager.findOne(EmployeePayment, {
        where: { id, companyId },
      });
      if (!payment) throw new NotFoundException("To'lov topilmadi");
      await this.periodLock.assertOpen(payment.paidAt, "xodim to'lovi");

      const workerId = payment.workerId;
      await this.ledgerService.reverseByRef(
        manager,
        LedgerRefType.EMPLOYEE_PAYMENT,
        payment.id,
        { note: "To'lov o'chirildi (teskari)" },
      );
      await this.audit.record(
        {
          entityType: FinancialAuditEntityType.EMPLOYEE_PAYMENT,
          entityId: payment.id,
          action: FinancialAuditAction.DELETE,
          actor: user,
          snapshot: {
            workerId,
            amount: payment.amount,
            type: payment.type,
            paidAt: payment.paidAt,
            note: payment.note,
          },
        },
        manager,
      );
      await manager.remove(payment);
      await this.reimbursements.reallocate(manager, companyId, workerId);
      return { ok: true };
    });
  }

  /**
   * Barcha xodimlar hisobi.
   * Qoldiq = ish haqi + barcha tasdiqlangan cho'ntak chiqimlari − berilgan pul.
   * Qaytariladigan = hali qaytarilmagan qoldiq (amount − reimbursed_amount).
   * Qoldiq > 0 → korxona qarzdor; < 0 → xodim qarzdor.
   */
  async getAccounts() {
    const companyId = this.tenantService.requireCompanyId();

    const [
      accrualRows,
      paidRows,
      employeeExpenseRows,
      unreimbursedRows,
      adjustmentRows,
      users,
    ] = await Promise.all([
      this.entryRepo
        .createQueryBuilder('e')
        .innerJoin('e.payroll', 'payroll')
        .select('e.worker_id', 'workerId')
        .addSelect(
          'COALESCE(SUM(CAST(e.earned_amount AS DECIMAL)), 0)',
          'total',
        )
        .where('e.company_id = :companyId', { companyId })
        .andWhere('payroll.status = :status', {
          status: PayrollStatus.FINALIZED,
        })
        .groupBy('e.worker_id')
        .getRawMany<{ workerId: string; total: string }>(),
      this.employeePaymentRepo
        .createQueryBuilder('p')
        .select('p.worker_id', 'workerId')
        .addSelect('COALESCE(SUM(CAST(p.amount AS DECIMAL)), 0)', 'total')
        .where('p.company_id = :companyId', { companyId })
        .groupBy('p.worker_id')
        .getRawMany<{ workerId: string; total: string }>(),
      this.expenseRepo
        .createQueryBuilder('e')
        .select('e.payer_id', 'workerId')
        .addSelect('COALESCE(SUM(CAST(e.amount AS DECIMAL)), 0)', 'total')
        .where('e.company_id = :companyId', { companyId })
        .andWhere('e.status = :status', { status: ExpenseStatus.APPROVED })
        .andWhere('e.paid_by = :paidBy', { paidBy: ExpensePaidBy.EMPLOYEE })
        .andWhere('e.payer_id IS NOT NULL')
        .groupBy('e.payer_id')
        .getRawMany<{ workerId: string; total: string }>(),
      this.expenseRepo
        .createQueryBuilder('e')
        .select('e.payer_id', 'workerId')
        .addSelect(
          `COALESCE(SUM(
              GREATEST(
                CAST(e.amount AS DECIMAL) - CAST(COALESCE(e.reimbursed_amount, 0) AS DECIMAL),
                0
              )
            ), 0)`,
          'total',
        )
        .where('e.company_id = :companyId', { companyId })
        .andWhere('e.status = :status', { status: ExpenseStatus.APPROVED })
        .andWhere('e.paid_by = :paidBy', { paidBy: ExpensePaidBy.EMPLOYEE })
        .andWhere('e.reimbursed_at IS NULL')
        .andWhere('e.payer_id IS NOT NULL')
        .groupBy('e.payer_id')
        .getRawMany<{ workerId: string; total: string }>(),
      this.adjustmentRepo
        .createQueryBuilder('a')
        .select('a.worker_id', 'workerId')
        .addSelect(
          `COALESCE(SUM(
              CASE WHEN a.type = 'bonus' THEN CAST(a.amount AS DECIMAL)
                   ELSE -CAST(a.amount AS DECIMAL) END
            ), 0)`,
          'total',
        )
        .where('a.company_id = :companyId', { companyId })
        .groupBy('a.worker_id')
        .getRawMany<{ workerId: string; total: string }>(),
      this.userRepo.find({
        where: { companyId },
        select: ['id', 'fullName', 'role', 'isActive'],
      }),
    ]);

    const accrualMap = new Map(
      accrualRows.map((r) => [r.workerId, Number(r.total)]),
    );
    const paidMap = new Map(paidRows.map((r) => [r.workerId, Number(r.total)]));
    const employeeExpenseMap = new Map(
      employeeExpenseRows.map((r) => [r.workerId, Number(r.total)]),
    );
    const reimbursableMap = new Map(
      unreimbursedRows.map((r) => [r.workerId, Number(r.total)]),
    );
    const adjustmentMap = new Map(
      adjustmentRows.map((r) => [r.workerId, Number(r.total)]),
    );

    const rows = users
      .filter(
        (u) =>
          u.isActive ||
          accrualMap.has(u.id) ||
          paidMap.has(u.id) ||
          employeeExpenseMap.has(u.id) ||
          adjustmentMap.has(u.id),
      )
      .map((u) => {
        const accrued =
          (accrualMap.get(u.id) ?? 0) + (adjustmentMap.get(u.id) ?? 0);
        const employeeExpenses = employeeExpenseMap.get(u.id) ?? 0;
        const reimbursable = reimbursableMap.get(u.id) ?? 0;
        const paid = paidMap.get(u.id) ?? 0;
        return {
          workerId: u.id,
          workerName: u.fullName,
          role: u.role,
          accrued: accrued.toFixed(2),
          reimbursable: reimbursable.toFixed(2),
          paid: paid.toFixed(2),
          balance: (accrued + employeeExpenses - paid).toFixed(2),
        };
      })
      .sort((a, b) => Number(b.balance) - Number(a.balance));

    const totalOwed = rows.reduce(
      (s, r) => s + Math.max(0, Number(r.balance)),
      0,
    );
    return {
      totalOwedToWorkers: totalOwed.toFixed(2),
      rows,
    };
  }

  /** Bitta xodim hisobi tafsiloti: hisoblangan/berilgan/qoldiq + tranzaksiyalar. */
  async getAccount(workerId: string) {
    const companyId = this.tenantService.requireCompanyId();
    const worker = await this.userRepo.findOne({
      where: { id: workerId, companyId },
      select: ['id', 'fullName', 'role'],
    });
    if (!worker) throw new NotFoundException('Xodim topilmadi');

    // Eski qisman to'lovlar uchun holatni to'g'rilash (90+10=100).
    await this.dataSource.transaction(async (manager) => {
      await this.reimbursements.reallocate(manager, companyId, workerId);
    });

    const [entries, payments, employeeExpenses, adjustments] =
      await Promise.all([
        this.entryRepo.find({
          where: { companyId, workerId },
          relations: ['payroll'],
        }),
        this.employeePaymentRepo.find({
          where: { companyId, workerId },
          relations: ['recordedBy'],
        }),
        this.expenseRepo.find({
          where: {
            companyId,
            payerId: workerId,
            paidBy: ExpensePaidBy.EMPLOYEE,
            status: ExpenseStatus.APPROVED,
          },
          order: { spentAt: 'ASC' },
        }),
        this.adjustmentRepo.find({
          where: { companyId, workerId },
          order: { recordedAt: 'DESC' },
        }),
      ]);

    const finalizedEntries = entries.filter(
      (e) => e.payroll?.status === PayrollStatus.FINALIZED,
    );
    const payrollAccrued = finalizedEntries.reduce(
      (s, e) => s + Number(e.earnedAmount),
      0,
    );
    const adjustmentNet = adjustments.reduce((s, a) => {
      const n = Number(a.amount);
      return a.type === PayrollAdjustmentType.BONUS ? s + n : s - n;
    }, 0);
    const accrued = payrollAccrued + adjustmentNet;
    const remainingDue = (e: Expense) =>
      Math.max(0, Number(e.amount) - (Number(e.reimbursedAmount) || 0));
    const unreimbursedExpenses = employeeExpenses.filter(
      (e) => !e.reimbursedAt && remainingDue(e) > 0.01,
    );
    const employeeExpenseTotal = employeeExpenses.reduce(
      (s, e) => s + Number(e.amount),
      0,
    );
    const reimbursable = unreimbursedExpenses.reduce(
      (s, e) => s + remainingDue(e),
      0,
    );
    const paid = payments.reduce((s, p) => s + Number(p.amount), 0);

    const tx = [
      ...finalizedEntries.map((e) => ({
        id: e.id,
        kind: 'accrual' as const,
        amount: Number(e.earnedAmount).toFixed(2),
        date: e.payroll?.periodTo ?? e.createdAt,
        note: e.payroll
          ? `${e.payroll.periodFrom.toISOString().slice(0, 10)} — ${e.payroll.periodTo.toISOString().slice(0, 10)}`
          : (null as string | null),
        payrollId: e.payrollId ?? e.payroll?.id ?? null,
        periodFrom: e.payroll?.periodFrom ?? null,
        periodTo: e.payroll?.periodTo ?? null,
        baseAmount: e.baseAmount,
        variableAmount: e.variableAmount,
        bonusAmount: e.bonusAmount,
        penaltyAmount: e.penaltyAmount,
        rewashCount: e.rewashCount,
      })),
      ...adjustments.map((a) => ({
        id: a.id,
        kind:
          a.type === PayrollAdjustmentType.BONUS
            ? ('bonus' as const)
            : ('penalty' as const),
        amount: Number(a.amount).toFixed(2),
        date: a.recordedAt,
        note: a.note,
        penaltyType: a.penaltyType,
        payrollId: null as string | null,
        periodFrom: null as Date | null,
        periodTo: null as Date | null,
        baseAmount: null as string | null,
        variableAmount: null as string | null,
        bonusAmount: null as string | null,
        penaltyAmount: null as string | null,
        rewashCount: null as string | null,
      })),
      ...employeeExpenses.map((e) => ({
        id: e.id,
        kind: 'expense_due' as const,
        amount: Number(e.amount).toFixed(2),
        date: e.spentAt,
        note: e.note,
        payrollId: null as string | null,
        periodFrom: null as Date | null,
        periodTo: null as Date | null,
        baseAmount: null as string | null,
        variableAmount: null as string | null,
        bonusAmount: null as string | null,
        penaltyAmount: null as string | null,
        rewashCount: null as string | null,
      })),
      ...payments.map((p) => ({
        id: p.id,
        kind:
          p.type === PayrollPaymentType.ADVANCE
            ? ('advance' as const)
            : p.type === PayrollPaymentType.REIMBURSEMENT
              ? ('reimbursement' as const)
              : ('settlement' as const),
        amount: Number(p.amount).toFixed(2),
        date: p.paidAt,
        note: p.note,
        payrollId: null as string | null,
        periodFrom: null as Date | null,
        periodTo: null as Date | null,
        baseAmount: null as string | null,
        variableAmount: null as string | null,
        bonusAmount: null as string | null,
        penaltyAmount: null as string | null,
        rewashCount: null as string | null,
      })),
    ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    return {
      workerId,
      workerName: worker.fullName,
      role: worker.role,
      accrued: accrued.toFixed(2),
      reimbursable: reimbursable.toFixed(2),
      paid: paid.toFixed(2),
      balance: (accrued + employeeExpenseTotal - paid).toFixed(2),
      unreimbursedExpenses: unreimbursedExpenses.map((e) => ({
        id: e.id,
        amount: remainingDue(e).toFixed(2),
        category: e.category,
        note: e.note,
        spentAt: e.spentAt,
      })),
      transactions: tx,
    };
  }

  /**
   * Xodimning barcha jarimalari — kechish majburiyati, qayta yuvish, qo‘lda.
   * Oxirgi 24 oy oralig‘idagi qayta yuvishlar; majburiyat/qo‘lda — limitsub.
   */
  async getMyPenalties(workerId: string) {
    const companyId = this.tenantService.requireCompanyId();
    const worker = await this.userRepo.findOne({
      where: { id: workerId, companyId },
      select: ['id', 'fullName', 'role'],
    });
    if (!worker) throw new NotFoundException('Xodim topilmadi');

    const to = new Date();
    const from = new Date(to);
    from.setFullYear(from.getFullYear() - 2);

    const [liabilities, adjustments, payRows] = await Promise.all([
      this.staffLiabilityRepo.find({
        where: { companyId, workerId },
        relations: [
          'order',
          'order.customer',
          'waiverRequest',
          'waiverRequest.reviewedBy',
        ],
        order: { createdAt: 'DESC' },
        take: 300,
      }),
      this.adjustmentRepo.find({
        where: {
          companyId,
          workerId,
          type: PayrollAdjustmentType.PENALTY,
        },
        relations: ['recordedBy', 'order'],
        order: { recordedAt: 'DESC' },
        take: 300,
      }),
      this.computeEmployeePay(from, to, true, [workerId]),
    ]);

    const me = payRows.find((r) => r.workerId === workerId);
    const rewashLines = me?.penaltyLines ?? [];

    type PenaltyItem = {
      id: string;
      source: 'liability' | 'rewash' | 'manual' | 'discrepancy';
      penaltyType: StaffPenaltyType;
      amount: string;
      status: 'open' | 'settled' | 'recorded';
      note: string | null;
      orderId: string | null;
      orderNumber: number | null;
      customerName: string | null;
      serviceName: string | null;
      createdAt: string;
      settledAt: string | null;
      settlementMethod: string | null;
      /** Jarimani yozgan / rad etgan / qaytargan xodim. */
      recordedByName: string | null;
      recordedByRole: string | null;
      rejectReason: string | null;
      locked: boolean;
    };

    const items: PenaltyItem[] = [];

    for (const l of liabilities) {
      const reviewer = l.waiverRequest?.reviewedBy;
      const onAccount =
        l.status === StaffLiabilityStatus.SETTLED &&
        l.settlementMethod === StaffLiabilitySettlementMethod.ACCOUNT;
      items.push({
        id: `liability:${l.id}`,
        source: 'liability',
        penaltyType: l.penaltyType,
        amount: Number(l.amount).toFixed(2),
        status:
          l.status === StaffLiabilityStatus.OPEN
            ? 'open'
            : onAccount
              ? 'recorded'
              : 'settled',
        note: l.waiverRequest?.rejectReason ?? l.settlementNote,
        orderId: l.orderId,
        orderNumber: l.order?.orderNumber ?? null,
        customerName: l.order?.customer?.fullName ?? null,
        serviceName: null,
        createdAt: l.createdAt.toISOString(),
        settledAt: l.settledAt?.toISOString() ?? null,
        settlementMethod: l.settlementMethod,
        recordedByName: reviewer?.fullName ?? null,
        recordedByRole: reviewer?.role ?? null,
        rejectReason: l.waiverRequest?.rejectReason ?? null,
        locked: l.status === StaffLiabilityStatus.SETTLED,
      });
    }

    // Kechish jarimasi — liability qatorida; adjustment faqat hisob/defter uchun.
    // To‘lov farqi — adjustment, lekin avtomatik (qo‘lda emas).
    const manualAdjustments = adjustments.filter(
      (a) =>
        a.penaltyType !== StaffPenaltyType.WAIVER_REJECTED &&
        a.penaltyType !== StaffPenaltyType.PAYMENT_DISCREPANCY,
    );
    const discrepancyAdjustments = adjustments.filter(
      (a) => a.penaltyType === StaffPenaltyType.PAYMENT_DISCREPANCY,
    );
    for (const a of [...discrepancyAdjustments, ...manualAdjustments]) {
      items.push({
        id: `manual:${a.id}`,
        source:
          a.penaltyType === StaffPenaltyType.PAYMENT_DISCREPANCY
            ? 'discrepancy'
            : 'manual',
        penaltyType: a.penaltyType ?? StaffPenaltyType.OTHER,
        amount: Number(a.amount).toFixed(2),
        status: 'recorded',
        note: a.note,
        orderId: a.orderId,
        orderNumber: a.order?.orderNumber ?? null,
        customerName: null,
        serviceName: null,
        createdAt: a.recordedAt.toISOString(),
        settledAt: null,
        settlementMethod: null,
        recordedByName: a.recordedBy?.fullName ?? null,
        recordedByRole: a.recordedBy?.role ?? null,
        rejectReason: null,
        locked: true,
      });
    }

    for (const r of rewashLines) {
      items.push({
        id: `rewash:${r.workLogId}`,
        source: 'rewash',
        penaltyType: StaffPenaltyType.REWASH,
        amount: Number(r.amount).toFixed(2),
        status: r.locked ? 'settled' : 'open',
        note: r.reason,
        orderId: r.orderId,
        orderNumber: r.orderNumber,
        customerName: null,
        serviceName: r.serviceName,
        createdAt: r.returnedAt,
        settledAt: r.locked ? r.periodTo : null,
        settlementMethod: r.locked ? StaffLiabilitySettlementMethod.PAYROLL : null,
        recordedByName: r.returnedByName,
        recordedByRole: r.returnedByRole,
        rejectReason: null,
        locked: r.locked,
      });
    }

    items.sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );

    const openItems = items.filter((i) => i.status === 'open');
    const openTotal = openItems.reduce((s, i) => s + Number(i.amount), 0);
    const recordedTotal = items
      .filter((i) => i.source === 'manual')
      .reduce((s, i) => s + Number(i.amount), 0);
    const settledTotal = items
      .filter((i) => i.status === 'settled')
      .reduce((s, i) => s + Number(i.amount), 0);
    const total = items.reduce((s, i) => s + Number(i.amount), 0);

    return {
      workerId,
      workerName: worker.fullName,
      role: worker.role,
      summary: {
        openCount: openItems.length,
        openTotal: openTotal.toFixed(2),
        recordedTotal: recordedTotal.toFixed(2),
        settledTotal: settledTotal.toFixed(2),
        total: total.toFixed(2),
        liabilityCount: liabilities.length,
        rewashCount: rewashLines.length,
        manualCount: manualAdjustments.length,
      },
      items,
    };
  }

  // ─── Sozlamalar ───────────────────────────────────────────────

  async getSettings() {
    const companyId = this.tenantService.requireCompanyId();
    let settings = await this.settingsRepo.findOne({ where: { companyId } });
    if (!settings) {
      settings = this.settingsRepo.create({ companyId });
    }
    return settings;
  }

  async updateSettings(dto: UpdatePayrollSettingsDto) {
    const companyId = this.tenantService.requireCompanyId();
    let settings = await this.settingsRepo.findOne({ where: { companyId } });
    if (!settings) settings = this.settingsRepo.create({ companyId });
    const before = settings.id
      ? this.payrollSettingsSnapshot(settings)
      : null;

    if (dto.payModel !== undefined) settings.payModel = dto.payModel;
    const num = (v?: number) => (v != null ? v.toFixed(2) : undefined);
    const pct = (v?: number) => (v != null ? v.toFixed(3) : undefined);
    if (dto.washerPercent !== undefined)
      settings.washerPercent = pct(dto.washerPercent)!;
    if (dto.packagerPercent !== undefined)
      settings.packagerPercent = pct(dto.packagerPercent)!;
    if (dto.onSiteWasherPercent !== undefined)
      settings.onSiteWasherPercent = pct(dto.onSiteWasherPercent)!;
    if (dto.driverPickupPercent !== undefined)
      settings.driverPickupPercent = pct(dto.driverPickupPercent)!;
    if (dto.driverDeliveryPercent !== undefined)
      settings.driverDeliveryPercent = pct(dto.driverDeliveryPercent)!;
    if (dto.operatorCommissionPercent !== undefined)
      settings.operatorCommissionPercent = pct(dto.operatorCommissionPercent)!;
    if (dto.operatorPerOrder !== undefined)
      settings.operatorPerOrder = num(dto.operatorPerOrder)!;
    if (dto.operatorMinOrderAmount !== undefined)
      settings.operatorMinOrderAmount = num(dto.operatorMinOrderAmount)!;
    if (dto.rewashPenaltyMode !== undefined)
      settings.rewashPenaltyMode = dto.rewashPenaltyMode;
    if (dto.rewashPenaltyEnabled !== undefined)
      settings.rewashPenaltyEnabled = dto.rewashPenaltyEnabled;
    if (dto.rewashPenaltyFixed !== undefined)
      settings.rewashPenaltyFixed = num(dto.rewashPenaltyFixed)!;
    if (dto.rewashFreeQuota !== undefined)
      settings.rewashFreeQuota = Math.max(0, Math.floor(dto.rewashFreeQuota));
    if (dto.rewashRateThresholdPercent !== undefined)
      settings.rewashRateThresholdPercent = pct(
        dto.rewashRateThresholdPercent,
      )!;
    if (dto.rewashSplitInternalWasherPercent !== undefined) {
      settings.rewashSplitInternalWasherPercent = pct(
        Math.min(100, Math.max(0, dto.rewashSplitInternalWasherPercent)),
      )!;
    }
    if (dto.rewashSplitClientWasherPercent !== undefined) {
      settings.rewashSplitClientWasherPercent = pct(
        Math.min(100, Math.max(0, dto.rewashSplitClientWasherPercent)),
      )!;
    }

    const saved = await this.settingsRepo.save(settings);
    await this.domainAudit.record({
      entityType: DomainAuditEntityType.PAYROLL_SETTINGS,
      entityId: saved.id,
      action: before ? DomainAuditAction.UPDATE : DomainAuditAction.CREATE,
      snapshot: {
        before,
        after: this.payrollSettingsSnapshot(saved),
      },
    });
    return saved;
  }

  // ─── Kompensatsiya rejalari ───────────────────────────────────

  /** Xodim rejasi (yo'q bo'lsa kompaniya default + oklad dan virtual). */
  async getCompensationPlan(workerId: string) {
    const companyId = this.tenantService.requireCompanyId();
    const worker = await this.userRepo.findOne({
      where: { id: workerId, companyId },
    });
    if (!worker) throw new NotFoundException('Xodim topilmadi');

    const settings = await this.getSettings();
    let plan = await this.planRepo.findOne({ where: { companyId, workerId } });
    if (!plan) {
      const base = Number(worker.monthlySalary) || 0;
      plan = this.planRepo.create({
        companyId,
        workerId,
        wageType: base > 0 ? WageType.MONTHLY : WageType.NONE,
        baseMonthly: worker.monthlySalary ?? '0',
        inheritRates: true,
        operatorMinOrderAmount: settings.operatorMinOrderAmount ?? '0',
      });
    }

    const resolved = this.resolveRates(worker, settings, plan);
    return {
      ...plan,
      workerName: worker.fullName,
      workerRole: worker.role,
      resolved,
      serviceRates: await this.resolveServiceRates(worker.role, resolved, plan),
    };
  }

  /**
   * Admin uchun: barcha aktiv xizmatlar va ularning ishchi tariflari.
   * `missing` — tarif belgilanmagan xizmatlar soni (ogohlantirish uchun).
   */
  async getServiceRates() {
    const companyId = this.tenantService.requireCompanyId();
    const services = await this.serviceRepo.find({
      where: { companyId, isActive: true },
      order: { name: 'ASC' },
    });

    const rows = services.map((s) => ({
      serviceId: s.id,
      serviceName: s.name,
      unitType: s.unitType,
      fulfillmentScope: s.fulfillmentScope,
      washerRate: Number(s.washerRate) || 0,
      packagerRate: Number(s.packagerRate) || 0,
      onSiteWasherRate: Number(s.onSiteWasherRate) || 0,
    }));

    return {
      rows,
      missing: rows.filter((r) => {
        if (r.fulfillmentScope === ServiceFulfillmentScope.ON_SITE) {
          return r.onSiteWasherRate <= 0;
        }
        // workshop va both — sex rollari majburiy
        return r.washerRate <= 0 || r.packagerRate <= 0;
      }).length,
    };
  }

  /**
   * Ko'p xizmat tarifini bir marta saqlash (sozlamalar sahifasidagi jadval).
   * Boshqa kompaniyaning xizmati yuborilsa rad etiladi.
   */
  async updateServiceRates(dto: UpdateServiceRatesDto) {
    const companyId = this.tenantService.requireCompanyId();
    if (!dto.rates.length) return this.getServiceRates();

    const ids = [...new Set(dto.rates.map((r) => r.serviceId))];
    const services = await this.serviceRepo.find({
      where: { id: In(ids), companyId },
    });
    if (services.length !== ids.length) {
      throw new NotFoundException('Xizmat topilmadi');
    }

    const byId = new Map(services.map((s) => [s.id, s]));
    for (const row of dto.rates) {
      const service = byId.get(row.serviceId);
      if (!service) continue;
      const before = {
        name: service.name,
        washerRate: service.washerRate,
        packagerRate: service.packagerRate,
        onSiteWasherRate: service.onSiteWasherRate,
      };
      service.washerRate = row.washerRate.toFixed(2);
      service.packagerRate = row.packagerRate.toFixed(2);
      if (row.onSiteWasherRate != null) {
        service.onSiteWasherRate = row.onSiteWasherRate.toFixed(2);
      }
      await this.domainAudit.record({
        entityType: DomainAuditEntityType.SERVICE,
        entityId: service.id,
        action: DomainAuditAction.UPDATE,
        note: 'service_rates',
        snapshot: {
          before,
          after: {
            name: service.name,
            washerRate: service.washerRate,
            packagerRate: service.packagerRate,
            onSiteWasherRate: service.onSiteWasherRate,
          },
        },
      });
    }

    await this.serviceRepo.save([...byId.values()]);
    return this.getServiceRates();
  }

  /**
   * Xodim uchun xizmat kesimidagi tariflar ro'yxati.
   * Faqat unitLabor rollar va birlik modeli.
   * Menejer (dualLabor): yuvish + qadoqlash stavkalari.
   */
  private async resolveServiceRates(
    role: UserRole,
    rates: ResolvedRates,
    plan: CompensationPlan | null,
  ) {
    const pay = rolePayFor(role);
    if (!pay.unitLabor || rates.payModel === PayModel.PERCENT) return [];

    const companyId = this.tenantService.requireCompanyId();
    const services = await this.serviceRepo.find({
      where: { companyId, isActive: true },
      order: { name: 'ASC' },
    });

    const overrides =
      plan && plan.inheritRates === false ? plan.serviceRateOverrides : null;

    return services
      .filter((s) => {
        if (role === UserRole.ON_SITE_WASHER) {
          return serviceMatchesFulfillment(
            s.fulfillmentScope,
            OrderFulfillmentMode.ON_SITE,
          );
        }
        return serviceMatchesFulfillment(
          s.fulfillmentScope,
          OrderFulfillmentMode.WORKSHOP,
        );
      })
      .map((s) => {
        if (pay.dualLabor) {
          const companyWash = Number(s.washerRate) || 0;
          const companyPack = Number(s.packagerRate) || 0;
          const washOverride = findServiceRateOverride(
            overrides,
            s.id,
            'wash',
            role,
          );
          const packOverride = findServiceRateOverride(
            overrides,
            s.id,
            'pack',
            role,
          );
          const rate = washOverride ?? companyWash;
          const packRate = packOverride ?? companyPack;
          return {
            serviceId: s.id,
            serviceName: s.name,
            unitType: s.unitType,
            rate,
            companyRate: companyWash,
            packRate,
            companyPackRate: companyPack,
            overridden: washOverride != null,
            packOverridden: packOverride != null,
          };
        }

        let companyRate = 0;
        let side: LaborSide = 'wash';
        if (role === UserRole.PACKAGER) {
          companyRate = Number(s.packagerRate) || 0;
          side = 'pack';
        } else if (role === UserRole.ON_SITE_WASHER) {
          companyRate =
            Number(s.onSiteWasherRate) > 0
              ? Number(s.onSiteWasherRate)
              : Number(s.washerRate) || 0;
          side = 'on_site';
        } else {
          companyRate = Number(s.washerRate) || 0;
          side = 'wash';
        }

        const override = findServiceRateOverride(overrides, s.id, side, role);
        const rate = override ?? companyRate;
        return {
          serviceId: s.id,
          serviceName: s.name,
          unitType: s.unitType,
          rate,
          companyRate,
          overridden: override != null,
        };
      })
      .filter((r) => {
        const pack = 'packRate' in r ? Number(r.packRate) || 0 : 0;
        const companyPack =
          'companyPackRate' in r ? Number(r.companyPackRate) || 0 : 0;
        return (
          r.rate > 0 ||
          r.companyRate > 0 ||
          r.overridden ||
          pack > 0 ||
          companyPack > 0
        );
      });
  }

  /** Birlik stavkasi: shaxsiy override > xizmat katalogi. */
  private companyUnitRate(
    service: Pick<Service, 'washerRate' | 'packagerRate' | 'onSiteWasherRate'>,
    role: WorkLogRole,
  ): number {
    const raw =
      role === WorkLogRole.PACKAGER
        ? service.packagerRate
        : role === WorkLogRole.ON_SITE_WASHER
          ? Number(service.onSiteWasherRate) > 0
            ? service.onSiteWasherRate
            : service.washerRate
          : service.washerRate;
    return Number(raw) || 0;
  }

  private resolveUnitRate(
    plan: CompensationPlan | null,
    rates: ResolvedRates,
    service: Pick<
      Service,
      'id' | 'washerRate' | 'packagerRate' | 'onSiteWasherRate'
    >,
    workRole: WorkLogRole,
    workerRole: UserRole,
  ): number {
    if (
      plan &&
      plan.inheritRates === false &&
      rates.payModel === PayModel.PER_UNIT &&
      plan.serviceRateOverrides?.length
    ) {
      const side = laborSideFromWorkLogRole(workRole);
      if (side) {
        const hit = findServiceRateOverride(
          plan.serviceRateOverrides,
          service.id,
          side,
          workerRole,
        );
        if (hit != null) return hit;
      }
    }
    return this.companyUnitRate(service, workRole);
  }

  /**
   * Foiz: ish tomoniga qarab (menejer qadoqlasa — packager%).
   * Shaxsiy foiz faqat «asosiy» tomonga (yuvish/joyida/qadoqlovchi roli);
   * menejer qadoqlashda kompaniya packager% (aks holda bitta maydon chalkashadi).
   */
  private resolveWorkPercent(
    worker: User,
    settings: PayrollSettings,
    plan: CompensationPlan | null,
    rates: ResolvedRates,
    workRole: WorkLogRole,
  ): number {
    const inherit = plan?.inheritRates !== false;
    if (workRole === WorkLogRole.PACKAGER) {
      if (inherit || worker.role === UserRole.MANAGER) {
        return Number(settings.packagerPercent) || 0;
      }
      return Number(rates.percent) || 0;
    }
    if (workRole === WorkLogRole.ON_SITE_WASHER) {
      return inherit
        ? Number(settings.onSiteWasherPercent) || 0
        : Number(rates.percent) || 0;
    }
    return inherit
      ? Number(settings.washerPercent) || 0
      : Number(rates.percent) || 0;
  }

  async updateCompensationPlan(
    workerId: string,
    dto: UpdateCompensationPlanDto,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const worker = await this.userRepo.findOne({
      where: { id: workerId, companyId },
    });
    if (!worker) throw new NotFoundException('Xodim topilmadi');

    const settings = await this.getSettings();
    let plan = await this.planRepo.findOne({ where: { companyId, workerId } });
    const isNew = !plan;
    if (!plan) {
      const base = Number(worker.monthlySalary) || 0;
      plan = this.planRepo.create({
        companyId,
        workerId,
        wageType: base > 0 ? WageType.MONTHLY : WageType.NONE,
        baseMonthly: worker.monthlySalary ?? '0',
        inheritRates: true,
        operatorMinOrderAmount: settings.operatorMinOrderAmount ?? '0',
      });
    }
    const before = isNew ? null : this.compensationPlanSnapshot(plan);

    const num = (v?: number) => (v != null ? v.toFixed(2) : undefined);
    const pct = (v?: number) => (v != null ? v.toFixed(3) : undefined);

    if (dto.wageType !== undefined) plan.wageType = dto.wageType;
    if (dto.baseMonthly !== undefined) plan.baseMonthly = num(dto.baseMonthly)!;
    if (dto.dailyRate !== undefined) plan.dailyRate = num(dto.dailyRate)!;

    // «Faqat ish» — asosiy summalar nol; oylik/kunlik tanlansa ikkinchisi tozalanadi.
    if (plan.wageType === WageType.NONE) {
      plan.baseMonthly = '0.00';
      plan.dailyRate = '0.00';
    } else if (plan.wageType === WageType.MONTHLY) {
      plan.dailyRate = '0.00';
    } else if (plan.wageType === WageType.DAILY) {
      plan.baseMonthly = '0.00';
    }

    if (dto.inheritRates !== undefined) plan.inheritRates = dto.inheritRates;
    if (dto.payModel !== undefined) plan.payModel = dto.payModel;
    if (dto.percent !== undefined) plan.percent = pct(dto.percent)!;
    if (dto.driverPickupPercent !== undefined)
      plan.driverPickupPercent = pct(dto.driverPickupPercent)!;
    if (dto.driverDeliveryPercent !== undefined)
      plan.driverDeliveryPercent = pct(dto.driverDeliveryPercent)!;
    if (dto.operatorCommissionPercent !== undefined)
      plan.operatorCommissionPercent = pct(dto.operatorCommissionPercent)!;
    if (dto.operatorPerOrder !== undefined)
      plan.operatorPerOrder = num(dto.operatorPerOrder)!;
    if (dto.operatorMinOrderAmount !== undefined)
      plan.operatorMinOrderAmount = num(dto.operatorMinOrderAmount)!;
    if (dto.pendingBonus !== undefined)
      plan.pendingBonus = num(dto.pendingBonus)!;

    // Shaxsiy birlik stavkalari — faqat custom + per_unit; aks holda tozalanadi.
    const effectiveInherit = plan.inheritRates !== false;
    const effectiveModel = plan.payModel ?? settings.payModel;
    const workerPay = rolePayFor(worker.role);
    if (
      !workerPay.unitLabor ||
      effectiveInherit ||
      effectiveModel !== PayModel.PER_UNIT
    ) {
      plan.serviceRateOverrides = null;
    } else if (dto.serviceRateOverrides !== undefined) {
      plan.serviceRateOverrides = dto.serviceRateOverrides
        .filter((r) => r.serviceId)
        .map((r) => ({
          serviceId: r.serviceId,
          rate: Math.max(0, Number(r.rate) || 0),
          ...(r.side ? { side: r.side } : {}),
        }));
    }

    // Kassir/admin — «faqat ish» yo‘q.
    if (!workerPay.allowWageNone && plan.wageType === WageType.NONE) {
      plan.wageType = WageType.MONTHLY;
    }
    // Ish tariflari yo‘q rollarda inherit/custom maydonlarni tozalash.
    if (!hasWorkRates(worker.role)) {
      plan.inheritRates = true;
      plan.payModel = null;
      plan.percent = '0.000';
      plan.serviceRateOverrides = null;
      plan.driverPickupPercent = '0.000';
      plan.driverDeliveryPercent = '0.000';
      plan.operatorCommissionPercent = '0.000';
      plan.operatorPerOrder = '0.00';
      plan.operatorMinOrderAmount = '0.00';
    }

    const saved = await this.planRepo.save(plan);

    await this.domainAudit.record({
      entityType: DomainAuditEntityType.COMPENSATION_PLAN,
      entityId: saved.id,
      action: isNew ? DomainAuditAction.CREATE : DomainAuditAction.UPDATE,
      note: worker.fullName,
      snapshot: {
        before,
        after: this.compensationPlanSnapshot(saved),
        workerId,
        workerName: worker.fullName,
      },
    });

    // Oklad sync — Users sahifasi ham ishlayversin.
    // Sync users.monthly_salary — faqat oylik rejimda; boshqasida 0.
    if (saved.wageType === WageType.MONTHLY) {
      worker.monthlySalary = saved.baseMonthly;
      await this.userRepo.save(worker);
    } else if (
      saved.wageType === WageType.NONE ||
      saved.wageType === WageType.DAILY
    ) {
      worker.monthlySalary = '0.00';
      await this.userRepo.save(worker);
    }

    const resolved = this.resolveRates(worker, settings, saved);
    return {
      ...saved,
      workerName: worker.fullName,
      workerRole: worker.role,
      resolved,
      serviceRates: await this.resolveServiceRates(
        worker.role,
        resolved,
        saved,
      ),
    };
  }

  private resolveRates(
    worker: User,
    settings: PayrollSettings,
    plan: CompensationPlan | null,
  ): ResolvedRates {
    const pay = rolePayFor(worker.role);
    const baseMonthly = plan
      ? Number(plan.baseMonthly) || 0
      : Number(worker.monthlySalary) || 0;
    const inherit = plan?.inheritRates !== false;
    const role = worker.role;

    // Kassir/admin — ish tariflari yo‘q; inherit maydonlari ishlatilmaydi.
    if (!hasWorkRates(worker.role)) {
      let wageType = plan?.wageType ?? WageType.MONTHLY;
      if (!pay.allowWageNone && wageType === WageType.NONE) {
        wageType = WageType.MONTHLY;
      }
      return {
        wageType,
        baseMonthly,
        dailyRate: Number(plan?.dailyRate) || 0,
        payModel: settings.payModel,
        percent: 0,
        driverPickupPercent: 0,
        driverDeliveryPercent: 0,
        operatorCommissionPercent: 0,
        operatorPerOrder: 0,
        operatorMinOrderAmount: 0,
        pendingBonus: Number(plan?.pendingBonus) || 0,
      };
    }

    const companyPercent =
      role === UserRole.PACKAGER
        ? Number(settings.packagerPercent)
        : role === UserRole.ON_SITE_WASHER
          ? Number(settings.onSiteWasherPercent)
          : Number(settings.washerPercent);

    return {
      wageType: plan?.wageType ?? WageType.MONTHLY,
      baseMonthly,
      dailyRate: Number(plan?.dailyRate) || 0,
      payModel: !inherit && plan?.payModel ? plan.payModel : settings.payModel,
      percent: inherit ? companyPercent : Number(plan?.percent) || 0,
      driverPickupPercent: inherit
        ? Number(settings.driverPickupPercent) || 0
        : Number(plan?.driverPickupPercent) || 0,
      driverDeliveryPercent: inherit
        ? Number(settings.driverDeliveryPercent) || 0
        : Number(plan?.driverDeliveryPercent) || 0,
      operatorCommissionPercent: inherit
        ? Number(settings.operatorCommissionPercent) || 0
        : Number(plan?.operatorCommissionPercent) || 0,
      operatorPerOrder: inherit
        ? Number(settings.operatorPerOrder) || 0
        : Number(plan?.operatorPerOrder) || 0,
      operatorMinOrderAmount: inherit
        ? Number(settings.operatorMinOrderAmount) || 0
        : plan
          ? Number(plan.operatorMinOrderAmount) || 0
          : Number(settings.operatorMinOrderAmount) || 0,
      pendingBonus: Number(plan?.pendingBonus) || 0,
    };
  }

  // ─── Baza oylik (davrga proporsional) ─────────────────────────

  /** Belgilangan oylikni davr kunlariga proporsional hisoblaydi (oy = 28–31 kun). */
  private prorateBase(
    monthlySalary: number,
    from: Date,
    to: Date,
    uncoveredDays?: number,
  ): number {
    if (monthlySalary <= 0) return 0;
    const days =
      uncoveredDays !== undefined
        ? uncoveredDays
        : Math.max(1, Math.round((to.getTime() - from.getTime()) / DAY_MS) + 1);
    if (days <= 0) return 0;
    const wall = new Date(from.getTime() + BUSINESS_OFFSET_MS);
    const daysInMonth = new Date(
      Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth() + 1, 0),
    ).getUTCDate();
    const ratio = Math.min(days / daysInMonth, 1);
    return monthlySalary * ratio;
  }

  private businessDayKey(d: Date): string {
    const wall = new Date(d.getTime() + BUSINESS_OFFSET_MS);
    return wall.toISOString().slice(0, 10);
  }

  /**
   * Xodim bo'yicha yopilgan payroll oraliklari (baza qayta hisoblanmasligi uchun).
   * Yakka yopish boshqa xodimlarning ochiq kunlariga ta'sir qilmaydi.
   */
  private async getFinalizedPeriodsByWorker(
    companyId: string,
  ): Promise<Map<string, { from: Date; to: Date }[]>> {
    const rows = await this.entryRepo
      .createQueryBuilder('e')
      .innerJoin('e.payroll', 'p')
      .select('e.worker_id', 'workerId')
      .addSelect('p.period_from', 'periodFrom')
      .addSelect('p.period_to', 'periodTo')
      .where('e.company_id = :companyId', { companyId })
      .andWhere('p.status = :status', { status: PayrollStatus.FINALIZED })
      .getRawMany<{
        workerId: string;
        periodFrom: Date | string;
        periodTo: Date | string;
      }>();

    const map = new Map<string, { from: Date; to: Date }[]>();
    for (const r of rows) {
      const list = map.get(r.workerId) ?? [];
      list.push({
        from: new Date(r.periodFrom),
        to: new Date(r.periodTo),
      });
      map.set(r.workerId, list);
    }
    return map;
  }

  private isBusinessDayCovered(
    dayKey: string,
    closed: { from: Date; to: Date }[],
  ): boolean {
    for (const c of closed) {
      const cf = this.businessDayKey(c.from);
      const ct = this.businessDayKey(c.to);
      if (dayKey >= cf && dayKey <= ct) return true;
    }
    return false;
  }

  /** [from, to] ichida hali yopilmagan kalendar kunlari soni. */
  private countUncoveredBusinessDays(
    from: Date,
    to: Date,
    closed: { from: Date; to: Date }[],
  ): number {
    if (!closed.length) {
      return Math.max(
        1,
        Math.round((to.getTime() - from.getTime()) / DAY_MS) + 1,
      );
    }
    const startKey = this.businessDayKey(from);
    const endKey = this.businessDayKey(to);
    let [y, m, d] = startKey.split('-').map(Number);
    let n = 0;
    for (;;) {
      const key = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      if (key > endKey) break;
      if (!this.isBusinessDayCovered(key, closed)) n += 1;
      const next = new Date(Date.UTC(y, m - 1, d + 1));
      y = next.getUTCFullYear();
      m = next.getUTCMonth() + 1;
      d = next.getUTCDate();
    }
    return n;
  }

  // ─── O'zgaruvchi haq (ledger + buyurtma) ──────────────────────

  /**
   * Xizmatning o'zida belgilangan tarif (so'm/m², so'm/dona yoki so'm/kg).
   * 0 yoki belgilanmagan bo'lsa null — chaqiruvchi umumiy tarifga qaytadi.
   */
  private serviceRate(item: OrderItem, role: WorkLogRole): number | null {
    const raw =
      role === WorkLogRole.PACKAGER
        ? item.service.packagerRate
        : role === WorkLogRole.ON_SITE_WASHER
          ? Number(item.service.onSiteWasherRate) > 0
            ? item.service.onSiteWasherRate
            : item.service.washerRate
          : item.service.washerRate;
    const rate = Number(raw) || 0;
    return rate > 0 ? rate : null;
  }

  /**
   * Ish yakunida saqlanadigan tarif/foiz snapshoti.
   * Keyingi narx o'zgarishi eski ishlarga ta'sir qilmasin.
   */
  snapshotWorkCompletionRates(
    worker: User,
    settings: PayrollSettings,
    plan: CompensationPlan | null,
    service: Pick<
      Service,
      'id' | 'washerRate' | 'packagerRate' | 'onSiteWasherRate'
    >,
    role: WorkLogRole,
  ): { unitRate: string | null; percent: string | null } {
    const rates = this.resolveRates(worker, settings, plan);
    if (rates.payModel === PayModel.PERCENT) {
      const percent = this.resolveWorkPercent(
        worker,
        settings,
        plan,
        rates,
        role,
      );
      return {
        unitRate: null,
        percent: Number(percent || 0).toFixed(2),
      };
    }
    const unitRate = this.resolveUnitRate(
      plan,
      rates,
      service,
      role,
      worker.role,
    );
    return {
      unitRate: unitRate.toFixed(2),
      percent: null,
    };
  }

  /** Operator/haydovchi foizini buyurtmada muzlatish uchun. */
  async getResolvedRatesForWorker(
    workerId: string,
  ): Promise<ResolvedRates | null> {
    const companyId = this.tenantService.requireCompanyId();
    const worker = await this.userRepo.findOne({
      where: { id: workerId, companyId },
    });
    if (!worker) return null;
    const settings = await this.getSettings();
    const plan = await this.planRepo.findOne({
      where: { companyId, workerId },
    });
    return this.resolveRates(worker, settings, plan);
  }

  /** Olib kelish yakunida haydovchi foizini buyurtmaga yozadi (bir marta). */
  async freezeOrderPickupPercent(order: Order): Promise<void> {
    if (order.driverPickupPercent != null || !order.driverId) return;
    const rates = await this.getResolvedRatesForWorker(order.driverId);
    order.driverPickupPercent = (rates?.driverPickupPercent ?? 0).toFixed(3);
  }

  /** Yetkazish yakunida haydovchi foizini buyurtmaga yozadi (bir marta). */
  async freezeOrderDeliveryPercent(order: Order): Promise<void> {
    if (order.driverDeliveryPercent != null || !order.deliveryDriverId) return;
    const rates = await this.getResolvedRatesForWorker(order.deliveryDriverId);
    order.driverDeliveryPercent = (
      rates?.driverDeliveryPercent ?? 0
    ).toFixed(3);
  }

  /**
   * Hajm va haq. Avvalo work_log dagi muzlatilgan tarif/foiz;
   * yo'q bo'lsa (eski yozuv) — joriy sozlamalar.
   */
  private logMeasureAndEarn(
    item: OrderItem,
    rates: ResolvedRates,
    role: WorkLogRole,
    snapshot?: Pick<OrderItemWorkLog, 'unitRate' | 'percent'> | null,
  ): {
    measure: number;
    earned: number;
    unitRate: number | null;
    percent: number | null;
  } {
    const unit = item.service.unitType;
    const isArea =
      unit === ServiceUnitType.SQ_METER || unit === ServiceUnitType.KG;
    const measure = isArea
      ? Number(item.area) || 0
      : Math.max(1, item.quantity ?? 1);

    // 1) Muzlatilgan birlik tarifi
    if (snapshot?.unitRate != null) {
      const unitRate = Number(snapshot.unitRate) || 0;
      return {
        measure,
        earned: measure * unitRate,
        unitRate,
        percent: null,
      };
    }

    // 2) Muzlatilgan foiz
    if (snapshot?.percent != null) {
      const percent = Number(snapshot.percent) || 0;
      const lineTotal = computeItemLineTotal(
        item,
        item.service,
        item.order?.servicePriceOverrides,
        item.serviceId,
      );
      return {
        measure,
        earned: (lineTotal * percent) / 100,
        unitRate: null,
        percent,
      };
    }

    // 3) Eski yozuvlar — joriy sozlama (fallback)
    if (rates.payModel === PayModel.PERCENT) {
      const lineTotal = computeItemLineTotal(
        item,
        item.service,
        item.order?.servicePriceOverrides,
        item.serviceId,
      );
      return {
        measure,
        earned: (lineTotal * rates.percent) / 100,
        unitRate: null,
        percent: rates.percent,
      };
    }

    const unitRate = this.serviceRate(item, role) ?? 0;
    return {
      measure,
      earned: measure * unitRate,
      unitRate: unitRate > 0 ? unitRate : null,
      percent: null,
    };
  }

  private emptyPay(id: string, name: string): EmployeePay {
    return {
      workerId: id,
      workerName: name,
      role: '',
      baseAmount: 0,
      variableAmount: 0,
      bonusAmount: 0,
      penaltyAmount: 0,
      rewashCount: 0,
      workCount: 0,
      totalMeasure: 0,
      measureSqm: 0,
      measureKg: 0,
      measurePiece: 0,
      pickupCount: 0,
      deliveryCount: 0,
      orderCount: 0,
      workDays: 0,
      logIds: [],
      penaltyLogIds: [],
      penaltyLines: [],
      waiverPenaltyAmount: 0,
      staffLiabilityIds: [],
      waiverPenaltyLines: [],
      pickupOrderIds: [],
      deliveryOrderIds: [],
      operatorOrderIds: [],
      earned: 0,
    };
  }

  /**
   * Davrdagi barcha xodimlarning to'liq haqi: baza + o'zgaruvchi + bonus − jarima.
   *
   * O'zgaruvchi haq (yuvish/qadoqlash, haydovchi foizi, operator) — faqat
   * **COMPLETED** buyurtmalar; davr sanasi = `order.completedAt`.
   *
   * `includePaid=false` — yopish/preview: baza [from,to]; o'zgaruvchi/jarima esa
   *   **to gacha barcha ochiq** (yopishdan keyin qolgan eski sanalar ham).
   * `true` — hisobot: faqat [from,to] oralig‘idagi hammasi.
   * `workerIds` — faqat shu xodimlar (yakka yopish).
   */
  private async computeEmployeePay(
    from: Date,
    to: Date,
    includePaid = false,
    workerIds?: string[],
  ): Promise<EmployeePay[]> {
    const companyId = this.tenantService.requireCompanyId();
    const settings = await this.getSettings();
    const workerFilter =
      workerIds?.length ? new Set(workerIds) : null;
    let users = await this.userRepo.find({ where: { companyId } });
    if (workerFilter) {
      users = users.filter((u) => workerFilter.has(u.id));
    }
    // Ish yozuvi / haydovchi uchun to'liq xarita kerak (filter qilinganda ham).
    const allUsers = workerFilter
      ? await this.userRepo.find({ where: { companyId } })
      : users;
    const userById = new Map(allUsers.map((u) => [u.id, u]));
    const plans = await this.planRepo.find({ where: { companyId } });
    const planByWorker = new Map(plans.map((p) => [p.workerId, p]));

    const closedByWorker = includePaid
      ? new Map<string, { from: Date; to: Date }[]>()
      : await this.getFinalizedPeriodsByWorker(companyId);

    const ratesByWorker = new Map<string, ResolvedRates>();
    const resolveFor = (u: User) => {
      let r = ratesByWorker.get(u.id);
      if (!r) {
        r = this.resolveRates(u, settings, planByWorker.get(u.id) ?? null);
        ratesByWorker.set(u.id, r);
      }
      return r;
    };

    const byWorker = new Map<string, EmployeePay>();
    const workDaysByWorker = new Map<string, Set<string>>();
    const ensure = (id: string, name: string) => {
      if (workerFilter && !workerFilter.has(id)) {
        return this.emptyPay(id, name);
      }
      let e = byWorker.get(id);
      if (!e) {
        e = this.emptyPay(id, name);
        byWorker.set(id, e);
      }
      return e;
    };
    const markDay = (workerId: string, at: Date | null | undefined) => {
      if (!at) return;
      if (workerFilter && !workerFilter.has(workerId)) return;
      const key = this.businessDayKey(at);
      const closed = closedByWorker.get(workerId) ?? [];
      if (!includePaid && this.isBusinessDayCovered(key, closed)) {
        return;
      }
      let set = workDaysByWorker.get(workerId);
      if (!set) {
        set = new Set();
        workDaysByWorker.set(workerId, set);
      }
      set.add(key);
    };

    // 1) Yuvuvchi/qadoqlovchi — faqat COMPLETED buyurtmalar (completedAt).
    const logQb = this.workLogRepo
      .createQueryBuilder('log')
      .innerJoinAndSelect('log.worker', 'worker')
      .innerJoin(Order, 'ord', 'ord.id = log.orderId')
      .where('log.companyId = :companyId', { companyId })
      .andWhere('log.status = :logStatus', {
        logStatus: WorkLogStatus.COUNTED,
      })
      .andWhere('ord.status = :orderStatus', {
        orderStatus: OrderLifecycleStatus.COMPLETED,
      })
      .andWhere('ord.completedAt IS NOT NULL');
    if (includePaid) {
      logQb.andWhere('ord.completedAt BETWEEN :from AND :to', { from, to });
    } else {
      logQb
        .andWhere('log.paidAt IS NULL')
        .andWhere('ord.completedAt <= :to', { to });
    }
    const logs = await logQb.getMany();
    if (logs.length) {
      const orderIds = [...new Set(logs.map((l) => l.orderId))];
      const completedOrders = await this.orderRepo.find({
        where: { id: In(orderIds), companyId },
        select: ['id', 'completedAt'],
      });
      const completedAtByOrder = new Map(
        completedOrders.map((o) => [o.id, o.completedAt]),
      );
      const itemIds = [...new Set(logs.map((l) => l.orderItemId))];
      const items = await this.itemRepo.find({
        where: { id: In(itemIds), companyId },
        relations: ['service', 'order'],
      });
      const itemById = new Map(items.map((i) => [i.id, i]));
      for (const log of logs) {
        const item = itemById.get(log.orderItemId);
        if (!item?.service) continue;
        const worker = userById.get(log.workerId) ?? log.worker;
        if (!worker) continue;
        const rates = resolveFor(worker);
        const share = Number(log.share) || 0;
        const { measure, earned } = this.logMeasureAndEarn(
          item,
          rates,
          log.role,
          log,
        );
        const e = ensure(log.workerId, worker.fullName);
        const weighted = measure * share;
        e.variableAmount += earned * share;
        e.workCount += share;
        e.totalMeasure += weighted;
        const unit = item.service.unitType;
        if (unit === ServiceUnitType.SQ_METER) e.measureSqm += weighted;
        else if (unit === ServiceUnitType.KG) e.measureKg += weighted;
        else if (unit === ServiceUnitType.PIECE) e.measurePiece += weighted;
        e.logIds.push(log.id);
        markDay(log.workerId, completedAtByOrder.get(log.orderId));
      }
    }

    // 1b) Qayta yuvish jarimasi — kompaniya mode (xodim rejasidan emas).
    await this.applyRewashPenalties(
      from,
      to,
      includePaid,
      settings,
      ensure,
      userById,
      byWorker,
    );

    // 2) Haydovchi — safar foizi.
    await this.addDriverVariable(
      from,
      to,
      includePaid,
      ensure,
      markDay,
      resolveFor,
      userById,
    );

    // 3) Operator — komissiya / bonus (minimal summa sharti bilan).
    await this.addOperatorVariable(
      from,
      to,
      includePaid,
      ensure,
      markDay,
      resolveFor,
      userById,
    );

    // 4) Baza (oylik yoki kunlik) + bonus.
    for (const u of users) {
      // Yakka yopishda faolsiz xodim ham (ketgan ishchi) hisoblanadi.
      const forceInclude = !!workerFilter?.has(u.id);
      if (!u.isActive && !forceInclude) continue;
      const rates = resolveFor(u);
      const e = ensure(u.id, u.fullName);
      e.role = u.role;

      const closed = closedByWorker.get(u.id) ?? [];
      const uncoveredBaseDays = includePaid
        ? undefined
        : this.countUncoveredBusinessDays(from, to, closed);

      if (rates.wageType === WageType.DAILY && rates.dailyRate > 0) {
        const days = workDaysByWorker.get(u.id)?.size ?? 0;
        e.workDays = days;
        e.baseAmount += rates.dailyRate * days;
      } else if (
        rates.wageType === WageType.MONTHLY &&
        rates.baseMonthly > 0
      ) {
        e.baseAmount += this.prorateBase(
          rates.baseMonthly,
          from,
          to,
          uncoveredBaseDays,
        );
      }

      if (rates.pendingBonus > 0) {
        e.bonusAmount += rates.pendingBonus;
      }
    }

    // 4b) Eski ochiq kechish jarimalari — oylikdan (yangi radlar hisobga yoziladi).
    await this.applyStaffLiabilityPenalties(
      from,
      to,
      includePaid,
      ensure,
      userById,
    );

    for (const e of byWorker.values()) {
      const u = userById.get(e.workerId);
      if (u) {
        e.role = u.role;
        if (!e.workerName) e.workerName = u.fullName;
      }
      if (!e.workDays) e.workDays = workDaysByWorker.get(e.workerId)?.size ?? 0;
      // Har bir komponentni tiyinga yaxlitlaymiz — shunda saqlangan qatorlar
      // yig'indisi jami bilan aniq mos keladi (Σ round = round Σ), suzuvchi
      // nuqta drifti bo'lmaydi.
      e.baseAmount = roundMoney(e.baseAmount);
      e.variableAmount = roundMoney(e.variableAmount);
      e.bonusAmount = roundMoney(e.bonusAmount);
      e.penaltyAmount = roundMoney(e.penaltyAmount);
      e.waiverPenaltyAmount = roundMoney(e.waiverPenaltyAmount);
      e.earned = Math.max(
        0,
        roundMoney(
          e.baseAmount + e.variableAmount + e.bonusAmount - e.penaltyAmount,
        ),
      );
    }

    return [...byWorker.values()]
      .filter(
        (e) =>
          e.earned > 0 ||
          e.baseAmount > 0 ||
          e.variableAmount > 0 ||
          e.bonusAmount > 0 ||
          e.penaltyAmount > 0,
      )
      .sort((a, b) => b.earned - a.earned);
  }

  /**
   * Kompaniya qayta yuvish jarimasi (faqat yuvuvchi/qadoqlovchi):
   * - Sex ichidagi va mijozdan qaytgan — yetkazilganmi-yo‘qmi farqi yo‘q;
   * - Ochiq (penaltyPayrollId null) — joriy sozlama; yopishda to gacha barcha ochiq;
   * - Yopilgan (includePaid) — oylik entry.penaltyAmount (qotgan summa).
   *
   * Eslatma: ish bo‘yicha haq faqat COMPLETED buyurtmalar uchun; jarima alohida.
   */
  private async applyRewashPenalties(
    from: Date,
    to: Date,
    includePaid: boolean,
    settings: PayrollSettings,
    ensure: (id: string, name: string) => EmployeePay,
    userById: Map<string, User>,
    byWorker: Map<string, EmployeePay>,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const amount = Number(settings.rewashPenaltyFixed) || 0;
    const mode = settings.rewashPenaltyMode ?? RewashPenaltyMode.PER_RETURN;
    const freeQuota = Math.max(0, Number(settings.rewashFreeQuota) || 0);
    const thresholdPct = Number(settings.rewashRateThresholdPercent) || 0;

    const allReturned = await this.workLogRepo.find({
      where: {
        companyId,
        status: WorkLogStatus.RETURNED,
        role: In([
          WorkLogRole.WASHER,
          WorkLogRole.PACKAGER,
          WorkLogRole.ON_SITE_WASHER,
        ]),
        ...(includePaid
          ? { returnedAt: Between(from, to) }
          : {
              returnedAt: LessThanOrEqual(to),
              penaltyPayrollId: IsNull(),
            }),
      },
      relations: ['worker', 'returnedBy'],
      order: { returnedAt: 'ASC' },
    });
    if (!allReturned.length) return;

    const openReturned = includePaid
      ? allReturned.filter((l) => !l.penaltyPayrollId)
      : allReturned;
    const closedReturned = includePaid
      ? allReturned.filter((l) => !!l.penaltyPayrollId)
      : [];

    if (closedReturned.length) {
      await this.applyClosedRewashPenalties(
        closedReturned,
        settings,
        ensure,
        byWorker,
      );
    }

    if (
      !settings.rewashPenaltyEnabled ||
      amount <= 0 ||
      !openReturned.length
    ) {
      this.sortPenaltyLines(byWorker);
      return;
    }

    /** workLogId → jarima summasi */
    const chargeByLogId = new Map<string, number>();
    const rateByWorker = new Map<string, number>();

    if (mode === RewashPenaltyMode.FLAT_IF_ANY) {
      /** Kamida N ta — faqat ochiq hodisalar bo‘yicha. */
      const minCount = Math.max(1, Math.floor(Number(freeQuota) || 1));

      const eventKeysByWorker = new Map<string, Set<string>>();
      for (const log of openReturned) {
        const at = log.returnedAt ?? log.completedAt;
        const key = `${log.orderItemId}|${at.toISOString()}`;
        const set = eventKeysByWorker.get(log.workerId) ?? new Set();
        set.add(key);
        eventKeysByWorker.set(log.workerId, set);
      }

      const openByWorker = new Map<string, OrderItemWorkLog[]>();
      for (const log of openReturned) {
        const list = openByWorker.get(log.workerId) ?? [];
        list.push(log);
        openByWorker.set(log.workerId, list);
      }

      for (const [workerId, openLogs] of openByWorker) {
        const eventCount = eventKeysByWorker.get(workerId)?.size ?? 0;
        if (eventCount < minCount) continue;

        const worker = userById.get(workerId) ?? openLogs[0]?.worker;
        if (!worker) continue;
        const role = openLogs[0].role;
        const hasClient = openLogs.some((l) =>
          this.isClientRewashReturn(l.returnedByRole),
        );
        const split = this.resolveRewashSplit(settings, hasClient);
        const rolePct =
          role === WorkLogRole.WASHER ? split.washerPct : split.packagerPct;
        const lineAmount =
          Math.round(((amount * rolePct) / 100) * 100) / 100;

        const e = ensure(workerId, worker.fullName);
        e.penaltyAmount += lineAmount;
        e.rewashCount += openLogs.reduce(
          (s, l) => s + (Number(l.share) || 0),
          0,
        );
        e.penaltyLogIds.push(...openLogs.map((l) => l.id));
        openLogs.forEach((l, i) => {
          chargeByLogId.set(l.id, i === 0 ? lineAmount : 0);
        });
      }
    } else {
      /**
       * Ochiq jarima faqat ochiq hodisalar bo‘yicha — yopilganlar
       * free_quota / rate_threshold limini «yeb» qo‘ymasligi kerak.
       */
      type RewashEvent = {
        key: string;
        returnedAt: Date;
        openLogs: OrderItemWorkLog[];
      };

      const eventsByKey = new Map<string, RewashEvent>();
      for (const log of openReturned) {
        const at = log.returnedAt ?? log.completedAt;
        const key = `${log.orderItemId}|${at.toISOString()}`;
        let ev = eventsByKey.get(key);
        if (!ev) {
          ev = { key, returnedAt: at, openLogs: [] };
          eventsByKey.set(key, ev);
        }
        ev.openLogs.push(log);
      }

      const events = [...eventsByKey.values()].sort(
        (a, b) => a.returnedAt.getTime() - b.returnedAt.getTime(),
      );

      const freeKeys = new Set<string>();
      if (mode === RewashPenaltyMode.FREE_QUOTA && freeQuota > 0) {
        for (const ev of events.slice(0, freeQuota)) {
          freeKeys.add(ev.key);
        }
      }

      const allowedShareByWorker = new Map<string, number>();
      if (mode === RewashPenaltyMode.RATE_THRESHOLD) {
        // Denominator: bajarilgan ish (yetkazilganmi-yo‘qmi — jarima uchun muhim emas).
        const counted = await this.workLogRepo.find({
          where: {
            companyId,
            status: WorkLogStatus.COUNTED,
            role: In([
          WorkLogRole.WASHER,
          WorkLogRole.PACKAGER,
          WorkLogRole.ON_SITE_WASHER,
        ]),
            ...(includePaid
              ? { completedAt: Between(from, to) }
              : {
                  completedAt: LessThanOrEqual(to),
                  payrollId: IsNull(),
                }),
          },
          select: ['workerId', 'share'],
        });
        const countedShare = new Map<string, number>();
        for (const log of counted) {
          countedShare.set(
            log.workerId,
            (countedShare.get(log.workerId) ?? 0) + (Number(log.share) || 0),
          );
        }
        const returnedShare = new Map<string, number>();
        for (const log of openReturned) {
          returnedShare.set(
            log.workerId,
            (returnedShare.get(log.workerId) ?? 0) + (Number(log.share) || 0),
          );
        }
        const workerIds = new Set([
          ...countedShare.keys(),
          ...returnedShare.keys(),
        ]);
        for (const id of workerIds) {
          const r = returnedShare.get(id) ?? 0;
          const c = countedShare.get(id) ?? 0;
          const denom = c + r;
          rateByWorker.set(id, denom > 0 ? (r / denom) * 100 : 0);
          // rate = r/(c+r) ≤ T%  ⇒  r ≤ c·T/(100−T) — shu chegaragacha bepul
          const allowed =
            thresholdPct >= 100
              ? Number.POSITIVE_INFINITY
              : thresholdPct <= 0
                ? 0
                : (c * thresholdPct) / (100 - thresholdPct);
          allowedShareByWorker.set(id, allowed);
        }

        const cumShare = new Map<string, number>();
        for (const ev of events) {
          const stillWithin = ev.openLogs.every((l) => {
            const allowed = allowedShareByWorker.get(l.workerId) ?? 0;
            const cum = cumShare.get(l.workerId) ?? 0;
            return cum < allowed;
          });
          if (stillWithin) freeKeys.add(ev.key);
          for (const l of ev.openLogs) {
            cumShare.set(
              l.workerId,
              (cumShare.get(l.workerId) ?? 0) + (Number(l.share) || 0),
            );
          }
        }
      }

      for (const ev of events) {
        if (freeKeys.has(ev.key)) continue;

        const returnedByRole = ev.openLogs[0]?.returnedByRole ?? null;
        const isClient = this.isClientRewashReturn(returnedByRole);
        const split = this.resolveRewashSplit(settings, isClient);

        this.distributeRewashEventAmount(
          ev.openLogs,
          amount,
          split,
          chargeByLogId,
        );
      }

      // Xodim agregatlari.
      for (const log of openReturned) {
        const lineAmount = chargeByLogId.get(log.id);
        if (lineAmount == null) continue;
        const worker = userById.get(log.workerId) ?? log.worker;
        if (!worker) continue;
        const e = ensure(log.workerId, worker.fullName);
        e.penaltyAmount += lineAmount;
        e.rewashCount += Number(log.share) || 0;
        e.penaltyLogIds.push(log.id);
      }
    }

    if (!chargeByLogId.size) return;

    const chargedLogs = openReturned.filter((l) => chargeByLogId.has(l.id));
    const itemIds = [...new Set(chargedLogs.map((l) => l.orderItemId))];
    const items = itemIds.length
      ? await this.itemRepo.find({
          where: { id: In(itemIds), companyId },
          relations: ['service', 'order'],
        })
      : [];
    const itemById = new Map(items.map((i) => [i.id, i]));

    for (const log of chargedLogs) {
      const e = byWorker.get(log.workerId);
      if (!e) continue;
      const item = itemById.get(log.orderItemId);
      e.penaltyLines.push({
        workLogId: log.id,
        orderId: log.orderId,
        orderNumber: item?.order?.orderNumber ?? 0,
        serviceName: item?.service?.name ?? '—',
        reason: log.rewashReason,
        category: log.rewashCategory,
        extraCategories: log.rewashExtraCategories ?? [],
        returnedAt: (log.returnedAt ?? log.completedAt).toISOString(),
        share: Number(log.share) || 0,
        amount: chargeByLogId.get(log.id) ?? 0,
        ruleMode: mode,
        ruleFixedAmount: amount,
        workerRewashRate: rateByWorker.has(log.workerId)
          ? Math.round((rateByWorker.get(log.workerId) ?? 0) * 10) / 10
          : null,
        ruleThresholdPercent:
          mode === RewashPenaltyMode.RATE_THRESHOLD ? thresholdPct : null,
        ruleFreeQuota:
          mode === RewashPenaltyMode.FREE_QUOTA
            ? freeQuota
            : mode === RewashPenaltyMode.FLAT_IF_ANY
              ? Math.max(1, Math.floor(Number(freeQuota) || 1))
              : null,
        returnedByRole: log.returnedByRole ?? null,
        returnedByName: log.returnedBy?.fullName ?? null,
          returnSource: log.returnedByRole
            ? this.isClientRewashReturn(log.returnedByRole)
              ? 'client'
              : 'shop'
            : 'client',
          locked: false,
          payrollId: null,
          periodFrom: null,
          periodTo: null,
        });
      }

    this.sortPenaltyLines(byWorker);
  }

  /** Yopilgan oylikdagi jarima — entry.penaltyAmount (joriy sozlama emas). */
  private async applyClosedRewashPenalties(
    closedLogs: OrderItemWorkLog[],
    fallbackSettings: PayrollSettings,
    ensure: (id: string, name: string) => EmployeePay,
    byWorker: Map<string, EmployeePay>,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const payrollIds = [
      ...new Set(
        closedLogs
          .map((l) => l.penaltyPayrollId)
          .filter((id): id is string => !!id),
      ),
    ];
    if (!payrollIds.length) return;

    const [payrolls, entries] = await Promise.all([
      this.payrollRepo.find({ where: { id: In(payrollIds), companyId } }),
      this.entryRepo.find({
        where: { payrollId: In(payrollIds), companyId },
      }),
    ]);
    const payrollById = new Map(payrolls.map((p) => [p.id, p]));
    const entryByKey = new Map(
      entries.map((e) => [`${e.payrollId}:${e.workerId}`, e]),
    );

    const itemIds = [...new Set(closedLogs.map((l) => l.orderItemId))];
    const items = itemIds.length
      ? await this.itemRepo.find({
          where: { id: In(itemIds), companyId },
          relations: ['service', 'order'],
        })
      : [];
    const itemById = new Map(items.map((i) => [i.id, i]));

    type Group = {
      payrollId: string;
      workerId: string;
      logs: OrderItemWorkLog[];
    };
    const groups = new Map<string, Group>();
    for (const log of closedLogs) {
      const pid = log.penaltyPayrollId!;
      const key = `${pid}:${log.workerId}`;
      let g = groups.get(key);
      if (!g) {
        g = { payrollId: pid, workerId: log.workerId, logs: [] };
        groups.set(key, g);
      }
      g.logs.push(log);
    }

    for (const g of groups.values()) {
      const entry = entryByKey.get(`${g.payrollId}:${g.workerId}`);
      const totalPenalty = Number(entry?.penaltyAmount) || 0;
      const payroll = payrollById.get(g.payrollId);
      const worker = g.logs[0]?.worker;
      if (!worker) continue;

      const e = ensure(g.workerId, worker.fullName);
      const totalShare = g.logs.reduce(
        (s, l) => s + (Number(l.share) || 0),
        0,
      );

      const ruleMode = (payroll?.rewashPenaltyMode ??
        fallbackSettings.rewashPenaltyMode ??
        RewashPenaltyMode.PER_RETURN) as RewashPenaltyMode;
      const ruleFixed = Number(
        payroll?.rewashPenaltyFixed ?? fallbackSettings.rewashPenaltyFixed,
      ) || 0;
      const ruleFree =
        payroll?.rewashFreeQuota != null
          ? payroll.rewashFreeQuota
          : Number(fallbackSettings.rewashFreeQuota) || 0;
      const ruleThr = Number(
        payroll?.rewashRateThresholdPercent ??
          fallbackSettings.rewashRateThresholdPercent,
      ) || 0;

      let remaining = totalPenalty;
      for (let i = 0; i < g.logs.length; i++) {
        const log = g.logs[i];
        const share = Number(log.share) || 0;
        const isLast = i === g.logs.length - 1;
        let lineAmount = 0;
        if (totalPenalty > 0 && totalShare > 0) {
          if (isLast) {
            lineAmount = Math.round(remaining * 100) / 100;
          } else {
            lineAmount =
              Math.round(((totalPenalty * share) / totalShare) * 100) / 100;
            remaining -= lineAmount;
          }
        }

        e.penaltyAmount += lineAmount;
        e.rewashCount += share;

        const item = itemById.get(log.orderItemId);
        e.penaltyLines.push({
          workLogId: log.id,
          orderId: log.orderId,
          orderNumber: item?.order?.orderNumber ?? 0,
          serviceName: item?.service?.name ?? '—',
          reason: log.rewashReason,
          category: log.rewashCategory,
          extraCategories: log.rewashExtraCategories ?? [],
          returnedAt: (log.returnedAt ?? log.completedAt).toISOString(),
          share,
          amount: lineAmount,
          ruleMode,
          ruleFixedAmount: ruleFixed,
          workerRewashRate: null,
          ruleThresholdPercent:
            ruleMode === RewashPenaltyMode.RATE_THRESHOLD ? ruleThr : null,
          ruleFreeQuota:
            ruleMode === RewashPenaltyMode.FREE_QUOTA
              ? ruleFree
              : ruleMode === RewashPenaltyMode.FLAT_IF_ANY
                ? Math.max(1, Math.floor(Number(ruleFree) || 1))
                : null,
          returnedByRole: log.returnedByRole ?? null,
          returnedByName: log.returnedBy?.fullName ?? null,
          returnSource: log.returnedByRole
            ? this.isClientRewashReturn(log.returnedByRole)
              ? 'client'
              : 'shop'
            : 'client',
          locked: true,
          payrollId: g.payrollId,
          periodFrom: payroll?.periodFrom
            ? new Date(payroll.periodFrom).toISOString()
            : null,
          periodTo: payroll?.periodTo
            ? new Date(payroll.periodTo).toISOString()
            : null,
        });
      }
    }
  }

  private sortPenaltyLines(byWorker: Map<string, EmployeePay>) {
    for (const e of byWorker.values()) {
      e.penaltyLines.sort(
        (a, b) =>
          new Date(a.returnedAt).getTime() - new Date(b.returnedAt).getTime(),
      );
    }
  }

  /**
   * Rad etilgan kechish jarimalari (eski ochiq qoldiqlar).
   * Yangi radlar darhol hisobga yoziladi; bu yerda faqat hali OPEN qolganlari
   * (yoki oylik orqali yopilganlari) oylik hisobiga kiradi.
   * Yopish (includePaid=false): ochiq jarimalar FIFO.
   * Hisobot (includePaid=true): o'sha davrda oylik orqali ushlab olinganlar.
   */
  private async applyStaffLiabilityPenalties(
    from: Date,
    to: Date,
    includePaid: boolean,
    ensure: (id: string, name: string) => EmployeePay,
    userById: Map<string, User>,
  ) {
    const companyId = this.tenantService.requireCompanyId();

    if (includePaid) {
      const payrolls = await this.payrollRepo.find({
        where: {
          companyId,
          status: PayrollStatus.FINALIZED,
          periodFrom: LessThanOrEqual(to),
          periodTo: MoreThanOrEqual(from),
        },
      });
      const payrollIds = payrolls.map((p) => p.id);
      if (!payrollIds.length) return;

      const settled = await this.staffLiabilityRepo.find({
        where: {
          companyId,
          payrollId: In(payrollIds),
          status: StaffLiabilityStatus.SETTLED,
        },
        relations: ['order', 'worker'],
        order: { createdAt: 'ASC' },
      });

      for (const liability of settled) {
        const worker =
          userById.get(liability.workerId) ?? liability.worker ?? null;
        const name = worker?.fullName ?? '—';
        const e = ensure(liability.workerId, name);
        const amt = Number(liability.amount);
        e.penaltyAmount += amt;
        e.waiverPenaltyAmount += amt;
        e.waiverPenaltyLines.push({
          liabilityId: liability.id,
          orderId: liability.orderId,
          orderNumber: liability.order?.orderNumber ?? null,
          amount: amt,
          createdAt: liability.createdAt.toISOString(),
          locked: true,
          payrollId: liability.payrollId,
        });
      }
      return;
    }

    const openLiabilities = await this.staffLiabilityRepo.find({
      where: {
        companyId,
        status: StaffLiabilityStatus.OPEN,
        createdAt: LessThanOrEqual(to),
      },
      relations: ['order', 'worker'],
      order: { createdAt: 'ASC' },
    });

    const byWorkerId = new Map<string, StaffLiability[]>();
    for (const liability of openLiabilities) {
      const list = byWorkerId.get(liability.workerId) ?? [];
      list.push(liability);
      byWorkerId.set(liability.workerId, list);
    }

    for (const [workerId, liabilities] of byWorkerId) {
      const worker = userById.get(workerId) ?? liabilities[0]?.worker ?? null;
      const name = worker?.fullName ?? '—';
      const e = ensure(workerId, name);
      if (worker) e.role = worker.role;

      const grossBeforeWaiver =
        e.baseAmount + e.variableAmount + e.bonusAmount - e.penaltyAmount;
      let remaining = Math.max(0, grossBeforeWaiver);

      for (const liability of liabilities) {
        const amt = Number(liability.amount);
        if (remaining + 0.01 < amt) break;

        e.penaltyAmount += amt;
        e.waiverPenaltyAmount += amt;
        e.staffLiabilityIds.push(liability.id);
        e.waiverPenaltyLines.push({
          liabilityId: liability.id,
          orderId: liability.orderId,
          orderNumber: liability.order?.orderNumber ?? null,
          amount: amt,
          createdAt: liability.createdAt.toISOString(),
          locked: false,
          payrollId: null,
        });
        remaining -= amt;
      }
    }
  }

  /** Sex ichida (yuvuvchi/qadoqlovchi) topilgan — ichki; aks holda mijozdan. */
  private isClientRewashReturn(returnedByRole: string | null): boolean {
    if (!returnedByRole) return true;
    return (
      returnedByRole !== UserRole.WASHER &&
      returnedByRole !== UserRole.PACKAGER
    );
  }

  private resolveRewashSplit(
    settings: PayrollSettings,
    isClient: boolean,
  ): { washerPct: number; packagerPct: number } {
    const raw = isClient
      ? Number(settings.rewashSplitClientWasherPercent)
      : Number(settings.rewashSplitInternalWasherPercent);
    const washerPct = Math.min(
      100,
      Math.max(0, Number.isFinite(raw) ? raw : isClient ? 60 : 100),
    );
    return { washerPct, packagerPct: 100 - washerPct };
  }

  /**
   * Bitta qayta yuvish hodisasi summasini yuvuvchi/qadoqlovchi o'rtasida
   * split qilib, har rol ichida share bo'yicha taqsimlaydi.
   * Rol bo'sh bo'lsa — ulush ikkinchi rolga o'tadi (jami saqlanadi).
   */
  private distributeRewashEventAmount(
    openLogs: OrderItemWorkLog[],
    baseAmount: number,
    split: { washerPct: number; packagerPct: number },
    chargeByLogId: Map<string, number>,
  ) {
    const washers = openLogs.filter((l) => l.role === WorkLogRole.WASHER);
    const packagers = openLogs.filter((l) => l.role === WorkLogRole.PACKAGER);

    let washerPool = (baseAmount * split.washerPct) / 100;
    let packagerPool = (baseAmount * split.packagerPct) / 100;

    if (!washers.length && packagers.length) {
      packagerPool = baseAmount;
      washerPool = 0;
    } else if (!packagers.length && washers.length) {
      washerPool = baseAmount;
      packagerPool = 0;
    }

    this.allocatePoolByShare(washers, washerPool, chargeByLogId);
    this.allocatePoolByShare(packagers, packagerPool, chargeByLogId);
  }

  private allocatePoolByShare(
    logs: OrderItemWorkLog[],
    pool: number,
    chargeByLogId: Map<string, number>,
  ) {
    if (!logs.length || pool <= 0) {
      for (const l of logs) chargeByLogId.set(l.id, 0);
      return;
    }
    const totalShare = logs.reduce((s, l) => s + (Number(l.share) || 0), 0);
    if (totalShare <= 0) {
      const each = Math.round((pool / logs.length) * 100) / 100;
      let remaining = pool;
      logs.forEach((l, i) => {
        const amt =
          i === logs.length - 1
            ? Math.round(remaining * 100) / 100
            : each;
        chargeByLogId.set(l.id, amt);
        remaining -= amt;
      });
      return;
    }
    let remaining = pool;
    logs.forEach((l, i) => {
      const share = Number(l.share) || 0;
      let amt: number;
      if (i === logs.length - 1) {
        amt = Math.round(remaining * 100) / 100;
      } else {
        amt = Math.round(((pool * share) / totalShare) * 100) / 100;
        remaining -= amt;
      }
      chargeByLogId.set(l.id, amt);
    });
  }

  private mapPenaltyLines(lines: PenaltyLine[]) {
    return lines.map((l) => ({
      workLogId: l.workLogId,
      orderId: l.orderId,
      orderNumber: l.orderNumber,
      serviceName: l.serviceName,
      reason: l.reason,
      category: l.category,
      extraCategories: l.extraCategories ?? [],
      returnedAt: l.returnedAt,
      share: l.share.toFixed(4),
      amount: l.amount.toFixed(2),
      ruleMode: l.ruleMode,
      ruleFixedAmount: l.ruleFixedAmount.toFixed(2),
      workerRewashRate:
        l.workerRewashRate != null ? l.workerRewashRate : null,
      ruleThresholdPercent:
        l.ruleThresholdPercent != null ? l.ruleThresholdPercent : null,
      ruleFreeQuota: l.ruleFreeQuota != null ? l.ruleFreeQuota : null,
      returnedByRole: l.returnedByRole,
      returnedByName: l.returnedByName,
      returnSource: l.returnSource,
      locked: l.locked,
      payrollId: l.payrollId,
      periodFrom: l.periodFrom,
      periodTo: l.periodTo,
    }));
  }

  /** Yopilgan oylik uchun jarima manbasi (penaltyPayrollId + entry summa). */
  private async loadPayrollPenaltyLines(
    payrollId: string,
    entries: { workerId: string; penaltyAmount: string | number }[],
    snapshot: {
      rewashPenaltyMode: string | null;
      rewashPenaltyFixed: string | null;
      rewashFreeQuota: number | null;
      rewashRateThresholdPercent: string | null;
    },
    fallback: PayrollSettings,
    period?: { from: Date | string | null; to: Date | string | null },
  ): Promise<(PenaltyLine & { workerId: string; workerName: string })[]> {
    const companyId = this.tenantService.requireCompanyId();
    const mode = (snapshot.rewashPenaltyMode ??
      fallback.rewashPenaltyMode ??
      RewashPenaltyMode.PER_RETURN) as RewashPenaltyMode;
    const amount =
      Number(
        snapshot.rewashPenaltyFixed ?? fallback.rewashPenaltyFixed,
      ) || 0;
    const freeQuota =
      snapshot.rewashFreeQuota != null
        ? snapshot.rewashFreeQuota
        : Math.max(0, Number(fallback.rewashFreeQuota) || 0);
    const thresholdPct =
      Number(
        snapshot.rewashRateThresholdPercent ??
          fallback.rewashRateThresholdPercent,
      ) || 0;
    const periodFrom = period?.from
      ? new Date(period.from).toISOString()
      : null;
    const periodTo = period?.to ? new Date(period.to).toISOString() : null;

    const logs = await this.workLogRepo.find({
      where: {
        companyId,
        penaltyPayrollId: payrollId,
        status: WorkLogStatus.RETURNED,
      },
      relations: ['worker', 'returnedBy'],
      order: { returnedAt: 'ASC' },
    });
    if (!logs.length) return [];

    const itemIds = [...new Set(logs.map((l) => l.orderItemId))];
    const items = await this.itemRepo.find({
      where: { id: In(itemIds), companyId },
      relations: ['service', 'order'],
    });
    const itemById = new Map(items.map((i) => [i.id, i]));

    const penaltyByWorker = new Map(
      entries.map((e) => [e.workerId, Number(e.penaltyAmount) || 0]),
    );
    const shareByWorker = new Map<string, number>();
    for (const log of logs) {
      shareByWorker.set(
        log.workerId,
        (shareByWorker.get(log.workerId) ?? 0) + (Number(log.share) || 0),
      );
    }

    // Snapshot summasini ulushga proporsional taqsimlash (sozlama o‘zgargan bo‘lsa ham).
    const result: (PenaltyLine & { workerId: string; workerName: string })[] =
      [];
    const remainingByWorker = new Map(penaltyByWorker);

    for (let i = 0; i < logs.length; i++) {
      const log = logs[i];
      const item = itemById.get(log.orderItemId);
      const share = Number(log.share) || 0;
      const totalShare = shareByWorker.get(log.workerId) ?? 0;
      const totalPenalty = penaltyByWorker.get(log.workerId) ?? 0;
      const remaining = remainingByWorker.get(log.workerId) ?? 0;
      const isLastForWorker =
        logs.slice(i + 1).findIndex((l) => l.workerId === log.workerId) === -1;

      let lineAmount = 0;
      if (totalPenalty > 0 && totalShare > 0) {
        if (isLastForWorker) {
          lineAmount = remaining;
        } else {
          lineAmount =
            Math.round(((totalPenalty * share) / totalShare) * 100) / 100;
          remainingByWorker.set(log.workerId, remaining - lineAmount);
        }
      }

      result.push({
        workLogId: log.id,
        orderId: log.orderId,
        orderNumber: item?.order?.orderNumber ?? 0,
        serviceName: item?.service?.name ?? '—',
        reason: log.rewashReason,
        category: log.rewashCategory,
        extraCategories: log.rewashExtraCategories ?? [],
        returnedAt: (log.returnedAt ?? log.completedAt).toISOString(),
        share,
        amount: lineAmount,
        ruleMode: mode,
        ruleFixedAmount: amount,
        workerRewashRate: null,
        ruleThresholdPercent:
          mode === RewashPenaltyMode.RATE_THRESHOLD ? thresholdPct : null,
        ruleFreeQuota:
          mode === RewashPenaltyMode.FREE_QUOTA
            ? freeQuota
            : mode === RewashPenaltyMode.FLAT_IF_ANY
              ? Math.max(1, Math.floor(Number(freeQuota) || 1))
              : null,
        returnedByRole: log.returnedByRole ?? null,
        returnedByName: log.returnedBy?.fullName ?? null,
        returnSource: log.returnedByRole
          ? this.isClientRewashReturn(log.returnedByRole)
            ? 'client'
            : 'shop'
          : 'client',
        locked: true,
        payrollId,
        periodFrom,
        periodTo,
        workerId: log.workerId,
        workerName: log.worker?.fullName ?? '',
      });
    }

    return result;
  }

  private async addDriverVariable(
    from: Date,
    to: Date,
    includePaid: boolean,
    ensure: (id: string, name: string) => EmployeePay,
    markDay: (workerId: string, at: Date | null | undefined) => void,
    resolveFor: (u: User) => ResolvedRates,
    userById: Map<string, User>,
  ) {
    const companyId = this.tenantService.requireCompanyId();

    // Olib kelish foizi — buyurtma COMPLETED bo‘lganda (summa aniq).
    const pickups = await this.orderRepo.find({
      where: {
        companyId,
        status: OrderLifecycleStatus.COMPLETED,
        driverId: Not(IsNull()),
        ...(includePaid
          ? { completedAt: Between(from, to) }
          : {
              completedAt: LessThanOrEqual(to),
              pickupPayrollId: IsNull(),
            }),
      },
      relations: ['driver'],
    });
    for (const o of pickups) {
      if (!o.driverId || !o.completedAt) continue;
      const worker = userById.get(o.driverId) ?? o.driver;
      if (!worker) continue;
      const pct =
        o.driverPickupPercent != null
          ? Number(o.driverPickupPercent)
          : resolveFor(worker).driverPickupPercent;
      if (pct <= 0) continue;
      const e = ensure(o.driverId, worker.fullName);
      e.variableAmount += ((Number(o.totalAmount) || 0) * pct) / 100;
      e.pickupCount += 1;
      e.pickupOrderIds.push(o.id);
      markDay(o.driverId, o.completedAt);
    }

    // Yetkazish foizi — xuddi shu COMPLETED / completedAt.
    const deliveries = await this.orderRepo.find({
      where: {
        companyId,
        status: OrderLifecycleStatus.COMPLETED,
        deliveryDriverId: Not(IsNull()),
        ...(includePaid
          ? { completedAt: Between(from, to) }
          : {
              completedAt: LessThanOrEqual(to),
              deliveryPayrollId: IsNull(),
            }),
      },
      relations: ['deliveryDriver'],
    });
    for (const o of deliveries) {
      if (!o.deliveryDriverId || !o.completedAt) continue;
      const worker = userById.get(o.deliveryDriverId) ?? o.deliveryDriver;
      if (!worker) continue;
      const pct =
        o.driverDeliveryPercent != null
          ? Number(o.driverDeliveryPercent)
          : resolveFor(worker).driverDeliveryPercent;
      if (pct <= 0) continue;
      const e = ensure(o.deliveryDriverId, worker.fullName);
      e.variableAmount += ((Number(o.totalAmount) || 0) * pct) / 100;
      e.deliveryCount += 1;
      e.deliveryOrderIds.push(o.id);
      markDay(o.deliveryDriverId, o.completedAt);
    }
  }

  private async addOperatorVariable(
    from: Date,
    to: Date,
    includePaid: boolean,
    ensure: (id: string, name: string) => EmployeePay,
    markDay: (workerId: string, at: Date | null | undefined) => void,
    resolveFor: (u: User) => ResolvedRates,
    userById: Map<string, User>,
  ) {
    const companyId = this.tenantService.requireCompanyId();

    const orders = await this.orderRepo.find({
      where: {
        companyId,
        operatorId: Not(IsNull()),
        status: OrderLifecycleStatus.COMPLETED,
        ...(includePaid
          ? { completedAt: Between(from, to) }
          : {
              completedAt: LessThanOrEqual(to),
              operatorPayrollId: IsNull(),
            }),
      },
      relations: ['operator'],
    });
    for (const o of orders) {
      if (!o.operatorId || !o.completedAt) continue;
      const worker = userById.get(o.operatorId) ?? o.operator;
      if (!worker) continue;
      const rates = resolveFor(worker);
      const pct =
        o.operatorCommissionPercent != null
          ? Number(o.operatorCommissionPercent)
          : rates.operatorCommissionPercent;
      const perOrder =
        o.operatorPerOrder != null
          ? Number(o.operatorPerOrder)
          : rates.operatorPerOrder;
      const minAmount =
        o.operatorMinOrderAmount != null
          ? Number(o.operatorMinOrderAmount)
          : rates.operatorMinOrderAmount;
      if (pct <= 0 && perOrder <= 0) continue;

      const total = Number(o.totalAmount) || 0;
      if (minAmount > 0 && total < minAmount) {
        continue;
      }

      const e = ensure(o.operatorId, worker.fullName);
      e.variableAmount += (total * pct) / 100 + perOrder;
      e.orderCount += 1;
      e.operatorOrderIds.push(o.id);
      markDay(o.operatorId, o.completedAt);
    }
  }

  // ─── Hisobot uchun baholash ───────────────────────────────────

  /** Hisobotlar uchun: davrdagi barcha xodim to'liq haqi (to'langan/to'lanmagan). */
  async getWorkforceValuation(fromIso: string, toIso: string) {
    const { from, to } = this.parsePeriod(fromIso, toIso);
    const rows = await this.computeEmployeePay(from, to, true);
    return rows.map((r) => ({
      workerId: r.workerId,
      workerName: r.workerName,
      role: r.role,
      workCount: r.workCount,
      totalMeasure: r.totalMeasure,
      earned: r.earned,
      baseAmount: r.baseAmount,
      variableAmount: r.variableAmount,
      bonusAmount: r.bonusAmount,
      penaltyAmount: r.penaltyAmount,
      rewashCount: r.rewashCount,
      pickupCount: r.pickupCount,
      deliveryCount: r.deliveryCount,
      orderCount: r.orderCount,
    }));
  }

  /**
   * Bitta xodimning davr bo'yicha to'liq pul tafsiloti:
   * tarkib, baza izohi, qayta yuvish qatorlari, qo'lda bonus/jarima, avans/to'lovlar.
   */
  async getWorkerPayBreakdown(
    workerId: string,
    fromIso: string,
    toIso: string,
    includePaid = true,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const { from, to } = this.parsePeriod(fromIso, toIso);

    const worker = await this.userRepo.findOne({
      where: { id: workerId, companyId },
    });
    if (!worker) throw new NotFoundException('Xodim topilmadi');

    const [rows, settings, plan, adjustments, payments] = await Promise.all([
      this.computeEmployeePay(from, to, includePaid),
      this.getSettings(),
      this.planRepo.findOne({ where: { companyId, workerId } }),
      this.adjustmentRepo.find({
        where: {
          companyId,
          workerId,
          recordedAt: Between(from, to),
        },
        order: { recordedAt: 'DESC' },
      }),
      this.employeePaymentRepo.find({
        where: {
          companyId,
          workerId,
          paidAt: Between(from, to),
        },
        order: { paidAt: 'DESC' },
      }),
    ]);

    const me = rows.find((r) => r.workerId === workerId);
    const rates = this.resolveRates(worker, settings, plan);

    const periodDays = Math.max(
      1,
      Math.round((to.getTime() - from.getTime()) / DAY_MS) + 1,
    );
    const wall = new Date(from.getTime() + BUSINESS_OFFSET_MS);
    const daysInMonth = new Date(
      Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth() + 1, 0),
    ).getUTCDate();

    const baseAmount = me?.baseAmount ?? 0;
    const variableAmount = me?.variableAmount ?? 0;
    const payrollBonus = me?.bonusAmount ?? 0;
    const rewashApplicable =
      worker.role === UserRole.WASHER ||
      worker.role === UserRole.PACKAGER ||
      worker.role === UserRole.ON_SITE_WASHER ||
      worker.role === UserRole.MANAGER;
    const waiverPenalty = me?.waiverPenaltyAmount ?? 0;
    const rewashPenalty = rewashApplicable
      ? Math.max(0, (me?.penaltyAmount ?? 0) - waiverPenalty)
      : 0;
    const earned = me?.earned ?? 0;
    const workDays = me?.workDays ?? 0;

    const adjustmentBonus = adjustments
      .filter((a) => a.type === PayrollAdjustmentType.BONUS)
      .reduce((s, a) => s + Number(a.amount), 0);
    const adjustmentPenalty = adjustments
      .filter((a) => a.type === PayrollAdjustmentType.PENALTY)
      .reduce((s, a) => s + Number(a.amount), 0);

    const paidAdvance = payments
      .filter((p) => p.type === PayrollPaymentType.ADVANCE)
      .reduce((s, p) => s + Number(p.amount), 0);
    const paidSettlement = payments
      .filter((p) => p.type === PayrollPaymentType.SETTLEMENT)
      .reduce((s, p) => s + Number(p.amount), 0);
    const paidReimbursement = payments
      .filter((p) => p.type === PayrollPaymentType.REIMBURSEMENT)
      .reduce((s, p) => s + Number(p.amount), 0);

    return {
      from,
      to,
      workerId,
      workerName: worker.fullName,
      role: worker.role,
      rewashApplicable,
      composition: {
        baseAmount: baseAmount.toFixed(2),
        variableAmount: variableAmount.toFixed(2),
        payrollBonus: payrollBonus.toFixed(2),
        rewashPenalty: rewashPenalty.toFixed(2),
        waiverPenalty: waiverPenalty.toFixed(2),
        earned: earned.toFixed(2),
        adjustmentBonus: adjustmentBonus.toFixed(2),
        adjustmentPenalty: adjustmentPenalty.toFixed(2),
        paidAdvance: paidAdvance.toFixed(2),
        paidSettlement: paidSettlement.toFixed(2),
        paidReimbursement: paidReimbursement.toFixed(2),
      },
      base: {
        wageType: rates.wageType,
        baseMonthly: rates.baseMonthly.toFixed(2),
        dailyRate: rates.dailyRate.toFixed(2),
        workDays,
        periodDays,
        daysInMonth,
        prorateRatio:
          rates.wageType === WageType.DAILY || rates.wageType === WageType.NONE
            ? null
            : Math.min(periodDays / daysInMonth, 1).toFixed(4),
      },
      rewashPenaltyMode: rewashApplicable
        ? (settings.rewashPenaltyMode ?? RewashPenaltyMode.PER_RETURN)
        : null,
      rewashPenaltyFixed: rewashApplicable ? settings.rewashPenaltyFixed : null,
      rewashFreeQuota: rewashApplicable
        ? (settings.rewashFreeQuota ?? 0)
        : null,
      rewashRateThresholdPercent: rewashApplicable
        ? (settings.rewashRateThresholdPercent ?? '0')
        : null,
      rewashSplitInternalWasherPercent: rewashApplicable
        ? (settings.rewashSplitInternalWasherPercent ?? '100')
        : null,
      rewashSplitClientWasherPercent: rewashApplicable
        ? (settings.rewashSplitClientWasherPercent ?? '60')
        : null,
      rewashCount: rewashApplicable
        ? (me?.rewashCount ?? 0).toFixed(2)
        : '0.00',
      penaltyLines: rewashApplicable
        ? this.mapPenaltyLines(me?.penaltyLines ?? []).map((l) => ({
            ...l,
            workerId,
            workerName: worker.fullName,
          }))
        : [],
      waiverPenaltyLines: (me?.waiverPenaltyLines ?? []).map((l) => ({
        liabilityId: l.liabilityId,
        orderId: l.orderId,
        orderNumber: l.orderNumber,
        amount: l.amount.toFixed(2),
        createdAt: l.createdAt,
        locked: l.locked,
        payrollId: l.payrollId,
      })),
      adjustments: adjustments.map((a) => ({
        id: a.id,
        type: a.type,
        amount: Number(a.amount).toFixed(2),
        note: a.note,
        penaltyType: a.penaltyType,
        recordedAt: a.recordedAt,
        paidInCash: !!a.paymentId,
      })),
      payments: payments.map((p) => ({
        id: p.id,
        type: p.type,
        amount: Number(p.amount).toFixed(2),
        note: p.note,
        paidAt: p.paidAt,
      })),
    };
  }

  /** Bitta xodimning xizmat kesimidagi ishi va haqi (variable). */
  async getWorkerServiceBreakdown(
    workerId: string,
    fromIso: string,
    toIso: string,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const { from, to } = this.parsePeriod(fromIso, toIso);
    const worker = await this.userRepo.findOne({
      where: { id: workerId, companyId },
    });
    if (!worker) return [];
    const settings = await this.getSettings();
    const plan = await this.planRepo.findOne({
      where: { companyId, workerId },
    });
    const rates = this.resolveRates(worker, settings, plan);

    const logs = await this.workLogRepo
      .createQueryBuilder('log')
      .innerJoin(Order, 'ord', 'ord.id = log.orderId')
      .where('log.companyId = :companyId', { companyId })
      .andWhere('log.workerId = :workerId', { workerId })
      .andWhere('ord.status = :orderStatus', {
        orderStatus: OrderLifecycleStatus.COMPLETED,
      })
      .andWhere('ord.completedAt BETWEEN :from AND :to', { from, to })
      .getMany();
    if (!logs.length) return [];

    const itemIds = [...new Set(logs.map((l) => l.orderItemId))];
    const items = await this.itemRepo.find({
      where: { id: In(itemIds), companyId },
      relations: ['service', 'order'],
    });
    const itemById = new Map(items.map((i) => [i.id, i]));

    interface Acc {
      serviceId: string;
      serviceName: string;
      unitType: string;
      workCount: number;
      itemCount: number;
      measure: number;
      rewashCount: number;
      earned: number;
      penalty: number;
      /** Bir xil bo'lmasa — jadvalda ko'paytma yashiriladi (modalda batafsil). */
      unitRateSample: number | null;
      rateMixed: boolean;
      percentSample: number | null;
    }
    const byService = new Map<string, Acc>();
    const payModel = rates.payModel;

    for (const log of logs) {
      const item = itemById.get(log.orderItemId);
      if (!item?.service) continue;
      const key = item.serviceId;
      const acc = byService.get(key) ?? {
        serviceId: key,
        serviceName: item.service.name,
        unitType: item.service.unitType,
        workCount: 0,
        itemCount: 0,
        measure: 0,
        rewashCount: 0,
        earned: 0,
        penalty: 0,
        unitRateSample: null,
        rateMixed: false,
        percentSample: null,
      };
      const share = Number(log.share) || 0;
      if (log.status === WorkLogStatus.RETURNED) {
        acc.rewashCount += share;
        // Jarima kompaniya mode — tafsilotni oylik hisobida ko'ring.
      } else {
        const { measure, earned, unitRate, percent } = this.logMeasureAndEarn(
          item,
          rates,
          log.role,
          log,
        );
        acc.workCount += share;
        acc.itemCount += 1;
        acc.measure += measure * share;
        acc.earned += earned * share;
        if (unitRate != null) {
          if (
            acc.unitRateSample != null &&
            Math.abs(acc.unitRateSample - unitRate) > 0.01
          ) {
            acc.rateMixed = true;
          }
          acc.unitRateSample ??= unitRate;
        }
        if (percent != null) {
          if (
            acc.percentSample != null &&
            Math.abs(acc.percentSample - percent) > 0.01
          ) {
            acc.rateMixed = true;
          }
          acc.percentSample ??= percent;
        }
      }
      byService.set(key, acc);
    }

    return [...byService.values()]
      .map((a) => {
        const denom = a.itemCount + a.rewashCount;
        const unitRate =
          !a.rateMixed && a.unitRateSample != null ? a.unitRateSample : null;
        const percent =
          !a.rateMixed && a.percentSample != null
            ? a.percentSample
            : payModel === PayModel.PERCENT && !a.rateMixed
              ? rates.percent
              : null;
        return {
          serviceId: a.serviceId,
          serviceName: a.serviceName,
          unitType: a.unitType,
          workCount: a.workCount.toFixed(2),
          itemCount: a.itemCount,
          measure: a.measure.toFixed(2),
          rewashCount: a.rewashCount,
          rewashRate:
            denom > 0 ? ((a.rewashCount / denom) * 100).toFixed(1) : '0.0',
          earned: a.earned.toFixed(2),
          penalty: a.penalty.toFixed(2),
          payModel,
          unitRate: unitRate != null ? unitRate.toFixed(2) : null,
          percent,
          rateMixed: a.rateMixed,
        };
      })
      .sort((x, y) => Number(y.earned) - Number(x.earned));
  }

  /**
   * Kunlik ish bo‘yicha haq (variable) — faqat COMPLETED buyurtmalar
   * (`order.completedAt` kuni). Asosiy oylik / jarima bu yerga kirmaydi.
   */
  async getWorkerDailyVariable(
    workerId: string,
    fromIso: string,
    toIso: string,
  ): Promise<{ day: string; earned: number }[]> {
    const companyId = this.tenantService.requireCompanyId();
    const { from, to } = this.parsePeriod(fromIso, toIso);
    const worker = await this.userRepo.findOne({
      where: { id: workerId, companyId },
    });
    if (!worker) return [];
    const settings = await this.getSettings();
    const plan = await this.planRepo.findOne({
      where: { companyId, workerId },
    });
    const rates = this.resolveRates(worker, settings, plan);
    const byDay = new Map<string, number>();

    if (worker.role === UserRole.OPERATOR) {
      const orders = await this.orderRepo.find({
        where: {
          companyId,
          operatorId: workerId,
          status: OrderLifecycleStatus.COMPLETED,
          completedAt: Between(from, to),
        },
        select: [
          'id',
          'totalAmount',
          'completedAt',
          'operatorCommissionPercent',
          'operatorPerOrder',
          'operatorMinOrderAmount',
        ],
      });
      for (const o of orders) {
        if (!o.completedAt) continue;
        const pct =
          o.operatorCommissionPercent != null
            ? Number(o.operatorCommissionPercent)
            : rates.operatorCommissionPercent;
        const perOrder =
          o.operatorPerOrder != null
            ? Number(o.operatorPerOrder)
            : rates.operatorPerOrder;
        const minAmount =
          o.operatorMinOrderAmount != null
            ? Number(o.operatorMinOrderAmount)
            : rates.operatorMinOrderAmount;
        if (pct <= 0 && perOrder <= 0) continue;
        const total = Number(o.totalAmount) || 0;
        if (minAmount > 0 && total < minAmount) continue;
        const earned = (total * pct) / 100 + perOrder;
        const day = this.businessDayKey(o.completedAt);
        byDay.set(day, (byDay.get(day) ?? 0) + earned);
      }
      return [...byDay.entries()]
        .map(([day, earned]) => ({
          day,
          earned: Number(earned.toFixed(2)),
        }))
        .sort((a, b) => a.day.localeCompare(b.day));
    }

    if (worker.role === UserRole.DRIVER) {
      const [pickups, deliveries] = await Promise.all([
        this.orderRepo.find({
          where: {
            companyId,
            driverId: workerId,
            status: OrderLifecycleStatus.COMPLETED,
            completedAt: Between(from, to),
          },
          select: [
            'id',
            'totalAmount',
            'completedAt',
            'driverPickupPercent',
          ],
        }),
        this.orderRepo.find({
          where: {
            companyId,
            deliveryDriverId: workerId,
            status: OrderLifecycleStatus.COMPLETED,
            completedAt: Between(from, to),
          },
          select: [
            'id',
            'totalAmount',
            'completedAt',
            'driverDeliveryPercent',
          ],
        }),
      ]);
      for (const o of pickups) {
        if (!o.completedAt) continue;
        const pct =
          o.driverPickupPercent != null
            ? Number(o.driverPickupPercent)
            : rates.driverPickupPercent;
        if (pct <= 0) continue;
        const earned = ((Number(o.totalAmount) || 0) * pct) / 100;
        const day = this.businessDayKey(o.completedAt);
        byDay.set(day, (byDay.get(day) ?? 0) + earned);
      }
      for (const o of deliveries) {
        if (!o.completedAt) continue;
        const pct =
          o.driverDeliveryPercent != null
            ? Number(o.driverDeliveryPercent)
            : rates.driverDeliveryPercent;
        if (pct <= 0) continue;
        const earned = ((Number(o.totalAmount) || 0) * pct) / 100;
        const day = this.businessDayKey(o.completedAt);
        byDay.set(day, (byDay.get(day) ?? 0) + earned);
      }
      return [...byDay.entries()]
        .map(([day, earned]) => ({
          day,
          earned: Number(earned.toFixed(2)),
        }))
        .sort((a, b) => a.day.localeCompare(b.day));
    }

    const logs = await this.workLogRepo
      .createQueryBuilder('log')
      .innerJoin(Order, 'ord', 'ord.id = log.orderId')
      .where('log.companyId = :companyId', { companyId })
      .andWhere('log.workerId = :workerId', { workerId })
      .andWhere('log.status = :status', { status: WorkLogStatus.COUNTED })
      .andWhere('ord.status = :orderStatus', {
        orderStatus: OrderLifecycleStatus.COMPLETED,
      })
      .andWhere('ord.completedAt BETWEEN :from AND :to', { from, to })
      .getMany();
    if (!logs.length) return [];

    const itemIds = [...new Set(logs.map((l) => l.orderItemId))];
    const items = await this.itemRepo.find({
      where: { id: In(itemIds), companyId },
      relations: ['service', 'order'],
    });
    const itemById = new Map(items.map((i) => [i.id, i]));
    const orderIds = [...new Set(logs.map((l) => l.orderId))];
    const orders = await this.orderRepo.find({
      where: { id: In(orderIds), companyId },
      select: ['id', 'completedAt'],
    });
    const completedAtByOrder = new Map(
      orders.map((o) => [o.id, o.completedAt]),
    );

    for (const log of logs) {
      const item = itemById.get(log.orderItemId);
      const at = completedAtByOrder.get(log.orderId);
      if (!item?.service || !at) continue;
      const share = Number(log.share) || 0;
      const { earned } = this.logMeasureAndEarn(item, rates, log.role, log);
      const day = this.businessDayKey(at);
      byDay.set(day, (byDay.get(day) ?? 0) + earned * share);
    }

    return [...byDay.entries()]
      .map(([day, earned]) => ({
        day,
        earned: Number(earned.toFixed(2)),
      }))
      .sort((a, b) => a.day.localeCompare(b.day));
  }

  /**
   * Haq manbai: bitta xodimning haqi QAYSI BUYURTMALARdan kelganini qaytaradi.
   */
  async getWorkerOrderBreakdown(
    workerId: string,
    role: string,
    fromIso: string,
    toIso: string,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const { from, to } = this.parsePeriod(fromIso, toIso);
    const worker = await this.userRepo.findOne({
      where: { id: workerId, companyId },
    });
    if (!worker) {
      return { totalEarned: '0.00', orders: [] };
    }
    const settings = await this.getSettings();
    const plan = await this.planRepo.findOne({
      where: { companyId, workerId },
    });
    const rates = this.resolveRates(worker, settings, plan);

    interface OrderRow {
      orderId: string;
      orderNumber: number;
      date: Date;
      kind: 'service' | 'pickup' | 'delivery' | 'operator';
      count: number;
      earned: number;
      measure: number;
      unitType: string | null;
      unitRate: number | null;
      rateMixed: boolean;
      baseAmount: number | null;
      percent: number | null;
      perOrder: number | null;
    }
    const rows: OrderRow[] = [];

    if (
      role === 'washer' ||
      role === 'packager' ||
      role === 'on_site_washer' ||
      role === 'manager'
    ) {
      const logs = await this.workLogRepo
        .createQueryBuilder('log')
        .innerJoin(Order, 'ord', 'ord.id = log.orderId')
        .where('log.companyId = :companyId', { companyId })
        .andWhere('log.workerId = :workerId', { workerId })
        .andWhere('log.status = :status', { status: WorkLogStatus.COUNTED })
        .andWhere('ord.status = :orderStatus', {
          orderStatus: OrderLifecycleStatus.COMPLETED,
        })
        .andWhere('ord.completedAt BETWEEN :from AND :to', { from, to })
        .getMany();
      if (logs.length) {
        const itemIds = [...new Set(logs.map((l) => l.orderItemId))];
        const items = await this.itemRepo.find({
          where: { id: In(itemIds), companyId },
          relations: ['service', 'order'],
        });
        const itemById = new Map(items.map((i) => [i.id, i]));
        const orderIds = [...new Set(logs.map((l) => l.orderId))];
        const completedMeta = await this.orderRepo.find({
          where: { id: In(orderIds), companyId },
          select: ['id', 'completedAt', 'orderNumber'],
        });
        const completedAtByOrder = new Map(
          completedMeta.map((o) => [o.id, o.completedAt]),
        );
        const byOrder = new Map<string, OrderRow>();
        for (const log of logs) {
          const item = itemById.get(log.orderItemId);
          const completedAt = completedAtByOrder.get(log.orderId);
          if (!item?.service || !item.order || !completedAt) continue;
          const share = Number(log.share) || 0;
          const { measure, earned, unitRate: lineRate } = this.logMeasureAndEarn(
            item,
            rates,
            log.role,
            log,
          );
          const qty = measure * share;
          const pay = earned * share;
          const unitRate =
            lineRate != null && measure > 0 ? lineRate : null;
          const key = item.orderId;
          let row = byOrder.get(key);
          if (!row) {
            row = {
              orderId: key,
              orderNumber: item.order.orderNumber,
              date: completedAt,
              kind: 'service' as const,
              count: 0,
              earned: 0,
              measure: 0,
              unitType: item.service.unitType as string,
              unitRate,
              rateMixed: false,
              baseAmount: null,
              percent:
                log.percent != null
                  ? Number(log.percent)
                  : rates.payModel === PayModel.PERCENT
                    ? rates.percent
                    : null,
              perOrder: null,
            };
            byOrder.set(key, row);
          } else {
            if (row.unitType !== item.service.unitType) {
              row.unitType = null;
              row.rateMixed = true;
              row.unitRate = null;
            } else if (
              unitRate == null ||
              row.unitRate == null ||
              Math.abs(unitRate - row.unitRate) > 0.01
            ) {
              row.rateMixed = true;
              row.unitRate = null;
            }
          }
          row.count += 1;
          row.earned += pay;
          row.measure += qty;
        }
        rows.push(...byOrder.values());
      }
    } else if (role === 'driver') {
      const pickups = await this.orderRepo.find({
        where: {
          companyId,
          driverId: workerId,
          status: OrderLifecycleStatus.COMPLETED,
          completedAt: Between(from, to),
        },
        select: [
          'id',
          'orderNumber',
          'totalAmount',
          'completedAt',
          'driverPickupPercent',
        ],
      });
      for (const o of pickups) {
        const pct =
          o.driverPickupPercent != null
            ? Number(o.driverPickupPercent)
            : rates.driverPickupPercent;
        if (pct <= 0 || !o.completedAt) continue;
        const total = Number(o.totalAmount) || 0;
        rows.push({
          orderId: o.id,
          orderNumber: o.orderNumber,
          date: o.completedAt,
          kind: 'pickup',
          count: 1,
          earned: (total * pct) / 100,
          measure: 0,
          unitType: null,
          unitRate: null,
          rateMixed: false,
          baseAmount: total,
          percent: pct,
          perOrder: null,
        });
      }
      const deliveries = await this.orderRepo.find({
        where: {
          companyId,
          deliveryDriverId: workerId,
          status: OrderLifecycleStatus.COMPLETED,
          completedAt: Between(from, to),
        },
        select: [
          'id',
          'orderNumber',
          'totalAmount',
          'completedAt',
          'driverDeliveryPercent',
        ],
      });
      for (const o of deliveries) {
        const pct =
          o.driverDeliveryPercent != null
            ? Number(o.driverDeliveryPercent)
            : rates.driverDeliveryPercent;
        if (pct <= 0 || !o.completedAt) continue;
        const total = Number(o.totalAmount) || 0;
        rows.push({
          orderId: o.id,
          orderNumber: o.orderNumber,
          date: o.completedAt,
          kind: 'delivery',
          count: 1,
          earned: (total * pct) / 100,
          measure: 0,
          unitType: null,
          unitRate: null,
          rateMixed: false,
          baseAmount: total,
          percent: pct,
          perOrder: null,
        });
      }
    } else if (role === 'operator') {
      const orders = await this.orderRepo.find({
        where: {
          companyId,
          operatorId: workerId,
          status: OrderLifecycleStatus.COMPLETED,
          completedAt: Between(from, to),
        },
        select: [
          'id',
          'orderNumber',
          'totalAmount',
          'completedAt',
          'operatorCommissionPercent',
          'operatorPerOrder',
          'operatorMinOrderAmount',
        ],
      });
      for (const o of orders) {
        const pct =
          o.operatorCommissionPercent != null
            ? Number(o.operatorCommissionPercent)
            : rates.operatorCommissionPercent;
        const perOrder =
          o.operatorPerOrder != null
            ? Number(o.operatorPerOrder)
            : rates.operatorPerOrder;
        const minAmount =
          o.operatorMinOrderAmount != null
            ? Number(o.operatorMinOrderAmount)
            : rates.operatorMinOrderAmount;
        if (pct <= 0 && perOrder <= 0) continue;
        const total = Number(o.totalAmount) || 0;
        if (minAmount > 0 && total < minAmount) {
          continue;
        }
        if (!o.completedAt) continue;
        rows.push({
          orderId: o.id,
          orderNumber: o.orderNumber,
          date: o.completedAt,
          kind: 'operator',
          count: 1,
          earned: (total * pct) / 100 + perOrder,
          measure: 0,
          unitType: null,
          unitRate: null,
          rateMixed: false,
          baseAmount: total,
          percent: pct > 0 ? pct : null,
          perOrder: perOrder > 0 ? perOrder : null,
        });
      }
    }

    rows.sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
    );
    return {
      totalEarned: rows.reduce((s, r) => s + r.earned, 0).toFixed(2),
      orders: rows.map((r) => ({
        orderId: r.orderId,
        orderNumber: r.orderNumber,
        date: r.date,
        kind: r.kind,
        count: r.count,
        earned: r.earned.toFixed(2),
        measure: r.measure > 0 ? r.measure.toFixed(2) : null,
        unitType: r.unitType,
        unitRate:
          !r.rateMixed && r.unitRate != null ? r.unitRate.toFixed(2) : null,
        baseAmount: r.baseAmount != null ? r.baseAmount.toFixed(2) : null,
        percent: r.percent,
        perOrder: r.perOrder != null ? r.perOrder.toFixed(2) : null,
      })),
    };
  }

  /**
   * Drill-down: bitta kun yoki bitta xizmat bo'yicha haqiqiy ish qatorlari
   * (buyurtma, hajm, tarif, haq). `rewash: true` — RETURNED yozuvlar.
   */
  async getWorkerWorkLines(
    workerId: string,
    fromIso: string,
    toIso: string,
    filter: {
      day?: string;
      serviceId?: string;
      orderId?: string;
      rewash?: boolean;
    } = {},
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const { from, to } = this.parsePeriod(fromIso, toIso);
    const worker = await this.userRepo.findOne({
      where: { id: workerId, companyId },
    });
    if (!worker) {
      return { title: '', lines: [], totalEarned: '0.00', totalMeasure: '0.00' };
    }
    const settings = await this.getSettings();
    const plan = await this.planRepo.findOne({
      where: { companyId, workerId },
    });
    const rates = this.resolveRates(worker, settings, plan);
    const isRewash = !!filter.rewash;

    const logsQb = this.workLogRepo
      .createQueryBuilder('w')
      .where('w.company_id = :companyId', { companyId })
      .andWhere('w.worker_id = :workerId', { workerId })
      .andWhere('w.status = :status', {
        status: isRewash ? WorkLogStatus.RETURNED : WorkLogStatus.COUNTED,
      });
    if (isRewash) {
      // Qayta yuvish — e'lon qilingan sana (returned_at), eski yuvish kuni emas
      logsQb
        .leftJoinAndSelect('w.returnedBy', 'returnedBy')
        .andWhere(
          'COALESCE(w.returned_at, w.completed_at) BETWEEN :from AND :to',
          { from, to },
        );
    } else {
      logsQb.andWhere('w.completed_at BETWEEN :from AND :to', { from, to });
    }
    const logs = await logsQb.getMany();
    if (!logs.length) {
      return {
        title: filter.day ?? filter.serviceId ?? '',
        rewash: isRewash,
        lines: [],
        totalEarned: '0.00',
        totalMeasure: '0.00',
      };
    }

    const itemIds = [...new Set(logs.map((l) => l.orderItemId))];
    const items = await this.itemRepo.find({
      where: { id: In(itemIds), companyId },
      relations: ['service', 'order'],
    });
    const itemById = new Map(items.map((i) => [i.id, i]));

    type Line = {
      orderId: string;
      orderNumber: number;
      orderItemId: string;
      shortId: string;
      date: Date;
      serviceId: string;
      serviceName: string;
      unitType: string;
      quantity: number;
      width: string | null;
      length: string | null;
      area: string | null;
      itemMeasure: number;
      share: number;
      measure: number;
      unitRate: number | null;
      percent: number | null;
      earned: number;
      rewashCategory: string | null;
      returnedByRole: string | null;
      returnedByName: string | null;
      /** client = mijozdan; shop = sexda (yuvuvchi/qadoqlovchi). */
      returnSource: 'client' | 'shop' | null;
    };
    const lines: Line[] = [];

    for (const log of logs) {
      const item = itemById.get(log.orderItemId);
      if (!item?.service || !item.order) continue;
      if (filter.serviceId && item.serviceId !== filter.serviceId) continue;
      if (filter.orderId && item.orderId !== filter.orderId) continue;
      const lineDate =
        isRewash ? (log.returnedAt ?? log.completedAt) : log.completedAt;
      if (filter.day && this.businessDayKey(lineDate) !== filter.day) {
        continue;
      }

      const share = Number(log.share) || 0;
      if (isRewash) {
        const { measure } = this.logMeasureAndEarn(
          item,
          rates,
          log.role,
          log,
        );
        const returnedByRole = log.returnedByRole ?? null;
        lines.push({
          orderId: item.orderId,
          orderNumber: item.order.orderNumber,
          orderItemId: item.id,
          shortId: item.shortId,
          date: lineDate,
          serviceId: item.serviceId,
          serviceName: item.service.name,
          unitType: item.service.unitType,
          quantity: item.quantity,
          width: item.width,
          length: item.length,
          area: item.area,
          itemMeasure: measure,
          share,
          measure: measure * share,
          unitRate: null,
          percent: null,
          earned: 0,
          rewashCategory: log.rewashCategory ?? null,
          returnedByRole,
          returnedByName: log.returnedBy?.fullName ?? null,
          returnSource: returnedByRole
            ? this.isClientRewashReturn(returnedByRole)
              ? 'client'
              : 'shop'
            : 'client',
        });
        continue;
      }

      const { measure, earned, unitRate, percent } = this.logMeasureAndEarn(
        item,
        rates,
        log.role,
        log,
      );
      const qty = measure * share;
      const pay = earned * share;

      lines.push({
        orderId: item.orderId,
        orderNumber: item.order.orderNumber,
        orderItemId: item.id,
        shortId: item.shortId,
        date: log.completedAt,
        serviceId: item.serviceId,
        serviceName: item.service.name,
        unitType: item.service.unitType,
        quantity: item.quantity,
        width: item.width,
        length: item.length,
        area: item.area,
        itemMeasure: measure,
        share,
        measure: qty,
        unitRate,
        percent,
        earned: pay,
        rewashCategory: null,
        returnedByRole: null,
        returnedByName: null,
        returnSource: null,
      });
    }

    lines.sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
    );

    let title = '';
    if (isRewash) {
      title =
        filter.serviceId && lines[0] ? lines[0].serviceName : 'rewash';
    } else if (filter.day) title = filter.day;
    else if (filter.serviceId && lines[0]) title = lines[0].serviceName;
    else if (filter.orderId && lines[0]) {
      title = String(lines[0].orderNumber);
    }

    return {
      title,
      day: filter.day ?? null,
      serviceId: filter.serviceId ?? null,
      orderId: filter.orderId ?? null,
      rewash: isRewash,
      payModel: rates.payModel,
      lines: lines.map((l) => ({
        orderId: l.orderId,
        orderNumber: l.orderNumber,
        orderItemId: l.orderItemId,
        shortId: l.shortId,
        date: l.date,
        serviceId: l.serviceId,
        serviceName: l.serviceName,
        unitType: l.unitType,
        quantity: l.quantity,
        width: l.width,
        length: l.length,
        area: l.area,
        itemMeasure: l.itemMeasure.toFixed(2),
        share: l.share.toFixed(4),
        sharePercent: Math.round(l.share * 1000) / 10,
        measure: l.measure.toFixed(2),
        unitRate: l.unitRate != null ? l.unitRate.toFixed(2) : null,
        percent: l.percent,
        earned: l.earned.toFixed(2),
        rewashCategory: l.rewashCategory,
        returnedByRole: l.returnedByRole,
        returnedByName: l.returnedByName,
        returnSource: l.returnSource,
      })),
      totalEarned: lines.reduce((s, l) => s + l.earned, 0).toFixed(2),
      totalMeasure: lines.reduce((s, l) => s + l.measure, 0).toFixed(2),
    };
  }

  // ─── Payroll: preview / finalize ──────────────────────────────

  /**
   * Yetkazilmagan (COMPLETED emas) buyurtmalardagi ochiq ish —
   * oylik yopishga kirmaydi, keyingi davrga qoladi.
   */
  private async getPendingCompletionStats(
    to: Date,
    workerId?: string,
  ): Promise<{
    orderCount: number;
    workLogCount: number;
    pickupOrderCount: number;
    deliveryOrderCount: number;
    operatorOrderCount: number;
  }> {
    const companyId = this.tenantService.requireCompanyId();
    const openStatuses = Not(
      In([OrderLifecycleStatus.COMPLETED, OrderLifecycleStatus.CANCELLED]),
    );

    const workLogQb = this.workLogRepo
      .createQueryBuilder('log')
      .innerJoin(Order, 'ord', 'ord.id = log.orderId')
      .where('log.companyId = :companyId', { companyId })
      .andWhere('log.status = :status', { status: WorkLogStatus.COUNTED })
      .andWhere('log.paidAt IS NULL')
      .andWhere('log.completedAt <= :to', { to })
      .andWhere(
        '(ord.status != :completed OR ord.completedAt IS NULL)',
        { completed: OrderLifecycleStatus.COMPLETED },
      );
    if (workerId) {
      workLogQb.andWhere('log.workerId = :workerId', { workerId });
    }
    const pendingLogs = await workLogQb
      .select(['log.id', 'log.orderId'])
      .getMany();

    const [pickups, deliveries, operators] = await Promise.all([
      this.orderRepo.find({
        where: {
          companyId,
          ...(workerId ? { driverId: workerId } : { driverId: Not(IsNull()) }),
          pickupPayrollId: IsNull(),
          pickedUpAt: LessThanOrEqual(to),
          status: openStatuses,
        },
        select: ['id'],
      }),
      this.orderRepo.find({
        where: {
          companyId,
          ...(workerId
            ? { deliveryDriverId: workerId }
            : { deliveryDriverId: Not(IsNull()) }),
          deliveryPayrollId: IsNull(),
          status: openStatuses,
        },
        select: ['id'],
      }),
      this.orderRepo.find({
        where: {
          companyId,
          ...(workerId
            ? { operatorId: workerId }
            : { operatorId: Not(IsNull()) }),
          operatorPayrollId: IsNull(),
          createdAt: LessThanOrEqual(to),
          status: openStatuses,
        },
        select: ['id'],
      }),
    ]);

    const orderIds = new Set<string>([
      ...pendingLogs.map((l) => l.orderId),
      ...pickups.map((o) => o.id),
      ...deliveries.map((o) => o.id),
      ...operators.map((o) => o.id),
    ]);

    return {
      orderCount: orderIds.size,
      workLogCount: pendingLogs.length,
      pickupOrderCount: pickups.length,
      deliveryOrderCount: deliveries.length,
      operatorOrderCount: operators.length,
    };
  }

  /** Jonli oldindan ko'rish (to'lanmagan o'zgaruvchi + davr bazasi). */
  async preview(fromIso: string, toIso: string, workerId?: string) {
    const { from, to } = this.parsePeriod(fromIso, toIso);
    if (workerId) {
      await this.requireWorker(workerId);
    }
    const [rows, settings, pendingCompletion] = await Promise.all([
      this.computeEmployeePay(
        from,
        to,
        false,
        workerId ? [workerId] : undefined,
      ),
      this.getSettings(),
      this.getPendingCompletionStats(to, workerId),
    ]);
    const total = rows.reduce((s, r) => s + r.earned, 0);
    const penaltyLines = rows.flatMap((r) =>
      r.penaltyLines.map((l) => ({
        ...this.mapPenaltyLines([l])[0],
        workerId: r.workerId,
        workerName: r.workerName,
      })),
    );
    return {
      from,
      to,
      scope: workerId ? PayrollScope.WORKER : PayrollScope.PERIOD,
      workerId: workerId ?? null,
      total: total.toFixed(2),
      workerCount: rows.length,
      pendingCompletion,
      rewashPenaltyMode:
        settings.rewashPenaltyMode ?? RewashPenaltyMode.PER_RETURN,
      rewashPenaltyFixed: settings.rewashPenaltyFixed,
      rewashFreeQuota: settings.rewashFreeQuota ?? 0,
      rewashRateThresholdPercent: settings.rewashRateThresholdPercent ?? '0',
      rewashSplitInternalWasherPercent:
        settings.rewashSplitInternalWasherPercent ?? '100',
      rewashSplitClientWasherPercent:
        settings.rewashSplitClientWasherPercent ?? '60',
      penaltyLines,
      rows: rows.map((r) => ({
        workerId: r.workerId,
        workerName: r.workerName,
        role: r.role,
        workCount: r.workCount.toFixed(2),
        totalMeasure: r.totalMeasure.toFixed(2),
        workDays: r.workDays,
        baseAmount: r.baseAmount.toFixed(2),
        variableAmount: r.variableAmount.toFixed(2),
        bonusAmount: r.bonusAmount.toFixed(2),
        penaltyAmount: r.penaltyAmount.toFixed(2),
        rewashCount: r.rewashCount.toFixed(2),
        earned: r.earned.toFixed(2),
      })),
    };
  }

  private async requireWorker(workerId: string): Promise<User> {
    const companyId = this.tenantService.requireCompanyId();
    const worker = await this.userRepo.findOne({
      where: { id: workerId, companyId },
    });
    if (!worker) throw new NotFoundException('Xodim topilmadi');
    return worker;
  }

  /** Payrollni yopish: snapshot + xarajat + to'langan belgilash. */
  async finalize(
    fromIso: string,
    toIso: string,
    user: AuthUser,
    workerId?: string,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const { from, to } = this.parsePeriod(fromIso, toIso);
    const scope = workerId ? PayrollScope.WORKER : PayrollScope.PERIOD;

    // SALARY chiqimi davr oxiriga (to) yoziladi — o'sha kun yopilgan bo'lsa bloklaymiz.
    await this.periodLock.assertOpen(to, 'oylik');

    let worker: User | null = null;
    if (workerId) {
      worker = await this.requireWorker(workerId);
    } else {
      // Davr yopish: faqat boshqa PERIOD yopishlar bilan kesishishni bloklash.
      // Yakka yopishlar boshqa xodimlarni to'smaydi.
      const overlap = await this.payrollRepo.findOne({
        where: {
          companyId,
          status: PayrollStatus.FINALIZED,
          scope: PayrollScope.PERIOD,
          periodFrom: LessThanOrEqual(to),
          periodTo: MoreThanOrEqual(from),
        },
        order: { periodFrom: 'DESC' },
      });
      if (overlap) {
        const f = overlap.periodFrom.toISOString().slice(0, 10);
        const tt = overlap.periodTo.toISOString().slice(0, 10);
        throw new BadRequestException(
          `Bu davr allaqachon yopilgan (${f} — ${tt}) bilan kesishadi. Bir davr ikki marta yopilmaydi.`,
        );
      }
    }

    const rows = await this.computeEmployeePay(
      from,
      to,
      false,
      workerId ? [workerId] : undefined,
    );
    if (!rows.length) {
      throw new BadRequestException(
        workerId
          ? "Bu xodim uchun tanlangan davrda to'lanadigan haq topilmadi (allaqachon yopilgan bo'lishi mumkin)"
          : "Bu davrda to'lanadigan haq topilmadi",
      );
    }
    // Jami = yaxlitlangan qatorlar yig'indisi (Σ round). SALARY chiqimi va
    // alohida payroll qatorlari bir xil bo'ladi (defter aniq mos keladi).
    const total = sumMoney(rows.map((r) => r.earned));
    if (total <= 0) {
      throw new BadRequestException(
        'Haq 0 — avval Sozlamalar → Ish haqi va oyliklarni kiriting',
      );
    }
    const logIds = rows.flatMap((r) => r.logIds);
    const penaltyLogIds = rows.flatMap((r) => r.penaltyLogIds);
    const staffLiabilityIds = rows.flatMap((r) => r.staffLiabilityIds);
    const pickupOrderIds = rows.flatMap((r) => r.pickupOrderIds);
    const deliveryOrderIds = rows.flatMap((r) => r.deliveryOrderIds);
    const operatorOrderIds = rows.flatMap((r) => r.operatorOrderIds);
    const lineCount =
      logIds.length +
      penaltyLogIds.length +
      pickupOrderIds.length +
      deliveryOrderIds.length +
      operatorOrderIds.length;

    const periodLabel = `${from.toISOString().slice(0, 10)} — ${to
      .toISOString()
      .slice(0, 10)}`;
    const expenseNote =
      scope === PayrollScope.WORKER && worker
        ? `Yakka oylik: ${worker.fullName} (${periodLabel})`
        : `Oylik: ${periodLabel}`;

    const settings = await this.getSettings();

    const payrollId = await this.dataSource.transaction(async (manager) => {
      const now = new Date();
      const expense = await manager.save(
        manager.create(Expense, {
          companyId,
          amount: total.toFixed(2),
          category: ExpenseCategory.SALARY,
          note: expenseNote,
          spentAt: to,
          status: ExpenseStatus.APPROVED,
          createdById: user.userId,
          createdByRole: user.role,
          reviewedById: user.userId,
          reviewedAt: now,
        }),
      );

      // Defter: ish haqi hisoblandi (Dr SALARY_EXPENSE, Cr EMPLOYEE_PAYABLE).
      await this.ledgerService.postSource(
        manager,
        LedgerService.deriveFromExpense(expense),
        { createdById: user.userId },
      );

      const payroll = await manager.save(
        manager.create(Payroll, {
          companyId,
          periodFrom: from,
          periodTo: to,
          scope,
          status: PayrollStatus.FINALIZED,
          totalAmount: total.toFixed(2),
          workLogCount: lineCount,
          createdById: user.userId,
          expenseId: expense.id,
          rewashPenaltyMode:
            settings.rewashPenaltyMode ?? RewashPenaltyMode.PER_RETURN,
          rewashPenaltyFixed: settings.rewashPenaltyFixed,
          rewashFreeQuota: settings.rewashFreeQuota ?? 0,
          rewashRateThresholdPercent: settings.rewashRateThresholdPercent,
        }),
      );
      for (const r of rows) {
        await manager.save(
          manager.create(PayrollEntry, {
            companyId,
            payrollId: payroll.id,
            workerId: r.workerId,
            role: (r.role || PayrollRole.WASHER) as PayrollRole,
            workCount: r.workCount.toFixed(4),
            totalMeasure: r.totalMeasure.toFixed(4),
            baseAmount: r.baseAmount.toFixed(2),
            variableAmount: r.variableAmount.toFixed(2),
            bonusAmount: r.bonusAmount.toFixed(2),
            penaltyAmount: r.penaltyAmount.toFixed(2),
            rewashCount: r.rewashCount.toFixed(4),
            earnedAmount: r.earned.toFixed(2),
          }),
        );
      }

      if (logIds.length) {
        await manager.update(
          OrderItemWorkLog,
          { id: In(logIds), companyId },
          { paidAt: now, payrollId: payroll.id },
        );
      }
      if (penaltyLogIds.length) {
        await manager.update(
          OrderItemWorkLog,
          { id: In(penaltyLogIds), companyId },
          { penaltyPayrollId: payroll.id },
        );
      }
      if (staffLiabilityIds.length) {
        await manager.update(
          StaffLiability,
          { id: In(staffLiabilityIds), companyId },
          {
            status: StaffLiabilityStatus.SETTLED,
            settlementMethod: StaffLiabilitySettlementMethod.PAYROLL,
            settledAt: now,
            settledById: user.userId,
            payrollId: payroll.id,
            settlementNote: `Oylik: ${periodLabel}`,
          },
        );
        const settledRows = await manager.find(StaffLiability, {
          where: { id: In(staffLiabilityIds), companyId },
        });
        for (const liability of settledRows) {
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
                method: StaffLiabilitySettlementMethod.PAYROLL,
                payrollId: payroll.id,
              },
            },
            manager,
          );
        }
      }
      if (pickupOrderIds.length) {
        await manager.update(
          Order,
          { id: In(pickupOrderIds), companyId },
          { pickupPayrollId: payroll.id },
        );
      }
      if (deliveryOrderIds.length) {
        await manager.update(
          Order,
          { id: In(deliveryOrderIds), companyId },
          { deliveryPayrollId: payroll.id },
        );
      }
      if (operatorOrderIds.length) {
        await manager.update(
          Order,
          { id: In(operatorOrderIds), companyId },
          { operatorPayrollId: payroll.id },
        );
      }

      // Pending bonus finalize dan keyin nolga.
      const bonusWorkerIds = rows
        .filter((r) => r.bonusAmount > 0)
        .map((r) => r.workerId);
      if (bonusWorkerIds.length) {
        await manager.update(
          CompensationPlan,
          { companyId, workerId: In(bonusWorkerIds) },
          { pendingBonus: '0.00' },
        );
      }

      return payroll.id;
    });

    return this.getOne(payrollId);
  }

  /**
   * Yopilgan oylikni revers qiladi: hisoblangan haqni ledgerdan chiqaradi,
   * ish/buyurtma to'lov belgilarini bo'shatadi va SALARY xarajatini rad etadi.
   * Snapshot o'chirilmaydi — audit uchun VOIDED holatida saqlanadi.
   */
  async voidPayroll(id: string, reason: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const cleanReason = reason.trim();
    if (cleanReason.length < 3) {
      throw new BadRequestException(
        'Bekor qilish sababini kamida 3 ta belgi bilan kiriting',
      );
    }

    await this.dataSource.transaction(async (manager) => {
      const payroll = await manager.findOne(Payroll, {
        where: { id, companyId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!payroll) throw new NotFoundException('Oylik topilmadi');
      if (payroll.status !== PayrollStatus.FINALIZED) {
        throw new BadRequestException(
          'Faqat yopilgan oylikni bekor qilish mumkin',
        );
      }

      await manager.update(
        OrderItemWorkLog,
        { companyId, payrollId: payroll.id },
        { paidAt: null, payrollId: null },
      );
      await manager.update(
        OrderItemWorkLog,
        { companyId, penaltyPayrollId: payroll.id },
        { penaltyPayrollId: null },
      );
      await manager.update(
        Order,
        { companyId, pickupPayrollId: payroll.id },
        { pickupPayrollId: null },
      );
      await manager.update(
        Order,
        { companyId, deliveryPayrollId: payroll.id },
        { deliveryPayrollId: null },
      );
      await manager.update(
        Order,
        { companyId, operatorPayrollId: payroll.id },
        { operatorPayrollId: null },
      );
      await manager.update(
        StaffLiability,
        { companyId, payrollId: payroll.id },
        {
          status: StaffLiabilityStatus.OPEN,
          settlementMethod: null,
          settledAt: null,
          settledById: null,
          payrollId: null,
          settlementNote: null,
        },
      );

      const now = new Date();
      if (payroll.expenseId) {
        await manager.update(
          Expense,
          { id: payroll.expenseId, companyId },
          {
            status: ExpenseStatus.REJECTED,
            rejectReason: `Oylik bekor qilindi: ${cleanReason}`,
            reviewedById: user.userId,
            reviewedAt: now,
          },
        );
        // Defter: ish haqi accrual'ini teskari qilamiz.
        await this.ledgerService.reverseByRef(
          manager,
          LedgerRefType.EXPENSE,
          payroll.expenseId,
          { createdById: user.userId, note: 'Oylik bekor qilindi (teskari)' },
        );
      }

      payroll.status = PayrollStatus.VOIDED;
      payroll.voidedAt = now;
      payroll.voidedById = user.userId;
      payroll.voidReason = cleanReason;
      await manager.save(payroll);
    });

    return this.getOne(id);
  }

  async list() {
    const companyId = this.tenantService.requireCompanyId();
    const [payrolls, entryRows] = await Promise.all([
      this.payrollRepo.find({
        where: { companyId },
        relations: ['createdBy', 'voidedBy'],
        order: { createdAt: 'DESC' },
      }),
      this.entryRepo
        .createQueryBuilder('e')
        .leftJoin('e.worker', 'w')
        .select('e.payroll_id', 'payrollId')
        .addSelect('e.worker_id', 'workerId')
        .addSelect('w.full_name', 'workerName')
        .where('e.company_id = :companyId', { companyId })
        .getRawMany<{
          payrollId: string;
          workerId: string;
          workerName: string | null;
        }>(),
    ]);
    const byPayroll = new Map<
      string,
      { workerIds: string[]; workerNames: string[] }
    >();
    for (const row of entryRows) {
      let bucket = byPayroll.get(row.payrollId);
      if (!bucket) {
        bucket = { workerIds: [], workerNames: [] };
        byPayroll.set(row.payrollId, bucket);
      }
      bucket.workerIds.push(row.workerId);
      if (row.workerName) bucket.workerNames.push(row.workerName);
    }
    return payrolls.map((p) => {
      const bucket = byPayroll.get(p.id);
      return {
        id: p.id,
        periodFrom: p.periodFrom,
        periodTo: p.periodTo,
        scope: p.scope ?? PayrollScope.PERIOD,
        status: p.status,
        totalAmount: p.totalAmount,
        workLogCount: p.workLogCount,
        workerCount: bucket?.workerIds.length ?? 0,
        workerIds: bucket?.workerIds ?? [],
        workerNames: bucket?.workerNames ?? [],
        createdByName: p.createdBy?.fullName ?? null,
        voidedAt: p.voidedAt,
        voidedByName: p.voidedBy?.fullName ?? null,
        voidReason: p.voidReason,
        createdAt: p.createdAt,
      };
    });
  }

  async getOne(id: string) {
    const companyId = this.tenantService.requireCompanyId();
    const payroll = await this.payrollRepo.findOne({
      where: { id, companyId },
      relations: ['createdBy', 'voidedBy', 'entries', 'entries.worker'],
    });
    if (!payroll) throw new NotFoundException('Oylik topilmadi');

    const entries = (payroll.entries ?? []).map((e) => ({
      workerId: e.workerId,
      workerName: e.worker?.fullName ?? '',
      role: e.role,
      workCount: e.workCount,
      totalMeasure: e.totalMeasure,
      baseAmount: e.baseAmount,
      variableAmount: e.variableAmount,
      bonusAmount: e.bonusAmount,
      penaltyAmount: e.penaltyAmount,
      rewashCount: e.rewashCount,
      earnedAmount: e.earnedAmount,
    }));

    const settings = await this.getSettings();
    const snap = {
      rewashPenaltyMode: payroll.rewashPenaltyMode,
      rewashPenaltyFixed: payroll.rewashPenaltyFixed,
      rewashFreeQuota: payroll.rewashFreeQuota,
      rewashRateThresholdPercent: payroll.rewashRateThresholdPercent,
    };
    const penaltyRaw = await this.loadPayrollPenaltyLines(
      id,
      entries.map((e) => ({
        workerId: e.workerId,
        penaltyAmount: e.penaltyAmount,
      })),
      snap,
      settings,
      { from: payroll.periodFrom, to: payroll.periodTo },
    );

    return {
      id: payroll.id,
      periodFrom: payroll.periodFrom,
      periodTo: payroll.periodTo,
      scope: payroll.scope ?? PayrollScope.PERIOD,
      status: payroll.status,
      totalAmount: payroll.totalAmount,
      workLogCount: payroll.workLogCount,
      workerCount: entries.length,
      workerIds: entries.map((e) => e.workerId),
      workerNames: entries.map((e) => e.workerName).filter(Boolean),
      createdByName: payroll.createdBy?.fullName ?? null,
      voidedAt: payroll.voidedAt,
      voidedByName: payroll.voidedBy?.fullName ?? null,
      voidReason: payroll.voidReason,
      createdAt: payroll.createdAt,
      rewashPenaltyMode:
        payroll.rewashPenaltyMode ??
        settings.rewashPenaltyMode ??
        RewashPenaltyMode.PER_RETURN,
      rewashPenaltyFixed:
        payroll.rewashPenaltyFixed ?? settings.rewashPenaltyFixed,
      rewashFreeQuota:
        payroll.rewashFreeQuota ?? settings.rewashFreeQuota ?? 0,
      rewashRateThresholdPercent:
        payroll.rewashRateThresholdPercent ??
        settings.rewashRateThresholdPercent ??
        '0',
      rewashSplitInternalWasherPercent:
        settings.rewashSplitInternalWasherPercent ?? '100',
      rewashSplitClientWasherPercent:
        settings.rewashSplitClientWasherPercent ?? '60',
      penaltyLines: penaltyRaw.map((l) => ({
        ...this.mapPenaltyLines([l])[0],
        workerId: l.workerId,
        workerName: l.workerName,
      })),
      entries,
    };
  }

  /** Xodimning o'z statistikasi (dashboard uchun) — baza + o'zgaruvchi − jarima. */
  async getWorkerSelfSummary(user: AuthUser, fromIso: string, toIso: string) {
    const { from, to } = this.parsePeriod(fromIso, toIso);
    const companyId = this.tenantService.requireCompanyId();

    const all = await this.computeEmployeePay(from, to, true);
    const me = all.find((e) => e.workerId === user.userId);

    const returnedCount = await this.workLogRepo.count({
      where: {
        companyId,
        workerId: user.userId,
        status: WorkLogStatus.RETURNED,
        returnedAt: Between(from, to),
      },
    });
    const counted = me?.workCount ?? 0;
    const rewashRate =
      counted + returnedCount > 0
        ? (returnedCount / (counted + returnedCount)) * 100
        : 0;

    return {
      from,
      to,
      role:
        user.role === UserRole.DRIVER
          ? ('driver' as const)
          : ('worker' as const),
      workCount: counted.toFixed(2),
      totalMeasure: (me?.totalMeasure ?? 0).toFixed(2),
      measureSqm: (me?.measureSqm ?? 0).toFixed(2),
      measureKg: (me?.measureKg ?? 0).toFixed(2),
      measurePiece: (me?.measurePiece ?? 0).toFixed(2),
      earned: (me?.earned ?? 0).toFixed(2),
      baseAmount: (me?.baseAmount ?? 0).toFixed(2),
      variableAmount: (me?.variableAmount ?? 0).toFixed(2),
      bonusAmount: (me?.bonusAmount ?? 0).toFixed(2),
      penaltyAmount: (me?.penaltyAmount ?? 0).toFixed(2),
      rewashRate: rewashRate.toFixed(1),
      pickupCount: me?.pickupCount ?? 0,
      deliveryCount: me?.deliveryCount ?? 0,
      orderCount: me?.orderCount ?? 0,
    };
  }

  private parsePeriod(fromIso: string, toIso: string) {
    const from = new Date(fromIso);
    const to = new Date(toIso);
    if (isNaN(from.getTime()) || isNaN(to.getTime())) {
      throw new BadRequestException("Sana noto'g'ri");
    }
    if (from > to) {
      throw new BadRequestException(
        "Davr boshi oxiridan katta bo'lmasligi kerak",
      );
    }
    return { from, to };
  }
}
