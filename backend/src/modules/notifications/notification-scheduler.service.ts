import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Between,
  In,
  IsNull,
  LessThanOrEqual,
  MoreThan,
  Not,
  Repository,
} from 'typeorm';
import {
  CustomerFollowUpStatus,
  FollowUpKind,
  NotificationCategory,
  NotificationChannel,
  OrderFulfillmentMode,
  OrderLifecycleStatus,
  OrderPriority,
  UserRole,
} from '../../common/enums';
import { Order } from '../../entities/order.entity';
import { Customer } from '../../entities/customer.entity';
import { CustomerFollowUp } from '../../entities/customer-follow-up.entity';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { NotificationsService } from './notifications.service';
import { NotificationRecipientsService } from './notification-recipients.service';
import { RoutedNotification, RoutedOutbound } from './notification.types';
import {
  businessDateKey,
  businessDateTimeLabel,
  businessHour,
} from '../../common/utils/business-time.util';
import { COPY } from '../telegram-bot/telegram-copy';
import { notificationEmoji } from './notification-emoji';

// Tezkor buyurtma qancha vaqt olinmasa eslatma beriladi.
const EXPRESS_WAIT_MINUTES = 20;
/** Sex/qadoq/tayyor bosqichida tezkor uzoq tursa — eslatma. */
const EXPRESS_STAGE_MINUTES = 45;

// Qolgan vaqtni aniq o'zbekcha yozadi: "45 daqiqa", "1 soat", "1 soat 20 daqiqa".
function formatRemaining(minutes: number): string {
  const m = Math.max(1, Math.round(minutes));
  if (m < 60) return `${m} daqiqa`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem === 0 ? `${h} soat` : `${h} soat ${rem} daqiqa`;
}

// Vaqtga bog'liq eslatmalarni (cron) yuboradi. Har bir eslatma bir marta —
// notification_reminders jadvalidagi unikal kalit orqali takrorlanmaydi.
@Injectable()
export class NotificationSchedulerService {
  private readonly logger = new Logger(NotificationSchedulerService.name);

  constructor(
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(CustomerFollowUp)
    private readonly followUpRepo: Repository<CustomerFollowUp>,
    @InjectRepository(Customer)
    private readonly customerRepo: Repository<Customer>,
    @InjectRepository(NotificationReminder)
    private readonly reminderRepo: Repository<NotificationReminder>,
    private readonly notifications: NotificationsService,
    private readonly recipients: NotificationRecipientsService,
  ) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  async scan(): Promise<void> {
    await this.runSafely('pickup', () => this.pickupReminders());
    await this.runSafely('delivery', () => this.deliveryReminders());
    await this.runSafely('storage', () => this.storageRetrievalReminders());
    await this.runSafely('followUp', () => this.followUpReminders());
    await this.runSafely('express', () => this.expressReminders());
    await this.runSafely('debt', () => this.debtDueReminders());
  }

  // ===== Mijoz qarzi muddati (1 kun oldin + o'sha kuni ertalab) =====

  private async debtDueReminders(): Promise<void> {
    const customers = await this.customerRepo.find({
      where: { debtBalance: MoreThan('0'), debtDueAt: Not(IsNull()) },
    });
    if (customers.length === 0) return;

    const now = new Date();
    const todayStr = businessDateKey(now);
    const tomorrowStr = businessDateKey(
      new Date(now.getTime() + 24 * 3600_000),
    );
    const nowHour = businessHour(now);

    for (const customer of customers) {
      if (!customer.debtDueAt) continue;
      const dateStr = businessDateKey(customer.debtDueAt);

      // Muddatdan bir kun oldin.
      if (dateStr === tomorrowStr) {
        if (
          await this.claim(
            customer.companyId,
            `debtPrior:${customer.id}:${dateStr}`,
          )
        ) {
          await this.sendDebtReminder(customer, 'prior');
        }
      }
      // Muddat kelgan kuni ertalab (09:00 dan keyin).
      if (dateStr === todayStr && nowHour >= 9) {
        if (
          await this.claim(
            customer.companyId,
            `debtToday:${customer.id}:${dateStr}`,
          )
        ) {
          await this.sendDebtReminder(customer, 'today');
        }
      }
    }
  }

