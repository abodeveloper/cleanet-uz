import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  NotificationCategory,
  NotificationChannel,
  OrderActivityType,
  OrderFulfillmentMode,
  OrderLifecycleStatus,
  OrderPriority,
  PaymentMethod,
  UserRole,
} from '../../common/enums';
import { OrderActivityEvent } from '../../common/events/order-activity.event';
import { businessDateTimeLabel } from '../../common/utils/business-time.util';
import { Company } from '../../entities/company.entity';
import { Order } from '../../entities/order.entity';
import { NotificationRecipientsService } from './notification-recipients.service';
import { RoutedNotification, RoutingResult } from './notification.types';
import { COPY } from '../telegram-bot/telegram-copy';
import { notificationEmoji } from './notification-emoji';

// Domain hodisani -> kim xabar olishi va qanday matn ekanligiga aylantiradi.
// Yangi qoida qo'shish = quyidagi switch'ga case qo'shish.
@Injectable()
export class NotificationRouterService {
  private companyNameCache = new Map<string, string>();

  constructor(
    private readonly recipients: NotificationRecipientsService,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
  ) {}

  async resolve(
    event: OrderActivityEvent,
    order: Order,
  ): Promise<RoutingResult> {
    const result: RoutingResult = { inApp: [], outbound: [] };
    const n = order.orderNumber;
    const companyId = order.companyId;
    const isOnSite = order.fulfillmentMode === OrderFulfillmentMode.ON_SITE;

    switch (event.activityType) {
      // ===== Buyurtma yaratish / olib kelish =====

      // Ochiq buyurtma: sex → haydovchilar; joyida → joyida yuvuvchilar.
      // Biriktirilgan bo'lsa alohida ASSIGNED xabari bor (takror bo'lmasin).
      case OrderActivityType.ORDER_CREATED: {
        if (isOnSite) {
          if (order.onSiteWasherId) break;
          const washers = await this.recipients.byRole(
            companyId,
            UserRole.ON_SITE_WASHER,
          );
          const express = order.priority === OrderPriority.EXPRESS;
          this.addAll(result, washers, {
            category: NotificationCategory.TASK,
            type: event.activityType,
            title: express
              ? `⚡ Tezkor joyida yuvish — #${n}`
              : `Yangi joyida yuvish — #${n}`,
            body: express
              ? 'Tezkor buyurtma — imkon qadar tez qabul qilib oling.'
              : 'Joyida yuvish uchun ochiq. Vazifani oling.',
            data: this.d(
              order,
              express ? 'onsite_order_open_express' : 'onsite_order_open',
            ),
          });
          break;
        }
        if (order.driverId) break;
        const drivers = await this.recipients.byRole(
          companyId,
          UserRole.DRIVER,
        );
        const express = order.priority === OrderPriority.EXPRESS;
        this.addAll(result, drivers, {
          category: NotificationCategory.TASK,
          type: event.activityType,
          title: express
            ? `⚡ Tezkor ochiq buyurtma — #${n}`
            : `Yangi ochiq buyurtma — #${n}`,
          body: express
            ? 'Tezkor buyurtma — imkon qadar tez qabul qilib oling.'
            : "Olib kelish uchun bo'sh. Qabul qilib oling.",
          data: this.d(
            order,
            express ? 'new_order_open_express' : 'new_order_open',
          ),
        });
        break;
      }

      case OrderActivityType.PICKUP_DRIVER_ASSIGNED: {
        if (isOnSite) {
          // Legacy yozuvlar — yangi ON_SITE_WASHER_ASSIGNED ga o'tkazilgan
          if (order.onSiteWasherId) {
            const express = order.priority === OrderPriority.EXPRESS;
            this.add(result, order.onSiteWasherId, {
              category: NotificationCategory.TASK,
              type: event.activityType,
              title: express
                ? `⚡ Sizga tezkor joyida yuvish tayinlandi — #${n}`
                : `Sizga joyida yuvish tayinlandi — #${n}`,
              body: express
                ? 'Tezkor — mijoz manziliga tezroq boring.'
                : 'Mijoz manzilida yuvish uchun tashrif buyuring.',
              data: this.d(
                order,
                express ? 'onsite_assigned_express' : 'onsite_assigned',
              ),
            });
          }
          break;
        }
        if (order.driverId) {
          const express = order.priority === OrderPriority.EXPRESS;
          this.add(result, order.driverId, {
            category: NotificationCategory.TASK,
            type: event.activityType,
            title: express
              ? `⚡ Sizga tezkor buyurtma tayinlandi — #${n}`
              : `Sizga buyurtmani olib kelish tayinlandi — #${n}`,
            body: express
              ? 'Tezkor — mijozdan buyumlarni tezroq olib keling.'
              : 'Mijozdan buyumlarni olib keling.',
            data: this.d(
              order,
              express ? 'pickup_assigned_express' : 'pickup_assigned',
            ),
          });
        }
        break;
      }

      case OrderActivityType.ON_SITE_WASHER_ASSIGNED: {
        if (order.onSiteWasherId) {
          const express = order.priority === OrderPriority.EXPRESS;
          this.add(result, order.onSiteWasherId, {
            category: NotificationCategory.TASK,
            type: event.activityType,
            title: express
              ? `⚡ Sizga tezkor joyida yuvish tayinlandi — #${n}`
              : `Sizga joyida yuvish tayinlandi — #${n}`,
            body: express
              ? 'Tezkor — mijoz manziliga tezroq boring.'
              : 'Mijoz manzilida yuvish uchun tashrif buyuring.',
            data: this.d(
              order,
              express ? 'onsite_assigned_express' : 'onsite_assigned',
            ),
          });
        }
        break;
      }

      case OrderActivityType.ON_SITE_REWASH_REQUESTED: {
        if (order.onSiteWasherId) {
          const pending = event.metadata?.itemSelectionPending === true;
          const count = Number(event.metadata?.itemCount ?? 0);
          this.add(result, order.onSiteWasherId, {
            category: NotificationCategory.TASK,
            type: event.activityType,
            title: `Qayta yuvish kerak — #${n}`,
            body: pending
              ? 'Mijoz shikoyati: qayta tashrif. Joyida qaysi buyum ekanini belgilang. To‘lov olinmaydi.'
              : count > 0
                ? `Mijoz shikoyati: ${count} ta buyum qayta yuvishga ochildi. To‘lov olinmaydi.`
                : 'Mijoz shikoyati: buyurtma qayta yuvishga ochildi. To‘lov olinmaydi.',
            data: this.d(order, 'onsite_rewash_requested', {
              itemCount: count,
              itemSelectionPending: pending,
            }),
          });
        }
        break;
      }

      // Ochiq buyurtmani xodim oldi -> operator/admin xabardor bo'ladi.
      case OrderActivityType.ORDER_CLAIMED: {
        const staff = await this.recipients.operatorsAndAdmins(companyId);
        this.addAll(result, staff, {
          category: NotificationCategory.ORDER,
          type: event.activityType,
          title: isOnSite
            ? `Joyida yuvuvchi buyurtmani oldi — #${n}`
            : `Haydovchi buyurtmani qabul qildi — #${n}`,
          data: this.d(order, isOnSite ? 'onsite_order_claimed' : 'order_claimed'),
        });
        break;
      }

      // Yo'lga chiqdi -> mijozga SMS/Telegram.
      case OrderActivityType.EN_ROUTE_CONFIRMED:
      case OrderActivityType.ON_SITE_EN_ROUTE: {
        await this.notifyCustomer(
          result,
          order,
          isOnSite || event.activityType === OrderActivityType.ON_SITE_EN_ROUTE
            ? `Yuvuvchimiz #${n} buyurtmangiz uchun tashrifga yo'lga chiqdi.`
            : `Haydovchimiz #${n} buyurtmangizni olish uchun yo'lga chiqdi.`,
          isOnSite || event.activityType === OrderActivityType.ON_SITE_EN_ROUTE
            ? 'customer_onsite_visit'
            : 'customer_pickup',
        );
        break;
      }

      // ===== Sex: yuvish / qadoqlash =====

      case OrderActivityType.PICKUP_ITEMS_RECORDED: {
        const washers = await this.recipients.byRole(
          companyId,
          UserRole.WASHER,
        );
        this.addAll(result, washers, {
          category: NotificationCategory.TASK,
          type: event.activityType,
          title: `Yangi buyumlar navbatda — #${n}`,
          body: 'Yuvishga tayyor buyumlar keldi.',
          data: this.d(order, 'pickup_items_recorded'),
        });
        break;
      }

      // Mavjud buyurtmaga yangi buyumlar qo'shildi -> yuvuvchilar (faqat sex).
      case OrderActivityType.ORDER_ITEMS_ADDED: {
        if (isOnSite) break;
        const washers = await this.recipients.byRole(
          companyId,
          UserRole.WASHER,
        );
        this.addAll(result, washers, {
          category: NotificationCategory.TASK,
          type: event.activityType,
          title: `Buyurtmaga yangi buyumlar qo'shildi — #${n}`,
          body: "Yuvish navbatiga qo'shildi.",
          data: this.d(order, 'order_items_added'),
        });
        break;
      }

      case OrderActivityType.ITEM_STATUS_CHANGED: {
        if (event.toStatus === OrderLifecycleStatus.WASHED) {
          // Yuvildi -> qadoqlovchilar.
          const packagers = await this.recipients.byRole(
            companyId,
            UserRole.PACKAGER,
          );
          this.addAll(result, packagers, {
            category: NotificationCategory.TASK,
            type: 'item_washed',
            title: `Buyum qadoqlashga tayyor — #${n}`,
            body: event.shortId ? `Buyum: ${event.shortId}` : null,
            data: this.d(order, 'item_washed', { shortId: event.shortId }),
          });
        } else if (
          event.toStatus === OrderLifecycleStatus.QUEUED &&
          event.metadata?.isRewash === true
        ) {
          // Buyum qayta yuvishga qaytdi -> avval o'sha buyumni yuvgan yuvuvchi(lar)ga,
          // ular yo'q bo'lsa barcha yuvuvchilarga. Matn kim/qayerda qaytarganiga qarab.
          const washerIds = Array.isArray(event.metadata?.washerIds)
            ? (event.metadata.washerIds as string[])
            : [];
          const recipients =
            washerIds.length > 0
              ? washerIds
              : await this.recipients.byRole(companyId, UserRole.WASHER);
          const isPersonal = washerIds.length > 0;

          // Kim qaytardi — ism + rol (haydovchi/qadoqlovchi). Matn frontend'da
          // `notif.<msg>` orqali tarjima qilinadi; bu yerda faqat variant tanlanadi
          // va parametrlar (ism, buyum) uzatiladi. Backend matni — zaxira.
          const actorName = event.performedById
            ? await this.recipients.nameById(companyId, event.performedById)
            : null;
          const item = isPersonal ? 'Siz yuvgan buyum' : 'Buyum';
          const idPart = event.shortId ? ` (${event.shortId})` : '';

          let msg = 'item_rewash';
          let body: string;
          if (event.performedByRole === UserRole.DRIVER && actorName) {
            msg = 'item_rewash_driver';
            body = `${item}${idPart} mijozdan qaytdi — haydovchi ${actorName} qayta yuvishga yubordi.`;
          } else if (event.performedByRole === UserRole.PACKAGER && actorName) {
            msg = 'item_rewash_packager';
            body = `${item}${idPart} qadoqlashda qadoqlovchi ${actorName} tomonidan qayta yuvishga yuborildi.`;
          } else {
            body = event.shortId
              ? `Buyum: ${event.shortId}`
              : 'Buyum qayta yuvishga qaytarildi.';
          }

          this.addAll(result, recipients, {
            category: NotificationCategory.TASK,
            type: 'item_rewash',
            title: `Qayta yuvish kerak — #${n}`,
            body,
            data: this.d(order, msg, {
              shortId: event.shortId ?? '',
              actorName: actorName ?? '',
            }),
          });
        } else if (
          event.toStatus === OrderLifecycleStatus.PACKAGED &&
          this.allItemsPackaged(order)
        ) {
          // Barcha buyumlar qadoqlandi -> operator/admin yetkazishni rejalashtiradi.
          const staff = await this.recipients.operatorsAndAdmins(companyId);
          this.addAll(result, staff, {
            category: NotificationCategory.ORDER,
            type: 'order_packaged',
            title: `Buyurtma tayyor — #${n}`,
            body: 'Barcha buyumlar qadoqlandi. Yetkazishni rejalashtiring.',
            data: this.d(order, 'order_packaged'),
          });
        }
        break;
      }

      // ===== Yetkazib berish =====

      case OrderActivityType.DELIVERY_DRIVER_ASSIGNED: {
        const prevDriverId = this.metaId(event, 'previousDriverId');
        const prevScheduled = this.metaStr(event, 'previousScheduledAt');
        const curScheduled = order.deliveryScheduledAt
          ? order.deliveryScheduledAt.toISOString()
          : null;
        const driverChanged = prevDriverId !== order.deliveryDriverId;
        const timeChanged = !!prevScheduled && prevScheduled !== curScheduled;
        // Birinchi marta yetkazish rejalashtirilmoqda (qadoqlangandan keyin).
        // Yaratishdagi oldindan haydovchi tanlovi bu yerga kelmaydi.
        const isInitialSchedule = event.metadata?.isInitialSchedule === true;
        const firstSchedule = !prevScheduled && !!curScheduled;
        const whenStr = order.deliveryScheduledAt
          ? businessDateTimeLabel(order.deliveryScheduledAt)
          : null;

        if (order.deliveryDriverId) {
          if (timeChanged && !driverChanged && !isInitialSchedule) {
            // Xuddi shu haydovchi, faqat yetkazish vaqti o'zgardi.
            this.add(result, order.deliveryDriverId, {
              category: NotificationCategory.TASK,
              type: 'delivery_rescheduled',
              title: `Yetkazish vaqti o'zgardi — #${n}`,
              body: whenStr ? `Yangi vaqt: ${whenStr}` : null,
              data: this.d(order, 'delivery_rescheduled', {
                scheduledAt: curScheduled,
              }),
            });
          } else if (driverChanged || isInitialSchedule || firstSchedule) {
            // Yangi haydovchi, yoki operator birinchi marta yetkazishni rejalashtirdi
            // (hatto haydovchi buyurtma yaratilganda oldindan tanlangan bo'lsa ham).
            this.add(result, order.deliveryDriverId, {
              category: NotificationCategory.TASK,
              type: event.activityType,
              title: `Sizga buyurtmani yetkazish tayinlandi — #${n}`,
              body: whenStr ? `Vaqt: ${whenStr}` : null,
              data: this.d(order, 'delivery_assigned', {
                scheduledAt: curScheduled,
              }),
            });
          }
        }

        // Mijozga SMS/Telegram: vaqt o'zgarganda yangi vaqtni, birinchi
        // rejalashtirishda (buyurtma tayyor) xabar. Yaratishdagi oldindan
        // tanlovda yuborilmaydi.
        if (timeChanged && !isInitialSchedule) {
          await this.notifyCustomer(
            result,
            order,
            `#${n} buyurtmangiz yetkazish vaqti yangilandi${whenStr ? ': ' + whenStr : ''}.`,
            'customer_delivery',
          );
        } else if (isInitialSchedule || firstSchedule) {
          await this.notifyCustomer(
            result,
            order,
            `Hurmatli mijoz, #${n} buyurtmangiz yetkazishga tayyor.`,
            'customer_delivery',
          );
        }
        break;
      }

      // Haydovchi yetkazishga chiqdi -> mijozga SMS/Telegram.
      case OrderActivityType.DELIVERY_STARTED: {
        await this.notifyCustomer(
          result,
          order,
          `Buyurtmangiz #${n} yetkazish uchun yo'lga chiqdi.`,
          'customer_delivery',
        );
        break;
      }

      // Joyida yuvishda yetkazish bosqichi yo'q — ish mijoz manzilida yakunlanadi.
      case OrderActivityType.ON_SITE_COMPLETED:
      case OrderActivityType.DELIVERY_COMPLETED: {
        const staff = await this.recipients.operatorsAndAdmins(companyId);
        this.addAll(result, staff, {
          category: NotificationCategory.ORDER,
          type: event.activityType,
          title: isOnSite
            ? `Joyida yuvish yakunlandi — #${n}`
            : `Buyurtma yetkazildi — #${n}`,
          data: this.d(order, isOnSite ? 'onsite_completed' : 'delivery_completed'),
        });
        break;
      }

      // Buyurtma yetkazishdan qaytdi -> operator/admin qayta rejalashtiradi (MUHIM).
      case OrderActivityType.RETURNED_FROM_DELIVERY: {
        const staff = await this.recipients.operatorsAndAdmins(companyId);
        this.addAll(result, staff, {
          category: NotificationCategory.ORDER,
          type: event.activityType,
          title: `Buyurtma yetkazishdan qaytdi — #${n}`,
          body: 'Qayta rejalashtirish kerak.',
          data: this.d(order, 'returned_from_delivery'),
        });
        break;
      }

      // Haydovchi buyumlarni sexga keltirdi (olib kelish/qayta yuvish/qabul qilmadi)
      // -> admin va qadoqlovchi jismonan qabul qilishi kerak.
      case OrderActivityType.INTAKE_PENDING: {
        const receivers = await this.recipients.intakeReceivers(companyId);
        const reason =
          typeof event.metadata?.reason === 'string'
            ? event.metadata.reason
            : 'pickup';
        const msg =
          reason === 'rework'
            ? 'intake_pending_rework'
            : reason === 'not_accepted'
              ? 'intake_pending_not_accepted'
              : 'intake_pending_pickup';
        const title =
          reason === 'not_accepted'
            ? `Mijoz qabul qilmadi — qaytdi, qabul qiling — #${n}`
            : reason === 'rework'
              ? `Qayta yuvishga buyum keldi — qabul qiling — #${n}`
              : `Sexga buyurtma keldi — qabul qiling — #${n}`;
        this.addAll(result, receivers, {
          category: NotificationCategory.TASK,
          type: 'intake_pending',
          title,
          body: 'Buyumlarni tekshirib «Qabul qildim» tugmasini bosing.',
          data: this.d(order, msg),
        });
        break;
      }

      // Mijoz ba'zi buyumlarni qayta yuvishga qaytardi -> operator/admin.
      // (Yuvuvchilarga xabar har bir buyum ITEM_STATUS_CHANGED→QUEUED orqali boradi.)
      case OrderActivityType.RETURNED_FOR_REWASH: {
        const staff = await this.recipients.operatorsAndAdmins(companyId);
        this.addAll(result, staff, {
          category: NotificationCategory.ORDER,
          type: event.activityType,
          title: `Buyum(lar) qayta yuvishga qaytdi — #${n}`,
          body: "Mijoz ba'zi buyumlarni qayta yuvishga qaytardi.",
          data: this.d(order, 'returned_for_rewash'),
        });
        break;
      }

      // ===== To'lov / moliya =====

      case OrderActivityType.PAYMENT_RECEIVED: {
        const staff = await this.recipients.financeStaffAndAdmins(companyId);
        this.addAll(result, staff, {
          category: NotificationCategory.PAYMENT,
          type: event.activityType,
          title: `To'lov qabul qilindi — #${n}`,
          data: this.d(order, 'payment_received'),
        });
        break;
      }

      case OrderActivityType.ORDER_CLOSED: {
        const staff =
          await this.recipients.operatorsFinanceAndAdmins(companyId);
        this.addAll(result, staff, {
          category: NotificationCategory.PAYMENT,
          type: event.activityType,
          title: `Buyurtma yopildi — #${n}`,
          data: this.d(order, 'order_closed'),
        });
        await this.notifyCustomer(
          result,
          order,
          `#${n} buyurtmangiz yakunlandi. Xizmatimizdan foydalanganingiz uchun rahmat!`,
          'customer_ready',
        );
        break;
      }

      // Haydovchi mijozdan to'lov oldi -> operator/admin.
      //  • Naqd — jismonan kassaga topshirish kutilmoqda.
      //  • Click/Terminal — pul allaqachon o'tgan, faqat tasdiqlash kutilmoqda.
      //  • Aralash (bir nechta usul) — yig'ma bitta xabar (tender tafsiloti bilan).
      case OrderActivityType.PAYMENT_COLLECTED_BY_DRIVER:
      case OrderActivityType.PAYMENT_COLLECTED_BY_ON_SITE_WASHER: {
        const staff = await this.recipients.financeStaffAndAdmins(companyId);
        const tender = this.tenderLines(event);
        const onSitePayment =
          isOnSite ||
          event.activityType ===
            OrderActivityType.PAYMENT_COLLECTED_BY_ON_SITE_WASHER;

        let title: string;
        let body: string;

        if (tender.length > 1) {
          // Aralash to'lov: "20 000 naqd + 30 000 click"
          const breakdown = tender
            .map(
              (t) =>
                `${this.money(t.amount)} ${this.paymentMethodLabel(t.method)}`,
            )
            .join(' + ');
          const anyCash = tender.some(
            (t) => (t.method as PaymentMethod) === PaymentMethod.CASH,
          );
          const who = onSitePayment ? 'Joyida yuvuvchi' : 'Haydovchi';
          title = `${who} mijozdan aralash to'lov oldi — #${n}`;
          // Aralash to'lovda HAR BIR qism alohida tasdiqlanishi kerak; naqd bo'lsa
          // uni xodim jismonan kassaga topshiradi.
          body = `${breakdown}. ${
            anyCash
              ? "Har bir to'lovni kassada tasdiqlang; naqd pulni xodim topshiradi."
              : "Har bir to'lovni tekshirib tasdiqlang."
          }`;
        } else {
          // Bitta usul (avans yoki yakka to'lov).
          const single = tender[0];
          const method = single?.method ?? this.metaStr(event, 'paymentMethod');
          const isCash = (method as PaymentMethod) === PaymentMethod.CASH;
          const isAdvance = event.metadata?.advance === true;
          const hasReceipt = single
            ? single.hasReceipt
            : !!this.metaStr(event, 'receiptUrl');
          const what = isAdvance ? 'avans' : "to'lov";
          const who = onSitePayment ? 'Joyida yuvuvchi' : 'Haydovchi';

          title = isCash
            ? `${who} mijozdan naqd ${what} oldi — #${n}`
            : `${who} mijozdan ${what} oldi (${this.paymentMethodLabel(method)}) — #${n}`;
          body = isCash
            ? 'Kassaga topshirilishini tasdiqlang.'
            : hasReceipt
              ? 'Chek biriktirilgan. Tekshirib tasdiqlang.'
              : 'Chek biriktirilmagan. Tekshirib tasdiqlang.';
        }

        this.addAll(result, staff, {
          category: NotificationCategory.PAYMENT,
          type: event.activityType,
          title,
          body,
          data: this.orderData(order),
        });
        break;
      }

      // To'lov kassada tasdiqlandi -> o'sha yig'uvchiga.
      case OrderActivityType.PAYMENT_HANDOVER_CONFIRMED: {
        const driverId =
          this.metaId(event, 'collectedById') ?? this.metaId(event, 'driverId');
        if (driverId) {
          const method = this.metaStr(event, 'paymentMethod');
          const isCash = method === PaymentMethod.CASH;
          const title = isCash
            ? `Topshirgan naqd pulingiz qabul qilindi — #${n}`
            : `${this.paymentMethodLabel(method)} to'lovingiz tasdiqlandi — #${n}`;
          this.add(result, driverId, {
            category: NotificationCategory.PAYMENT,
            type: event.activityType,
            title,
            data: isCash
              ? this.d(order, 'payment_handover_confirmed_cash')
              : this.orderData(order),
          });
        }
        break;
      }

      case OrderActivityType.DEBT_REPAID: {
        const staff = await this.recipients.financeStaffAndAdmins(companyId);
        this.addAll(result, staff, {
          category: NotificationCategory.PAYMENT,
          type: event.activityType,
          title: `Qarz to'landi — #${n}`,
          data: this.d(order, 'debt_repaid'),
        });
        break;
      }

      // Qoldiq summa kechib yuborildi -> hisobchi va admin (moliyaviy nazorat).
      case OrderActivityType.AMOUNT_WAIVED: {
        const staff = await this.recipients.financeStaffAndAdmins(companyId);
        this.addAll(result, staff, {
          category: NotificationCategory.PAYMENT,
          type: event.activityType,
          title: `Qoldiq summa kechib yuborildi — #${n}`,
          data: this.d(order, 'amount_waived'),
        });
        break;
      }

      // ===== Sexga qo'shilish so'rovlari =====

      // Qo'shilish so'rovi -> shu buyumning ASOSIY yuvuvchisiga (u tasdiqlaydi).
      case OrderActivityType.WASHER_JOIN_REQUESTED: {
        const leadId = this.metaId(event, 'leadWasherId');
        if (!leadId) break;
        const name = this.metaStr(event, 'washerName');
        this.add(result, leadId, {
          category: NotificationCategory.TASK,
          type: event.activityType,
          title: `Yuvuvchi qo'shilishni so'radi — #${n}`,
          body: name
            ? `${name} — tasdiqlashingizni kutmoqda.`
            : 'Tasdiqlashingizni kutmoqda.',
          data: this.d(order, 'washer_join_requested', { name }),
        });
        break;
      }

      // Qo'shilish so'rovi -> shu buyumning ASOSIY qadoqlovchisiga (u tasdiqlaydi).
      case OrderActivityType.PACKAGER_JOIN_REQUESTED: {
        const leadId = this.metaId(event, 'leadPackagerId');
        if (!leadId) break;
        const name = this.metaStr(event, 'packagerName');
        this.add(result, leadId, {
          category: NotificationCategory.TASK,
          type: event.activityType,
          title: `Qadoqlovchi qo'shilishni so'radi — #${n}`,
          body: name
            ? `${name} — tasdiqlashingizni kutmoqda.`
            : 'Tasdiqlashingizni kutmoqda.',
          data: this.d(order, 'packager_join_requested', { name }),
        });
        break;
      }

      // Yuvishga qo'shildi -> o'sha yuvuvchiga (asosiy qo'shdi yoki so'rovi tasdiqlandi).
      // O'zi qo'shilgan bo'lsa actor-skip qiladi.
      case OrderActivityType.WASHER_JOINED: {
        const workerId = this.metaId(event, 'workerId');
        if (workerId) {
          this.add(result, workerId, {
            category: NotificationCategory.TASK,
            type: event.activityType,
            title: `Siz yuvishga qo'shildingiz — #${n}`,
            body:
              event.metadata?.assignedByLead === true
                ? "Asosiy yuvuvchi sizni buyum yuvishga qo'shdi."
                : "Qo'shilish so'rovingiz tasdiqlandi.",
            data: this.d(
              order,
              event.metadata?.assignedByLead === true
                ? 'washer_joined_lead'
                : 'washer_joined_approved',
            ),
          });
        }
        break;
      }

      case OrderActivityType.PACKAGER_JOINED: {
        const workerId = this.metaId(event, 'workerId');
        if (workerId) {
          this.add(result, workerId, {
            category: NotificationCategory.TASK,
            type: event.activityType,
            title: `Siz qadoqlashga qo'shildingiz — #${n}`,
            body:
              event.metadata?.assignedByLead === true
                ? "Asosiy qadoqlovchi sizni buyum qadoqlashga qo'shdi."
                : "Qo'shilish so'rovingiz tasdiqlandi.",
            data: this.d(
              order,
              event.metadata?.assignedByLead === true
                ? 'packager_joined_lead'
                : 'packager_joined_approved',
            ),
          });
        }
        break;
      }

      // ===== Ombor =====

      case OrderActivityType.STORAGE_REQUESTED: {
        const receivers = await this.recipients.warehouseReceivers(companyId);
        this.addAll(result, receivers, {
          category: NotificationCategory.WAREHOUSE,
          type: event.activityType,
          title: `Omborga joylashtirish kerak — #${n}`,
          body: 'Buyurtmani javonga joylashtiring.',
          data: this.d(order, 'storage_requested'),
        });
        break;
      }

      case OrderActivityType.STORAGE_CONFIRMED: {
        const staff = await this.recipients.operatorsAndAdmins(companyId);
        this.addAll(result, staff, {
          category: NotificationCategory.WAREHOUSE,
          type: event.activityType,
          title: `Buyurtma omborga joylandi — #${n}`,
          data: this.d(order, 'storage_confirmed'),
        });
        break;
      }

      case OrderActivityType.PRIORITY_CHANGED: {
        const toPriority = this.metaChangeTo(event, 'priority');
        const reason =
          this.metaStr(event, 'note') ||
          (typeof event.metadata?.note === 'string'
            ? event.metadata.note
            : null);
        // Faqat tezkorga o‘tkazilganda shovqin — oddiyga qaytishda xodimlarni
        // bezovta qilmaymiz (jurnal yetarli).
        if (toPriority !== OrderPriority.EXPRESS) break;

        const recipientIds = new Set<string>(
          await this.recipients.operatorsAndAdmins(companyId),
        );
        for (const id of await this.priorityChangeRecipients(order)) {
          recipientIds.add(id);
        }
        // Belgilagan odamga o‘zi haqida xabar kerak emas.
        if (event.performedById) recipientIds.delete(event.performedById);

        const reasonPart = reason?.trim() ? ` Sabab: ${reason.trim()}` : '';
        this.addAll(result, [...recipientIds], {
          category: NotificationCategory.TASK,
          type: event.activityType,
          title: `⚡ Buyurtma tezkor qilindi — #${n}`,
          body: `Birinchi qilinishi kerak.${reasonPart}`.trim(),
          data: this.d(order, 'priority_changed_express', {
            reason: reasonPart,
          }),
        });
        break;
      }

      default:
        // Qolgan hodisalar uchun bildirishnoma yaratilmaydi (shovqinni kamaytirish uchun).
        break;
    }

    return result;
  }

