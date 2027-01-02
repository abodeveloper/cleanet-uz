import { reclaimCashback } from '../bonus/cashback-reclaim';
import { ConfigService } from '@nestjs/config';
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
  EntityManager,
  In,
  IsNull,
  LessThan,
  Not,
  Repository,
} from 'typeorm';
import {
  OrderLifecycleStatus,
  PaymentMethod,
  PaymentStatus,
  PaymentType,
  OrderActivityType,
  ServiceUnitType,
  UserRole,
  LedgerRefType,
  LedgerEntryType,
  FinancialAuditAction,
  FinancialAuditEntityType,
  OrderFulfillmentMode,
  OrderLogisticsMode,
  OrderIntakeReason,
  DomainAuditAction,
  DomainAuditEntityType,
  WaiverType,
} from '../../common/enums';
import {
  DIGITAL_HANDOVER_PENALTY_TYPE,
  disputeChargesEmployee,
  HandoverDisputeReason,
  isDigitalPaymentMethod,
} from '../../common/settings/handover-dispute';
import { TenantContext } from '../../common/context/tenant.context';
import { TenantService } from '../../common/services/tenant.service';
import { CompanyPermissionsService } from '../../common/services/company-permissions.service';
import { OrderActivityLogService } from '../../common/services/order-activity-log.service';
import { AuthUser } from '../../common/interfaces/auth.interface';
import { User } from '../../entities/user.entity';
import { CASH_RECEIVER_MESSAGE, isCashReceiver } from '../ledger/money-place-rules';
import { COMPANY_ACTIONS } from '../../common/permissions/action-permissions';
import { liveOrderItems } from '../../common/utils/order-items.util';
import { assertTenderLineReceipt } from '../../common/utils/tender-receipt.util';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { Order } from '../../entities/order.entity';
import { OrderActivityLog } from '../../entities/order-activity-log.entity';
import { OrderItem } from '../../entities/order-item.entity';
import { Payment } from '../../entities/payment.entity';
import {
  PayrollAdjustment,
  PayrollAdjustmentType,
} from '../../entities/payroll-adjustment.entity';
import {
  CollectAdvanceDto,
  CollectPaymentDto,
  CompleteOrderDto,
  CreatePaymentDto,
  RefundPaymentDto,
  RepayDebtDto,
  ResolveDigitalHandoverDto,
  TenderLineDto,
} from './dto/payment.dto';
import { PayrollService } from '../payroll/payroll.service';
import { LedgerService } from '../ledger/ledger.service';
import { FinancialAuditService } from '../../common/services/financial-audit.service';
import { DomainAuditService } from '../../common/services/domain-audit.service';
import { WaiverRequest } from '../../entities/waiver-request.entity';
import { StaffLiability } from '../../entities/staff-liability.entity';
import { WaiverRequestsService } from './waiver-requests.service';
import { CashHandoverService } from './cash-handover.service';
import type { CashHandoverShort } from '../../entities/cash-handover-short.entity';
import { CompanyOnlinePayService } from '../rahmat/company-online-pay.service';
import {
  isOnlineProvider,
  ONLINE_PAY_PROVIDERS,
  ONLINE_PROVIDER_METHOD,
  ONLINE_PROVIDER_NAME,
  type OnlinePayProvider,
} from '../../common/payments/online-provider';
import {
  encodeClickTransParam,
  nextClickPrepareId,
} from '../click/click.util';
import {
  fetchClickPaymentStatusByMerchantTransId,
  isClickMerchantFailed,
  isClickMerchantPaid,
} from '../click/click-merchant.client';
import { OrderClickCheckoutDto } from '../click/dto/company-click.dto';

/** Naqd olingach qoldiqqa moslangan Click havolasi (`to: null` — yopildi). */
export type ClickLinkFit = {
  paymentId: string;
  from: string;
  to: string | null;
};

/**
 * Prepare kelgan, lekin Complete kelmagan Click shuncha kundan keyin
 * «hal qilinmagan» deb sanaladi (nazorat uchun). Havolaning O'ZIGA muddat
 * YO'Q — u buyurtma hayoti bilan yashaydi (`expireStaleClickPayments`).
 */
export const CLICK_PREPARE_STUCK_DAYS = 7;

/** Rahmat to'lovini nega qabul qilmadik (pul mijozga qaytadi). */
export type RahmatRefusal = 'not_found' | 'already_paid' | 'closed' | 'amount';

@Injectable()
export class PaymentsService {
  constructor(
    @InjectRepository(Payment)
    private readonly paymentRepo: Repository<Payment>,
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(Customer)
    private readonly customerRepo: Repository<Customer>,
    @InjectRepository(OrderItem)
    private readonly itemRepo: Repository<OrderItem>,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    private readonly tenantService: TenantService,
    private readonly dataSource: DataSource,
    private readonly activityLogService: OrderActivityLogService,
    private readonly payrollService: PayrollService,
    private readonly ledgerService: LedgerService,
    private readonly audit: FinancialAuditService,
    private readonly domainAudit: DomainAuditService,
    private readonly waiverRequests: WaiverRequestsService,
    private readonly companyPermissions: CompanyPermissionsService,
    private readonly onlinePay: CompanyOnlinePayService,
    private readonly config: ConfigService,
    private readonly cashHandover: CashHandoverService,
  ) {}

  /**
   * To'lovni buxgalteriya defteriga yozadi (COMPLETED bo'lsa: pul hisobiga
   * debit, daromadga credit). PENDING/boshqa holatlarda no-op. Chaqiruvchining
   * tranzaksiya `manager`i ichida — pul o'zgarishi bilan atomar.
   */
  /**
   * Buyurtma qatorini tranzaksiya davomida qulflaydi (FOR NO KEY UPDATE).
   * `paidAmount` ni o'zgartiradigan har bir tranzaksiyada — uni O'QISHDAN OLDIN —
   * chaqiriladi, shunda ikki bir vaqtli to'lov/refund bir-birini yo'qotmaydi
   * (lost update). Relatsiyasiz (join yo'q) — pessimistik qulf xavfsiz.
   */
  private async lockOrderRow(
    manager: DataSource['manager'],
    orderId: string,
    companyId: string,
  ): Promise<void> {
    await manager.findOne(Order, {
      where: { id: orderId, companyId },
      lock: { mode: 'for_no_key_update' },
      select: { id: true },
    });
  }

  private async postPaymentToLedger(
    manager: DataSource['manager'],
    payment: Payment,
    userId?: string | null,
    occurredAt?: Date,
  ): Promise<void> {
    const posting = LedgerService.deriveFromPayment(payment);
    await this.ledgerService.postSource(
      manager,
      posting && occurredAt ? { ...posting, occurredAt } : posting,
      { createdById: userId ?? payment.confirmedById ?? payment.recordedById },
    );
  }

  /**
   * To'lovning defter yozuvini joriy holatiga moslaydi (teskari + qayta).
   * Refund/tuzatishda: REFUNDED bo'lsa derive null → yozuv olib tashlanadi;
   * summa kamaytirilsa → kamaytirilgan summa qayta yoziladi.
   */
  private async syncPaymentLedger(
    manager: DataSource['manager'],
    payment: Payment,
    userId?: string | null,
  ): Promise<void> {
    await this.ledgerService.reverseByRef(
      manager,
      LedgerRefType.PAYMENT,
      payment.id,
      {
        createdById: userId,
        note: 'Qaytarish (refund)',
        entryType: LedgerEntryType.REFUND,
      },
    );
    // Teskari yozuv ham, qayta yozuv ham BUGUNGA: pul aynan bugun qaytariladi.
    // Qayta yozuv to'lovning eski sanasiga tushsa, o'sha (ehtimol yopilgan)
    // kun hisobiga orqadan pul qo'shilar, bugun esa to'liq summa chiqib
    // ketgandek ko'rinardi — kunlar zanjiri siljirdi.
    await this.postPaymentToLedger(manager, payment, userId, new Date());
  }

  findAll() {
    const companyId = this.tenantService.requireCompanyId();
    return this.paymentRepo.find({
      where: { companyId },
      relations: ['order', 'collectedBy', 'confirmedBy'],
      order: { createdAt: 'DESC' },
    });
  }

  /** Mijozning qarz to'lovlari tarixi (barcha buyurtmalari bo'yicha). */
  findDebtPayments(customerId: string) {
    const companyId = this.tenantService.requireCompanyId();
    return this.paymentRepo
      .createQueryBuilder('payment')
      .innerJoin('payment.order', 'order')
      .leftJoinAndSelect('payment.confirmedBy', 'confirmedBy')
      .where('payment.companyId = :companyId', { companyId })
      .andWhere('payment.type = :type', { type: PaymentType.DEBT_REPAYMENT })
      .andWhere('order.customer_id = :customerId', { customerId })
      .orderBy('payment.createdAt', 'DESC')
      .getMany();
  }

  /** Mijozning BARCHA to'lovlari (buyurtma to'lovlari + qarz to'lovlari). */
  async findCustomerPayments(customerId: string) {
    const companyId = this.tenantService.requireCompanyId();
    const payments = await this.paymentRepo
      .createQueryBuilder('payment')
      .leftJoinAndSelect('payment.order', 'order')
      .leftJoinAndSelect('payment.collectedBy', 'collectedBy')
      .leftJoinAndSelect('payment.confirmedBy', 'confirmedBy')
      .where('payment.companyId = :companyId', { companyId })
      .andWhere('order.customer_id = :customerId', { customerId })
      .orderBy('payment.createdAt', 'DESC')
      .getMany();

    return payments.map((p) => ({
      id: p.id,
      amount: p.amount,
      paymentMethod: p.paymentMethod,
      status: p.status,
      type: p.type,
      createdAt: p.createdAt,
      orderId: p.orderId,
      orderNumber: p.order?.orderNumber ?? null,
      collectedByName: p.collectedBy?.fullName ?? null,
      confirmedByName: p.confirmedBy?.fullName ?? null,
    }));
  }

  /**
   * Eski yozuvlar: haydovchi yig'gan PENDING to'lov paidAmount ga kirmagan —
   * mijoz qarzdorlar ro'yxatida noto'g'ri chiqadi. paidAmount ni sinxronlab,
   * qarz balansini qayta hisoblaydi. Idempotent (yangi oqimda no-op).
   */
  async syncLegacyPendingCredits(): Promise<{
    fixedOrders: number;
    fixedCustomers: number;
  }> {
    const companyId = this.tenantService.requireCompanyId();

    return this.dataSource.transaction(async (manager) => {
      // Onlayn Click xato krediti bo‘lishi mumkin bo‘lgan buyurtmalar ham
      // (PENDING yoki REJECTED external) — faqat qo‘lda PENDING emas.
      const candidates = await manager
        .createQueryBuilder(Payment, 'p')
        .select('DISTINCT p.order_id', 'orderId')
        .where('p.company_id = :companyId', { companyId })
        .andWhere(
          new Brackets((qb) => {
            qb.where('p.status = :pending', {
              pending: PaymentStatus.PENDING,
            }).orWhere(
              '(p.external_provider IS NOT NULL AND p.status IN (:...st))',
              {
                st: [PaymentStatus.REJECTED, PaymentStatus.PENDING],
              },
            );
          }),
        )
        .getRawMany<{ orderId: string }>();

      const touchedCustomers = new Set<string>();
      let fixedOrders = 0;

      for (const { orderId } of candidates) {
        const order = await manager.findOne(Order, {
          where: { id: orderId, companyId },
        });
        if (!order) continue;
        const changed = await this.resyncOrderPaidAmount(manager, order);
        if (!changed) continue;
        touchedCustomers.add(order.customerId);
        fixedOrders += 1;
      }

      for (const customerId of touchedCustomers) {
        await this.recomputeCustomerDebt(manager, customerId);
      }

      return {
        fixedOrders,
        fixedCustomers: touchedCustomers.size,
      };
    });
  }

  findPendingHandovers() {
    // Eski data: PENDING → paidAmount sinxroni (bir marta / idempotent)
    // syncLegacyPendingCredits async — await qilingan findPendingHandovers da
    return this.findPendingHandoversInternal();
  }

  private async findPendingHandoversInternal() {
    await this.syncLegacyPendingCredits();

    const companyId = this.tenantService.requireCompanyId();
    // Onlayn Click (external_provider) — webhook kutadi, kassa handover emas.
    const rows = await this.paymentRepo.find({
      where: {
        companyId,
        status: PaymentStatus.PENDING,
        externalProvider: IsNull(),
      },
      // `place` — kartaga o'tkazmada mijoz qaysi kartaga o'tkazgani: kassir
      // aynan o'sha kartani tekshiradi.
      relations: ['order', 'order.customer', 'collectedBy', 'place'],
      order: { createdAt: 'ASC' },
    });
    return this.cashHandover.withShorts(rows);
  }

  /**
   * Xodimning o'zi yig'ib, hali kassaga topshirmagan / tasdiqlanmagan to'lovlari
   * (haydovchi, joyida yuvuvchi, sex stoli — kim yig'gan bo'lsa).
   */
  async findMyPendingHandovers(user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const rows = await this.paymentRepo.find({
      where: {
        companyId,
        collectedById: user.userId,
        status: PaymentStatus.PENDING,
        externalProvider: IsNull(),
      },
      // `place` — kartaga o'tkazmada mijoz qaysi kartaga o'tkazgani: kassir
      // aynan o'sha kartani tekshiradi.
      relations: ['order', 'order.customer', 'collectedBy', 'place'],
      order: { createdAt: 'ASC' },
    });
    return this.cashHandover.withShorts(rows);
  }

  /**
   * Kassirning to'g'ridan-to'g'ri to'lov yozuvi. Qoida boshqa to'lov yo'llari
   * bilan bir xil: qoldiqdan oshmaydi, ochiq Click havolasi moslanadi va mijoz
   * qarzi yangilanadi. Ilgari 500 000 lik buyurtmaga 900 000 o'tar, qarz esa
   * o'sha-o'sha qolardi.
   */
  async create(dto: CreatePaymentDto, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    return this.dataSource.transaction(async (manager) => {
      await this.lockOrderRow(manager, dto.orderId, companyId);
      const order = await manager.findOne(Order, {
        where: { id: dto.orderId, companyId },
        relations: ['items', 'items.service'],
      });
      if (!order) {
        throw new NotFoundException('Buyurtma topilmadi');
      }
      if (order.status === OrderLifecycleStatus.CANCELLED) {
        throw new BadRequestException(
          'Bekor qilingan buyurtmaga to‘lov yozib bo‘lmaydi',
        );
      }
      // Narx hali noma'lum (o'lchanmagan) — avans erkin, `assertAdvanceWithinTotal` kabi.
      if (this.isOrderPricingFinalized(order)) {
        const remaining = this.waiverRequests.orderRemainingBalance(
          order,
          await this.waiverRequests.sumPendingForOrder(manager, order.id),
        );
        if (dto.amount > remaining + 0.01) {
          throw new BadRequestException(
            `To'lov summasi qoldiqdan (${remaining.toFixed(2)}) oshmasligi kerak`,
          );
        }
      }

      const saved = await manager.save(
        manager.create(Payment, {
          companyId,
          orderId: order.id,
          amount: dto.amount.toFixed(2),
          paymentMethod: dto.paymentMethod,
          status: PaymentStatus.COMPLETED,
          // Kim qabul qilgani yozilmasa naqd hech kimning kassasiga
          // bog'lanmay, umumiy «Asosiy kassa»ga tushib qolardi.
          recordedById: user.userId,
          confirmedById: user.userId,
          confirmedAt: new Date(),
        }),
      );
      await this.postPaymentToLedger(manager, saved, user.userId);

      order.paidAmount = (Number(order.paidAmount) + dto.amount).toFixed(2);
      await manager.save(order);
      await this.fitClickLinksToBalance(manager, order, user);
      await this.recomputeCustomerDebt(manager, order.customerId);
      return saved;
    });
  }

