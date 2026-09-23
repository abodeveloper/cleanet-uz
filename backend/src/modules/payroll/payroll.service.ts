import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Between,
  DataSource,
  EntityManager,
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
  PayoutRhythm,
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
import {
  adjustmentRemoval,
  isSystemAdjustment,
  type AdjustmentRemoval,
} from './adjustment-removal';
import {
  buildAccountStatement,
  ledgerEvents,
  reconcileEvents,
  summarizeMonths,
  summarizePeriod,
  type LedgerInput,
  type PeriodSummary,
  type StatementEvent,
} from './account-statement';
import {
  affordablePenaltyLines,
  computeAccountBalance,
  computeDailyBase,
  computeEarnedAmount,
  prorateMonthlyBase,
  computeBaseSegments,
  isMonthAligned,
  normalizeBaseEffectiveFrom,
} from './payroll-math';
import { serviceMatchesFulfillment } from '../../common/utils/service-fulfillment.util';
import { businessDayEdge } from '../../common/utils/date-range.util';
import {
  isPayoutDue,
  normalizePayoutSchedule,
  payoutPeriodEndDay,
  previousPayoutDay,
  resolvePayoutRhythm,
} from '../../common/utils/payout-rhythm.util';
import { CompensationBaseRate } from '../../entities/compensation-base-rate.entity';
import { PayGroup } from '../../entities/payroll.entity';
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
/**
 * Asosiy haqning bir xil tarifli BO'LAGI — «1–9 sentabr · 100 000 × 9 kun».
 * Tarif davr o'rtasida o'zgarganda summa shu bo'laklardan yig'iladi va
 * ekranda ham shu ko'rinishda tushuntiriladi.
 */
export interface BaseRateSegment {
  from: string;
  to: string;
  wageType: WageType;
  /** Kunlikda — kunlik tarif; oylikda — oylik oklad. */
  rate: string;
  /** Kunlikda — ISHLANGAN kun; oylikda — davrdagi kun. */
  days: number;
  amount: string;
}

export interface ResolvedRates {
  wageType: WageType;
  baseMonthly: number;
  dailyRate: number;
  /** false — faqat asosiy maosh; ish bo‘yicha o‘zgaruvchi = 0. */
  workRatesEnabled: boolean;
  /** Ish haqi shu paytgacha hisobga yozib bo'lingan (`workSettledAt`). */
  workSettledAt?: Date | null;
  payModel: PayModel;
  percent: number;
  driverPickupPercent: number;
  driverDeliveryPercent: number;
  operatorCommissionPercent: number;
  operatorPerOrder: number;
  operatorMinOrderAmount: number;
}

/**
 * Bitta KUNDAGI ish — ko'chirma uchun (`collectDays`). O'zgaruvchi haq
 * buyurtma YOPILGAN kunga, kunlik tarif esa ishlangan kunga yoziladi.
 */
export interface DayWork {
  variable: number;
  sqm: number;
  kg: number;
  piece: number;
  orderIds: string[];
  pickups: number;
  deliveries: number;
  operatorOrders: number;
  /** Kunlik tarif bo'yicha shu kun uchun asosiy haq. */
  dailyBase: number;
  dailyRate: number;
  /**
   * Shu kungi haq QAYSI buyurtmalardan — «nimadan daromad keldi?».
   * `orderIds` sanoq uchun (sex ishi), bu esa ro'yxat uchun (hamma rol).
   */
  orderRefs: Record<
    string,
    WorkOrderContext & {
      number: number;
      amount: number;
      lines: WorkLine[];
      details: WorkDetail[];
    }
  >;
}

type DayCredit = (
  workerId: string,
  /** Sana yoki tayyor biznes kuni kaliti (`YYYY-MM-DD`). */
  at: Date | string | null | undefined,
  patch: Partial<Omit<DayWork, 'orderIds' | 'orderRefs'>> & {
    orderId?: string;
    /** Buyurtma raqami va ish turi — ro'yxat uchun (`variable` unga yoziladi). */
    ref?: {
      id: string;
      number: number;
      line: WorkLine;
      detail: WorkDetail;
      order?: WorkOrderContext;
    };
  },
) => void;

/**
 * Xodim buyurtmada NIMA qilgan — «Yuvish · Gilam 12 m²». Ilgari ekranda faqat
 * «Ish · 18 m² · 2 dona» turardi va yuvdimi, qadoqladimi, qaysi gilam —
 * bilinmasdi (foydalanuvchi shuni ko'rsatgan).
 */
export type WorkLineRole =
  | 'washer'
  | 'packager'
  | 'on_site_washer'
  | 'pickup'
  | 'delivery'
  | 'operator';

export interface WorkLine {
  role: WorkLineRole;
  /** Xizmat nomi (sex ishi); haydovchi/operatorda null. */
  service: string | null;
  /** `sq_meter` | `kg` | `piece` | null. */
  unit: string | null;
  measure: number;
}

/**
 * Bitta hisob qatori — «qanchadan hisoblandi?» (tafsilot oynasi):
 * `measure × unitRate × share`, yoki `base × percent% × share`,
 * operatorda `base × percent% + perOrder`.
 */
export interface WorkDetail {
  role: WorkLineRole;
  /** Buyum kodi (sex ishi). */
  itemCode: string | null;
  service: string | null;
  unit: string | null;
  /** To'liq o'lcham (ulushdan OLDIN). */
  measure: number;
  /** Jamoadagi ulush: 1 — yolg'iz. */
  share: number;
  unitRate: number | null;
  percent: number | null;
  /** Foiz olingan summa (buyum qatori yoki buyurtma jami). */
  base: number | null;
  perOrder: number | null;
  amount: number;
  /**
   * Statistika oynasidagi kabi «3 m × 4 m = 12 m²» va «bajarilgan sana»
   * uchun (sex ishi). Haydovchi/operatorda bo'sh.
   */
  itemId?: string | null;
  width?: number | null;
  length?: number | null;
  area?: number | null;
  quantity?: number | null;
  completedAt?: Date | null;
  /**
   * Haydovchi/operator: amal vaqti — olib kelgan / yetkazgan / buyurtma
   * ochilgan payt (statistikadagi «safar sanasi», «ochilgan sana»).
   */
  eventAt?: Date | null;
}

/**
 * Buyurtma konteksti — rolga qarab jadval: haydovchi va operatorda
 * statistikadagi kabi MIJOZ, HOLAT va BUYURTMA SUMMASI kerak.
 */
export interface WorkOrderContext {
  status?: string | null;
  orderTotal?: number | null;
}

/** Bir buyurtmadan tushgan haq va uning tarkibi. */
export interface WorkOrderRef extends WorkOrderContext {
  id: string;
  number: number;
  amount: number;
  lines: WorkLine[];
  details: WorkDetail[];
}

/** «Kutilmoqda» — qilingan, lekin buyurtmasi yopilmagan ish (qoldiqqa kirmaydi). */
export interface PendingWorkOrder extends WorkOrderRef {
  status: string;
}


/** Bir xil rol + xizmat + birlik qatorlari qo'shiladi. */
function mergeWorkLine(lines: WorkLine[], line: WorkLine) {
  const same = lines.find(
    (l) => l.role === line.role && l.service === line.service && l.unit === line.unit,
  );
  if (same) same.measure += line.measure;
  else lines.push({ ...line });
}