  // ---- Yordamchilar ----

  private add(
    result: RoutingResult,
    recipientId: string,
    base: Omit<RoutedNotification, 'recipientId'>,
  ) {
    result.inApp.push({ recipientId, ...base });
  }

  private addAll(
    result: RoutingResult,
    recipientIds: string[],
    base: Omit<RoutedNotification, 'recipientId'>,
  ) {
    for (const recipientId of recipientIds) {
      result.inApp.push({ recipientId, ...base });
    }
  }

  private async notifyCustomer(
    result: RoutingResult,
    order: Order,
    text: string,
    topic: string,
  ) {
    const customer = order.customer;
    if (!customer) return;

    const companyName = await this.resolveCompanyName(order.companyId);
    const companyPrefix = companyName ? `[${companyName}] ` : '';
    const smsBody = `${companyPrefix}${text}`;

    if (customer.telegramChatId) {
      result.outbound.push({
        channel: NotificationChannel.TELEGRAM,
        topic,
        to: customer.telegramChatId,
        text: COPY.notify(
          companyName,
          text,
          null,
          notificationEmoji({ topic }),
        ),
        meta: {
          orderId: order.id,
          orderNumber: order.orderNumber,
          audience: 'customer',
        },
      });
      return;
    }

    const phone = customer.phoneNumber;
    if (!phone) return;
    result.outbound.push({
      channel: NotificationChannel.SMS,
      topic,
      to: phone,
      text: smsBody,
      meta: { orderId: order.id, orderNumber: order.orderNumber },
    });
  }