  async collectFromCustomer(
    orderId: string,
    dto: CollectPaymentDto,
    user: AuthUser,
    opts: {
      /**
       * Topshirish tekshiruvidan o'tdi (`OrderDeliveryService.collectOnDelivery`):
       * tranzaksiya ichida chaqiriladi, skaner isbotini o'chiradi. Yo'q bo'lsa
       * yo'ldagi buyurtma to'lov orqali yopilmaydi — skaner chetlab o'tilardi.
       */
      onHandedOver?: (manager: EntityManager) => Promise<void>;
      /** Joyida yuvishni yakunlash bilan BITTA tranzaksiya (`completeOnSite`). */
      manager?: EntityManager;
    } = {},
  ) {
    if (
      user.role !== UserRole.DRIVER &&
      user.role !== UserRole.ON_SITE_WASHER
    ) {
      throw new ForbiddenException(
        "Faqat haydovchi yoki joyida yuvuvchi mijozdan to'lov qabul qilishi mumkin",
      );
    }

    const companyId = this.tenantService.requireCompanyId();

    const collect = async (manager: EntityManager) => {
      await this.lockOrderRow(manager, orderId, companyId);
      const order = await manager.findOne(Order, {
        where: { id: orderId, companyId },
        relations: ['customer'],
      });
      if (!order) {
        throw new NotFoundException('Buyurtma topilmadi');
      }

      const isOnSite =
        order.fulfillmentMode === OrderFulfillmentMode.ON_SITE;
      if (isOnSite && user.role !== UserRole.ON_SITE_WASHER) {
        throw new ForbiddenException(
          'Joyida yuvish to‘lovini faqat joyida yuvuvchi qabul qiladi',
        );
      }
      if (!isOnSite && user.role !== UserRole.DRIVER) {
        throw new ForbiddenException(
          "Faqat haydovchi mijozdan to'lov qabul qilishi mumkin",
        );
      }

      if (
        order.status !== OrderLifecycleStatus.OUT_FOR_DELIVERY &&
        order.status !== OrderLifecycleStatus.COMPLETED
      ) {
        throw new BadRequestException(
          "To'lovni faqat yetkazilgan yoki joyida yakunlangan buyurtma uchun qabul qilish mumkin",
        );
      }

      if (!isOnSite) {
        if (order.deliveryDriverId && order.deliveryDriverId !== user.userId) {
          throw new ForbiddenException(
            'Bu yetkazish vazifasi sizga tayinlanmagan',
          );
        }
        if (order.status === OrderLifecycleStatus.OUT_FOR_DELIVERY) {
          if (!opts.onHandedOver) {
            throw new BadRequestException('Avval yetkazishni yakunlang');
          }
          await opts.onHandedOver(manager);
        }
      }

      // Complete any remaining OUT_FOR_DELIVERY items within the same transaction
      await manager.update(
        OrderItem,
        {
          orderId: order.id,
          companyId,
          itemStatus: OrderLifecycleStatus.OUT_FOR_DELIVERY,
        },
        { itemStatus: OrderLifecycleStatus.COMPLETED },
      );

      const items = await manager.find(OrderItem, {
        where: { orderId: order.id, companyId },
      });
      // Bekor/yo'qolgan buyum yetkazilmagan deb hisoblanmasin — aks holda
      // bitta terminal qator to'lov bilan yopishni to'sib qo'yardi.
      const allDelivered = liveOrderItems(items).every(
        (item) => item.itemStatus === OrderLifecycleStatus.COMPLETED,
      );
      if (!allDelivered) {
        throw new BadRequestException(
          isOnSite
            ? 'Avval joyida ishni yakunlang'
            : 'Avval yetkazishni yakunlang',
        );
      }

      // Yetkazish haydovchisi — hisobotlar delivery_driver_id bo‘yicha.
      if (!isOnSite && !order.deliveryDriverId) {
        order.deliveryDriverId = user.userId;
      }

      // Yetkazish vaqti majburiy — hisobot/payroll `delivered_at` bo‘yicha hisoblaydi.
      // To‘lov bilan yopish oqimida avval bu maydon yozilmasdan qolardi.
      const now = new Date();
      if (order.status !== OrderLifecycleStatus.COMPLETED) {
        order.status = OrderLifecycleStatus.COMPLETED;
        order.completedAt = now;
      }
      const firstDelivery = !order.deliveredAt;
      order.deliveredAt ??= now;
      order.completedAt ??= order.deliveredAt;
      if (firstDelivery && !isOnSite) {
        await this.payrollService.freezeOrderDeliveryPercent(order);
      }
      await manager.save(order);

      // Avans PENDING — haydovchi↔kassa; mijoz yakunlashini to'smaydi.
      await this.assertNoPendingOrderSettlement(
        manager,
        order.id,
        companyId,
      );

      await this.assertManualClickAllowed(companyId, dto.lines);
      const paid = this.assertValidTenderLines(dto.lines);
      const pendingWaivers = await this.waiverRequests.sumPendingForOrder(
        manager,
        order.id,
      );
      const remaining = this.waiverRequests.orderRemainingBalance(
        order,
        pendingWaivers,
      );
      if (paid > remaining + 0.01) {
        throw new BadRequestException(
          `To'lov summasi qoldiq qarzdan (${remaining.toFixed(2)}) oshmasligi kerak`,
        );
      }

      const waive = dto.waiveAmount ?? 0;
      if (paid + waive > remaining + 0.01) {
        throw new BadRequestException(
          `To'lov va kechish summasi qoldiqdan (${remaining.toFixed(2)}) oshmasligi kerak`,
        );
      }
      // Mijoz shu payt Click orqali to'layotgan bo'lsa (Prepare) — o'sha pul
      // ham kelyapti: naqd u bilan birga qoldiqdan oshmasin (ortiqcha to'lov).
      await this.assertPreparedClickFits(
        manager,
        order.id,
        companyId,
        remaining - paid - waive,
      );

      if (waive > 0) {
        const company = await this.getCompanySettings(manager, companyId);
        await this.waiverRequests.processWaiver(
          manager,
          order,
          company,
          waive,
          dto.waiveReason,
          remaining - paid,
          user,
          dto.waiveType,
        );
      }

      if (paid <= 0) {
        // Qarzga qoldirish — ochiq Click havolasi qolsa mijoz keyin to‘lab,
        // qarz bilan «ikki yo‘l» chiqardi. Prepare yo‘q PENDING ni yopamiz.
        await this.cancelUnpreparedOnlineOrderClicks(
          manager,
          order.id,
          companyId,
          user,
          'debt',
        );
        await this.closeAndRecordDebt(manager, order, user, dto.debtDueAt);
        return manager.findOne(Order, {
          where: { id: orderId },
          relations: ['customer', 'payments', 'payments.collectedBy'],
        });
      }

      // Haydovchi yig'gan BARCHA to'lovlar (naqd/qo‘lda click) kassa tasdig'ini
      // kutadi — bu haydovchi majburiyati. Mijoz tomoni esa darhol yopiladi:
      // paidAmount oshadi, faqat haqiqiy qoldiq mijoz qarzi bo'ladi.
      const payments = await this.createTenderPayments(manager, {
        order,
        lines: dto.lines,
        status: PaymentStatus.PENDING,
        collectedById: user.userId,
        recordedById: user.userId,
      });

      // Bitta yig'ish = bitta bildirishnoma (aralash bo'lsa ham). Tafsilot metada.
      await this.activityLogService.log(
        {
        orderId: order.id,
        activityType: isOnSite
          ? OrderActivityType.PAYMENT_COLLECTED_BY_ON_SITE_WASHER
          : OrderActivityType.PAYMENT_COLLECTED_BY_DRIVER,
        performedById: user.userId,
        performedByRole: user.role,
        metadata: {
          amount: paid.toFixed(2),
          pendingHandover: true,
          tender: this.tenderMeta(dto.lines),
          paymentIds: payments.map((p) => p.id),
          collectedById: user.userId,
          collectedByRole: user.role,
          fulfillmentMode: isOnSite
            ? OrderFulfillmentMode.ON_SITE
            : OrderFulfillmentMode.WORKSHOP,
        },
      },
        manager,
      );

      // Mijoz qarzi: yig'ilgan summa darhol hisobdan tushadi (PENDING = haydovchi
      // ↔ kassa, mijozga aloqasi yo'q). Buyurtma yopiladi, qoldiq bo'lsa qarz.
      order.paidAmount = (Number(order.paidAmount) + paid).toFixed(2);
      // Buyurtma yopiladi — ochilmagan Click havolasi ham (qolgan qarz bo'lsa
      // mijoz keyin botdan yangi havola oladi; ikki yo'l bo'lmasin).
      await this.cancelUnpreparedOnlineOrderClicks(
        manager,
        order.id,
        companyId,
        user,
        'closed',
      );
      await this.closeAndRecordDebt(manager, order, user, dto.debtDueAt);

      return manager.findOne(Order, {
        where: { id: orderId },
        relations: ['customer', 'payments', 'payments.collectedBy'],
      });
    };
    return opts.manager
      ? collect(opts.manager)
      : this.dataSource.transaction(collect);
  }

  /**
   * Olib kelish paytida mijozdan avans qabul qilish.
   * Haydovchi — yo‘lda; sex stoli — mijoz o‘zi olib kelganda (`intake_confirm`).
   * Buyurtma YOPILMAYDI; paidAmount darhol oshadi; kassa tasdig‘i PENDING.
   */
  async collectAdvance(
    orderId: string,
    dto: CollectAdvanceDto,
    user: AuthUser,
  ) {
    const companyId = this.tenantService.requireCompanyId();

    return this.dataSource.transaction(async (manager) => {
      await this.lockOrderRow(manager, orderId, companyId);
      const order = await manager.findOne(Order, {
        where: { id: orderId, companyId },
        relations: ['customer', 'items', 'items.service'],
      });
      if (!order) {
        throw new NotFoundException('Buyurtma topilmadi');
      }

      const channel = await this.assertAdvanceCollectionWindow(
        order,
        user,
        companyId,
      );

      if (!order.items.length) {
        throw new BadRequestException('Avval mijoz buyumlarini kiriting');
      }
      if (channel === 'driver' && order.pickupInVanAt) {
        throw new BadRequestException(
          'Buyumlar mashinada — avans uchun avval mashinadan qaytaring',
        );
      }

      // Yangi avans: har qanday PENDING (avans yoki yakuniy) bo'lsa — yo'q.
      // Onlayn Click PENDING (external_provider) bu yerda hisoblanmaydi.
      const pendingExists = await manager.exists(Payment, {
        where: {
          orderId: order.id,
          companyId,
          status: PaymentStatus.PENDING,
          externalProvider: IsNull(),
        },
      });
      if (pendingExists) {
        throw new BadRequestException(
          "Bu buyurtma uchun kutilayotgan to'lov allaqachon mavjud",
        );
      }

      const tenderLines =
        dto.lines && dto.lines.length > 0
          ? dto.lines
          : [
              {
                paymentMethod: dto.paymentMethod!,
                amount: dto.amount!,
                receiptUrl: dto.receiptUrl,
              },
            ];

      const paid = this.assertValidTenderLines(tenderLines);
      if (!(paid > 0.01)) {
        throw new BadRequestException("Avans summasi musbat bo'lishi kerak");
      }
      this.assertAdvanceWithinTotal(order, paid);
      await this.assertManualClickAllowed(companyId, tenderLines);

      const payments = await this.createTenderPayments(manager, {
        order,
        lines: tenderLines,
        status: PaymentStatus.PENDING,
        type: PaymentType.ADVANCE,
        collectedById: user.userId,
        recordedById: user.userId,
      });

      order.paidAmount = (Number(order.paidAmount) + paid).toFixed(2);
      await manager.save(order);
      const clickLinkFits = await this.fitClickLinksToBalance(
        manager,
        order,
        user,
      );

      await this.activityLogService.log(
        {
          orderId: order.id,
          activityType: OrderActivityType.PAYMENT_COLLECTED_BY_DRIVER,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: {
            amount: paid.toFixed(2),
            paymentMethod:
              tenderLines.length === 1
                ? tenderLines[0].paymentMethod
                : tenderLines.map((l) => l.paymentMethod).join('+'),
            tender: tenderLines.map((l) => ({
              method: l.paymentMethod,
              amount: l.amount.toFixed(2),
            })),
            advance: true,
            pendingHandover: true,
            receiptUrl:
              tenderLines.find((l) => l.receiptUrl)?.receiptUrl ?? null,
            paymentId: payments[0]?.id,
            paymentIds: payments.map((p) => p.id),
            channel,
          },
        },
        manager,
      );

      const result = await manager.findOne(Order, {
        where: { id: orderId },
        relations: ['customer', 'payments', 'payments.collectedBy'],
      });
      return Object.assign(result ?? {}, { clickLinkFits });
    });
  }

  /**
   * Avans oynasi: haydovchi (tayinlangan olib kelish) yoki sex stoli
   * (mijoz o‘zi + intake_confirm).
   */
  private async assertAdvanceCollectionWindow(
    order: Order,
    user: AuthUser,
    companyId: string,
  ): Promise<'driver' | 'counter'> {
    if (user.role === UserRole.DRIVER) {
      if (order.driverId !== user.userId) {
        throw new ForbiddenException('Bu buyurtma sizga tayinlanmagan');
      }
      const ALLOWED = new Set<OrderLifecycleStatus>([
        OrderLifecycleStatus.IN_TRANSIT,
        OrderLifecycleStatus.QUEUED,
      ]);
      if (!ALLOWED.has(order.status)) {
        throw new BadRequestException(
          'Avansni faqat olib kelish paytida qabul qilish mumkin',
        );
      }
      return 'driver';
    }

    const canIntake = await this.companyPermissions.can(
      companyId,
      user.userId,
      user.role,
      COMPANY_ACTIONS.INTAKE_CONFIRM,
    );
    if (!canIntake) {
      throw new ForbiddenException('Avans qabul qilishga ruxsat yo‘q');
    }
    if (order.fulfillmentMode !== OrderFulfillmentMode.WORKSHOP) {
      throw new BadRequestException('Bu amal faqat olib ketib yuviladigan buyurtmalar uchun');
    }
    if (order.pickupMode !== OrderLogisticsMode.CUSTOMER) {
      throw new BadRequestException(
        'Avansni tsexda faqat mijoz o‘zi olib kelganda qabul qilish mumkin',
      );
    }
    const isPending = order.status === OrderLifecycleStatus.PENDING;
    const isPendingIntake =
      order.status === OrderLifecycleStatus.PENDING_INTAKE &&
      order.intakeReason === OrderIntakeReason.PICKUP;
    if (!isPending && !isPendingIntake) {
      throw new BadRequestException(
        'Avansni faqat mijoz kutilayotganda yoki tsexga qabuldan oldin olish mumkin',
      );
    }
    return 'counter';
  }

  /**
   * Mijoz o‘zi olib ketadi: sex stoli to‘lov + berib yuborish + yopish.
   * Haydovchi `collectFromCustomer` ga o‘xshash — to‘lov PENDING (kassa).
   */
  async collectAtCounter(
    orderId: string,
    dto: CollectPaymentDto,
    user: AuthUser,
    /** Skaner isboti shu tranzaksiyada o'chadi (`OrderDeliveryService.collectAtCounter`). */
    onHandedOver: (manager: EntityManager) => Promise<void>,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const canDispatch = await this.companyPermissions.can(
      companyId,
      user.userId,
      user.role,
      COMPANY_ACTIONS.WAREHOUSE_DISPATCH,
    );
    if (!canDispatch) {
      throw new ForbiddenException(
        'Mijozga berib yuborishga ruxsat yo‘q',
      );
    }

    return this.dataSource.transaction(async (manager) => {
      await this.lockOrderRow(manager, orderId, companyId);
      const order = await manager.findOne(Order, {
        where: { id: orderId, companyId },
        relations: ['customer', 'items'],
      });
      if (!order) {
        throw new NotFoundException('Buyurtma topilmadi');
      }

      if (order.fulfillmentMode !== OrderFulfillmentMode.WORKSHOP) {
        throw new BadRequestException('Bu amal faqat olib ketib yuviladigan buyurtmalar uchun');
      }
      if (order.deliveryMode !== OrderLogisticsMode.CUSTOMER) {
        throw new BadRequestException(
          'Bu amal faqat «mijoz o‘zi olib ketadi» buyurtmalar uchun',
        );
      }
      const canCollect =
        order.status === OrderLifecycleStatus.PACKAGED ||
        order.status === OrderLifecycleStatus.READY_FOR_DELIVERY;
      if (!canCollect) {
        throw new BadRequestException(
          'Buyurtma hali mijozga topshirishga tayyor emas',
        );
      }
      await onHandedOver(manager);

      const now = new Date();
      if (!order.workshopReleasedAt) {
        order.workshopDispatchStaffAt =
          order.workshopDispatchStaffAt ?? now;
        order.workshopDispatchStaffById =
          order.workshopDispatchStaffById ?? user.userId;
        order.workshopReleasedAt = now;
        order.workshopReleasedById = user.userId;
        await manager.save(order);

        await this.activityLogService.log(
          {
            orderId,
            activityType: OrderActivityType.DISPATCH_CONFIRMED,
            performedById: user.userId,
            performedByRole: user.role,
            metadata: {
              dual: false,
              deliveryMode: OrderLogisticsMode.CUSTOMER,
              withCollect: true,
              itemCount: order.items?.length ?? null,
              staffById: order.workshopDispatchStaffById,
              completedBy: 'staff',
            },
          },
          manager,
        );
      }

      await manager
        .createQueryBuilder()
        .update(OrderItem)
        .set({ itemStatus: OrderLifecycleStatus.COMPLETED })
        .where('order_id = :orderId', { orderId: order.id })
        .andWhere('company_id = :companyId', { companyId })
        .andWhere('item_status IN (:...statuses)', {
          statuses: [
            OrderLifecycleStatus.PACKAGED,
            OrderLifecycleStatus.READY_FOR_DELIVERY,
          ],
        })
        .execute();

      // Avans PENDING mijozga berishni to'smasin (haydovchi↔kassa alohida).
      await this.assertNoPendingOrderSettlement(
        manager,
        order.id,
        companyId,
      );

      await this.assertManualClickAllowed(companyId, dto.lines);
      const paid = this.assertValidTenderLines(dto.lines);
      const pendingWaivers = await this.waiverRequests.sumPendingForOrder(
        manager,
        order.id,
      );
      const remaining = this.waiverRequests.orderRemainingBalance(
        order,
        pendingWaivers,
      );
      if (paid > remaining + 0.01) {
        throw new BadRequestException(
          `To'lov summasi qoldiq qarzdan (${remaining.toFixed(2)}) oshmasligi kerak`,
        );
      }

      const waive = dto.waiveAmount ?? 0;
      if (paid + waive > remaining + 0.01) {
        throw new BadRequestException(
          `To'lov va kechish summasi qoldiqdan (${remaining.toFixed(2)}) oshmasligi kerak`,
        );
      }
      // Mijoz shu payt Click orqali to'layotgan bo'lsa (Prepare) — o'sha pul
      // ham kelyapti: naqd u bilan birga qoldiqdan oshmasin (ortiqcha to'lov).
      await this.assertPreparedClickFits(
        manager,
        order.id,
        companyId,
        remaining - paid - waive,
      );

      if (waive > 0) {
        const company = await this.getCompanySettings(manager, companyId);
        await this.waiverRequests.processWaiver(
          manager,
          order,
          company,
          waive,
          dto.waiveReason,
          remaining - paid,
          user,
          dto.waiveType,
        );
      }

      await this.activityLogService.log(
        {
          orderId,
          activityType: OrderActivityType.CUSTOMER_COLLECTED,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: {
            itemCount: order.items?.length ?? null,
            totalAmount: order.totalAmount,
            paidAmount: order.paidAmount,
            remainingAmount: (remaining - paid - waive).toFixed(2),
            withPayment: paid > 0.01,
          },
        },
        manager,
      );

      if (paid <= 0) {
        await this.cancelUnpreparedOnlineOrderClicks(
          manager,
          order.id,
          companyId,
          user,
          'debt',
        );
        await this.closeAndRecordDebt(manager, order, user, dto.debtDueAt);
        return manager.findOne(Order, {
          where: { id: orderId },
          relations: ['customer', 'payments', 'payments.collectedBy'],
        });
      }

      const payments = await this.createTenderPayments(manager, {
        order,
        lines: dto.lines,
        status: PaymentStatus.PENDING,
        collectedById: user.userId,
        recordedById: user.userId,
      });

      await this.activityLogService.log(
        {
          orderId: order.id,
          activityType: OrderActivityType.PAYMENT_COLLECTED_BY_DRIVER,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: {
            amount: paid.toFixed(2),
            pendingHandover: true,
            tender: this.tenderMeta(dto.lines),
            paymentIds: payments.map((p) => p.id),
            collectedById: user.userId,
            collectedByRole: user.role,
            channel: 'counter',
            fulfillmentMode: OrderFulfillmentMode.WORKSHOP,
          },
        },
        manager,
      );

      order.paidAmount = (Number(order.paidAmount) + paid).toFixed(2);
      // Buyurtma yopiladi — ochilmagan Click havolasi ham (qolgan qarz bo'lsa
      // mijoz keyin botdan yangi havola oladi; ikki yo'l bo'lmasin).
      await this.cancelUnpreparedOnlineOrderClicks(
        manager,
        order.id,
        companyId,
        user,
        'closed',
      );
      await this.closeAndRecordDebt(manager, order, user, dto.debtDueAt);

      return manager.findOne(Order, {
        where: { id: orderId },
        relations: ['customer', 'payments', 'payments.collectedBy'],
      });
    });
  }