  private async sendDebtReminder(
    customer: Customer,
    stage: 'prior' | 'today',
  ): Promise<void> {
    const staff = await this.recipients.financeStaffAndAdmins(
      customer.companyId,
    );
    const amount = this.money(customer.debtBalance);

    const inApp: RoutedNotification[] = staff.map((recipientId) => ({
      recipientId,
      category: NotificationCategory.PAYMENT,
      type: 'debt_reminder',
      title:
        stage === 'prior'
          ? `Mijoz qarzi muddati ertaga — ${customer.fullName}`
          : `Mijoz qarzi muddati bugun — ${customer.fullName}`,
      body: `Qarz: ${amount} · Tel: ${customer.phoneNumber}`,
      data: {
        customerId: customer.id,
        url: `/customers/${customer.id}`,
        msg: stage === 'prior' ? 'debt_prior' : 'debt_today',
        name: customer.fullName,
        amount: customer.debtBalance,
        phone: customer.phoneNumber,
      },
    }));

    const outbound: RoutedOutbound[] = [];
    const debtSms =
      stage === 'prior'
        ? `Hurmatli mijoz, qarzingizni (${amount}) to'lash muddati ertaga tugaydi.`
        : `Hurmatli mijoz, bugun qarzingizni (${amount}) to'lash muddati.`;
    if (customer.telegramChatId) {
      outbound.push({
        channel: NotificationChannel.TELEGRAM,
        topic: 'customer_debt',
        to: customer.telegramChatId,
        text: COPY.notify(
          null,
          debtSms,
          null,
          notificationEmoji({ type: 'debt_reminder', topic: 'customer_debt' }),
        ),
        meta: { customerId: customer.id, audience: 'customer' },
      });
    } else if (customer.phoneNumber) {
      outbound.push({
        channel: NotificationChannel.SMS,
        topic: 'customer_debt',
        to: customer.phoneNumber,
        text: debtSms,
        meta: { customerId: customer.id },
      });
    }

    await this.notifications.deliver(customer.companyId, inApp, outbound, null);
  }

  // ===== Olib kelish vaqti yaqinlashdi (60 va 15 daqiqa) =====

  private async pickupReminders(): Promise<void> {
    const now = new Date();
    const in60 = new Date(now.getTime() + 60 * 60_000);

    const orders = await this.orderRepo.find({
      where: {
        status: OrderLifecycleStatus.PENDING,
        pickupScheduledAt: Between(now, in60),
      },
    });

    for (const order of orders) {
      if (!order.pickupScheduledAt) continue;
      const scheduledMs = order.pickupScheduledAt.getTime();
      const minutesLeft = (scheduledMs - now.getTime()) / 60_000;

      if (minutesLeft > 15 && minutesLeft <= 60) {
        if (
          await this.claim(
            order.companyId,
            `pickup60:${order.id}:${scheduledMs}`,
          )
        ) {
          await this.sendPickupReminder(order, minutesLeft);
        }
      }
      if (minutesLeft <= 15) {
        if (
          await this.claim(
            order.companyId,
            `pickup15:${order.id}:${scheduledMs}`,
          )
        ) {
          await this.sendPickupReminder(order, minutesLeft);
        }
      }
    }
  }

