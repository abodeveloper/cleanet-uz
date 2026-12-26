import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import {
  CustomerCallLogType,
  CustomerFollowUpStatus,
  CustomerSatisfaction,
  FollowUpCallResult,
  FollowUpDeferReason,
  FollowUpKind,
  NotificationCategory,
  OperatorCallOutcome,
  OrderFulfillmentMode,
  OrderType,
  QualityCallResult,
} from '../../common/enums';
import { DECLINE_OTHER } from '../../common/settings/lead-decline-reasons';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { TenantService } from '../../common/services/tenant.service';
import {
  buildPaginatedResult,
  resolvePagination,
} from '../../common/dto/pagination.dto';
import { CustomerFollowUp } from '../../entities/customer-follow-up.entity';
import { businessDayStartUtc } from '../../common/utils/business-time.util';
import { resolveDateRange } from '../../common/utils/date-range.util';
import {
  isPinConfirmOnly,
  resolveCustomerLocationUpdate,
} from '../customers/customer-location-patch';
import {
  buildOrderServiceAddressSnapshot,
  shouldStoreAsOrderServiceAddress,
} from '../../common/utils/order-service-address.util';
import { CustomersService } from '../customers/customers.service';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import { RoutedNotification } from '../notifications/notification.types';
import { OrdersService } from '../orders/orders.service';
import {
  CompleteFollowUpDto,
  CancelFollowUpDto,
  CompleteQualityCallDto,
  FollowUpsHistoryQueryDto,
  FollowUpsQueueQueryDto,
  HandleOperatorCallDto,
  RescheduleFollowUpDto,
} from './dto/follow-up.dto';
import { CustomerCallLogsService } from './customer-call-logs.service';

import { OrderRequestsService } from '../order-requests/order-requests.service';
import { QualityComplaintsService } from './quality-complaints.service';
import { CompanyTimingsService } from '../../common/services/company-timings.service';
import { COMPANY_TIMINGS } from '../../common/settings/timing-rules';
import { nextDayAtBusinessHour } from '../../common/utils/business-time.util';
import { isRatingReason, LOW_RATING_MAX } from '../../common/settings/customer-bot';
import { CustomerCallLog } from '../../entities/customer-call-log.entity';

@Injectable()
export class FollowUpsService {
  private readonly logger = new Logger(FollowUpsService.name);

  constructor(
    @InjectRepository(CustomerFollowUp)
    private readonly followUpRepo: Repository<CustomerFollowUp>,
    private readonly customersService: CustomersService,
    private readonly ordersService: OrdersService,
    private readonly tenantService: TenantService,
    private readonly callLogsService: CustomerCallLogsService,
    private readonly notifications: NotificationsService,
    private readonly recipients: NotificationRecipientsService,
    private readonly orderRequests: OrderRequestsService,
    private readonly complaints: QualityComplaintsService,
    private readonly timings: CompanyTimingsService,
    @InjectRepository(CustomerCallLog)
    private readonly callLogRepo: Repository<CustomerCallLog>,
  ) {}

  async getQueue(query: FollowUpsQueueQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const filter = query.filter ?? 'all';
    const kind = query.kind ?? FollowUpKind.SALES;

    const qb = this.followUpRepo
      .createQueryBuilder('followUp')
      .leftJoinAndSelect('followUp.customer', 'customer')
      .leftJoinAndSelect('followUp.operator', 'operator')
      .leftJoinAndSelect('followUp.order', 'order')
      .where('followUp.companyId = :companyId', { companyId })
      .andWhere('followUp.kind = :kind', { kind })
      .andWhere('followUp.status = :status', {
        status: CustomerFollowUpStatus.PENDING,
      });

    const { todayStart, tomorrowStart } = this.businessDayBounds();

    if (filter === 'overdue') {
      qb.andWhere('followUp.scheduledAt < :todayStart', { todayStart });
    } else if (filter === 'today') {
      qb.andWhere(
        'followUp.scheduledAt >= :todayStart AND followUp.scheduledAt < :tomorrowStart',
        { todayStart, tomorrowStart },
      );
    } else if (filter === 'upcoming') {
      qb.andWhere('followUp.scheduledAt >= :tomorrowStart', { tomorrowStart });
    }

    if (query.search?.trim()) {
      const pattern = `%${query.search.trim()}%`;
      qb.andWhere(
        new Brackets((sub) => {
          sub
            .where('customer.fullName ILIKE :pattern', { pattern })
            .orWhere('customer.phoneNumber ILIKE :pattern', { pattern })
            .orWhere('followUp.notes ILIKE :pattern', { pattern });
        }),
      );
    }

    // Sifat navbati — bog‘langan buyurtma fulfillmentMode.
    if (query.fulfillmentMode && kind === FollowUpKind.QUALITY) {
      qb.andWhere('order.fulfillmentMode = :fulfillmentMode', {
        fulfillmentMode: query.fulfillmentMode,
      });
    }

    qb.orderBy('followUp.scheduledAt', 'ASC');

    const { page, limit, skip } = resolvePagination(query);
    const [items, total] = await qb.skip(skip).take(limit).getManyAndCount();

    return {
      ...buildPaginatedResult(
        items.map((item) => this.mapQueueItem(item)),
        total,
        page,
        limit,
      ),
      counts: await this.getQueueCounts(companyId, kind),
    };
  }