  /**
   * Avans qoldiq summadan oshmasligini tekshiradi — faqat jami narx to'liq
   * ma'lum bo'lganda (o'lchanmagan m² buyum yo'q). Aks holda narx aniq emas,
   * avans erkin (istalgan summa).
   * `excludeFromPaid` — tahrirda joriy avans allaqachon paidAmount da bo'lsa,
   * uni vaqtincha ayirib qoldiqni to'g'ri hisoblash uchun.
   */
  private isOrderPricingFinalized(order: Order): boolean {
    const totalKnown = (order.items ?? []).every(
      (i) =>
        !(
          (i.service?.unitType === ServiceUnitType.SQ_METER ||
            i.service?.unitType === ServiceUnitType.KG) &&
          i.area == null
        ),
    );
    return totalKnown && Number(order.totalAmount) > 0;
  }

  private assertAdvanceWithinTotal(
    order: Order,
    amount: number,
    excludeFromPaid = 0,
  ) {
    if (!this.isOrderPricingFinalized(order)) return;
    const room =
      Number(order.totalAmount) - Number(order.paidAmount) + excludeFromPaid;
    if (amount > room + 0.01) {
      throw new BadRequestException(
        `Avans qoldiq summadan (${room.toFixed(2)}) oshmasligi kerak`,
      );
    }
  }

  /**
   * Kutilayotgan avansni (yoki onlayn Click PENDING bekor uchun yakuniy
   * to‘lovni) yuklaydi.
   * — qo‘lda PENDING ADVANCE: tahrir/bekor (paidAmount dan ayiriladi)
   * — onlayn Click PENDING (ADVANCE yoki ORDER): faqat bekor (`allowOnline`)
   */
  private async loadEditableAdvance(
    manager: DataSource['manager'],
    paymentId: string,
    companyId: string,
    user: AuthUser,
    opts?: { allowOnlineCancel?: boolean },
  ): Promise<Payment> {
    // Order qatorini paidAmount o'qishdan OLDIN qulflaymiz (lost update yo'q).
    const ref = await manager.findOne(Payment, {
      where: { id: paymentId, companyId },
      select: { id: true, orderId: true },
    });
    if (!ref) {
      throw new NotFoundException("To'lov topilmadi");
    }
    await this.lockOrderRow(manager, ref.orderId, companyId);

    const payment = await manager.findOne(Payment, {
      where: { id: paymentId, companyId },
      relations: ['order', 'order.items', 'order.items.service'],
    });
    if (!payment) {
      throw new NotFoundException("To'lov topilmadi");
    }
    // Onlayn Click PENDING — avans (ADVANCE) yoki yakuniy to‘lov (ORDER).
    // Havolani bekor qilish ikkalasida ham bir xil; tahrir faqat avansda.
    const isOnlineClickPending =
      isOnlineProvider(payment.externalProvider) &&
      payment.status === PaymentStatus.PENDING;
    if (payment.type !== PaymentType.ADVANCE) {
      const cancelOnlineOrder =
        opts?.allowOnlineCancel === true &&
        payment.type === PaymentType.ORDER &&
        isOnlineClickPending;
      if (!cancelOnlineOrder) {
        throw new BadRequestException("Bu to'lov avans emas");
      }
    }
    if (isOnlineClickPending) {
      if (!opts?.allowOnlineCancel) {
        throw new BadRequestException(
          'Onlayn to‘lov havolasini shu yerdan tahrirlab bo‘lmaydi — bekor qiling yoki to‘lovni kuting',
        );
      }
      const ownerId = payment.recordedById ?? payment.collectedById;
      if (ownerId && ownerId !== user.userId) {
        throw new ForbiddenException('Bu havola sizga tegishli emas');
      }
      return payment;
    }
    if (payment.collectedById !== user.userId) {
      throw new ForbiddenException('Bu avans sizga tegishli emas');
    }
    if (payment.status !== PaymentStatus.PENDING) {
      throw new BadRequestException("Tasdiqlangan avansni tahrirlab bo'lmaydi");
    }
    if (payment.externalProvider) {
      throw new BadRequestException(
        'Onlayn to‘langan avansni shu yerdan tahrirlab bo‘lmaydi',
      );
    }
    if (payment.order?.pickupInVanAt) {
      throw new BadRequestException(
        'Buyumlar mashinada — avans uchun avval mashinadan qaytaring',
      );
    }
    await this.cashHandover.assertEditable(manager, payment);
    return payment;
  }

  /**
   * Haydovchi kutilayotgan (kassaga topshirilmagan) avansini tahrirlaydi.
   * Usuldan qat'i nazar avans kassa tasdig'igacha kutilayotgan holatda qoladi;
   * click/terminal uchun chek (receiptUrl) yangilanishi mumkin.
   */
  async updateAdvance(
    paymentId: string,
    dto: CollectAdvanceDto,
    user: AuthUser,
  ) {
    const companyId = this.tenantService.requireCompanyId();

    return this.dataSource.transaction(async (manager) => {
      const payment = await this.loadEditableAdvance(
        manager,
        paymentId,
        companyId,
        user,
      );
      const order = payment.order;

      if (dto.lines && dto.lines.length > 0) {
        throw new BadRequestException(
          'Avansni tahrirlashda bitta usul va summa yuboring',
        );
      }
      if (dto.amount == null || !dto.paymentMethod) {
        throw new BadRequestException(
          'Avans summasi va to‘lov usuli majburiy',
        );
      }

      const oldAmount = Number(payment.amount);
      this.assertAdvanceWithinTotal(order, dto.amount, oldAmount);
      await this.assertManualClickAllowed(companyId, [
        { paymentMethod: dto.paymentMethod, placeId: dto.placeId ?? undefined },
      ]);
      assertTenderLineReceipt({
        paymentMethod: dto.paymentMethod,
        amount: dto.amount,
        receiptUrl: dto.receiptUrl,
      });

      payment.amount = dto.amount.toFixed(2);
      payment.paymentMethod = dto.paymentMethod;
      payment.receiptUrl = dto.receiptUrl ?? null;
      // Karta faqat Click'da; yuborilmasa (eski mijoz) — avvalgisi qoladi,
      // usul naqdga o'zgarsa — tozalanadi.
      if (dto.paymentMethod !== PaymentMethod.CLICK) {
        payment.placeId = null;
      } else if (dto.placeId !== undefined) {
        payment.placeId = dto.placeId;
      }
      await manager.save(payment);

      const delta = dto.amount - oldAmount;
      let clickLinkFits: ClickLinkFit[] = [];
      if (Math.abs(delta) > 0.001) {
        order.paidAmount = (Number(order.paidAmount) + delta).toFixed(2);
        await manager.save(order);
        if (delta > 0) {
          clickLinkFits = await this.fitClickLinksToBalance(
            manager,
            order,
            user,
          );
        }
      }

      await this.activityLogService.log(
        {
          orderId: order.id,
          activityType: OrderActivityType.PAYMENT_COLLECTED_BY_DRIVER,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: {
            amount: dto.amount.toFixed(2),
            oldAmount: oldAmount.toFixed(2),
            paymentMethod: dto.paymentMethod,
            advance: true,
            edited: true,
            pendingHandover: true,
            paymentId: payment.id,
          },
        },
        manager,
      );

      const result = await manager.findOne(Order, {
        where: { id: order.id },
        relations: ['customer', 'payments', 'payments.collectedBy'],
      });
      return Object.assign(result ?? {}, { clickLinkFits });
    });
  }

  /**
   * Kutilayotgan avansni yoki onlayn Click PENDING havolasini (avans /
   * yakuniy to‘lov) bekor qiladi.
   * Qo‘lda avans: paidAmount dan ayiriladi (avval qo‘shilgan).
   * Onlayn Click: PENDING yozuv yopiladi; agar xato bilan paidAmount ga
   * kirgan bo‘lsa — qayta sinxronlanadi.
   */
  async cancelAdvance(paymentId: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();

    return this.dataSource.transaction(async (manager) => {
      const payment = await this.loadEditableAdvance(
        manager,
        paymentId,
        companyId,
        user,
        { allowOnlineCancel: true },
      );
      const order = payment.order;
      const amount = payment.amount;
      const paymentMethod = payment.paymentMethod;
      const online = isOnlineProvider(payment.externalProvider);
      const isAdvance = payment.type === PaymentType.ADVANCE;

      if (!online) {
        order.paidAmount = Math.max(
          0,
          Number(order.paidAmount) - Number(amount),
        ).toFixed(2);
        await manager.save(order);
        await manager.remove(payment);
      } else {
        payment.status = PaymentStatus.REJECTED;
        await manager.save(payment);
        // syncLegacy avval onlayn PENDING ni paidAmount ga qo‘shgan bo‘lishi mumkin
        await this.resyncOrderPaidAmount(manager, order);
      }

      await this.activityLogService.log(
        {
          orderId: order.id,
          activityType: OrderActivityType.PAYMENT_COLLECTED_BY_DRIVER,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: {
            amount,
            paymentMethod,
            advance: isAdvance,
            cancelled: true,
            ...(online ? { onlineClick: true } : {}),
          },
        },
        manager,
      );

      if (online) {
        await this.recomputeCustomerDebt(manager, order.customerId);
      }

      return manager.findOne(Order, {
        where: { id: order.id },
        relations: ['customer', 'payments', 'payments.collectedBy'],
      });
    });
  }

  /**
   * Buyurtmadagi mijoz tomonidan «to‘langan» summa.
   * — COMPLETED (shu jumladan onlayn Click webhook’dan keyin)
   * — PENDING + external_provider YO‘Q (haydovchi qo‘lda yig‘gan, kassa kutadi)
   *
   * Onlayn Click PENDING — pul hali kelmagan, hisobga kirmaydi.
   */
  private async sumCollectedPaymentAmounts(
    manager: DataSource['manager'],
    orderId: string,
    companyId: string,
  ): Promise<number> {
    const row = await manager
      .createQueryBuilder(Payment, 'p')
      .select('COALESCE(SUM(CAST(p.amount AS DECIMAL)), 0)', 'sum')
      .where('p.order_id = :orderId', { orderId })
      .andWhere('p.company_id = :companyId', { companyId })
      .andWhere(
        new Brackets((qb) => {
          qb.where('p.status = :completed', {
            completed: PaymentStatus.COMPLETED,
          }).orWhere(
            '(p.status = :pending AND p.external_provider IS NULL)',
            { pending: PaymentStatus.PENDING },
          );
        }),
      )
      .getRawOne<{ sum: string }>();
    // Click farqi XODIMDAN undirilgan qism: to'lov yozuvida yo'q, lekin mijoz
    // uni to'lagan hisoblanadi. Sanalmasa shu farq mijozga ham qarz bo'lardi —
    // bitta kamomad ikki kishidan undirilardi. Jarima keyin bekor qilinsa ham
    // qoladi: bu xodim bilan hisob, mijozga aloqasi yo'q.
    const charged = await manager
      .createQueryBuilder(PayrollAdjustment, 'a')
      .select('COALESCE(SUM(CAST(a.amount AS DECIMAL)), 0)', 'sum')
      .where('a.order_id = :orderId', { orderId })
      .andWhere('a.company_id = :companyId', { companyId })
      .andWhere('a.type = :penalty', { penalty: PayrollAdjustmentType.PENALTY })
      .andWhere('a.penalty_type = :dispute', {
        dispute: DIGITAL_HANDOVER_PENALTY_TYPE,
      })
      .andWhere('a.payment_id IS NOT NULL')
      .getRawOne<{ sum: string }>();
    return Number(row?.sum ?? 0) + Number(charged?.sum ?? 0);
  }

  /** paidAmount ni haqiqiy yig‘ilgan to‘lovlarga qayta tenglashtiradi. */
  private async resyncOrderPaidAmount(
    manager: DataSource['manager'],
    order: Order,
  ): Promise<boolean> {
    const collected = await this.sumCollectedPaymentAmounts(
      manager,
      order.id,
      order.companyId,
    );
    if (Math.abs(Number(order.paidAmount) - collected) < 0.01) {
      return false;
    }
    order.paidAmount = collected.toFixed(2);
    await manager.save(order);
    return true;
  }

  /**
   * Yakunlash / qarzga yopishni to'sadigan PENDING — faqat yakuniy (ORDER).
   *
   * Avans PENDING haydovchi↔kassa ishi: mijoz allaqachon to'lagan, pul
   * haydovchi bo'ynida. Uni kutib yetkazishni yopmaslik mijozni jazolanadi.
   * Ikkinchi yakuniy to'lov esa haqiqiy dublikat — shu yerda to'siladi.
   */
  private async assertNoPendingOrderSettlement(
    manager: DataSource['manager'],
    orderId: string,
    companyId: string,
    message = "Bu buyurtma uchun kutilayotgan to'lov allaqachon mavjud",
  ): Promise<void> {
    // Onlayn Click (external_provider) — webhook kutadi, kassa settlement emas.
    const pendingSettlement = await manager.exists(Payment, {
      where: {
        orderId,
        companyId,
        status: PaymentStatus.PENDING,
        type: PaymentType.ORDER,
        externalProvider: IsNull(),
      },
    });
    if (pendingSettlement) {
      throw new BadRequestException(message);
    }
  }

  /**
   * Eski yozuv: PENDING to'lov paidAmount ga kiritilmagan bo'lsa — shu to'lov
   * summasini qo'shadi. Yangi oqimda (yig'ishda allaqachon kiritilgan) — no-op.
   * @returns true agar paidAmount oshirilgan bo'lsa
   */
  private async creditPaymentIfNeeded(
    manager: DataSource['manager'],
    order: Order,
    payment: Payment,
  ): Promise<boolean> {
    const collected = await this.sumCollectedPaymentAmounts(
      manager,
      order.id,
      order.companyId,
    );
    const paid = Number(order.paidAmount);
    if (paid + 0.01 >= collected) {
      return false;
    }
    const toAdd = Math.min(Number(payment.amount), collected - paid);
    if (toAdd <= 0.01) {
      return false;
    }
    order.paidAmount = (paid + toAdd).toFixed(2);
    await manager.save(order);
    return true;
  }