  private async sendPickupReminder(
    order: Order,
    minutesLeft: number,
  ): Promise<void> {
    const label = formatRemaining(minutesLeft);
    const recipientIds = new Set<string>();
    const isOnSite =
      order.fulfillmentMode === OrderFulfillmentMode.ON_SITE;
    const isOpen = isOnSite ? !order.onSiteWasherId : !order.driverId;

    if (isOnSite) {
      if (order.onSiteWasherId) {
        recipientIds.add(order.onSiteWasherId);
      } else {
        for (const id of await this.recipients.byRole(
          order.companyId,
          UserRole.ON_SITE_WASHER,
        )) {
          recipientIds.add(id);
        }
      }
    } else if (order.driverId) {
      recipientIds.add(order.driverId);
    } else {
      for (const id of await this.recipients.byRole(
        order.companyId,
        UserRole.DRIVER,
      )) {
        recipientIds.add(id);
      }
    }
    for (const id of await this.recipients.operatorsAndAdmins(
      order.companyId,
    )) {
      recipientIds.add(id);
    }
    if (recipientIds.size === 0) return;

    const whenStr = businessDateTimeLabel(order.pickupScheduledAt!);
    const body = isOpen
      ? `Ochiq buyurtma · Belgilangan vaqt: ${whenStr}`
      : `Belgilangan vaqt: ${whenStr}`;
    const titlePrefix = isOnSite ? 'Tashrifgacha' : 'Olib kelishgacha';
    const inApp: RoutedNotification[] = [...recipientIds].map(
      (recipientId) => ({
        recipientId,
        category: NotificationCategory.TASK,
        // Joyida yuvish eslatmasi alohida mavzuda sozlanadi (on_site).
        type: isOnSite ? 'on_site_reminder' : 'pickup_reminder',
        title: `${titlePrefix} ${label} qoldi — #${order.orderNumber}`,
        body,
          data: {
          orderId: order.id,
          orderNumber: order.orderNumber,
          url: `/orders/${order.id}`,
          fulfillmentMode: order.fulfillmentMode,
          msg: isOnSite
            ? isOpen
              ? 'onsite_reminder_open'
              : 'onsite_reminder'
            : isOpen
              ? 'pickup_reminder_open'
              : 'pickup_reminder',
          minutes: Math.round(minutesLeft),
          scheduledAt: order.pickupScheduledAt!.toISOString(),
        },
      }),
    );
    await this.notifications.deliver(order.companyId, inApp, [], null);
  }

  // ===== Yetkazish vaqti yaqinlashdi (60 va 15 daqiqa) =====

  private async deliveryReminders(): Promise<void> {
    const now = new Date();
    const in60 = new Date(now.getTime() + 60 * 60_000);

    const orders = await this.orderRepo.find({
      where: {
        status: OrderLifecycleStatus.READY_FOR_DELIVERY,
        deliveryScheduledAt: Between(now, in60),
      },
      relations: ['customer'],
    });

    for (const order of orders) {
      if (!order.deliveryScheduledAt) continue;
      const scheduledMs = order.deliveryScheduledAt.getTime();
      const minutesLeft = (scheduledMs - now.getTime()) / 60_000;

      if (minutesLeft > 15 && minutesLeft <= 60) {
        if (
          await this.claim(
            order.companyId,
            `delivery60:${order.id}:${scheduledMs}`,
          )
        ) {
          await this.sendDeliveryReminder(order, minutesLeft);
        }
      }
      if (minutesLeft <= 15) {
        if (
          await this.claim(
            order.companyId,
            `delivery15:${order.id}:${scheduledMs}`,
          )
        ) {
          await this.sendDeliveryReminder(order, minutesLeft);
        }
      }
    }
  }

  private async sendDeliveryReminder(
    order: Order,
    minutesLeft: number,
  ): Promise<void> {
    const label = formatRemaining(minutesLeft);
    const recipientIds = new Set<string>();
    const isOpen = !order.deliveryDriverId;
    if (order.deliveryDriverId) {
      recipientIds.add(order.deliveryDriverId);
    } else {
      // Ochiq yetkazish (haydovchi biriktirilmagan) — barcha haydovchilar ko'rsin,
      // kim bo'sh bo'lsa olib keladi. Olib kelish oqimidagi ochiq buyurtma bilan bir xil mantiq.
      for (const id of await this.recipients.byRole(
        order.companyId,
        UserRole.DRIVER,
      )) {
        recipientIds.add(id);
      }
    }
    // Nazorat uchun operator/admin har doim oladi.
    for (const id of await this.recipients.operatorsAndAdmins(
      order.companyId,
    )) {
      recipientIds.add(id);
    }
    if (recipientIds.size === 0) return;

    const whenStr = businessDateTimeLabel(order.deliveryScheduledAt!);
    const body = isOpen
      ? `Ochiq yetkazish · Belgilangan vaqt: ${whenStr}`
      : `Belgilangan vaqt: ${whenStr}`;
    const inApp: RoutedNotification[] = [...recipientIds].map(
      (recipientId) => ({
        recipientId,
        category: NotificationCategory.TASK,
        type: 'delivery_reminder',
        title: `Yetkazishgacha ${label} qoldi — #${order.orderNumber}`,
        body,
        data: {
          orderId: order.id,
          orderNumber: order.orderNumber,
          url: `/orders/${order.id}`,
          msg: isOpen ? 'delivery_reminder_open' : 'delivery_reminder',
          minutes: Math.round(minutesLeft),
          scheduledAt: order.deliveryScheduledAt!.toISOString(),
        },
      }),
    );
    await this.notifications.deliver(order.companyId, inApp, [], null);
  }