  private async resolveCompanyName(companyId: string): Promise<string | null> {
    const cached = this.companyNameCache.get(companyId);
    if (cached !== undefined) return cached;
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
      select: ['id', 'name'],
    });
    const name = company?.name ?? null;
    if (name) this.companyNameCache.set(companyId, name);
    return name;
  }

  private orderData(order: Order): Record<string, unknown> {
    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      url: `/orders/${order.id}`,
      fulfillmentMode: order.fulfillmentMode,
    };
  }

  // orderData + xabar kaliti (msg) + qo'shimcha parametrlar (frontend tarjima qiladi).
  private d(
    order: Order,
    msg: string,
    extra: Record<string, unknown> = {},
  ): Record<string, unknown> {
    return { ...this.orderData(order), msg, ...extra };
  }

  private allItemsPackaged(order: Order): boolean {
    const items = order.items ?? [];
    if (items.length === 0) return false;
    return items.every(
      (item) => item.itemStatus === OrderLifecycleStatus.PACKAGED,
    );
  }

  private metaId(event: OrderActivityEvent, key: string): string | null {
    const value = event.metadata?.[key];
    return typeof value === 'string' && value ? value : null;
  }

  private metaStr(event: OrderActivityEvent, key: string): string | null {
    const value = event.metadata?.[key];
    return typeof value === 'string' && value ? value : null;
  }

  /** `metadata.changes.<field>.to` — prioritet o‘zgarishi uchun. */
  private metaChangeTo(
    event: OrderActivityEvent,
    field: string,
  ): string | null {
    const changes = event.metadata?.changes;
    if (!changes || typeof changes !== 'object') return null;
    const row = (changes as Record<string, unknown>)[field];
    if (!row || typeof row !== 'object') return null;
    const to = (row as Record<string, unknown>).to;
    return typeof to === 'string' && to ? to : null;
  }

  /**
   * Tezkor qilinganda joriy bosqichdagi xodimlar — og‘zaki aytish o‘rniga.
   * Hali biriktirilmagan ochiq ishda — shu rolning hammasi.
   */
  private async priorityChangeRecipients(order: Order): Promise<string[]> {
    const companyId = order.companyId;
    const status = order.status;
    const isOnSite = order.fulfillmentMode === OrderFulfillmentMode.ON_SITE;
    const ids = new Set<string>();

    const add = (id: string | null | undefined) => {
      if (id) ids.add(id);
    };

    if (isOnSite) {
      if (order.onSiteWasherId) add(order.onSiteWasherId);
      else {
        for (const id of await this.recipients.byRole(
          companyId,
          UserRole.ON_SITE_WASHER,
        )) {
          ids.add(id);
        }
      }
      return [...ids];
    }

    if (
      status === OrderLifecycleStatus.PENDING ||
      status === OrderLifecycleStatus.IN_TRANSIT
    ) {
      if (order.driverId) add(order.driverId);
      else {
        for (const id of await this.recipients.byRole(
          companyId,
          UserRole.DRIVER,
        )) {
          ids.add(id);
        }
      }
      return [...ids];
    }

    if (
      status === OrderLifecycleStatus.QUEUED ||
      status === OrderLifecycleStatus.WASHING
    ) {
      for (const item of order.items ?? []) {
        add(item.workerId);
      }
      if (ids.size === 0) {
        for (const id of await this.recipients.byRole(
          companyId,
          UserRole.WASHER,
        )) {
          ids.add(id);
        }
      }
      return [...ids];
    }

    if (
      status === OrderLifecycleStatus.WASHED ||
      status === OrderLifecycleStatus.PACKAGING ||
      status === OrderLifecycleStatus.PACKAGED
    ) {
      for (const item of order.items ?? []) {
        add(item.packagerId);
      }
      if (ids.size === 0) {
        for (const id of await this.recipients.byRole(
          companyId,
          UserRole.PACKAGER,
        )) {
          ids.add(id);
        }
      }
      return [...ids];
    }

    if (
      status === OrderLifecycleStatus.READY_FOR_DELIVERY ||
      status === OrderLifecycleStatus.OUT_FOR_DELIVERY
    ) {
      if (order.deliveryDriverId) add(order.deliveryDriverId);
      else {
        for (const id of await this.recipients.byRole(
          companyId,
          UserRole.DRIVER,
        )) {
          ids.add(id);
        }
      }
      return [...ids];
    }

    return [...ids];
  }

  private paymentMethodLabel(method: string | null): string {
    switch (method) {
      case PaymentMethod.CASH:
        return 'Naqd';
      case PaymentMethod.CLICK:
        return 'Click';
      case PaymentMethod.TERMINAL:
        return 'Terminal';
      default:
        return "To'lov";
    }
  }

  /** Tender tafsilotini (aralash to'lov qatorlarini) metadatadan o'qiydi. */
  private tenderLines(
    event: OrderActivityEvent,
  ): { method: string; amount: string; hasReceipt: boolean }[] {
    const raw = event.metadata?.tender;
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((t): t is Record<string, unknown> => !!t && typeof t === 'object')
      .map((t) => ({
        method: typeof t.method === 'string' ? t.method : '',
        amount:
          typeof t.amount === 'string'
            ? t.amount
            : typeof t.amount === 'number'
              ? String(t.amount)
              : '',
        hasReceipt: t.hasReceipt === true,
      }));
  }

  /** Summani ming ajratgichi bilan formatlaydi: "20000" -> "20 000". */
  private money(amount: string | number): string {
    const n = Math.round(Number(amount) || 0);
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  }
}