  /**
   * Kassada tasdiqlangan to'lovni qo'llaydi.
   * Yangi oqim: paidAmount haydovchi yig'ganda oshgan — qayta qo'shilmaydi.
   * Eski PENDING: paidAmount hali oshmagan bo'lsa — bir marta kreditlanadi.
   */
  private async applyConfirmedPayment(
    manager: DataSource['manager'],
    payment: Payment,
    user: AuthUser,
  ) {
    const order = payment.order;
    const credited = await this.creditPaymentIfNeeded(manager, order, payment);

    // Kassa tasdig'i — pul endi korxona hisobida: defterga yozamiz.
    await this.postPaymentToLedger(manager, payment, user?.userId);

    if (payment.type === PaymentType.ADVANCE) {
      await this.activityLogService.log(
        {
          orderId: order.id,
          activityType: OrderActivityType.PAYMENT_RECEIVED,
          performedById: user?.userId ?? null,
          performedByRole: user?.role ?? null,
          metadata: {
            amount: payment.amount,
            paymentMethod: payment.paymentMethod,
            advance: true,
            legacyCredited: credited,
          },
        },
        manager,
      );
      return;
    }

    const otherPending = await manager.exists(Payment, {
      where: {
        orderId: order.id,
        companyId: order.companyId,
        status: PaymentStatus.PENDING,
      },
    });

    if (credited) {
      await this.activityLogService.log(
        {
          orderId: order.id,
          activityType: OrderActivityType.PAYMENT_RECEIVED,
          performedById: user?.userId ?? null,
          performedByRole: user?.role ?? null,
          metadata: {
            amount: payment.amount,
            paymentMethod: payment.paymentMethod,
            legacyCredited: true,
          },
        },
        manager,
      );
    }

    if (!otherPending) {
      if (credited) {
        // Eski yo'l: oxirgi tasdiqda mijoz tomoni yopiladi / qarz yangilanadi.
        await this.closeAndRecordDebt(manager, order, user);
        return;
      }
      // Yangi yo'l yoki backfill qilingan eski: paidAmount allaqachon to'g'ri.
      // Eski yo'lda ORDER_CLOSED bo'lmasligi mumkin — bir marta yozamiz.
      const alreadyClosed = await manager.exists(OrderActivityLog, {
        where: {
          orderId: order.id,
          companyId: order.companyId,
          activityType: OrderActivityType.ORDER_CLOSED,
        },
      });
      if (!alreadyClosed) {
        await this.closeAndRecordDebt(manager, order, user);
      }
      return;
    }

    if (credited) {
      await this.recomputeCustomerDebt(manager, order.customerId);
    }
  }

  /**
   * Kassada bitta to'lovni qabul qilish.
   * `acceptedAmount` berilsa (faqat naqd): qisman qabul — qoldiq yangi PENDING
   * bo'lib haydovchida qoladi (mijoz qarzi emas).
   */
  async confirmHandover(
    paymentId: string,
    user: AuthUser,
    acceptedAmount?: number,
    note?: string,
  ) {
    // Pulni faqat kassir qabul qiladi / qaytaradi (kassa-model.md, 0-qoida).
    if (!isCashReceiver(user)) {
      throw new ForbiddenException(CASH_RECEIVER_MESSAGE);
    }

    const companyId = this.tenantService.requireCompanyId();

    let short: CashHandoverShort | null = null;
    const result = await this.dataSource.transaction(async (manager) => {
      const ref = await manager.findOne(Payment, {
        where: { id: paymentId, companyId },
        select: { id: true, orderId: true },
      });
      if (!ref) {
        throw new NotFoundException("To'lov topilmadi");
      }
      await manager.findOne(Order, {
        where: { id: ref.orderId, companyId },
        lock: { mode: 'for_no_key_update' },
      });

      const payment = await manager.findOne(Payment, {
        where: { id: paymentId, companyId },
        relations: ['order', 'order.customer', 'collectedBy'],
      });
      if (!payment) {
        throw new NotFoundException("To'lov topilmadi");
      }
      if (payment.status !== PaymentStatus.PENDING) {
        throw new BadRequestException("Bu to'lov allaqachon tasdiqlangan");
      }

      const fullAmount = Number(payment.amount);
      const accepted =
        acceptedAmount != null ? Number(acceptedAmount) : fullAmount;

      if (!(accepted > 0)) {
        throw new BadRequestException("Qabul summasi musbat bo'lishi kerak");
      }
      if (accepted > fullAmount + 0.01) {
        throw new BadRequestException(
          `Qabul summasi kutilayotganidan (${fullAmount.toFixed(2)}) oshmasligi kerak`,
        );
      }

      const isPartial = accepted + 0.01 < fullAmount;
      if (isPartial && payment.paymentMethod !== PaymentMethod.CASH) {
        throw new BadRequestException(
          "Qisman qabul faqat naqd to'lov uchun mumkin",
        );
      }
      // Qoldiq xodimda qoladi — nega kamligi yozilmasa keyin «u pulni
      // berganmi, yo'qmi?» degan nizoda dalil bo'lmaydi.
      const partialNote = note?.trim() || null;
      if (isPartial && !partialNote) {
        throw new BadRequestException('Nega kam qabul qilinganini yozing');
      }

      await this.cashHandover.closeShort(manager, payment.id);
      let remainingAmount: string | null = null;
      let remainderPaymentId: string | null = null;

      if (isPartial) {
        const remaining = Number((fullAmount - accepted).toFixed(2));
        remainingAmount = remaining.toFixed(2);

        // Joriy yozuv — qabul qilingan qism; qoldiq — yangi PENDING (haydovchi majburiyati).
        payment.amount = accepted.toFixed(2);
        const remainder = await manager.save(
          manager.create(Payment, {
            companyId,
            orderId: payment.orderId,
            amount: remainingAmount,
            paymentMethod: payment.paymentMethod,
            type: payment.type,
            status: PaymentStatus.PENDING,
            receiptUrl: null,
            collectedById: payment.collectedById,
            recordedById: payment.recordedById,
            confirmedById: null,
            confirmedAt: null,
          }),
        );
        remainderPaymentId = remainder.id;
        short = await this.cashHandover.recordShort(manager, {
          payment,
          remainderId: remainder.id,
          expected: fullAmount,
          cashierNote: partialNote,
          cashier: user,
        });
      }

      payment.status = PaymentStatus.COMPLETED;
      payment.confirmedById = user.userId;
      payment.confirmedAt = new Date();
      await manager.save(payment);
      await this.applyConfirmedPayment(manager, payment, user);

      await this.activityLogService.log(
        {
          orderId: payment.orderId,
          activityType: OrderActivityType.PAYMENT_HANDOVER_CONFIRMED,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: {
            amount: payment.amount,
            paymentMethod: payment.paymentMethod,
            paymentId: payment.id,
            collectedById: payment.collectedById,
            collectedByName: payment.collectedBy?.fullName ?? null,
            collectedByRole: payment.collectedBy?.role ?? null,
            // Eski kassa UI uchun fallback
            driverId: payment.collectedById,
            driverName: payment.collectedBy?.fullName ?? null,
            advance: payment.type === PaymentType.ADVANCE,
            partial: isPartial,
            remainingAmount,
            remainderPaymentId,
            ...(isPartial ? { reason: partialNote } : {}),
          },
        },
        manager,
      );

      return manager.findOne(Payment, {
        where: { id: paymentId },
        relations: ['order', 'order.customer', 'collectedBy', 'confirmedBy'],
      });
    });
    if (short) {
      await this.cashHandover.notifyShort(
        short,
        result?.order?.orderNumber ?? null,
      );
    }
    return result;
  }

  /**
   * Click/terminal: chek/kabinet bo‘yicha tasdiqlash yoki rad.
   * Farq firibgarlikda — xodim jarimasi; xato/kam to‘lovda — mijoz qarzi.
   */
  async resolveDigitalHandover(
    paymentId: string,
    dto: ResolveDigitalHandoverDto,
    user: AuthUser,
  ) {
    // Pulni faqat kassir qabul qiladi / qaytaradi (kassa-model.md, 0-qoida).
    if (!isCashReceiver(user)) {
      throw new ForbiddenException(CASH_RECEIVER_MESSAGE);
    }

    const companyId = this.tenantService.requireCompanyId();
    const verified = Number(dto.verifiedAmount);
    if (!Number.isFinite(verified) || verified < 0) {
      throw new BadRequestException('Tasdiqlangan summa noto‘g‘ri');
    }

    return this.dataSource.transaction(async (manager) => {
      const ref = await manager.findOne(Payment, {
        where: { id: paymentId, companyId },
        select: { id: true, orderId: true },
      });
      if (!ref) throw new NotFoundException("To'lov topilmadi");

      await manager.findOne(Order, {
        where: { id: ref.orderId, companyId },
        lock: { mode: 'for_no_key_update' },
      });

      const payment = await manager.findOne(Payment, {
        where: { id: paymentId, companyId },
        relations: ['order', 'order.customer', 'collectedBy'],
      });
      if (!payment) throw new NotFoundException("To'lov topilmadi");
      if (payment.status !== PaymentStatus.PENDING) {
        throw new BadRequestException("Bu to'lov allaqachon ko‘rib chiqilgan");
      }
      if (!isDigitalPaymentMethod(payment.paymentMethod)) {
        throw new BadRequestException(
          'Bu amal faqat click/terminal uchun. Naqd uchun oddiy qabuldan foydalaning.',
        );
      }

      const claimed = Number(payment.amount);
      if (verified > claimed + 0.01) {
        throw new BadRequestException(
          `Tasdiqlangan summa yozilganidan (${claimed.toFixed(2)}) oshmasligi kerak`,
        );
      }

      const shortfall = Number((claimed - verified).toFixed(2));
      const hasShortfall = shortfall > 0.01;
      const note = dto.note?.trim() || null;

      let reason: HandoverDisputeReason | null = null;
      if (hasShortfall) {
        if (!dto.reason) {
          throw new BadRequestException('Farq sababi majburiy');
        }
        if (!note) {
          throw new BadRequestException('Farq izohi majburiy');
        }
        reason = dto.reason;
      }

      // Farqsiz to‘liq tasdiq — oddiy confirm yo‘li.
      if (!hasShortfall) {
        payment.status = PaymentStatus.COMPLETED;
        payment.confirmedById = user.userId;
        payment.confirmedAt = new Date();
        await manager.save(payment);
        await this.applyConfirmedPayment(manager, payment, user);
        await this.activityLogService.log(
          {
            orderId: payment.orderId,
            activityType: OrderActivityType.PAYMENT_HANDOVER_CONFIRMED,
            performedById: user.userId,
            performedByRole: user.role,
            metadata: {
              amount: payment.amount,
              paymentMethod: payment.paymentMethod,
              paymentId: payment.id,
              collectedById: payment.collectedById,
              collectedByName: payment.collectedBy?.fullName ?? null,
              collectedByRole: payment.collectedBy?.role ?? null,
              driverId: payment.collectedById,
              driverName: payment.collectedBy?.fullName ?? null,
              advance: payment.type === PaymentType.ADVANCE,
              partial: false,
            },
          },
          manager,
        );
        return manager.findOne(Payment, {
          where: { id: paymentId },
          relations: ['order', 'order.customer', 'collectedBy', 'confirmedBy'],
        });
      }

      const chargeEmployee = disputeChargesEmployee(reason!);
      let adjustmentId: string | null = null;

      if (verified > 0.01) {
        payment.amount = verified.toFixed(2);
        payment.status = PaymentStatus.COMPLETED;
        payment.confirmedById = user.userId;
        payment.confirmedAt = new Date();
        await manager.save(payment);
        await this.applyConfirmedPayment(manager, payment, user);
      } else {
        payment.status = PaymentStatus.REJECTED;
        payment.confirmedById = user.userId;
        payment.confirmedAt = new Date();
        await manager.save(payment);
      }

      if (chargeEmployee) {
        if (!payment.collectedById) {
          throw new BadRequestException(
            'Yig‘uvchi topilmadi — jarima yozib bo‘lmaydi',
          );
        }
        const orderNum = payment.order?.orderNumber;
        const methodLabel = 'Click';
        const adjNote =
          note ||
          (orderNum != null
            ? `${methodLabel} farqi (№ ${orderNum})`
            : `${methodLabel} farqi`);
        const now = new Date();
        const adjustment = await manager.save(
          manager.create(PayrollAdjustment, {
            companyId,
            workerId: payment.collectedById,
            type: PayrollAdjustmentType.PENALTY,
            amount: shortfall.toFixed(2),
            note: adjNote,
            penaltyType: DIGITAL_HANDOVER_PENALTY_TYPE,
            orderId: payment.orderId,
            paymentId: payment.id,
            recordedAt: now,
            recordedById: user.userId,
          }),
        );
        await this.ledgerService.postSource(
          manager,
          LedgerService.deriveFromAdjustment(adjustment),
          { createdById: user.userId },
        );
        adjustmentId = adjustment.id;
        // paidAmount o‘zgarmaydi — mijoz «to‘lagan», zarar xodimdan.
      } else {
        const order = payment.order;
        order.paidAmount = Math.max(
          0,
          Number(order.paidAmount) - shortfall,
        ).toFixed(2);
        await manager.save(order);
        await this.recomputeCustomerDebt(manager, order.customerId);
      }

      await this.activityLogService.log(
        {
          orderId: payment.orderId,
          activityType: OrderActivityType.PAYMENT_HANDOVER_REJECTED,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: {
            paymentId: payment.id,
            paymentMethod: payment.paymentMethod,
            claimedAmount: claimed.toFixed(2),
            verifiedAmount: verified.toFixed(2),
            shortfall: shortfall.toFixed(2),
            reason,
            note,
            chargeEmployee,
            adjustmentId,
            collectedById: payment.collectedById,
            collectedByName: payment.collectedBy?.fullName ?? null,
            collectedByRole: payment.collectedBy?.role ?? null,
            amount: shortfall.toFixed(2),
          },
        },
        manager,
      );

      if (verified > 0.01) {
        await this.activityLogService.log(
          {
            orderId: payment.orderId,
            activityType: OrderActivityType.PAYMENT_HANDOVER_CONFIRMED,
            performedById: user.userId,
            performedByRole: user.role,
            metadata: {
              amount: verified.toFixed(2),
              paymentMethod: payment.paymentMethod,
              paymentId: payment.id,
              collectedById: payment.collectedById,
              collectedByName: payment.collectedBy?.fullName ?? null,
              collectedByRole: payment.collectedBy?.role ?? null,
              driverId: payment.collectedById,
              driverName: payment.collectedBy?.fullName ?? null,
              advance: payment.type === PaymentType.ADVANCE,
              partial: true,
              shortfall: shortfall.toFixed(2),
              reason,
            },
          },
          manager,
        );
      }

      return manager.findOne(Payment, {
        where: { id: paymentId },
        relations: ['order', 'order.customer', 'collectedBy', 'confirmedBy'],
      });
    });
  }

  /**
   * `seen` — kassir ekranda ko'rgan to'lovlar va summa: shu orada yig'ilgan
   * pul ko'rilmay qabul qilinib ketmasin. Eski mijoz yubormaydi — hammasi.
   */
  async confirmDriverHandover(
    driverId: string,
    user: AuthUser,
    seen: { paymentIds?: string[]; expectedTotal?: number } = {},
  ) {
    // Pulni faqat kassir qabul qiladi / qaytaradi (kassa-model.md, 0-qoida).
    if (!isCashReceiver(user)) {
      throw new ForbiddenException(CASH_RECEIVER_MESSAGE);
    }

    const companyId = this.tenantService.requireCompanyId();

    return this.dataSource.transaction(async (manager) => {
      const pending = await manager.find(Payment, {
        where: {
          companyId,
          collectedById: driverId,
          status: PaymentStatus.PENDING,
          paymentMethod: PaymentMethod.CASH,
          ...(seen.paymentIds?.length ? { id: In(seen.paymentIds) } : {}),
        },
        relations: ['order', 'order.customer', 'collectedBy'],
      });

      if (!pending.length) {
        throw new BadRequestException(
          "Bu xodimda kutilayotgan naqd to'lov yo'q (click/terminal alohida tekshiriladi)",
        );
      }

      let confirmed = 0;
      let total = 0;

      for (const listed of pending) {
        // Buyurtmani qulflaymiz — barcha oqimlar avval buyurtmani qulflaydi
        // (qulf tartibi bir xil). FOR NO KEY UPDATE — activity-log FK tekshiruvi
        // (FOR KEY SHARE) bilan ziddiyatlashmaydi, shuning uchun osilmaydi.
        await manager.findOne(Order, {
          where: { id: listed.orderId, companyId },
          lock: { mode: 'for_no_key_update' },
        });

        // Qulf olinmasidan oldin boshqa (yakka) tasdiqlash allaqachon bajargan
        // bo'lishi mumkin — holatni qaytadan tekshiramiz (ikki marta qo'llanmasin).
        // To'lov va buyurtma BUTUNLAY qayta o'qiladi: ro'yxatdagi summa ham,
        // `paidAmount` ham kutish davomida eskirgan bo'lishi mumkin.
        const payment = await manager.findOne(Payment, {
          where: { id: listed.id, companyId },
          relations: ['order', 'order.customer', 'collectedBy'],
        });
        if (!payment || payment.status !== PaymentStatus.PENDING) {
          continue;
        }

        payment.status = PaymentStatus.COMPLETED;
        payment.confirmedById = user.userId;
        payment.confirmedAt = new Date();
        await manager.save(payment);
        await this.cashHandover.closeShort(manager, payment.id);

        await this.applyConfirmedPayment(manager, payment, user);

        await this.activityLogService.log(
          {
            orderId: payment.orderId,
            activityType: OrderActivityType.PAYMENT_HANDOVER_CONFIRMED,
            performedById: user.userId,
            performedByRole: user.role,
            metadata: {
              amount: payment.amount,
              paymentMethod: payment.paymentMethod,
              paymentId: payment.id,
              collectedById: driverId,
              collectedByName: payment.collectedBy?.fullName ?? null,
              collectedByRole: payment.collectedBy?.role ?? null,
              driverId,
              driverName: payment.collectedBy?.fullName ?? null,
              advance: payment.type === PaymentType.ADVANCE,
              bulk: true,
            },
          },
          manager,
        );

        confirmed += 1;
        total += Number(payment.amount);
      }

      if (!confirmed) {
        throw new BadRequestException(
          "Bu xodimda kutilayotgan to'lov yo'q",
        );
      }
      if (
        seen.expectedTotal != null &&
        Math.abs(seen.expectedTotal - total) > 0.01
      ) {
        throw new BadRequestException(
          'Summa o‘zgargan — sahifani yangilab, qayta sanang',
        );
      }
      return { confirmed, total: total.toFixed(2) };
    });
  }