  // ===== Skladdagi buyurtmani topshirish vaqti (1 kun oldin + o'sha kuni ertalab) =====

  private async storageRetrievalReminders(): Promise<void> {
    const orders = await this.orderRepo.find({
      where: { status: OrderLifecycleStatus.IN_STORAGE },
      relations: ['customer'],
    });
    if (orders.length === 0) return;

    const now = new Date();
    const todayStr = businessDateKey(now);
    const tomorrowStr = businessDateKey(
      new Date(now.getTime() + 24 * 3600_000),
    );
    const nowHour = businessHour(now);

    for (const order of orders) {
      if (!order.expectedRetrievalAt) continue;
      const dateStr = businessDateKey(order.expectedRetrievalAt);

      // 1 kun oldin (topshirish sanasi ertaga bo'lsa).
      if (dateStr === tomorrowStr) {
        if (
          await this.claim(
            order.companyId,
            `storagePrior:${order.id}:${dateStr}`,
          )
        ) {
          await this.sendStorageReminder(order, 'prior');
        }
      }
      // O'sha kuni ertalab (09:00 dan keyin).
      if (dateStr === todayStr && nowHour >= 9) {
        if (
          await this.claim(
            order.companyId,
            `storageToday:${order.id}:${dateStr}`,
          )
        ) {
          await this.sendStorageReminder(order, 'today');
        }
      }
    }
  }

  private async sendStorageReminder(
    order: Order,
    stage: 'prior' | 'today',
  ): Promise<void> {
    const staff = await this.recipients.operatorsAndAdmins(order.companyId);
    const n = order.orderNumber;
    const title =
      stage === 'prior'
        ? `Ertaga topshirish — #${n}`
        : `Bugun topshirish kerak — #${n}`;

    const inApp: RoutedNotification[] = staff.map((recipientId) => ({
      recipientId,
      category: NotificationCategory.WAREHOUSE,
      type:
        stage === 'prior'
          ? 'storage_retrieval_prior'
          : 'storage_retrieval_today',
      title,
      body: 'Skladdagi buyurtmani mijozga topshirishga tayyorlang.',
      data: {
        orderId: order.id,
        orderNumber: order.orderNumber,
        url: `/warehouse`,
        msg: stage === 'prior' ? 'storage_prior' : 'storage_today',
      },
    }));

    const outbound: RoutedOutbound[] = [];
    const readySms =
      stage === 'prior'
        ? `Hurmatli mijoz, #${n} buyurtmangiz ertaga topshirishga tayyor bo'ladi.`
        : `Hurmatli mijoz, #${n} buyurtmangizni bugun olib ketishingiz mumkin.`;
    if (order.customer?.telegramChatId) {
      outbound.push({
        channel: NotificationChannel.TELEGRAM,
        topic: 'customer_ready',
        to: order.customer.telegramChatId,
        text: COPY.notify(
          null,
          readySms,
          null,
          notificationEmoji({
            type: 'order_packaged',
            topic: 'customer_ready',
          }),
        ),
        meta: {
          orderId: order.id,
          orderNumber: order.orderNumber,
          audience: 'customer',
        },
      });
    } else if (order.customer?.phoneNumber) {
      outbound.push({
        channel: NotificationChannel.SMS,
        topic: 'customer_ready',
        to: order.customer.phoneNumber,
        text: readySms,
        meta: { orderId: order.id, orderNumber: order.orderNumber },
      });
    }

    await this.notifications.deliver(order.companyId, inApp, outbound, null);
  }

  // ===== Qayta qo'ng'iroq vaqti keldi =====

