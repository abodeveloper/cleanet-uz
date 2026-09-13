import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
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
import { TenantService } from '../../common/services/tenant.service';
import { CompanyPermissionsService } from '../../common/services/company-permissions.service';
import { OrderActivityLogService } from '../../common/services/order-activity-log.service';
import { AuthUser } from '../../common/interfaces/auth.interface';
import { COMPANY_ACTIONS } from '../../common/permissions/action-permissions';
import { liveOrderItems } from '../../common/utils/order-items.util';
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
  ): Promise<void> {
    await this.ledgerService.postSource(
      manager,
      LedgerService.deriveFromPayment(payment),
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
    await this.postPaymentToLedger(manager, payment, userId);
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
      const pending = await manager.find(Payment, {
        where: {
          companyId,
          status: PaymentStatus.PENDING,
        },
        relations: ['order'],
      });

      const touchedCustomers = new Set<string>();
      const orderById = new Map<string, Order>();
      for (const payment of pending) {
        if (!payment.order) continue;
        orderById.set(payment.order.id, payment.order);
      }

      let fixedOrders = 0;
      for (const order of orderById.values()) {
        const collected = await this.sumCollectedPaymentAmounts(
          manager,
          order.id,
          companyId,
        );
        if (Number(order.paidAmount) + 0.01 >= collected) continue;
        order.paidAmount = collected.toFixed(2);
        await manager.save(order);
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
    return this.paymentRepo.find({
      where: {
        companyId,
        status: PaymentStatus.PENDING,
      },
      relations: ['order', 'order.customer', 'collectedBy'],
      order: { createdAt: 'ASC' },
    });
  }

  /**
   * Xodimning o'zi yig'ib, hali kassaga topshirmagan / tasdiqlanmagan to'lovlari
   * (haydovchi, joyida yuvuvchi, sex stoli — kim yig'gan bo'lsa).
   */
  async findMyPendingHandovers(user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    return this.paymentRepo.find({
      where: {
        companyId,
        collectedById: user.userId,
        status: PaymentStatus.PENDING,
      },
      relations: ['order', 'order.customer', 'collectedBy'],
      order: { createdAt: 'ASC' },
    });
  }

  async create(dto: CreatePaymentDto) {
    const companyId = this.tenantService.requireCompanyId();
    return this.dataSource.transaction(async (manager) => {
      await this.lockOrderRow(manager, dto.orderId, companyId);
      const order = await manager.findOne(Order, {
        where: { id: dto.orderId, companyId },
      });
      if (!order) {
        throw new NotFoundException('Buyurtma topilmadi');
      }

      const saved = await manager.save(
        manager.create(Payment, {
          companyId,
          orderId: order.id,
          amount: dto.amount.toFixed(2),
          paymentMethod: dto.paymentMethod,
          status: PaymentStatus.COMPLETED,
        }),
      );
      await this.postPaymentToLedger(manager, saved);

      order.paidAmount = (Number(order.paidAmount) + dto.amount).toFixed(2);
      await manager.save(order);
      return saved;
    });
  }

  async collectFromCustomer(
    orderId: string,
    dto: CollectPaymentDto,
    user: AuthUser,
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

    return this.dataSource.transaction(async (manager) => {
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
        order.status !== OrderLifecycleStatus.COMPLETED &&
        !(isOnSite && order.status === OrderLifecycleStatus.WASHING)
      ) {
        throw new BadRequestException(
          "To'lovni faqat yetkazilgan yoki joyida yakunlangan buyurtma uchun qabul qilish mumkin",
        );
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

      if (isOnSite) {
        await manager.update(
          OrderItem,
          {
            orderId: order.id,
            companyId,
            itemStatus: OrderLifecycleStatus.WASHING,
          },
          { itemStatus: OrderLifecycleStatus.COMPLETED },
        );
      }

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
        // Qarzga qoldirish — to'lovsiz yopish; qolgan summa qarzga yoziladi
        await this.closeAndRecordDebt(manager, order, user, dto.debtDueAt);
        return manager.findOne(Order, {
          where: { id: orderId },
          relations: ['customer', 'payments', 'payments.collectedBy'],
        });
      }

      // Haydovchi yig'gan BARCHA to'lovlar (naqd/click/terminal) kassa tasdig'ini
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
      await this.activityLogService.log({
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
      });

      // Mijoz qarzi: yig'ilgan summa darhol hisobdan tushadi (PENDING = haydovchi
      // ↔ kassa, mijozga aloqasi yo'q). Buyurtma yopiladi, qoldiq bo'lsa qarz.
      order.paidAmount = (Number(order.paidAmount) + paid).toFixed(2);
      await this.closeAndRecordDebt(manager, order, user, dto.debtDueAt);

      return manager.findOne(Order, {
        where: { id: orderId },
        relations: ['customer', 'payments', 'payments.collectedBy'],
      });
    });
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
          'Gilamlar mashinada — avans uchun avval mashinadan qaytaring',
        );
      }

          // Yangi avans: har qanday PENDING (avans yoki yakuniy) bo'lsa — yo'q.
          // Yakunlash esa faqat ORDER PENDING ni to'sadi.
      const pendingExists = await manager.exists(Payment, {
        where: {
          orderId: order.id,
          companyId,
          status: PaymentStatus.PENDING,
        },
      });
      if (pendingExists) {
        throw new BadRequestException(
          "Bu buyurtma uchun kutilayotgan to'lov allaqachon mavjud",
        );
      }

      this.assertAdvanceWithinTotal(order, dto.amount);

      const payment = await manager.save(
        manager.create(Payment, {
          companyId,
          orderId: order.id,
          amount: dto.amount.toFixed(2),
          paymentMethod: dto.paymentMethod,
          type: PaymentType.ADVANCE,
          status: PaymentStatus.PENDING,
          receiptUrl: dto.receiptUrl ?? null,
          collectedById: user.userId,
          recordedById: user.userId,
        }),
      );

      order.paidAmount = (Number(order.paidAmount) + dto.amount).toFixed(2);
      await manager.save(order);

      await this.activityLogService.log({
        orderId: order.id,
        activityType: OrderActivityType.PAYMENT_COLLECTED_BY_DRIVER,
        performedById: user.userId,
        performedByRole: user.role,
        metadata: {
          amount: dto.amount.toFixed(2),
          paymentMethod: dto.paymentMethod,
          advance: true,
          pendingHandover: true,
          receiptUrl: dto.receiptUrl ?? null,
          paymentId: payment.id,
          channel,
        },
      });

      return manager.findOne(Order, {
        where: { id: orderId },
        relations: ['customer', 'payments', 'payments.collectedBy'],
      });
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
      throw new BadRequestException('Bu amal faqat sex buyurtmalari uchun');
    }
    if (order.pickupMode !== OrderLogisticsMode.CUSTOMER) {
      throw new BadRequestException(
        'Avansni sexda faqat mijoz o‘zi olib kelganda qabul qilish mumkin',
      );
    }
    const isPending = order.status === OrderLifecycleStatus.PENDING;
    const isPendingIntake =
      order.status === OrderLifecycleStatus.PENDING_INTAKE &&
      order.intakeReason === OrderIntakeReason.PICKUP;
    if (!isPending && !isPendingIntake) {
      throw new BadRequestException(
        'Avansni faqat mijoz kutilayotganda yoki sexga qabuldan oldin olish mumkin',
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
        throw new BadRequestException('Bu amal faqat sex buyurtmalari uchun');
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
  private assertAdvanceWithinTotal(
    order: Order,
    amount: number,
    excludeFromPaid = 0,
  ) {
    const totalKnown = (order.items ?? []).every(
      (i) =>
        !(
          (i.service?.unitType === ServiceUnitType.SQ_METER ||
            i.service?.unitType === ServiceUnitType.KG) &&
          i.area == null
        ),
    );
    if (totalKnown && Number(order.totalAmount) > 0) {
      const room =
        Number(order.totalAmount) - Number(order.paidAmount) + excludeFromPaid;
      if (amount > room + 0.01) {
        throw new BadRequestException(
          `Avans qoldiq summadan (${room.toFixed(2)}) oshmasligi kerak`,
        );
      }
    }
  }

  /**
   * Kutilayotgan (tasdiqlanmagan) avansni yuklaydi. Faqat o'zi yig'gan,
   * hali kassaga topshirilmagan avansni tahrirlash/bekor qilish mumkin.
   */
  private async loadEditableAdvance(
    manager: DataSource['manager'],
    paymentId: string,
    companyId: string,
    user: AuthUser,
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
    if (payment.type !== PaymentType.ADVANCE) {
      throw new BadRequestException("Bu to'lov avans emas");
    }
    if (payment.collectedById !== user.userId) {
      throw new ForbiddenException('Bu avans sizga tegishli emas');
    }
    if (payment.status !== PaymentStatus.PENDING) {
      throw new BadRequestException("Tasdiqlangan avansni tahrirlab bo'lmaydi");
    }
    if (payment.order?.pickupInVanAt) {
      throw new BadRequestException(
        'Gilamlar mashinada — avans uchun avval mashinadan qaytaring',
      );
    }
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

      const oldAmount = Number(payment.amount);
      this.assertAdvanceWithinTotal(order, dto.amount, oldAmount);

      payment.amount = dto.amount.toFixed(2);
      payment.paymentMethod = dto.paymentMethod;
      payment.receiptUrl = dto.receiptUrl ?? null;
      await manager.save(payment);

      const delta = dto.amount - oldAmount;
      if (Math.abs(delta) > 0.001) {
        order.paidAmount = (Number(order.paidAmount) + delta).toFixed(2);
        await manager.save(order);
      }

      await this.activityLogService.log({
        orderId: order.id,
        activityType: OrderActivityType.PAYMENT_COLLECTED_BY_DRIVER,
        performedById: user.userId,
        performedByRole: user.role,
        metadata: {
          amount: dto.amount.toFixed(2),
          paymentMethod: dto.paymentMethod,
          advance: true,
          edited: true,
          pendingHandover: true,
          paymentId: payment.id,
        },
      });

      return manager.findOne(Order, {
        where: { id: order.id },
        relations: ['customer', 'payments', 'payments.collectedBy'],
      });
    });
  }

  /**
   * Haydovchi kutilayotgan (kassaga topshirilmagan) avansini bekor qiladi.
   * Avans paidAmount ga allaqachon kiritilgan — bekor qilganda ayiriladi.
   */
  async cancelAdvance(paymentId: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();

    return this.dataSource.transaction(async (manager) => {
      const payment = await this.loadEditableAdvance(
        manager,
        paymentId,
        companyId,
        user,
      );
      const order = payment.order;
      const amount = payment.amount;

      order.paidAmount = Math.max(
        0,
        Number(order.paidAmount) - Number(amount),
      ).toFixed(2);
      await manager.save(order);
      await manager.remove(payment);

      await this.activityLogService.log({
        orderId: order.id,
        activityType: OrderActivityType.PAYMENT_COLLECTED_BY_DRIVER,
        performedById: user.userId,
        performedByRole: user.role,
        metadata: {
          amount,
          advance: true,
          cancelled: true,
        },
      });

      return manager.findOne(Order, {
        where: { id: order.id },
        relations: ['customer', 'payments', 'payments.collectedBy'],
      });
    });
  }

  /**
   * Buyurtmadagi yig'ilgan (PENDING + COMPLETED) to'lovlar yig'indisi.
   * Mijoz tomoni uchun manba — kassa tasdig'idan mustaqil.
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
      .andWhere('p.status IN (:...statuses)', {
        statuses: [PaymentStatus.PENDING, PaymentStatus.COMPLETED],
      })
      .getRawOne<{ sum: string }>();
    return Number(row?.sum ?? 0);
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
    const pendingSettlement = await manager.exists(Payment, {
      where: {
        orderId,
        companyId,
        status: PaymentStatus.PENDING,
        type: PaymentType.ORDER,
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
      await this.activityLogService.log({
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
      });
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
      await this.activityLogService.log({
        orderId: order.id,
        activityType: OrderActivityType.PAYMENT_RECEIVED,
        performedById: user?.userId ?? null,
        performedByRole: user?.role ?? null,
        metadata: {
          amount: payment.amount,
          paymentMethod: payment.paymentMethod,
          legacyCredited: true,
        },
      });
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
  ) {
    if (
      user.role !== UserRole.COMPANY_ADMIN &&
      user.role !== UserRole.CASHIER
    ) {
      throw new ForbiddenException(
        'Faqat admin yoki kassir naqd pulni qabul qilishni tasdiqlashi mumkin',
      );
    }

    const companyId = this.tenantService.requireCompanyId();

    return this.dataSource.transaction(async (manager) => {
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
      }

      payment.status = PaymentStatus.COMPLETED;
      payment.confirmedById = user.userId;
      payment.confirmedAt = new Date();
      await manager.save(payment);

      await this.applyConfirmedPayment(manager, payment, user);

      await this.activityLogService.log({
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
        },
      });

      return manager.findOne(Payment, {
        where: { id: paymentId },
        relations: ['order', 'order.customer', 'collectedBy', 'confirmedBy'],
      });
    });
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
    if (
      user.role !== UserRole.COMPANY_ADMIN &&
      user.role !== UserRole.CASHIER
    ) {
      throw new ForbiddenException(
        'Faqat admin yoki kassir click/terminalni tekshirishi mumkin',
      );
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
        const methodLabel =
          payment.paymentMethod === PaymentMethod.CLICK ? 'Click' : 'Terminal';
        const adjNote =
          note ||
          (orderNum != null
            ? `${methodLabel} farqi (#${orderNum})`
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

  async confirmDriverHandover(driverId: string, user: AuthUser) {
    if (
      user.role !== UserRole.COMPANY_ADMIN &&
      user.role !== UserRole.CASHIER
    ) {
      throw new ForbiddenException(
        'Faqat admin yoki kassir naqd pulni qabul qilishni tasdiqlashi mumkin',
      );
    }

    const companyId = this.tenantService.requireCompanyId();

    return this.dataSource.transaction(async (manager) => {
      const pending = await manager.find(Payment, {
        where: {
          companyId,
          collectedById: driverId,
          status: PaymentStatus.PENDING,
          paymentMethod: PaymentMethod.CASH,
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

      for (const payment of pending) {
        // Buyurtmani qulflaymiz — barcha oqimlar avval buyurtmani qulflaydi
        // (qulf tartibi bir xil). FOR NO KEY UPDATE — activity-log FK tekshiruvi
        // (FOR KEY SHARE) bilan ziddiyatlashmaydi, shuning uchun osilmaydi.
        await manager.findOne(Order, {
          where: { id: payment.orderId, companyId },
          lock: { mode: 'for_no_key_update' },
        });

        // Qulf olinmasidan oldin boshqa (yakka) tasdiqlash allaqachon bajargan
        // bo'lishi mumkin — holatni qaytadan tekshiramiz (ikki marta qo'llanmasin).
        const fresh = await manager.findOne(Payment, {
          where: { id: payment.id, companyId },
          select: { id: true, status: true },
        });
        if (!fresh || fresh.status !== PaymentStatus.PENDING) {
          continue;
        }

        payment.status = PaymentStatus.COMPLETED;
        payment.confirmedById = user.userId;
        payment.confirmedAt = new Date();
        await manager.save(payment);

        await this.applyConfirmedPayment(manager, payment, user);

        await this.activityLogService.log({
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
        });

        confirmed += 1;
        total += Number(payment.amount);
      }

      if (!confirmed) {
        throw new BadRequestException(
          "Bu xodimda kutilayotgan to'lov yo'q",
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
        // To'liq qarzga yopish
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
    if (
      user.role !== UserRole.COMPANY_ADMIN &&
      user.role !== UserRole.CASHIER
    ) {
      throw new ForbiddenException(
        "Faqat admin yoki kassir to'lovni qaytarishi mumkin",
      );
    }
    const reason = dto.reason?.trim();
    if (!reason) {
      throw new BadRequestException('Qaytarish sababi majburiy');
    }
    const companyId = this.tenantService.requireCompanyId();

    return this.dataSource.transaction(async (manager) => {
      const payment = await manager.findOne(Payment, {
        where: { id: paymentId, companyId },
        relations: ['order'],
      });
      if (!payment) throw new NotFoundException("To'lov topilmadi");
      const order = payment.order;
      // Buyurtma qatorini qulflab, paidAmount ustidagi poygani oldini olamiz.
      await manager.findOne(Order, {
        where: { id: order.id, companyId },
        lock: { mode: 'for_no_key_update' },
      });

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

      await this.activityLogService.log({
        orderId: order.id,
        activityType: OrderActivityType.PAYMENT_REFUNDED,
        performedById: user.userId,
        performedByRole: user.role,
        metadata: {
          amount: refundAmount.toFixed(2),
          paymentMethod: payment.paymentMethod,
          partial: isPartial,
          reason,
        },
      });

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

      const debt = Number(customer.debtBalance);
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
              status: PaymentStatus.COMPLETED,
              type: PaymentType.DEBT_REPAYMENT,
              confirmedById: user.userId,
              confirmedAt: new Date(),
              recordedById: user.userId,
            }),
          );
          await this.postPaymentToLedger(manager, debtPayment, user.userId);

          await this.activityLogService.log({
            orderId: order.id,
            activityType: OrderActivityType.DEBT_REPAID,
            performedById: user.userId,
            performedByRole: user.role,
            metadata: {
              amount: alloc.toFixed(2),
              paymentMethod: line.paymentMethod,
            },
          });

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
      sum += line.amount;
    }
    return Number(sum.toFixed(2));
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

    await this.activityLogService.log({
      orderId: order.id,
      activityType: OrderActivityType.PAYMENT_RECEIVED,
      performedById: user?.userId ?? null,
      performedByRole: user?.role ?? null,
      metadata: {
        amount: paid.toFixed(2),
        paymentMethod: paymentMethod ?? null,
      },
    });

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

    await this.activityLogService.log({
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
    });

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
    return this.recomputeCustomerDebt(this.dataSource.manager, customerId);
  }
}