  async completeOrder(orderId: string, dto: CompleteOrderDto, user?: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();

    return this.dataSource.transaction(async (manager) => {
      await this.lockOrderRow(manager, orderId, companyId);
      const order = await manager.findOne(Order, {
        where: { id: orderId, companyId },
        relations: ['customer'],
      });
      if (!order) {
        throw new NotFoundException('Buyurtma topilmadi');
      }

      if (order.status !== OrderLifecycleStatus.OUT_FOR_DELIVERY) {
        throw new BadRequestException(
          "Buyurtmani yopish uchun barcha buyumlar mijozga yetkazilgan bo'lishi kerak",
        );
      }

      const undelivered = await manager.find(OrderItem, {
        where: { orderId: order.id, companyId },
      });
      const allDelivered = liveOrderItems(undelivered).every(
        (item) => item.itemStatus === OrderLifecycleStatus.COMPLETED,
      );
      if (!allDelivered) {
        throw new BadRequestException(
          "Buyurtmani yopish uchun barcha buyumlar yetkazilgan bo'lishi kerak",
        );
      }

      // Faqat yakuniy (ORDER) PENDING to'sadi — avans kassa tasdig'i ofis
      // yopishini kutmasin.
      await this.assertNoPendingOrderSettlement(
        manager,
        order.id,
        companyId,
        "Haydovchi to'lov qabul qilgan — avval kassada tasdiqlang",
      );

      await this.assertManualClickAllowed(companyId, dto.lines);
      const paid = this.assertValidTenderLines(dto.lines);
      const pendingWaivers = await this.waiverRequests.sumPendingForOrder(
        manager,
        order.id,
      );
      const remaining = this.waiverRequests.orderRemainingBalance(
        order,
        pendingWaivers,
      );
      if (paid > remaining + 0.01) {
        throw new BadRequestException(
          `To'lov summasi qoldiq qarzdan (${remaining.toFixed(2)}) oshmasligi kerak`,
        );
      }

      const waive = dto.waiveAmount ?? 0;
      if (paid + waive > remaining + 0.01) {
        throw new BadRequestException(
          `To'lov va kechish summasi qoldiqdan (${remaining.toFixed(2)}) oshmasligi kerak`,
        );
      }
      // Mijoz shu payt Click orqali to'layotgan bo'lsa (Prepare) — o'sha pul
      // ham kelyapti: naqd u bilan birga qoldiqdan oshmasin (ortiqcha to'lov).
      await this.assertPreparedClickFits(
        manager,
        order.id,
        companyId,
        remaining - paid - waive,
      );

      if (waive > 0) {
        const company = await this.getCompanySettings(manager, companyId);
        await this.waiverRequests.processWaiver(
          manager,
          order,
          company,
          waive,
          dto.waiveReason,
          remaining - paid,
          user,
          dto.waiveType,
        );
      }

      if (paid <= 0) {
        // To'liq qarzga yopish — ochiq Click havolasi bilan chalkashmasin.
        await this.cancelUnpreparedOnlineOrderClicks(
          manager,
          order.id,
          companyId,
          user,
          'debt',
        );
        await this.closeAndRecordDebt(manager, order, user, dto.debtDueAt);
      } else {
        // Ofisda to'lov darhol tasdiqlangan (COMPLETED) — kassa tasdig'i kerak
        // emas. Aralash to'lovda har bir usul alohida yozuv bo'ladi, buyurtma
        // esa bir marta yopiladi.
        await this.createTenderPayments(manager, {
          order,
          lines: dto.lines,
          status: PaymentStatus.COMPLETED,
          recordedById: user?.userId ?? null,
          confirmedById: user?.userId ?? null,
          confirmedAt: new Date(),
        });
        await this.cancelUnpreparedOnlineOrderClicks(
          manager,
          order.id,
          companyId,
          user ?? null,
          'closed',
        );
        await this.finalizePayment(
          manager,
          order,
          paid,
          user,
          dto.lines.length === 1 ? dto.lines[0].paymentMethod : undefined,
          dto.debtDueAt,
        );
      }

      return manager.findOne(Order, {
        where: { id: orderId },
        relations: ['customer', 'payments'],
      });
    });
  }

  /**
   * To'lovni qaytarish (refund) — kassir/admin.
   *  • COMPLETED to'lov: to'liq (status=REFUNDED, defterdan olib tashlanadi) yoki
   *    qisman (asl yozuv kamayadi, qaytarilgan qism alohida REFUNDED yozuv).
   *  • PENDING to'lov (haydovchi hali topshirmagan): faqat to'liq bekor — kassaga
   *    tushmagani uchun defterda yo'q; haydovchi mijozga pulni qaytaradi.
   * Har holatda `paidAmount` kamayadi va mijoz qarzi qayta hisoblanadi.
   */
  async refundPayment(paymentId: string, dto: RefundPaymentDto, user: AuthUser) {
    // Pulni faqat kassir qabul qiladi / qaytaradi (kassa-model.md, 0-qoida).
    if (!isCashReceiver(user)) {
      throw new ForbiddenException(CASH_RECEIVER_MESSAGE);
    }
    const reason = dto.reason?.trim();
    if (!reason) {
      throw new BadRequestException('Qaytarish sababi majburiy');
    }
    const companyId = this.tenantService.requireCompanyId();

    return this.dataSource.transaction(async (manager) => {
      const ref = await manager.findOne(Payment, {
        where: { id: paymentId, companyId },
        select: { id: true, orderId: true },
      });
      if (!ref) throw new NotFoundException("To'lov topilmadi");
      // Avval qulf, KEYIN o'qish: to'lov qulfdan oldin o'qilganda boshqa kassir
      // shu payt qabul qilgan pul yoki qarz to'lovi eski qiymat bilan bosib
      // yozilardi — pul kassada qolar, buyurtmada «0 to'langan» chiqardi.
      await this.lockOrderRow(manager, ref.orderId, companyId);
      const payment = await manager.findOne(Payment, {
        where: { id: paymentId, companyId },
        relations: ['order'],
      });
      if (!payment) throw new NotFoundException("To'lov topilmadi");
      const order = payment.order;

      if (payment.status === PaymentStatus.REFUNDED) {
        throw new BadRequestException("Bu to'lov allaqachon qaytarilgan");
      }
      if (
        payment.status === PaymentStatus.FAILED ||
        payment.status === PaymentStatus.REJECTED
      ) {
        throw new BadRequestException(
          "Rad etilgan yoki muvaffaqiyatsiz to'lovni qaytarib bo‘lmaydi",
        );
      }

      const full = Number(payment.amount);
      const refundAmount = dto.amount != null ? Number(dto.amount) : full;
      if (!(refundAmount > 0)) {
        throw new BadRequestException("Qaytarish summasi musbat bo'lishi kerak");
      }
      if (refundAmount > full + 0.01) {
        throw new BadRequestException(
          `Qaytarish summasi to'lovdan (${full.toFixed(2)}) oshmasligi kerak`,
        );
      }
      const isPartial = refundAmount + 0.01 < full;

      if (payment.status === PaymentStatus.PENDING) {
        if (isPartial) {
          throw new BadRequestException(
            "Kutilayotgan (tasdiqlanmagan) to'lovni qisman qaytarib bo'lmaydi",
          );
        }
        // Kassaga tushmagan — defterda yo'q. Faqat yozuv va paidAmount.
        payment.status = PaymentStatus.REFUNDED;
        await manager.save(payment);
      } else {
        // COMPLETED
        if (isPartial) {
          // Asl yozuv kamayadi (COMPLETED qoladi), qaytarilgan qism alohida.
          payment.amount = (full - refundAmount).toFixed(2);
          await manager.save(payment);
          await this.syncPaymentLedger(manager, payment, user.userId);
          await manager.save(
            manager.create(Payment, {
              companyId,
              orderId: order.id,
              amount: refundAmount.toFixed(2),
              paymentMethod: payment.paymentMethod,
              type: payment.type,
              status: PaymentStatus.REFUNDED,
              confirmedById: user.userId,
              confirmedAt: new Date(),
              recordedById: user.userId,
            }),
          );
        } else {
          // To'liq: yozuv REFUNDED bo'ladi, defter yozuvi teskari qilinadi.
          payment.status = PaymentStatus.REFUNDED;
          await manager.save(payment);
          await this.syncPaymentLedger(manager, payment, user.userId);
        }
      }

      order.paidAmount = Math.max(
        0,
        Number(order.paidAmount) - refundAmount,
      ).toFixed(2);
      await manager.save(order);
      // Pul qaytdi — undan yozilgan keshbekning ishlatilmagani ham qaytadi.
      const cashbackBack = await reclaimCashback(manager, order.id, {
        includeOld: true,
      });

      await this.activityLogService.log(
        {
          orderId: order.id,
          activityType: OrderActivityType.PAYMENT_REFUNDED,
          performedById: user.userId,
          performedByRole: user.role,
          metadata: {
            amount: refundAmount.toFixed(2),
            paymentMethod: payment.paymentMethod,
            partial: isPartial,
            reason,
            ...(cashbackBack > 0 ? { cashbackBack } : {}),
          },
        },
        manager,
      );

      await this.audit.record(
        {
          entityType: FinancialAuditEntityType.PAYMENT,
          entityId: payment.id,
          action: FinancialAuditAction.REFUND,
          actor: user,
          note: reason,
          snapshot: {
            orderId: order.id,
            refundAmount: refundAmount.toFixed(2),
            paymentMethod: payment.paymentMethod,
            partial: isPartial,
          },
        },
        manager,
      );

      // Qarz buyurtmalardan qayta hisoblanadi (yopilgan buyurtmalar uchun).
      await this.recomputeCustomerDebt(manager, order.customerId);

      return manager.findOne(Order, {
        where: { id: order.id },
        relations: ['customer', 'payments', 'payments.collectedBy'],
      });
    });
  }

  /**
   * Mijoz qarzini to'lash (ofisda). Summa eng eski to'lanmagan yopilgan
   * buyurtmalardan boshlab (FIFO) taqsimlanadi: har biriga to'lov yozuvi
   * yaratiladi, paidAmount oshadi, so'ng qarz qayta hisoblanadi.
   */
  async repayDebt(customerId: string, dto: RepayDebtDto, user: AuthUser) {
    if (
      user.role !== UserRole.CASHIER &&
      user.role !== UserRole.COMPANY_ADMIN
    ) {
      throw new ForbiddenException(
        "Faqat kassir yoki admin qarz to'lovini qabul qiladi",
      );
    }

    const companyId = this.tenantService.requireCompanyId();

    return this.dataSource.transaction(async (manager) => {
      const customer = await manager.findOne(Customer, {
        where: { id: customerId, companyId },
      });
      if (!customer) throw new NotFoundException('Mijoz topilmadi');

      // FIFO: eng eski to'lanmagan yopilgan buyurtmalar. Qatorlarni qulflaymiz —
      // shu mijoz bo'yicha bir vaqtli qarz to'lovi/refund lost update bermaydi.
      const orders = await manager.find(Order, {
        where: {
          customerId,
          companyId,
          status: OrderLifecycleStatus.COMPLETED,
        },
        order: { createdAt: 'ASC' },
        lock: { mode: 'for_no_key_update' },
      });
      // Qarz qulfdan keyin qayta hisoblanadi: kutish davomida boshqa kassir
      // olgan pul shu yerda ko'rinadi, aks holda ortiqcha pul yozuvsiz qolardi.
      const debt = Number(await this.recomputeCustomerDebt(manager, customerId));
      if (debt <= 0) {
        throw new BadRequestException("Bu mijozda qarz yo'q");
      }

      const tenderLines =
        dto.lines && dto.lines.length > 0
          ? dto.lines
          : Number(dto.amount) > 0.01
            ? [
                {
                  paymentMethod: dto.paymentMethod!,
                  amount: dto.amount!,
                },
              ]
            : [];

      await this.assertManualClickAllowed(companyId, tenderLines);

      let amount =
        tenderLines.length > 0
          ? this.assertValidTenderLines(tenderLines)
          : Number(dto.amount ?? 0);

      if (amount > debt + 0.01) {
        throw new BadRequestException(
          `To'lov summasi qarzdan (${debt.toFixed(2)}) oshmasligi kerak`,
        );
      }
      if (amount > 0.01 && tenderLines.length === 0) {
        throw new BadRequestException("To'lov usuli tanlanishi shart");
      }

      // Qarzning bir qismini kechish (write-off) — to'lovdan keyingi qoldiqdan
      const waive = dto.waiveAmount ?? 0;
      if (amount <= 0 && waive <= 0) {
        throw new BadRequestException(
          "To'lov yoki kechish summasi kiritilishi kerak",
        );
      }
      if (amount + waive > debt + 0.01) {
        throw new BadRequestException(
          `To'lov va kechish summasi qarzdan (${debt.toFixed(2)}) oshmasligi kerak`,
        );
      }


      let waiveReason = '';
      let company: Company | null = null;
      let waiveType: WaiverType | undefined;

      if (waive > 0) {
        if (!dto.waiveType) {
          throw new BadRequestException('Kechish turi tanlanishi shart');
        }
        if (dto.waiveType === WaiverType.THRESHOLD) {
          throw new BadRequestException(
            '«Limit ichida» turi faqat to‘lovdagi kichik kechish uchun — qarz yopishda boshqa tur tanlang',
          );
        }
        waiveType = dto.waiveType;
        company = await this.getCompanySettings(manager, companyId);
        waiveReason = this.waiverRequests.resolveRepayWaiverComment(
          company,
          waive,
          dto.waiveReason,
          waiveType,
        );
      }

      const allocations: { orderId: string; amount: string }[] = [];
      let paidLeft = amount;

      for (const line of tenderLines) {
        let lineLeft = line.amount;
        for (const order of orders) {
          if (lineLeft <= 0.01) break;
          const pendingWaivers = await this.waiverRequests.sumPendingForOrder(
            manager,
            order.id,
          );
          const orderRemaining = this.waiverRequests.orderRemainingBalance(
            order,
            pendingWaivers,
          );
          if (orderRemaining <= 0.01) continue;

          const alloc = Math.min(orderRemaining, lineLeft);
          order.paidAmount = (Number(order.paidAmount) + alloc).toFixed(2);
          await manager.save(order);

          const debtPayment = await manager.save(
            manager.create(Payment, {
              companyId,
              orderId: order.id,
              amount: alloc.toFixed(2),
              paymentMethod: line.paymentMethod,
              receiptUrl: line.receiptUrl ?? null,
              placeId:
                line.paymentMethod === PaymentMethod.CLICK ? (line.placeId ?? null) : null,
              status: PaymentStatus.COMPLETED,
              type: PaymentType.DEBT_REPAYMENT,
              confirmedById: user.userId,
              confirmedAt: new Date(),
              recordedById: user.userId,
            }),
          );
          await this.postPaymentToLedger(manager, debtPayment, user.userId);

          await this.activityLogService.log(
            {
              orderId: order.id,
              activityType: OrderActivityType.DEBT_REPAID,
              performedById: user.userId,
              performedByRole: user.role,
              metadata: {
                amount: alloc.toFixed(2),
                paymentMethod: line.paymentMethod,
              },
            },
            manager,
          );

          allocations.push({ orderId: order.id, amount: alloc.toFixed(2) });
          lineLeft -= alloc;
          paidLeft -= alloc;
        }
      }

      // Qolgan kechish — FIFO bo‘yicha (kassir/admin, limit yo‘q)
      let waiveLeft = waive;
      const waived: { orderId: string; amount: string }[] = [];
      for (const order of orders) {
        if (waiveLeft <= 0.01) break;
        const pendingWaivers = await this.waiverRequests.sumPendingForOrder(
          manager,
          order.id,
        );
        const orderRemaining = this.waiverRequests.orderRemainingBalance(
          order,
          pendingWaivers,
        );
        if (orderRemaining <= 0.01) continue;

        const chunk = Math.min(orderRemaining, waiveLeft);
        if (chunk <= 0.01) continue;

        await this.waiverRequests.recordRepayWaiver(
          manager,
          order,
          chunk,
          waiveReason,
          user,
          waiveType,
        );
        waived.push({ orderId: order.id, amount: chunk.toFixed(2) });
        waiveLeft -= chunk;
      }

      if (waive > 0.01 && waiveLeft > 0.01) {
        throw new BadRequestException(
          `Kechishni to‘liq qo‘llab bo‘lmadi — qoldiq yetarli emas ` +
            `(so‘ralgan ${waive.toFixed(2)}, qo‘llanilmagan ${waiveLeft.toFixed(2)})`,
        );
      }

      // Kassada qarz to'landi — botdan ochilgan qarz havolasi qoldiqqa moslansin
      // (kamaytiriladi yoki yopiladi), mijoz ortiqcha to'lamasin.
      const touched = new Set([
        ...allocations.map((a) => a.orderId),
        ...waived.map((w) => w.orderId),
      ]);
      for (const order of orders) {
        if (touched.has(order.id)) {
          await this.fitClickLinksToBalance(manager, order, user);
        }
      }

      const newDebt = await this.recomputeCustomerDebt(manager, customerId);

      return {
        customerId,
        paid: (amount - Math.max(0, paidLeft)).toFixed(2),
        waived: (waive - Math.max(0, waiveLeft)).toFixed(2),
        debtBalance: newDebt,
        allocations,
      };
    });
  }