  private async followUpReminders(): Promise<void> {
    const now = new Date();
    const due = await this.followUpRepo.find({
      where: {
        status: CustomerFollowUpStatus.PENDING,
        scheduledAt: LessThanOrEqual(now),
      },
      relations: ['customer', 'order'],
    });

    for (const followUp of due) {
      const isQuality = followUp.kind === FollowUpKind.QUALITY;
      const prefix = isQuality ? 'quality' : 'followup';
      const key = `${prefix}:${followUp.id}:${followUp.scheduledAt.getTime()}`;
      if (!(await this.claim(followUp.companyId, key))) continue;

      const recipientIds = new Set<string>();
      // Sifat qo'ng'irog'i — jamoa navbati (operatorsiz), operator + admin ko'radi.
      // Sotuv qo'ng'irog'i — mas'ul operator + admin.
      if (isQuality) {
        for (const id of await this.recipients.operatorsAndAdmins(
          followUp.companyId,
        )) {
          recipientIds.add(id);
        }
      } else {
        if (followUp.operatorId) recipientIds.add(followUp.operatorId);
        for (const id of await this.recipients.admins(followUp.companyId)) {
          recipientIds.add(id);
        }
      }
      if (recipientIds.size === 0) continue;

      const customerName = followUp.customer?.fullName ?? '';
      const orderNumber = followUp.order?.orderNumber;
      const title = isQuality
        ? "Sifat baholash qo'ng'irog'i vaqti keldi"
        : "Qayta qo'ng'iroq vaqti keldi";
      const body = isQuality
        ? [customerName, orderNumber ? `#${orderNumber}` : null]
            .filter(Boolean)
            .join(' · ') || null
        : customerName || null;

      const inApp: RoutedNotification[] = [...recipientIds].map(
        (recipientId) => ({
          recipientId,
          category: NotificationCategory.TASK,
          type: isQuality ? 'quality_call_reminder' : 'followup_reminder',
          title,
          body,
          data: {
            customerId: followUp.customerId,
            orderId: followUp.orderId,
            url: '/follow-ups',
            msg: isQuality ? 'quality_call_reminder' : 'followup_reminder',
            name: customerName,
          },
        }),
      );
      await this.notifications.deliver(followUp.companyId, inApp, [], null);
    }
  }

  // ===== Tezkor buyurtma kutmoqda / bosqichda tiqilib qolgan =====

  private async expressReminders(): Promise<void> {
    await this.expressPickupWaiting();
    await this.expressStageStuck();
  }

  /** Ochiq tezkor — hali haydovchi/yuvuvchi olmagan. */
  private async expressPickupWaiting(): Promise<void> {
    const cutoff = new Date(Date.now() - EXPRESS_WAIT_MINUTES * 60_000);
    const orders = await this.orderRepo.find({
      where: {
        priority: OrderPriority.EXPRESS,
        status: OrderLifecycleStatus.PENDING,
        createdAt: LessThanOrEqual(cutoff),
      },
    });

    for (const order of orders) {
      const isOnSite =
        order.fulfillmentMode === OrderFulfillmentMode.ON_SITE;
      if (isOnSite ? order.onSiteWasherId : order.driverId) continue;
      if (!(await this.claim(order.companyId, `express:${order.id}`))) continue;

      const recipientIds = new Set<string>();
      for (const id of await this.recipients.byRole(
        order.companyId,
        isOnSite ? UserRole.ON_SITE_WASHER : UserRole.DRIVER,
      )) {
        recipientIds.add(id);
      }
      for (const id of await this.recipients.operatorsAndAdmins(
        order.companyId,
      )) {
        recipientIds.add(id);
      }
      if (recipientIds.size === 0) continue;

      const inApp: RoutedNotification[] = [...recipientIds].map(
        (recipientId) => ({
          recipientId,
          category: NotificationCategory.TASK,
          type: 'express_waiting',
          title: isOnSite
            ? `Tezkor joyida yuvish hali olinmadi — #${order.orderNumber}`
            : `Tezkor buyurtma hali olinmadi — #${order.orderNumber}`,
          body: isOnSite
            ? 'Joyida yuvish vazifasini tezroq oling.'
            : 'Buyurtmani tezroq olib keling.',
          data: {
            orderId: order.id,
            orderNumber: order.orderNumber,
            url: `/orders/${order.id}`,
            fulfillmentMode: order.fulfillmentMode,
            msg: isOnSite ? 'express_waiting_onsite' : 'express_waiting',
          },
        }),
      );
      await this.notifications.deliver(order.companyId, inApp, [], null);
    }
  }