  async getHistory(query: FollowUpsHistoryQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const { page, limit, skip } = resolvePagination(query);

    const qb = this.followUpRepo
      .createQueryBuilder('followUp')
      .leftJoinAndSelect('followUp.customer', 'customer')
      .leftJoinAndSelect('followUp.operator', 'operator')
      .leftJoinAndSelect('followUp.order', 'order')
      .where('followUp.companyId = :companyId', { companyId })
      .andWhere('followUp.kind = :kind', {
        kind: query.kind ?? FollowUpKind.SALES,
      })
      .andWhere('followUp.status != :status', {
        status: CustomerFollowUpStatus.PENDING,
      });

    if (query.status) {
      qb.andWhere('followUp.status = :historyStatus', {
        historyStatus: query.status,
      });
    }

    if (query.satisfaction) {
      qb.andWhere('followUp.satisfaction = :satisfaction', {
        satisfaction: query.satisfaction,
      });
    } else if (query.unreachable) {
      qb.andWhere('followUp.satisfaction IS NULL');
      qb.andWhere('followUp.status = :completedStatus', {
        completedStatus: CustomerFollowUpStatus.COMPLETED,
      });
    }

    const kind = query.kind ?? FollowUpKind.SALES;
    if (query.fulfillmentMode && kind === FollowUpKind.QUALITY) {
      qb.andWhere('order.fulfillmentMode = :fulfillmentMode', {
        fulfillmentMode: query.fulfillmentMode,
      });
    }

    if (query.search?.trim()) {
      const pattern = `%${query.search.trim()}%`;
      qb.andWhere(
        new Brackets((sub) => {
          sub
            .where('customer.fullName ILIKE :pattern', { pattern })
            .orWhere('customer.phoneNumber ILIKE :pattern', { pattern })
            .orWhere('followUp.outcomeNote ILIKE :pattern', { pattern })
            .orWhere('followUp.notes ILIKE :pattern', { pattern })
            .orWhere('CAST(order.orderNumber AS TEXT) LIKE :pattern', {
              pattern,
            });
        }),
      );
    }

    const dateRange = resolveDateRange(query);
    if (dateRange) {
      qb.andWhere('followUp.completedAt BETWEEN :dateFrom AND :dateTo', {
        dateFrom: dateRange.from,
        dateTo: dateRange.to,
      });
    }

    qb.orderBy('followUp.completedAt', 'DESC', 'NULLS LAST').addOrderBy(
      'followUp.updatedAt',
      'DESC',
    );

    const [items, total] = await qb.skip(skip).take(limit).getManyAndCount();

    return {
      ...buildPaginatedResult(
        items.map((item) => this.mapHistoryItem(item)),
        total,
        page,
        limit,
      ),
      counts: await this.getHistoryCounts(
        companyId,
        query.kind ?? FollowUpKind.SALES,
      ),
    };
  }

  /** Mijozning eng eski ochiq sotuv qayta qo'ng'irog'i (operator qo'ng'iroq formasi uchun). */
  async getPendingSalesForCustomer(customerId: string) {
    const companyId = this.tenantService.requireCompanyId();
    await this.customersService.findOne(customerId);

    const pending = await this.findOldestPendingSalesFollowUp(
      customerId,
      companyId,
    );
    if (!pending) return null;

    return this.mapQueueItem(pending);
  }

  checkPromo(code: string, customerId: string | null) {
    return this.ordersService.checkPromo(code, customerId);
  }

