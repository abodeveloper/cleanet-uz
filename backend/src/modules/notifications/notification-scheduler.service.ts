import { dryReadyAtOf } from '../../common/utils/drying-ready.util';
import { dryingPlaceLabel } from '../../common/utils/place-area-names.util';
import type { WorkshopLaborSide } from '../../common/utils/workshop-labor.util';
import {
  smsAmount,
  smsDebt,
  smsPickupReminder,
  smsSenderName,
} from '../sms/customer-sms';
import type { CustomerFeedDraft } from './customer-feed.service';
import { Injectable, Logger } from '@nestjs/common';
import {
  orderWindow,
  reminderAnchor,
  timeWindowLabel,
  windowWire,
} from '../../common/utils/time-window.util';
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
  DomainAuditEntityType,
  FollowUpKind,
  LossCaseStatus,
  NotificationCategory,
  NotificationChannel,
  OrderFulfillmentMode,
  OrderLifecycleStatus,
  OrderLogisticsMode,
  OrderType,
  UserRole,
} from '../../common/enums';
import { Order } from '../../entities/order.entity';
import { OrderItem } from '../../entities/order-item.entity';
import { OrderItemWork } from '../../entities/order-item-work.entity';
import { Customer } from '../../entities/customer.entity';
import { DomainAuditLog } from '../../entities/domain-audit-log.entity';
import { CustomerFollowUp } from '../../entities/customer-follow-up.entity';
import { batchStaffNotifications } from './reminder-batch';
import {
  lateItems,
  lateReminder,
  morningReminder,
  MORNING_WINDOW_HOURS,
} from './workshop-start-reminder';
import { loadPlaceAreaNames } from '../../common/utils/place-area-names.util';
import { loadWorkshopStarts } from '../../common/utils/workshop-starts.query';
import { isWorkingDate } from '../../common/settings/work-calendar';
import { loadAway } from '../operations/workshop-team';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { OrderItemLossCase } from '../../entities/order-item-loss-case.entity';
import { NotificationsService } from './notifications.service';
import { NotificationRecipientsService } from './notification-recipients.service';
import { RoutedNotification, RoutedOutbound } from './notification.types';
import {
  businessDateKey,
  businessDateTimeLabel,
  businessHour,
} from '../../common/utils/business-time.util';
import {
  card as factCard,
  COPY,
  esc,
  fact,
} from '../telegram-bot/telegram-copy';
import { CUSTOMER_COPY } from '../telegram-bot/telegram-customer-copy';
import { L, withBotLocale } from '../telegram-bot/telegram-locale';
import {
  formatBusinessDay,
  formatSom as formatSomL,
} from '../telegram-bot/telegram-order-format';
import { notificationEmoji } from './notification-emoji';
import { actorLabelUz } from './notification-actor';
import { CompanyTimingsService } from '../../common/services/company-timings.service';
import { COMPANY_TIMINGS } from '../../common/settings/timing-rules';

// Tezkor buyurtma qancha vaqt olinmasa eslatma beriladi.
// Eslatma oralig'i endi korxona sozlamasidan (`timing_rules`). Bu yerdagi
// qiymatlar faqat SO'ROV oynasini kengaytirish uchun — har buyurtma o'z
// korxonasining sozlamasi bo'yicha filtrlanadi.
const MAX_REMINDER_LEAD_MINUTES = 720;
/** Sex/qadoq/tayyor bosqichida tezkor uzoq tursa — eslatma. */
// So'rov oynasi eng QISQA sozlama bo'yicha ochiladi (hech bir korxona
// o'tkazib yuborilmasin), keyin har biri o'z chegarasi bilan filtrlanadi.
/** Undan qisqa quritishga eslatma kerak emas — har tikda yangilarini o'qimaymiz. */
const MIN_DRYING_MINUTES = 15;
/** Bundan eski buyum baribir xabar qilingan — qayta o'qimaymiz. */
const DRYING_LOOKBACK_DAYS = 7;
const MIN_EXPRESS_WAIT_MINUTES = 5;
const MIN_EXPRESS_STAGE_MINUTES = 5;

// Qolgan vaqtni aniq o'zbekcha yozadi: "45 daqiqa", "1 soat", "1 soat 20 daqiqa".
/**
 * Qolgan/o'tgan vaqt: «45 daqiqa», «3 soat 20 daqiqa», «1 kun 15 soat».
 *
 * Kun birligi shart: tezkor buyurtma bir kechada qolib ketsa «39 soat 25
 * daqiqa» deb yozilardi — o'qib bo'lmaydigan raqam. Ikkitadan ortiq birlik
 * ko'rsatilmaydi, eng katta ikkitasi yetarli.
 */
/**
 * Buyurtmaning REJALASHTIRILGAN VAQTI — rejimga qarab boshqa ustunda.
 *
 * Sexda haydovchi mijozdan olib keladi (`pickup_scheduled_at`), joyida
 * yuvishda esa yuvuvchi manzilga boradi (`on_site_scheduled_at`). Ikkalasi
 * ham «shu vaqtga kelishilgan» degani, shuning uchun eslatma bitta.
 */
function scheduledVisitOrPickupAt(order: Order): Date | null {
  return order.fulfillmentMode === OrderFulfillmentMode.ON_SITE
    ? (order.onSiteScheduledAt ?? order.pickupScheduledAt ?? null)
    : reminderAnchor(orderWindow(order, 'pickup'));
}