  /**
   * Tender qatorlarini tekshiradi va jami summani qaytaradi.
   *  • Har bir usul faqat bir marta (naqd+naqd emas, naqd+click bo'ladi).
   *  • Har bir qator summasi musbat.
   * Bo'sh massiv = to'lovsiz (jami 0).
   */
  private assertValidTenderLines(lines: TenderLineDto[]): number {
    const seen = new Set<string>();
    let sum = 0;
    for (const line of lines) {
      if (seen.has(line.paymentMethod)) {
        throw new BadRequestException(
          "Har bir to'lov usuli faqat bir marta ishlatilishi mumkin",
        );
      }
      seen.add(line.paymentMethod);
      if (!(line.amount > 0)) {
        throw new BadRequestException("To'lov summasi musbat bo'lishi kerak");
      }
      assertTenderLineReceipt(line);
      sum += line.amount;
    }
    return Number(sum.toFixed(2));
  }

  /**
   * Onlayn Click yoqilganda qo‘lda Click qatori yozilmasin —
   * alohida checkout (QR/havola) ishlatiladi; naqd tenderda qoladi.
   */
  private async assertManualClickAllowed(
    companyId: string,
    lines: { paymentMethod: PaymentMethod; placeId?: string }[],
  ): Promise<void> {
    // Kartaga o'tkazma — karta haqiqiy va faol bo'lsin.
    for (const l of lines) {
      if (l.paymentMethod === PaymentMethod.CLICK && l.placeId) {
        await this.ledgerService.assertCardTarget(this.dataSource.manager, companyId, l.placeId);
      }
    }
    // Onlayn Click yoqilgan korxonada qo'lda Click — KARTAGA o'tkazma ham —
    // taqiqlanadi: aks holda xodim onlayn to'lovni (avtomatik tasdiq, chek
    // shart emas) aylanib o'tib, pulni kartaga oldirishi mumkin bo'lardi.
    const hasClick = lines.some((l) => l.paymentMethod === PaymentMethod.CLICK);
    if (!hasClick) return;
    const provider = await this.onlinePay.provider(companyId);
    if (provider) {
      throw new BadRequestException(
        `${ONLINE_PROVIDER_NAME[provider]} onlayn yoqilgan — QR/havola orqali to‘lang. Naqdni alohida yozing.`,
      );
    }
  }

  /**
   * Tender qatorlaridan `Payment` yozuvlarini yaratadi (aralash to'lovda bir
   * nechta). Naqd qatorda chek saqlanmaydi.
   */
  private async createTenderPayments(
    manager: DataSource['manager'],
    opts: {
      order: Order;
      lines: TenderLineDto[];
      status: PaymentStatus;
      type?: PaymentType;
      collectedById?: string | null;
      recordedById?: string | null;
      confirmedById?: string | null;
      confirmedAt?: Date | null;
    },
  ): Promise<Payment[]> {
    // Kartaga o'tkazma — karta haqiqiy va faol bo'lsin (mijoz tanlagan karta).
    for (const line of opts.lines) {
      if (line.paymentMethod === PaymentMethod.CLICK && line.placeId) {
        await this.ledgerService.assertCardTarget(manager, opts.order.companyId, line.placeId);
      }
    }
    const rows = opts.lines.map((line) =>
      manager.create(Payment, {
        companyId: opts.order.companyId,
        orderId: opts.order.id,
        amount: line.amount.toFixed(2),
        paymentMethod: line.paymentMethod,
        status: opts.status,
        type: opts.type ?? PaymentType.ORDER,
        receiptUrl:
          line.paymentMethod === PaymentMethod.CASH
            ? null
            : (line.receiptUrl ?? null),
        placeId:
          line.paymentMethod === PaymentMethod.CLICK ? (line.placeId ?? null) : null,
        collectedById: opts.collectedById ?? null,
        recordedById: opts.recordedById ?? null,
        confirmedById: opts.confirmedById ?? null,
        confirmedAt: opts.confirmedAt ?? null,
      }),
    );
    const saved = await manager.save(rows);
    // COMPLETED yozuvlarni darhol defterga (PENDING → derive null, no-op).
    for (const p of saved) {
      await this.postPaymentToLedger(manager, p);
    }
    return saved;
  }

  /** Bildirishnoma uchun tender tafsilotini tayyorlaydi. */
  private tenderMeta(lines: TenderLineDto[]) {
    return lines.map((line) => ({
      method: line.paymentMethod,
      amount: line.amount.toFixed(2),
      hasReceipt:
        line.paymentMethod !== PaymentMethod.CASH && !!line.receiptUrl,
    }));
  }

  private async finalizePayment(
    manager: DataSource['manager'],
    order: Order,
    paid: number,
    user?: AuthUser,
    paymentMethod?: string,
    debtDueAt?: string,
  ) {
    order.paidAmount = (Number(order.paidAmount) + paid).toFixed(2);

    await this.activityLogService.log(
      {
        orderId: order.id,
        activityType: OrderActivityType.PAYMENT_RECEIVED,
        performedById: user?.userId ?? null,
        performedByRole: user?.role ?? null,
        metadata: {
          amount: paid.toFixed(2),
          paymentMethod: paymentMethod ?? null,
        },
      },
      manager,
    );

    // Aralash to'lovda bir buyurtmaga bir nechta to'lov bo'ladi. Buyurtmani
    // faqat boshqa kutilayotgan (PENDING) to'lov qolmaganda — ya'ni oxirgi qism
    // tasdiqlangach — YOPAMIZ (ORDER_CLOSED bir marta). Chaqiruvchi shu to'lovni
    // allaqachon COMPLETED qilib qo'ygan bo'lishi kerak.
    const otherPending = await manager.exists(Payment, {
      where: {
        orderId: order.id,
        companyId: order.companyId,
        status: PaymentStatus.PENDING,
      },
    });
    if (otherPending) {
      // Hali kutilayotgan qism bor: to'langan summani saqlab, qarzni yangilaymiz,
      // lekin buyurtmani hali yopmaymiz.
      await manager.save(order);
      await this.recomputeCustomerDebt(manager, order.customerId);
      return;
    }

    await this.closeAndRecordDebt(manager, order, user, debtDueAt);
  }

  /**
   * Buyurtmani yopadi (COMPLETED), tarixga yozadi va qolgan summa (agar bo'lsa)
   * mijoz qarziga aylanishini ta'minlaydi (qarz qayta hisoblanadi).
   * To'lovsiz ("qarzga qoldirish") va to'lov bilan yopishda ham ishlatiladi.
   * `debtDueAt` — qarz qolsa mijozning qaytarish va'da sanasi (ixtiyoriy).
   */
  async closeAndRecordDebt(
    manager: DataSource['manager'],
    order: Order,
    user?: AuthUser,
    debtDueAt?: string,
  ) {
    const pendingWaivers = await this.waiverRequests.sumPendingForOrder(
      manager,
      order.id,
    );
    const remaining = this.waiverRequests.orderRemainingBalance(
      order,
      pendingWaivers,
    );

    order.status = OrderLifecycleStatus.COMPLETED;
    order.completedAt ??= new Date();
    // Yopilish = mijozga topshirilgan; delivered_at bo‘sh qolmasin.
    const firstDelivery = !order.deliveredAt;
    order.deliveredAt ??= order.completedAt;
    if (firstDelivery) {
      await this.payrollService.freezeOrderDeliveryPercent(order);
    }
    await manager.save(order);

    await this.activityLogService.log(
      {
        orderId: order.id,
        activityType: OrderActivityType.ORDER_CLOSED,
        performedById: user?.userId ?? null,
        performedByRole: user?.role ?? null,
        metadata: {
          totalAmount: order.totalAmount,
          paidAmount: order.paidAmount,
          waivedAmount: order.waivedAmount,
          debt: remaining > 0 ? remaining.toFixed(2) : '0',
          debtDueAt: remaining > 0 ? (debtDueAt ?? null) : null,
        },
      },
      manager,
    );

    // Qarz balansi buyurtmalardan qayta hisoblanadi (yagona manba)
    await this.recomputeCustomerDebt(manager, order.customerId);

    // Qarz qolsa va va'da sanasi berilgan bo'lsa — mijozga yozamiz (audit bilan)
    if (remaining > 0 && debtDueAt) {
      await this.applyCustomerDebtDue(
        manager,
        order.customerId,
        new Date(debtDueAt),
        {
          actor: user,
          source: 'order_close',
          orderId: order.id,
        },
      );
    }
  }

  /**
   * Mijoz qaytarish sanasini yangilaydi (faqat o‘zgarsa) va domain auditga yozadi.
   */
  private async applyCustomerDebtDue(
    manager: DataSource['manager'],
    customerId: string,
    nextDue: Date | null,
    opts: {
      actor?: AuthUser | null;
      source: 'order_close' | 'debt_cleared';
      orderId?: string;
    },
  ): Promise<void> {
    const customer = await manager.findOne(Customer, {
      where: { id: customerId },
      select: ['id', 'debtDueAt'],
    });
    if (!customer) return;

    const prev = customer.debtDueAt;
    const same =
      (prev == null && nextDue == null) ||
      (prev != null &&
        nextDue != null &&
        prev.getTime() === nextDue.getTime());
    if (same) return;

    await manager.update(Customer, { id: customerId }, { debtDueAt: nextDue });

    await this.domainAudit.record(
      {
        entityType: DomainAuditEntityType.CUSTOMER,
        entityId: customerId,
        action: DomainAuditAction.UPDATE,
        actor: opts.actor,
        note: 'debt_due',
        snapshot: {
          before: { debtDueAt: prev?.toISOString() ?? null },
          after: { debtDueAt: nextDue?.toISOString() ?? null },
          source: opts.source,
          ...(opts.orderId ? { orderId: opts.orderId } : {}),
        },
      },
      manager,
    );
  }

  /** Korxona sozlamalarini (kechish chegaralari uchun) yuklaydi. */
  private async getCompanySettings(
    manager: DataSource['manager'],
    companyId: string,
  ): Promise<Company> {
    const company = await manager.findOne(Company, {
      where: { id: companyId },
    });
    if (!company) {
      throw new NotFoundException('Korxona topilmadi');
    }
    return company;
  }

  /** Tasdiqlash/rad etishdan keyin mijoz qarzini yangilash. */
  async refreshCustomerDebt(customerId: string): Promise<void> {
    await this.dataSource.transaction((manager) =>
      this.recomputeCustomerDebt(manager, customerId),
    );
  }

  /**
   * Mijozning qarz balansini uning buyurtmalaridan qayta hisoblaydi:
   * debtBalance = Σ (yopilgan buyurtmalar bo'yicha total − paid − waived − pending kechish).
   * paidAmount ga haydovchi yig'gan (PENDING) summalar ham kiradi — ular
   * mijoz qarzi emas, haydovchi → kassa majburiyati.
   */
  private async recomputeCustomerDebt(
    manager: DataSource['manager'],
    customerId: string,
  ): Promise<string> {
    // Mijoz qatori yig'indidan OLDIN qulflanadi: ikki buyurtmasi bir vaqtda
    // yopilsa har biri ikkinchisini ko'rmay, qarzning bir qismini yo'qotardi.
    await manager.findOne(Customer, {
      where: { id: customerId },
      select: { id: true },
      lock: { mode: 'for_no_key_update' },
    });
    const pendingSub = this.waiverRequests.recomputeCustomerDebtSql();
    const row = await manager
      .createQueryBuilder(Order, 'o')
      .select(
        `COALESCE(SUM(GREATEST(
          CAST(o.total_amount AS DECIMAL)
          - CAST(o.paid_amount AS DECIMAL)
          - CAST(o.waived_amount AS DECIMAL)
          - ${pendingSub}, 0)), 0)`,
        'debt',
      )
      .where('o.customer_id = :customerId', { customerId })
      .andWhere('o.status = :status', {
        status: OrderLifecycleStatus.COMPLETED,
      })
      .getRawOne<{ debt: string }>();

    const debt = Number(row?.debt ?? 0).toFixed(2);
    // Qarz to'liq to'langanda va'da sanasi ham tozalanadi
    if (Number(debt) <= 0) {
      const customer = await manager.findOne(Customer, {
        where: { id: customerId },
        select: ['id', 'debtDueAt'],
      });
      const prevDue = customer?.debtDueAt ?? null;
      await manager.update(
        Customer,
        { id: customerId },
        { debtBalance: debt, debtDueAt: null },
      );
      if (prevDue) {
        await this.domainAudit.record(
          {
            entityType: DomainAuditEntityType.CUSTOMER,
            entityId: customerId,
            action: DomainAuditAction.UPDATE,
            note: 'debt_due',
            snapshot: {
              before: { debtDueAt: prevDue.toISOString() },
              after: { debtDueAt: null },
              source: 'debt_cleared',
            },
          },
          manager,
        );
      }
    } else {
      await manager.update(
        Customer,
        { id: customerId },
        { debtBalance: debt },
      );
    }
    return debt;
  }

  /** Tranzaksiyadan tashqari chaqirish uchun (masalan yetkazish yakunlangach). */
  async syncCustomerDebt(customerId: string): Promise<string> {
    // Tranzaksiya shart: mijoz qulfi yig'indi yozilguncha turishi kerak.
    return this.dataSource.transaction((manager) =>
      this.recomputeCustomerDebt(manager, customerId),
    );
  }

  // --- Onlayn Click (korxona merchant) ------------------------------------