  async handleOperatorCall(dto: HandleOperatorCallDto, user: AuthUser) {
    if (!dto.customerId && !dto.newCustomer) {
      throw new BadRequestException(
        "Mijoz tanlanishi yoki yangi mijoz ma'lumotlari kiritilishi shart",
      );
    }
    if (dto.customerId && dto.newCustomer) {
      throw new BadRequestException(
        'Mijoz va yangi mijoz bir vaqtda yuborilmasligi kerak',
      );
    }

    const companyId = this.tenantService.requireCompanyId();
    let customerId = dto.customerId;

    // Mijoz yaratilishidan OLDIN: kod keyin rad etilsa buyurtma ochilmaydi,
    // yangi mijoz esa saqlanib qolib, qayta yuborishda «raqam band» chiqardi.
    if (dto.outcome === OperatorCallOutcome.ORDER && dto.promoCode?.trim()) {
      await this.ordersService.assertPromoUsable(
        dto.promoCode,
        customerId ?? null,
      );
    }

    if (
      dto.outcome === OperatorCallOutcome.DECLINED &&
      dto.declinedReasonCategory
    ) {
      await this.orderRequests.checkDeclineReason(
        companyId,
        dto.declinedReasonCategory,
      );
    }

    if (!customerId && dto.newCustomer) {
      const customer = await this.customersService.create(
        dto.newCustomer,
        user.userId,
      );
      customerId = customer.id;
      // Operator formasida «Qayerdan bildi» standartsiz so'raladi — ishonchli.
      // Kanal yubormagan eski ilova hali «Instagram» standartini yuboradi.
      if (dto.channel) await this.customersService.markSourceAsked(customer.id);
    }

    if (!customerId) {
      throw new BadRequestException('Mijoz aniqlanmadi');
    }

    if (dto.customerId && dto.customerName?.trim()) {
      await this.customersService.nameUnknownPerson(
        customerId,
        dto.customerName,
      );
    }

    let customer = await this.customersService.findOne(customerId);

    // Mavjud mijoz manzili: birinchi to‘ldirish / faqat orientir → kartaga;
    // allaqachon joyi bor mijozda boshqa manzil → faqat SHU buyurtmaga
    // (kartani buzmaslik). Follow-up/rad etishda ham kartaga yoziladi —
    // buyurtma yo‘q.
    let orderServiceAddress: {
      serviceAddress?: string;
      serviceAddressDetails?: string;
      serviceLocationLat?: number;
      serviceLocationLng?: number;
      serviceLocationSource?: string;
    } | null = null;

    if (dto.customerId && dto.customerLocation) {
      const snapshot = {
        address: customer.address,
        addressDetails: customer.addressDetails,
        locationLat: customer.locationLat,
        locationLng: customer.locationLng,
        locationSource: customer.locationSource,
      };
      const patch = resolveCustomerLocationUpdate(
        snapshot,
        dto.customerLocation,
      );
      if (patch) {
        const forOrder =
          dto.outcome === OperatorCallOutcome.ORDER &&
          // Mavjud nuqtani tasdiqlash — kartaning o'zi, buyurtma manzili emas.
          !isPinConfirmOnly(snapshot, patch) &&
          shouldStoreAsOrderServiceAddress(snapshot, patch);
        if (forOrder) {
          const snap = buildOrderServiceAddressSnapshot(snapshot, patch, {
            hasPin: dto.customerLocation.locationLat != null,
          });
          orderServiceAddress = {
            serviceAddress: snap.serviceAddress ?? undefined,
            serviceAddressDetails: snap.serviceAddressDetails ?? undefined,
            serviceLocationLat:
              snap.serviceLocationLat != null
                ? Number(snap.serviceLocationLat)
                : undefined,
            serviceLocationLng:
              snap.serviceLocationLng != null
                ? Number(snap.serviceLocationLng)
                : undefined,
            serviceLocationSource: snap.servicePinSource ?? undefined,
          };
        } else {
          await this.customersService.updateLocation(
            customerId,
            patch,
            user.userId,
          );
        }
      }
    }

    let followUpId = dto.followUpId;
    if (followUpId) {
      await this.assertPendingFollowUp(followUpId, companyId);
    } else {
      const pending = await this.findOldestPendingSalesFollowUp(
        customerId,
        companyId,
      );
      if (pending) followUpId = pending.id;
    }

    const isOnSiteCall =
      dto.fulfillmentMode === OrderFulfillmentMode.ON_SITE;

    switch (dto.outcome) {
      case OperatorCallOutcome.ORDER: {
        const order = await this.ordersService.create(
          {
            customerId,
            promoSmsConsent: dto.promoSmsConsent,
            fulfillmentMode: dto.fulfillmentMode,
            onSiteWasherId: dto.onSiteWasherId,
            driverId: dto.driverId,
            deliveryDriverId: dto.deliveryDriverId,
            pickupMode: dto.pickupMode,
            deliveryMode: dto.deliveryMode,
            notes: dto.notes,
            driverNote: dto.driverNote,
            pickupScheduledAt: dto.pickupScheduledAt,
            pickupWindowEnd: dto.pickupWindowEnd,
            pickupWindowKind: dto.pickupWindowKind,
            onSiteNote: dto.onSiteNote,
            onSiteScheduledAt: dto.onSiteScheduledAt,
            // Joyida yuvishda tur yo'q — `create` uni baribir tashlaydi,
            // lekin bu yerda ham yubormaymiz: qabul formasi «standart»ni
            // default sifatida to'ldirib yuboradi.
            orderType: isOnSiteCall
              ? undefined
              : (dto.orderType ?? OrderType.STANDARD),
            // Tur ham, shoshilinch ham joyida yuvishda mavjud emas.
            isUrgent: isOnSiteCall ? undefined : dto.isUrgent,
            urgentReason: isOnSiteCall ? undefined : dto.urgentReason,
            promisedAt: dto.promisedAt,
            discountPercent: dto.discountPercent,
            discountValue: dto.discountValue,
            promoCode: dto.promoCode,
            servicePriceOverrides: dto.servicePriceOverrides,
            serviceAddons: isOnSiteCall ? undefined : dto.serviceAddons,
            expectedItems: dto.expectedItems,
            ...(orderServiceAddress ?? {}),
          },
          user,
        );

        if (followUpId) {
          await this.resolveFollowUp(
            followUpId,
            companyId,
            CustomerFollowUpStatus.CONVERTED,
            {
              orderId: order.id,
              outcomeNote: dto.notes ?? null,
            },
          );
        }

        // Buyurtma allaqachon saqlangan — murojaat yozuvi yiqilsa operatorga
        // xato qaytarilmaydi (u formani qayta yuborib, ikkinchi buyurtma
        // ochardi). Ochiq murojaat baribir navbatdagi `convertForOrder` da yopiladi.
        try {
          await this.orderRequests.recordOperatorCall({
            customer,
            userId: user.userId,
            isNewCustomer: !dto.customerId,
          channel: dto.channel ?? null,
            outcome: { kind: 'order', order },
          });
        } catch (err) {
          this.logger.warn(
            `Buyurtma ${order.id} murojaatga yozilmadi: ${String(err)}`,
          );
        }

        await this.callLogsService.log({
          customerId,
          operatorId: user.userId,
          type: CustomerCallLogType.ORDER_CREATED,
          phoneNumber: customer.phoneNumber,
          notes: dto.notes ?? null,
          orderId: order.id,
          followUpId: followUpId ?? null,
        });

        return {
          outcome: OperatorCallOutcome.ORDER,
          customerId,
          order,
        };
      }

      case OperatorCallOutcome.FOLLOW_UP: {
        if (!dto.followUpScheduledAt) {
          throw new BadRequestException(
            "Qayta qo'ng'iroq vaqti kiritilishi shart",
          );
        }
        if (!dto.followUpReasonCategory) {
          throw new BadRequestException('Sabab tanlanishi shart');
        }
        if (
          dto.followUpReasonCategory === FollowUpDeferReason.OTHER &&
          !dto.followUpNotes?.trim()
        ) {
          throw new BadRequestException(
            '«Boshqa» tanlanganda izoh kiritilishi shart',
          );
        }

        const followUpNote =
          dto.followUpReasonCategory === FollowUpDeferReason.OTHER
            ? dto.followUpNotes?.trim() || null
            : null;

        // «Keyinroq» endi MUROJAAT (2026-11-19, sotuv qo'ng'iroqlari
        // «Murojaatlar» ga birlashtirildi): bitta operator navbati va bitta
        // voronka. Vaqt kelganda eslatma murojaatdan keladi.
        const callbackAt = new Date(dto.followUpScheduledAt);
        await this.orderRequests.recordOperatorCall({
          customer,
          userId: user.userId,
          isNewCustomer: !dto.customerId,
          channel: dto.channel ?? null,
          outcome: {
            kind: 'callback',
            callbackAt,
            deferReason: dto.followUpReasonCategory,
            note: followUpNote,
          },
        });

        if (followUpId) {
          await this.resolveFollowUp(
            followUpId,
            companyId,
            CustomerFollowUpStatus.COMPLETED,
            { outcomeNote: followUpNote ?? 'Qayta rejalashtirildi' },
          );
        }

        await this.callLogsService.log({
          customerId,
          operatorId: user.userId,
          type: CustomerCallLogType.FOLLOW_UP_SCHEDULED,
          phoneNumber: customer.phoneNumber,
          notes: followUpNote,
          reasonCategory: dto.followUpReasonCategory,
          followUpId: null,
          scheduledAt: callbackAt,
        });

        return {
          outcome: OperatorCallOutcome.FOLLOW_UP,
          customerId,
        };
      }

      case OperatorCallOutcome.DECLINED: {
        if (!dto.declinedReasonCategory) {
          throw new BadRequestException('Rad etish sababi tanlanishi shart');
        }
        if (
          dto.declinedReasonCategory === DECLINE_OTHER &&
          !dto.declinedNote?.trim()
        ) {
          throw new BadRequestException(
            '«Boshqa» tanlanganda izoh kiritilishi shart',
          );
        }

        const declinedNote =
          dto.declinedReasonCategory === DECLINE_OTHER
            ? dto.declinedNote?.trim() || null
            : null;

        if (followUpId) {
          await this.resolveFollowUp(
            followUpId,
            companyId,
            CustomerFollowUpStatus.CANCELLED,
            {
              outcomeNote: declinedNote,
            },
          );
        }

        await this.orderRequests.recordOperatorCall({
          customer,
          userId: user.userId,
          isNewCustomer: !dto.customerId,
          channel: dto.channel ?? null,
          outcome: {
            kind: 'declined',
            declineReason: dto.declinedReasonCategory,
            note: declinedNote,
          },
        });

        await this.callLogsService.log({
          customerId,
          operatorId: user.userId,
          type: CustomerCallLogType.DECLINED,
          phoneNumber: customer.phoneNumber,
          notes: declinedNote,
          reasonCategory: dto.declinedReasonCategory,
          followUpId: followUpId ?? null,
        });

        return {
          outcome: OperatorCallOutcome.DECLINED,
          customerId,
        };
      }

      default:
        throw new BadRequestException("Noto'g'ri natija turi");
    }
  }