/** Bitta xodimning davr bo'yicha to'liq haqi. */
interface EmployeePay {
  /** Faqat `collectDays` da: kun → ish (ko'chirma). */
  dayWork?: Record<string, DayWork>;
  /** Asosiy haq bo'laklari — tarif davr o'rtasida o'zgargan bo'lsa bir nechta. */
  baseSegments?: BaseRateSegment[];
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



/** `computeEmployeePay` uchun korxona bo'yicha o'zgarmas yuk. */
interface PayComputeContext {
  settings: PayrollSettings;
  allUsers: User[];
  plans: CompensationPlan[];
  baseRates: CompensationBaseRate[];
}

/**
 * Muhrlanadigan haq GURUHLARI.
 *
 * Har biri ALOHIDA hujjat bilan yopiladi: oklad faqat to'liq oy
 * chegarasida yopiladi va uni kunlik xodimlar bilan bitta varaqaga
 * qo'shib bo'lmaydi. Scheduler ham, ochiq oyna hisobi ham shu ro'yxatni
 * ishlatadi — ikki joyda ikki ro'yxat bo'lsa bir guruh e'tibordan
 * chetda qolardi.
 */
export const SEALED_PAY_GROUPS: PayGroup[] = [
  PayGroup.MONTHLY,
  PayGroup.DAILY,
  PayGroup.WORK_ONLY,
];

@Injectable()
export class PayrollService {
  constructor(
    @InjectRepository(PayrollSettings)
    private readonly settingsRepo: Repository<PayrollSettings>,
    @InjectRepository(CompensationPlan)
    private readonly planRepo: Repository<CompensationPlan>,
    @InjectRepository(CompensationBaseRate)
    private readonly baseRateRepo: Repository<CompensationBaseRate>,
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
      workRatesEnabled: plan.workRatesEnabled,
      payModel: plan.payModel,
      percent: plan.percent,
      serviceRateOverrides: plan.serviceRateOverrides,
      driverPickupPercent: plan.driverPickupPercent,
      driverDeliveryPercent: plan.driverDeliveryPercent,
      operatorCommissionPercent: plan.operatorCommissionPercent,
      operatorPerOrder: plan.operatorPerOrder,
      operatorMinOrderAmount: plan.operatorMinOrderAmount,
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

    // Bonus: default — faqat hisobga (qoldiq oshadi). Naqd berilganini odam
    // aniq belgilashi kerak — aks holda «yozdim = to‘ladim» chalkashligi.
    const paidInCash =
      dto.type === PayrollAdjustmentType.BONUS
        ? dto.paidInCash === true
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
      let employeePaymentId: string | null = null;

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
        employeePaymentId = payment.id;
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
          employeePaymentId,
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
      if (employeePaymentId) {
        const payment = await manager.findOneByOrFail(EmployeePayment, {
          id: employeePaymentId,
        });
        await this.ledgerService.postSource(
          manager,
          LedgerService.deriveFromEmployeePayment(payment),
          { createdById: user.userId },
        );
        // Cho'ntak chiqimlari taqsimoti XODIMGA berilgan HAR QANDAY pulni
        // hisobga oladi (`reallocate` turga qaramaydi), shuning uchun naqd
        // mukofot ham qayta taqsimlanadi. Aks holda «Qoplab beriladigan»
        // xodim pulni olgandan keyin ham eski qiymatda qotib qolardi.
        await this.reimbursements.reallocate(manager, companyId, dto.workerId);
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
      const removal = await this.adjustmentRemovalOf(companyId, adj);
      if (removal !== 'delete') {
        throw new BadRequestException(
          removal === 'none'
            ? 'Bu yozuv allaqachon bekor qilingan.'
            : isSystemAdjustment(adj)
              ? "Bu yozuvni tizim yozgan — uni o'chirib bo'lmaydi. «Bekor qilish» dan foydalaning."
              : "Bu oy muhrlangan — yozuvni o'chirib bo'lmaydi. «Bekor qilish» dan foydalaning.",
        );
      }
      // Kassa qulfi faqat kassadan haqiqatan pul chiqqan yozuvda (naqd
      // berilgan mukofot): jarima kassa harakati emas, xodim hisobidagi yozuv.
      if (adj.employeePaymentId) {
        await this.periodLock.assertOpen(adj.recordedAt, 'bonus/jarima');
      }

      // `adj` o'chirilgandan keyin maydonlari kerak bo'ladi.
      const workerId = adj.workerId;
      const linkedPaymentId = adj.employeePaymentId;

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
      if (adj.employeePaymentId) {
        await this.ledgerService.reverseByRef(
          manager,
          LedgerRefType.EMPLOYEE_PAYMENT,
          adj.employeePaymentId,
          { createdById: user.userId, note: "Bonus to'lovi o'chirildi (teskari)" },
        );
        await manager.delete(EmployeePayment, {
          id: adj.employeePaymentId,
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
      if (linkedPaymentId) {
        // To'lov o'chdi — chiqim qoplanishi ham qayta taqsimlanadi
        // (`deletePayment` bilan bir xil qoida).
        await this.reimbursements.reallocate(manager, companyId, workerId);
      }
      return snapshot;
    });

    await this.notifyAdjustment(companyId, removed, user, 'deleted');
    return { ok: true };
  }
  /**
   * Mukofot/jarimani BEKOR QILISH (storno). Yozuv o'chirilmaydi: o'z kunida
   * «bekor qilingan» bo'lib qoladi, qoldiqqa esa BUGUN qaytadi. Muhrlangan
   * oy va tizim yozgan jarima uchun yagona yo'l (`adjustment-removal.ts`).
   *
   * Naqd berilgan mukofot bekor qilinsa to'lov QOLADI — pul kassadan
   * haqiqatan chiqqan, ya'ni xodim uni qaytarishi kerak (qoldiq kamayadi).
   */
  async cancelAdjustment(id: string, reason: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const cancelReason = reason?.trim();
    if (!cancelReason || cancelReason.length < 3) {
      throw new BadRequestException('Bekor qilish sababini yozing.');
    }
    const cancelled = await this.dataSource.transaction(async (manager) => {
      const adj = await manager.findOne(PayrollAdjustment, {
        where: { id, companyId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!adj) throw new NotFoundException('Yozuv topilmadi');
      if (adj.cancelledAt) {
        throw new BadRequestException('Bu yozuv allaqachon bekor qilingan.');
      }

      if (adj.expenseId) {
        // Mukofot xarajati (oy ish haqi xarajati) endi yo'q.
        await manager.update(
          Expense,
          { id: adj.expenseId, companyId },
          {
            status: ExpenseStatus.REJECTED,
            rejectReason: `Mukofot bekor qilindi: ${cancelReason}`,
            reviewedById: user.userId,
            reviewedAt: new Date(),
          },
        );
        await this.ledgerService.reverseByRef(
          manager,
          LedgerRefType.EXPENSE,
          adj.expenseId,
          { createdById: user.userId, note: 'Mukofot bekor qilindi (teskari)' },
        );
      }
      // Jarima daftar yozuvining teskarisi (mukofotda yozuv yo'q — no-op).
      await this.ledgerService.reverseByRef(
        manager,
        LedgerRefType.PAYROLL_ADJUSTMENT,
        adj.id,
        { createdById: user.userId, note: `Bekor qilindi: ${cancelReason}` },
      );

      adj.cancelledAt = new Date();
      adj.cancelledById = user.userId;
      adj.cancelReason = cancelReason;
      await manager.save(adj);

      await this.audit.record(
        {
          entityType: FinancialAuditEntityType.PAYROLL_ADJUSTMENT,
          entityId: adj.id,
          action: FinancialAuditAction.UPDATE,
          actor: user,
          snapshot: {
            workerId: adj.workerId,
            type: adj.type,
            amount: adj.amount,
            note: adj.note,
            recordedAt: adj.recordedAt,
            cancelled: true,
            cancelReason,
          },
        },
        manager,
      );
      return adj;
    });

    await this.notifyAdjustment(
      companyId,
      { ...cancelled, note: cancelReason },
      user,
      'deleted',
    );
    return { ok: true };
  }

  /** Ko'chirma va servis BIR qoida bilan: o'chiriladimi yoki bekor qilinadimi. */
  private async adjustmentRemovalOf(
    companyId: string,
    adj: Pick<
      PayrollAdjustment,
      'type' | 'penaltyType' | 'lossCaseId' | 'paymentId' | 'cancelledAt' | 'recordedAt'
    >,
    openFromKey?: string | null,
  ): Promise<AdjustmentRemoval> {
    const fromKey =
      openFromKey !== undefined
        ? openFromKey
        : await this.resolveOpenPeriod(companyId).then((o) =>
            o ? this.businessDayKey(o.from) : null,
          );
    return adjustmentRemoval({
      system: isSystemAdjustment(adj),
      cancelled: !!adj.cancelledAt,
      recordedKey: this.businessDayKey(adj.recordedAt),
      openFromKey: fromKey,
    });
  }

  /** Xodimga avans/to'lov yozish (qoldiqdan ayiriladi; qayta xarajat bo'lmaydi). */
  /**
   * AVANS — faqat OKLAD (oylik) xodimda.
   *
   * Kunlik va «faqat ish» xodimning qoldig'i ISHLAB TOPILGAN pul: uni
   * jadvaldan oldin berish avans emas, oddiy ish haqi. Qoida ekranda bor
   * edi (`hasAdvance`), lekin SERVERDA yo'q edi — mobil, eski mijoz va
   * to'g'ridan-to'g'ri so'rov kunlik xodimga `advance` yozib ketardi,
   * ko'chirma esa uni joriy sozlamaga qarab o'qib, «Avans» izohini goh
   * ko'rsatib goh yashirardi.
   */
  private async assertPaymentTypeAllowed(
    worker: User,
    type: PayrollPaymentType,
  ): Promise<void> {
    if (type !== PayrollPaymentType.ADVANCE) return;
    const [settings, plan] = await Promise.all([
      this.getSettings(),
      this.planRepo.findOne({
        where: { companyId: worker.companyId, workerId: worker.id },
      }),
    ]);
    if (this.resolveRates(worker, settings, plan).wageType === WageType.MONTHLY) {
      return;
    }
    throw new BadRequestException(
      "Avans faqat oylik (oklad) xodimda bo'ladi — bu xodimning qoldig'i " +
        "ishlab topilgan pul. To'lov turini «Ish haqi» qilib tanlang.",
    );
  }

  async recordPayment(dto: RecordEmployeePaymentDto, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const worker = await this.userRepo.findOne({
      where: { id: dto.workerId, companyId },
    });
    if (!worker) throw new NotFoundException('Xodim topilmadi');
    await this.assertPaymentTypeAllowed(worker, dto.type);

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

      // Nazorat jurnali: tahrirlash va o'chirish yozilar edi-yu, PULNING
      // O'ZI chiqqan payt yozilmasdi — eng muhim hodisa auditda yo'q edi.
      await this.audit.record(
        {
          entityType: FinancialAuditEntityType.EMPLOYEE_PAYMENT,
          entityId: payment.id,
          action: FinancialAuditAction.CREATE,
          actor: user,
          snapshot: {
            workerId: payment.workerId,
            workerName: worker.fullName,
            amount: payment.amount,
            type: payment.type,
            paidAt: payment.paidAt,
            note: payment.note,
          },
        },
        manager,
      );

      return payment;
    });
  }

  /** To'lovni tahrirlash: yangilaydi va qaytarishlarni qayta taqsimlaydi. */
  /**
   * Mukofot bilan BIRGA yaratilgan naqd to'lovni yolg'iz o'zgartirib
   * bo'lmaydi.
   *
   * Ikkalasi bitta amal: «mukofot yozildi va darhol berildi». To'lovni
   * alohida tahrirlash summalarni ajratib yuborardi — mukofot 50 000
   * bo'lib «naqd berilgan» deb turar, aslida 30 000 berilgan bo'lardi;
   * turini almashtirish esa qatorni «Avans» qilib, mukofot bilan
   * bog'lanishini yolg'onga aylantirardi. O'chirish ham mukofot orqali:
   * `deleteAdjustment` ikkalasini birga oladi.
   *
   * Tekshiruv SERVERDA — tugmani yashirish himoya emas (mobil, eski
   * mijoz va to'g'ridan-to'g'ri so'rov baribir kelaveradi).
   */
  private async assertPaymentNotLinkedToAdjustment(
    manager: EntityManager,
    companyId: string,
    paymentId: string,
  ): Promise<void> {
    const linked = await manager.findOne(PayrollAdjustment, {
      where: { companyId, employeePaymentId: paymentId },
    });
    if (!linked) return;
    throw new BadRequestException(
      "Bu to'lov mukofot bilan birga yozilgan — alohida o'zgartirib yoki " +
        "o'chirib bo'lmaydi. Mukofot yozuvini o'chiring: to'lov u bilan " +
        'birga o\'chadi.',
    );
  }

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
      await this.assertPaymentNotLinkedToAdjustment(manager, companyId, id);
      if (dto.type !== undefined && dto.type !== payment.type) {
        // Tur tahrirda ham o'zgaradi — tekshiruv faqat yaratishda
        // bo'lsa, «Ish haqi» ni keyin «Avans» ga aylantirib qo'yish
        // mumkin bo'lardi.
        const target = await manager.findOne(User, {
          where: { id: payment.workerId, companyId },
        });
        if (target) await this.assertPaymentTypeAllowed(target, dto.type);
      }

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
      await this.assertPaymentNotLinkedToAdjustment(manager, companyId, id);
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
  /**
   * Hali YOPILMAGAN oraliq — hisobdagi «to'planmoqda» qismi shu oynada
   * hisoblanadi.
   *
   * Oxirgi yopilgan DAVR ertasidan bugungacha — keyingi yopish aynan shu
   * oraliqni muhrlaydi, ya'ni yopilgandan keyin qoldiq sakrab o'zgarmaydi.
   *
   * Yakka (`worker`) yopishlar oynani QISQARTIRMAYDI — ular kalendar
   * oralig'ini band qilmaydi. Ular `computeEmployeePay` ning o'z
   * `isBusinessDayCovered` filtridan o'tadi, ya'ni ikki marta sanalmaydi.
   */
  /**
   * Guruh bo'yicha oxirgi MUHRLANGAN kun (`YYYY-MM-DD`) yoki `null`.
   *
   * Guruhsiz (eski) hujjat HAMMA guruhni qamragan, shuning uchun u ham
   * sanaladi — `collidingPayGroups` bilan bir xil qoida. Guruh
   * berilmasa: umuman oxirgi muhr.
   */
  async lastSealedDayKey(
    companyId: string,
    payGroup?: PayGroup,
  ): Promise<string | null> {
    const qb = this.payrollRepo
      .createQueryBuilder('p')
      .where('p.company_id = :companyId', { companyId })
      .andWhere('p.status = :status', { status: PayrollStatus.FINALIZED })
      .andWhere('p.scope = :scope', { scope: PayrollScope.PERIOD });
    if (payGroup) {
      qb.andWhere('(p.pay_group IS NULL OR p.pay_group IN (:...groups))', {
        groups: this.collidingPayGroups(payGroup),
      });
    }
    const last = await qb.orderBy('p.period_to', 'DESC').getOne();
    return last ? this.businessDayKey(last.periodTo) : null;
  }

  private async resolveOpenPeriod(
    companyId: string,
  ): Promise<{ from: Date; to: Date } | null> {
    const todayKey = this.businessDayKey(new Date());
    // Oyna ENG ORQADA qolgan guruh bo'yicha ochiladi, umumiy oxirgi muhr
    // bo'yicha emas.
    //
    // Muhrlash guruhlarga bo'lingan va bittasi yiqilishi mumkin (o'sha
    // oyda o'sha guruhda haq topilmasligi ODATIY hol). Ilgari bu yerda
    // MAX(period_to) olinardi: oylik guruh muhrlanib kunlik guruh
    // muhrlanmasa, kunlik xodimlarning o'sha oyi na `accrued` da, na
    // `pending` da qolardi — pul ikki hujjat orasidagi yoriqqa tushardi.
    //
    // Oynani kengaytirish XAVFSIZ: `computeEmployeePay` har xodimning
    // muhrlangan kunlarini `isBusinessDayCovered` bilan o'zi chiqarib
    // tashlaydi, o'zgaruvchi haqda esa pastki chegara umuman yo'q.
    const sealedKeys = await Promise.all(
      SEALED_PAY_GROUPS.map((group) => this.lastSealedDayKey(companyId, group)),
    );
    // Hech narsa yopilmagan bo'lsa O'TGAN oy boshidan. Joriy oy boshidan
    // olinsa har oyning 1-kuni (avtomatik yopish o'tgan oyni muhrlaguncha)
    // o'tgan oyning asosiy maoshi qoldiqdan jimgina tushib qolardi. Undan
    // ham uzoqqa ataylab bormaymiz: tizimga ulanishdan oldingi oylarning
    // maoshi — tizim bilmaydigan, allaqachon tashqarida to'langan pul.
    const fromKey = sealedKeys
      .map((key) => (key ? this.addDayKey(key, 1) : previousMonthStartKey(todayKey)))
      .reduce((min, key) => (key < min ? key : min), todayKey);
    // Bugungacha hammasi yopilgan — to'planayotgan hech narsa yo'q.
    if (fromKey > todayKey) return null;

    const from = businessDayEdge(fromKey, 'start');
    const to = businessDayEdge(todayKey, 'end');
    if (!from || !to) return null;
    return { from, to };
  }

  /** `YYYY-MM-DD` ga kun qo'shadi (biznes kuni kaliti). */
  private addDayKey(key: string, days: number): string {
    const [y, m, d] = key.split('-').map(Number);
    const next = new Date(Date.UTC(y!, m! - 1, d! + days));
    return next.toISOString().slice(0, 10);
  }

  /**
   * Yopilmagan oraliqda har bir xodim qancha to'plagan.
   * Oyna bo'sh bo'lsa (hammasi yopilgan) — bo'sh xarita.
   */
  private async pendingByWorker(
    companyId: string,
  ): Promise<{ open: { from: Date; to: Date } | null; rows: Map<string, EmployeePay> }> {
    const open = await this.resolveOpenPeriod(companyId);
    if (!open) return { open: null, rows: new Map() };
    // Kunlarga bo'lingan holda — ro'yxatdagi oy ustunlari ham shu qatordan.
    const rows = await this.computeEmployeePay(open.from, open.to, false, undefined, {
      collectDays: true,
    });
    return { open, rows: new Map(rows.map((r) => [r.workerId, r])) };
  }

  /**
   * Ro'yxat uchun DAVR xulosasi: har xodimga tanlangan oy (yoki «Hammasi»)
   * ning `opening + … = closing` tenglamasi. Hisob sahifasidagi ko'chirma
   * bilan BIR XIL hodisalardan (`ledgerEvents`, `earningEventsFor`) va bir xil
   * formuladan (`summarizePeriod`) — ikki sahifa raqami so'mma-so'm teng.
   */
  private async periodSummaries(
    companyId: string,
    rows: Array<{ workerId: string; balance: number }>,
    period: { month: string | null; since: string | null; to: string },
    pending: { open: { from: Date; to: Date } | null; rows: Map<string, EmployeePay> },
  ): Promise<Map<string, PeriodSummary>> {
    const ids = rows.map((r) => r.workerId);
    if (!ids.length) return new Map();
    const sinceEdge = period.since ? businessDayEdge(period.since, 'start') : null;
    const [entries, adjustments, payments, expenses] = await Promise.all([
      this.entryRepo.find({
        where: { companyId, workerId: In(ids) },
        relations: ['payroll'],
      }),
      this.adjustmentRepo
        .createQueryBuilder('a')
        .where('a.company_id = :companyId', { companyId })
        .andWhere('a.worker_id IN (:...ids)', { ids })
        .andWhere(
          sinceEdge
            ? '(a.recorded_at >= :since OR a.cancelled_at >= :since)'
            : '1=1',
          { since: sinceEdge },
        )
        .getMany(),
      this.employeePaymentRepo.find({
        where: {
          companyId,
          workerId: In(ids),
          ...(sinceEdge ? { paidAt: MoreThanOrEqual(sinceEdge) } : {}),
        },
      }),
      this.expenseRepo.find({
        where: {
          companyId,
          payerId: In(ids),
          paidBy: ExpensePaidBy.EMPLOYEE,
          status: ExpenseStatus.APPROVED,
          ...(sinceEdge ? { spentAt: MoreThanOrEqual(sinceEdge) } : {}),
        },
      }),
    ]);
    // Naqd mukofotning to'lovi davr ichida-yu, mukofot yozuvi chegaradan
    // oldin qolgan bo'lsa ham to'lov «berildi» bo'lib ikki marta sanalmasin.
    const payoutAdjustments = payments.length
      ? await this.adjustmentRepo.find({
          where: { companyId, employeePaymentId: In(payments.map((p) => p.id)) },
        })
      : [];
    const outsidePayoutIds = new Set(
      payoutAdjustments
        .filter((a) => !adjustments.some((x) => x.id === a.id))
        .map((a) => a.employeePaymentId),
    );

    const earning = await this.earningEventsFor(ids, period.since, entries, pending.open, pending.rows);
    const group = <T,>(list: T[], key: (x: T) => string) => {
      const m = new Map<string, T[]>();
      for (const x of list) m.set(key(x), [...(m.get(key(x)) ?? []), x]);
      return m;
    };
    const adjBy = group(adjustments, (a) => a.workerId);
    const payBy = group(
      payments.filter((p) => !outsidePayoutIds.has(p.id)),
      (p) => p.workerId,
    );
    const expBy = group(expenses, (e) => e.payerId!);

    const out = new Map<string, PeriodSummary>();
    for (const r of rows) {
      const events = [
        ...ledgerEvents(
          this.ledgerInput(
            adjBy.get(r.workerId) ?? [],
            payBy.get(r.workerId) ?? [],
            expBy.get(r.workerId) ?? [],
          ),
        ),
        ...(earning.get(r.workerId) ?? []),
      ];
      out.set(r.workerId, summarizePeriod(r.balance, events, period.since, period.to));
    }
    return out;
  }

  /** Eng eski oy — davr tanlagichining chegarasi (tizim ochilgan oy). */
  private async companyFirstMonth(companyId: string, fallback: string): Promise<string> {
    const raw: Array<{ first: Date | null }> = await this.dataSource.query(
      `SELECT LEAST(
         (SELECT MIN(created_at) FROM users WHERE company_id = $1),
         (SELECT MIN(paid_at) FROM employee_payments WHERE company_id = $1),
         (SELECT MIN(recorded_at) FROM payroll_adjustments WHERE company_id = $1),
         (SELECT MIN(period_from) FROM payrolls WHERE company_id = $1)
       ) AS first`,
      [companyId],
    );
    const first = raw[0]?.first ?? null;
    return first ? this.businessDayKey(new Date(first)).slice(0, 7) : fallback;
  }

  /**
   * Xodim hisoblari. `balance` — HAR DOIM bugungi qoldiq; `period` — tanlangan
   * oy (`YYYY-MM`, odatiy joriy oy) yoki `all` (tizim ochilgandan beri)
   * tenglamasi. Ilgari ustunlar jimgina «hamma vaqt» jamlanar, xodim sahifasi
   * esa bitta oyni ko'rsatardi — raqamlar bir-biriga to'g'ri kelmasdi va
   * foydalanuvchi «bu qaysi davr?» deb so'ragan.
   */
  async getAccounts(month?: string, opts: { withPeriod?: boolean } = {}) {
    const companyId = this.tenantService.requireCompanyId();

    const [
      accrualRows,
      paidRows,
      employeeExpenseRows,
      unreimbursedRows,
      adjustmentRows,
      users,
      pendingInfo,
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
        .addSelect(
          `COALESCE(SUM(CASE WHEN a.type = 'bonus' THEN CAST(a.amount AS DECIMAL) ELSE 0 END), 0)`,
          'bonus',
        )
        .addSelect(
          `COALESCE(SUM(CASE WHEN a.type = 'penalty' THEN CAST(a.amount AS DECIMAL) ELSE 0 END), 0)`,
          'penalty',
        )
        .where('a.company_id = :companyId', { companyId })
        // Bekor qilingan (storno) yozuv hech bir yig'indiga kirmaydi.
        .andWhere('a.cancelled_at IS NULL')
        .groupBy('a.worker_id')
        .getRawMany<{
          workerId: string;
          total: string;
          bonus: string;
          penalty: string;
        }>(),
      this.userRepo.find({
        where: { companyId },
        select: ['id', 'fullName', 'role', 'isActive'],
      }),
      this.pendingByWorker(companyId),
    ]);
    const pendingMap = new Map(
      [...pendingInfo.rows].map(([id, r]) => [id, r.earned]),
    );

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
    const bonusMap = new Map(
      adjustmentRows.map((r) => [r.workerId, Number(r.bonus)]),
    );
    const penaltyMap = new Map(
      adjustmentRows.map((r) => [r.workerId, Number(r.penalty)]),
    );

    const rows = users
      .filter(
        (u) =>
          u.isActive ||
          accrualMap.has(u.id) ||
          paidMap.has(u.id) ||
          employeeExpenseMap.has(u.id) ||
          adjustmentMap.has(u.id) ||
          pendingMap.has(u.id),
      )
      .map((u) => {
        const accrued =
          (accrualMap.get(u.id) ?? 0) + (adjustmentMap.get(u.id) ?? 0);
        const pending = pendingMap.get(u.id) ?? 0;
        const employeeExpenses = employeeExpenseMap.get(u.id) ?? 0;
        const reimbursable = reimbursableMap.get(u.id) ?? 0;
        const paid = paidMap.get(u.id) ?? 0;
        return {
          workerId: u.id,
          workerName: u.fullName,
          role: u.role,
          accrued: accrued.toFixed(2),
          pending: pending.toFixed(2),
          // Ekrandagi KVITANSIYA uchun: «ishlab topdi» (muhrlangan +
          // hali muhrlanmagan — bu ajratma buxgalteriya ichki ishi,
          // foydalanuvchiga ko'rsatilmaydi), mukofot va jarima ALOHIDA.
          earned: ((accrualMap.get(u.id) ?? 0) + pending).toFixed(2),
          bonusTotal: (bonusMap.get(u.id) ?? 0).toFixed(2),
          penaltyTotal: (penaltyMap.get(u.id) ?? 0).toFixed(2),
          pocketExpensesTotal: employeeExpenses.toFixed(2),
          reimbursable: reimbursable.toFixed(2),
          paid: paid.toFixed(2),
          balance: computeAccountBalance({
            accrued,
            pending,
            employeeExpenses,
            paid,
          }).toFixed(2),
        };
      })
      .sort((a, b) => Number(b.balance) - Number(a.balance));

    const totalOwed = rows.reduce(
      (s, r) => s + Math.max(0, Number(r.balance)),
      0,
    );

    // «Bugun to'lanadi» faqat qoldiqni o'qiydi — davr hisobi ortiqcha ish.
    if (opts.withPeriod === false) {
      return {
        totalOwedToWorkers: totalOwed.toFixed(2),
        period: null,
        rows: rows.map((r) => ({ ...r, period: null as PeriodSummary | null })),
      };
    }
    const todayKey = this.businessDayKey(new Date());
    const currentMonth = todayKey.slice(0, 7);
    const firstMonth = await this.companyFirstMonth(companyId, currentMonth);
    let target =
      month === 'all' || (month && /^\d{4}-\d{2}$/.test(month)) ? month : currentMonth;
    if (target !== 'all' && (target > currentMonth || target < firstMonth)) {
      target = currentMonth;
    }
    const summaries = await this.periodSummaries(
      companyId,
      rows.map((r) => ({ workerId: r.workerId, balance: Number(r.balance) })),
      target === 'all'
        ? { month: null, since: null, to: todayKey }
        : { month: target, since: `${target}-01`, to: `${target}-31` },
      pendingInfo,
    );
    return {
      totalOwedToWorkers: totalOwed.toFixed(2),
      period: { month: target, firstMonth, currentMonth },
      rows: rows.map((r) => ({ ...r, period: summaries.get(r.workerId) ?? null })),
    };
  }

  /**
   * «Bugun kimga to'lash kerak» — kassirning kunlik ro'yxati.
   *
   * Ro'yxatni RITM tuzadi (`compensation_plans.payout_rhythm`), yopish
   * emas: qoldiq allaqachon jonli, ya'ni pul berish uchun davr yopilishini
   * kutish shart emas. Shuning uchun bu yerda hech narsa hisoblanmaydi —
   * `getAccounts` ning o'zi ishlatiladi va faqat FILTR qo'shiladi.
   *
   * Qoldig'i musbat bo'lmagan xodim CHIQMAYDI: kassirning savoli «kimga
   * pul beraman?», nol qatorlar esa ro'yxatni uzaytirib, javobni ko'mib
   * tashlardi. Jadvaldan tashqari to'lov har doim mumkin — xodim hisobi
   * sahifasidagi «To'lov berish» orqali.
   */
  async getPayday(dateIso?: string) {
    const companyId = this.tenantService.requireCompanyId();
    const dayKey = dateIso
      ? this.businessDayKey(businessDayEdge(dateIso, 'start') ?? new Date())
      : this.businessDayKey(new Date());

    const [accounts, plans, settings, users] = await Promise.all([
      this.getAccounts(undefined, { withPeriod: false }),
      this.planRepo.find({ where: { companyId } }),
      this.getSettings(),
      this.userRepo.find({ where: { companyId } }),
    ]);
    const planByWorker = new Map(plans.map((p) => [p.workerId, p]));
    const userById = new Map(users.map((u) => [u.id, u]));
    const joinedByWorker = new Map(
      users.map((u) => [u.id, this.businessDayKey(u.createdAt)]),
    );
    // Ritm FAQAT maosh turidan kelib chiqadi (`resolvePayoutRhythm`).
    // Maosh turi `resolveRates` dan — hisob-kitob ishlatadigan manba bilan
    // bir xil, aks holda ro'yxatdagi «kunlik» hisobdagidan farq qilardi.
    const rhythmOf = (workerId: string) => {
      const plan = planByWorker.get(workerId) ?? null;
      const user = userById.get(workerId);
      const wageType = user
        ? this.resolveRates(user, settings, plan).wageType
        : (plan?.wageType ?? WageType.MONTHLY);
      return {
        rhythm: resolvePayoutRhythm({
          wageType,
          workOnlyRhythm: settings.workOnlyPayoutRhythm,
        }),
        // Avans faqat OKLADLI xodimda bor (to'lov oynasi shunga qaraydi).
        salaried: wageType === WageType.MONTHLY,
      };
    };
    const schedule = normalizePayoutSchedule({
      weekday: settings.payoutWeekday,
      dayOfMonth: settings.payoutDay,
    });

    // Oxirgi to'lov KUNI — «kechikkan» ni shu aniqlaydi.
    const lastPaidRows = await this.employeePaymentRepo
      .createQueryBuilder('p')
      .select('p.worker_id', 'workerId')
      .addSelect('MAX(p.paid_at)', 'lastPaidAt')
      .where('p.company_id = :companyId', { companyId })
      .groupBy('p.worker_id')
      .getRawMany<{ workerId: string; lastPaidAt: Date | string }>();
    const lastPaidByWorker = new Map(
      lastPaidRows.map((r) => [
        r.workerId,
        this.businessDayKey(new Date(r.lastPaidAt)),
      ]),
    );

    const candidates = accounts.rows
      .map((r) => ({ ...r, ...rhythmOf(r.workerId) }))
      .filter((r) => Number(r.balance) > 0.009)
      .map((r) => {
        const due = isPayoutDue(r.rhythm, dayKey, schedule);
        // KECHIKKAN — faqat jadvalli ritmda: kunlikda har kun to'lov
        // kuni, ya'ni «kechikish» tushunchasi umuman yo'q.
        //
        // Ilgari ro'yxat faqat `isPayoutDue` bo'yicha tuzilardi: kassir
        // 5-oktabrda to'lay olmay qolsa, 6-oktabrda ro'yxat BO'SH bo'lar
        // va to'lanmagan oylik hech qayerda ko'rinmasdi.
        const missedDay = due
          ? null
          : previousPayoutDay(r.rhythm, dayKey, schedule);
        const lastPaid = lastPaidByWorker.get(r.workerId) ?? null;
        const joined = joinedByWorker.get(r.workerId) ?? null;
        const overdue =
          missedDay !== null &&
          // Xodim o'sha to'lov kunidan KEYIN qo'shilgan bo'lsa unga
          // kechikish yo'q — u paytda hali ishlamagan.
          (joined === null || joined <= missedDay) &&
          (lastPaid === null || lastPaid < missedDay);
        return { ...r, due, overdue, missedDay: overdue ? missedDay : null };
      })
      .filter((r) => r.due || r.overdue);

    // Kechikkanlar TEPADA — kassir avval qarzni yopsin.
    candidates.sort((a, b) =>
      a.overdue === b.overdue ? 0 : a.overdue ? -1 : 1,
    );

    const rows = await this.withPayoutPeriodSplit(candidates, dayKey);
    const due = rows.filter((r) => r.due);
    const overdue = rows.filter((r) => r.overdue);

    return {
      date: dayKey,
      schedule,
      rows,
      dueCount: due.length,
      total: due.reduce((s, r) => s + Number(r.balance), 0).toFixed(2),
      overdueCount: overdue.length,
      overdueTotal: overdue
        .reduce((s, r) => s + Number(r.balance), 0)
        .toFixed(2),
    };
  }

  /**
   * Qoldiqning qaysi qismi DAVR OXIRIDAN KEYIN to'plangan.
   *
   * Kassir ekranidagi summa bitta raqam, lekin u ikki narsadan iborat:
   * 5-oktabrda oylikchida sentabr okladi VA 1–5 oktabr uchun to'planib
   * ulgurgani. Ilgari ularni ajratadigan hech narsa yo'q edi — kassir
   * «sentabr uchun to'ladim» deb o'ylab, oktabr ulushini ham berib
   * yuborardi.
   *
   * Davr oxiri ritmga qarab (`payoutPeriodEndDay`), shuning uchun
   * hisob bir yo'la — har xil davr oxiri uchun bittadan (odatda ikkitadan
   * oshmaydi: oylik va haftalik).
   *
   * `includePaid = true` ATAYLAB: bu yerda QAT'IY oyna kerak. Oyna
   * oxirgi muhrdan keyin yotadi, ya'ni u yerda to'langan ish yo'q.
   */
  private async withPayoutPeriodSplit<
    T extends {
      workerId: string;
      rhythm: PayoutRhythm;
      balance: string;
      missedDay?: string | null;
    },
  >(rows: T[], dayKey: string) {
    const endByWorker = new Map<string, string>();
    for (const r of rows) {
      // Chegara TO'LANAYOTGAN to'lov kunidan hisoblanadi, bugundan emas.
      // Kechikkan haftalik qatorda (dushanba o'tkazib yuborilgan,
      // bugun chorshanba) «kechagacha» desak dushanba–seshanba kunlari
      // davrdan tushib qolardi.
      const end = payoutPeriodEndDay(r.rhythm, r.missedDay ?? dayKey);
      if (end && end < dayKey) endByWorker.set(r.workerId, end);
    }
    const earnedSince = new Map<string, number>();
    const ends = new Set(endByWorker.values());
    // Odatda ikkita davr oxiri bo'ladi (oylik va haftalik) — yuk bir
    // marta o'qilib ikkalasiga ham uzatiladi.
    const ctx = ends.size
      ? await this.loadPayContext(this.tenantService.requireCompanyId())
      : null;
    for (const end of ends) {
      const ids = [...endByWorker.entries()]
        .filter(([, e]) => e === end)
        .map(([id]) => id);
      const from = businessDayEdge(this.addDayKey(end, 1), 'start');
      const to = businessDayEdge(dayKey, 'end');
      if (!from || !to || from > to) continue;
      for (const row of await this.computeEmployeePay(from, to, true, ids, {
        ctx: ctx ?? undefined,
      })) {
        earnedSince.set(
          row.workerId,
          roundMoney(row.baseAmount + row.variableAmount),
        );
      }
    }
    return rows.map((r) => {
      // QOLDIQDAN oshib ketmasin. Ishlab topilgani — YALPI summa, qoldiq
      // esa undan berilgan pul ayirilgani: xodimga o'sha davr uchun
      // allaqachon to'langan bo'lsa, «beriladi 100 000 · shundan
      // 1 935 484 …» degan o'z-o'ziga zid qator chiqardi.
      const balance = Math.max(0, Number(r.balance) || 0);
      const earned = earnedSince.get(r.workerId) ?? 0;
      return {
        ...r,
        periodEnd: endByWorker.get(r.workerId) ?? null,
        earnedSincePeriodEnd: Math.min(earned, balance).toFixed(2),
      };
    });
  }

  /** Bitta xodim hisobi tafsiloti: hisoblangan/berilgan/qoldiq + tranzaksiyalar. */
  async getAccount(workerId: string) {
    return (await this.loadAccountCore(workerId)).view;
  }

  /**
   * Hisob va ko'chirmaning YAGONA manbasi. Ko'chirma qoldig'i hisob
   * qoldig'idan ajralib ketmasligi uchun ikkalasi shu yerdan o'qiydi.
   */
  private async loadAccountCore(workerId: string) {
    const companyId = this.tenantService.requireCompanyId();
    const worker = await this.userRepo.findOne({
      where: { id: workerId, companyId },
      select: ['id', 'fullName', 'role', 'createdAt'],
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
          relations: ['cancelledBy'],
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
    // Bekor qilingan (storno) yozuv qoldiqqa kirmaydi — u faqat ko'chirmada
    // iz bo'lib turadi (asl kun + bekor qilingan kun).
    const activeAdjustments = adjustments.filter((a) => !a.cancelledAt);
    const adjustmentNet = activeAdjustments.reduce((s, a) => {
      const n = Number(a.amount);
      return a.type === PayrollAdjustmentType.BONUS ? s + n : s - n;
    }, 0);
    const accrued = payrollAccrued + adjustmentNet;
    // Yopilmagan oraliqda to'plangani — ro'yxat sahifasi bilan BIR XIL
    // oynadan (`resolveOpenPeriod`), aks holda ro'yxatdagi va tafsilotdagi
    // qoldiq bir-biriga to'g'ri kelmasdi. Faqat shu xodim hisoblanadi
    // (yakka yopish bilan bir xil yo'l), lekin qator TO'LIQ va KUNLARGA
    // bo'lingan holda olinadi — ko'chirma har summani o'z kuniga yozadi.
    const open = await this.resolveOpenPeriod(companyId);
    const pendingRow = open
      ? ((
          await this.computeEmployeePay(open.from, open.to, false, [workerId], {
            collectDays: true,
          })
        ).find((r) => r.workerId === workerId) ?? null)
      : null;
    const pending = pendingRow?.earned ?? 0;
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

    // Naqd berilgan mukofotning to'lovi — «Hisob-kitob» EMAS. Saqlashda u
    // settlement (buxgalteriya jihatidan shunday: darhol yozilgan hisobni
    // yopadi), lekin ekranda «Qarzni to'lash» deb ko'rsatilsa yolg'on
    // bo'lardi: qarz umuman bo'lmagan — mukofot yozilishi bilan berilgan.
    // Farq MA'LUMOTDA bor (`employee_payment_id`), shuning uchun taxmin
    // qilinmaydi.
    const bonusPayoutIds = new Set(
      adjustments
        .map((a) => a.employeePaymentId)
        .filter((id): id is string => !!id),
    );

    const tx = [
      ...finalizedEntries.map((e) => ({
        id: e.id,
        kind: 'accrual' as const,
        amount: Number(e.earnedAmount).toFixed(2),
        date: e.payroll?.periodTo ?? e.createdAt,
        note: e.payroll
          ? `${this.businessDayKey(e.payroll.periodFrom)} — ${this.businessDayKey(e.payroll.periodTo)}`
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
      ...activeAdjustments.map((a) => ({
        id: a.id,
        kind:
          a.type === PayrollAdjustmentType.BONUS
            ? ('bonus' as const)
            : ('penalty' as const),
        amount: Number(a.amount).toFixed(2),
        date: a.recordedAt,
        note: a.note,
        penaltyType: a.penaltyType,
        // O'chirish oynasi naqd berilgan mukofotda to'lov ham o'chishini
        // AYTISHI kerak — ikkinchi qator jimgina yo'qolmasin.
        paidInCash: !!a.employeePaymentId,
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
        kind: bonusPayoutIds.has(p.id)
          ? ('bonus_payout' as const)
          : p.type === PayrollPaymentType.ADVANCE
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

    const view = {
      workerId,
      workerName: worker.fullName,
      role: worker.role,
      accrued: accrued.toFixed(2),
      pending: pending.toFixed(2),
      // Kvitansiya: ishlab topdi + mukofot − jarima + o'zi to'lagan
      // xarajat − berildi = beriladi (ro'yxat bilan bir xil ma'no).
      earned: (payrollAccrued + pending).toFixed(2),
      bonusTotal: activeAdjustments
        .filter((a) => a.type === PayrollAdjustmentType.BONUS)
        .reduce((sum, a) => sum + Number(a.amount), 0)
        .toFixed(2),
      penaltyTotal: activeAdjustments
        .filter((a) => a.type === PayrollAdjustmentType.PENALTY)
        .reduce((sum, a) => sum + Number(a.amount), 0)
        .toFixed(2),
      reimbursable: reimbursable.toFixed(2),
      // Qoldiq formulasining UCHINCHI hadi. Ekranda faqat «qoplab
      // beriladigan» turardi va u formulaga KIRMAYDI — odam
      // `hisoblangan + qoplanadigan − berilgan` deb hisoblab, butunlay
      // boshqa son olardi.
      pocketExpensesTotal: employeeExpenseTotal.toFixed(2),
      paid: paid.toFixed(2),
      balance: computeAccountBalance({
        accrued,
        pending,
        employeeExpenses: employeeExpenseTotal,
        paid,
      }).toFixed(2),
      unreimbursedExpenses: unreimbursedExpenses.map((e) => ({
        id: e.id,
        amount: remainingDue(e).toFixed(2),
        category: e.category,
        note: e.note,
        spentAt: e.spentAt,
      })),
      /** Xodim cho‘ntak chiqimlari (tasdiqlangan) — jurnal filtrisiz. */
      pocketExpenses: employeeExpenses.map((e) => {
        const remaining = remainingDue(e);
        const reimbursed = Number(e.reimbursedAmount) || 0;
        return {
          id: e.id,
          amount: Number(e.amount).toFixed(2),
          reimbursedAmount: reimbursed.toFixed(2),
          remainingDue: remaining.toFixed(2),
          category: e.category,
          note: e.note,
          spentAt: e.spentAt,
          reimbursedAt: e.reimbursedAt,
          status:
            e.reimbursedAt || remaining <= 0.01
              ? ('reimbursed' as const)
              : reimbursed > 0.01
                ? ('partial' as const)
                : ('open' as const),
        };
      }),
      /** Qo‘lda mukofotlar — jurnal filtrisiz. */
      bonuses: activeAdjustments
        .filter((a) => a.type === PayrollAdjustmentType.BONUS)
        .map((a) => ({
          id: a.id,
          amount: Number(a.amount).toFixed(2),
          note: a.note,
          recordedAt: a.recordedAt,
          paidInCash: !!a.employeePaymentId,
        })),
      transactions: tx,
    };
    return {
      view,
      worker,
      open,
      pendingRow,
      finalizedEntries,
      adjustments,
      payments,
      employeeExpenses,
      bonusPayoutIds,
      remainingDue,
    };
  }

  /**
   * Xodim hisobining OYLIK KO'CHIRMASI — kunma-kun: ish, mukofot, jarima,
   * qaytariladigan xarajat va berilgan pul, har kun oxiridagi qoldiq bilan.
   * Qoldiq `getAccount` bilan so'mma-so'm bir xil (`account-statement.ts`).
   */
  async getStatement(workerId: string, month?: string) {
    const todayKey = this.businessDayKey(new Date());
    const currentMonth = todayKey.slice(0, 7);
    let target =
      month === 'all' || (month && /^\d{4}-\d{2}$/.test(month)) ? month : currentMonth;
    if (target !== 'all' && target > currentMonth) target = currentMonth;
    const monthStart = `${target}-01`;

    const {
      view,
      worker,
      open,
      pendingRow,
      finalizedEntries,
      adjustments,
      payments,
      employeeExpenses,
      remainingDue,
    } = await this.loadAccountCore(workerId);
    const companyId = this.tenantService.requireCompanyId();

    const openFromKey = open ? this.businessDayKey(open.from) : null;
    const since = target === 'all' ? null : monthStart;

    // Tugma (o'chirish / bekor qilish) SERVERDA hal qilinadi.
    const removalById = new Map<string, unknown>();
    for (const a of adjustments) {
      removalById.set(a.id, await this.adjustmentRemovalOf(companyId, a, openFromKey));
    }
    const adjById = new Map(adjustments.map((a) => [a.id, a]));
    const payById = new Map(payments.map((p) => [p.id, p]));
    const expById = new Map(employeeExpenses.map((e) => [e.id, e]));

    const events: StatementEvent[] = [
      ...ledgerEvents(this.ledgerInput(adjustments, payments, employeeExpenses), {
        adjustment: (id) => {
          const a = adjById.get(id)!;
          return {
            note: a.note,
            penaltyType: a.penaltyType ?? null,
            removal: removalById.get(id),
            cancelledAt: a.cancelledAt ?? null,
          };
        },
        cancellation: (id) => {
          const a = adjById.get(id)!;
          return { note: a.note, reason: a.cancelReason, by: a.cancelledBy?.fullName ?? null };
        },
        payment: (id) => {
          const p = payById.get(id)!;
          return { note: p.note, paymentType: p.type, by: p.recordedBy?.fullName ?? null };
        },
        expense: (id) => {
          const e = expById.get(id)!;
          return { note: e.note, category: e.category, remainingDue: roundMoney(remainingDue(e)) };
        },
      }),
      ...((
        await this.earningEventsFor(
          [workerId],
          since,
          finalizedEntries,
          open,
          new Map(pendingRow ? [[workerId, pendingRow]] : []),
        )
      ).get(workerId) ?? []),
    ];

    const firstMonth = [
      this.businessDayKey(worker.createdAt),
      ...events.map((e) => e.day),
      ...finalizedEntries
        .filter((e) => e.payroll)
        .map((e) => this.businessDayKey(e.payroll.periodFrom)),
    ]
      .sort()[0]
      .slice(0, 7);
    const balance = Number(view.balance);
    // «Hammasi» — kunlar emas, OYLAR jadvali (har oy bitta qator); oyni
    // bosish o'sha oyning kunma-kun tarixini ochadi.
    const statement =
      target === 'all'
        ? {
            month: 'all',
            ...summarizePeriod(balance, events, null, todayKey),
            days: [],
            months: summarizeMonths(balance, events, firstMonth, currentMonth),
          }
        : buildAccountStatement({ balance, month: target, events });

    return {
      workerId: view.workerId,
      workerName: view.workerName,
      role: view.role,
      // Faqat joriy oyda: bu «hozir qo'lda nima bor» degan savol.
      pendingWork:
        target === currentMonth ? await this.pendingWorkOf(workerId) : null,
      payout: await this.payoutScheduleOf(workerId, todayKey),
      balance: Number(view.balance),
      reimbursable: Number(view.reimbursable),
      // Eng eski oy: xodim qo'shilgan oy YOKI eng eski yozuv (tizimga
      // ko'chirilgan eski to'lov/jarima qo'shilish sanasidan oldin bo'lishi
      // mumkin) — aks holda o'sha oylarga o'tib bo'lmasdi.
      firstMonth,
      currentMonth,
      ...statement,
    };
  }

  /**
   * QILINGAN, lekin buyurtmasi hali YOPILMAGAN ish — «kutilmoqda».
   *
   * O'zgaruvchi haq buyurtma yopilgan kuni hisobga tushadi (summa faqat
   * o'shanda aniq). Shu sababli yuvuvchi bugun 5 ta gilam yuvib, ko'chirmada
   * hech narsa ko'rmasdi — go'yo ishlamagandek. Bu ro'yxat o'sha ishni
   * ko'rsatadi, lekin QOLDIQQA KIRMAYDI: summa taxminiy (buyurtma summasi
   * o'zgarishi, buyum qaytishi mumkin) — Uber/Wolt'dagi «pending» kabi.
   *
   * Qoidalar hisob-kitob bilan bir xil (`computeEmployeePay`): sex ishi —
   * `work_log` (COUNTED, to'lanmagan), haydovchi — olib kelgan (`picked_up_at`)
   * yoki sexdan olib chiqqan (`workshop_released_at`) buyurtma, operator —
   * o'zi ochgan buyurtma. Minimal summa sharti operatorga ham qo'llanadi.
   */
  private async pendingWorkOf(workerId: string) {
    const companyId = this.tenantService.requireCompanyId();
    const empty = { total: 0, orders: [] as PendingWorkOrder[] };
    const worker = await this.userRepo.findOne({
      where: { id: workerId, companyId },
    });
    if (!worker) return empty;
    const [settings, plan] = await Promise.all([
      this.getSettings(),
      this.planRepo.findOne({ where: { companyId, workerId } }),
    ]);
    const rates = this.resolveRates(worker, settings, plan);
    if (!rates.workRatesEnabled) return empty;

    const done = [OrderLifecycleStatus.COMPLETED, OrderLifecycleStatus.CANCELLED];
    const byOrder = new Map<string, PendingWorkOrder>();
    const add = (
      order: Order,
      line: WorkLine,
      amount: number,
      detail?: Partial<WorkDetail>,
    ) => {
      const row: PendingWorkOrder = byOrder.get(order.id) ?? {
        id: order.id,
        number: order.orderNumber,
        amount: 0,
        lines: [],
        details: [],
        ...this.orderContext(order),
        status: order.status,
      };
      row.amount += amount;
      mergeWorkLine(row.lines, line);
      row.details.push({
        role: line.role,
        itemCode: null,
        service: line.service,
        unit: line.unit,
        measure: line.measure,
        share: 1,
        unitRate: null,
        percent: null,
        base: null,
        perOrder: null,
        ...detail,
        amount: roundMoney(amount),
      });
      byOrder.set(order.id, row);
    };

    // Sex ishi — yuvish/qadoqlash yakunlangan, buyurtma hali ochiq.
    const logs = await this.workLogRepo
      .createQueryBuilder('log')
      .innerJoin(Order, 'ord', 'ord.id = log.orderId')
      .where('log.companyId = :companyId', { companyId })
      .andWhere('log.workerId = :workerId', { workerId })
      .andWhere('log.status = :counted', { counted: WorkLogStatus.COUNTED })
      .andWhere('log.paidAt IS NULL')
      .andWhere('ord.status NOT IN (:...done)', { done })
      .getMany();
    if (logs.length) {
      const items = await this.itemRepo.find({
        where: { id: In([...new Set(logs.map((l) => l.orderItemId))]), companyId },
        relations: ['service', 'order'],
      });
      const itemById = new Map(items.map((i) => [i.id, i]));
      for (const log of logs) {
        const item = itemById.get(log.orderItemId);
        if (!item?.service || !item.order) continue;
        const share = Number(log.share) || 0;
        const { measure, earned, unitRate, percent, base } =
          this.logMeasureAndEarn(item, rates, log.role, log);
        add(
          item.order,
          {
            role: log.role as WorkLineRole,
            service: item.service.name,
            unit: item.service.unitType,
            measure: measure * share,
          },
          earned * share,
          {
            itemCode: item.shortId ?? null,
            measure,
            share,
            unitRate,
            percent,
            base: base ?? null,
            ...this.itemDims(item),
            completedAt: log.completedAt ?? null,
          },
        );
      }
    }

    const [pickups, deliveries, operated] = await Promise.all([
      this.orderRepo.find({
        where: {
          companyId,
          driverId: workerId,
          status: Not(In(done)),
          pickedUpAt: Not(IsNull()),
          pickupPayrollId: IsNull(),
        },
      }),
      this.orderRepo.find({
        where: {
          companyId,
          deliveryDriverId: workerId,
          status: Not(In(done)),
          workshopReleasedAt: Not(IsNull()),
          deliveryPayrollId: IsNull(),
        },
      }),
      this.orderRepo.find({
        where: {
          companyId,
          operatorId: workerId,
          status: Not(In(done)),
          operatorPayrollId: IsNull(),
        },
      }),
    ]);
    for (const o of pickups) {
      const pct =
        o.driverPickupPercent != null
          ? Number(o.driverPickupPercent)
          : rates.driverPickupPercent;
      if (pct > 0) {
        add(o, { role: 'pickup', service: null, unit: null, measure: 0 }, ((Number(o.totalAmount) || 0) * pct) / 100, { percent: pct, base: Number(o.totalAmount) || 0, eventAt: o.pickedUpAt ?? null });
      }
    }
    for (const o of deliveries) {
      const pct =
        o.driverDeliveryPercent != null
          ? Number(o.driverDeliveryPercent)
          : rates.driverDeliveryPercent;
      if (pct > 0) {
        add(o, { role: 'delivery', service: null, unit: null, measure: 0 }, ((Number(o.totalAmount) || 0) * pct) / 100, { percent: pct, base: Number(o.totalAmount) || 0, eventAt: o.workshopReleasedAt ?? null });
      }
    }
    for (const o of operated) {
      const pct =
        o.operatorCommissionPercent != null
          ? Number(o.operatorCommissionPercent)
          : rates.operatorCommissionPercent;
      const perOrder =
        o.operatorPerOrder != null ? Number(o.operatorPerOrder) : rates.operatorPerOrder;
      const minAmount =
        o.operatorMinOrderAmount != null
          ? Number(o.operatorMinOrderAmount)
          : rates.operatorMinOrderAmount;
      if (pct <= 0 && perOrder <= 0) continue;
      const total = Number(o.totalAmount) || 0;
      // Minimal summa hali yetmagan bo'lishi mumkin (buyum o'lchanmagan) —
      // yakunda o'tmasa haq umuman bo'lmaydi, shuning uchun va'da qilinmaydi.
      if (minAmount > 0 && total < minAmount) continue;
      add(o, { role: 'operator', service: null, unit: null, measure: 0 }, (total * pct) / 100 + perOrder, { percent: pct, base: total, perOrder: perOrder > 0 ? perOrder : null, eventAt: o.createdAt ?? null });
    }

    const orders = [...byOrder.values()]
      .map((r) => ({
        ...r,
        amount: roundMoney(r.amount),
        lines: r.lines.map((l) => ({ ...l, measure: roundMoney(l.measure) })),
      }))
      .sort((a, b) => b.number - a.number);
    return {
      total: roundMoney(orders.reduce((s, r) => s + r.amount, 0)),
      orders,
    };
  }

  /**
   * «Pul qachon beriladi» — ritm va KEYINGI kun. Hisob sahifasida xodim
   * qanday maosh olishi bilan birga ko'rsatiladi: sahifaga kirgan odam
   * avval shuni bilishi kerak. Server hisoblaydi — xodimning o'z sahifasi
   * korxona to'lov sozlamasini o'qiy olmaydi.
   */
  private async payoutScheduleOf(workerId: string, todayKey: string) {
    const companyId = this.tenantService.requireCompanyId();
    const worker = await this.userRepo.findOne({ where: { id: workerId, companyId } });
    if (!worker) return null;
    const [settings, plan] = await Promise.all([
      this.getSettings(),
      this.planRepo.findOne({ where: { companyId, workerId } }),
    ]);
    const wageType = this.resolveRates(worker, settings, plan).wageType;
    const rhythm = resolvePayoutRhythm({
      wageType,
      workOnlyRhythm: settings.workOnlyPayoutRhythm,
    });
    const schedule = normalizePayoutSchedule({
      weekday: settings.payoutWeekday,
      dayOfMonth: settings.payoutDay,
    });
    let nextDay: string | null = null;
    for (let i = 0, k = todayKey; i < 400; i += 1, k = this.addDayKey(k, 1)) {
      if (isPayoutDue(rhythm, k, schedule)) {
        nextDay = k;
        break;
      }
    }
    // Jadval kunlari ham — ekran «Har hafta · dushanba» deb yozsin (xodim
    // korxona sozlamasini o'zi o'qiy olmaydi).
    return {
      rhythm,
      // Avans — faqat oklad (oylik) xodimda: to'lov kunidan oldin berilgan
      // pul ishlab topilmagan. «Faqat ish» xodimning qoldig'i esa ishlab
      // topilgan pul — uni haftalik jadvaldan oldin berish avans EMAS.
      salaried: wageType === WageType.MONTHLY,
      nextDay,
      weekday: schedule.weekday,
      dayOfMonth: schedule.dayOfMonth,
    };
  }

  /** Buyurtma konteksti — haydovchi/operator jadvali uchun (statistika kabi). */
  private orderContext(o: Order): WorkOrderContext {
    // Mijoz ma'lumoti ATAYLAB yo'q: ish haqi tafsilotida faqat buyurtma
    // raqami, pul va qanday hisoblangani kerak (foydalanuvchi talabi).
    return {
      status: o.status,
      orderTotal: Number(o.totalAmount) || 0,
    };
  }

  /** Buyum o'lchami — tafsilot jadvali uchun («3 m × 4 m = 12 m²»). */
  private itemDims(item: OrderItem) {
    const n = (v: unknown) => (v == null || v === '' ? null : Number(v) || null);
    return {
      itemId: item.id,
      width: n(item.width),
      length: n(item.length),
      area: n(item.area),
      quantity: item.quantity ?? null,
    };
  }

  /** `from`..`to` (ikkalasi ham) biznes kunlari. */
  private dayKeysBetween(from: string, to: string): string[] {
    const out: string[] = [];
    for (let k = from; k <= to; k = this.addDayKey(k, 1)) out.push(k);
    return out;
  }

  /** Hisob-kitob qatori → ko'chirma qatorlari (kunlik ish + oylik oklad). */
  /** Entity → `ledgerEvents` xom shakli (kun kaliti biznes mintaqasida). */
  private ledgerInput(
    adjustments: PayrollAdjustment[],
    payments: EmployeePayment[],
    expenses: Expense[],
  ): LedgerInput {
    return {
      adjustments: adjustments.map((a) => ({
        id: a.id,
        isBonus: a.type === PayrollAdjustmentType.BONUS,
        amount: Number(a.amount),
        day: this.businessDayKey(a.recordedAt),
        employeePaymentId: a.employeePaymentId ?? null,
        cancelledDay: a.cancelledAt ? this.businessDayKey(a.cancelledAt) : null,
      })),
      payments: payments.map((p) => ({
        id: p.id,
        day: this.businessDayKey(p.paidAt),
        amount: Number(p.amount),
      })),
      expenses: expenses.map((e) => ({
        id: e.id,
        day: this.businessDayKey(e.spentAt),
        amount: Number(e.amount),
      })),
    };
  }

  /**
   * Ish haqi qatorlari (ish, kunlik, oylik) — BIR NECHTA xodim uchun bir
   * yo'la. Muhrlangan oylar qayta hisoblanadi va varaqadagi summaga
   * tenglashtiriladi; ochiq oyna — qoldiqqa kirgan `pending` ning o'zi.
   * Hisob sahifasi ham, ro'yxat ham shu yerdan o'qiydi.
   * `since = null` — boshidan (hamma muhrlangan oylar).
   */
  private async earningEventsFor(
    workerIds: string[],
    since: string | null,
    sealedEntries: PayrollEntry[],
    open: { from: Date; to: Date } | null,
    pendingRows: Map<string, EmployeePay>,
  ): Promise<Map<string, StatementEvent[]>> {
    const wanted = new Set(workerIds);
    const out = new Map<string, StatementEvent[]>(workerIds.map((id) => [id, []]));

    // Guruhlash VARAQA bo'yicha emas, DAVR bo'yicha.
    //
    // Bir oy uchta hujjat bilan muhrlanadi (oylik / kunlik / faqat ish),
    // lekin ularning [from, to] oralig'i AYNAN bir xil. Ilgari har varaqa
    // uchun alohida `computeEmployeePay` chaqirilardi, ya'ni bitta oyni
    // uch marta qaytadan hisoblardi. Xodim bir vaqtning o'zida faqat
    // BITTA guruhda bo'ladi, shuning uchun bitta hisob uchalasiga ham
    // yetadi.
    const byPeriod = new Map<
      string,
      { from: Date; to: Date; entries: PayrollEntry[] }
    >();
    for (const e of sealedEntries) {
      if (!e.payroll || !wanted.has(e.workerId)) continue;
      if (e.payroll.status !== PayrollStatus.FINALIZED) continue;
      if (since && this.businessDayKey(e.payroll.periodTo) < since) continue;
      const from = e.payroll.periodFrom;
      const to = e.payroll.periodTo;
      const key = `${new Date(from).getTime()}|${new Date(to).getTime()}`;
      const slot = byPeriod.get(key) ?? { from, to, entries: [] };
      slot.entries.push(e);
      byPeriod.set(key, slot);
    }

    // Korxona yuki BIR MARTA — har oy uchun qaytadan o'qilmasin.
    const ctx = byPeriod.size
      ? await this.loadPayContext(this.tenantService.requireCompanyId())
      : null;

    for (const slot of byPeriod.values()) {
      const toKey = this.businessDayKey(slot.to);
      const rows = await this.computeEmployeePay(
        slot.from,
        slot.to,
        true,
        [...new Set(slot.entries.map((e) => e.workerId))],
        { collectDays: true, ctx: ctx ?? undefined },
      );
      const rowByWorker = new Map(rows.map((r) => [r.workerId, r]));
      for (const entry of slot.entries) {
        const row = rowByWorker.get(entry.workerId) ?? null;
        out.get(entry.workerId)!.push(
          ...reconcileEvents(this.earningEvents(row), Number(entry.earnedAmount), toKey, 'sealed'),
        );
      }
    }
    if (open) {
      const toKey = this.businessDayKey(open.to);
      for (const id of workerIds) {
        const row = pendingRows.get(id) ?? null;
        out.get(id)!.push(...reconcileEvents(this.earningEvents(row), row?.earned ?? 0, toKey, 'other'));
      }
    }
    return out;
  }

  private earningEvents(row: EmployeePay | null): StatementEvent[] {
    if (!row) return [];
    const out: StatementEvent[] = [];
    for (const [day, d] of Object.entries(row.dayWork ?? {})) {
      // Kunlik maosh va ish haqi — IKKI xil pul, ikki qator: biri ishlagan
      // KUN uchun, ikkinchisi yopilgan BUYURTMALAR uchun. Ilgari ular bitta
      // «Ish haqi · 3 ta buyurtma yopildi» qatoriga qo'shilib, kunlik maosh
      // go'yo buyurtmadan kelgandek ko'rinardi.
      if (d.dailyBase > 0) {
        out.push({
          kind: 'daily',
          day,
          amount: roundMoney(d.dailyBase),
          dailyRate: d.dailyRate,
        });
      }
      const amount = roundMoney(d.variable);
      if (amount <= 0) continue;
      out.push({
        kind: 'work',
        day,
        amount,
        variable: amount,
        sqm: roundMoney(d.sqm),
        kg: roundMoney(d.kg),
        piece: roundMoney(d.piece),
        orders: d.orderIds.length + d.operatorOrders,
        pickups: d.pickups,
        deliveries: d.deliveries,
        orderRefs: Object.entries(d.orderRefs)
          .map(([id, r]) => ({
            id,
            number: r.number,
            amount: roundMoney(r.amount),
            lines: r.lines.map((l) => ({ ...l, measure: roundMoney(l.measure) })),
            details: r.details.map((x) => ({ ...x, amount: roundMoney(x.amount) })),
            status: r.status ?? null,
            orderTotal: r.orderTotal ?? null,
          }))
          .sort((a, b) => a.number - b.number),
      });
    }
    // Oylik oklad KUNLARGA bo'linadi — qoldiq aynan shunday o'sadi. Ilgari
    // bo'lak bitta qator bo'lib oxirgi kunga tushardi: «Bugun: Oylik maosh
    // +416 667» go'yo bugun shuncha pul tushgandek ko'rinar, oldingi kunlar
    // oxiridagi qoldiq esa maoshsiz chiqardi. Ekran ulushlarni oy boshida
    // bitta blokka yig'adi (segment `from/to` bo'yicha).
    for (const seg of row.baseSegments ?? []) {
      if (seg.wageType !== WageType.MONTHLY || Number(seg.amount) <= 0) continue;
      const total = Number(seg.amount);
      const days = this.dayKeysBetween(seg.from, seg.to);
      const share = Math.floor(total / days.length);
      days.forEach((day, i) => {
        out.push({
          kind: 'salary',
          day,
          // Qoldiq oxirgi kunga — ulushlar yig'indisi bo'lakka AYNAN teng.
          amount: i === days.length - 1 ? roundMoney(total - share * (days.length - 1)) : share,
          from: seg.from,
          to: seg.to,
          days: seg.days,
          rate: Number(seg.rate),
          segmentAmount: total,
        });
      });
    }
    return out.sort((a, b) => (a.day < b.day ? -1 : 1));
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
          cancelledAt: IsNull(),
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
        // Qayta yuvish jarimasi endi ham shu jadvalda, lekin u QO'LDA
        // yozilmagan — manbasi shunday ko'rsatiladi, aks holda ro'yxat
        // uni rahbar yozgandek ko'rsatardi.
        source:
          a.penaltyType === StaffPenaltyType.PAYMENT_DISCREPANCY
            ? 'discrepancy'
            : a.penaltyType === StaffPenaltyType.REWASH
              ? 'rewash'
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
    // To'lov jadvali — buzuq qiymat bazaga tushsa to'lov kuni hech qachon
    // kelmas va xodim «bugun to'lanadi» ro'yxatida umuman chiqmasdi.
    if (dto.payoutWeekday !== undefined || dto.payoutDay !== undefined) {
      const schedule = normalizePayoutSchedule({
        weekday: dto.payoutWeekday ?? settings.payoutWeekday,
        dayOfMonth: dto.payoutDay ?? settings.payoutDay,
      });
      settings.payoutWeekday = schedule.weekday;
      settings.payoutDay = schedule.dayOfMonth;
    }
    if (dto.workOnlyPayoutRhythm !== undefined)
      settings.workOnlyPayoutRhythm = dto.workOnlyPayoutRhythm;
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
        // «Maosh turiga qarab» — ritm `resolvePayoutRhythm` da chiqadi.
        payoutRhythm: null,
        baseMonthly: worker.monthlySalary ?? '0',
        inheritRates: true,
        workRatesEnabled: !(base > 0),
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
    if (
      !rates.workRatesEnabled ||
      !pay.unitLabor ||
      rates.payModel === PayModel.PERCENT
    ) {
      return [];
    }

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

  /**
   * Asosiy haq o'zgarishini TARIXGA yozadi.
   *
   * Ikki narsa qilinadi:
   *  1. Xodimda hali tarix bo'lmasa — ESKI qiymatlar bilan bazaviy qator
   *     (`1970-01-01`). Usiz o'zgarish sanasidan OLDINGI kunlar joriy
   *     (ya'ni YANGI) tarifga tushib qolardi — tuzatmoqchi bo'lgan xatoning
   *     aynan o'zi.
   *  2. Tanlangan sanaga yangi qiymatlar. O'sha sanada qator bor bo'lsa
   *     ustiga yoziladi (bir kunda ikki tarif bo'lmaydi).
   *
   * Asosiy haq o'zgarmagan bo'lsa hech narsa yozilmaydi — foiz/tarif
   * tahriri tarixni shovqin bilan to'ldirmasin.
   */
  private async recordBaseRateChange(input: {
    companyId: string;
    workerId: string;
    before: ReturnType<PayrollService['compensationPlanSnapshot']> | null;
    saved: CompensationPlan;
    effectiveFrom?: string;
    note?: string;
    actorId: string | null;
  }): Promise<void> {
    const { companyId, workerId, before, saved } = input;

    const nextWage = saved.wageType;
    const nextMonthly = Number(saved.baseMonthly) || 0;
    const nextDaily = Number(saved.dailyRate) || 0;

    const prevWage = (before?.wageType ?? nextWage) as WageType;
    const prevMonthly = Number(before?.baseMonthly ?? nextMonthly) || 0;
    const prevDaily = Number(before?.dailyRate ?? nextDaily) || 0;

    const unchanged =
      prevWage === nextWage &&
      prevMonthly === nextMonthly &&
      prevDaily === nextDaily;

    const existing = await this.baseRateRepo.find({
      where: { companyId, workerId },
      order: { effectiveFrom: 'ASC' },
    });

    if (!existing.length) {
      await this.baseRateRepo.save(
        this.baseRateRepo.create({
          companyId,
          workerId,
          wageType: prevWage,
          baseMonthly: prevMonthly.toFixed(2),
          dailyRate: prevDaily.toFixed(2),
          effectiveFrom: '1970-01-01',
          createdById: input.actorId,
          note: null,
        }),
      );
    }

    if (unchanged) return;

    const day =
      businessDayEdge(input.effectiveFrom ?? new Date(), 'start') ?? new Date();
    // Oklad SUMMASI o'zgarganda sana oy boshiga keltiriladi («shu oydan» /
    // «keyingi oydan») — oklad oy birligida o'lchanadi. Kunlik tarif aynan
    // kun bo'yicha qoladi. HAQ TURI o'zgarganda esa kun TEGILMAYDI:
    // ilgari `nextWage` bo'yicha qisilar va 23-sentabrda kunlikdan oylikka
    // o'tkazilgan xodimning 1–22 sentabrdagi kunlik haqi tarixdan tushib
    // qolardi.
    const key = normalizeBaseEffectiveFrom(
      nextWage,
      this.businessDayKey(day),
      prevWage,
    );

    const row =
      existing.find((r) => String(r.effectiveFrom).slice(0, 10) === key) ??
      this.baseRateRepo.create({ companyId, workerId, effectiveFrom: key });

    row.wageType = nextWage;
    row.baseMonthly = nextMonthly.toFixed(2);
    row.dailyRate = nextDaily.toFixed(2);
    row.createdById = input.actorId;
    row.note = input.note ?? null;
    await this.baseRateRepo.save(row);
  }

  /**
   * Xodim «faqat asosiy maosh»ga o'tkazilmoqda: hali TO'LANMAGAN ish
   * haqi (stavka/foiz) yo'qolib ketmasin.
   *
   * Hisob jonli va o'zgaruvchi haq HAR DOIM joriy tarif bilan qayta
   * hisoblanadi — ya'ni tarif o'chgan zahoti o'sha pul qoldiqdan
   * jimgina tushib ketardi. Ilgari ekranda «avval ochiq davrni yoping»
   * deb yozilardi, lekin qo'lda yopish YO'Q: odam uni bajara olmasdi.
   *
   * Shuning uchun summa hisobga ALOHIDA qator bo'lib yoziladi
   * (`payroll_adjustments` + SALARY chiqim — mukofot bilan bir xil yo'l)
   * va `work_settled_at` ga payt qo'yiladi: tarif keyin qayta yoqilsa
   * o'sha buyurtmalar ikkinchi marta hisoblanmaydi.
   *
   * Kassa kuni qulfi bu yerda TEKSHIRILMAYDI — ish haqi kassadan chiqim
   * emas (oyni muhrlash bilan bir xil sabab).
   *
   * CHAQIRISHDAN OLDIN xodimning eski holati bazada turishi SHART (rol
   * ham, reja ham): hisob `resolveRates` orqali o'qiladi va yangi holat
   * saqlanib bo'lgan bo'lsa `workRatesEnabled` allaqachon `false` bo'lib,
   * settle 0 so'm topardi — ya'ni himoya o'z ishini qilmasdi.
   *
   * Qaytaradi: `work_settled_at` ga yozilgan PAYT (xodim topilmasa
   * `null`). Chaqiruvchi shu paytni ishlatsin — ikkinchi `new Date()`
   * yozilsa ikki lahza orasidagi buyurtma hech qayerda hisoblanmay
   * qolardi.
   */
  async settleUnpaidWorkPay(
    workerId: string,
    actorId: string | null,
  ): Promise<Date | null> {
    const companyId = this.tenantService.requireCompanyId();
    const worker = await this.userRepo.findOne({
      where: { id: workerId, companyId },
    });
    if (!worker) return null;
    const now = new Date();
    const open = await this.resolveOpenPeriod(companyId);
    const [row] = open
      ? await this.computeEmployeePay(open.from, open.to, false, [workerId])
      : [];
    const amount = Math.round(row?.variableAmount ?? 0);
    if (amount < 1) {
      // To'lanadigan haq yo'q, lekin PAYT baribir qo'yiladi: tarif keyin
      // qayta yoqilsa oradagi buyurtmalar «hech qachon hisoblanmagan»
      // bo'lib turmasin.
      await this.planRepo.update({ companyId, workerId }, { workSettledAt: now });
      return now;
    }

    const note = `Tarif o'zgarishigacha bajarilgan ish haqi`;
    await this.dataSource.transaction(async (manager) => {
      const expense = await manager.save(
        manager.create(Expense, {
          companyId,
          amount: amount.toFixed(2),
          category: ExpenseCategory.SALARY,
          note: `Ish haqi: ${worker.fullName} — ${note}`,
          spentAt: now,
          status: ExpenseStatus.APPROVED,
          createdById: actorId,
          createdByRole: UserRole.COMPANY_ADMIN,
          reviewedById: actorId,
          reviewedAt: now,
        }),
      );
      await manager.save(
        manager.create(PayrollAdjustment, {
          companyId,
          workerId,
          type: PayrollAdjustmentType.BONUS,
          amount: amount.toFixed(2),
          note,
          penaltyType: null,
          recordedAt: now,
          recordedById: actorId,
          expenseId: expense.id,
        }),
      );
      await this.ledgerService.postSource(
        manager,
        LedgerService.deriveFromExpense(expense),
        { createdById: actorId ?? undefined },
      );
      await manager.update(
        CompensationPlan,
        { companyId, workerId },
        { workSettledAt: now },
      );
    });
    return now;
  }

  async updateCompensationPlan(
    workerId: string,
    dto: UpdateCompensationPlanDto,
    actor?: AuthUser,
  ) {
    const actorId = actor?.userId ?? null;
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
        // «Maosh turiga qarab» — ritm `resolvePayoutRhythm` da chiqadi.
        payoutRhythm: null,
        baseMonthly: worker.monthlySalary ?? '0',
        inheritRates: true,
        workRatesEnabled: !(base > 0),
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
    if (dto.workRatesEnabled !== undefined) {
      plan.workRatesEnabled = dto.workRatesEnabled;
    }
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
    // «Faqat ish» = ish tariflari yoqilgan; «faqat oklad» = ish tariflari o‘chiq.
    if (plan.wageType === WageType.NONE) {
      plan.workRatesEnabled = true;
    } else if (!hasWorkRates(worker.role)) {
      plan.workRatesEnabled = false;
    } else if (plan.workRatesEnabled === false) {
      // Faqat asosiy maosh — o‘zgaruvchi maydonlar saqlanmasin.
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

    // «Faqat asosiy maosh»ga o'tilmoqda — to'lanmagan ish haqi avval
    // hisobga yozib qo'yiladi (pul yo'qolmasin), keyin tarif o'zgaradi.
    const turningWorkOff =
      hasWorkRates(worker.role) &&
      before?.workRatesEnabled !== false &&
      plan.workRatesEnabled === false;
    if (turningWorkOff) {
      // Payt settle'dan QAYTADI: ilgari bu yerda ikkinchi `new Date()`
      // yozilar va `planRepo.save(plan)` uni tranzaksiyadagi qiymat
      // ustiga bosardi — ikki lahza orasida yopilgan buyurtma na
      // settle'ga, na keyingi hisobga tushardi.
      plan.workSettledAt =
        (await this.settleUnpaidWorkPay(workerId, actorId ?? null)) ??
        plan.workSettledAt;
    }
    // Ish tariflari QAYTA yoqilsa iz qoladi: eski buyurtmalar allaqachon
    // yozilgan, yangi ish esa odatdagidek hisoblanadi.

    const saved = await this.planRepo.save(plan);

    // Asosiy haq TARIXI — davr o'rtasida o'zgargan tarif o'sha kungacha
    // bo'lgan kunlarga qo'llanmasin.
    await this.recordBaseRateChange({
      companyId,
      workerId,
      before,
      saved,
      effectiveFrom: dto.baseEffectiveFrom,
      note: dto.baseRateNote,
      actorId: actorId ?? null,
    });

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

  /**
   * Bu ish allaqachon hisobga YOZIB BO'LINGANMI. Xodim «faqat asosiy
   * maosh»ga o'tkazilganda o'sha paytgacha to'lanmagan ish haqi bitta
   * qator bo'lib hisobga tushadi; tarif keyin qayta yoqilsa, o'sha
   * buyurtmalar ikkinchi marta hisoblanmasligi kerak.
   */
  private isWorkSettled(rates: ResolvedRates, completedAt?: Date | null) {
    const at = rates.workSettledAt;
    if (!at || !completedAt) return false;
    return new Date(completedAt).getTime() <= new Date(at).getTime();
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

    // Rol katalogida ish yo‘q YOKI xodimda ish tariflari o‘chirilgan.
    if (!hasWorkRates(worker.role) || plan?.workRatesEnabled === false) {
      let wageType = plan?.wageType ?? WageType.MONTHLY;
      if (wageType === WageType.NONE) {
        // Faqat oklad rejimida «faqat ish» bo‘lmaydi.
        wageType = WageType.MONTHLY;
      }
      return {
        wageType,
        baseMonthly,
        dailyRate: Number(plan?.dailyRate) || 0,
        workRatesEnabled: false,
        workSettledAt: plan?.workSettledAt ?? null,
        payModel: settings.payModel,
        percent: 0,
        driverPickupPercent: 0,
        driverDeliveryPercent: 0,
        operatorCommissionPercent: 0,
        operatorPerOrder: 0,
        operatorMinOrderAmount: 0,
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
      workRatesEnabled: true,
      workSettledAt: plan?.workSettledAt ?? null,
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
    };
  }

  // ─── Baza oylik (davrga proporsional) ─────────────────────────

  /** Belgilangan oylikni davr kunlariga proporsional hisoblaydi (oy = 28–31 kun). */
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

  /** [from, to] ichidagi yopilmagan biznes kunlari — KALITLAR (sanoq emas). */
  private listUncoveredBusinessDays(
    from: Date,
    to: Date,
    closed: { from: Date; to: Date }[],
  ): string[] {
    const startKey = this.businessDayKey(from);
    const endKey = this.businessDayKey(to);
    let [y, m, d] = startKey.split('-').map(Number);
    const out: string[] = [];
    for (;;) {
      const key = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      if (key > endKey) break;
      if (!closed.length || !this.isBusinessDayCovered(key, closed)) {
        out.push(key);
      }
      const next = new Date(Date.UTC(y, m - 1, d + 1));
      y = next.getUTCFullYear();
      m = next.getUTCMonth() + 1;
      d = next.getUTCDate();
    }
    return out;
  }

  /**
   * Kun uchun amal qiladigan asosiy tarif — `effective_from <= kun` bo'lgan
   * ENG OXIRGI yozuv. Tarix bo'sh yoki kun undan oldin bo'lsa `null`
   * (chaqiruvchi joriy rejaga tushadi).
   *
   * Ro'yxat `effective_from` bo'yicha O'SISH tartibida kelishi kutiladi.
   */
  private baseRateAt(
    timeline: CompensationBaseRate[],
    dayKey: string,
  ): CompensationBaseRate | null {
    let found: CompensationBaseRate | null = null;
    for (const row of timeline) {
      if (String(row.effectiveFrom).slice(0, 10) > dayKey) break;
      found = row;
    }
    return found;
  }

  /**
   * Davr uchun ASOSIY haq — tarif tarixini hisobga olib.
   *
   * Tarif davr O'RTASIDA o'zgarishi mumkin (admin amal qilish sanasini o'zi
   * tanlaydi), shuning uchun summa kunma-kun yig'iladi: kunlik xodimda har
   * ISHLANGAN kun o'sha kundagi tarif bilan, oylik xodimda esa davr bir xil
   * tarifli bo'laklarga bo'linib, har bo'lak alohida mutanosiblanadi.
   *
   * Tarif o'zgarmagan bo'lsa (bitta bo'lak) ESKI formulaning AYNAN o'zi
   * chaqiriladi — mavjud hisoblar bir tiyinga ham siljimasin.
   */
  private computeBaseWithHistory(input: {
    rates: ResolvedRates;
    timeline: CompensationBaseRate[];
    periodDayKeys: string[];
    workDayKeys: Set<string>;
    from: Date;
    to: Date;
  }): {
    amount: number;
    segments: BaseRateSegment[];
    /** Kunlik tarif to'langan kunlar — ko'chirmada kun qatoriga tushadi. */
    dailyPaidDays: { key: string; rate: number }[];
  } {
    const { rates, timeline, periodDayKeys, workDayKeys, from, to } = input;

    // Kun -> o'sha kundagi tarif (tarix bo'lmasa joriy reja).
    const resolved = periodDayKeys.map((key) => {
      const row = this.baseRateAt(timeline, key);
      return {
        key,
        wageType: (row?.wageType ?? rates.wageType) as WageType,
        baseMonthly: row ? Number(row.baseMonthly) || 0 : rates.baseMonthly,
        dailyRate: row ? Number(row.dailyRate) || 0 : rates.dailyRate,
      };
    });

    // Hisob HAR DOIM bo'laklar orqali — sof modulda (golden testlar shuni
    // tekshiradi). Bo'lak chegarasi: tarif o'zgarishi, haq turining
    // o'zgarishi va OYLIKDA oy chegarasi.
    //
    // Tarif o'zgarmagan va davr bitta oy ichida bo'lsa natija eski
    // formulaning aynan o'zi. Davr ikki oyga cho'zilganda esa ATAYLAB
    // farq qiladi: ilgari butun davr boshlanish oyining uzunligi bilan
    // hisoblanar va 1 oyga qisilardi — ikki oylik davr bitta oylik oklad
    // berardi.
    const result = computeBaseSegments({
      days: resolved.map((r) => ({
        key: r.key,
        wageType: r.wageType,
        baseMonthly: r.baseMonthly,
        dailyRate: r.dailyRate,
        worked: workDayKeys.has(r.key),
      })),
    });

    return {
      amount: result.amount,
      dailyPaidDays: resolved
        .filter(
          (r) =>
            r.wageType === WageType.DAILY &&
            r.dailyRate > 0 &&
            workDayKeys.has(r.key),
        )
        .map((r) => ({ key: r.key, rate: r.dailyRate })),
      segments: result.segments.map((seg) => ({
        from: seg.from,
        to: seg.to,
        wageType: seg.wageType as WageType,
        rate: seg.rate.toFixed(2),
        days: seg.days,
        amount: seg.amount.toFixed(2),
      })),
    };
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
    /** Foiz qaysi summadan olingan (buyum qatori jami) — tafsilot uchun. */
    base?: number;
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
        base: lineTotal,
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
        base: lineTotal,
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
   * Kunlik asosiy — COMPLETED dan MUSTAQIL: ish amali kuni
   * (`work_log.completedAt`, haydovchi `pickedUpAt`/`deliveredAt`, operator
   * `createdAt`; kassir/rahbar — kalendar kunlari).
   *
   * `includePaid=false` — yopish/preview: baza [from,to]; o'zgaruvchi/jarima esa
   *   **to gacha barcha ochiq** (yopishdan keyin qolgan eski sanalar ham).
   * `true` — hisobot: faqat [from,to] oralig‘idagi hammasi.
   * `workerIds` — faqat shu xodimlar (yakka yopish).
   */
  /**
   * Hisob uchun korxona bo'yicha O'ZGARMAS yuk.
   *
   * `computeEmployeePay` bitta so'rov ichida bir necha marta chaqiriladi
   * (har muhrlangan oy uchun bittadan), va har safar shu to'rt so'rovni
   * qaytadan yuborardi. Yukni bir marta o'qib uzatish sahifani sezilarli
   * yengillashtiradi va hech narsani o'zgartirmaydi: bularning hammasi
   * faqat O'QILADI.
   */
  private async loadPayContext(companyId: string): Promise<PayComputeContext> {
    const [settings, allUsers, plans, baseRates] = await Promise.all([
      this.getSettings(),
      this.userRepo.find({ where: { companyId } }),
      this.planRepo.find({ where: { companyId } }),
      this.baseRateRepo.find({
        where: { companyId },
        order: { workerId: 'ASC', effectiveFrom: 'ASC' },
      }),
    ]);
    return { settings, allUsers, plans, baseRates };
  }

  private async computeEmployeePay(
    from: Date,
    to: Date,
    includePaid = false,
    workerIds?: string[],
    opts: { collectDays?: boolean; ctx?: PayComputeContext } = {},
  ): Promise<EmployeePay[]> {
    const companyId = this.tenantService.requireCompanyId();
    // Korxona bo'yicha O'ZGARMAS yuk (sozlama, xodimlar, rejalar, tarif
    // tarixi) chaqiruvchidan kelishi mumkin — bitta so'rovda bir necha
    // marta hisoblanganda (muhrlangan oylar ko'chirmasi) u har safar
    // qaytadan o'qilardi.
    const ctx = opts.ctx ?? (await this.loadPayContext(companyId));
    const { settings } = ctx;
    const workerFilter =
      workerIds?.length ? new Set(workerIds) : null;
    // Ish yozuvi / haydovchi uchun to'liq xarita kerak (filter qilinganda
    // ham), shuning uchun ro'yxat BIR MARTA o'qiladi va xotirada
    // filtrlanadi — ilgari bir xil so'rov ikki marta yuborilardi.
    const allUsers = ctx.allUsers;
    const users = workerFilter
      ? allUsers.filter((u) => workerFilter.has(u.id))
      : allUsers;
    const userById = new Map(allUsers.map((u) => [u.id, u]));
    const planByWorker = new Map(ctx.plans.map((p) => [p.workerId, p]));

    const closedByWorker = includePaid
      ? new Map<string, { from: Date; to: Date }[]>()
      : await this.getFinalizedPeriodsByWorker(companyId);

    // Asosiy tarif TARIXI — bitta so'rov, xodim bo'yicha o'sish tartibida.
    // Davr o'rtasida o'zgargan tarif o'sha kundan boshlab qo'llanadi.
    const baseRateRows = ctx.baseRates;
    const baseRatesByWorker = new Map<string, CompensationBaseRate[]>();
    for (const row of baseRateRows) {
      const list = baseRatesByWorker.get(row.workerId) ?? [];
      list.push(row);
      baseRatesByWorker.set(row.workerId, list);
    }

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
    const markDayKey = (workerId: string, key: string) => {
      if (workerFilter && !workerFilter.has(workerId)) return;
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

    // Ko'chirma: har summa o'z KUNIGA. Oynadan oldin yopilgan, lekin hali
    // to'lanmagan ish (`includePaid = false` da pastki chegara yo'q) oyna
    // BOSHIGA yoziladi — u aynan shu oynada qoldiqqa kirgan.
    const windowStartKey = this.businessDayKey(from);
    const credit: DayCredit | undefined = opts.collectDays
      ? (workerId, at, patch) => {
          if (!at) return;
          if (workerFilter && !workerFilter.has(workerId)) return;
          const e = byWorker.get(workerId);
          if (!e) return;
          let key = typeof at === 'string' ? at : this.businessDayKey(at);
          if (key < windowStartKey) key = windowStartKey;
          e.dayWork ??= {};
          const d = (e.dayWork[key] ??= {
            variable: 0,
            sqm: 0,
            kg: 0,
            piece: 0,
            orderIds: [],
            pickups: 0,
            deliveries: 0,
            operatorOrders: 0,
            dailyBase: 0,
            dailyRate: 0,
            orderRefs: {},
          });
          const { orderId, ref, ...nums } = patch;
          if (ref) {
            const r = (d.orderRefs[ref.id] ??= {
              number: ref.number,
              amount: 0,
              lines: [],
              details: [],
              ...ref.order,
            });
            r.amount += Number(nums.variable) || 0;
            mergeWorkLine(r.lines, ref.line);
            r.details.push(ref.detail);
          }
          for (const [k, v] of Object.entries(nums)) {
            (d as unknown as Record<string, number>)[k] += Number(v) || 0;
          }
          if (orderId && !d.orderIds.includes(orderId)) d.orderIds.push(orderId);
        }
      : undefined;

    // 1) Yuvuvchi/qadoqlovchi — o'zgaruvchi haq FAQAT COMPLETED buyurtmalar.
    //    Kunlik asosiy alohida (4a) — work_log.completedAt bo'yicha.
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
        if (!rates.workRatesEnabled) continue;
        if (this.isWorkSettled(rates, item.order?.completedAt)) continue;
        const share = Number(log.share) || 0;
        const { measure, earned, unitRate, percent, base } =
          this.logMeasureAndEarn(item, rates, log.role, log);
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
        credit?.(log.workerId, item.order?.completedAt, {
          variable: earned * share,
          sqm: unit === ServiceUnitType.SQ_METER ? weighted : 0,
          kg: unit === ServiceUnitType.KG ? weighted : 0,
          piece: unit === ServiceUnitType.PIECE ? weighted : 0,
          orderId: item.orderId,
          ref: item.order
            ? {
                id: item.orderId,
                number: item.order.orderNumber,
                line: {
                  role: log.role as WorkLineRole,
                  service: item.service.name,
                  unit: unit,
                  measure: weighted,
                },
                detail: {
                  role: log.role as WorkLineRole,
                  itemCode: item.shortId ?? null,
                  service: item.service.name,
                  unit,
                  measure,
                  share,
                  unitRate,
                  percent,
                  base: base ?? null,
                  perOrder: null,
                  amount: earned * share,
                  ...this.itemDims(item),
                  completedAt: log.completedAt ?? null,
                },
              }
            : undefined,
        });
      }
    }

    // 1b) Qayta yuvish jarimasi — kompaniya mode (xodim rejasidan emas).
    await this.applyRewashPenalties(
      from,
      to,
      includePaid,
      settings,
      ensure,
      byWorker,
    );

    // 2) Haydovchi — safar foizi (COMPLETED).
    await this.addDriverVariable(
      from,
      to,
      includePaid,
      ensure,
      resolveFor,
      userById,
      credit,
    );

    // 3) Operator — komissiya / bonus (COMPLETED).
    await this.addOperatorVariable(
      from,
      to,
      includePaid,
      ensure,
      resolveFor,
      userById,
      credit,
    );

    // 4a) Ish kunlari — kunlik asosiy uchun (buyurtma yopilishidan MUSTAQIL).
    await this.collectDailyActivityDays({
      companyId,
      from,
      to,
      users,
      userById,
      resolveFor,
      markDay,
      markDayKey,
    });

    // 4) Baza (oylik yoki kunlik) + bonus.
    // Kunlik xodimlar: ularning `workDays` i — to'langan kunlar (pastda).
    const dailyWorkers = new Set<string>();
    for (const u of users) {
      const rates = resolveFor(u);
      const e = ensure(u.id, u.fullName);
      e.role = u.role;

      const closed = closedByWorker.get(u.id) ?? [];

      const workDayKeys = workDaysByWorker.get(u.id) ?? new Set<string>();

      // Baza tarif TARIXI bo'yicha yig'iladi. Tarif o'zgarmagan bo'lsa
      // eski formulaning aynan o'zi ishlaydi (natija siljimaydi).
      // Asosiy maosh xodim tizimga QO'SHILGAN kundan boshlanadi. Ilgari
      // davr boshidan hisoblanardi: oy o'rtasida kelgan xodim butun oy
      // okladini olar, 17-sentabrda ulangan korxonaga esa avtomatik
      // muhrlash AVGUST uchun to'liq oklad yozib qo'ygan edi — tizimda
      // bo'lmagan oy puli. Oklad kunlarga taqsimlanadi, ya'ni qism oy
      // mutanosib chiqadi.
      // Asosiy maosh ISH DAVRI ichida: qo'shilgan kundan ketgan kunigacha
      // (ikkalasi ham kiradi). Ilgari chegara `is_active` bool edi va
      // sanasi yo'qligi ikki tomonga ham xato berardi:
      //
      //  - muhrlash nofaol xodimni ro'yxatdan chiqarmasdi
      //    (`workerIdsForPayGroup` uni qaytaraveradi, `forceInclude` esa
      //    shu tekshiruvni chetlab o'tardi), ya'ni martda ketgan oylikchi
      //    sentabr varaqasida ham TO'LIQ oklad olardi;
      //  - jonli qoldiq esa aksincha, xodimni butunlay o'tkazib yuborar
      //    va 1–25 sentabr ISHLAGAN kunlari ham darhol yo'qolar, keyin oy
      //    muhrlanganda qaytib kelardi — qoldiq sakrardi.
      //
      // O'zgaruvchi haq bunga bo'ysunmaydi: buyurtma xodim ketganidan
      // keyin yopilishi mumkin, lekin ishni O'SHA xodim qilgan.
      const joinedKey = this.businessDayKey(u.createdAt);
      const leftKey = u.terminatedAt
        ? this.businessDayKey(u.terminatedAt)
        : null;
      const base = this.computeBaseWithHistory({
        rates,
        timeline: baseRatesByWorker.get(u.id) ?? [],
        periodDayKeys: this.listUncoveredBusinessDays(
          from,
          to,
          includePaid ? [] : closed,
        ).filter(
          (key) => key >= joinedKey && (leftKey === null || key <= leftKey),
        ),
        workDayKeys,
        from,
        to,
      });
      e.baseAmount += base.amount;
      e.baseSegments = base.segments;
      for (const d of base.dailyPaidDays) {
        credit?.(u.id, d.key, {
          dailyBase: d.rate,
          dailyRate: d.rate,
        });
      }
      // Kunlikda «N ishlangan kun» — HAQ TO'LANGAN kunlar, ya'ni bo'laklar
      // yig'indisi. Ilgari ish yozuvi bor BARCHA kunlar sanalardi va
      // qo'shilish sanasidan oldingi kunlar ham kirib, tafsilotda
      // «150 000 × 9 kun = 300 000» degan o'zaro zid matn chiqardi.
      if (rates.wageType === WageType.DAILY) {
        dailyWorkers.add(u.id);
        e.workDays = base.segments
          .filter((seg) => seg.wageType === WageType.DAILY)
          .reduce((sum, seg) => sum + seg.days, 0);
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
      if (!e.workDays && !dailyWorkers.has(e.workerId)) {
        e.workDays = workDaysByWorker.get(e.workerId)?.size ?? 0;
      }
      // Har bir komponentni tiyinga yaxlitlaymiz — shunda saqlangan qatorlar
      // yig'indisi jami bilan aniq mos keladi (Σ round = round Σ), suzuvchi
      // nuqta drifti bo'lmaydi.
      e.baseAmount = roundMoney(e.baseAmount);
      e.variableAmount = roundMoney(e.variableAmount);
      e.bonusAmount = roundMoney(e.bonusAmount);
      e.penaltyAmount = roundMoney(e.penaltyAmount);
      e.waiverPenaltyAmount = roundMoney(e.waiverPenaltyAmount);
      e.earned = computeEarnedAmount({
        baseAmount: e.baseAmount,
        variableAmount: e.variableAmount,
        bonusAmount: e.bonusAmount,
        penaltyAmount: e.penaltyAmount,
      });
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
   * Qayta yuvish jarimasi — faqat TARIX.
   *
   * Jarima endi gilam qaytarilgan PAYTDA hisobga yoziladi
   * (`RewashPenaltyService`), ya'ni ish haqini yopish uni ushlamaydi.
   * Bu yerda faqat ESKI, payroll orqali kesilgan yozuvlar tiklanadi —
   * yopilgan davr ekranida jarima qatorlari yo'qolib qolmasin.
   */
  private async applyRewashPenalties(
    from: Date,
    to: Date,
    includePaid: boolean,
    settings: PayrollSettings,
    ensure: (id: string, name: string) => EmployeePay,
    byWorker: Map<string, EmployeePay>,
  ) {
    if (!includePaid) return;
    const companyId = this.tenantService.requireCompanyId();

    const closedReturned = await this.workLogRepo.find({
      where: {
        companyId,
        status: WorkLogStatus.RETURNED,
        role: In([
          WorkLogRole.WASHER,
          WorkLogRole.PACKAGER,
          WorkLogRole.ON_SITE_WASHER,
        ]),
        returnedAt: Between(from, to),
        penaltyPayrollId: Not(IsNull()),
      },
      relations: ['worker', 'returnedBy'],
      order: { returnedAt: 'ASC' },
    });
    if (!closedReturned.length) return;

    await this.applyClosedRewashPenalties(closedReturned, settings, ensure);
    this.sortPenaltyLines(byWorker);
  }

  /** Yopilgan oylikdagi jarima — entry.penaltyAmount (joriy sozlama emas). */
  private async applyClosedRewashPenalties(
    closedLogs: OrderItemWorkLog[],
    fallbackSettings: PayrollSettings,
    ensure: (id: string, name: string) => EmployeePay,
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

      // Ish haqidan ortig'i olinmaydi — sig'magani keyingi davrga
      // qoladi. Qoida bitta joyda (`payroll-math`), shu sababli bu
      // yerda qayta yozilmaydi.
      const affordable = affordablePenaltyLines(
        grossBeforeWaiver,
        liabilities.map((l) => ({ liability: l, amount: Number(l.amount) })),
      );

      for (const { liability, amount: amt } of affordable) {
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
    resolveFor: (u: User) => ResolvedRates,
    userById: Map<string, User>,
    credit?: DayCredit,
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
      const rates = resolveFor(worker);
      if (!rates.workRatesEnabled) continue;
      if (this.isWorkSettled(rates, o.completedAt)) continue;
      const pct =
        o.driverPickupPercent != null
          ? Number(o.driverPickupPercent)
          : rates.driverPickupPercent;
      if (pct <= 0) continue;
      const e = ensure(o.driverId, worker.fullName);
      e.variableAmount += ((Number(o.totalAmount) || 0) * pct) / 100;
      e.pickupCount += 1;
      e.pickupOrderIds.push(o.id);
      credit?.(o.driverId, o.completedAt, {
        variable: ((Number(o.totalAmount) || 0) * pct) / 100,
        pickups: 1,
        ref: {
          id: o.id,
          number: o.orderNumber,
          line: { role: 'pickup', service: null, unit: null, measure: 0 },
          detail: {
            role: 'pickup',
            itemCode: null,
            service: null,
            unit: null,
            measure: 0,
            share: 1,
            unitRate: null,
            percent: pct,
            base: Number(o.totalAmount) || 0,
            perOrder: null,
            amount: ((Number(o.totalAmount) || 0) * pct) / 100,
            eventAt: o.pickedUpAt ?? o.completedAt ?? null,
          },
          order: this.orderContext(o),
        },
      });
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
      const rates = resolveFor(worker);
      if (!rates.workRatesEnabled) continue;
      if (this.isWorkSettled(rates, o.completedAt)) continue;
      const pct =
        o.driverDeliveryPercent != null
          ? Number(o.driverDeliveryPercent)
          : rates.driverDeliveryPercent;
      if (pct <= 0) continue;
      const e = ensure(o.deliveryDriverId, worker.fullName);
      e.variableAmount += ((Number(o.totalAmount) || 0) * pct) / 100;
      e.deliveryCount += 1;
      e.deliveryOrderIds.push(o.id);
      credit?.(o.deliveryDriverId, o.completedAt, {
        variable: ((Number(o.totalAmount) || 0) * pct) / 100,
        deliveries: 1,
        ref: {
          id: o.id,
          number: o.orderNumber,
          line: { role: 'delivery', service: null, unit: null, measure: 0 },
          detail: {
            role: 'delivery',
            itemCode: null,
            service: null,
            unit: null,
            measure: 0,
            share: 1,
            unitRate: null,
            percent: pct,
            base: Number(o.totalAmount) || 0,
            perOrder: null,
            amount: ((Number(o.totalAmount) || 0) * pct) / 100,
            eventAt: o.deliveredAt ?? o.completedAt ?? null,
          },
          order: this.orderContext(o),
        },
      });
    }
  }

  private async addOperatorVariable(
    from: Date,
    to: Date,
    includePaid: boolean,
    ensure: (id: string, name: string) => EmployeePay,
    resolveFor: (u: User) => ResolvedRates,
    userById: Map<string, User>,
    credit?: DayCredit,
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
      if (!rates.workRatesEnabled) continue;
      if (this.isWorkSettled(rates, o.completedAt)) continue;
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
      credit?.(o.operatorId, o.completedAt, {
        variable: (total * pct) / 100 + perOrder,
        operatorOrders: 1,
        ref: {
          id: o.id,
          number: o.orderNumber,
          line: { role: 'operator', service: null, unit: null, measure: 0 },
          detail: {
            role: 'operator',
            itemCode: null,
            service: null,
            unit: null,
            measure: 0,
            share: 1,
            unitRate: null,
            percent: pct,
            base: total,
            perOrder: perOrder > 0 ? perOrder : null,
            amount: (total * pct) / 100 + perOrder,
            eventAt: o.createdAt ?? null,
          },
          order: this.orderContext(o),
        },
      });
    }
  }

  /**
   * Kunlik asosiy maosh uchun ish kunlari — buyurtma COMPLETED dan MUSTAQIL.
   *
   * - Sex / joyida / menejer: work_log.completedAt (yuvish/qadoqlash kuni)
   * - Haydovchi: pickedUpAt / deliveredAt (amal kuni)
   * - Operator: buyurtma createdAt
   * - Kassir / rahbar (ish signali yo‘q): davrdagi kalendar kunlari
   *
   * Ikki marta to‘lanmaslik: markDay yopilgan payroll oralig‘ini o‘tkazib yuboradi.
   */
  private async collectDailyActivityDays(input: {
    companyId: string;
    from: Date;
    to: Date;
    users: User[];
    userById: Map<string, User>;
    resolveFor: (u: User) => ResolvedRates;
    markDay: (workerId: string, at: Date | null | undefined) => void;
    markDayKey: (workerId: string, key: string) => void;
  }): Promise<void> {
    const {
      companyId,
      from,
      to,
      users,
      userById,
      resolveFor,
      markDay,
      markDayKey,
    } = input;

    const dailyUsers = users.filter((u) => {
      const rates = resolveFor(u);
      return rates.wageType === WageType.DAILY && rates.dailyRate > 0;
    });
    if (!dailyUsers.length) return;

    const dailyIds = new Set(dailyUsers.map((u) => u.id));
    const calendarDailyIds = dailyUsers
      .filter((u) => !hasWorkRates(u.role))
      .map((u) => u.id);

    // Sex / joyida / menejer — ish yozuvi kuni.
    const activityLogs = await this.workLogRepo
      .createQueryBuilder('log')
      .where('log.companyId = :companyId', { companyId })
      .andWhere('log.status = :logStatus', {
        logStatus: WorkLogStatus.COUNTED,
      })
      .andWhere('log.workerId IN (:...dailyIds)', {
        dailyIds: [...dailyIds],
      })
      .andWhere('log.completedAt BETWEEN :from AND :to', { from, to })
      .getMany();
    for (const log of activityLogs) {
      if (!dailyIds.has(log.workerId)) continue;
      const worker = userById.get(log.workerId);
      if (!worker || !hasWorkRates(worker.role)) continue;
      const pay = rolePayFor(worker.role);
      if (!pay.unitLabor && !pay.dualLabor) continue;
      markDay(log.workerId, log.completedAt);
    }

    // Haydovchi — olib kelish / yetkazish amal kuni (bekor qilinganlar emas).
    const driverIds = dailyUsers
      .filter((u) => rolePayFor(u.role).driver)
      .map((u) => u.id);
    if (driverIds.length) {
      const pickupOrders = await this.orderRepo
        .createQueryBuilder('o')
        .where('o.companyId = :companyId', { companyId })
        .andWhere('o.driverId IN (:...driverIds)', { driverIds })
        .andWhere('o.pickedUpAt BETWEEN :from AND :to', { from, to })
        .andWhere('o.status != :cancelled', {
          cancelled: OrderLifecycleStatus.CANCELLED,
        })
        .select(['o.id', 'o.driverId', 'o.pickedUpAt'])
        .getMany();
      for (const o of pickupOrders) {
        if (o.driverId) markDay(o.driverId, o.pickedUpAt);
      }

      const deliveryOrders = await this.orderRepo
        .createQueryBuilder('o')
        .where('o.companyId = :companyId', { companyId })
        .andWhere('o.deliveryDriverId IN (:...driverIds)', { driverIds })
        .andWhere('o.deliveredAt BETWEEN :from AND :to', { from, to })
        .andWhere('o.status != :cancelled', {
          cancelled: OrderLifecycleStatus.CANCELLED,
        })
        .select(['o.id', 'o.deliveryDriverId', 'o.deliveredAt'])
        .getMany();
      for (const o of deliveryOrders) {
        if (o.deliveryDriverId) markDay(o.deliveryDriverId, o.deliveredAt);
      }
    }

    // Operator — buyurtma ochilgan kun.
    const operatorIds = dailyUsers
      .filter((u) => rolePayFor(u.role).operator)
      .map((u) => u.id);
    if (operatorIds.length) {
      const opOrders = await this.orderRepo
        .createQueryBuilder('o')
        .where('o.companyId = :companyId', { companyId })
        .andWhere('o.operatorId IN (:...operatorIds)', { operatorIds })
        .andWhere('o.createdAt BETWEEN :from AND :to', { from, to })
        .andWhere('o.status != :cancelled', {
          cancelled: OrderLifecycleStatus.CANCELLED,
        })
        .select(['o.id', 'o.operatorId', 'o.createdAt'])
        .getMany();
      for (const o of opOrders) {
        if (o.operatorId) markDay(o.operatorId, o.createdAt);
      }
    }

    // Kassir / rahbar — ish signali yo‘q: davr kalendar kunlari.
    if (calendarDailyIds.length) {
      const startKey = this.businessDayKey(from);
      const endKey = this.businessDayKey(to);
      let [y, m, d] = startKey.split('-').map(Number);
      for (;;) {
        const key = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        if (key > endKey) break;
        for (const id of calendarDailyIds) {
          markDayKey(id, key);
        }
        const next = new Date(Date.UTC(y, m - 1, d + 1));
        y = next.getUTCFullYear();
        m = next.getUTCMonth() + 1;
        d = next.getUTCDate();
      }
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
          cancelledAt: IsNull(),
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

    // Kunlar RO'YXATI bo'yicha sanaladi — pul hisobi bilan bir xil manba.
    // Ilgari bu `round((to − from) / kun) + 1` edi va `+1` ikkala chekka
    // ham YARIM TUNDA turishini nazarda tutardi. Chegara kun OXIRIGA
    // (23:59:59.999) qo'yilgach ayirma allaqachon oxirgi kunni qamraydi,
    // ya'ni `+1` ortiqcha: 1–30 sentabr «31 kun» bo'lib ko'rinardi.
    const periodDays = Math.max(
      1,
      this.listUncoveredBusinessDays(from, to, []).length,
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
      /**
       * Asosiy haq BO'LAKLARI — tarif davr o'rtasida o'zgargan yoki davr
       * bir necha oyga cho'zilgan bo'lsa bir nechta. Bitta qator («150 000
       * × 9 kun») bu holatni yashirib qo'yardi: odam qaysi kun qaysi
       * tarifda ekanini ko'rmasdi.
       */
      baseSegments: me?.baseSegments ?? [],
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
        paidInCash: !!a.employeePaymentId,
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
  async preview(
    fromIso: string,
    toIso: string,
    workerId?: string,
    payGroup?: PayGroup,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const { from, to } = this.parsePeriod(fromIso, toIso);
    if (workerId) {
      await this.requireWorker(workerId);
    }
    // Oyna yopish bilan BIR XIL doirani ko'rsatsin — aks holda oldindan
    // ko'rishda boshqa xodimlar chiqib, yopilganda yo'qolardi.
    const groupWorkerIds = await this.workerIdsForPayGroup(companyId, payGroup);
    const [rows, settings, pendingCompletion, groupCounts] = await Promise.all([
      this.computeEmployeePay(
        from,
        to,
        false,
        workerId ? [workerId] : groupWorkerIds,
      ),
      this.getSettings(),
      this.getPendingCompletionStats(to, workerId),
      this.payGroupCounts(companyId),
    ]);
    const total = rows.reduce((s, r) => s + r.earned, 0);
    // Davrda yozilgan jarimalar — YOPISHGA KIRMAYDI, faqat kontekst.
    // Ular hisobdan yuzaga kelgan paytda ayirilgan. Ustun yoki karta
    // qilib qo'yilsa, endigina ajratilgan ikki tushuncha yana
    // aralashib ketardi; shuning uchun ekranda bitta ma'lumot qatori.
    const periodPenalties = await this.periodPenaltyTotals(from, to, workerId);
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
      payGroup: payGroup ?? null,
      payGroupCounts: groupCounts,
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
      periodPenalties,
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
        // Jarima ustuni MANBA bo'yicha ochilishi uchun. Ilgari bitta son
        // qaytardik va ekranda «Jarima −45 000» nimadan iboratligi
        // ko'rinmasdi.
        waiverPenaltyAmount: r.waiverPenaltyAmount.toFixed(2),
        rewashPenaltyAmount: roundMoney(
          r.penaltyAmount - r.waiverPenaltyAmount,
        ).toFixed(2),
        rewashCount: r.rewashCount.toFixed(2),
        earned: r.earned.toFixed(2),
      })),
    };
  }

  /**
   * Davr ichida yozilgan jarimalar (soni va summasi).
   *
   * Yopish ularni USHLAMAYDI — ular yuzaga kelgan paytda hisobdan
   * ayirilgan. Ekranda ko'rsatilishining yagona sababi: davrni
   * yopayotgan odam ilgari jarima ustuniga qarardi va ustun shunchaki
   * yo'qolsa «jarimalar esdan chiqdimi?» degan savol qolardi.
   */
  private async periodPenaltyTotals(
    from: Date,
    to: Date,
    workerId?: string,
  ): Promise<{ count: number; total: string }> {
    const companyId = this.tenantService.requireCompanyId();
    const qb = this.adjustmentRepo
      .createQueryBuilder('a')
      .select('COUNT(*)', 'cnt')
      .addSelect('COALESCE(SUM(a.amount), 0)', 'total')
      .where('a.company_id = :companyId', { companyId })
      .andWhere('a.type = :type', { type: PayrollAdjustmentType.PENALTY })
      .andWhere('a.cancelled_at IS NULL')
      .andWhere('a.recorded_at BETWEEN :from AND :to', { from, to });
    if (workerId) {
      qb.andWhere('a.worker_id = :workerId', { workerId });
    }
    const raw = await qb.getRawOne<{ cnt: string; total: string }>();
    return {
      count: Number(raw?.cnt) || 0,
      total: (Number(raw?.total) || 0).toFixed(2),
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
    payGroup?: PayGroup,
    /**
     * Tizim o'zi yopdi (`auto_close_enabled`). Faqat xarajat izohiga
     * belgi qo'yadi — hisob-kitob bir xil. Belgisiz avtomatik yopish
     * rahbarning qo'lda yopishidan farq qilmay qolardi va nazorat
     * jurnalida «kim yopdi?» degan savol javobsiz qolardi.
     */
    automatic = false,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const { from, to } = this.parsePeriod(fromIso, toIso);
    const scope = workerId ? PayrollScope.WORKER : PayrollScope.PERIOD;
    // Oklad guruhi faqat to'liq oy bo'yicha yopiladi.
    this.assertPayGroupPeriod(payGroup, from, to);

    // Kassa kuni qulfi (`periodLock`) bu yerda ATAYLAB tekshirilmaydi.
    // U «Kunlik yopish» ni himoya qiladi, kunlik yopish esa SALARY ni
    // umuman sanamaydi («kassadan chiqim emas» — reports.service). Ilgari
    // tekshirilardi va kassir har kuni kassani yopadigan korxonada oy
    // oxiri doim qulflangan bo'lib, oyni muhrlash (avtomatik ham) HECH
    // QACHON o'tmasdi.

    let worker: User | null = null;
    if (workerId) {
      worker = await this.requireWorker(workerId);
    } else {
      // Davr yopish: faqat boshqa PERIOD yopishlar bilan kesishishni bloklash.
      // Yakka yopishlar boshqa xodimlarni to'smaydi.
      // Kesishma GURUH ichida tekshiriladi: guruhlar bir-birini to'smaydi,
      // ular alohida jadval bo'yicha yopiladi.
      //
      // Guruhsiz (eski) yopish HAMMASI bilan kesishadi — u paytda hamma
      // xodim bitta hujjatda edi. Shu sababdan `In([payGroup, null])`
      // yaramaydi: SQL da `IN (..., NULL)` NULL qatorni TOPMAYDI
      // (`NULL = NULL` noma'lum), ya'ni eski hujjat qayta yopilib, ish
      // ikki marta to'lanardi.
      const overlapQb = this.payrollRepo
        .createQueryBuilder('p')
        .where('p.company_id = :companyId', { companyId })
        .andWhere('p.status = :status', { status: PayrollStatus.FINALIZED })
        .andWhere('p.scope = :scope', { scope: PayrollScope.PERIOD })
        .andWhere('p.period_from <= :to', { to })
        .andWhere('p.period_to >= :from', { from });
      if (payGroup) {
        overlapQb.andWhere(
          '(p.pay_group IS NULL OR p.pay_group IN (:...groups))',
          { groups: this.collidingPayGroups(payGroup) },
        );
      }
      const overlap = await overlapQb
        .orderBy('p.period_from', 'DESC')
        .getOne();
      if (overlap) {
        const f = this.businessDayKey(overlap.periodFrom);
        const tt = this.businessDayKey(overlap.periodTo);
        throw new BadRequestException(
          `Bu davr allaqachon yopilgan (${f} — ${tt}) bilan kesishadi. Bir davr ikki marta yopilmaydi.`,
        );
      }
    }

    const groupWorkerIds = await this.workerIdsForPayGroup(companyId, payGroup);
    const rows = await this.computeEmployeePay(
      from,
      to,
      false,
      workerId ? [workerId] : groupWorkerIds,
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

    // Sana BIZNES kuni bo'yicha: chegara Toshkent yarim tunida turadi, ya'ni
    // davr boshi UTC da OLDINGI kun (31-avgust 19:00Z = 1-sentabr 00:00).
    // Xom `toISOString()` izohda sanani bir kun orqaga surib yuborardi.
    const periodLabel = `${this.businessDayKey(from)} — ${this.businessDayKey(to)}`;
    const autoSuffix = automatic ? ' · avtomatik' : '';
    const expenseNote =
      scope === PayrollScope.WORKER && worker
        ? `Yakka oylik: ${worker.fullName} (${periodLabel})${autoSuffix}`
        : `Oylik: ${periodLabel}${autoSuffix}`;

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
          payGroup: payGroup ?? null,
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

      return payroll.id;
    });

    return this.getOne(payrollId);
  }

  // Oylik varaqani BEKOR QILISH yo'q (ataylab olib tashlangan): pul
  // allaqachon berilgan bo'ladi va qoldiq jonli, ya'ni bekor qilishdan
  // faqat farq qolardi — uni mukofot yoki jarima aniqroq, izohi bilan
  // yozadi. Eski VOIDED hujjatlar tarixda o'qiladi.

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
        // Mijoz kesishmani GURUH bo'yicha hisoblaydi: oklad yopilgani
        // kunlikni to'smaydi. Maydon bo'lmasa ekranda yolg'on
        // ogohlantirish chiqardi.
        payGroup: p.payGroup ?? null,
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

  /**
   * Davr chegarasi BIZNES MINTAQASIDA (Toshkent) hisoblanadi — hisobotlardagi
   * `resolveDateRange` bilan bitta manbadan (`businessDayEdge`).
   *
   * Ilgari bu yerda oddiy `new Date(fromIso)` turardi. Mijoz mintaqasiz
   * `2026-09-19T23:59:59` satrini yuborar, jarayon esa UTC da ishlagani uchun
   * (`timezone.setup.ts`) chegara Toshkent yarim tuniga emas, ERTALABKI 05:00
   * ga tushardi. Oqibati uch joyda ko'rinardi:
   *  - 1-sentabr 00:00–05:00 dagi ish davrga kirmasdi;
   *  - 20-sentabr 00:00–05:00 dagi ish esa «19 gacha» yopilgan davrga kirardi;
   *  - SALARY chiqimi (`spentAt = to`) moliya hisobotida bir kun KEYINGA
   *    tushardi, izohida esa to'g'ri sana yozilgan bo'lardi.
   * Ekranda ham davr oxiri bir kun oldinga surilib ko'rinardi.
   *
   * Soat qiymati ataylab e'tiborga olinmaydi: bu yerda savol «qaysi KUN»
   * degani, «qaysi lahza» emas.
   */
  /**
   * Xodimning asosiy tarif TARIXI + oxirgi yopilgan davr oxiri.
   *
   * Ikkinchisi ogohlantirish uchun: tanlangan sana yopilgan kunlarga
   * tushsa, o'sha hujjatlar O'ZGARMAYDI (summa muzlagan) — yangi tarif
   * faqat yopilmagan kunlardan amalda bo'ladi.
   */
  async getBaseRateHistory(workerId: string) {
    const companyId = this.tenantService.requireCompanyId();
    await this.requireWorker(workerId);

    const [rows, lastClosed] = await Promise.all([
      this.baseRateRepo.find({
        where: { companyId, workerId },
        relations: ['createdBy'],
        order: { effectiveFrom: 'DESC' },
      }),
      this.payrollRepo.findOne({
        where: {
          companyId,
          status: PayrollStatus.FINALIZED,
          scope: PayrollScope.PERIOD,
        },
        order: { periodTo: 'DESC' },
      }),
    ]);

    return {
      lastClosedPeriodTo: lastClosed
        ? this.businessDayKey(lastClosed.periodTo)
        : null,
      rates: rows.map((r) => ({
        id: r.id,
        wageType: r.wageType,
        baseMonthly: r.baseMonthly,
        dailyRate: r.dailyRate,
        effectiveFrom: String(r.effectiveFrom).slice(0, 10),
        note: r.note,
        createdByName: r.createdBy?.fullName ?? null,
        createdAt: r.createdAt,
      })),
    };
  }

  /** Xodim qaysi to'lov guruhiga tegishli — haq TURI bo'yicha. */
  private payGroupOf(rates: ResolvedRates): PayGroup {
    if (rates.wageType === WageType.MONTHLY) return PayGroup.MONTHLY;
    return rates.wageType === WageType.DAILY
      ? PayGroup.DAILY
      : PayGroup.WORK_ONLY;
  }

  /**
   * Kesishma tekshiruvida qaysi guruhlar bilan to'qnashadi.
   *
   * Eski `work` yopishlari kunlik VA «faqat ish» xodimlarini birga
   * qamragan, shuning uchun ikkala yangi guruh ham ular bilan kesishadi —
   * aks holda o'sha kunlar ikki marta to'lanardi.
   */
  private collidingPayGroups(payGroup: PayGroup): PayGroup[] {
    return payGroup === PayGroup.DAILY || payGroup === PayGroup.WORK_ONLY
      ? [payGroup, PayGroup.WORK]
      : [payGroup];
  }

  /**
   * Guruhdagi xodimlar. Guruh berilmasa `undefined` — hamma (eski
   * xatti-harakat, guruhsiz mijoz uchun).
   */
  private async workerIdsForPayGroup(
    companyId: string,
    payGroup?: PayGroup,
  ): Promise<string[] | undefined> {
    if (!payGroup) return undefined;
    const [users, settings, plans] = await Promise.all([
      this.userRepo.find({ where: { companyId } }),
      this.getSettings(),
      this.planRepo.find({ where: { companyId } }),
    ]);
    const planByWorker = new Map(plans.map((p) => [p.workerId, p]));
    return users
      .filter(
        (u) =>
          this.payGroupOf(
            this.resolveRates(u, settings, planByWorker.get(u.id) ?? null),
          ) === payGroup,
      )
      .map((u) => u.id);
  }

  /**
   * Har guruhda nechta xodim bor. UI tanlovni FAQAT ikkala guruhda ham
   * xodim bo'lganda ko'rsatadi — hamma kunlik ishlaydigan sexda bo'sh
   * tanlov qatori ortiqcha shovqin bo'lardi.
   */
  private async payGroupCounts(companyId: string): Promise<{
    monthly: number;
    daily: number;
    workOnly: number;
  }> {
    const [users, settings, plans] = await Promise.all([
      this.userRepo.find({ where: { companyId } }),
      this.getSettings(),
      this.planRepo.find({ where: { companyId } }),
    ]);
    const planByWorker = new Map(plans.map((p) => [p.workerId, p]));
    const counts = { monthly: 0, daily: 0, workOnly: 0 };
    for (const u of users) {
      if (!u.isActive) continue;
      const group = this.payGroupOf(
        this.resolveRates(u, settings, planByWorker.get(u.id) ?? null),
      );
      if (group === PayGroup.MONTHLY) counts.monthly += 1;
      else if (group === PayGroup.DAILY) counts.daily += 1;
      else counts.workOnly += 1;
    }
    return counts;
  }

  /**
   * Oylik guruh faqat OY chegarasida yopiladi — oklad oy birligida
   * o'lchanadi. Kunlik/«faqat ish» guruhida cheklov yo'q.
   */
  private assertPayGroupPeriod(
    payGroup: PayGroup | undefined,
    from: Date,
    to: Date,
  ): void {
    if (payGroup !== PayGroup.MONTHLY) return;
    if (!isMonthAligned(this.businessDayKey(from), this.businessDayKey(to))) {
      throw new BadRequestException(
        "Oklad guruhi faqat to'liq oy bo'yicha yopiladi: davr oyning 1-kunidan oxirgi kunigacha bo'lsin.",
      );
    }
  }

  private parsePeriod(fromIso: string, toIso: string) {
    const from = businessDayEdge(fromIso, 'start');
    const to = businessDayEdge(toIso, 'end');
    if (!from || !to) {
      throw new BadRequestException("Sana noto'g'ri");
    }
    if (from > to) {
      throw new BadRequestException(
        "Davr boshi oxiridan katta bo'lmasligi kerak",
      );
    }
    return { from, to };
  }

  /**
   * Xodim sahifasi kalendar/jadval: ish qayd etilgan kunlar.
   * Davomat emas — work_log / haydovchi amali / operator ochilishi.
   * Kassir/rahbar: kunlik bo‘lsa kalendar kunlari (ish signali yo‘q).
   */
  async getWorkerActivityDays(
    workerId: string,
    fromIso: string,
    toIso: string,
  ) {
    const worker = await this.requireWorker(workerId);
    const companyId = this.tenantService.requireCompanyId();
    const { from, to } = this.parsePeriod(fromIso, toIso);
    const settings = await this.getSettings();
    const plan = await this.planRepo.findOne({
      where: { companyId, workerId },
    });
    const rates = this.resolveRates(worker, settings, plan);
    const closedByWorker = await this.getFinalizedPeriodsByWorker(companyId);
    const closed = closedByWorker.get(workerId) ?? [];
    const pay = rolePayFor(worker.role);

    type DayAgg = {
      kinds: Set<string>;
      workLogCount: number;
      washCount: number;
      packCount: number;
      onSiteCount: number;
      pickupCount: number;
      deliveryCount: number;
      orderCount: number;
    };
    const byDay = new Map<string, DayAgg>();

    const ensureDay = (key: string): DayAgg => {
      let d = byDay.get(key);
      if (!d) {
        d = {
          kinds: new Set(),
          workLogCount: 0,
          washCount: 0,
          packCount: 0,
          onSiteCount: 0,
          pickupCount: 0,
          deliveryCount: 0,
          orderCount: 0,
        };
        byDay.set(key, d);
      }
      return d;
    };

    const addAt = (
      at: Date | null | undefined,
      kind: string,
      bump?: keyof Omit<DayAgg, 'kinds'>,
    ) => {
      if (!at) return;
      const key = this.businessDayKey(at);
      const startKey = this.businessDayKey(from);
      const endKey = this.businessDayKey(to);
      if (key < startKey || key > endKey) return;
      const d = ensureDay(key);
      d.kinds.add(kind);
      if (bump) d[bump] += 1;
    };

    const mode: 'activity' | 'calendar' = hasWorkRates(worker.role)
      ? 'activity'
      : 'calendar';

    if (mode === 'calendar') {
      // Kunlik kassir/rahbar — davr kalendar kunlari (ish signali yo‘q).
      if (rates.wageType === WageType.DAILY && rates.dailyRate > 0) {
        const startKey = this.businessDayKey(from);
        const endKey = this.businessDayKey(to);
        let [y, m, d] = startKey.split('-').map(Number);
        for (;;) {
          const key = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
          if (key > endKey) break;
          ensureDay(key).kinds.add('calendar');
          const next = new Date(Date.UTC(y, m - 1, d + 1));
          y = next.getUTCFullYear();
          m = next.getUTCMonth() + 1;
          d = next.getUTCDate();
        }
      }
    } else {
      if (pay.unitLabor || pay.dualLabor) {
        const logs = await this.workLogRepo
          .createQueryBuilder('log')
          .where('log.companyId = :companyId', { companyId })
          .andWhere('log.workerId = :workerId', { workerId })
          .andWhere('log.status = :logStatus', {
            logStatus: WorkLogStatus.COUNTED,
          })
          .andWhere('log.completedAt BETWEEN :from AND :to', { from, to })
          .getMany();
        for (const log of logs) {
          const kind =
            log.role === WorkLogRole.PACKAGER
              ? 'pack'
              : log.role === WorkLogRole.ON_SITE_WASHER
                ? 'on_site'
                : 'wash';
          const bump =
            kind === 'pack'
              ? 'packCount'
              : kind === 'on_site'
                ? 'onSiteCount'
                : 'washCount';
          addAt(log.completedAt, kind, bump);
        }
      }

      if (pay.driver) {
        const pickups = await this.orderRepo
          .createQueryBuilder('o')
          .where('o.companyId = :companyId', { companyId })
          .andWhere('o.driverId = :workerId', { workerId })
          .andWhere('o.pickedUpAt BETWEEN :from AND :to', { from, to })
          .andWhere('o.status != :cancelled', {
            cancelled: OrderLifecycleStatus.CANCELLED,
          })
          .select(['o.id', 'o.pickedUpAt'])
          .getMany();
        for (const o of pickups) {
          addAt(o.pickedUpAt, 'pickup', 'pickupCount');
        }

        const deliveries = await this.orderRepo
          .createQueryBuilder('o')
          .where('o.companyId = :companyId', { companyId })
          .andWhere('o.deliveryDriverId = :workerId', { workerId })
          .andWhere('o.deliveredAt BETWEEN :from AND :to', { from, to })
          .andWhere('o.status != :cancelled', {
            cancelled: OrderLifecycleStatus.CANCELLED,
          })
          .select(['o.id', 'o.deliveredAt'])
          .getMany();
        for (const o of deliveries) {
          addAt(o.deliveredAt, 'delivery', 'deliveryCount');
        }
      }

      if (pay.operator) {
        const orders = await this.orderRepo
          .createQueryBuilder('o')
          .where('o.companyId = :companyId', { companyId })
          .andWhere('o.operatorId = :workerId', { workerId })
          .andWhere('o.createdAt BETWEEN :from AND :to', { from, to })
          .andWhere('o.status != :cancelled', {
            cancelled: OrderLifecycleStatus.CANCELLED,
          })
          .select(['o.id', 'o.createdAt'])
          .getMany();
        for (const o of orders) {
          addAt(o.createdAt, 'operator', 'orderCount');
        }
      }
    }

    const days = [...byDay.entries()]
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([date, agg]) => ({
        date,
        kinds: [...agg.kinds].sort(),
        workLogCount: agg.washCount + agg.packCount + agg.onSiteCount,
        washCount: agg.washCount,
        packCount: agg.packCount,
        onSiteCount: agg.onSiteCount,
        pickupCount: agg.pickupCount,
        deliveryCount: agg.deliveryCount,
        orderCount: agg.orderCount,
        closed: this.isBusinessDayCovered(date, closed),
      }));

    return {
      workerId,
      workerName: worker.fullName,
      role: worker.role,
      from: this.businessDayKey(from),
      to: this.businessDayKey(to),
      mode,
      wageType: rates.wageType,
      dailyRate: rates.dailyRate.toFixed(2),
      dayCount: days.length,
      openDayCount: days.filter((d) => !d.closed).length,
      days,
    };
  }
}

/** `YYYY-MM-DD` ning OLDINGI oyining 1-kuni. */
function previousMonthStartKey(dayKey: string): string {
  const [y, m] = dayKey.split('-').map(Number);
  const year = m === 1 ? y! - 1 : y!;
  const month = m === 1 ? 12 : m! - 1;
  return `${year}-${String(month).padStart(2, '0')}-01`;
}