  /**
   * Buyurtma uchun Click havola/QR. PENDING to‘lov yaratiladi; paidAmount
   * Complete webhook’da oshadi (pul hali kelmagan).
   * `asAdvance` — olib kelish avansi (type ADVANCE).
   *
   * `actor = null` — mijozning O'ZI (Telegram botdan) to'laydi. Unga faqat
   * qoldiqni to'lash ochiq: avans summasini xodim mijoz bilan kelishadi.
   */
  async createOrderClickCheckout(
    orderId: string,
    dto: OrderClickCheckoutDto,
    actor: AuthUser | null,
    opts: {
      returnUrl?: string | null;
      /**
       * Mijoz botda «Hammasini to'lash» ni ATAYLAB tanladi: ochiq (hali
       * to'lanmayotgan) havola butun qoldiqqa almashtiriladi. Bu tanlovsiz
       * mijoz xodim belgilagan summani o'zgartira olmaydi.
       */
      customerFullBalance?: boolean;
    } = {},
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const provider = await this.onlinePay.provider(companyId);
    if (!provider) {
      throw new BadRequestException(
        'Onlayn to‘lov yoqilmagan yoki sozlanmagan',
      );
    }
    const payUrl = await this.onlinePay.payUrlBuilder(companyId);
    const linkFor = (row: Payment, returnUrl: string | null): string => {
      const url = payUrl(row, returnUrl);
      if (!url) throw new BadRequestException('To‘lov havolasini ochib bo‘lmadi');
      return url;
    };
    const asAdvance = Boolean(dto.asAdvance);

    return this.dataSource.transaction(async (manager) => {
      await this.lockOrderRow(manager, orderId, companyId);
      const order = await manager.findOne(Order, {
        where: { id: orderId, companyId },
        relations: ['customer', 'items', 'items.service'],
      });
      if (!order) {
        throw new NotFoundException('Buyurtma topilmadi');
      }

      if (asAdvance) {
        if (!actor) {
          throw new BadRequestException('Avans faqat xodim orqali olinadi');
        }
        await this.assertAdvanceCollectionWindow(order, actor, companyId);
        if (!order.items.length) {
          throw new BadRequestException('Avval mijoz buyumlarini kiriting');
        }
        if (order.pickupInVanAt) {
          throw new BadRequestException(
            'Buyumlar mashinada — avans uchun avval mashinadan qaytaring',
          );
        }
      }

      const pendingWaivers = await this.waiverRequests.sumPendingForOrder(
        manager,
        order.id,
      );
      const remaining = this.waiverRequests.orderRemainingBalance(
        order,
        pendingWaivers,
      );
      // BITTA HAVOLA qoidasi: buyurtmada mijoz to'lay oladigan havola bitta.
      // Prepare YO'Q havola (turi qanday bo'lmasin — avans ham, yakuniy ham)
      // yangisi bilan ALMASHTIRILADI, ya'ni joy egallamaydi. Faqat mijoz HOZIR
      // to'layotgani (Prepare bor) band. Ilgari boshqa turdagi havola band
      // sanalardi: yetkazishda ochiq avans havolasi bo'lsa yakuniy havola
      // qoldiqdan kam chiqar va mijoz IKKITA havolani to'lashi kerak bo'lardi.
      const onlinePending = await manager
        .createQueryBuilder(Payment, 'p')
        .where('p.order_id = :orderId', { orderId: order.id })
        .andWhere('p.company_id = :companyId', { companyId })
        .andWhere('p.status = :status', { status: PaymentStatus.PENDING })
        .andWhere('p.external_provider IN (:...provs)', {
          provs: [...ONLINE_PAY_PROVIDERS],
        })
        .getMany();
      const paymentType = asAdvance ? PaymentType.ADVANCE : PaymentType.ORDER;
      const replaceable = onlinePending.filter(
        (p) => p.externalPrepareId == null,
      );
      // Korxona tizimni almashtirgan (Click → Rahmat yoki aksi): ochilmagan
      // so'rov yangi tizimga o'tadi, kelishilgan summa va turi saqlanadi. Eski
      // havola shu zahoti ishlamay qoladi — bir buyurtmaga ikki yo'l bo'lmasin.
      for (const row of replaceable) {
        if (row.externalProvider === provider) continue;
        this.moveLinkTo(row, provider);
        await manager.save(row);
      }
      const reserved = onlinePending
        .filter((p) => p.externalPrepareId != null)
        .reduce((s, p) => s + Number(p.amount), 0);
      const available = Math.max(0, remaining - reserved);

      // MIJOZ (aktor yo'q) ochiq havolani O'ZGARTIRMAYDI — uni AYNAN oladi.
      // Summani faqat xodim belgilaydi: u mijoz bilan kelishuv («20 000
      // Click, qolgani naqd»). Ilgari botdagi «To'lash» shu yozuvni butun
      // qoldiqqa qayta yozardi: haydovchining QR'i Click'da summa mos
      // kelmagani uchun rad etilar, kelishuv esa jimgina buzilardi. Qaror
      // shu yerda (qulf ostida), ya'ni botning ikkala tugmasi ham, bir
      // vaqtda kelgan so'rovlar ham bitta havolaga tushadi.
      if (!actor && !opts.customerFullBalance && replaceable.length > 0) {
        const current = [...replaceable].sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        )[0];
        return {
          paymentId: current.id,
          orderId: order.id,
          amount: current.amount,
          paymentUrl: linkFor(current, opts.returnUrl ?? null),
          provider,
        };
      }

      const amount = dto.amount ?? available;
      if (!(amount > 0)) {
        throw new BadRequestException('To‘lov summasi yo‘q');
      }
      // Avans: jami hali noma'lum (o‘lchash kutilyapti) — erkin summa.
      // Yakuniy to‘lov: har doim qoldiqdan oshmasin.
      if (asAdvance) {
        this.assertAdvanceWithinTotal(order, amount);
        if (
          this.isOrderPricingFinalized(order) &&
          amount > available + 0.01
        ) {
          throw new BadRequestException(
            `To‘lov summasi qoldiqdan (${available.toFixed(2)}) oshmasligi kerak`,
          );
        }
      } else if (amount > available + 0.01) {
        throw new BadRequestException(
          `To‘lov summasi qoldiqdan (${available.toFixed(2)}) oshmasligi kerak`,
        );
      }
      const amountStr = amount.toFixed(2);

      // Shu turdagi ochilmagan havola qayta ishlatiladi (id o'zgarmaydi —
      // botdagi tugma va kartadagi QR shu yozuvga bog'langan).
      const reusable = replaceable.find((row) => row.type === paymentType);

      let payment: Payment;
      /** Bildirishnoma: yangi havola / summa o‘zgarishi (bekor EMAS). */
      let linkChange: 'none' | 'created' | 'edited' = 'none';
      let previousAmount: string | null = null;

      if (reusable) {
        if (Math.abs(Number(reusable.amount) - amount) > 0.01) {
          previousAmount = reusable.amount;
          reusable.amount = amountStr;
          reusable.recordedById = actor?.userId ?? null;
          payment = await manager.save(reusable);
          linkChange = 'edited';
        } else {
          payment = reusable;
        }
      } else {
        if (asAdvance) linkChange = 'created';
        payment = await manager.save(
          manager.create(Payment, {
            companyId,
            orderId: order.id,
            amount: amountStr,
            paymentMethod: ONLINE_PROVIDER_METHOD[provider],
            type: paymentType,
            status: PaymentStatus.PENDING,
            externalProvider: provider,
            recordedById: actor?.userId ?? null,
            collectedById: null,
            receiptUrl: null,
          }),
        );
      }

      // Qolgan ochilmagan havolalar (boshqa turdagisi ham) yopiladi — mijozda
      // doim BITTA to'g'ri havola. Jurnalda «almashtirildi» deb turadi.
      for (const row of replaceable) {
        if (row.id === payment.id) continue;
        row.status = PaymentStatus.REJECTED;
        await manager.save(row);
        await this.activityLogService.log(
          {
            orderId: order.id,
            activityType: OrderActivityType.PAYMENT_COLLECTED_BY_DRIVER,
            performedById: actor?.userId ?? null,
            performedByRole: actor?.role ?? 'customer',
            metadata: {
              amount: row.amount,
              paymentMethod: row.paymentMethod,
              advance: row.type === PaymentType.ADVANCE,
              onlineClick: true,
              cancelled: true,
              replaced: true,
              paymentId: row.id,
            },
          },
          manager,
        );
      }

      const frontendUrl =
        this.config.get<string>('FRONTEND_URL')?.trim().replace(/\/+$/, '') ||
        null;
      // Mijoz botdan to'lasa — botga qaytadi, xodim sahifasiga emas.
      const returnUrl =
        opts.returnUrl !== undefined
          ? opts.returnUrl
          : frontendUrl
            ? `${frontendUrl}/orders/${order.id}?clickPaid=1`
            : null;

      const paymentUrl = linkFor(payment, returnUrl);

      if (linkChange !== 'none') {
        await this.activityLogService.log(
          {
            orderId: order.id,
            activityType: OrderActivityType.PAYMENT_COLLECTED_BY_DRIVER,
            performedById: actor?.userId ?? null,
            performedByRole: actor?.role ?? 'customer',
            metadata: {
              amount: payment.amount,
              ...(previousAmount != null ? { oldAmount: previousAmount } : {}),
              paymentMethod: payment.paymentMethod,
              advance: asAdvance,
              onlineClick: true,
              ...(linkChange === 'edited' ? { edited: true } : {}),
              ...(linkChange === 'created' ? { onlineLinkCreated: true } : {}),
            },
          },
          manager,
        );
      }

      return {
        paymentId: payment.id,
        orderId: order.id,
        amount: payment.amount,
        paymentUrl,
        provider,
      };
    });
  }

  async findClickPayment(paymentId: string): Promise<Payment | null> {
    return this.paymentRepo.findOne({
      where: {
        id: paymentId,
        paymentMethod: PaymentMethod.CLICK,
        externalProvider: 'click',
      },
      relations: ['order'],
    });
  }

  async findClickPendingPayment(paymentId: string): Promise<Payment | null> {
    const payment = await this.findClickPayment(paymentId);
    if (!payment || payment.status !== PaymentStatus.PENDING) return null;
    return payment;
  }

  async markClickPrepared(
    paymentId: string,
    clickTransId: string,
  ): Promise<string> {
    return this.dataSource.transaction(async (manager) => {
      const payment = await manager.findOne(Payment, {
        where: { id: paymentId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!payment || payment.externalProvider !== 'click') {
        throw new NotFoundException('To‘lov topilmadi');
      }
      if (payment.status !== PaymentStatus.PENDING) {
        throw new BadRequestException('To‘lov pending emas');
      }
      if (payment.externalPrepareId != null) {
        return String(payment.externalPrepareId);
      }
      const prepareId = nextClickPrepareId();
      payment.externalPrepareId = prepareId;
      payment.externalId = String(clickTransId);
      await manager.save(payment);
      return prepareId;
    });
  }

  async cancelClickPending(paymentId: string): Promise<void> {
    const payment = await this.paymentRepo.findOne({ where: { id: paymentId } });
    if (!payment || payment.externalProvider !== 'click') return;
    if (payment.status !== PaymentStatus.PENDING) return;
    if (payment.externalPrepareId != null) return;
    payment.status = PaymentStatus.REJECTED;
    await this.paymentRepo.save(payment);
  }

  /**
   * To‘lovsiz (qarzga) yopishda ochiq yakuniy Click havolasini yopadi.
   *
   * Aks holda: qarz yoziladi-yu, havola ishlayveradi — mijoz to‘lasa
   * paidAmount oshadi (qarz tushadi), lekin xodim «hammasi qarz» deb
   * o‘ylagan edi. Prepare BOR qator tegilmaydi — mijoz Click’da
   * to‘layotgan bo‘lishi mumkin, webhook qarzni tozalasin.
   */
  private async cancelUnpreparedOnlineOrderClicks(
    manager: DataSource['manager'],
    orderId: string,
    companyId: string,
    user: AuthUser | null | undefined,
    reason: 'debt' | 'closed',
  ): Promise<number> {
    const rows = await manager.find(Payment, {
      where: {
        orderId,
        companyId,
        status: PaymentStatus.PENDING,
        // Avans havolasi ham: buyurtma yopilgach u «ikkinchi yo'l» bo'lib
        // qolardi (ilgari faqat yakuniy havola yopilardi).
        externalProvider: In([...ONLINE_PAY_PROVIDERS]),
      },
    });
    let cancelled = 0;
    for (const payment of rows) {
      if (payment.externalPrepareId != null) continue;
      payment.status = PaymentStatus.REJECTED;
      await manager.save(payment);
      cancelled += 1;
      await this.activityLogService.log(
        {
          orderId,
          activityType: OrderActivityType.PAYMENT_COLLECTED_BY_DRIVER,
          performedById: user?.userId ?? null,
          performedByRole: user?.role ?? null,
          metadata: {
            amount: payment.amount,
            paymentMethod: payment.paymentMethod,
            advance: payment.type === PaymentType.ADVANCE,
            cancelled: true,
            onlineClick: true,
            ...(reason === 'debt' ? { closedAsDebt: true } : { orderClosed: true }),
            paymentId: payment.id,
            recordedById: payment.recordedById,
          },
        },
        manager,
      );
    }
    return cancelled;
  }

  /**
   * Click webhook va cron SO'ROV KONTEKSTISIZ keladi (foydalanuvchi yo'q),
   * defter va buyurtma jurnali esa korxonani kontekstdan oladi
   * (`requireCompanyId`). Ilgari shu sababdan onlayn to'lov «Complete»
   * bosqichida yiqilar, Click'ka `UPDATE_FAILED` ketar va Click
   * tranzaksiyani bekor qilardi; muddati o'tgan havolalarni yopadigan cron
   * ham har 10 daqiqada xato berardi. Kontekst TO'LOVNING korxonasi bilan
   * beriladi: super admin kabi boshqa korxonadagi foydalanuvchi chaqirsa
   * ham yozuv to'g'ri korxonaga tushsin (aktyor saqlanadi).
   */
  private withPaymentTenant<T>(
    companyId: string,
    fn: () => Promise<T>,
  ): Promise<T> {
    const store = TenantContext.getStore();
    if (store?.companyId === companyId) return fn();
    return TenantContext.run(
      { ...(store ?? { userId: 'system', role: 'system' }), companyId },
      fn,
    );
  }

  private async clickPaymentCompanyId(paymentId: string): Promise<string | null> {
    const row = await this.paymentRepo.findOne({
      where: { id: paymentId },
      select: { id: true, companyId: true },
    });
    return row?.companyId ?? null;
  }

  /**
   * Click Complete — to‘lovni COMPLETED qiladi, paidAmount oshiradi, defter.
   */
  async confirmClickPayment(
    paymentId: string,
    clickTransId: string,
  ): Promise<void> {
    const companyId = await this.clickPaymentCompanyId(paymentId);
    if (!companyId) {
      throw new NotFoundException('To‘lov topilmadi');
    }
    await this.withPaymentTenant(companyId, () => this.dataSource.transaction(async (manager) => {
      // Avval buyurtma, keyin to'lov — hamma pul yo'lida qulf tartibi bir xil,
      // aks holda qaytarish bilan bir vaqtda ikkalasi bir-birini kutib qolardi.
      const ref = await manager.findOne(Payment, {
        where: { id: paymentId },
        select: { id: true, orderId: true },
      });
      if (!ref) throw new NotFoundException('To‘lov topilmadi');
      await this.lockOrderRow(manager, ref.orderId, companyId);
      // RELATSIYASIZ: `relations: ['order']` LEFT JOIN qo'shadi, Postgres esa
      // outer join ustida `FOR UPDATE` ni rad etadi («cannot be applied to
      // the nullable side of an outer join»). Shu sababdan Complete har doim
      // yiqilar, Click'ka `UPDATE_FAILED` ketar va to'lov bekor bo'lardi.
      const payment = await manager.findOne(Payment, {
        where: { id: paymentId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!payment || payment.externalProvider !== 'click') {
        throw new NotFoundException('To‘lov topilmadi');
      }
      if (payment.status === PaymentStatus.COMPLETED) {
        return;
      }
      if (payment.status !== PaymentStatus.PENDING) {
        throw new BadRequestException('To‘lov pending emas');
      }

      await this.completeOnlinePayment(manager, payment, companyId, String(clickTransId));
    }));
  }

  /**
   * Onlayn pul tushdi: to'lov yopiladi, buyurtma va daftar yangilanadi. Click ham,
   * Rahmat ham shu yerdan o'tadi. Chaqiruvchi buyurtma va to'lovni QULFLAGAN.
   */
  private async completeOnlinePayment(
    manager: DataSource['manager'],
    payment: Payment,
    companyId: string,
    externalId: string,
  ): Promise<void> {
    payment.status = PaymentStatus.COMPLETED;
    payment.externalId = externalId;
    payment.confirmedAt = new Date();
    // Yangi bosqich: to'langandan keyin Rahmat holati bir marta qayta so'raladi.
    payment.externalCheckedAt = null;
    payment.externalIssue = null;
    await manager.save(payment);

    const fresh = await manager.findOne(Order, {
      where: { id: payment.orderId, companyId },
      relations: ['customer'],
    });
    if (!fresh) {
      throw new NotFoundException('Buyurtma topilmadi');
    }

    const paid = Number(payment.amount);
    fresh.paidAmount = (Number(fresh.paidAmount) + paid).toFixed(2);
    await manager.save(fresh);

    await this.postPaymentToLedger(manager, payment);

    await this.activityLogService.log(
      {
        orderId: fresh.id,
        activityType: OrderActivityType.PAYMENT_RECEIVED,
        performedById: null,
        performedByRole: null,
        metadata: {
          amount: payment.amount,
          paymentMethod: payment.paymentMethod,
          onlineClick: true,
          advance: payment.type === PaymentType.ADVANCE,
          paymentId: payment.id,
          ...(payment.externalProvider === 'click'
            ? { clickTransId: externalId }
            : { externalId }),
          // Kartani yangilash uchun havolani ochgan xodimga ham xabar.
          recordedById: payment.recordedById,
        },
      },
      manager,
    );

    await this.recomputeCustomerDebt(manager, fresh.customerId);
  }

  /** Ochilmagan so'rovni boshqa tizimga o'tkazadi (summa va turi o'zgarmaydi). */
  private moveLinkTo(row: Payment, provider: OnlinePayProvider): void {
    row.externalProvider = provider;
    row.paymentMethod = ONLINE_PROVIDER_METHOD[provider];
    row.externalId = null;
    row.externalUrl = null;
    row.externalAmount = null;
    row.externalExpiresAt = null;
  }

  /**
   * Rahmat «pul yechildi» dedi — qabul qilamizmi? Click'dagi Prepare bu yerda yo'q:
   * javobimiz pulning taqdirini hal qiladi, shuning uchun tekshiruv ham, yozish ham
   * BITTA qulf ostida. `ok: false` — Rahmat pulni mijozga qaytaradi. Kutilmagan
   * xato esa otiladi (500): rad javobi emas, Rahmat xabarni takrorlashi mumkin.
   */
  async settleRahmatPayment(input: {
    paymentId: string;
    uuid: string;
    /** Rahmat yechgan summa, tiyinda. */
    tiyin: number;
  }): Promise<{ ok: true } | { ok: false; reason: RahmatRefusal }> {
    const companyId = await this.clickPaymentCompanyId(input.paymentId);
    if (!companyId) return { ok: false, reason: 'not_found' };
    return this.withPaymentTenant(companyId, () =>
      this.dataSource.transaction(async (manager) => {
        const ref = await manager.findOne(Payment, {
          where: { id: input.paymentId },
          select: { id: true, orderId: true },
        });
        if (!ref) return { ok: false as const, reason: 'not_found' as const };
        await this.lockOrderRow(manager, ref.orderId, companyId);
        const payment = await manager.findOne(Payment, {
          where: { id: input.paymentId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!payment || payment.externalProvider !== 'rahmat') {
          return { ok: false as const, reason: 'not_found' as const };
        }
        if (payment.status === PaymentStatus.COMPLETED) {
          // Takroriy xabar — o'sha `uuid`. Boshqasi: mijoz ikkinchi hisobni ham to'lagan.
          return payment.externalId === input.uuid
            ? { ok: true as const }
            : { ok: false as const, reason: 'already_paid' as const };
        }
        if (payment.status !== PaymentStatus.PENDING) {
          return { ok: false as const, reason: 'closed' as const };
        }
        if (Math.round(Number(payment.amount) * 100) !== input.tiyin) {
          return { ok: false as const, reason: 'amount' as const };
        }
        const order = await manager.findOne(Order, {
          where: { id: payment.orderId, companyId },
          relations: ['items', 'items.service'],
        });
        if (!order) return { ok: false as const, reason: 'not_found' as const };
        if (this.onlineLinkTarget(payment, order).target !== Number(payment.amount)) {
          return { ok: false as const, reason: 'closed' as const };
        }
        await this.completeOnlinePayment(manager, payment, companyId, input.uuid);
        return { ok: true as const };
      }),
    );
  }

  /**
   * Mijoz HOZIR to'layotgan Click (Prepare bor, Complete yo'q) summasi
   * `room` dan (qoldiq − shu yozuvdagi naqd) oshsa rad etadi: aks holda
   * naqd va Click ikkalasi tushib, mijoz ortiqcha to'lardi.
   */
  private async assertPreparedClickFits(
    manager: DataSource['manager'],
    orderId: string,
    companyId: string,
    room: number,
  ): Promise<void> {
    const prepared = await manager.find(Payment, {
      where: {
        orderId,
        companyId,
        status: PaymentStatus.PENDING,
        externalProvider: 'click',
        externalPrepareId: Not(IsNull()),
      },
    });
    const sum = prepared.reduce((s, p) => s + Number(p.amount), 0);
    if (sum > Math.max(0, room) + 0.01) {
      throw new BadRequestException(
        `Mijoz hozir Click orqali ${sum.toFixed(2)} to‘layapti — ` +
          'naqd summasi u bilan birga qoldiqdan oshmasin. Click to‘lovi tugashini kuting.',
      );
    }
  }

  /**
   * Naqd avans yozilgach OCHIQ Click havolalari qoldiqqa moslanadi — havola
   * jimgina yopilib qolmasin (haydovchi mijozga bergan havola sababsiz
   * ishlamay qolardi). Mijoz havolani hali OCHMAGAN bo'lsa (Prepare yo'q)
   * summasi qoldiqqa QISQARTIRILADI, qoldiq qolmasa yopiladi. Ochgan bo'lsa
   * naqd RAD ETILADI: pul ayni paytda Click'da olinayotgan bo'lishi mumkin.
   * Narx hali noma'lum avans erkin — tegilmaydi (avans qoidasi bilan bir xil).
   * Natija mijozga qaytadi: ekran «havola summasi tushirildi» deb aytadi.
   */
  private async fitClickLinksToBalance(
    manager: DataSource['manager'],
    order: Order,
    actor: AuthUser,
  ): Promise<ClickLinkFit[]> {
    if (!this.isOrderPricingFinalized(order)) return [];
    const links = await manager.find(Payment, {
      where: {
        orderId: order.id,
        companyId: order.companyId,
        status: PaymentStatus.PENDING,
        externalProvider: In([...ONLINE_PAY_PROVIDERS]),
      },
      order: { createdAt: 'ASC' },
      lock: { mode: 'pessimistic_write' },
    });
    if (links.length === 0) return [];

    const pendingWaivers = await this.waiverRequests.sumPendingForOrder(
      manager,
      order.id,
    );
    let room = this.waiverRequests.orderRemainingBalance(order, pendingWaivers);
    // Mijoz ochgan havolalar o'zgartirilmaydi — joy avval ularga.
    for (const link of links) {
      if (link.externalPrepareId == null) continue;
      room -= Number(link.amount);
      if (room < -0.01) {
        throw new BadRequestException(
          'Mijoz Click havolasini ochgan — naqd summasi qoldiqdan oshmasin. ' +
            'Avval Click to‘lovi tugashini kuting.',
        );
      }
    }

    const fits: ClickLinkFit[] = [];
    for (const link of links) {
      if (link.externalPrepareId != null) continue;
      const amount = Number(link.amount);
      if (amount <= room + 0.01) {
        room -= amount;
        continue;
      }
      const from = link.amount;
      const next = Math.max(0, room);
      if (next > 0.01) {
        link.amount = next.toFixed(2);
        room = 0;
      } else {
        link.status = PaymentStatus.REJECTED;
      }
      await manager.save(link);
      const closed = link.status === PaymentStatus.REJECTED;
      fits.push({ paymentId: link.id, from, to: closed ? null : link.amount });
      await this.activityLogService.log(
        {
          orderId: order.id,
          activityType: OrderActivityType.PAYMENT_COLLECTED_BY_DRIVER,
          performedById: actor.userId,
          performedByRole: actor.role,
          metadata: {
            amount: closed ? from : link.amount,
            ...(closed ? {} : { oldAmount: from }),
            paymentMethod: link.paymentMethod,
            advance: link.type === PaymentType.ADVANCE,
            onlineClick: true,
            fittedToCash: true,
            ...(closed ? { cancelled: true } : { edited: true }),
            paymentId: link.id,
          },
        },
        manager,
      );
    }
    return fits;
  }

  /**
   * Ochiq Click havolalarini buyurtma holatiga moslaydi (har daqiqa).
   * Havolaning MUDDATI YO'Q — u BUYURTMA HAYOTI bilan yashaydi. Ilgari avval
   * 60 daqiqa (korxona sozlamasi), keyin 7 kun bilan yopilardi: gilam sexda
   * uzoq tursa mijozga berilgan avans havolasi sababsiz ishlamay qolardi.
   * Endi «buyurtmada doim BITTA to'g'ri havola» qoidasi:
   * - buyurtma bekor yoki yopilgan (avans havolasi) — yopiladi;
   * - havola qoldiqdan katta — QOLDIQQA KAMAYTIRILADI, qoldiq 0 — yopiladi;
   * - Prepare bo'lgan qator TEGILMAYDI (pul olinayotgan bo'lishi mumkin).
   * Ortiqcha to'lovning oxirgi himoyasi — Prepare'dagi o'sha tekshiruv
   * (`reconcileClickLink`).
   */
  async expireStaleClickPayments(
    now = new Date(),
  ): Promise<{ cancelled: number; unresolved: number }> {
    let cancelled = 0;
    let unresolved = 0;
    const stuckMs = CLICK_PREPARE_STUCK_DAYS * 86_400_000;
    const BATCH = 300;
    // Kamida 1 daqiqa kutamiz — webhook hali yo‘lda bo‘lishi mumkin.
    // Muddat yo'qligi sababli ro'yxat o'sib boradi — sahifalab o'qiymiz.
    let cursor: Date | null = null;
    for (;;) {
      const batch = await this.paymentRepo.find({
        where: {
          status: PaymentStatus.PENDING,
          externalProvider: In([...ONLINE_PAY_PROVIDERS]),
          createdAt: LessThan(
            cursor ?? new Date(now.getTime() - 60_000),
          ),
        },
        order: { createdAt: 'DESC' },
        take: BATCH,
      });
      for (const row of batch) {
        if (row.externalPrepareId != null) {
          if (now.getTime() - row.createdAt.getTime() >= stuckMs) unresolved += 1;
          continue;
        }
        const outcome = await this.withPaymentTenant(row.companyId, () =>
          this.reconcileClickLink(row.id),
        );
        if (outcome !== 'ok') cancelled += 1;
      }
      if (batch.length < BATCH) break;
      cursor = batch[batch.length - 1].createdAt;
    }
    return { cancelled, unresolved };
  }

  /**
   * Havola buyurtma holatiga mosmi: `ok` — o'zgarmadi; `shrunk` — summasi
   * qoldiqqa kamaytirildi; `closed` — yopildi. Click Prepare'da ham
   * chaqiriladi: `ok` bo'lmasa o'sha to'lov rad etiladi (ortiqcha to'lov
   * bo'lmasin), mijoz esa botdan amaldagi havolani oladi.
   */
  async reconcileClickLink(
    paymentId: string,
  ): Promise<'ok' | 'shrunk' | 'closed'> {
    const payment = await this.paymentRepo.findOne({ where: { id: paymentId } });
    if (!payment || payment.status !== PaymentStatus.PENDING) return 'ok';
    if (payment.externalPrepareId != null) return 'ok';
    const order = await this.orderRepo.findOne({
      where: { id: payment.orderId },
      relations: ['items', 'items.service'],
    });
    if (!order) return 'ok';

    const { target, orderClosed } = this.onlineLinkTarget(payment, order);
    if (target === Number(payment.amount)) return 'ok';

    // Webhook so'rov kontekstisiz keladi — jurnal korxonani kontekstdan oladi.
    return this.withPaymentTenant(payment.companyId, () =>
      this.applyClickLinkChange(payment.id, target, orderClosed),
    );
  }

  /** Ochiq havola summasi qancha BO'LISHI kerak; `null` — to'lanadigan narsa yo'q. */
  private onlineLinkTarget(
    payment: Payment,
    order: Order,
  ): { target: number | null; orderClosed: boolean } {
    const amount = Number(payment.amount);
    const orderClosed =
      order.status === OrderLifecycleStatus.CANCELLED ||
      (order.status === OrderLifecycleStatus.COMPLETED &&
        payment.type === PaymentType.ADVANCE);
    if (orderClosed) return { target: null, orderClosed };
    if (this.isOrderPricingFinalized(order)) {
      const remaining = this.waiverRequests.orderRemainingBalance(order);
      if (amount > remaining + 0.01) {
        return { target: remaining > 0.01 ? remaining : null, orderClosed };
      }
    }
    return { target: amount, orderClosed };
  }

  /** Bitta PENDING Click — qulf bilan kamaytirish yoki yopish + jurnal. */
  private async applyClickLinkChange(
    paymentId: string,
    target: number | null,
    orderClosed: boolean,
  ): Promise<'ok' | 'shrunk' | 'closed'> {
    return this.dataSource.transaction(async (manager) => {
      const payment = await manager.findOne(Payment, {
        where: { id: paymentId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!payment || !isOnlineProvider(payment.externalProvider)) return 'ok';
      if (payment.status !== PaymentStatus.PENDING) return 'ok';
      // Race: webhook Prepare yozgan bo‘lishi mumkin.
      if (payment.externalPrepareId != null) return 'ok';

      const from = payment.amount;
      if (target == null) {
        payment.status = PaymentStatus.REJECTED;
      } else {
        payment.amount = target.toFixed(2);
      }
      await manager.save(payment);
      const closed = target == null;

      await this.activityLogService.log(
        {
          orderId: payment.orderId,
          activityType: OrderActivityType.PAYMENT_COLLECTED_BY_DRIVER,
          performedById: null,
          performedByRole: null,
          metadata: {
            amount: closed ? from : payment.amount,
            ...(closed ? {} : { oldAmount: from }),
            paymentMethod: payment.paymentMethod,
            advance: payment.type === PaymentType.ADVANCE,
            onlineClick: true,
            ...(closed
              ? { cancelled: true, ...(orderClosed ? { orderClosed: true } : { notPayable: true }) }
              : { edited: true, fittedToBalance: true }),
            paymentId: payment.id,
            recordedById: payment.recordedById,
          },
        },
        manager,
      );

      return closed ? 'closed' : 'shrunk';
    });
  }

  /**
   * Prepare o‘tgan, Complete kelmagan onlayn Click — pul olingan bo‘lishi mumkin.
   * Korxona yoki platforma tekshiradi / reconcile qiladi.
   */
  async listUnresolvedClickPayments(scopeCompanyId?: string | null) {
    const companyId =
      scopeCompanyId === undefined
        ? this.tenantService.requireCompanyId()
        : scopeCompanyId;

    const qb = this.paymentRepo
      .createQueryBuilder('p')
      .innerJoinAndSelect('p.order', 'o')
      .leftJoinAndSelect('o.customer', 'c')
      .where('p.status = :status', { status: PaymentStatus.PENDING })
      .andWhere('p.external_provider = :prov', { prov: 'click' })
      .andWhere('p.external_prepare_id IS NOT NULL')
      // Xossa nomi: `take` + `join` da ustun nomi so'rovni yiqitadi.
      .orderBy('p.createdAt', 'ASC')
      .take(100);

    if (companyId) {
      qb.andWhere('p.company_id = :companyId', { companyId });
    }

    const rows = await qb.getMany();
    return rows.map((p) => ({
      paymentId: p.id,
      orderId: p.orderId,
      orderNumber: p.order?.orderNumber ?? null,
      companyId: p.companyId,
      amount: p.amount,
      type: p.type,
      /** Click kabinetida `merchant_trans_id` AYNAN shu — UUID emas. */
      clickTransParam: encodeClickTransParam(p.id),
      clickTransId: p.externalId,
      prepareId: p.externalPrepareId,
      createdAt: p.createdAt,
      customerName: p.order?.customer?.fullName ?? null,
    }));
  }

  /**
   * Yakunlanmagan Click: Merchant API yoki qo‘lda confirm/reject.
   * `auto` — Click’dan so‘raydi; javob noma’lum bo‘lsa hech narsa qilmaydi.
   */
  async reconcileClickPayment(
    paymentId: string,
    user: AuthUser,
    action: 'auto' | 'confirm' | 'reject' = 'auto',
  ): Promise<{
    outcome: 'confirmed' | 'rejected' | 'unchanged';
    clickStatus: number | null;
  }> {
    const companyId = this.tenantService.requireCompanyId();
    const payment = await this.paymentRepo.findOne({
      where: { id: paymentId, companyId },
      relations: ['order'],
    });
    if (!payment || payment.externalProvider !== 'click') {
      throw new NotFoundException('Click to‘lov topilmadi');
    }
    if (payment.status === PaymentStatus.COMPLETED) {
      return { outcome: 'confirmed', clickStatus: 2 };
    }
    if (payment.status !== PaymentStatus.PENDING) {
      throw new BadRequestException('To‘lov pending emas');
    }
    if (payment.externalPrepareId == null && action === 'auto') {
      throw new BadRequestException(
        'Prepare yo‘q — avval mijoz to‘lovni boshlashi kerak yoki havolani bekor qiling',
      );
    }

    let clickStatus: number | null = null;

    if (action === 'auto') {
      const cfg = await this.onlinePay.clickConfig(companyId);
      if (!cfg.merchantUserId || !cfg.secretKey) {
        throw new BadRequestException(
          'Avto-tekshiruv uchun Click Merchant User ID va secret kalit kerak',
        );
      }
      const remote = await fetchClickPaymentStatusByMerchantTransId({
        merchantUserId: cfg.merchantUserId,
        secretKey: cfg.secretKey,
        // Click o'zida UUID'ni emas, havolada yuborilgan QISQA kalitni
        // saqlaydi — so'rov ham shu bo'yicha ketishi kerak.
        merchantTransId: encodeClickTransParam(payment.id),
      });
      if (!remote) {
        return { outcome: 'unchanged', clickStatus: null };
      }
      clickStatus = remote.status;
      if (isClickMerchantPaid(remote.status)) {
        await this.confirmClickPayment(
          payment.id,
          remote.paymentId ?? payment.externalId ?? 'manual',
        );
        return { outcome: 'confirmed', clickStatus };
      }
      if (isClickMerchantFailed(remote.status)) {
        await this.rejectUnresolvedClickPayment(payment.id, user);
        return { outcome: 'rejected', clickStatus };
      }
      return { outcome: 'unchanged', clickStatus };
    }

    if (action === 'confirm') {
      await this.confirmClickPayment(
        payment.id,
        payment.externalId ?? `manual:${user.userId}`,
      );
      return { outcome: 'confirmed', clickStatus: 2 };
    }

    await this.rejectUnresolvedClickPayment(payment.id, user);
    return { outcome: 'rejected', clickStatus: -1 };
  }

  /**
   * Prepare bo‘lgan PENDING ni yopish (Click’da to‘lov bo‘lmagan deb).
   * Oddiy cancelAdvance Prepare borida taqiqlangan bo‘lishi mumkin — shu yo‘l.
   */
  private async rejectUnresolvedClickPayment(
    paymentId: string,
    user: AuthUser | null,
  ): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const payment = await manager.findOne(Payment, {
        where: { id: paymentId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!payment || payment.externalProvider !== 'click') return;
      if (payment.status !== PaymentStatus.PENDING) return;

      payment.status = PaymentStatus.REJECTED;
      await manager.save(payment);

      await this.activityLogService.log(
        {
          orderId: payment.orderId,
          activityType: OrderActivityType.PAYMENT_COLLECTED_BY_DRIVER,
          performedById: user?.userId ?? null,
          performedByRole: user?.role ?? null,
          metadata: {
            amount: payment.amount,
            paymentMethod: PaymentMethod.CLICK,
            advance: payment.type === PaymentType.ADVANCE,
            cancelled: true,
            onlineClick: true,
            reconciled: true,
            paymentId: payment.id,
            recordedById: payment.recordedById,
          },
        },
        manager,
      );
    });
  }

  /**
   * Scheduler: Prepare+PENDING larni Merchant API orqali avto-sinxronlash.
   * Sozlama yo‘q / API javobsiz — o‘tkazib yuboriladi.
   */
  async reconcileStalePreparedClickPayments(
    now = new Date(),
  ): Promise<{ confirmed: number; rejected: number; skipped: number }> {
    // Kamida 5 daqiqa Prepare kutamiz — Complete hali yo‘lda bo‘lishi mumkin.
    const candidates = await this.paymentRepo.find({
      where: {
        status: PaymentStatus.PENDING,
        externalProvider: 'click',
        externalPrepareId: Not(IsNull()),
        createdAt: LessThan(new Date(now.getTime() - 5 * 60_000)),
      },
      order: { createdAt: 'ASC' },
      take: 50,
    });

    let confirmed = 0;
    let rejected = 0;
    let skipped = 0;

    for (const row of candidates) {
      const cfg = await this.onlinePay.clickConfig(row.companyId);
      if (!cfg.merchantUserId || !cfg.secretKey) {
        skipped += 1;
        continue;
      }
      const remote = await fetchClickPaymentStatusByMerchantTransId({
        merchantUserId: cfg.merchantUserId,
        secretKey: cfg.secretKey,
        merchantTransId: encodeClickTransParam(row.id),
      });
      if (!remote) {
        skipped += 1;
        continue;
      }
      if (isClickMerchantPaid(remote.status)) {
        await this.confirmClickPayment(
          row.id,
          remote.paymentId ?? row.externalId ?? 'reconcile',
        );
        confirmed += 1;
        continue;
      }
      if (isClickMerchantFailed(remote.status)) {
        await this.withPaymentTenant(row.companyId, () =>
          this.rejectUnresolvedClickPayment(row.id, null),
        );
        rejected += 1;
        continue;
      }
      skipped += 1;
    }

    return { confirmed, rejected, skipped };
  }
}