  async complete(id: string, dto: CompleteFollowUpDto, userId: string) {
    const companyId = this.tenantService.requireCompanyId();
    const followUp = await this.assertPendingFollowUp(id, companyId);
    const customer = await this.customersService.findOne(followUp.customerId);

    switch (dto.result) {
      case FollowUpCallResult.CALL_LATER: {
        if (!dto.followUpScheduledAt) {
          throw new BadRequestException(
            "Qayta qo'ng'iroq vaqti kiritilishi shart",
          );
        }
        if (!dto.followUpReasonCategory) {
          throw new BadRequestException('Sabab tanlanishi shart');
        }
        if (
          dto.followUpReasonCategory === FollowUpDeferReason.OTHER &&
          !dto.followUpNotes?.trim()
        ) {
          throw new BadRequestException(
            '«Boshqa» tanlanganda izoh kiritilishi shart',
          );
        }

        const followUpNote =
          dto.followUpReasonCategory === FollowUpDeferReason.OTHER
            ? dto.followUpNotes?.trim() || null
            : null;

        await this.resolveFollowUp(
          id,
          companyId,
          CustomerFollowUpStatus.COMPLETED,
          { outcomeNote: followUpNote ?? 'Qayta rejalashtirildi' },
        );

        const newFollowUp = await this.followUpRepo.save(
          this.followUpRepo.create({
            companyId,
            customerId: followUp.customerId,
            operatorId: userId,
            scheduledAt: new Date(dto.followUpScheduledAt),
            notes: followUpNote,
            reasonCategory: dto.followUpReasonCategory,
            status: CustomerFollowUpStatus.PENDING,
          }),
        );

        await this.callLogsService.log({
          customerId: followUp.customerId,
          operatorId: userId,
          type: CustomerCallLogType.FOLLOW_UP_SCHEDULED,
          phoneNumber: customer.phoneNumber,
          notes: followUpNote,
          reasonCategory: dto.followUpReasonCategory,
          followUpId: newFollowUp.id,
          scheduledAt: newFollowUp.scheduledAt,
        });

        return this.findOneWithRelations(id);
      }

      case FollowUpCallResult.DECLINED: {
        if (!dto.declinedReasonCategory) {
          throw new BadRequestException('Rad etish sababi tanlanishi shart');
        }
        await this.orderRequests.checkDeclineReason(
          companyId,
          dto.declinedReasonCategory,
        );
        if (
          dto.declinedReasonCategory === DECLINE_OTHER &&
          !dto.declinedNote?.trim()
        ) {
          throw new BadRequestException(
            '«Boshqa» tanlanganda izoh kiritilishi shart',
          );
        }

        const declinedNote =
          dto.declinedReasonCategory === DECLINE_OTHER
            ? dto.declinedNote?.trim() || null
            : null;

        await this.resolveFollowUp(
          id,
          companyId,
          CustomerFollowUpStatus.CANCELLED,
          { outcomeNote: declinedNote },
        );

        await this.callLogsService.log({
          customerId: followUp.customerId,
          operatorId: userId,
          type: CustomerCallLogType.FOLLOW_UP_DECLINED_AFTER_CALL,
          phoneNumber: customer.phoneNumber,
          notes: declinedNote,
          reasonCategory: dto.declinedReasonCategory,
          followUpId: id,
        });

        return this.findOneWithRelations(id);
      }

      case FollowUpCallResult.UNREACHABLE: {
        if (!dto.retryScheduledAt) {
          throw new BadRequestException(
            'Qayta urinish vaqti kiritilishi shart',
          );
        }

        followUp.scheduledAt = new Date(dto.retryScheduledAt);
        if (dto.outcomeNote?.trim()) {
          followUp.notes = dto.outcomeNote.trim();
        }
        await this.followUpRepo.save(followUp);

        await this.callLogsService.log({
          customerId: followUp.customerId,
          operatorId: userId,
          type: CustomerCallLogType.FOLLOW_UP_UNREACHABLE,
          phoneNumber: customer.phoneNumber,
          notes: dto.outcomeNote?.trim() ?? null,
          followUpId: id,
          scheduledAt: followUp.scheduledAt,
        });

        return this.findOneWithRelations(id);
      }

      default:
        throw new BadRequestException("Noto'g'ri natija turi");
    }
  }