function formatRemaining(minutes: number): string {
  const m = Math.max(1, Math.round(minutes));
  if (m < 60) return `${m} daqiqa`;
  const totalHours = Math.floor(m / 60);
  if (totalHours < 24) {
    const rem = m % 60;
    return rem === 0 ? `${totalHours} soat` : `${totalHours} soat ${rem} daqiqa`;
  }
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  return hours === 0 ? `${days} kun` : `${days} kun ${hours} soat`;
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
    @InjectRepository(OrderItem)
    private readonly itemRepo: Repository<OrderItem>,
    @InjectRepository(NotificationReminder)
    private readonly reminderRepo: Repository<NotificationReminder>,
    @InjectRepository(OrderItemLossCase)
    private readonly lossCaseRepo: Repository<OrderItemLossCase>,
    private readonly notifications: NotificationsService,
    private readonly recipients: NotificationRecipientsService,
    private readonly timings: CompanyTimingsService,
  ) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  async scan(): Promise<void> {
    // Bir tekshiruvda bir odamga bir turdagi bitta xabar (`reminder-batch.ts`).
    this.batch = new Map();
    try {
      await this.scanAll();
    } finally {
      const batch = this.batch;
      this.batch = null;
      for (const [companyId, items] of batch) {
        await this.runSafely('batch', () =>
          this.notifications.deliver(companyId, batchStaffNotifications(items), [], null),
        );
      }
    }
  }

  /** Tekshiruv paytida xodim xabarlari shu yerda yig'iladi (`null` — darhol). */
  private batch: Map<string, RoutedNotification[]> | null = null;

  private async deliverStaff(
    companyId: string,
    inApp: RoutedNotification[],
    outbound: Parameters<NotificationsService['deliver']>[2] = [],
  ): Promise<void> {
    if (!this.batch) {
      await this.notifications.deliver(companyId, inApp, outbound, null);
      return;
    }
    // Mijozga ketadigan xabar kutmaydi — u har mijozning o'ziniki.
    if (outbound.length) await this.notifications.deliver(companyId, [], outbound, null);
    const list = this.batch.get(companyId) ?? [];
    list.push(...inApp);
    this.batch.set(companyId, list);
  }

  private async scanAll(): Promise<void> {
    await this.runSafely('pickup', () => this.pickupReminders());
    await this.runSafely('delivery', () => this.deliveryReminders());
    await this.runSafely('storage', () => this.storageRetrievalReminders());
    await this.runSafely('promise', () => this.promiseDeadlineReminders());
    await this.runSafely('workshopStart', () => this.workshopStartReminders());
    await this.runSafely('followUp', () => this.followUpReminders());
    await this.runSafely('express', () => this.expressReminders());
    await this.runSafely('drying', () => this.dryingReadyReminders());
    await this.runSafely('debt', () => this.debtDueReminders());
    await this.runSafely('lossCases', () => this.lossCaseOverdueReminders());
  }

  // ===== Kechikkan yo'qotish tergovi — kuniga bir marta =====

  /**
   * Muddati o'tgan OCHIQ ish haqida eslatma.
   *
   * Nega kerak: yo'qotish hech kimning navbatida turmaydi — u buyurtma
   * oqimidan chiqib ketgan. Eslatma bo'lmasa ish oylab «ochiq» bo'lib
   * yotardi va aynan shu holat foydalanuvchini «yo'qolgan buyum bilan
   * ishlaydigan qism yo'q» degan xulosaga olib kelgan edi.
   *
   * Muddat sozlamadan (`loss_investigation_days`); 0 bo'lsa ish
   * ochilganda `due_at` YOZILMAYDI, ya'ni bu skaner uni ko'rmaydi.
   */
  private async lossCaseOverdueReminders(): Promise<void> {
    const cases = await this.lossCaseRepo.find({
      where: {
        status: Not(LossCaseStatus.RESOLVED),
        dueAt: LessThanOrEqual(new Date()),
      },
      relations: ['order', 'order.customer', 'orderItem'],
    });
    if (cases.length === 0) return;

    const now = new Date();
    const todayStr = businessDateKey(now);
    const nowHour = businessHour(now);
    const timings = await this.timings.forCompanies(
      cases.map((c) => c.companyId),
    );

    for (const lossCase of cases) {
      const rules = timings.get(lossCase.companyId);
      const reminderHour = rules?.[COMPANY_TIMINGS.DAY_REMINDER_HOUR] ?? 9;
      if (nowHour < reminderHour) continue;
      // Kalit sozlamaga bog'liq EMAS — sozlama o'zgarganda eslatma
      // qaytadan yuborilmasin.
      if (
        !(await this.claim(
          lossCase.companyId,
          `lossOverdue:${lossCase.id}:${todayStr}`,
        ))
      ) {
        continue;
      }
      await this.sendLossCaseOverdue(lossCase);
      await this.lossCaseRepo.update(lossCase.id, { lastReminderAt: now });
    }
  }

  private async sendLossCaseOverdue(
    lossCase: OrderItemLossCase,
  ): Promise<void> {
    const companyId = lossCase.companyId;
    const n = lossCase.order?.orderNumber ?? null;
    const shortId = lossCase.orderItem?.shortId ?? null;
    const customerName = lossCase.order?.customer?.fullName ?? null;
    const resolvers = await this.recipients.lossResolvers(companyId);

    const base = {
      orderId: lossCase.orderId,
      ...(n ? { orderNumber: n } : {}),
      url: `/losses/${lossCase.id}`,
      ...(shortId ? { shortId } : {}),
      ...(customerName ? { customerName } : {}),
    };
    const body = [
      shortId ? `Buyum: ${shortId}` : null,
      customerName ? `Mijoz: ${customerName}` : null,
      'Buyum topildimi yoki tovon beriladimi — qaror kutilmoqda',
    ]
      .filter(Boolean)
      .join(' · ');

    // NAZORAT varianti yo'q: ish biriktirilmaydi, ya'ni «kimni kutamiz?»
    // degan savol tug'ilmaydi — qaror shu huquqdagi HAR KIMDA, shuning
    // uchun hammasiga bir xil BAJARUVCHI matni ketadi.
    const inApp: RoutedNotification[] = resolvers.map((recipientId) => ({
      recipientId,
      category: NotificationCategory.TASK,
      type: 'loss_case_overdue',
      title: n
        ? `Topilmagan buyum ishi muddati o'tdi — № ${n}`
        : "Topilmagan buyum ishi muddati o'tdi",
      body,
      data: { ...base, msg: 'loss_case_overdue' },
    }));

    if (inApp.length === 0) return;
    await this.deliverStaff(companyId, inApp);
  }

  // ===== Mijoz qarzi muddati — oldindan ogohlantirish + o'sha kuni =====

  private async debtDueReminders(): Promise<void> {
    const customers = await this.customerRepo.find({
      where: { debtBalance: MoreThan('0'), debtDueAt: Not(IsNull()) },
      relations: ['company'],
    });
    if (customers.length === 0) return;

    const now = new Date();
    const todayStr = businessDateKey(now);
    const timings = await this.timings.forCompanies(
      customers.map((c) => c.companyId),
    );
    const nowHour = businessHour(now);

    for (const customer of customers) {
      if (!customer.debtDueAt) continue;
      const rules = timings.get(customer.companyId);
      const noticeDays = rules?.[COMPANY_TIMINGS.DEBT_NOTICE_DAYS] ?? 1;
      const reminderHour = rules?.[COMPANY_TIMINGS.DAY_REMINDER_HOUR] ?? 9;
      const noticeStr = businessDateKey(
        new Date(now.getTime() + noticeDays * 24 * 3600_000),
      );
      const dateStr = businessDateKey(customer.debtDueAt);

      // Muddatdan oldin ogohlantirish (sozlangan kun) — o'sha kuning
      // sozlangan SOATIDA. Ilgari soatga qaramasdi: muddat «ertaga» qilib
      // yopilsa eslatma yopilishdan 5 daqiqa keyin (kechasi ham) ketardi.
      if (noticeDays > 0 && dateStr === noticeStr && nowHour >= reminderHour) {
        if (
          (await this.claim(
            customer.companyId,
            `debtPrior:${customer.id}:${dateStr}`,
          )) &&
          !(await this.debtDueSetToday(customer, todayStr))
        ) {
          await this.sendDebtReminder(customer, 'prior');
        }
      }
      // Muddat kelgan kuni — sozlangan soatdan keyin (oldingisidan alohida).
      if (dateStr === todayStr && nowHour >= reminderHour) {
        if (
          (await this.claim(
            customer.companyId,
            `debtToday:${customer.id}:${dateStr}`,
          )) &&
          !(await this.debtDueSetToday(customer, todayStr))
        ) {
          await this.sendDebtReminder(customer, 'today');
        }
      }
    }
  }

  /**
   * Muddat BUGUN qo'yilganmi — o'sha kuni eslatma ma'nosiz: rahbar va mijoz
   * uni hozirgina kelishgan (yopilish xabarida muddat allaqachon aytilgan).
   * Manba — nazorat jurnalidagi oxirgi `debt_due` yozuvi
   * (`applyCustomerDebtDue`, `updateDebtDue`); alohida ustun kerak emas.
   * Kalit allaqachon egallangan, ya'ni bu so'rov kuniga bir marta.
   */
  private async debtDueSetToday(
    customer: Customer,
    todayStr: string,
  ): Promise<boolean> {
    const last = await this.customerRepo.manager.findOne(DomainAuditLog, {
      where: {
        companyId: customer.companyId,
        entityType: DomainAuditEntityType.CUSTOMER,
        entityId: customer.id,
        note: 'debt_due',
      },
      order: { createdAt: 'DESC' },
      select: ['id', 'createdAt'],
    });
    return !!last && businessDateKey(last.createdAt) === todayStr;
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
          ? 'Mijoz qarzi muddati ertaga tugaydi'
          : 'Mijoz qarzi muddati bugun tugaydi',
      body: [
        `Mijoz: ${customer.fullName}`,
        `Qarz: ${amount}`,
        `Tel: ${customer.phoneNumber}`,
      ].join(' · '),
      data: {
        customerId: customer.id,
        url: `/customers/${customer.id}`,
        msg: stage === 'prior' ? 'debt_prior' : 'debt_today',
        customerName: customer.fullName,
        amount: customer.debtBalance,
        phone: customer.phoneNumber,
      },
    }));

    // Mijozga: sarlavha + kartada qarz va muddat (yopilish xabari bilan bir
    // xil shakl). Ilgari bitta quruq jumla edi va sana aytilmasdi.
    const outbound: RoutedOutbound[] = [];
    const companyName = customer.company?.name ?? null;
    const emoji = notificationEmoji({
      type: 'debt_reminder',
      topic: 'customer_debt',
    });
    const render = (locale: 'uz' | 'ru') =>
      withBotLocale(locale, () =>
        [
          COPY.notify(
            companyName,
            stage === 'prior'
              ? L('Qarzni to‘lash muddati ertaga', 'Срок оплаты долга — завтра')
              : L('Bugun qarzni to‘lash muddati', 'Сегодня срок оплаты долга'),
            null,
            emoji,
          ),
          factCard([
            fact(L('Qarz', 'Долг'), formatSomL(customer.debtBalance)),
            fact(
              L('To‘lash muddati', 'Срок оплаты'),
              formatBusinessDay(customer.debtDueAt) ?? '',
            ),
          ]),
          esc(
            CUSTOMER_COPY.debtWhere(),
          ),
        ].join('\n\n'),
      );
    // SMS — Eskiz'da tasdiqlangan qat'iy shablon (`sms/customer-sms.ts`).
    const debtSms = smsDebt({
      company: smsSenderName(customer.company),
      amount: smsAmount(customer.debtBalance),
      stage,
    });
    // Telegram'siz egasida ham Telegram nusxasi yasaladi (`to` bo'sh) —
    // `deliver` uni faqat kartani kuzatadigan oila a'zolariga yuboradi.
    {
      outbound.push({
        channel: NotificationChannel.TELEGRAM,
        topic: 'customer_debt',
        to: customer.telegramChatId ?? '',
        text: render('uz'),
        meta: {
          customerId: customer.id,
          audience: 'customer',
          // Mijoz botda ruscha tanlagan bo'lsa (`TelegramChannel` tanlaydi).
          textRu: render('ru'),
          // Kabinetdagi «Xabarlar» nusxasi (Telegram qabul qilgach yoziladi).
          feed: {
            customerId: customer.id,
            kind: 'debt',
            title: {
              uz: stage === 'prior' ? 'Qarzni to‘lash muddati ertaga' : 'Bugun qarzni to‘lash muddati',
              ru: stage === 'prior' ? 'Срок оплаты долга — завтра' : 'Сегодня срок оплаты долга',
            },
            facts: {
              uz: withBotLocale('uz', () => [
                [L('Qarz', 'Долг'), formatSomL(customer.debtBalance)],
                [L('To‘lash muddati', 'Срок оплаты'), formatBusinessDay(customer.debtDueAt) ?? ''],
              ]),
              ru: withBotLocale('ru', () => [
                [L('Qarz', 'Долг'), formatSomL(customer.debtBalance)],
                [L('To‘lash muddati', 'Срок оплаты'), formatBusinessDay(customer.debtDueAt) ?? ''],
              ]),
            },
          } satisfies CustomerFeedDraft,
        },
      });
    }
    // Telegramdagi mijozga SMS — korxona sozlamasi (`CustomerSmsService.claim`).
    if (customer.phoneNumber) {
      outbound.push({
        channel: NotificationChannel.SMS,
        topic: 'customer_debt',
        to: customer.phoneNumber,
        text: debtSms,
        meta: {
          customerId: customer.id,
          smsKind: 'debt',
          hasTelegram: Boolean(customer.telegramChatId),
        },
      });
    }

    await this.deliverStaff(customer.companyId, inApp, outbound);
  }

  // ===== Olib kelish vaqti yaqinlashdi (korxona sozlamasi bo'yicha) =====

  private async pickupReminders(): Promise<void> {
    const now = new Date();
    // So'rov oynasi eng katta mumkin bo'lgan sozlama bo'yicha, keyin har
    // buyurtma O'Z korxonasining chegaralari bilan tekshiriladi.
    const window = new Date(now.getTime() + MAX_REMINDER_LEAD_MINUTES * 60_000);

    // Joyida yuvish vaqti BOSHQA ustunda (`on_site_scheduled_at`), shuning
    // uchun ikkita shart. Ilgari faqat `pickup_scheduled_at` so'ralardi va
    // joyida yuvish eslatmasi hech qachon yubormasdi: kod bor edi, lekin
    // unga hech qanday buyurtma tushmasdi. Endi bu yagona vaqt signali —
    // joyida yuvishda na tur, na shoshilinch qolgan.
    const orders = await this.orderRepo.find({
      where: [
        {
          status: OrderLifecycleStatus.PENDING,
          pickupScheduledAt: Between(now, window),
        },
        // «… gacha» — eslatma oxiriga qaraydi (boshi yarim tun).
        {
          status: OrderLifecycleStatus.PENDING,
          pickupWindowKind: 'until',
          pickupWindowEnd: Between(now, window),
        },
        {
          status: OrderLifecycleStatus.PENDING,
          onSiteScheduledAt: Between(now, window),
        },
      ],
      relations: ['customer'],
    });
    if (orders.length === 0) return;
    const timings = await this.timings.forCompanies(
      orders.map((o) => o.companyId),
    );

    for (const order of orders) {
      const scheduledAt = scheduledVisitOrPickupAt(order);
      if (!scheduledAt) continue;
      const rules = timings.get(order.companyId);
      if (!rules) continue;
      const first = rules[COMPANY_TIMINGS.REMINDER_FIRST_MINUTES];
      const last = rules[COMPANY_TIMINGS.REMINDER_LAST_MINUTES];
      const scheduledMs = scheduledAt.getTime();
      const minutesLeft = (scheduledMs - now.getTime()) / 60_000;

      if (first > last && minutesLeft > last && minutesLeft <= first) {
        if (
          await this.claim(
            order.companyId,
            `pickupFirst:${order.id}:${scheduledMs}`,
          )
        ) {
          await this.sendPickupReminder(order, minutesLeft);
        }
      }
      if (minutesLeft <= last) {
        if (
          await this.claim(
            order.companyId,
            `pickupLast:${order.id}:${scheduledMs}`,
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
    // Kuzatuvchi nusxasi (shaxsiy sozlama shunga) — bajaruvchidan tashqari.
    const watchIds = new Set<string>();
    for (const id of await this.recipients.operatorsAndAdmins(
      order.companyId,
    )) {
      if (!recipientIds.has(id)) watchIds.add(id);
      recipientIds.add(id);
    }
    if (recipientIds.size === 0) return;

    const scheduledAt = scheduledVisitOrPickupAt(order)!;
    // Sexda — oraliq matni («Bugun, 14:00 gacha»), joyida — tashrif vaqti.
    const pickupWindow = isOnSite ? null : orderWindow(order, 'pickup');
    const whenStr =
      (pickupWindow && timeWindowLabel(pickupWindow)) ??
      businessDateTimeLabel(scheduledAt);
    const customer = order.customer?.fullName?.trim() || null;
    const body = [
      isOpen ? 'Ochiq buyurtma' : null,
      `Belgilangan vaqt: ${whenStr}`,
      customer ? `Mijoz: ${customer}` : null,
    ]
      .filter(Boolean)
      .join(' · ');
    const titlePrefix = isOnSite ? 'Tashrifgacha' : 'Olib kelishgacha';
    const inApp: RoutedNotification[] = [...recipientIds].map(
      (recipientId) => ({
        recipientId,
        category: NotificationCategory.TASK,
        // Joyida yuvish eslatmasi alohida mavzuda sozlanadi (on_site).
        type: isOnSite ? 'on_site_reminder' : 'pickup_reminder',
        watch: watchIds.has(recipientId),
        title: `${titlePrefix} ${label} qoldi — № ${order.orderNumber}`,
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
          // `when` ilovada shu uchtadan chiziladi — boshi yuboriladi, «…
          // gacha» da esa eslatma oxiriga qaragani matnni o'zgartirmaydi.
          ...(pickupWindow
            ? {
                scheduledAt: pickupWindow.at!.toISOString(),
                ...windowWire(pickupWindow),
              }
            : { scheduledAt: scheduledAt.toISOString() }),
          ...(customer ? { customerName: customer } : {}),
        },
      }),
    );
    await this.deliverStaff(order.companyId, inApp);
  }

  // ===== Yetkazish vaqti yaqinlashdi (60 va 15 daqiqa) =====

  private async deliveryReminders(): Promise<void> {
    const now = new Date();
    const window = new Date(now.getTime() + MAX_REMINDER_LEAD_MINUTES * 60_000);

    const orders = await this.orderRepo.find({
      where: [
        {
          status: OrderLifecycleStatus.READY_FOR_DELIVERY,
          deliveryScheduledAt: Between(now, window),
        },
        {
          status: OrderLifecycleStatus.READY_FOR_DELIVERY,
          deliveryWindowKind: 'until',
          deliveryWindowEnd: Between(now, window),
        },
      ],
      relations: ['customer'],
    });
    if (orders.length === 0) return;
    const timings = await this.timings.forCompanies(
      orders.map((o) => o.companyId),
    );

    for (const order of orders) {
      // «Kun davomida» da eslatma yo'q, «… gacha» da — oxiriga.
      const anchor = reminderAnchor(orderWindow(order, 'delivery'));
      if (!anchor) continue;
      const rules = timings.get(order.companyId);
      if (!rules) continue;
      const first = rules[COMPANY_TIMINGS.REMINDER_FIRST_MINUTES];
      const last = rules[COMPANY_TIMINGS.REMINDER_LAST_MINUTES];
      const scheduledMs = anchor.getTime();
      const minutesLeft = (scheduledMs - now.getTime()) / 60_000;

      if (first > last && minutesLeft > last && minutesLeft <= first) {
        if (
          await this.claim(
            order.companyId,
            `deliveryFirst:${order.id}:${scheduledMs}`,
          )
        ) {
          await this.sendDeliveryReminder(order, minutesLeft);
        }
      }
      if (minutesLeft <= last) {
        if (
          await this.claim(
            order.companyId,
            `deliveryLast:${order.id}:${scheduledMs}`,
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
    const watchIds = new Set<string>();
    for (const id of await this.recipients.operatorsAndAdmins(
      order.companyId,
    )) {
      if (!recipientIds.has(id)) watchIds.add(id);
      recipientIds.add(id);
    }
    if (recipientIds.size === 0) return;

    const window = orderWindow(order, 'delivery');
    const whenStr = timeWindowLabel(window);
    const customer = order.customer?.fullName?.trim() || null;
    const body = [
      isOpen ? 'Ochiq yetkazish' : null,
      `Belgilangan vaqt: ${whenStr}`,
      customer ? `Mijoz: ${customer}` : null,
    ]
      .filter(Boolean)
      .join(' · ');
    const inApp: RoutedNotification[] = [...recipientIds].map(
      (recipientId) => ({
        recipientId,
        category: NotificationCategory.TASK,
        type: 'delivery_reminder',
        watch: watchIds.has(recipientId),
        title: `Yetkazishgacha ${label} qoldi — № ${order.orderNumber}`,
        body,
        data: {
          orderId: order.id,
          orderNumber: order.orderNumber,
          url: `/orders/${order.id}`,
          msg: isOpen ? 'delivery_reminder_open' : 'delivery_reminder',
          minutes: Math.round(minutesLeft),
          scheduledAt: order.deliveryScheduledAt!.toISOString(),
          ...windowWire(window),
          ...(customer ? { customerName: customer } : {}),
        },
      }),
    );
    await this.deliverStaff(order.companyId, inApp);
  }

  // ===== Ombordagi buyurtmani topshirish — oldindan + o'sha kuni =====

  private async storageRetrievalReminders(): Promise<void> {
    const orders = await this.orderRepo.find({
      where: { status: OrderLifecycleStatus.IN_STORAGE },
      relations: ['customer', 'customer.company'],
    });
    if (orders.length === 0) return;

    const now = new Date();
    const todayStr = businessDateKey(now);
    const nowHour = businessHour(now);
    const timings = await this.timings.forCompanies(
      orders.map((o) => o.companyId),
    );

    for (const order of orders) {
      if (!order.expectedRetrievalAt) continue;
      const rules = timings.get(order.companyId);
      const noticeDays = rules?.[COMPANY_TIMINGS.STORAGE_NOTICE_DAYS] ?? 1;
      const reminderHour = rules?.[COMPANY_TIMINGS.DAY_REMINDER_HOUR] ?? 9;
      const noticeStr = businessDateKey(
        new Date(now.getTime() + noticeDays * 24 * 3600_000),
      );
      const dateStr = businessDateKey(order.expectedRetrievalAt);

      // Oldindan ogohlantirish (sozlangan kun oldin).
      if (noticeDays > 0 && dateStr === noticeStr) {
        if (
          await this.claim(
            order.companyId,
            `storagePrior:${order.id}:${dateStr}`,
          )
        ) {
          await this.sendStorageReminder(order, 'prior');
        }
      }
      // O'sha kuni — sozlangan soatdan keyin.
      if (dateStr === todayStr && nowHour >= reminderHour) {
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
    // Ombordan beradigan odam (`WAREHOUSE_DISPATCH`, defaultda menejer) —
    // bajaruvchi: ertangi topshirishni tayyorlash uning ishi, shaxsiy
    // sozlama uni o'chirmaydi. Qolganlar — kuzatuvchi.
    const doers = new Set(
      await this.recipients.warehouseReceivers(order.companyId),
    );
    const n = order.orderNumber;
    const title =
      stage === 'prior'
        ? `Ertaga topshirish — № ${n}`
        : `Bugun topshirish kerak — № ${n}`;

    const inApp: RoutedNotification[] = staff.map((recipientId) => ({
      recipientId,
      category: NotificationCategory.WAREHOUSE,
      type:
        stage === 'prior'
          ? 'storage_retrieval_prior'
          : 'storage_retrieval_today',
      watch: !doers.has(recipientId),
      title,
      body: [
        order.customer?.fullName ? `Mijoz: ${order.customer.fullName}` : null,
        order.warehouseLocation ? `Joy: ${order.warehouseLocation}` : null,
        'Topshirishga tayyorlang.',
      ]
        .filter(Boolean)
        .join(' · '),
      data: {
        orderId: order.id,
        orderNumber: order.orderNumber,
        url: `/warehouse`,
        msg: stage === 'prior' ? 'storage_prior' : 'storage_today',
        ...(order.customer?.fullName
          ? { customerName: order.customer.fullName }
          : {}),
        ...(order.warehouseLocation
          ? { location: order.warehouseLocation }
          : {}),
      },
    }));

    // Mijozga — faqat o'zi olib ketadigan buyurtmada. Yetkaziladigan
    // buyurtmada «olib ketishingiz mumkin» yolg'on bo'lardi: u yerda
    // operator vaqtni kelishadi va mijoz «Yetkazish vaqti belgilandi»
    // xabarini oladi. Buyum allaqachon TAYYOR (omborda turibdi), shuning
    // uchun «tayyor bo'ladi» emas — «olib ketishingiz mumkin».
    const outbound: RoutedOutbound[] = [];
    const selfPickup = order.deliveryMode === OrderLogisticsMode.CUSTOMER;
    const readySms =
      stage === 'prior'
        ? `Hurmatli mijoz, № ${n} buyurtmangizni ertaga olib ketishingiz mumkin.`
        : `Hurmatli mijoz, № ${n} buyurtmangizni bugun olib ketishingiz mumkin.`;
    if (selfPickup && order.customer) {
      outbound.push({
        channel: NotificationChannel.TELEGRAM,
        topic: 'customer_ready',
        // Bo'sh — egasida Telegram yo'q, nusxa faqat oila a'zolariga.
        to: order.customer.telegramChatId ?? '',
        text: COPY.notify(
          order.customer?.company?.name ?? null,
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
          textRu: COPY.notify(
            order.customer?.company?.name ?? null,
            stage === 'prior'
              ? `Уважаемый клиент, заказ № ${n} можно забрать завтра.`
              : `Уважаемый клиент, заказ № ${n} можно забрать сегодня.`,
            null,
            notificationEmoji({
              type: 'order_packaged',
              topic: 'customer_ready',
            }),
          ),
          feed: {
            customerId: order.customer.id,
            orderId: order.id,
            orderNumber: order.orderNumber,
            kind: 'pickup_reminder',
            title: {
              uz: stage === 'prior'
                ? `№ ${n} buyurtmangizni ertaga olib ketishingiz mumkin`
                : `№ ${n} buyurtmangizni bugun olib ketishingiz mumkin`,
              ru: stage === 'prior' ? `Заказ № ${n} можно забрать завтра` : `Заказ № ${n} можно забрать сегодня`,
            },
          } satisfies CustomerFeedDraft,
        },
      });
    }
    if (selfPickup && order.customer?.phoneNumber) {
      outbound.push({
        channel: NotificationChannel.SMS,
        topic: 'customer_ready',
        to: order.customer.phoneNumber,
        text: smsPickupReminder({
          company: smsSenderName(order.customer?.company),
          orderNumber: n,
          stage,
        }),
        meta: {
          orderId: order.id,
          orderNumber: order.orderNumber,
          smsKind: 'pickup_reminder',
          hasTelegram: Boolean(order.customer.telegramChatId),
        },
      });
    }

    await this.deliverStaff(order.companyId, inApp, outbound);
  }

  // ===== Tayyor bo'lish muddati — oldindan + o'sha kuni + kechikkan =====

  /**
   * Tayyor bo'lish muddati (`promised_at`) bo'yicha eslatma — faqat buyurtma
   * hali tayyor bo'lmaguncha.
   * Tezkor/shoshilinch daqiqalik eslatmadan ALOHIDA — bu bo'yin olingan muddat.
   */
  private async promiseDeadlineReminders(): Promise<void> {
    const orders = await this.orderRepo.find({
      where: {
        promisedAt: Not(IsNull()),
        // Tayyor buyurtmada muddat BAJARILGAN: gilam omborda yoki javonda
        // mijozni kutmoqda — bu kechikish emas (ilgari har kuni «muddati
        // o'tgan» xabari ketardi). Keyingi muddat — yetkazish rejasi.
        readyAt: IsNull(),
        status: Not(
          In([
            OrderLifecycleStatus.COMPLETED,
            OrderLifecycleStatus.CANCELLED,
          ]),
        ),
      },
      relations: ['customer'],
    });
    if (orders.length === 0) return;

    const now = new Date();
    const todayStr = businessDateKey(now);
    const nowHour = businessHour(now);
    const timings = await this.timings.forCompanies(
      orders.map((o) => o.companyId),
    );

    for (const order of orders) {
      if (!order.promisedAt) continue;
      // Joyida yuvishda `promised_at` — TASHRIF vaqti, mijozga berilgan
      // topshirish muddati emas. Uning eslatmasi boshqa yo'lda
      // («Tashrifgacha … qoldi» va tashrif o'tib ketgani), bu yerda esa
      // yuvuvchi manzilda ishlab turganda operatorga har kuni «Va'da
      // muddati o'tdi» degan xabar ketardi.
      if (order.fulfillmentMode === OrderFulfillmentMode.ON_SITE) continue;
      const rules = timings.get(order.companyId);
      const noticeDays = rules?.[COMPANY_TIMINGS.PROMISE_NOTICE_DAYS] ?? 1;
      const reminderHour = rules?.[COMPANY_TIMINGS.DAY_REMINDER_HOUR] ?? 9;
      const dateStr = businessDateKey(order.promisedAt);
      const noticeStr = businessDateKey(
        new Date(now.getTime() + noticeDays * 24 * 3600_000),
      );

      if (noticeDays > 0 && dateStr === noticeStr) {
        if (
          await this.claim(
            order.companyId,
            `promisePrior:${order.id}:${dateStr}`,
          )
        ) {
          await this.sendPromiseReminder(order, 'prior');
        }
      }

      if (dateStr === todayStr && nowHour >= reminderHour) {
        if (
          await this.claim(
            order.companyId,
            `promiseToday:${order.id}:${dateStr}`,
          )
        ) {
          await this.sendPromiseReminder(order, 'today');
        }
      }

      // Kechikkan — har kuni bir marta (sana claim kalitida).
      if (dateStr < todayStr && nowHour >= reminderHour) {
        if (
          await this.claim(
            order.companyId,
            `promiseOverdue:${order.id}:${todayStr}`,
          )
        ) {
          await this.sendPromiseReminder(order, 'overdue');
        }
      }
    }
  }

  private async sendPromiseReminder(
    order: Order,
    stage: 'prior' | 'today' | 'overdue',
  ): Promise<void> {
    const staff = await this.recipients.operatorsAndAdmins(order.companyId);
    if (staff.length === 0) return;

    const n = order.orderNumber;
    const deadline = businessDateTimeLabel(order.promisedAt!);
    const customer = order.customer?.fullName?.trim() || null;
    const title =
      stage === 'prior'
        ? `№ ${n} ertaga tayyor bo'lishi kerak`
        : stage === 'today'
          ? `№ ${n} bugun tayyor bo'lishi kerak`
          : `№ ${n} tayyor bo'lish muddati o'tdi`;
    const action =
      stage === 'overdue'
        ? 'Nega kechikayotganini aniqlang.'
        : 'Tsexda ulgurishini tekshiring.';
    const type =
      stage === 'prior'
        ? 'promise_deadline_prior'
        : stage === 'today'
          ? 'promise_deadline_today'
          : 'promise_deadline_overdue';
    const msg =
      stage === 'prior'
        ? 'promise_prior'
        : stage === 'today'
          ? 'promise_today'
          : 'promise_overdue';

    const inApp: RoutedNotification[] = staff.map((recipientId) => ({
      recipientId,
      category: NotificationCategory.TASK,
      type,
      watch: true,
      // Har kuni o'sha buyurtmalar — operatorda bitta qator yangilanib turadi.
      ...(stage === 'overdue' ? { repeatKey: 'promise_overdue' } : {}),
      title,
      body: [
        customer ? `Mijoz: ${customer}` : null,
        `Muddat: ${deadline}`,
        action,
      ]
        .filter(Boolean)
        .join(' · '),
      data: {
        orderId: order.id,
        orderNumber: order.orderNumber,
        url: `/orders/${order.id}`,
        msg,
        scheduledAt: order.promisedAt!.toISOString(),
        ...(order.operatorId ? { openedById: order.operatorId } : {}),
        ...(customer ? { customerName: customer } : {}),
      },
    }));

    await this.deliverStaff(order.companyId, inApp);
  }

  // ===== Tsex xodimi: bugun nimani boshlash kerak =====

  /**
   * Ertalab — bugungi ro'yxat, kunduzi — hali boshlanmagan buyum (matn va
   * shartlar `workshop-start-reminder.ts`). Kalit faqat xabar HAQIQATAN
   * ketganda egallanadi: hali kelmagan yoki bugungi ishi yo'q odam keyingi
   * tikda yana tekshiriladi.
   */
  private async workshopStartReminders(): Promise<void> {
    const now = new Date();
    const hour = businessHour(now);
    const today = businessDateKey(now);
    // Faqat ishi kutayotgan korxonalar — qolganlarining tsexi o'qilmaydi.
    const waiting = await this.itemRepo
      .createQueryBuilder('item')
      .select('DISTINCT item.company_id', 'companyId')
      .where('item.itemStatus IN (:...statuses)', {
        statuses: [OrderLifecycleStatus.QUEUED, OrderLifecycleStatus.WASHED],
      })
      .getRawMany<{ companyId: string }>();
    if (!waiting.length) return;
    const companyIds = waiting.map((w) => w.companyId);
    const timings = await this.timings.forCompanies(companyIds);
    for (const companyId of companyIds) {
      const from =
        timings.get(companyId)?.[COMPANY_TIMINGS.DAY_REMINDER_HOUR] ?? 9;
      if (hour < from) continue;
      await this.runSafely(`workshopStart:${companyId}`, () =>
        this.workshopStartFor(companyId, {
          now,
          today,
          morning: hour < from + MORNING_WINDOW_HOURS,
          // Ertalabki xabar ketidan darrov ikkinchisi kelmasin.
          late: hour > from,
        }),
      );
    }
  }

  private async workshopStartFor(
    companyId: string,
    at: { now: Date; today: string; morning: boolean; late: boolean },
  ): Promise<void> {
    const { manager } = this.itemRepo;
    const starts = await loadWorkshopStarts(manager, companyId, at.now);
    if (!isWorkingDate(starts.pace.clock.calendar, at.today)) return;
    const keyOf = (kind: 'Today' | 'Late', userId: string) =>
      `workshop${kind}:${userId}:${at.today}`;
    const sent = new Set(
      starts.staff.length
        ? (
            await this.reminderRepo.find({
              where: {
                companyId,
                reminderKey: In(
                  starts.staff.flatMap((w) => [
                    keyOf('Today', w.id),
                    keyOf('Late', w.id),
                  ]),
                ),
              },
            })
          ).map((r) => r.reminderKey)
        : [],
    );
    const away = await loadAway(manager, companyId, starts.staff, at.now);
    const places = await loadPlaceAreaNames(manager, companyId);
    const inApp: RoutedNotification[] = [];
    for (const { id } of starts.staff) {
      if (away.has(id)) continue;
      const own = starts.forWorker(id);
      const morning =
        at.morning && !sent.has(keyOf('Today', id))
          ? morningReminder(id, own, places)
          : null;
      if (morning) {
        if (await this.claim(companyId, keyOf('Today', id))) {
          inApp.push(morning);
        }
        // Bir tikda ikkalasi emas: ro'yxat hozirgina aytildi.
        continue;
      }
      const late =
        at.late && !sent.has(keyOf('Late', id))
          ? lateReminder(id, lateItems(own.waiting, at.now), at.now)
          : null;
      if (late && (await this.claim(companyId, keyOf('Late', id)))) {
        inApp.push(late);
      }
    }
    if (inApp.length) await this.deliverStaff(companyId, inApp);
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

    /*
     * Bir tikda bir odamga BITTA xabar (2026-11-23, rahbar: «bir paytda
     * bo'lsa ham 2 ta bo'lib kelyapti»): har qo'ng'iroq avval o'z kaliti
     * bilan egallanadi, so'ng korxona × tur × qabul qiluvchi bo'yicha
     * yig'iladi — bittasi ismi bilan, bir nechtasi bitta ro'yxat
     * (`followUpReminderNotification`). Murojaatlardagi qayta qo'ng'iroq
     * eslatmasi bilan bir naqsh (`callbackReminderNotification`).
     */
    const groups = new Map<
      string,
      { companyId: string; isQuality: boolean; byRecipient: Map<string, CustomerFollowUp[]> }
    >();
    const qualityCrew = new Map<string, string[]>();
    const admins = new Map<string, string[]>();
    for (const followUp of due) {
      const isQuality = followUp.kind === FollowUpKind.QUALITY;
      const prefix = isQuality ? 'quality' : 'followup';
      const key = `${prefix}:${followUp.id}:${followUp.scheduledAt.getTime()}`;
      if (!(await this.claim(followUp.companyId, key))) continue;

      const recipientIds = new Set<string>();
      // Sifat qo'ng'irog'i — jamoa navbati (operatorsiz), operator + admin ko'radi.
      // Sotuv qo'ng'irog'i — mas'ul operator + admin.
      if (isQuality) {
        if (!qualityCrew.has(followUp.companyId)) {
          qualityCrew.set(
            followUp.companyId,
            await this.recipients.operatorsAndAdmins(followUp.companyId),
          );
        }
        for (const id of qualityCrew.get(followUp.companyId)!) recipientIds.add(id);
      } else {
        if (followUp.operatorId) recipientIds.add(followUp.operatorId);
        if (!admins.has(followUp.companyId)) {
          admins.set(followUp.companyId, await this.recipients.admins(followUp.companyId));
        }
        for (const id of admins.get(followUp.companyId)!) recipientIds.add(id);
      }
      if (recipientIds.size === 0) continue;

      const gk = `${followUp.companyId}:${isQuality ? 'q' : 'f'}`;
      let group = groups.get(gk);
      if (!group) {
        group = { companyId: followUp.companyId, isQuality, byRecipient: new Map() };
        groups.set(gk, group);
      }
      for (const id of recipientIds) {
        const list = group.byRecipient.get(id) ?? [];
        list.push(followUp);
        group.byRecipient.set(id, list);
      }
    }

    for (const group of groups.values()) {
      const inApp: RoutedNotification[] = [...group.byRecipient].map(
        ([recipientId, items]) =>
          followUpReminderNotification(recipientId, items, group.isQuality),
      );
      await this.notifications.deliver(group.companyId, inApp, [], null);
    }
  }

  // ===== Quritish vaqti to'ldi — buyum qurigan bo'lishi mumkin =====

  /**
   * Buyum turining quritish vaqti to'ldi va buyum navbatga o'tdi — KEYINGI
   * ishni qiladiganga (dazmolchi yoki qadoqlovchi) «qurigan bo'lishi mumkin»
   * eslatmasi. Bu taqiq EMAS: erta boshlash mumkin edi, eslatma faqat «endi
   * tekshirib ko'ring» deydi. Vaqt yuvishda buyumga muzlatiladi
   * (`dryReadyAt`); vaqt yo'q bo'lsa xabar routerdan.
   */
  private async dryingReadyReminders(): Promise<void> {
    // 15 daqiqadan qisqa quritishga eslatma yo'q, shuning uchun juda yangi
    // yuvilganlarni o'qimaymiz. Yuqori chegara esa qadoqlanmay uzoq turgan
    // eski buyumlar har tikda qayta o'qilmasligi uchun.
    const now = Date.now();
    const items = await this.itemRepo.find({
      where: {
        itemStatus: OrderLifecycleStatus.WASHED,
        washedAt: Between(
          new Date(now - DRYING_LOOKBACK_DAYS * 86_400_000),
          new Date(now - MIN_DRYING_MINUTES * 60_000),
        ),
      },
      relations: ['order'],
    });
    if (items.length === 0) return;

    const timings = await this.timings.forCompanies(
      items.map((item) => item.companyId),
    );

    for (const item of items) {
      const hours =
        timings.get(item.companyId)?.[COMPANY_TIMINGS.DRYING_HOURS] ?? 0;
      // Bo'lim vaqti yuvishda muzlatilgan; quritish yo'q bo'lsa xabar routerdan.
      const dryAt = dryReadyAtOf(item, hours);
      if (!dryAt) continue;
      const readyAt = dryAt.getTime();
      if (now < readyAt) continue;
      // Dazmol erta boshlangan — qurigani ma'lum, keyingi xabar ish tugagach.
      if (
        await this.itemRepo.manager.exists(OrderItemWork, {
          where: { orderItemId: item.id, leg: 'after_wash' },
        })
      ) {
        continue;
      }
      if (
        !(await this.claim(item.companyId, `drying:${item.id}:${readyAt}`))
      ) {
        continue;
      }

      const work = item.order
        ? await this.recipients.forPendingWork(item.order, item)
        : null;
      const receivers = work
        ? work.ids
        : await this.recipients.forWorkshop(item.companyId, 'pack', [
            item.serviceId,
          ]);
      if (receivers.length === 0) continue;

      const orderNumber = item.order?.orderNumber;
      const location = await dryingPlaceLabel(
        () => this.itemRepo.manager,
        item.companyId,
        item,
        item.dryingLocation,
      );
      const inApp: RoutedNotification[] = receivers.map((recipientId) => ({
        recipientId,
        category: NotificationCategory.TASK,
        type: work ? 'item_work_ready' : 'item_washed',
        title: work
          ? `${work.name}: buyum qurigan bo'lishi mumkin — № ${orderNumber ?? ''}`
          : `Buyum qurigan bo'lishi mumkin — № ${orderNumber ?? ''}`,
        body: [
          `Buyum: ${item.shortId}`,
          location ? `Quritish joyi: ${location}` : null,
          work ? 'Tekshirib, ishni boshlang.' : 'Tekshirib, qadoqlashga oling.',
        ]
          .filter(Boolean)
          .join(' · '),
        data: {
          orderId: item.orderId,
          orderNumber,
          orderItemId: item.id,
          url: work ? '/workshop/works' : `/orders/${item.orderId}`,
          msg: work ? 'item_work_dry_ready' : 'item_dry_ready',
          ...(work ? { work: work.name } : {}),
          shortId: item.shortId,
          ...(location ? { location } : {}),
        },
      }));
      await this.deliverStaff(item.companyId, inApp);
    }
  }

  // ===== Tezkor buyurtma kutmoqda / bosqichda tiqilib qolgan =====

  private async expressReminders(): Promise<void> {
    await this.expressPickupWaiting();
    await this.expressStageStuck();
  }

  /** Ochiq tezkor — hali haydovchi/yuvuvchi olmagan. */
  private async expressPickupWaiting(): Promise<void> {
    // Eng qisqa sozlama bo'yicha tanlaymiz, keyin korxona bo'yicha filtr.
    const cutoff = new Date(Date.now() - MIN_EXPRESS_WAIT_MINUTES * 60_000);
    // Shoshilinch VA tezkor — ikki mustaqil belgi, shuning uchun OR (massiv).
    const waitingBase = {
      status: OrderLifecycleStatus.PENDING,
      createdAt: LessThanOrEqual(cutoff),
    };
    const orders = await this.orderRepo.find({
      where: [
        { ...waitingBase, isUrgent: true },
        { ...waitingBase, orderType: OrderType.EXPRESS },
      ],
      relations: ['customer'],
    });
    if (orders.length === 0) return;
    const timings = await this.timings.forCompanies(
      orders.map((o) => o.companyId),
    );

    for (const order of orders) {
      // Joyida yuvish bu yerga TUSHMAYDI: u yerda na tur, na shoshilinch
      // bor, ya'ni yuqoridagi so'rov shartlariga hech qachon mos kelmaydi.
      // Yuvuvchi olmagan tashrif haqidagi eslatma boshqa joyda —
      // `pickupReminders` («Tashrifgacha … qoldi»), u vaqtga tayanadi.
      if (order.fulfillmentMode === OrderFulfillmentMode.ON_SITE) continue;
      if (order.driverId) continue;
      // Shoshilinch tezkordan qat'iyroq: o'z chegarasi bor.
      const rules = timings.get(order.companyId);
      const waitMinutes =
        (order.isUrgent
          ? rules?.[COMPANY_TIMINGS.URGENT_WAIT_MINUTES]
          : rules?.[COMPANY_TIMINGS.EXPRESS_WAIT_MINUTES]) ?? 0;
      const waited = (Date.now() - order.createdAt.getTime()) / 60_000;
      if (waited < waitMinutes) continue;
      // Shoshilinch va tezkor alohida claim — biri yuborilgani ikkinchisini
      // bloklamasin (buyurtma keyin shoshilinchga olinishi mumkin).
      const claimPrefix = order.isUrgent ? 'urgent' : 'express';
      if (!(await this.claim(order.companyId, `${claimPrefix}:${order.id}`)))
        continue;

      // Ishchi va nazoratchiga BIR XIL matn yubormaymiz: haydovchi buyurtmani
      // o'ziga oladi, operator esa uni faqat tayinlay oladi. «O'zingizga
      // oling» rahbarning ekranida ma'nosiz turadi.
      const doers = await this.recipients.byRole(
        order.companyId,
        UserRole.DRIVER,
      );
      const watchers = (
        await this.recipients.operatorsAndAdmins(order.companyId)
      ).filter((id) => !doers.includes(id));
      if (doers.length === 0 && watchers.length === 0) continue;

      const customer = order.customer?.fullName?.trim() || null;
      const waitedLabel = Math.round(waited);
      const urgent = order.isUrgent;
      const title = urgent
        ? `Shoshilinch buyurtma hali olinmadi — № ${order.orderNumber}`
        : `Tezkor buyurtma hali olinmadi — № ${order.orderNumber}`;
      const facts = [
        `${formatRemaining(waitedLabel)}dan beri kutmoqda`,
        customer ? `Mijoz: ${customer}` : null,
      ].filter(Boolean);
      const base = {
        orderId: order.id,
        orderNumber: order.orderNumber,
        url: `/orders/${order.id}`,
        fulfillmentMode: order.fulfillmentMode,
        minutes: waitedLabel,
        ...(customer ? { customerName: customer } : {}),
      };

      const build = (
        ids: string[],
        action: string,
        msg: string,
        watch = false,
      ): RoutedNotification[] =>
        ids.map((recipientId) => ({
          recipientId,
          category: NotificationCategory.TASK,
          type: urgent ? 'urgent_waiting' : 'express_waiting',
          title,
          body: [...facts, action].join(' · '),
          data: { ...base, msg },
          ...(watch ? { watch: true } : {}),
        }));

      const inApp: RoutedNotification[] = [
        ...build(
          doers,
          "O'zingizga oling.",
          urgent ? 'urgent_waiting' : 'express_waiting',
        ),
        ...build(
          watchers,
          'Haydovchi tayinlang.',
          urgent ? 'urgent_waiting_watch' : 'express_waiting_watch',
          true,
        ),
      ];
      await this.deliverStaff(order.companyId, inApp);
    }
  }

  /**
   * Tezkor sex/qadoq/tayyor bosqichida uzoq tursa — joriy rol + operator.
   * Har bosqich guruhi uchun bitta eslatma (claim kaliti).
   */
  private async expressStageStuck(): Promise<void> {
    const cutoff = new Date(Date.now() - MIN_EXPRESS_STAGE_MINUTES * 60_000);
    const buckets: {
      key: 'wash' | 'pack' | 'ready';
      statuses: OrderLifecycleStatus[];
      side: WorkshopLaborSide | null;
      /** Bosqichni bajaradigan xodimga — buyruq. */
      body: string;
      /** Operator/rahbarga — nazorat matni (u ishni o'zi bajarmaydi). */
      watchBody: string;
      /** Bosqichni hozir kim bajaryapti — «kimdan so'rash kerak» savoliga javob. */
      holders: (order: Order) => (string | null | undefined)[];
    }[] = [
      {
        key: 'wash',
        statuses: [
          OrderLifecycleStatus.QUEUED,
          OrderLifecycleStatus.WASHING,
        ],
        side: 'wash',
        body: 'Birinchi navbatda tugating.',
        watchBody: 'Nega kechikayotganini aniqlang.',
        holders: (order) => (order.items ?? []).map((i) => i.workerId),
      },
      {
        key: 'pack',
        statuses: [
          OrderLifecycleStatus.WASHED,
          OrderLifecycleStatus.PACKAGING,
        ],
        side: 'pack',
        body: 'Birinchi navbatda tugating.',
        watchBody: 'Nega kechikayotganini aniqlang.',
        holders: (order) => (order.items ?? []).map((i) => i.packagerId),
      },
      {
        key: 'ready',
        statuses: [
          OrderLifecycleStatus.PACKAGED,
          OrderLifecycleStatus.READY_FOR_DELIVERY,
        ],
        side: null,
        body: 'Tezroq rejalashtiring.',
        // Bu bosqichda ishni operatorning o'zi qiladi — nazorat matni bir xil.
        watchBody: 'Tezroq rejalashtiring.',
        holders: (order) => [order.deliveryDriverId],
      },
    ];

    for (const bucket of buckets) {
      const stuckBase = {
        status: In(bucket.statuses),
        updatedAt: LessThanOrEqual(cutoff),
      };
      const orders = await this.orderRepo.find({
        where: [
          { ...stuckBase, isUrgent: true },
          { ...stuckBase, orderType: OrderType.EXPRESS },
        ],
        relations: ['customer', 'items'],
      });
      if (orders.length === 0) continue;
      const timings = await this.timings.forCompanies(
        orders.map((o) => o.companyId),
      );

      for (const order of orders) {
        if (order.fulfillmentMode === OrderFulfillmentMode.ON_SITE) continue;
        const rules = timings.get(order.companyId);
        const stageMinutes =
          (order.isUrgent
            ? rules?.[COMPANY_TIMINGS.URGENT_STAGE_MINUTES]
            : rules?.[COMPANY_TIMINGS.EXPRESS_STAGE_MINUTES]) ?? 0;
        const stuck = (Date.now() - order.updatedAt.getTime()) / 60_000;
        if (stuck < stageMinutes) continue;
        const claimPrefix = order.isUrgent ? 'urgent' : 'express';
        if (
          !(await this.claim(
            order.companyId,
            `${claimPrefix}-${bucket.key}:${order.id}`,
          ))
        ) {
          continue;
        }

        // Bosqichni bajaradigan xodim va uni nazorat qiladigan operator —
        // ikki xil ish. «Birinchi navbatda tugating» rahbarga tegishli emas.
        const doers = bucket.side
          ? await this.recipients.forWorkshop(
              order.companyId,
              bucket.side,
              (order.items ?? [])
                .filter((i) => bucket.statuses.includes(i.itemStatus))
                .map((i) => i.serviceId),
            )
          : [];
        const watchers = (
          await this.recipients.operatorsAndAdmins(order.companyId)
        ).filter((id) => !doers.includes(id));
        if (doers.length === 0 && watchers.length === 0) continue;

        const holder = await this.holderLabel(
          order.companyId,
          bucket.holders(order),
        );
        // Sex ichidagi xabar — buyurtma raqami va kim ushlab turgani yetarli.
        const holderLine = holder ? `Kimda: ${holder.label}` : null;
        const urgent = order.isUrgent;
        const stageLabel =
          bucket.key === 'wash'
            ? 'yuvish'
            : bucket.key === 'pack'
              ? 'qadoqlash'
              : 'yetkazish';
        const title = urgent
          ? `Shoshilinch buyurtma — ${stageLabel} kutmoqda — № ${order.orderNumber}`
          : `⚡ Tezkor ${stageLabel} kutmoqda — № ${order.orderNumber}`;
        const type = urgent
          ? `urgent_stuck_${bucket.key}`
          : `express_stuck_${bucket.key}`;
        const msg = urgent
          ? `urgent_stuck_${bucket.key}`
          : `express_stuck_${bucket.key}`;
        const watchMsg =
          bucket.key === 'ready'
            ? msg
            : urgent
              ? `urgent_stuck_${bucket.key}_watch`
              : `express_stuck_${bucket.key}_watch`;
        const base = {
          orderId: order.id,
          orderNumber: order.orderNumber,
          url: `/orders/${order.id}`,
          fulfillmentMode: order.fulfillmentMode,
          ...(holder?.role ? { holderRole: holder.role } : {}),
          ...(holder?.name ? { holderName: holder.name } : {}),
        };
        const build = (
          ids: string[],
          action: string,
          msgKey: string,
          watch = false,
        ): RoutedNotification[] =>
          ids.map((recipientId) => ({
            recipientId,
            category: NotificationCategory.TASK,
            type,
            title,
            body: [holderLine, action].filter(Boolean).join(' · '),
            data: { ...base, msg: msgKey },
            ...(watch ? { watch: true } : {}),
          }));

        const inApp: RoutedNotification[] = [
          ...build(doers, bucket.body, msg),
          ...build(watchers, bucket.watchBody, watchMsg, true),
        ];
        await this.deliverStaff(order.companyId, inApp);
      }
    }
  }

  // ===== Yordamchilar =====

  /**
   * Bosqichni hozir kim bajarayotgani — birinchi biriktirilgan xodim.
   * Tezkor buyurtma qotib qolganda «kimdan so'rash kerak» degan savolga
   * javob beradi; hech kim biriktirilmagan bo'lsa `null`.
   */
  private async holderLabel(
    companyId: string,
    ids: (string | null | undefined)[],
  ): Promise<{ label: string; role: string | null; name: string | null } | null> {
    const first = ids.find((id): id is string => !!id);
    if (!first) return null;
    const actor = await this.recipients.actorById(companyId, first);
    if (!actor.name && !actor.role) return null;
    return {
      label: actorLabelUz(actor.role, actor.name),
      role: actor.role,
      name: actor.name,
    };
  }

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

/**
 * Qo'ng'iroq eslatmasi: bitta — ismi (va sifatda buyurtma raqami) bilan;
 * bir nechta — bitta xabar, ismlar ro'yxati (`data.people`).
 */
export function followUpReminderNotification(
  recipientId: string,
  items: Pick<CustomerFollowUp, 'customerId' | 'orderId' | 'customer' | 'order'>[],
  isQuality: boolean,
): RoutedNotification {
  const type = isQuality ? 'quality_call_reminder' : 'followup_reminder';
  const url = isQuality ? '/follow-ups/quality' : '/order-requests';
  if (items.length === 1) {
    const f = items[0];
    const customerName = f.customer?.fullName ?? '';
    const orderNumber = f.order?.orderNumber;
    // Mijoz ismi HECH QACHON yorliqsiz turmaydi.
    const body =
      [
        customerName ? `Mijoz: ${customerName}` : null,
        isQuality && orderNumber ? `Buyurtma: № ${orderNumber}` : null,
      ]
        .filter(Boolean)
        .join(' · ') || null;
    return {
      recipientId,
      category: NotificationCategory.TASK,
      type,
      title: isQuality
        ? "Sifat baholash qo'ng'irog'i vaqti keldi"
        : "Qayta qo'ng'iroq vaqti keldi",
      body,
      data: {
        customerId: f.customerId,
        ...(customerName ? { customerName } : {}),
        ...(orderNumber ? { orderNumber } : {}),
        orderId: f.orderId,
        url,
        msg: type,
        name: customerName,
      },
    };
  }
  const names = items.map((f) => f.customer?.fullName || 'Mijoz');
  return {
    recipientId,
    category: NotificationCategory.TASK,
    type,
    title: isQuality
      ? `${items.length} ta mijozga sifat qo'ng'irog'i vaqti keldi`
      : `${items.length} ta mijozga qayta qo'ng'iroq vaqti keldi`,
    body:
      names.slice(0, 8).join(' · ') +
      (names.length > 8 ? ` · yana ${names.length - 8} kishi` : ''),
    data: {
      url,
      msg: isQuality ? 'quality_call_reminders' : 'followup_reminders',
      count: items.length,
      people: names.map((name) => ({ name })),
    },
  };
}