  /**
   * Tezkor sex/qadoq/tayyor bosqichida uzoq tursa — joriy rol + operator.
   * Har bosqich guruhi uchun bitta eslatma (claim kaliti).
   */
  private async expressStageStuck(): Promise<void> {
    const cutoff = new Date(Date.now() - EXPRESS_STAGE_MINUTES * 60_000);
    const buckets: {
      key: string;
      statuses: OrderLifecycleStatus[];
      role: UserRole | null;
      type: string;
      title: (n: number) => string;
      body: string;
      msg: string;
    }[] = [
      {
        key: 'wash',
        statuses: [
          OrderLifecycleStatus.QUEUED,
          OrderLifecycleStatus.WASHING,
        ],
        role: UserRole.WASHER,
        type: 'express_stuck_wash',
        title: (n) => `⚡ Tezkor yuvish kutmoqda — #${n}`,
        body: 'Tezkor buyurtma — yuvishni birinchi qiling.',
        msg: 'express_stuck_wash',
      },
      {
        key: 'pack',
        statuses: [
          OrderLifecycleStatus.WASHED,
          OrderLifecycleStatus.PACKAGING,
        ],
        role: UserRole.PACKAGER,
        type: 'express_stuck_pack',
        title: (n) => `⚡ Tezkor qadoqlash kutmoqda — #${n}`,
        body: 'Tezkor buyurtma — qadoqlashni birinchi qiling.',
        msg: 'express_stuck_pack',
      },
      {
        key: 'ready',
        statuses: [
          OrderLifecycleStatus.PACKAGED,
          OrderLifecycleStatus.READY_FOR_DELIVERY,
        ],
        role: null,
        type: 'express_stuck_ready',
        title: (n) => `⚡ Tezkor yetkazish kutmoqda — #${n}`,
        body: 'Tezkor buyurtma tayyor — yetkazishni tezroq rejalashtiring.',
        msg: 'express_stuck_ready',
      },
    ];

    for (const bucket of buckets) {
      const orders = await this.orderRepo.find({
        where: {
          priority: OrderPriority.EXPRESS,
          status: In(bucket.statuses),
          updatedAt: LessThanOrEqual(cutoff),
        },
      });

      for (const order of orders) {
        if (order.fulfillmentMode === OrderFulfillmentMode.ON_SITE) continue;
        if (
          !(await this.claim(
            order.companyId,
            `express-${bucket.key}:${order.id}`,
          ))
        ) {
          continue;
        }

        const recipientIds = new Set<string>(
          await this.recipients.operatorsAndAdmins(order.companyId),
        );
        if (bucket.role) {
          for (const id of await this.recipients.byRole(
            order.companyId,
            bucket.role,
          )) {
            recipientIds.add(id);
          }
        }
        if (recipientIds.size === 0) continue;

        const inApp: RoutedNotification[] = [...recipientIds].map(
          (recipientId) => ({
            recipientId,
            category: NotificationCategory.TASK,
            type: bucket.type,
            title: bucket.title(order.orderNumber),
            body: bucket.body,
            data: {
              orderId: order.id,
              orderNumber: order.orderNumber,
              url: `/orders/${order.id}`,
              fulfillmentMode: order.fulfillmentMode,
              msg: bucket.msg,
            },
          }),
        );
        await this.notifications.deliver(order.companyId, inApp, [], null);
      }
    }
  }

  // ===== Yordamchilar =====

  // Summani "50 000 so'm" ko'rinishida (mingliklarni ajratib).
  private money(value: string): string {
    const n = Math.round(Number(value) || 0);
    return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + " so'm";
  }

  // Eslatmani "band qiladi" — birinchi marta true, keyingi safar (unikal kalit) false.
  private async claim(
    companyId: string,
    reminderKey: string,
  ): Promise<boolean> {
    try {
      await this.reminderRepo.insert({ companyId, reminderKey });
      return true;
    } catch {
      // Unikal kalit buzilishi = allaqachon yuborilgan.
      return false;
    }
  }

  private async runSafely(
    name: string,
    fn: () => Promise<void>,
  ): Promise<void> {
    try {
      await fn();
    } catch (err) {
      this.logger.error(`Eslatma skaneri xatoligi (${name}): ${String(err)}`);
    }
  }
}