  // Sifat baholash qo'ng'irog'ini yakunlash: mijoz bahosi + izoh yoziladi,
  // norozilik bo'lsa admin/operatorga shikoyat bildirishnomasi yuboriladi.
  async completeQuality(
    id: string,
    dto: CompleteQualityCallDto,
    userId: string,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const followUp = await this.assertPendingFollowUp(id, companyId);
    if (followUp.kind !== FollowUpKind.QUALITY) {
      throw new BadRequestException("Bu sifat baholash qo'ng'irog'i emas");
    }

    // Baho 1–5 — botdagi bilan BIR shkala: natija bahodan hisoblanadi.
    const rating = dto.result === QualityCallResult.UNREACHABLE ? null : (dto.rating ?? null);
    const result: QualityCallResult =
      rating == null
        ? dto.result
        : rating >= 4
          ? QualityCallResult.SATISFIED
          : rating === 3
            ? QualityCallResult.NEUTRAL
            : QualityCallResult.DISSATISFIED;
    // Shikoyat — 1–3 (botdagi qoida bilan bir xil); bahosiz eski mijozda «norozi».
    const hasComplaint =
      rating != null ? rating <= LOW_RATING_MAX : result === QualityCallResult.DISSATISFIED;
    const note = dto.note?.trim() || null;
    const reason = dto.reason && isRatingReason(dto.reason) ? dto.reason : null;
    if (hasComplaint && !reason && !note) {
      throw new BadRequestException('Sababni tanlang yoki izoh yozing');
    }

    // «Javob bermadi» — birinchi marta ertasi kuni yana bir urinish, ikkinchi
    // marta yopiladi (ilgari bir bosishda yopilib, mijoz eshitilmay qolardi).
    if (result === QualityCallResult.UNREACHABLE) {
      const tries = await this.callLogRepo.count({
        where: {
          companyId,
          followUpId: id,
          type: CustomerCallLogType.QUALITY_UNREACHABLE,
        },
      });
      if (tries === 0) {
        const hour = await this.timings.valueOf(
          companyId,
          COMPANY_TIMINGS.QUALITY_CALL_HOUR,
        );
        followUp.scheduledAt = nextDayAtBusinessHour(new Date(), hour);
        if (note) followUp.notes = note;
        await this.followUpRepo.save(followUp);
        const c = await this.customersService.findOne(followUp.customerId);
        await this.callLogsService.log({
          customerId: followUp.customerId,
          operatorId: userId,
          type: CustomerCallLogType.QUALITY_UNREACHABLE,
          phoneNumber: c.phoneNumber,
          notes: note,
          orderId: followUp.orderId,
          followUpId: id,
          scheduledAt: followUp.scheduledAt,
        });
        return this.findOneWithRelations(id);
      }
    }

    followUp.status = CustomerFollowUpStatus.COMPLETED;
    // Kim qo'ng'iroq qilgani — bo'sh `operator_id` = botdan yopilgan.
    followUp.operatorId = userId;
    followUp.reasonCategory = reason;
    followUp.completedAt = new Date();
    followUp.satisfaction = this.satisfactionFromResult(result);
    followUp.rating = rating;
    followUp.hasComplaint = hasComplaint;
    followUp.outcomeNote = note;
    await this.followUpRepo.save(followUp);

    const customer = await this.customersService.findOne(followUp.customerId);
    await this.callLogsService.log({
      customerId: followUp.customerId,
      operatorId: userId,
      type: this.mapQualityCallResult(result),
      phoneNumber: customer.phoneNumber,
      notes: note,
      orderId: followUp.orderId,
      followUpId: id,
    });

    // Norozi — sifat SHIKOYATI (botdan ochilgan bo'lsa o'shanga qo'shiladi;
    // yangi ochilsa rahbar va menejerga bitta xabar).
    if (hasComplaint && followUp.orderId) {
      await this.complaints.openFromCall({
        companyId,
        orderId: followUp.orderId,
        customerId: followUp.customerId,
        customerName: customer.fullName,
        note,
        reason,
        userId,
        itemIds: dto.itemIds ?? [],
        rating,
      });
    }

    return this.findOneWithRelations(id);
  }

  // Sifat nazorati KPI: navbat (overdue/today/upcoming) + mamnunlik statistikasi.
  async getQualityStats() {
    const companyId = this.tenantService.requireCompanyId();
    const queue = await this.getQueueCounts(companyId, FollowUpKind.QUALITY);

    const rows = await this.followUpRepo
      .createQueryBuilder('followUp')
      .select('followUp.satisfaction', 'satisfaction')
      .addSelect('COUNT(*)', 'count')
      .where('followUp.companyId = :companyId', { companyId })
      .andWhere('followUp.kind = :kind', { kind: FollowUpKind.QUALITY })
      .andWhere('followUp.status = :status', {
        status: CustomerFollowUpStatus.COMPLETED,
      })
      .groupBy('followUp.satisfaction')
      .getRawMany<{
        satisfaction: CustomerSatisfaction | null;
        count: string;
      }>();

    let satisfied = 0;
    let neutral = 0;
    let dissatisfied = 0;
    let unreachable = 0;
    for (const row of rows) {
      const value = Number(row.count);
      if (row.satisfaction === CustomerSatisfaction.SATISFIED)
        satisfied = value;
      else if (row.satisfaction === CustomerSatisfaction.NEUTRAL)
        neutral = value;
      else if (row.satisfaction === CustomerSatisfaction.DISSATISFIED)
        dissatisfied = value;
      else if (row.satisfaction == null) unreachable = value;
    }

    const rated = satisfied + neutral + dissatisfied;
    const satisfactionRate = rated
      ? Math.round((satisfied / rated) * 100)
      : null;

    return {
      queue,
      satisfied,
      neutral,
      dissatisfied,
      unreachable,
      rated,
      satisfactionRate,
    };
  }

  private satisfactionFromResult(
    result: QualityCallResult,
  ): CustomerSatisfaction | null {
    switch (result) {
      case QualityCallResult.SATISFIED:
        return CustomerSatisfaction.SATISFIED;
      case QualityCallResult.NEUTRAL:
        return CustomerSatisfaction.NEUTRAL;
      case QualityCallResult.DISSATISFIED:
        return CustomerSatisfaction.DISSATISFIED;
      default:
        return null;
    }
  }

  private mapQualityCallResult(result: QualityCallResult): CustomerCallLogType {
    switch (result) {
      case QualityCallResult.SATISFIED:
        return CustomerCallLogType.QUALITY_SATISFIED;
      case QualityCallResult.NEUTRAL:
        return CustomerCallLogType.QUALITY_NEUTRAL;
      case QualityCallResult.DISSATISFIED:
        return CustomerCallLogType.QUALITY_COMPLAINT;
      default:
        return CustomerCallLogType.QUALITY_UNREACHABLE;
    }
  }

  async cancel(id: string, dto: CancelFollowUpDto, userId: string) {
    const companyId = this.tenantService.requireCompanyId();
    const followUp = await this.assertPendingFollowUp(id, companyId);
    await this.resolveFollowUp(
      id,
      companyId,
      CustomerFollowUpStatus.CANCELLED,
      {
        outcomeNote: dto.outcomeNote ?? null,
      },
    );

    const customer = await this.customersService.findOne(followUp.customerId);
    await this.callLogsService.log({
      customerId: followUp.customerId,
      operatorId: userId,
      type: CustomerCallLogType.FOLLOW_UP_CANCELLED,
      phoneNumber: customer.phoneNumber,
      notes: dto.outcomeNote ?? null,
      followUpId: id,
    });

    return this.findOneWithRelations(id);
  }

  async reschedule(id: string, dto: RescheduleFollowUpDto, userId: string) {
    const companyId = this.tenantService.requireCompanyId();
    const followUp = await this.assertPendingFollowUp(id, companyId);
    followUp.scheduledAt = new Date(dto.scheduledAt);
    if (dto.notes !== undefined) {
      followUp.notes = dto.notes?.trim() || null;
    }
    await this.followUpRepo.save(followUp);

    const customer = await this.customersService.findOne(followUp.customerId);
    await this.callLogsService.log({
      customerId: followUp.customerId,
      operatorId: userId,
      type: CustomerCallLogType.FOLLOW_UP_RESCHEDULED,
      phoneNumber: customer.phoneNumber,
      notes: dto.notes ?? followUp.notes,
      followUpId: id,
      scheduledAt: followUp.scheduledAt,
    });

    return this.findOneWithRelations(id);
  }

  /**
   * Qo'ng'iroqni OLDINDAN rejalashtirish — qo'ng'iroq bo'lib o'tmagan.
   *
   * `handleOperatorCall` ning «qayta qo'ng'iroq» shoxidan farqi: u yerda
   * operator mijoz bilan HOZIR gaplashgan, shuning uchun qo'ng'iroq
   * jurnaliga yozuv tushadi. Bu yerda (AI yordamchi tavsiyasi bilan,
   * masalan qaytmay qo'ygan mijozga) hech kim gaplashmagan — jurnal yozuvi
   * soxta dalil bo'lardi. Odamda ochiq murojaat bo'lsa yangisi
   * ochilmaydi (navbatda bir odam ikki marta turmasin).
   */
  async scheduleSalesCall(
    input: { customerId: string; scheduledAt: Date; note: string },
    user: AuthUser,
  ): Promise<{ scheduled: boolean }> {
    // Boshqa korxona mijozi bo'lsa NotFound — tenant chegarasi.
    const customer = await this.customersService.findOne(input.customerId);
    // Endi «Murojaatlar» ga (sotuv qo'ng'iroqlari birlashtirilgan): ochiq
    // murojaati bor odamga ikkinchisi ochilmaydi.
    const scheduled = await this.orderRequests.schedulePlannedCall({
      customer,
      userId: user.userId,
      callbackAt: input.scheduledAt,
      note: input.note.trim().slice(0, 500) || null,
    });
    return { scheduled: !!scheduled };
  }

  private async getQueueCounts(companyId: string, kind: FollowUpKind) {
    const { todayStart, tomorrowStart } = this.businessDayBounds();

    const base = this.followUpRepo
      .createQueryBuilder('followUp')
      .where('followUp.companyId = :companyId', { companyId })
      .andWhere('followUp.kind = :kind', { kind })
      .andWhere('followUp.status = :status', {
        status: CustomerFollowUpStatus.PENDING,
      });

    const [overdue, today, upcoming, total] = await Promise.all([
      base
        .clone()
        .andWhere('followUp.scheduledAt < :todayStart', { todayStart })
        .getCount(),
      base
        .clone()
        .andWhere(
          'followUp.scheduledAt >= :todayStart AND followUp.scheduledAt < :tomorrowStart',
          { todayStart, tomorrowStart },
        )
        .getCount(),
      base
        .clone()
        .andWhere('followUp.scheduledAt >= :tomorrowStart', { tomorrowStart })
        .getCount(),
      base.clone().getCount(),
    ]);

    return { overdue, today, upcoming, total };
  }

  // Biznes mintaqasi (Tashkent) bo'yicha bugungi va ertangi kun boshini qaytaradi.
  // Urgency (kechikkan/bugun/kelgusi) sof kun asosida hisoblanadi — soatga bog'liq emas.
  private businessDayBounds() {
    const now = new Date();
    const todayStart = businessDayStartUtc(now);
    const tomorrowStart = new Date(todayStart.getTime() + 24 * 60 * 60 * 1000);
    return { todayStart, tomorrowStart };
  }

  private async getHistoryCounts(companyId: string, kind: FollowUpKind) {
    const countByStatus = async (status: CustomerFollowUpStatus) =>
      this.followUpRepo.count({
        where: { companyId, kind, status },
      });

    const [completed, cancelled, converted] = await Promise.all([
      countByStatus(CustomerFollowUpStatus.COMPLETED),
      countByStatus(CustomerFollowUpStatus.CANCELLED),
      countByStatus(CustomerFollowUpStatus.CONVERTED),
    ]);

    return {
      completed,
      cancelled,
      converted,
      total: completed + cancelled + converted,
    };
  }

  private mapHistoryItem(item: CustomerFollowUp) {
    return {
      id: item.id,
      kind: item.kind,
      status: item.status,
      scheduledAt: item.scheduledAt,
      completedAt: item.completedAt,
      notes: item.notes,
      reasonCategory: item.reasonCategory,
      outcomeNote: item.outcomeNote,
      satisfaction: item.satisfaction,
      hasComplaint: item.hasComplaint,
      customer: item.customer
        ? {
            id: item.customer.id,
            fullName: item.customer.fullName,
            phoneNumber: item.customer.phoneNumber,
            segment: item.customer.segment,
          }
        : null,
      operator: item.operator
        ? { id: item.operator.id, fullName: item.operator.fullName }
        : null,
      order: item.order
        ? {
            id: item.order.id,
            orderNumber: item.order.orderNumber,
            fulfillmentMode: item.order.fulfillmentMode ?? 'workshop',
            ...this.botRating(item),
          }
        : null,
      createdAt: item.createdAt,
    };
  }

  /**
   * Mijozning botdagi bahosi — qo'ng'iroq kartasida (operator muammoni
   * bilib qo'ng'iroq qilsin) va tarixda («botda baholadi» — operatorsiz
   * yopilgan). Qoida: `QualityFollowUpHandler.applyBotRating`.
   */
  private botRating(item: CustomerFollowUp) {
    if (item.kind !== FollowUpKind.QUALITY || !item.order?.customerRating) {
      return {};
    }
    return {
      customerRating: item.order.customerRating,
      customerRatingComment: item.order.customerRatingComment ?? null,
      customerRatingReason: item.order.customerRatingReason ?? null,
    };
  }

  private mapQueueItem(item: CustomerFollowUp) {
    const scheduledAt = new Date(item.scheduledAt);
    const { todayStart, tomorrowStart } = this.businessDayBounds();

    let urgency: 'overdue' | 'today' | 'upcoming' = 'upcoming';
    if (scheduledAt < todayStart) urgency = 'overdue';
    else if (scheduledAt < tomorrowStart) urgency = 'today';

    return {
      id: item.id,
      kind: item.kind,
      scheduledAt: item.scheduledAt,
      notes: item.notes,
      reasonCategory: item.reasonCategory,
      urgency,
      customer: item.customer
        ? {
            id: item.customer.id,
            fullName: item.customer.fullName,
            phoneNumber: item.customer.phoneNumber,
            phoneNumber2: item.customer.phoneNumber2,
            address: item.customer.address,
            segment: item.customer.segment,
          }
        : null,
      operator: item.operator
        ? { id: item.operator.id, fullName: item.operator.fullName }
        : null,
      // Sifat qo'ng'irog'i uchun — qaysi buyurtma yetkazilganidan keyin.
      order: item.order
        ? {
            id: item.order.id,
            orderNumber: item.order.orderNumber,
            deliveredAt: item.order.deliveredAt,
            fulfillmentMode: item.order.fulfillmentMode ?? 'workshop',
            ...this.botRating(item),
          }
        : null,
      createdAt: item.createdAt,
    };
  }

  private async findOneWithRelations(
    id: string,
    manager = this.followUpRepo.manager,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const followUp = await manager.findOne(CustomerFollowUp, {
      where: { id, companyId },
      relations: ['customer', 'operator', 'order'],
    });
    if (!followUp) {
      throw new NotFoundException("Qayta qo'ng'iroq topilmadi");
    }
    return followUp;
  }

  private async assertPendingFollowUp(
    id: string,
    companyId: string,
    manager = this.followUpRepo.manager,
  ) {
    const followUp = await manager.findOne(CustomerFollowUp, {
      where: { id, companyId },
    });
    if (!followUp) {
      throw new NotFoundException("Qayta qo'ng'iroq topilmadi");
    }
    if (followUp.status !== CustomerFollowUpStatus.PENDING) {
      throw new BadRequestException(
        "Bu qayta qo'ng'iroq allaqachon yakunlangan",
      );
    }
    return followUp;
  }

  private async resolveFollowUp(
    id: string,
    companyId: string,
    status: CustomerFollowUpStatus,
    extra: { orderId?: string; outcomeNote?: string | null },
    manager = this.followUpRepo.manager,
  ) {
    const followUp = await manager.findOne(CustomerFollowUp, {
      where: { id, companyId },
    });
    if (!followUp) {
      throw new NotFoundException("Qayta qo'ng'iroq topilmadi");
    }
    // Buyurtma event listener birinchi bo'lib convert qilishi mumkin — qayta urinish xato emas.
    if (followUp.status !== CustomerFollowUpStatus.PENDING) {
      if (
        status === CustomerFollowUpStatus.CONVERTED &&
        followUp.status === CustomerFollowUpStatus.CONVERTED &&
        (!extra.orderId || followUp.orderId === extra.orderId)
      ) {
        return followUp;
      }
      throw new BadRequestException(
        "Bu qayta qo'ng'iroq allaqachon yakunlangan",
      );
    }
    followUp.status = status;
    followUp.completedAt = new Date();
    if (extra.orderId !== undefined) followUp.orderId = extra.orderId;
    if (extra.outcomeNote !== undefined)
      followUp.outcomeNote = extra.outcomeNote;
    await manager.save(followUp);
    return followUp;
  }

  private async findOldestPendingSalesFollowUp(
    customerId: string,
    companyId: string,
  ) {
    return this.followUpRepo.findOne({
      where: {
        companyId,
        customerId,
        kind: FollowUpKind.SALES,
        status: CustomerFollowUpStatus.PENDING,
      },
      order: { scheduledAt: 'ASC' },
      relations: ['customer', 'operator', 'order'],
    });
  }
}
