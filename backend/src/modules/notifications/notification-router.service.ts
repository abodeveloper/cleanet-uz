import { dryReadyAtOf } from '../../common/utils/drying-ready.util';
import { dryingPlaceLabel } from '../../common/utils/place-area-names.util';
import type { CustomerFeedKind } from '../../entities/customer-app-message.entity';
import type { CustomerFeedDraft } from './customer-feed.service';
import { normalizeBonusProgram } from '../../common/settings/bonus-program';
import { Injectable, Optional } from '@nestjs/common';
import {
  orderWindow,
  timeWindowLabel,
  windowWire,
} from '../../common/utils/time-window.util';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, Repository } from 'typeorm';
import type { RouteLeg } from '../driver-tracking/routing-rules';
import { customerEtaFactPair } from './customer-eta';
import { CustomerEtaService } from './customer-eta.service';
import {
  NotificationCategory,
  NotificationChannel,
  OrderActivityType,
  OrderFulfillmentMode,
  CancelReasonCategory,
  OrderLifecycleStatus,
  OrderLogisticsMode,
  OrderType,
  PaymentMethod,
  UserRole,
} from '../../common/enums';
import { OrderActivityEvent } from '../../common/events/order-activity.event';
import { businessDateTimeLabel } from '../../common/utils/business-time.util';
import { liveOrderItems } from '../../common/utils/order-items.util';
import { Company } from '../../entities/company.entity';
import { Order } from '../../entities/order.entity';
import { OrderActivityLog } from '../../entities/order-activity-log.entity';
import { OrderItem } from '../../entities/order-item.entity';
import {
  CustomerSmsKind,
  smsCancelled,
  smsDone,
  smsOnWay,
  smsPaid,
  smsPlain,
  smsReady,
  smsRefund,
  smsSchedule,
  smsVisitFailed,
  smsSenderName,
} from '../sms/customer-sms';
import { NotificationRecipientsService } from './notification-recipients.service';
import { RoutedNotification, RoutingResult } from './notification.types';
import {
  card as factCard,
  COPY,
  esc,
  fact,
} from '../telegram-bot/telegram-copy';
import {
  CUSTOMER_COPY,
  ratingKeyboard,
} from '../telegram-bot/telegram-customer-copy';
import { getBotLocale, L, withBotLocale } from '../telegram-bot/telegram-locale';
import {
  formatBusinessDate,
  formatBusinessDay,
  formatOrderWindow,
  formatSom as formatSomL,
} from '../telegram-bot/telegram-order-format';
import {
  LOW_RATING_MAX,
  RATING_REASON_UZ,
  isRatingReason,
  sanitizeCustomerBotSettings,
} from '../../common/settings/customer-bot';
import { notificationEmoji } from './notification-emoji';
import { actorLabelUz, paymentMethodLabelUz } from './notification-actor';
import { formatSom } from '../../common/utils/money.util';
import { CompanyTimingsService } from '../../common/services/company-timings.service';
import { COMPANY_TIMINGS } from '../../common/settings/timing-rules';
import type { NotificationActor } from './notification-actor';
import type { NotificationMessageKey } from './notification-messages';
import { poolNotifyDriverIds } from '../operations/driver-presence.query';
import { DRIVER_RETURN_REASON_UZ } from './notification-actor';
import { buildVisitFailedNotification } from './visit-failed-notification';

/** Sex ichidagi bosqichlar — shulardan `packaged` ga o'tish «tayyor bo'ldi». */
const WORKSHOP_STAGES: ReadonlySet<string> = new Set([
  OrderLifecycleStatus.QUEUED,
  OrderLifecycleStatus.WASHING,
  OrderLifecycleStatus.WASHED,
  OrderLifecycleStatus.PACKAGING,
]);

/** Mijoz xabari kartasidagi faktlar: `[yorliq, qiymat]`, har tilda alohida. */
type CustomerFacts = {
  uz: (readonly [string, string])[];
  ru: (readonly [string, string])[];
};

// Domain hodisani -> kim xabar olishi va qanday matn ekanligiga aylantiradi.
// Yangi qoida qo'shish = quyidagi switch'ga case qo'shish.
@Injectable()
export class NotificationRouterService {
  private companyNameCache = new Map<string, string>();

  constructor(
    private readonly recipients: NotificationRecipientsService,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    private readonly timings: CompanyTimingsService,
    @InjectRepository(OrderActivityLog)
    private readonly activityRepo: Repository<OrderActivityLog>,
    /** Testlarda ixtiyoriy — berilmasa ETA qatori chiqmaydi. */
    @Optional() private readonly customerEta?: CustomerEtaService,
  ) {}

  async resolve(
    event: OrderActivityEvent,
    order: Order,
  ): Promise<RoutingResult> {
    const result: RoutingResult = { inApp: [], outbound: [] };
    const n = order.orderNumber;
    const companyId = order.companyId;
    const isOnSite = order.fulfillmentMode === OrderFulfillmentMode.ON_SITE;

    // «Kim qildi» va «kimning buyurtmasi» — deyarli har bir xabarda kerak,
    // shuning uchun bir marta yechiladi va `data()` ularni o'zi qo'shadi.
    const actor = await this.resolveActor(event);
    // Avtomatik taqsimlash — aktyor yo'q, Telegram matnida «Kimdir» emas.
    const who =
      event.metadata?.source === 'auto' ? 'Tizim (avtomatik taqsimlash)' : actor.label; // "Haydovchi Bekzod Ergashev"
    const customer = order.customer?.fullName?.trim() || null;
    const customerLine = customer ? `Mijoz: ${customer}` : null;

    /** Tafsilot qatorini yig'adi: bo'sh qismlar tashlab yuboriladi. */
    const facts = (...parts: (string | null | undefined | false)[]) =>
      parts.filter((p): p is string => !!p).join(' · ') || null;

    /**
     * `orderData` + xabar kaliti + aktyor/mijoz. Frontend shu xom
     * qiymatlardan o'z tilida matn yig'adi (`render-notification.ts`).
     */
    const data = (
      msg: NotificationMessageKey,
      extra: Record<string, unknown> = {},
    ): Record<string, unknown> => ({
      ...this.orderData(order),
      msg,
      ...(actor.role ? { actorRole: actor.role } : {}),
      ...(actor.name ? { actorName: actor.name } : {}),
      // Tizim hodisasi (aktyor yo'q) — matn baribir to'liq chiqsin.
      ...(actor.role || actor.name ? {} : { actorUnknown: true }),
      ...(customer ? { customerName: customer } : {}),
      ...extra,
    });

    /** Qo'shimcha ishni kutayotgan buyumlar — bajaradiganlarga; bittasi bo'lsa ham `true`. */
    // Yuvishni (dazmolni) hozir tugatgan odam keyingi ishni o'zi ham qilsa,
    // unga «buyum kutmoqda» deb xabar berilmaydi: buyum uning qo'lida.
    const notDoer = (ids: Iterable<string>) =>
      [...ids].filter((id) => id !== event.performedById);
    const workWaiting = async (items: OrderItem[]): Promise<boolean> => {
      const byWork = new Map<string, { ids: Set<string>; items: OrderItem[] }>();
      for (const item of items) {
        const next = await this.recipients.forPendingWork(order, item);
        if (!next) continue;
        const group = byWork.get(next.name) ?? { ids: new Set(), items: [] };
        next.ids.forEach((id) => group.ids.add(id));
        group.items.push(item);
        byWork.set(next.name, group);
      }
      for (const [work, group] of byWork) {
        const shortId = group.items.map((i) => i.shortId).join(', ');
        this.addAll(result, notDoer(group.ids), {
          category: NotificationCategory.TASK,
          type: 'item_work_ready',
          title: `${work}: buyum kutmoqda — № ${n}`,
          body: facts(`Buyum: ${shortId}`),
          data: data('item_work_ready', {
            work,
            shortId,
            url: '/workshop/works',
          }),
        });
      }
      return byWork.size > 0;
    };

    switch (event.activityType) {
      // ===== Buyurtma yaratish / olib kelish =====

      // Ochiq buyurtma: sex → haydovchilar; joyida → joyida yuvuvchilar.
      // Biriktirilgan bo'lsa alohida ASSIGNED xabari bor (takror bo'lmasin).
      case OrderActivityType.ORDER_CREATED: {
        const urgent = order.isUrgent;
        const express = order.orderType === OrderType.EXPRESS;
        const variant = urgent ? '_urgent' : express ? '_express' : '';

        // Joyida yuvishda TEZLIK DARAJASI yo'q: na tur, na shoshilinch.
        // Ustuvorlikni tashrif vaqti aytadi, u esa vazifa kartasida va
        // «Tashrifgacha …» eslatmasida ko'rinadi.
        if (isOnSite) {
          if (order.onSiteWasherId) break;
          const washers = await this.recipients.byRole(
            companyId,
            UserRole.ON_SITE_WASHER,
          );
          this.addAll(result, washers, {
            category: NotificationCategory.TASK,
            type: event.activityType,
            title: `Yangi joyida yuvish — № ${n}`,
            body: facts(
              customerLine,
              `Yaratgan: ${who}`,
              "Vazifani o'zingizga oling.",
            ),
            data: data('onsite_order_open'),
          });
          break;
        }

        if (order.driverId) break;

        // Mijoz o‘zi olib keladi — haydovchiga emas, sex qabuliga xabar.
        if (order.pickupMode === OrderLogisticsMode.CUSTOMER) {
          const receivers = await this.recipients.intakeReceivers(companyId);
          this.addAll(result, receivers, {
            category: NotificationCategory.TASK,
            type: 'customer_dropoff_waiting',
            title: urgent
              ? `Shoshilinch: mijoz olib keladi — № ${n}`
              : express
                ? `⚡ Tezkor: mijoz olib keladi — № ${n}`
                : `Mijoz o‘zi olib keladi — № ${n}`,
            body: facts(
              customerLine,
              `Yaratgan: ${who}`,
              'Kelganda «Tsexga qabul»da qabul qiling.',
            ),
            data: data(`customer_dropoff_waiting${variant}`),
          });
          break;
        }

        // Faqat BUGUN ishdagi haydovchilarga — dam olayotgan yoki ishdan
        // ketgan odamga «o'zingizga oling» shovqin (`poolNotifyDriverIds`).
        const drivers = await poolNotifyDriverIds(
          this.activityRepo.manager,
          companyId,
          await this.recipients.byRole(companyId, UserRole.DRIVER),
        );
        this.addAll(result, drivers, {
          category: NotificationCategory.TASK,
          type: event.activityType,
          title: urgent
            ? `Shoshilinch ochiq buyurtma — № ${n}`
            : express
              ? `⚡ Tezkor ochiq buyurtma — № ${n}`
              : `Yangi ochiq buyurtma — № ${n}`,
          body: facts(
            customerLine,
            `Yaratgan: ${who}`,
            urgent
              ? 'Birinchi navbatda oling.'
              : express
                ? 'Imkon qadar tez oling.'
                : "O'zingizga oling.",
          ),
          data: data(`new_order_open${variant}`),
        });
        break;
      }

      case OrderActivityType.PICKUP_DRIVER_ASSIGNED: {
        // Ikkala haydovchiga `BreakdownService` o'zi aytgan; mijozga yangilik emas.
        if (event.metadata?.cargoHandoff === true) break;
        if (event.metadata?.released === true) {
          if (event.metadata?.visitFailed === true) {
            await this.notifyVisitFailed(result, order, event);
          } else {
            await this.notifySelfReleased(
              result,
              order,
              who,
              data,
              'pickup_released',
              `${who} olib kelishdan voz kechdi — № ${n}`,
              event,
            );
          }
          // Haydovchi eshikka borib mijozni topa olmadi — mijoz kutib
          // o'tirgan bo'lishi mumkin: unga nima bo'lgani va keyingi qadam.
          // Sabab (javob bermadi, uyda yo'q …) ATAYLAB aytilmaydi.
          if (event.metadata?.visitFailed === true) {
            await this.notifyCustomer(
              result,
              order,
              {
                uz: `№ ${n}: haydovchimiz sizni topa olmadi`,
                ru: `№ ${n}: водитель не смог вас застать`,
              },
              'customer_pickup',
              {
                kind: 'schedule',
                sms: {
                  template: 'visit_failed',
                  text: (company) => smsVisitFailed({ company, orderNumber: n }),
                },
                note: {
                  uz: 'Olib ketishning yangi vaqtini kelishish uchun siz bilan bog‘lanamiz.',
                  ru: 'Мы свяжемся с вами, чтобы согласовать новое время забора.',
                },
              },
            );
          }
          break;
        }
        await this.notifyReleased(result, {
          event,
          order,
          prevKey: 'previousDriverId',
          nextKey: 'driverId',
          nextNameKey: 'driverName',
          nextId: order.driverId,
          msg: 'pickup_unassigned',
          title: `Olib kelish sizdan olindi — № ${n}`,
          verb: 'olib keladi',
          who,
          data,
        });
        if (isOnSite) {
          // Legacy yozuvlar — yangi ON_SITE_WASHER_ASSIGNED ga o'tkazilgan
          if (order.onSiteWasherId) {
            this.addOnSiteAssigned(result, order, data, who, customerLine);
          }
          break;
        }
        // Haydovchi o‘zi yangi vaqt yozdi — o‘ziga «tayinlandi» emas, dispetcherga.
        if (event.metadata?.rescheduledByDriver === true) {
          const whenStr = timeWindowLabel(orderWindow(order, 'pickup'));
          const staff = (
            await this.recipients.operatorsAndAdmins(companyId)
          ).filter((id) => id !== event.performedById);
          this.addWatchers(result, staff, {
            category: NotificationCategory.TASK,
            type: event.activityType,
            title: `Olib kelish vaqti o'zgardi — № ${n}`,
            body: facts(
              whenStr ? `Yangi vaqt: ${whenStr}` : null,
              `O'zgartirgan: ${who}`,
              event.metadata?.leavesToday === true
                ? 'Ertaga/keyinga surildi — bugungi reysdan chiqadi.'
                : null,
            ),
            data: data('pickup_assigned', {
              scheduledAt: order.pickupScheduledAt?.toISOString() ?? null,
              ...windowWire(orderWindow(order, 'pickup')),
            }),
          });
          break;
        }
        if (order.driverId) {
          // Shoshilinch turdan mustaqil — tezkordan kuchliroq matn.
          const tier = this.speedTier(order);
          this.add(result, order.driverId, {
            category: NotificationCategory.TASK,
            type: event.activityType,
            title:
              tier === 'urgent'
                ? `Sizga shoshilinch buyurtma tayinlandi — № ${n}`
                : tier === 'express'
                  ? `⚡ Sizga tezkor olib kelish tayinlandi — № ${n}`
                  : `Sizga olib kelish tayinlandi — № ${n}`,
            body: facts(
              customerLine,
              `Tayinlagan: ${who}`,
              tier === 'urgent'
                ? 'Mijozdan buyumlarni birinchi navbatda olib keling.'
                : tier === 'express'
                  ? 'Tezroq boring.'
                  : null,
            ),
            data: data(
              tier === 'urgent'
                ? 'pickup_assigned_urgent'
                : tier === 'express'
                  ? 'pickup_assigned_express'
                  : 'pickup_assigned',
            ),
          });
        }
        break;
      }

      case OrderActivityType.ON_SITE_WASHER_ASSIGNED: {
        if (event.metadata?.released === true) {
          await this.notifySelfReleased(
            result,
            order,
            who,
            data,
            'onsite_released',
            `${who} joyida yuvishdan voz kechdi — № ${n}`,
          );
          break;
        }
        await this.notifyReleased(result, {
          event,
          order,
          prevKey: 'previousOnSiteWasherId',
          nextKey: 'onSiteWasherId',
          nextNameKey: 'onSiteWasherName',
          nextId: order.onSiteWasherId,
          msg: 'onsite_unassigned',
          title: `Joyida yuvish sizdan olindi — № ${n}`,
          verb: 'yuvadi',
          who,
          data,
        });
        if (order.onSiteWasherId) {
          this.addOnSiteAssigned(result, order, data, who, customerLine);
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
            title: `Qayta yuvish kerak — № ${n}`,
            body: facts(
              customerLine,
              `Ochgan: ${who}`,
              pending
                ? 'Joyida qaysi buyum ekanini belgilang.'
                : count > 0
                  ? `Buyumlar soni: ${count} ta`
                  : null,
              "To'lov olinmaydi.",
            ),
            data: data(
              pending
                ? 'onsite_rewash_requested_pending'
                : 'onsite_rewash_requested',
              count > 0 ? { itemCount: count } : {},
            ),
          });
        }
        break;
      }

      // Ochiq buyurtmani xodim oldi -> operator/admin xabardor bo'ladi.
      case OrderActivityType.ORDER_CLAIMED: {
        const staff = await this.recipients.operatorsAndAdmins(companyId);
        this.addWatchers(result, staff, {
          category: NotificationCategory.ORDER,
          type: event.activityType,
          title: isOnSite
            ? `${who} joyida yuvishni oldi — № ${n}`
            : `${who} buyurtmani qabul qildi — № ${n}`,
          data: data(isOnSite ? 'onsite_order_claimed' : 'order_claimed'),
        });
        break;
      }

      // Yo'lga chiqdi -> mijozga SMS/Telegram (+ ETA, joyi bor bo‘lsa).
      case OrderActivityType.EN_ROUTE_CONFIRMED:
      case OrderActivityType.ON_SITE_EN_ROUTE: {
        const onSiteTrip =
          isOnSite || event.activityType === OrderActivityType.ON_SITE_EN_ROUTE;
        const eta = await this.etaLeg(order, event.performedById);
        await this.notifyCustomer(
          result,
          order,
          onSiteTrip
            ? {
                uz: `Yuvuvchimiz № ${n} buyurtmangiz uchun yo‘lga chiqdi`,
                ru: `Наш мойщик выехал к вам по заказу № ${n}`,
              }
            : {
                uz: `Haydovchimiz № ${n} buyurtmangizni olish uchun yo‘lga chiqdi`,
                ru: `Наш водитель выехал за заказом № ${n}`,
              },
          onSiteTrip ? 'customer_onsite_visit' : 'customer_pickup',
          // KIM keladi — mijoz eshikni kimga ochishini bilsin; ETA — qancha kutish.
          {
            kind: 'on_way',
            facts: this.customerFacts(() => [
              ...this.comingFacts(actor, onSiteTrip),
              this.etaFact(eta),
            ]),
            sms: {
              template: 'on_way',
              text: (company) =>
                smsOnWay({
                  company,
                  orderNumber: n,
                  leg: onSiteTrip ? 'on_site' : 'pickup',
                  phone: actor.phone,
                }),
            },
          },
        );
        break;
      }

      // ===== Sex: yuvish / qadoqlash =====

      case OrderActivityType.PICKUP_ITEMS_RECORDED: {
        const washers = await this.recipients.forWorkshop(
          companyId,
          'wash',
          (order.items ?? []).map((i) => i.serviceId),
        );
        const count = this.metaCount(event) ?? order.items?.length ?? 0;
        this.addAll(result, washers, {
          category: NotificationCategory.TASK,
          type: event.activityType,
          title: `Yangi buyumlar navbatda — № ${n}`,
          body: facts(
            count > 0 ? `Buyumlar soni: ${count} ta` : null,
            // Aktyor — «Qabul qildim»ni bosgan odam, keltirgan emas.
            `Qabul qilgan: ${who}`,
          ),
          data: data(
            'pickup_items_recorded',
            count > 0 ? { itemCount: count } : {},
          ),
        });
        await workWaiting(order.items ?? []);

        // Mijozga ATAYLAB xabar yo'q: gilamni u eshik oldida o'zi bergan
        // (yoki sexga o'zi keltirgan) — «sexga qabul qilindi» unga yangilik
        // emas. Qabulda «kelmadi» belgisi bo'lsa esa rahbar hal qilmagan
        // nomuvofiqlik mijozga «2 ta buyum» bo'lib erta yetib borardi.
        break;
      }

      // Mavjud buyurtmaga yangi buyumlar qo'shildi -> yuvuvchilar (faqat sex).
      case OrderActivityType.ORDER_ITEMS_ADDED: {
        // Buyum hali navbatda emas (qabul tugmasi bosilmagan, mijoz buyumlari
        // birma-bir yozilyapti) — «Yuvish navbatiga tushdi» yolg'on bo'lardi va
        // har buyumda qayta ketardi. Qabuldan keyin `PICKUP_ITEMS_RECORDED` bor.
        if (isOnSite || event.metadata?.inQueue === false) break;
        const washers = await this.recipients.forWorkshop(
          companyId,
          'wash',
          (order.items ?? []).map((i) => i.serviceId),
        );
        const added = Number(event.metadata?.itemCount ?? 0);
        this.addAll(result, washers, {
          category: NotificationCategory.TASK,
          type: event.activityType,
          title: `${who} buyurtmaga buyum qo'shdi — № ${n}`,
          body: facts(
            added > 0 ? `Buyumlar soni: ${added} ta` : null,
            'Yuvish navbatiga tushdi.',
          ),
          data: data(
            'order_items_added',
            added > 0 ? { itemCount: added } : {},
          ),
        });
        await workWaiting(order.items ?? []);
        break;
      }

      case OrderActivityType.ITEM_STATUS_CHANGED: {
        if (event.toStatus === OrderLifecycleStatus.WASHED) {
          // Quritish muddati sozlangan bo'lsa buyum HALI tayyor emas: qachon
          // tayyor bo'lishini aytamiz, «tayyor» xabarini scheduler yuboradi.
          const dryingHours = await this.timings.valueOf(
            companyId,
            COMPANY_TIMINGS.DRYING_HOURS,
          );
          const washedAt = this.metaStr(event, 'washedAt');
          // Bo'lim quritish vaqti yuvishda buyumga muzlatilgan (`dryReadyAt`).
          const washedItem = (order.items ?? []).find(
            (i) => i.id === event.orderItemId,
          );
          const dryLocation = await dryingPlaceLabel(
            () => this.companyRepo.manager,
            companyId,
            washedItem,
            this.metaStr(event, 'dryingLocation'),
          );
          const readyAt = washedAt
            ? dryReadyAtOf(
                {
                  washedAt: new Date(washedAt),
                  dryReadyAt: washedItem?.dryReadyAt ?? null,
                },
                dryingHours,
              )
            : null;
          const readyLabel = readyAt ? businessDateTimeLabel(readyAt) : null;

          // Xabar KEYINGI ishni qiladiganga: dazmol bor bo'lsa — dazmolchiga,
          // aks holda qadoqlovchilarga. Quruq buyum navbatda darhol kutmoqda.
          const work = washedItem
            ? await this.recipients.forPendingWork(order, washedItem)
            : null;
          if (work && !readyAt) {
            await workWaiting([washedItem!]);
            break;
          }
          const receivers = work
            ? work.ids
            : await this.recipients.forWorkshop(
                companyId,
                'pack',
                (order.items ?? [])
                  .filter(
                    (i) => !event.orderItemId || i.id === event.orderItemId,
                  )
                  .map((i) => i.serviceId),
              );
          // Kim yuvgani muhim: savol o'sha odamga beriladi.
          this.addAll(result, notDoer(receivers), {
            category: NotificationCategory.TASK,
            type: work ? 'item_work_ready' : 'item_washed',
            title: `${who} buyumni yuvib bo'ldi — № ${n}`,
            body: facts(
              event.shortId ? `Buyum: ${event.shortId}` : null,
              dryLocation ? `Quritish joyi: ${dryLocation}` : null,
              readyLabel
                ? `Qurigan bo'lishi mumkin: ${readyLabel}`
                : 'Qadoqlashga tayyor.',
              work ? `Keyingi ish: ${work.name}` : null,
            ),
            data: data(readyLabel ? 'item_drying' : 'item_washed', {
              shortId: event.shortId ?? '',
              ...(dryLocation ? { location: dryLocation } : {}),
              ...(readyAt ? { scheduledAt: readyAt.toISOString() } : {}),
              ...(work ? { work: work.name, url: '/workshop/works' } : {}),
            }),
          });
        } else if (
          event.toStatus === OrderLifecycleStatus.QUEUED &&
          event.metadata?.isRewash === true
        ) {
          // Buyum qayta yuvishga qaytdi → avval o'sha buyumni yuvganlarga
          // (yoki yo'q bo'lsa barcha yuvuvchilarga). Qadoqlaganlar ham
          // shaxsan xabar oladi — lekin faqat o'zlari jamoada bo'lganlari
          // (navbat shovqini yo'q). Menejer ham shu orqali biladi.
          const washerIds = Array.isArray(event.metadata?.washerIds)
            ? (event.metadata.washerIds as string[])
            : [];
          const packagerIds = Array.isArray(event.metadata?.packagerIds)
            ? (event.metadata.packagerIds as string[])
            : [];
          const washRecipients =
            washerIds.length > 0
              ? washerIds
              : await this.recipients.forWorkshop(
                  companyId,
                  'wash',
                  (order.items ?? [])
              .filter((i) => !event.orderItemId || i.id === event.orderItemId)
              .map((i) => i.serviceId),
                );
          const isPersonalWash = washerIds.length > 0;

          const fromDriver = actor.role === UserRole.DRIVER;
          const fromPackager =
            actor.role === UserRole.PACKAGER ||
            (actor.role === UserRole.MANAGER &&
              event.fromStatus === OrderLifecycleStatus.PACKAGED);
          const base = fromDriver
            ? 'item_rewash_driver'
            : fromPackager
              ? 'item_rewash_packager'
              : 'item_rewash';
          const where = fromDriver
            ? 'mijozdan qaytdi'
            : fromPackager
              ? "qadoqlashda tekshiruvdan o'tmadi"
              : 'qayta yuvishga qaytdi';

          const washItem = isPersonalWash ? 'Siz yuvgan buyum' : 'Buyum';
          const washMsg = `${base}${isPersonalWash ? '_mine' : ''}` as const;
          this.addAll(result, washRecipients, {
            category: NotificationCategory.TASK,
            type: 'item_rewash',
            title: `${washItem} ${where} — № ${n}`,
            body: facts(
              event.shortId ? `Buyum: ${event.shortId}` : null,
              `Yuborgan: ${who}`,
              fromDriver || fromPackager ? 'Qayta yuving.' : null,
            ),
            data: data(washMsg, { shortId: event.shortId ?? '' }),
          });

          // Faqat qadoqlagan (yuvmagan) odam — alohida matn.
          const washSet = new Set(washRecipients);
          const packOnly = packagerIds.filter((id) => !washSet.has(id));
          if (packOnly.length > 0) {
            const packMsg = `${base}_packaged_mine` as const;
            this.addAll(result, packOnly, {
              category: NotificationCategory.TASK,
              type: 'item_rewash',
              title: `Siz qadoqlagan buyum ${where} — № ${n}`,
              body: facts(
                event.shortId ? `Buyum: ${event.shortId}` : null,
                `Yuborgan: ${who}`,
              ),
              data: data(packMsg, { shortId: event.shortId ?? '' }),
            });
          }
        }
        break;
      }

      // Buyurtma TAYYOR — oxirgi buyum qadoqlandi.
      //
      // Buyum hodisasida EMAS, buyurtma holati o'zgarganda: `moveOrderItems`
      // har buyumga alohida hodisa yozadi, navbat esa ularni commitdan
      // keyin ishlaydi — bir nechta buyum birga qadoqlansa HAR biri
      // buyurtmani «hammasi qadoqlangan» ko'rib, xabar N marta ketardi.
      // `syncOrderStatus` esa holat o'zgarishini bir marta yozadi.
      case OrderActivityType.ORDER_STATUS_CHANGED: {
        if (!this.becameReady(event) || !this.allItemsPackaged(order)) break;
        // Operator/admin yetkazishni rejalashtiradi.
        //
        // Qadoqlovchi ATAYLAB ko'rsatilmaydi: operatorga yetkazishni
        // rejalashtirish uchun buyurtma raqami va buyum soni yetarli, kim
        // qadoqlagani esa shovqin (buyum tarixida ko'rinadi). Bundan
        // tashqari aktyor faqat OXIRGI buyumni qadoqlagan xodim edi —
        // uni «qadoqlagan» deb ko'rsatish chalg'ituvchi.
        const staff = await this.recipients.operatorsAndAdmins(companyId);
        // Son ham TIRIK buyumlar bo'yicha: chiqib ketgani yetkazilmaydi,
        // ya'ni «4 ta» deb yozish operatorni chalg'itardi.
        const itemCount = this.liveItems(order).length;

        // O'zi olib ketadigan mijozda rejalashtiriladigan yetkazish yo'q.
        const collect = order.deliveryMode === OrderLogisticsMode.CUSTOMER;
        this.addWatchers(result, staff, {
          category: NotificationCategory.ORDER,
          type: 'order_packaged',
          title: `Buyurtma tayyor — № ${n}`,
          body: facts(
            itemCount > 0 ? `Buyumlar soni: ${itemCount} ta` : null,
            collect
              ? 'Mijoz o‘zi olib ketadi.'
              : 'Yetkazishni rejalashtiring.',
          ),
          data: data(
            collect ? 'order_packaged_collect' : 'order_packaged',
            itemCount > 0 ? { itemCount } : {},
          ),
        });

        // Mijozga — ilgari bu xabar umuman YO'Q edi: mijoz faqat yetkazish
        // rejalashtirilganda bilardi, o'zi olib ketadigan mijoz esa hech
        // qachon (ombor eslatmasigacha).
        //
        // Faqat BIRINCHI marta. Buyum qadoqlangach tekshiruvdan o'tmay qayta
        // yuvishga qaytsa, buyurtma yana `packaged` bo'ladi — mijoz ikkinchi
        // «tayyor» ni olib, birinchisi yolg'on bo'lganmi deb o'ylardi.
        // Operatorga esa har safar: u har safar yetkazishni rejalashtiradi.
        if (await this.wasReadyBefore(event)) break;
        const selfPickup = order.deliveryMode === OrderLogisticsMode.CUSTOMER;
        const scheduled = selfPickup ? null : order.deliveryScheduledAt;
        await this.notifyCustomer(
          result,
          order,
          selfPickup
            ? {
                uz: `№ ${n} buyurtmangiz tayyor — olib ketishingiz mumkin`,
                ru: `Заказ № ${n} готов — можно забирать`,
              }
            : {
                uz: `№ ${n} buyurtmangiz tayyor`,
                ru: `Заказ № ${n} готов`,
              },
          'customer_ready',
          {
            kind: 'ready',
            sms: {
              template: 'ready',
              text: (company) =>
                smsReady({
                  company,
                  orderNumber: n,
                  selfPickup,
                  due: this.amountDue(order),
                }),
            },
            facts: this.customerFacts(() => [
              itemCount > 0
                ? [
                    L('Buyumlar soni', 'Количество'),
                    L(`${itemCount} ta`, `${itemCount} шт.`),
                  ]
                : null,
              scheduled
                ? [
                    L('Yetkazish vaqti', 'Время доставки'),
                    formatOrderWindow(order, 'delivery') ?? '',
                  ]
                : null,
              this.dueFact(order),
            ]),
            // Vaqt hali kelishilmagan bo'lsa — keyingi qadam nima ekani.
            ...(!selfPickup && !scheduled
              ? {
                  note: {
                    uz: 'Yetkazish vaqtini kelishish uchun siz bilan bog‘lanamiz.',
                    ru: 'Мы свяжемся с вами, чтобы согласовать время доставки.',
                  },
                }
              : {}),
          },
        );
        break;
      }

      // ===== Yetkazib berish =====

      case OrderActivityType.DELIVERY_DRIVER_ASSIGNED: {
        // Ikkala haydovchiga `BreakdownService` o'zi aytgan; mijozga yangilik emas.
        if (event.metadata?.cargoHandoff === true) break;
        const prevDriverId = this.metaId(event, 'previousDriverId');
        const prevScheduled = this.metaStr(event, 'previousScheduledAt');
        const curScheduled = order.deliveryScheduledAt
          ? order.deliveryScheduledAt.toISOString()
          : null;
        const deliveryWindow = orderWindow(order, 'delivery');
        const driverChanged = prevDriverId !== order.deliveryDriverId;
        // Oraliq bo'yicha: «kun davomida» → «14:00 gacha» boshini (yarim
        // tun) o'zgartirmaydi, lekin mijoz uchun bu YANGI vaqt. Eski
        // hodisalarda oraliq matni yo'q — boshi bilan solishtiriladi.
        const prevLabel = this.metaStr(event, 'previousWindowLabel');
        const timeChanged =
          !!prevScheduled &&
          (prevLabel != null
            ? prevLabel !== timeWindowLabel(deliveryWindow, 'uz', null)
            : prevScheduled !== curScheduled);
        // Birinchi marta yetkazish rejalashtirilmoqda (qadoqlangandan keyin).
        // Yaratishdagi oldindan haydovchi tanlovi bu yerga kelmaydi.
        const isInitialSchedule = event.metadata?.isInitialSchedule === true;
        const firstSchedule = !prevScheduled && !!curScheduled;
        const whenStr = timeWindowLabel(deliveryWindow);

        if (event.metadata?.released === true) {
          // Haydovchi o'zi qaytardi — o'ziga «sizdan olindi» emas, dispetcherga.
          await this.notifySelfReleased(
            result,
            order,
            who,
            data,
            'delivery_released',
            `${who} yetkazishdan voz kechdi — № ${n}`,
            event,
          );
          await this.notifyDeliveryPool(result, order, data, whenStr);
          break;
        }

        await this.notifyReleased(result, {
          event,
          order,
          prevKey: 'previousDriverId',
          nextKey: 'driverId',
          nextNameKey: 'driverName',
          nextId: order.deliveryDriverId,
          msg: 'delivery_unassigned',
          title: `Yetkazish sizdan olindi — № ${n}`,
          verb: 'yetkazadi',
          who,
          data,
        });

        if (!order.deliveryDriverId && (isInitialSchedule || driverChanged)) {
          // Haydovchisiz rejalashtirildi (yoki dispetcher olib tashladi) —
          // navbatga tushdi: ishdagi haydovchilar bilsin.
          await this.notifyDeliveryPool(result, order, data, whenStr);
        }

        if (order.deliveryDriverId) {
          // Vaqti umuman kelishilmagan yetkazishga yo'lda vaqt berildi: haydovchi
          // o'sha, unga «tayinlandi» emas, yangi vaqt aytiladi.
          const newTimeOnly = timeChanged || event.metadata?.rescheduled === true;
          if (newTimeOnly && !driverChanged && !isInitialSchedule) {
            // Haydovchi o‘zi yozgan — o‘ziga emas, dispetcherga.
            if (event.metadata?.rescheduledByDriver === true) {
              const staff = (
                await this.recipients.operatorsAndAdmins(companyId)
              ).filter((id) => id !== event.performedById);
              this.addWatchers(result, staff, {
                category: NotificationCategory.TASK,
                type: 'delivery_rescheduled',
                title: `Yetkazish vaqti o'zgardi — № ${n}`,
                body: facts(
                  whenStr ? `Yangi vaqt: ${whenStr}` : null,
                  `O'zgartirgan: ${who}`,
                  event.metadata?.leavesToday === true
                    ? 'Ertaga/keyinga surildi — bugungi reysdan chiqadi.'
                    : null,
                ),
                data: data('delivery_rescheduled', {
                  scheduledAt: curScheduled,
                  ...windowWire(deliveryWindow),
                }),
              });
            } else {
              // Xuddi shu haydovchi, faqat yetkazish vaqti o'zgardi (operator).
              this.add(result, order.deliveryDriverId, {
                category: NotificationCategory.TASK,
                type: 'delivery_rescheduled',
                title: `Yetkazish vaqti o'zgardi — № ${n}`,
                body: facts(
                  whenStr ? `Yangi vaqt: ${whenStr}` : null,
                  `O'zgartirgan: ${who}`,
                ),
                data: data('delivery_rescheduled', {
                  scheduledAt: curScheduled,
                  ...windowWire(deliveryWindow),
                }),
              });
            }
          } else if (driverChanged || isInitialSchedule || firstSchedule) {
            // Yangi haydovchi, yoki operator birinchi marta yetkazishni rejalashtirdi
            // (hatto haydovchi buyurtma yaratilganda oldindan tanlangan bo'lsa ham).
            const tier = this.speedTier(order);
            this.add(result, order.deliveryDriverId, {
              category: NotificationCategory.TASK,
              type: event.activityType,
              title:
                tier === 'urgent'
                  ? `Sizga shoshilinch yetkazish tayinlandi — № ${n}`
                  : tier === 'express'
                    ? `⚡ Sizga tezkor yetkazish tayinlandi — № ${n}`
                    : `Sizga yetkazish tayinlandi — № ${n}`,
              body: facts(
                whenStr ? `Vaqt: ${whenStr}` : null,
                `Tayinlagan: ${who}`,
                tier === 'urgent'
                  ? 'Birinchi navbatda yetkazing.'
                  : tier === 'express'
                    ? 'Tezroq boring.'
                    : null,
              ),
              data: data(
                tier === 'urgent'
                  ? 'delivery_assigned_urgent'
                  : tier === 'express'
                    ? 'delivery_assigned_express'
                    : 'delivery_assigned',
                {
                  scheduledAt: curScheduled,
                ...windowWire(deliveryWindow),
                },
              ),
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
            {
              uz: `№ ${n} buyurtmangizni yetkazish vaqti o‘zgardi`,
              ru: `Время доставки заказа № ${n} изменено`,
            },
            'customer_delivery',
            {
              kind: 'schedule',
              sms: this.scheduleSms(order, n, 'delivery', true),
              facts: this.customerFacts(() => [
                order.deliveryScheduledAt
                  ? [
                      L('Yangi vaqt', 'Новое время'),
                      formatOrderWindow(order, 'delivery') ?? '',
                    ]
                  : null,
              ]),
            },
          );
        } else if (
          (isInitialSchedule || firstSchedule) &&
          order.deliveryScheduledAt
        ) {
          // «Tayyor» ni mijoz qadoqlanganda oldi — bu yerda yangilik faqat
          // VAQT. Vaqtsiz «yetkazishga tayyor» o'sha xabarning takrori bo'lardi.
          await this.notifyCustomer(
            result,
            order,
            {
              uz: `№ ${n} buyurtmangizni yetkazish vaqti belgilandi`,
              ru: `Назначено время доставки заказа № ${n}`,
            },
            'customer_delivery',
            {
              kind: 'schedule',
              sms: this.scheduleSms(order, n, 'delivery', false),
              facts: this.customerFacts(() => [
                [
                  L('Vaqt', 'Время'),
                  formatOrderWindow(order, 'delivery') ?? '',
                ],
                this.dueFact(order),
              ]),
            },
          );
        }
        break;
      }

      // Xodim buyurtmani tahrirladi: olib ketish / usta kelish VAQTI
      // belgilandi yoki o'zgardi — mijoz bilishi kerak (ilgari jim edi:
      // faqat «yo'lga chiqdi» borardi). Buyum hali olinmagan bo'lsagina.
      case OrderActivityType.ORDER_UPDATED: {
        const changes = (event.metadata?.changes ?? {}) as Record<
          string,
          { from?: unknown; to?: unknown }
        >;
        const onSite = order.fulfillmentMode === OrderFulfillmentMode.ON_SITE;
        const changed = onSite ? changes.onSiteScheduledAt : changes.pickupWindow;
        if (!changed || order.pickedUpAt || order.pickupInVanAt) break;
        const when = onSite
          ? formatBusinessDate(order.onSiteScheduledAt)
          : formatOrderWindow(order, 'pickup');
        if (!when) break;
        const first = changed.from == null || changed.from === '';
        // Boradigan odam ham bilsin: yetkazishda xabar bor edi, olib kelish va
        // tashrifda yo'q — haydovchi eski vaqtga borardi (2026-12-24).
        const goes = onSite ? order.onSiteWasherId : order.driverId;
        if (goes && goes !== event.performedById) {
          const msg = onSite ? 'on_site_rescheduled' : 'pickup_rescheduled';
          this.add(result, goes, {
            category: NotificationCategory.TASK,
            type: msg,
            title: `${onSite ? 'Tashrif' : 'Olib kelish'} vaqti o'zgardi — № ${n}`,
            body: facts(`Yangi vaqt: ${when}`, `O'zgartirgan: ${who}`),
            data: data(msg, {
              scheduledAt:
                (onSite
                  ? order.onSiteScheduledAt
                  : order.pickupScheduledAt
                )?.toISOString() ?? null,
              ...(onSite ? {} : windowWire(orderWindow(order, 'pickup'))),
            }),
          });
        }
        await this.notifyCustomer(
          result,
          order,
          onSite
            ? first
              ? { uz: `№ ${n}: yuvuvchi kelish vaqti belgilandi`, ru: `№ ${n}: назначено время визита мойщика` }
              : { uz: `№ ${n}: yuvuvchi kelish vaqti o‘zgardi`, ru: `№ ${n}: время визита мойщика изменено` }
            : first
              ? { uz: `№ ${n}: olib ketish vaqti belgilandi`, ru: `№ ${n}: назначено время, когда заберём` }
              : { uz: `№ ${n}: olib ketish vaqti o‘zgardi`, ru: `№ ${n}: время, когда заберём, изменено` },
          onSite ? 'customer_onsite_visit' : 'customer_pickup',
          {
            kind: 'schedule',
            sms: this.scheduleSms(order, n, onSite ? 'on_site' : 'pickup', !first),
            facts: this.customerFacts(() => [
              [
                onSite ? L('Yuvuvchi keladi', 'Мойщик приедет') : L('Olib ketamiz', 'Заберём'),
                onSite ? (formatBusinessDate(order.onSiteScheduledAt) ?? '') : (formatOrderWindow(order, 'pickup') ?? ''),
              ],
            ]),
          },
        );
        break;
      }

      // Haydovchi yetkazishga chiqdi -> mijozga SMS/Telegram (+ ETA).
      case OrderActivityType.DELIVERY_STARTED: {
        const eta = await this.etaLeg(order, event.performedById);
        await this.notifyCustomer(
          result,
          order,
          {
            uz: `№ ${n} buyurtmangiz yo‘lda — haydovchi sizga kelyapti`,
            ru: `Заказ № ${n} в пути — водитель едет к вам`,
          },
          'customer_delivery',
          // Kim olib kelyapti, qancha qoldi, pulni tayyorlab qo'yish uchun summa.
          {
            kind: 'on_way',
            facts: this.customerFacts(() => [
              ...this.comingFacts(actor, false),
              this.etaFact(eta),
              this.dueFact(order),
            ]),
            sms: {
              template: 'on_way',
              text: (company) =>
                smsOnWay({
                  company,
                  orderNumber: n,
                  leg: 'delivery',
                  phone: actor.phone,
                  due: this.amountDue(order),
                }),
            },
          },
        );
        break;
      }

      // Haydovchi mijozga yetib keldi (joydan aniqlangan). Mijozga faqat
      // YETKAZISHDA — u gilamni olishga chiqishi kerak; olib kelishda «yo'lda»
      // xabari yetarli. Kech topilgani (yakuniy hisob) yuborilmaydi: buyum
      // allaqachon topshirilgan.
      case OrderActivityType.DRIVER_ARRIVED: {
        const meta = (event.metadata ?? {}) as { leg?: string; late?: boolean };
        if (meta.leg !== 'delivery' || meta.late) break;
        await this.notifyCustomer(
          result,
          order,
          {
            uz: `Haydovchi yetib keldi — № ${n} buyurtmangizni olishingiz mumkin`,
            ru: `Водитель приехал — можно забрать заказ № ${n}`,
          },
          'customer_delivery',
          {
            kind: 'arrived',
            facts: this.customerFacts(() => [
              ...this.comingFacts(actor, false),
              this.dueFact(order),
            ]),
          },
        );
        break;
      }

      // Joyida yuvishda yetkazish bosqichi yo'q — ish mijoz manzilida yakunlanadi.
      case OrderActivityType.ON_SITE_COMPLETED:
      case OrderActivityType.DELIVERY_COMPLETED: {
        const staff = await this.recipients.operatorsAndAdmins(companyId);
        this.addWatchers(result, staff, {
          category: NotificationCategory.ORDER,
          type: event.activityType,
          title: isOnSite
            ? `${who} joyida yuvishni yakunladi — № ${n}`
            : `${who} buyurtmani yetkazdi — № ${n}`,
          data: data(isOnSite ? 'onsite_completed' : 'delivery_completed'),
        });
        break;
      }

      // Buyurtma yetkazishdan qaytdi -> operator/admin qayta rejalashtiradi (MUHIM).
      case OrderActivityType.RETURNED_FROM_DELIVERY: {
        const staff = await this.recipients.operatorsAndAdmins(companyId);
        // `metadata.reason` — kod ('not_accepted'), erkin matn esa `note`.
        const note = this.metaStr(event, 'note');
        const count = Number(event.metadata?.itemCount ?? 0);
        this.addWatchers(result, staff, {
          category: NotificationCategory.ORDER,
          type: event.activityType,
          title: `${who} buyurtmani qaytarib keldi — № ${n}`,
          body: facts(
            count > 0 ? `Buyumlar soni: ${count} ta` : null,
            note ? `Sabab: ${note}` : null,
            'Qayta rejalashtiring.',
          ),
          data: data('returned_from_delivery', {
            note: note ?? '',
            ...(count > 0 ? { itemCount: count } : {}),
          }),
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
            ? `Mijoz qabul qilmadi — buyurtma qaytdi — № ${n}`
            : reason === 'rework'
              ? `Tsexga qayta yuvishga buyum keldi — № ${n}`
              : `Tsexga buyurtma keldi — № ${n}`;
        const count = this.metaCount(event) ?? order.items?.length ?? 0;
        this.addAll(result, receivers, {
          category: NotificationCategory.TASK,
          type: 'intake_pending',
          title,
          body: facts(
            `Keltirgan: ${who}`,
            count > 0 ? `Buyumlar soni: ${count} ta` : null,
            'Tekshirib «Qabul qildim» tugmasini bosing.',
          ),
          data: data(msg, count > 0 ? { itemCount: count } : {}),
        });
        break;
      }

      // Haydovchi sexga topshirishni (yoki qaytarishni) BEKOR qildi — gilam
      // hali mashinada. Qabul qiluvchilarda «Sexga buyurtma keldi» xabari
      // qolib ketardi va ular yo'q gilamni izlardi.
      case OrderActivityType.PICKUP_HANDOVER_UNDONE:
      case OrderActivityType.RETURN_HANDOVER_UNDONE: {
        const receivers = (await this.recipients.intakeReceivers(companyId)).filter(
          (id) => id !== event.performedById,
        );
        this.addAll(result, receivers, {
          category: NotificationCategory.TASK,
          type: 'intake_pending',
          title: `Tsexga topshirish bekor qilindi — № ${n}`,
          body: facts(`Bekor qilgan: ${who}`, 'Buyumlar hali mashinada — qabul qilish kerak emas.'),
          data: data('intake_handover_undone'),
        });
        break;
      }

      // Qayta yuvish uchun hisobdan ushlandi — har xodimga SHAXSIY xabar:
      // qancha jarima, qancha ish haqi qaytdi, oxirgi N ta ishida nechanchi
      // qaytish va limit holati. Raqamlar HODISADAN (commit bo'lmagan jarima qatorini
      // tinglovchi ko'rmaydi). «Qayta yuving» vazifa xabaridan ataylab
      // alohida: u — ish, bu — pul (mavzusi «Ish haqi»).
      case OrderActivityType.ITEM_WORK: {
        if (event.metadata?.step !== 'done') break;
        const items = (order.items ?? []).filter(
          (i) => i.id === event.orderItemId,
        );
        if (await workWaiting(items)) break;
        // Yuvishdan oldingi ish: yuvuvchi bu buyurtma haqida allaqachon biladi.
        if (event.metadata?.leg !== 'after_wash') break;
        // Ish tugagan — buyum quruq: belgilangan quritish vaqti kutilmaydi
        // (`itemStepOf`), qadoqlash navbatida u allaqachon turibdi.
        const location = await dryingPlaceLabel(
          () => this.companyRepo.manager,
          companyId,
          items[0],
          this.metaStr(event, 'dryingLocation'),
        );
        const work = this.metaStr(event, 'work') ?? '';
        this.addAll(
          result,
          notDoer(
            await this.recipients.forWorkshop(
              companyId,
              'pack',
              items.map((i) => i.serviceId),
            ),
          ),
          {
            category: NotificationCategory.TASK,
            type: 'item_works_done',
            title: `Buyum qadoqlashga tayyor — № ${n}`,
            body: facts(
              event.shortId ? `Buyum: ${event.shortId}` : null,
              location ? `Joyi: ${location}` : null,
              `«${work}» tugadi: ${who}`,
            ),
            data: data('item_works_done', {
              shortId: event.shortId ?? '',
              work,
              ...(location ? { location } : {}),
            }),
          },
        );
        break;
      }

      case OrderActivityType.REWASH_CHARGED: {
        const rows = Array.isArray(event.metadata?.workers)
          ? (event.metadata.workers as {
              workerId: string;
              penalty: number;
              payBack: number;
              status: 'charged' | 'free' | 'no_share' | 'off';
              ordinal: number | null;
              quota: number | null;
              /** Limit oynasi (oxirgi N ta ish); eski hodisada yo'q. */
              window?: number | null;
              mode: string | null;
            }[])
          : [];
        const shortId = event.shortId ?? '';
        for (const r of rows) {
          const penalty = Number(r.penalty) || 0;
          const payBack = Number(r.payBack) || 0;
          if (penalty <= 0 && payBack <= 0) continue;
          // «Bepul limit» faqat «Limit + jarima» rejimida ma'noli.
          const quota = r.mode === 'free_quota' && r.quota != null ? r.quota : null;
          const ordinal = r.ordinal != null ? r.ordinal : null;
          // Oyna yo'q — eski (oylik limit) hodisa: «N-qaytish» ni oynasiz
          // aytib bo'lmaydi, shuning uchun bu qism tushib qoladi.
          const window = quota != null && r.window != null ? r.window : null;
          const common = {
            shortId,
            url: '/my-account?filter=penalty',
            ...(payBack > 0 ? { payBack } : {}),
            ...(ordinal != null && window != null ? { ordinal, window } : {}),
            ...(quota != null ? { quota } : {}),
          };
          if (penalty > 0) {
            this.add(result, r.workerId, {
              category: NotificationCategory.PAYMENT,
              type: 'rewash_charged',
              title: `Qayta yuvish: hisobingizdan ${formatSom(penalty + payBack)} ushlandi — № ${n}`,
              body: facts(
                shortId ? `Buyum: ${shortId}` : null,
                `Jarima: ${formatSom(penalty)}`,
                payBack > 0 ? `Ish haqi: ${formatSom(payBack)}` : null,
                ordinal != null && window != null
                  ? `Oxirgi ${window} ta ishingizda ${ordinal}-qaytish`
                  : null,
                quota != null ? `Bepul limit: ${quota} ta` : null,
              ),
              data: data('rewash_charged', { ...common, amount: penalty + payBack, penalty }),
            });
          } else if (r.status === 'free') {
            this.add(result, r.workerId, {
              category: NotificationCategory.PAYMENT,
              type: 'rewash_charged',
              title: `Qayta yuvish: jarima yozilmadi, limit ichida — № ${n}`,
              body: facts(
                shortId ? `Buyum: ${shortId}` : null,
                ordinal != null && quota != null && window != null
                  ? `Bepul: ${ordinal}/${quota} (oxirgi ${window} ta ishda)`
                  : null,
                payBack > 0 ? `Ish haqi qaytarildi: ${formatSom(payBack)}` : null,
              ),
              data: data('rewash_charged_free', common),
            });
          } else {
            this.add(result, r.workerId, {
              category: NotificationCategory.PAYMENT,
              type: 'rewash_charged',
              title: `Qayta yuvish: ish haqi qaytarildi — № ${n}`,
              body: facts(shortId ? `Buyum: ${shortId}` : null, `Ish haqi: ${formatSom(payBack)}`),
              data: data('rewash_charged_pay_only', common),
            });
          }
        }
        break;
      }

      // Mijoz ba'zi buyumlarni qayta yuvishga qaytardi -> operator/admin.
      // (Yuvuvchilarga xabar har bir buyum ITEM_STATUS_CHANGED→QUEUED orqali boradi.)
      case OrderActivityType.RETURNED_FOR_REWASH: {
        const staff = await this.recipients.operatorsAndAdmins(companyId);
        const count = Number(event.metadata?.itemCount ?? 0);
        const note = this.metaStr(event, 'note');
        this.addWatchers(result, staff, {
          category: NotificationCategory.ORDER,
          type: event.activityType,
          title: `${who} buyumlarni qayta yuvishga qaytardi — № ${n}`,
          body: facts(
            count > 0 ? `Buyumlar soni: ${count} ta` : null,
            note ? `Sabab: ${note}` : null,
          ),
          data: data('returned_for_rewash', {
            ...(count > 0 ? { itemCount: count } : {}),
            note: note ?? '',
          }),
        });
        break;
      }

      // Sex buyurtmani berdi — haydovchi qabul qilishi kerak.
      case OrderActivityType.DISPATCH_STAFF_HANDED: {
        if (order.deliveryMode === OrderLogisticsMode.CUSTOMER) break;
        const driverId = order.deliveryDriverId;
        const count = this.metaCount(event) ?? order.items?.length ?? 0;
        if (driverId) {
          this.add(result, driverId, {
            category: NotificationCategory.TASK,
            type: event.activityType,
            title: `Buyurtma tsexdan berildi — № ${n}`,
            body: facts(
              `Bergan: ${who}`,
              count > 0 ? `Buyumlar soni: ${count} ta` : null,
              'Qabulni tasdiqlang.',
            ),
            data: data(
              'dispatch_staff_handed',
              count > 0 ? { itemCount: count } : {},
            ),
          });
        }
        const watchers = (
          await this.recipients.operatorsAndAdmins(companyId)
        ).filter((id) => id !== event.performedById && id !== driverId);
        this.addWatchers(result, watchers, {
          category: NotificationCategory.TASK,
          type: event.activityType,
          title: `Tsex buyurtmani berdi — № ${n}`,
          body: facts(`Bergan: ${who}`, 'Haydovchi qabulini kutmoqda.'),
          data: data('dispatch_staff_handed_watch'),
        });
        break;
      }

      // Haydovchi sexdan olishga tayyor — sex hali bermagan.
      case OrderActivityType.DISPATCH_DRIVER_RECEIVED: {
        const count = this.metaCount(event) ?? order.items?.length ?? 0;
        const doers = (
          await this.recipients.dispatchReceivers(companyId)
        ).filter((id) => id !== event.performedById);
        this.addAll(result, doers, {
          category: NotificationCategory.TASK,
          type: event.activityType,
          title: `Haydovchi buyurtmani tsexdan kutmoqda — № ${n}`,
          body: facts(
            `Kutayotgan: ${who}`,
            count > 0 ? `Buyumlar soni: ${count} ta` : null,
            'Berib yuboring.',
          ),
          data: data(
            'dispatch_driver_received',
            count > 0 ? { itemCount: count } : {},
          ),
        });
        const doerSet = new Set(doers);
        const watchers = (
          await this.recipients.operatorsAndAdmins(companyId)
        ).filter((id) => id !== event.performedById && !doerSet.has(id));
        this.addWatchers(result, watchers, {
          category: NotificationCategory.TASK,
          type: event.activityType,
          title: `Haydovchi buyurtmani tsexdan kutmoqda — № ${n}`,
          body: facts(`Kutayotgan: ${who}`, 'Tsex berishini kutmoqda.'),
          data: data('dispatch_driver_received_watch'),
        });
        break;
      }

      // Ikkala tomon yakunlandi — yo‘lga chiqish ochiq.
      case OrderActivityType.DISPATCH_CONFIRMED: {
        if (event.metadata?.withCollect === true) break;
        if (order.deliveryMode === OrderLogisticsMode.CUSTOMER) break;
        const count = this.metaCount(event) ?? order.items?.length ?? 0;
        const driverId = order.deliveryDriverId;
        const staff = (
          await this.recipients.operatorsAndAdmins(companyId)
        ).filter((id) => id !== event.performedById);
        this.addWatchers(result, staff, {
          category: NotificationCategory.TASK,
          type: event.activityType,
          title: `Tsexdan berildi — № ${n}`,
          body: facts(
            `Yakunlagan: ${who}`,
            count > 0 ? `Buyumlar soni: ${count} ta` : null,
            'Haydovchi yo‘lga chiqishi mumkin.',
          ),
          data: data(
            'dispatch_confirmed',
            count > 0 ? { itemCount: count } : {},
          ),
        });
        // Ikkinchi tomon bosgan — birinchi tomonga ham xabar (aktyor emas).
        if (
          driverId &&
          driverId !== event.performedById &&
          !staff.includes(driverId)
        ) {
          this.add(result, driverId, {
            category: NotificationCategory.TASK,
            type: event.activityType,
            title: `Tsexdan berildi — № ${n}`,
            body: facts(`Yakunlagan: ${who}`, 'Yo‘lga chiqishingiz mumkin.'),
            data: data('dispatch_confirmed_driver'),
          });
        }
        break;
      }

      // Dualning bir tomoni bekor / haydovchi sex berishini rad etdi.
      case OrderActivityType.DISPATCH_UNDONE: {
        const side = event.metadata?.side === 'driver' ? 'driver' : 'staff';
        const rejectedByDriver = event.metadata?.rejectedByDriver === true;
        if (side === 'staff') {
          if (rejectedByDriver) {
            const doers = (
              await this.recipients.dispatchReceivers(companyId)
            ).filter((id) => id !== event.performedById);
            this.addAll(result, doers, {
              category: NotificationCategory.TASK,
              type: event.activityType,
              title: `Haydovchi buyurtmani olmagan — № ${n}`,
              body: facts(
                `Rad etgan: ${who}`,
                'Qayta berib yuboring yoki aniqlang.',
              ),
              data: data('dispatch_undone_rejected'),
            });
          } else {
            const driverId = order.deliveryDriverId;
            if (driverId && driverId !== event.performedById) {
              this.add(result, driverId, {
                category: NotificationCategory.TASK,
                type: event.activityType,
                title: `Tsex buyurtmani berishni bekor qildi — № ${n}`,
                body: facts(`Bekor qilgan: ${who}`, 'Yana kutishingiz mumkin.'),
                data: data('dispatch_undone_staff'),
              });
            }
          }
        } else {
          const doers = (
            await this.recipients.dispatchReceivers(companyId)
          ).filter((id) => id !== event.performedById);
          this.addAll(result, doers, {
            category: NotificationCategory.TASK,
            type: event.activityType,
            title: `Haydovchi tsexdan olishni bekor qildi — № ${n}`,
            body: facts(
              `Bekor qilgan: ${who}`,
              'Kerak bo‘lsa yana berib yuboring.',
            ),
            data: data('dispatch_undone_driver'),
          });
        }
        break;
      }

      // ===== To'lov / moliya =====

      case OrderActivityType.PAYMENT_RECEIVED: {
        const staff = await this.recipients.financeStaffAndAdmins(companyId);
        const amount = this.metaAmount(event);
        const method = this.metaStr(event, 'paymentMethod');
        const isAdvance = event.metadata?.advance === true;
        const online = event.metadata?.onlineClick === true;
        const payName = method === 'rahmat' ? 'Rahmat' : 'Click';
        const recipients = new Set(staff);
        // Onlayn Click: havolani ochgan haydovchi/xodim ham bilishi kerak —
        // aks holda kartada «kutilmoqda» qotib qoladi (SSE faqat xabar
        // oluvchida vazifani yangilaydi).
        const recordedBy = this.metaStr(event, 'recordedById');
        if (online && recordedBy) recipients.add(recordedBy);

        if (online && amount) {
          // Mijozga tasdiq — Click cheki bilan birga botda ham ko'rinsin
          // (ayniqsa xodim yuborgan havola bilan to'laganda).
          await this.notifyCustomer(
            result,
            order,
            isAdvance
              ? { uz: `№ ${n}: oldindan to‘lov qabul qilindi`, ru: `№ ${n}: предоплата получена` }
              : { uz: `№ ${n}: to‘lov qabul qilindi`, ru: `№ ${n}: оплата получена` },
            'customer_status',
            {
              kind: 'paid',
              sms: {
                template: 'paid',
                text: (company) =>
                  smsPaid({
                    company,
                    orderNumber: n,
                    amount,
                    paidFor: isAdvance ? 'advance' : 'payment',
                  }),
              },
              facts: this.customerFacts(() => [
                [L('To‘landi', 'Оплачено'), formatSomL(amount)],
                [L('Usul', 'Способ'), payName],
              ]),
            },
          );
        }
        if (online) {
          this.addWatchers(result, [...recipients], {
            category: NotificationCategory.PAYMENT,
            type: event.activityType,
            title: isAdvance
              ? `Mijoz ${payName} orqali avans to‘ladi — № ${n}`
              : `Mijoz ${payName} orqali to‘ladi — № ${n}`,
            body: facts(
              amount ? formatSom(amount) : null,
              customerLine,
              'To‘lov avtomatik qabul qilindi.',
            ),
            data: data(
              isAdvance
                ? 'payment_received_click_advance'
                : 'payment_received_click',
              {
                ...(amount ? { amount } : {}),
                onlineClick: true,
                payName,
              },
            ),
          }, recordedBy ? [recordedBy] : []);
          break;
        }

        this.addWatchers(result, staff, {
          category: NotificationCategory.PAYMENT,
          type: event.activityType,
          title: isAdvance
            ? `${who} avansni qabul qildi — № ${n}`
            : `${who} to'lovni qabul qildi — № ${n}`,
          body: facts(
            amount ? formatSom(amount) : null,
            method ? `Usul: ${paymentMethodLabelUz(method)}` : null,
            customerLine,
          ),
          data: data(
            isAdvance ? 'payment_received_advance' : 'payment_received',
            {
              ...(amount ? { amount } : {}),
              ...(method ? { method } : {}),
            },
          ),
        });
        break;
      }

      case OrderActivityType.ORDER_CLOSED: {
        const staff =
          await this.recipients.operatorsFinanceAndAdmins(companyId);
        // Raqamlar HODISADAN olinadi. Buyurtma qatori bu payt hali eskirgan:
        // hodisa tranzaksiya ichida yuboriladi, tinglovchi esa boshqa
        // ulanishdan o'qiydi va commit bo'lmagan to'lovni ko'rmaydi — shu
        // sababli to'liq to'langan buyurtma «qarz bilan yopildi» bo'lib
        // chiqqan edi.
        const total =
          this.metaNum(event, 'totalAmount') ??
          (Number(order.totalAmount) || 0);
        const debt =
          this.metaNum(event, 'debt') ??
          Math.max(
            0,
            total -
              (Number(order.paidAmount) || 0) -
              (Number(order.waivedAmount) || 0),
          );
        const paid =
          this.metaNum(event, 'paidAmount') ?? (Number(order.paidAmount) || 0);
        const waived =
          this.metaNum(event, 'waivedAmount') ??
          (Number(order.waivedAmount) || 0);
        const debtDueAt = debt > 0 ? this.metaStr(event, 'debtDueAt') : null;
        // Mijozga ko'rinadigan jami: kechilgan va hali tasdiqdagi kechish
        // ayirilgan. Kutilayotgani `waivedAmount` da yo'q, lekin `debt` uni
        // ayirgan — farqdan topiladi.
        const pendingWaiver = Math.max(0, total - paid - waived - debt);
        const customerTotal = Math.max(0, total - waived - pendingWaiver);
        this.addWatchers(result, staff, {
          category: NotificationCategory.PAYMENT,
          type: event.activityType,
          title:
            debt > 0
              ? `Buyurtma qarz bilan yopildi — № ${n}`
              : `Buyurtma yopildi — № ${n}`,
          body: facts(
            total > 0 ? `Jami: ${formatSom(total)}` : null,
            debt > 0 ? `Qarz: ${formatSom(debt)}` : null,
          ),
          data: data(debt > 0 ? 'order_closed_debt' : 'order_closed', {
            ...(total > 0 ? { amount: total } : {}),
            ...(debt > 0 ? { debt } : {}),
          }),
        });
        // Baho — faqat Telegram'da (SMS'da tugma yo'q) va korxona yoqqan
        // bo'lsa. Joyida yuvishda ham so'raladi: xizmat sifati bir xil savol.
        const askRating =
          order.customerRating == null &&
          (await this.ratingEnabled(companyId));
        // Keshbek — alohida xabar EMAS, shu kartada bitta qator (rahbar
        // 2026-12-03). Lotni `BonusSweepService` keyinroq yozadi, summa esa
        // o'sha formula bilan shu yerda hisoblanadi (`cashbackPreview`).
        const cashback = order.customerId
          ? await this.cashbackPreview(
              companyId,
              Math.min(paid, total - waived),
            )
          : 0;
        await this.notifyCustomer(
          result,
          order,
          debt > 0
            ? {
                uz: `№ ${n} buyurtmangiz yakunlandi — qarz qoldi`,
                ru: `Заказ № ${n} завершён — остался долг`,
              }
            : {
                uz: `№ ${n} buyurtmangiz yakunlandi`,
                ru: `Заказ № ${n} завершён`,
              },
          'customer_ready',
          {
            // Mijoz «nima uchun qancha to'ladim, qancha qoldi, qachongacha»
            // ni SHU xabardan bilsin. Ilgari faqat «Qolgan qarz» turardi:
            // jami, to'langani va to'lash muddati aytilmasdi. Raqamlar
            // HODISADAN (`metaNum`) — buyurtma qatori eskirgan bo'lishi mumkin.
            // Kechish mijozga alohida qator EMAS — u «Jami» dan ayirilgan
            // (kutilayotgani ham: qarz uni allaqachon ayirgan), ya'ni
            // Jami − To'landi = Qarz doim mos keladi (`customerTotals`
            // bilan bir qoida).
            kind: 'done',
            sms: {
              template: 'done',
              text: (company) =>
                smsDone({
                  company,
                  orderNumber: n,
                  total: customerTotal,
                  paid,
                  debt,
                  due: debtDueAt
                    ? withBotLocale('uz', () => formatBusinessDay(debtDueAt))
                    : null,
                }),
            },
            facts: this.customerFacts(() => [
              customerTotal > 0
                ? [L('Jami', 'Итого'), formatSomL(customerTotal)]
                : null,
              paid > 0 ? [L('To‘landi', 'Оплачено'), formatSomL(paid)] : null,
              debt > 0 ? [L('Qarz', 'Долг'), formatSomL(debt)] : null,
              debt > 0 && debtDueAt
                ? [
                    L('To‘lash muddati', 'Срок оплаты'),
                    formatBusinessDay(debtDueAt) ?? '',
                  ]
                : null,
              cashback > 0
                ? [L('Keshbek', 'Кешбэк'), `+${formatSomL(cashback)}`]
                : null,
            ]),
            note:
              debt > 0
                ? {
                    uz: withBotLocale(
                      'uz',
                      () =>
                        `${debtDueAt ? 'Qarzni muddatigacha to‘lashingizni so‘raymiz.' : 'Qarzni to‘lash vaqtini xodimimiz siz bilan kelishadi.'} ${CUSTOMER_COPY.debtWhere()}`,
                    ),
                    ru: withBotLocale(
                      'ru',
                      () =>
                        `${debtDueAt ? 'Просим оплатить долг до срока.' : 'Время оплаты долга согласует наш сотрудник.'} ${CUSTOMER_COPY.debtWhere()}`,
                    ),
                  }
                : {
                    uz: 'Xizmatimizdan foydalanganingiz uchun rahmat!',
                    ru: 'Спасибо, что выбрали нас!',
                  },
            ...(askRating
              ? {
                  telegramFooter: {
                    uz: withBotLocale('uz', () => CUSTOMER_COPY.ratePrompt()),
                    ru: withBotLocale('ru', () => CUSTOMER_COPY.ratePrompt()),
                  },
                  replyMarkup: withBotLocale('uz', () => ratingKeyboard(order.id)),
                  replyMarkupRu: withBotLocale('ru', () => ratingKeyboard(order.id)),
                }
              : {}),
          },
        );
        break;
      }

      // Xodim mijozdan to'lov oldi -> hisobchi/admin tasdiqlaydi.
      //  • Naqd — jismonan kassaga topshirish kutilmoqda.
      //  • Click/Terminal — pul allaqachon o'tgan, faqat tasdiqlash kutilmoqda.
      //  • Aralash (bir nechta usul) — yig'ma bitta xabar (tender tafsiloti bilan).
      // Kim olgani (lavozim + ism) sarlavhada: pulni kimdan so'rash kerakligi
      // darhol ko'rinsin.
      case OrderActivityType.PAYMENT_COLLECTED_BY_DRIVER:
      case OrderActivityType.PAYMENT_COLLECTED_BY_ON_SITE_WASHER: {
        // Onlayn Click: havola ochish/tahrir/bekor/muddat — bildirishnoma YO‘Q.
        // Xodim QR ni o‘zi ko‘radi. Faqat mijoz to‘laganda (PAYMENT_RECEIVED)
        // xabar boradi.
        if (event.metadata?.onlineClick === true) {
          break;
        }

        // «Naqd pulni qabul qilganda tasdiqlang» — buyruq faqat qabul qila
        // oladigan odamga, ya'ni KASSIRGA (0-qoida).
        const staff = (
          await this.recipients.cashReceivers(companyId)
        ).filter((id) => id !== event.performedById);
        const isAdvance = event.metadata?.advance === true;
        const amount = this.metaAmount(event);
        const method = this.metaStr(event, 'paymentMethod');
        if (isAdvance) {
          await this.notifyCustomerAdvance(result, order, event, actor);
        }

        // Bekor: «oldi» xabari EMAS — alohida matn.
        if (event.metadata?.cancelled === true) {
          const title = isAdvance
            ? `${who} avansni bekor qildi — № ${n}`
            : `${who} to'lovni bekor qildi — № ${n}`;
          const body = facts(
            amount ? formatSom(amount) : null,
            method ? `Usul: ${paymentMethodLabelUz(method)}` : null,
            customerLine,
            isAdvance ? 'Kutilayotgan avans olib tashlandi.' : null,
          );
          this.addAll(result, staff, {
            category: NotificationCategory.PAYMENT,
            type: event.activityType,
            title,
            body,
            data: data(
              isAdvance ? 'payment_advance_cancelled' : 'payment_cancelled',
              {
                ...(amount ? { amount } : {}),
                ...(method ? { method } : {}),
              },
            ),
          });
          break;
        }

        // Tahrir: yangi yig‘ish emas — summa/usul o‘zgardi (qo‘lda avans/to‘lov).
        if (event.metadata?.edited === true) {
          const oldAmount = this.metaNum(event, 'oldAmount');
          const title = isAdvance
            ? `${who} avansni tahrirladi — № ${n}`
            : `${who} to'lovni tahrirladi — № ${n}`;
          const body = facts(
            amount ? formatSom(amount) : null,
            oldAmount != null &&
              amount != null &&
              Math.abs(oldAmount - Number(amount)) > 0.01
              ? `Avval: ${formatSom(oldAmount)}`
              : null,
            method ? `Usul: ${paymentMethodLabelUz(method)}` : null,
            customerLine,
            isAdvance ? 'Kassa tasdig‘idan oldin yangilandi.' : null,
          );
          this.addAll(result, staff, {
            category: NotificationCategory.PAYMENT,
            type: event.activityType,
            title,
            body,
            data: data(
              isAdvance ? 'payment_advance_edited' : 'payment_edited',
              {
                ...(amount ? { amount } : {}),
                ...(oldAmount != null ? { oldAmount } : {}),
                ...(method ? { method } : {}),
              },
            ),
          });
          break;
        }

        const tender = this.tenderLines(event);
        const what = isAdvance ? 'avans' : "to'lov";
        const suffix = isAdvance ? '_advance' : '';

        let title: string;
        let body: string | null;
        let msg: NotificationMessageKey;
        const extra: Record<string, unknown> = {};

        if (tender.length > 1) {
          // Aralash to'lov: "20 000 so'm naqd + 30 000 so'm click"
          const breakdown = tender
            .map(
              (t) => `${formatSom(t.amount)} ${paymentMethodLabelUz(t.method)}`,
            )
            .join(' + ');
          const anyCash = tender.some(
            (t) => (t.method as PaymentMethod) === PaymentMethod.CASH,
          );
          title = `${who} mijozdan aralash to'lov oldi — № ${n}`;
          // Aralash to'lovda HAR BIR qism alohida tasdiqlanishi kerak; naqd bo'lsa
          // uni xodim jismonan kassaga topshiradi.
          body = facts(
            breakdown,
            customerLine,
            'Har bir qismni alohida tasdiqlang.',
            anyCash ? 'Naqd pulni xodim kassaga topshiradi.' : null,
          );
          msg = anyCash
            ? 'payment_collected_mixed_cash'
            : 'payment_collected_mixed';
          // Xom qatorlar: frontend summani va usul nomini o'z tilida yozadi.
          extra.tender = tender.map((t) => ({
            method: t.method,
            amount: t.amount,
          }));
        } else {
          // Bitta usul (avans yoki yakka to'lov).
          const single = tender[0];
          const payMethod =
            single?.method ?? this.metaStr(event, 'paymentMethod');
          const isCash = (payMethod as PaymentMethod) === PaymentMethod.CASH;
          const payAmount = single?.amount ?? this.metaAmount(event);
          const hasReceipt = single
            ? single.hasReceipt
            : !!this.metaStr(event, 'receiptUrl');

          title = isCash
            ? `${who} mijozdan naqd ${what} oldi — № ${n}`
            : `${who} mijozdan ${what} oldi — № ${n}`;
          body = facts(
            payAmount ? formatSom(payAmount) : null,
            isCash ? null : `Usul: ${paymentMethodLabelUz(payMethod)}`,
            customerLine,
            isCash
              ? 'Naqd pulni qabul qilganda tasdiqlang.'
              : hasReceipt
                ? 'Chek bor — tekshirib tasdiqlang.'
                : "Chek yo'q — tekshirib tasdiqlang.",
          );
          msg = isCash
            ? `payment_collected_cash${suffix}`
            : hasReceipt
              ? `payment_collected_digital${suffix}`
              : `payment_collected_digital_noreceipt${suffix}`;
          if (payAmount) extra.amount = payAmount;
          if (payMethod) extra.method = payMethod;
        }

        this.addAll(result, staff, {
          category: NotificationCategory.PAYMENT,
          type: event.activityType,
          title,
          body,
          data: data(msg, extra),
        });
        break;
      }

      // To'lov kassada tasdiqlandi -> o'sha yig'uvchiga.
      // Aralash to'lovda HAR BIR qator alohida xabar (usul + summa).
      // Click/terminal uchun ham `msg` qo'yiladi — aks holda frontend
      // `TYPE_TO_MSG` zaxirasi hammasini naqd matniga o'giradi.
      case OrderActivityType.PAYMENT_HANDOVER_CONFIRMED: {
        // Farq bilan qisman tasdiq — xabar PAYMENT_HANDOVER_REJECTED da bitta
        // (tasdiqlangan + farq). Ikki marta bildirishnoma chiqmasin.
        if (event.metadata?.partial === true) break;
        const collectedById =
          this.metaId(event, 'collectedById') ?? this.metaId(event, 'driverId');
        if (collectedById) {
          const method = this.metaStr(event, 'paymentMethod');
          const isCash = method === PaymentMethod.CASH;
          const amount = this.metaAmount(event);
          const methodLabel = paymentMethodLabelUz(method);
          const amountLabel = amount ? formatSom(amount) : null;
          const title = isCash
            ? amountLabel
              ? `Topshirgan naqd pulingiz qabul qilindi: ${amountLabel} — № ${n}`
              : `Topshirgan naqd pulingiz qabul qilindi — № ${n}`
            : amountLabel
              ? `${methodLabel} to'lovingiz tasdiqlandi: ${amountLabel} — № ${n}`
              : `${methodLabel} to'lovingiz tasdiqlandi — № ${n}`;
          this.add(result, collectedById, {
            category: NotificationCategory.PAYMENT,
            type: event.activityType,
            title,
            body: `Tasdiqlagan: ${who}`,
            data: data(
              isCash
                ? 'payment_handover_confirmed_cash'
                : 'payment_handover_confirmed_digital',
              {
                ...(amount ? { amount } : {}),
                ...(method ? { method } : {}),
              },
            ),
          });
        }
        break;
      }

      case OrderActivityType.PAYMENT_HANDOVER_REJECTED: {
        const collectedById =
          this.metaId(event, 'collectedById') ?? this.metaId(event, 'driverId');
        if (!collectedById) break;
        const shortfall = this.metaAmount(event);
        const claimed = this.metaStr(event, 'claimedAmount');
        const verified = this.metaStr(event, 'verifiedAmount');
        const chargeEmployee = event.metadata?.chargeEmployee === true;
        const method = this.metaStr(event, 'paymentMethod');
        const methodLabel = paymentMethodLabelUz(method);
        const note = this.metaStr(event, 'note');
        const amountLabel = shortfall ? formatSom(shortfall) : null;
        const claimedLabel = claimed ? formatSom(claimed) : null;
        const verifiedLabel = verified != null ? formatSom(verified) : null;

        if (chargeEmployee) {
          this.add(result, collectedById, {
            category: NotificationCategory.PAYMENT,
            type: event.activityType,
            title: amountLabel
              ? `${methodLabel} farqi — jarima: ${amountLabel} — № ${n}`
              : `${methodLabel} farqi — jarima yozildi — № ${n}`,
            body: facts(
              claimedLabel ? `Yozilgan: ${claimedLabel}` : null,
              verifiedLabel ? `Tasdiqlangan: ${verifiedLabel}` : null,
              who ? `Tekshirgan: ${who}` : null,
              note ? `Sabab: ${note}` : null,
              'Summa hisobingizdan ayrildi',
            ),
            data: data('payment_handover_rejected_penalty', {
              ...(shortfall ? { amount: shortfall } : {}),
              ...(claimed ? { claimed } : {}),
              ...(verified != null ? { verified } : {}),
              ...(method ? { method } : {}),
              rejectReason: note ?? '',
            }),
          });
        } else {
          this.add(result, collectedById, {
            category: NotificationCategory.PAYMENT,
            type: event.activityType,
            title: amountLabel
              ? `${methodLabel} tuzatildi — ${amountLabel} mijoz qarziga qaytdi — № ${n}`
              : `${methodLabel} tuzatildi — mijoz qarzi qaytdi — № ${n}`,
            body: facts(
              claimedLabel ? `Yozilgan: ${claimedLabel}` : null,
              verifiedLabel ? `Tasdiqlangan: ${verifiedLabel}` : null,
              who ? `Tekshirgan: ${who}` : null,
              note ? `Izoh: ${note}` : null,
            ),
            data: data('payment_handover_rejected_debt', {
              ...(shortfall ? { amount: shortfall } : {}),
              ...(claimed ? { claimed } : {}),
              ...(verified != null ? { verified } : {}),
              ...(method ? { method } : {}),
            }),
          });
        }
        break;
      }

      case OrderActivityType.DEBT_REPAID: {
        const staff = await this.recipients.financeStaffAndAdmins(companyId);
        const amount = this.metaAmount(event);
        const method = this.metaStr(event, 'paymentMethod');
        this.addWatchers(result, staff, {
          category: NotificationCategory.PAYMENT,
          type: event.activityType,
          title: `${who} qarz to'lovini qabul qildi — № ${n}`,
          body: facts(
            amount ? formatSom(amount) : null,
            method ? `Usul: ${paymentMethodLabelUz(method)}` : null,
            customerLine,
          ),
          data: data('debt_repaid', {
            ...(amount ? { amount } : {}),
            ...(method ? { method } : {}),
          }),
        });
        // Mijozga tasdiq: qarz to'lovi qabul qilindi (pulni xodimga bergan).
        if (amount) {
          await this.notifyCustomer(
            result,
            order,
            { uz: `№ ${n}: qarz to‘lovi qabul qilindi`, ru: `№ ${n}: оплата долга получена` },
            'customer_status',
            {
              kind: 'paid',
              sms: {
                template: 'paid',
                text: (company) =>
                  smsPaid({ company, orderNumber: n, amount, paidFor: 'debt' }),
              },
              facts: this.customerFacts(() => [
                [L('To‘landi', 'Оплачено'), formatSomL(amount)],
              ]),
              note: {
                uz: 'Qolgan qarzni «💳 Hisobim» bo‘limida ko‘rasiz.',
                ru: 'Остаток долга — в разделе «💳 Мой счёт».',
              },
            },
          );
        }
        break;
      }

      // Qoldiq summa kechib yuborildi -> hisobchi va admin (moliyaviy nazorat).
      // Kim kechirgani va sababi — nazoratning butun ma'nosi shunda.
      // Tasdiqlangan kechishda AMOUNT_WAIVED ham yoziladi — takror xabar bo'lmasin.
      case OrderActivityType.AMOUNT_WAIVED: {
        if (this.metaId(event, 'requestId')) break;
        const staff = await this.recipients.financeStaffAndAdmins(companyId);
        const amount = this.metaAmount(event);
        const reason = this.metaStr(event, 'reason');
        this.addWatchers(result, staff, {
          category: NotificationCategory.PAYMENT,
          type: event.activityType,
          title: `${who} qoldiq summani kechib yubordi — № ${n}`,
          body: facts(
            amount ? formatSom(amount) : null,
            customerLine,
            reason ? `Sabab: ${reason}` : null,
          ),
          data: data('amount_waived', {
            ...(amount ? { amount } : {}),
            reason: reason ?? '',
          }),
        });
        break;
      }

      // Limitdan ortiq kechish so'rovi -> kassir va rahbar tasdiqlashi uchun.
      case OrderActivityType.WAIVER_REQUESTED: {
        const staff = await this.recipients.financeStaffAndAdmins(companyId);
        const amount = this.metaAmount(event);
        const reason = this.metaStr(event, 'reason');
        this.addAll(result, staff, {
          category: NotificationCategory.PAYMENT,
          type: event.activityType,
          title: `${who} kechish so'rovi yubordi — № ${n}`,
          body: facts(
            amount ? formatSom(amount) : null,
            customerLine,
            reason ? `Sabab: ${reason}` : null,
            'Tasdiqlang',
          ),
          data: data('waiver_requested', {
            ...(amount ? { amount } : {}),
            reason: reason ?? '',
          }),
        });
        break;
      }

      // Kechish tasdiqlandi -> so'rov yuborgan haydovchi/yuvuvchi.
      case OrderActivityType.WAIVER_APPROVED: {
        const requesterId = this.metaId(event, 'requestedById');
        if (!requesterId) break;
        const amount = this.metaAmount(event);
        const amountLabel = amount ? formatSom(amount) : null;
        const title = amountLabel
          ? `Kechishingiz tasdiqlandi: ${amountLabel} — № ${n}`
          : `Kechishingiz tasdiqlandi — № ${n}`;
        this.add(result, requesterId, {
          category: NotificationCategory.PAYMENT,
          type: event.activityType,
          title,
          body: `Tasdiqlagan: ${who}`,
          data: data('waiver_approved', {
            ...(amount ? { amount } : {}),
          }),
        });
        break;
      }

      // Kechish rad etildi -> jarima yozildi, xodimga xabar.
      case OrderActivityType.WAIVER_REJECTED: {
        const requesterId = this.metaId(event, 'requestedById');
        if (!requesterId) break;
        const amount = this.metaAmount(event);
        const rejectReason = this.metaStr(event, 'rejectReason');
        this.add(result, requesterId, {
          category: NotificationCategory.PAYMENT,
          type: event.activityType,
          title: `Kechish rad etildi — jarima yozildi — № ${n}`,
          body: facts(
            amount ? formatSom(amount) : null,
            rejectReason ? `Sabab: ${rejectReason}` : null,
            'Summa hisobingizdan ayrildi',
          ),
          data: data('waiver_rejected', {
            ...(amount ? { amount } : {}),
            rejectReason: rejectReason ?? '',
          }),
        });
        break;
      }

      // ===== Sexga qo'shilish so'rovlari =====

      // Qo'shilish so'rovi -> shu buyumning ASOSIY yuvuvchisiga (u tasdiqlaydi).
      case OrderActivityType.WASHER_JOIN_REQUESTED: {
        const leadId = this.metaId(event, 'leadWasherId');
        if (!leadId) break;
        this.add(result, leadId, {
          category: NotificationCategory.TASK,
          type: event.activityType,
          title: `${who} yuvishga qo'shilishni so'radi — № ${n}`,
          body: facts(
            event.shortId ? `Buyum: ${event.shortId}` : null,
            'Tasdiqlashingizni kutmoqda.',
          ),
          data: data('washer_join_requested', { shortId: event.shortId ?? '' }),
        });
        break;
      }

      // Yuvuvchi / qadoqlovchi jamoadan chiqarildi yoki qo'shilish so'rovi
      // rad etildi — o'sha odamga. Ilgari u bilmasdi va buyumni o'z ishi
      // deb hisoblab yurardi. O'zi chiqqanda (`selfCancel`) xabar yo'q.
      case OrderActivityType.WASHER_REMOVED:
      case OrderActivityType.PACKAGER_REMOVED: {
        const workerId = this.metaId(event, 'workerId');
        if (!workerId || workerId === event.performedById) break;
        const washer = event.activityType === OrderActivityType.WASHER_REMOVED;
        const pending = event.metadata?.wasPending === true;
        const msg: NotificationMessageKey = washer
          ? pending
            ? 'washer_join_rejected'
            : 'washer_removed'
          : pending
            ? 'packager_join_rejected'
            : 'packager_removed';
        const titles: Record<string, string> = {
          washer_join_rejected: `Yuvishga qo'shilish so'rovingiz rad etildi — № ${n}`,
          washer_removed: `Siz yuvishdan chiqarildingiz — № ${n}`,
          packager_join_rejected: `Qadoqlashga qo'shilish so'rovingiz rad etildi — № ${n}`,
          packager_removed: `Siz qadoqlashdan chiqarildingiz — № ${n}`,
        };
        this.add(result, workerId, {
          category: NotificationCategory.TASK,
          type: event.activityType,
          title: titles[msg],
          body: facts(
            event.shortId ? `Buyum: ${event.shortId}` : null,
            `${pending ? 'Rad etgan' : 'Chiqargan'}: ${who}`,
          ),
          data: data(msg, event.shortId ? { shortId: event.shortId } : {}),
        });
        break;
      }

      // Qo'shilish so'rovi -> shu buyumning ASOSIY qadoqlovchisiga (u tasdiqlaydi).
      case OrderActivityType.PACKAGER_JOIN_REQUESTED: {
        const leadId = this.metaId(event, 'leadPackagerId');
        if (!leadId) break;
        this.add(result, leadId, {
          category: NotificationCategory.TASK,
          type: event.activityType,
          title: `${who} qadoqlashga qo'shilishni so'radi — № ${n}`,
          body: facts(
            event.shortId ? `Buyum: ${event.shortId}` : null,
            'Tasdiqlashingizni kutmoqda.',
          ),
          data: data('packager_join_requested', {
            shortId: event.shortId ?? '',
          }),
        });
        break;
      }

      // Yuvishga qo'shildi -> o'sha yuvuvchiga (asosiy qo'shdi yoki so'rovi tasdiqlandi).
      // O'zi qo'shilgan bo'lsa actor-skip qiladi.
      case OrderActivityType.WASHER_JOINED: {
        const workerId = this.metaId(event, 'workerId');
        if (workerId) {
          const byLead = event.metadata?.assignedByLead === true;
          this.add(result, workerId, {
            category: NotificationCategory.TASK,
            type: event.activityType,
            title: `Siz yuvishga qo'shildingiz — № ${n}`,
            body: byLead ? `Qo'shgan: ${who}` : `Tasdiqlagan: ${who}`,
            data: data(
              byLead ? 'washer_joined_lead' : 'washer_joined_approved',
            ),
          });
        }
        break;
      }

      case OrderActivityType.PACKAGER_JOINED: {
        const workerId = this.metaId(event, 'workerId');
        if (workerId) {
          const byLead = event.metadata?.assignedByLead === true;
          this.add(result, workerId, {
            category: NotificationCategory.TASK,
            type: event.activityType,
            title: `Siz qadoqlashga qo'shildingiz — № ${n}`,
            body: byLead ? `Qo'shgan: ${who}` : `Tasdiqlagan: ${who}`,
            data: data(
              byLead ? 'packager_joined_lead' : 'packager_joined_approved',
            ),
          });
        }
        break;
      }

      // ===== Ombor =====

      case OrderActivityType.ORDER_ITEM_NOT_ARRIVED: {
        // Xabar BIRINCHI NAVBATDA haydovchiga: u hali yaqin va buyum
        // mashinasida bo'lishi mumkin. Rahbar/operator nazorat uchun.
        const driverId = this.metaStr(event, 'driverId');
        // Nomuvofiqlik ham yo'qotish ISHINI ochadi, shuning uchun uni hal
        // qiladigan xodimlar ham nazoratchilar ro'yxatida.
        const resolvers = await this.recipients.lossResolvers(companyId);
        const watchers = this.mergeRecipients(
          await this.recipients.operatorsAndAdmins(companyId),
          resolvers,
        );
        const note = this.metaStr(event, 'note');

        // Rahbar uchun IKKI odam ham kerak: kim qabul qilyapti (aktyor) va
        // kim olib kelgan (haydovchi). Ikkalasi xabarda tursa, u darhol
        // qo'ng'iroq qila oladi — buyurtma tarixini ochib qidirishi shart
        // emas. Haydovchi rol/ism BAZADAN olinadi, `actorById` bilan.
        const driver = driverId
          ? await this.recipients.actorById(companyId, driverId)
          : null;
        const driverData =
          driver && (driver.role || driver.name)
            ? {
                ...(driver.role ? { driverRole: driver.role } : {}),
                ...(driver.name ? { driverName: driver.name } : {}),
              }
            : {};
        const driverLine =
          driver && (driver.role || driver.name)
            ? `Olib kelgan: ${actorLabelUz(driver.role, driver.name)}`
            : null;

        if (driverId) {
          this.addAll(result, [driverId], {
            category: NotificationCategory.TASK,
            type: event.activityType,
            title: `Buyum tsexga yetib kelmadi — № ${n}`,
            body: facts(
              event.shortId ? `Buyum: ${event.shortId}` : null,
              customerLine,
              `Qabul qilmoqda: ${who}`,
              'Mashinangizni tekshiring',
            ),
            data: data('item_not_arrived', { shortId: event.shortId ?? '' }),
          });
        }

        // Nazoratchi ro'yxati haydovchi bilan kesishmasin.
        const supervisors = watchers.filter((id) => id !== driverId);
        this.addWatchers(result, supervisors, {
          category: NotificationCategory.SYSTEM,
          type: event.activityType,
          title: `Buyum tsexga yetib kelmadi — № ${n}`,
          body: facts(
            event.shortId ? `Buyum: ${event.shortId}` : null,
            customerLine,
            note,
            `Qabul qilmoqda: ${who}`,
            driverLine,
          ),
          data: data('item_not_arrived_watch', {
            shortId: event.shortId ?? '',
            ...driverData,
          }),
        }, resolvers);
        break;
      }

      case OrderActivityType.ORDER_ITEM_EXTRA_ARRIVED: {
        // «Kelmadi» ning ko'zgusi — auditoriya ham, mantiq ham o'sha:
        // haydovchi hali yaqin, ro'yxatini tekshirib ko'rsin (ortiqcha
        // gilam BOSHQA buyurtmaniki bo'lib chiqishi mumkin).
        const driverId = this.metaStr(event, 'driverId');
        const watchers = await this.recipients.operatorsAndAdmins(companyId);
        const note = this.metaStr(event, 'note');
        const count = this.metaCount(event) ?? 0;

        const driver = driverId
          ? await this.recipients.actorById(companyId, driverId)
          : null;
        const driverData =
          driver && (driver.role || driver.name)
            ? {
                ...(driver.role ? { driverRole: driver.role } : {}),
                ...(driver.name ? { driverName: driver.name } : {}),
              }
            : {};
        const driverLine =
          driver && (driver.role || driver.name)
            ? `Olib kelgan: ${actorLabelUz(driver.role, driver.name)}`
            : null;
        // Son 0 bo'lsa parametr yubormaymiz — «0 ta buyum» chiqmasin.
        const countLine = count > 0 ? `Qo'shildi: ${count} ta buyum` : null;
        const countData = count > 0 ? { itemCount: count } : {};

        if (driverId) {
          this.addAll(result, [driverId], {
            category: NotificationCategory.TASK,
            type: event.activityType,
            title: `Yozilganidan ko'p buyum keldi — № ${n}`,
            body: facts(
              countLine,
              customerLine,
              `Qabul qilmoqda: ${who}`,
              "Ro'yxatingizni tekshiring",
            ),
            data: data('item_extra_arrived', countData),
          });
        }

        const supervisors = watchers.filter((id) => id !== driverId);
        this.addWatchers(result, supervisors, {
          category: NotificationCategory.SYSTEM,
          type: event.activityType,
          title: `Yozilganidan ko'p buyum keldi — № ${n}`,
          body: facts(
            countLine,
            customerLine,
            note,
            `Qabul qilmoqda: ${who}`,
            driverLine,
          ),
          data: data('item_extra_arrived_watch', {
            ...countData,
            ...driverData,
          }),
        });
        break;
      }

      case OrderActivityType.ORDER_ITEM_LOST: {
        // Rahbar/operator DARHOL bilishi kerak: qidiruv oxirgi ma'lum
        // bosqichdan boshlanadi va mijoz bilan gaplashish kerak bo'ladi.
        // Yo'qotishni HAL QILADIGAN xodimlar ham ro'yxatda: huquq
        // sozlanadi va u operator/rahbar bo'lmasligi mumkin (kassir),
        // o'shanda ochilgan ish haqida hech kim xabar topmasdi.
        const resolvers = await this.recipients.lossResolvers(companyId);
        const staff = this.mergeRecipients(
          await this.recipients.operatorsAndAdmins(companyId),
          resolvers,
        );
        // Oxirgi ma'lum bosqich ATAYLAB xabarda emas: u xom holat kodi
        // (`packaged`) bo'lib chiqardi. U buyum sahifasida va jurnalda
        // yorliq bilan ko'rinadi — xabarning vazifasi «qidirishni boshlang».
        this.addWatchers(result, staff, {
          category: NotificationCategory.SYSTEM,
          type: event.activityType,
          title: `Buyum yo'qoldi — № ${n}`,
          body: facts(
            event.shortId ? `Buyum: ${event.shortId}` : null,
            customerLine,
            `Belgiladi: ${who}`,
          ),
          data: data('item_lost', { shortId: event.shortId ?? '' }),
        }, resolvers);
        // Yagona buyum yo'qolsa buyurtma o'zi bekor bo'ladi va
        // `ORDER_CANCELLED` yozilmaydi (mijozga «bekor qilindi» deb
        // yuborilmasin — uni odam o'zi aytadi). Haydovchi esa bekorga bormasin.
        if (order.items.length > 0 && this.liveItems(order).length === 0) {
          for (const id of this.fieldOnTheWay(order, event.fromStatus, event)) {
            this.add(result, id, {
              category: NotificationCategory.TASK,
              type: OrderActivityType.ORDER_CANCELLED,
              title: `Buyurtma bekor qilindi — № ${n}`,
              body: facts(customerLine, 'Borish shart emas.', `Bekor qilgan: ${who}`),
              data: data('order_cancelled_field'),
            });
          }
        }
        break;
      }

      case OrderActivityType.ORDER_ITEM_FOUND: {
        // Yo'qotish ishini yuritadiganlar ham bilishi kerak — ular ochiq
        // ishni kuzatadi; faqat operator/rahbarga yuborilsa kassir
        // `LOSS_RESOLVE` bilan ishni «topildi» deb ko'rmasdan qolardi.
        const resolvers = await this.recipients.lossResolvers(companyId);
        const staff = this.mergeRecipients(
          await this.recipients.operatorsAndAdmins(companyId),
          resolvers,
        );
        this.addWatchers(result, staff, {
          category: NotificationCategory.SYSTEM,
          type: event.activityType,
          title: `Yo'qolgan buyum topildi — № ${n}`,
          body: facts(
            event.shortId ? `Buyum: ${event.shortId}` : null,
            customerLine,
            `Topdi: ${who}`,
          ),
          data: data('item_found', { shortId: event.shortId ?? '' }),
        }, resolvers);
        break;
      }

      // Mijoz botda baho qo'ydi. Faqat PAST baho xabar bo'ladi — yaxshi
      // baho uchun har safar xabar rahbarni shovqinga ko'mardi (u buyurtma
      // tarixida ko'rinadi). Rahbar QARORI kerak: kuzatuvchi darajasi yo'q.
      case OrderActivityType.CUSTOMER_RATED: {
        const rating = this.metaNum(event, 'rating');
        if (rating == null || rating > LOW_RATING_MAX) break;
        const comment = this.metaStr(event, 'comment');
        const reasonCode = this.metaStr(event, 'reason');
        const reason = isRatingReason(reasonCode) ? reasonCode : null;
        // Buyurtmani ochgan operator ham bilsin (egasi, 2026-12-27): mijoz bilan
        // gaplashgan odam past bahoni faqat rahbardan eshitardi.
        const opener = await this.recipients.openerOf(order);
        if (opener) {
          this.addAll(result, [opener], {
            category: NotificationCategory.SYSTEM,
            type: 'own_order_rating_low',
            title: `№ ${n} buyurtmangiz past baho oldi`,
            body: facts(
              `Baho: ${rating}/5`,
              reason ? `Sabab: ${RATING_REASON_UZ[reason]}` : null,
              customerLine,
              comment ? `Izoh: ${comment}` : null,
            ),
            data: data('own_order_rating_low', {
              url: `/follow-ups/complaints?order=${order.id}`,
              rating,
              ...(reason ? { ratingReason: reason } : {}),
              ...(comment ? { comment } : {}),
            }),
          });
        }
        const staff = await this.recipients.byRoles(companyId, [
          UserRole.COMPANY_ADMIN,
          UserRole.MANAGER,
        ]);
        this.addAll(result, staff, {
          category: NotificationCategory.SYSTEM,
          type: 'customer_rating_low',
          title: `Mijoz past baho qo'ydi — № ${n}`,
          body: facts(
            `Baho: ${rating}/5`,
            reason ? `Sabab: ${RATING_REASON_UZ[reason]}` : null,
            customerLine,
            order.customer?.phoneNumber ? `Tel: ${order.customer.phoneNumber}` : null,
            comment ? `Izoh: ${comment}` : null,
          ),
          data: data('customer_rating_low', {
            // Bosilsa — shu buyurtmaning sifat shikoyati.
            url: `/follow-ups/complaints?order=${order.id}`,
            rating,
            ...(reason ? { ratingReason: reason } : {}),
            ...(comment ? { comment } : {}),
            ...(order.customer?.phoneNumber
              ? { phone: order.customer.phoneNumber }
              : {}),
          }),
        });
        break;
      }

      case OrderActivityType.LOSS_CASE_RESOLVED: {
        // Natija — rahbarga: yo'qotish qanday yopilgani (tovon to'landimi,
        // zararga yozildimi) moliyaviy qaror va u nazoratda qolishi kerak.
        const staff = this.mergeRecipients(
          await this.recipients.admins(companyId),
          await this.recipients.lossResolvers(companyId),
        );
        // Natija KODI yuboriladi, tayyor matn emas — nom foydalanuvchi
        // tilida frontendda qo'yiladi.
        const outcome = this.metaStr(event, 'outcome');
        const caseId = this.metaId(event, 'lossCaseId');
        // Bosilsa — buyurtma emas, ishning O'ZI ochiladi.
        const lossUrl = caseId ? { url: `/losses/${caseId}` } : {};
        this.addAll(result, staff, {
          category: NotificationCategory.SYSTEM,
          type: event.activityType,
          title: `Topilmagan buyum ishi yopildi — № ${n}`,
          body: facts(
            event.shortId ? `Buyum: ${event.shortId}` : null,
            customerLine,
            `Yopdi: ${who}`,
          ),
          data: data('loss_case_resolved', {
            ...lossUrl,
            shortId: event.shortId ?? '',
            ...(outcome ? { outcome } : {}),
          }),
        });
        break;
      }

      case OrderActivityType.LOSS_CASE_REOPENED: {
        const staff = this.mergeRecipients(
          await this.recipients.admins(companyId),
          await this.recipients.lossResolvers(companyId),
        );
        const reason = this.metaStr(event, 'reason');
        const caseId = this.metaId(event, 'lossCaseId');
        const lossUrl = caseId ? { url: `/losses/${caseId}` } : {};
        this.addAll(result, staff, {
          category: NotificationCategory.SYSTEM,
          type: event.activityType,
          title: `Topilmagan buyum ishi qayta ochildi — № ${n}`,
          body: facts(
            event.shortId ? `Buyum: ${event.shortId}` : null,
            customerLine,
            reason ? `Sabab: ${reason}` : null,
            `Ochdi: ${who}`,
          ),
          data: data('loss_case_reopened', {
            ...lossUrl,
            shortId: event.shortId ?? '',
            ...(reason ? { note: reason } : {}),
          }),
        });
        break;
      }

      case OrderActivityType.ORDER_ITEM_CANCELLED: {
        const staff = await this.recipients.operatorsAndAdmins(companyId);
        this.addWatchers(result, staff, {
          category: NotificationCategory.ORDER,
          type: event.activityType,
          title: `${who} buyumni chiqardi — № ${n}`,
          body: facts(
            event.shortId ? `Buyum: ${event.shortId}` : null,
            customerLine,
          ),
          data: data('item_cancelled', { shortId: event.shortId ?? '' }),
        });
        break;
      }

      case OrderActivityType.STORAGE_REQUESTED: {
        const receivers = await this.recipients.warehouseReceivers(companyId);
        this.addAll(result, receivers, {
          category: NotificationCategory.WAREHOUSE,
          type: event.activityType,
          title: `Omborga joylashtirish kerak — № ${n}`,
          body: `So'ragan: ${who}`,
          data: data('storage_requested'),
        });
        break;
      }

      case OrderActivityType.STORAGE_CONFIRMED: {
        const staff = await this.recipients.operatorsAndAdmins(companyId);
        const location =
          this.metaStr(event, 'warehouseLocation') ??
          order.warehouseLocation?.trim() ??
          null;
        this.addWatchers(result, staff, {
          category: NotificationCategory.WAREHOUSE,
          type: event.activityType,
          title: `${who} buyurtmani omborga joyladi — № ${n}`,
          body: location ? `Joy: ${location}` : null,
          data: data('storage_confirmed', { location: location ?? '' }),
        });
        break;
      }

      // Shoshilinch — turdan mustaqil bayroq: navbatning eng tepasiga chiqadi.
      case OrderActivityType.ORDER_MARKED_URGENT: {
        const reason = this.metaStr(event, 'note');
        const { doers, watchers } = await this.splitUrgencyAudience(
          companyId,
          order,
          event,
        );
        const title = `Shoshilinch buyurtma — № ${n}`;
        const common = [
          `Belgilagan: ${who}`,
          reason?.trim() ? `Sabab: ${reason.trim()}` : null,
        ];
        const extra = { reason: reason?.trim() ?? '' };

        this.addAll(result, doers, {
          category: NotificationCategory.TASK,
          type: event.activityType,
          title,
          body: facts(...common, 'Birinchi navbatda tugating.'),
          data: data('order_marked_urgent', extra),
        });
        // Operator/rahbar ishni o'zi bajarmaydi — unga buyruq emas, xabar.
        this.addWatchers(result, watchers, {
          category: NotificationCategory.TASK,
          type: event.activityType,
          title,
          body: facts(...common),
          data: data('order_marked_urgent_watch', extra),
        });
        break;
      }

      // Bayroq olib tashlandi — buyruq yo'q, shuning uchun matn hammaga bir xil.
      case OrderActivityType.ORDER_URGENT_CLEARED: {
        const reason = this.metaStr(event, 'note');
        const { doers, watchers } = await this.splitUrgencyAudience(
          companyId,
          order,
          event,
        );
        this.addWatchers(result, [...doers, ...watchers], {
          category: NotificationCategory.TASK,
          type: event.activityType,
          title: `Shoshilinchlik olib tashlandi — № ${n}`,
          body: facts(
            `Olib tashlagan: ${who}`,
            reason?.trim() ? `Sabab: ${reason.trim()}` : null,
          ),
          data: data('order_urgent_cleared', {
            reason: reason?.trim() ?? '',
          }),
        }, doers);
        break;
      }

      // Tur o'zgardi = mijozga berilgan MUDDAT o'zgardi.
      case OrderActivityType.ORDER_TYPE_CHANGED: {
        const toType = this.metaChangeTo(event, 'orderType');
        // «Yangi muddat» faqat muddat HAQIQATAN siljigan bo'lsa: tayyor yoki
        // qo'lda kelishilgan buyurtmada tur o'zgarsa muddat o'zgarmaydi va
        // eski sana «yangi» bo'lib ko'rinardi.
        const promisedAt = this.metaChangeTo(event, 'promisedAt');
        const deadline = promisedAt
          ? businessDateTimeLabel(new Date(promisedAt))
          : null;
        const { doers, watchers } = await this.splitUrgencyAudience(
          companyId,
          order,
          event,
        );
        const toExpress = toType === OrderType.EXPRESS;
        const title = toExpress
          ? `⚡ Buyurtma tezkor qilindi — № ${n}`
          : `Buyurtma standartga o'tkazildi — № ${n}`;
        const common = [
          `O'zgartirgan: ${who}`,
          deadline ? `Yangi muddat: ${deadline}` : null,
        ];
        const extra = promisedAt ? { scheduledAt: promisedAt } : {};

        if (!toExpress) {
          // Muddat uzaydi — buyruq yo'q, hammaga bir xil xabar.
          this.addWatchers(result, [...doers, ...watchers], {
            category: NotificationCategory.TASK,
            type: event.activityType,
            title,
            body: facts(...common),
            data: data('order_type_changed_standard', extra),
          }, doers);
          break;
        }

        this.addAll(result, doers, {
          category: NotificationCategory.TASK,
          type: event.activityType,
          title,
          body: facts(...common, 'Birinchi navbatda qiling.'),
          data: data('order_type_changed_express', extra),
        });
        this.addWatchers(result, watchers, {
          category: NotificationCategory.TASK,
          type: event.activityType,
          title,
          body: facts(...common),
          data: data('order_type_changed_express_watch', extra),
        });
        break;
      }

      // Faqat MUDDAT SILJIGANDA (tur o'zgardi va h.k.). Birinchi marta
      // buyum olinganda `promised_at` null → sana — bu kutilgan avtomatik
      // hisob, alohida xabar odamni «nima bo'ldi?» deb chalkashtiradi.
      // Buyurtma bekor qilindi. Ilgari bu hodisa yo'naltirilmasdi: mijoz
      // bilmasdi, unga yo'lga chiqqan haydovchi esa bekorga borardi.
      case OrderActivityType.ORDER_CANCELLED: {
        const from = this.metaStr(event, 'fromStatus');
        for (const id of this.fieldOnTheWay(order, from, event)) {
          this.add(result, id, {
            category: NotificationCategory.TASK,
            type: event.activityType,
            title: `Buyurtma bekor qilindi — № ${n}`,
            body: facts(customerLine, 'Borish shart emas.', `Bekor qilgan: ${who}`),
            data: data('order_cancelled_field'),
          });
        }
        // Xato kiritilgan buyurtma — mijoz u haqda bilmagan bo'lishi mumkin.
        if (this.metaStr(event, 'category') === CancelReasonCategory.ENTRY_ERROR) break;
        await this.notifyCustomer(
          result,
          order,
          {
            uz: `№ ${n} buyurtmangiz bekor qilindi`,
            ru: `Заказ № ${n} отменён`,
          },
          'customer_status',
          {
            kind: 'cancelled',
            sms: {
              template: 'cancelled',
              text: (company) => smsCancelled({ company, orderNumber: n }),
            },
            note: {
              uz: 'Savol bo‘lsa, biz bilan bog‘laning. Yangi buyurtmani «Buyurtma berish» orqali qoldirishingiz mumkin.',
              ru: 'Если есть вопросы — свяжитесь с нами. Новый заказ можно оформить через «Оформить заказ».',
            },
          },
        );
        break;
      }

      // Olib kelish / yetkazish «mijozning o'zi» ga o'tdi — tayinlangan
      // haydovchi olib tashlanadi. Ilgari bu jim bo'lardi va haydovchi
      // bekorga borishi mumkin edi.
      case OrderActivityType.LOGISTICS_MODE_CHANGED: {
        const legs: [string, NotificationMessageKey, string][] = [];
        const pickupDrv = this.metaId(event, 'previousDriverId');
        const deliveryDrv = this.metaId(event, 'previousDeliveryDriverId');
        if (pickupDrv) legs.push([pickupDrv, 'pickup_to_customer', `Olib kelish sizdan olindi — № ${n}`]);
        if (deliveryDrv) legs.push([deliveryDrv, 'delivery_to_customer', `Yetkazish sizdan olindi — № ${n}`]);
        for (const [id, msg, title] of legs) {
          if (id === event.performedById) continue;
          this.add(result, id, {
            category: NotificationCategory.TASK,
            type: event.activityType,
            title,
            body: facts(
              msg === 'pickup_to_customer'
                ? 'Mijoz buyurtmani o‘zi olib keladi.'
                : 'Mijoz buyurtmani o‘zi olib ketadi.',
              customerLine,
              `O'zgartirgan: ${who}`,
            ),
            data: data(msg),
          });
        }
        break;
      }

      // Pul qaytarildi — mijozga summa (kassir qaytargan).
      case OrderActivityType.PAYMENT_REFUNDED: {
        const amount = this.metaNum(event, 'amount');
        if (!amount || amount <= 0) break;
        const cashbackBack = this.metaNum(event, 'cashbackBack') ?? 0;
        await this.notifyCustomer(
          result,
          order,
          {
            uz: `№ ${n}: to‘lov qaytarildi`,
            ru: `№ ${n}: возврат оплаты`,
          },
          'customer_status',
          {
            kind: 'refund',
            sms: {
              template: 'refund',
              text: (company) => smsRefund({ company, orderNumber: n, amount }),
            },
            facts: this.customerFacts(() => [
              [L('Qaytarildi', 'Возвращено'), formatSomL(amount)],
              ...(cashbackBack > 0
                ? [
                    [
                      L('Keshbek bekor qilindi', 'Кешбэк отменён'),
                      `−${formatSomL(cashbackBack)}`,
                    ] as [string, string],
                  ]
                : []),
            ]),
          },
        );
        break;
      }

      case OrderActivityType.PROMISE_RECALCULATED: {
        const previous = this.metaChangeFrom(event, 'promisedAt');
        if (!previous) break;
        const promisedAt =
          this.metaStr(event, 'promisedAt') ||
          this.metaChangeTo(event, 'promisedAt');
        if (!promisedAt) break;
        const deadline = businessDateTimeLabel(new Date(promisedAt));
        const watchers = (
          await this.recipients.operatorsAndAdmins(companyId)
        ).filter((id) => id !== event.performedById);
        this.addWatchers(result, watchers, {
          category: NotificationCategory.ORDER,
          type: event.activityType,
          title: `Tayyor bo'lish muddati o'zgardi — № ${n}`,
          body: facts(customerLine, `Yangi muddat: ${deadline}`),
          data: data('promise_recalculated', { scheduledAt: promisedAt }),
        });
        break;
      }

      default:
        // Qolgan hodisalar uchun bildirishnoma yaratilmaydi (shovqinni kamaytirish uchun).
        break;
    }

    return result;
  }

  /**
   * Vazifa avvalgi xodimdan olinganda unga xabar beradi.
   *
   * Uchala tayinlash hodisasi (olib kelish, joyida yuvish, yetkazish) bir xil
   * shaklda: metadatada avvalgi va yangi mas'ul bor. Yangi mas'ul yo'q bo'lsa
   * buyurtma ochiq ro'yxatga qaytgan — bu ham xabar qilinadi.
   */
  private async notifyReleased(
    result: RoutingResult,
    input: {
      event: OrderActivityEvent;
      order: Order;
      prevKey: string;
      nextKey: string;
      nextNameKey: string;
      nextId: string | null;
      msg: NotificationMessageKey;
      title: string;
      /** «Endi X olib keladi / yuvadi / yetkazadi» — bosqichga mos fe'l. */
      verb: string;
      who: string;
      data: (
        msg: NotificationMessageKey,
        extra?: Record<string, unknown>,
      ) => Record<string, unknown>;
    },
  ): Promise<void> {
    const { event, order, data } = input;
    const prevId = this.metaId(event, input.prevKey);
    if (!prevId) return;
    const nextId = this.metaId(event, input.nextKey) ?? input.nextId;
    if (prevId === nextId) return;

    const assignee = await this.labelFor(
      order.companyId,
      nextId,
      this.metaStr(event, input.nextNameKey),
    );
    this.add(result, prevId, {
      category: NotificationCategory.TASK,
      type: event.activityType,
      title: input.title,
      body: [
        assignee ? `Endi ${assignee} ${input.verb}.` : null,
        `O'zgartirgan: ${input.who}`,
      ]
        .filter((part): part is string => !!part)
        .join(' · '),
      data: data(input.msg, assignee ? { assignee } : {}),
    });
  }

  /**
   * Xodim o'zi egallagan vazifadan voz kechdi -> operator va rahbarga.
   *
   * Xodimning o'ziga xabar ketmaydi (o'z amali), lekin buyurtma yana egasiz
   * qolgani boshqaruv uchun muhim — aks holda uni hech kim kutmaydi.
   */
  private async notifySelfReleased(
    result: RoutingResult,
    order: Order,
    who: string,
    data: (
      msg: NotificationMessageKey,
      extra?: Record<string, unknown>,
    ) => Record<string, unknown>,
    msg: NotificationMessageKey,
    title: string,
    event?: OrderActivityEvent,
  ): Promise<void> {
    const staff = await this.recipients.operatorsAndAdmins(order.companyId);
    // Haydovchi qaytarish SABABI (`DRIVER_RETURN_REASONS`) — dispetcher
    // keyingi qadamni shundan biladi («mijoz boshqa vaqt aytdi» → vaqtni o'zgartirish).
    const reason = event ? this.metaStr(event, 'returnReason') : null;
    const note = event ? this.metaStr(event, 'returnNote') : null;
    this.addWatchers(result, staff, {
      category: NotificationCategory.TASK,
      type:
        msg === 'delivery_released'
          ? OrderActivityType.DELIVERY_DRIVER_ASSIGNED
          : OrderActivityType.PICKUP_DRIVER_ASSIGNED,
      title,
      body: [
        "Buyurtma yana ochiq ro'yxatga qaytdi.",
        reason ? `Sabab: ${DRIVER_RETURN_REASON_UZ[reason] ?? reason}` : null,
        note ? `Izoh: ${note}` : null,
      ]
        .filter(Boolean)
        .join(' · '),
      data: data(msg, {
        ...(reason ? { returnReason: reason } : {}),
        ...(note ? { returnNote: note } : {}),
      }),
    });
  }

  /**
   * Haydovchi mijozni topa olmadi — rejadan chiqqan ish, ya'ni MUAMMO. Ilgari
   * «voz kechdi» degan oddiy xabar bilan bir turda ketardi: rahbar va
   * menejerda oddiy jarayon xabarlari o'chiq, operatorsiz korxonada esa buni
   * hech kim bilmasdi (2026-12-27).
   */
  private async notifyVisitFailed(
    result: RoutingResult,
    order: Order,
    event: OrderActivityEvent,
  ): Promise<void> {
    const actor = event.performedById
      ? await this.recipients.actorById(order.companyId, event.performedById)
      : null;
    // Avval ofisga: rahbarga faqat hal bo'lmasa chiqadi (`logistics-escalation.ts`).
    this.addWatchers(
      result,
      await this.recipients.logisticsOffice(order.companyId),
      buildVisitFailedNotification({
        orderId: order.id,
        orderNumber: order.orderNumber,
        customerName: order.customer?.fullName ?? null,
        driverName: actor?.name ?? null,
        reason: this.metaStr(event, 'returnReason'),
        note: this.metaStr(event, 'returnNote'),
      }),
    );
  }

  /**
   * Yetkazish navbatga tushdi (haydovchisiz rejalashtirildi yoki haydovchi
   * qaytardi) — BUGUN ishdagi haydovchilarga. Ilgari bu navbat jim edi:
   * olib kelishda xabar ketardi, yetkazishda esa kimdir navbatni o'zi
   * ochib ko'rishi kerak edi.
   */
  private async notifyDeliveryPool(
    result: RoutingResult,
    order: Order,
    data: (
      msg: NotificationMessageKey,
      extra?: Record<string, unknown>,
    ) => Record<string, unknown>,
    whenStr: string | null,
  ): Promise<void> {
    if (order.deliveryMode !== OrderLogisticsMode.DRIVER) return;
    if (order.status !== OrderLifecycleStatus.READY_FOR_DELIVERY) return;
    const drivers = await poolNotifyDriverIds(
      this.activityRepo.manager,
      order.companyId,
      await this.recipients.byRole(order.companyId, UserRole.DRIVER),
    );
    const customer = order.customer?.fullName?.trim() || null;
    this.addAll(result, drivers, {
      category: NotificationCategory.TASK,
      type: 'delivery_pool_open',
      title: `Yetkazish navbatida yangi buyurtma — № ${order.orderNumber}`,
      body: [
        customer ? `Mijoz: ${customer}` : null,
        whenStr ? `Vaqt: ${whenStr}` : null,
        "O'zingizga oling.",
      ]
        .filter(Boolean)
        .join(' · '),
      data: data('delivery_pool_open', {
        scheduledAt: order.deliveryScheduledAt?.toISOString() ?? null,
        ...windowWire(orderWindow(order, 'delivery')),
      }),
    });
  }

  /** Xodimning «Lavozim Ism» yozuvi; topilmasa metadatadagi ism. */
  private async labelFor(
    companyId: string,
    userId: string | null,
    fallbackName: string | null,
  ): Promise<string | null> {
    if (!userId) return fallbackName;
    const found = await this.recipients.actorById(companyId, userId);
    if (!found.name && !found.role) return fallbackName;
    return actorLabelUz(found.role, found.name ?? fallbackName);
  }

  /** Joyida yuvish tayinlandi — legacy va yangi hodisada bir xil matn (DRY). */
  private addOnSiteAssigned(
    result: RoutingResult,
    order: Order,
    data: (
      msg: NotificationMessageKey,
      extra?: Record<string, unknown>,
    ) => Record<string, unknown>,
    who: string,
    customerLine: string | null,
  ) {
    // Tezlik darajasi (`speedTier`) bu yerda chaqirilmaydi — joyida
    // yuvishda tur ham, shoshilinch ham yo'q. Qachon borish kerakligini
    // tashrif vaqti aytadi.
    const parts = [customerLine, `Tayinlagan: ${who}`].filter(
      (p): p is string => !!p,
    );
    this.add(result, order.onSiteWasherId!, {
      category: NotificationCategory.TASK,
      type: OrderActivityType.ON_SITE_WASHER_ASSIGNED,
      title: `Sizga joyida yuvish tayinlandi — № ${order.orderNumber}`,
      body: parts.join(' · '),
      data: data('onsite_assigned'),
    });
  }

  /**
   * Hodisani bajargan xodim: lavozim + ism. `performedById` bo'lmasa
   * (tizim/scheduler hodisasi) hodisadagi rol, u ham bo'lmasa «Xodim».
   */
  private async resolveActor(
    event: OrderActivityEvent,
  ): Promise<NotificationActor> {
    if (!event.performedById) {
      const role = event.performedByRole ?? null;
      return { role, name: null, label: actorLabelUz(role, null) };
    }
    const found = await this.recipients.actorById(
      event.companyId,
      event.performedById,
    );
    const role = found.role ?? event.performedByRole ?? null;
    return {
      role,
      name: found.name,
      label: actorLabelUz(role, found.name),
      phone: found.phone ?? null,
    };
  }

  // ---- Yordamchilar ----

  private add(
    result: RoutingResult,
    recipientId: string,
    base: Omit<RoutedNotification, 'recipientId'>,
  ) {
    result.inApp.push({ recipientId, ...base });
  }

  /**
   * Ikki ro'yxatni birlashtiradi, takrorini tashlaydi.
   *
   * Bir odam ikkala rolda ham bo'lishi mumkin (rahbar + yo'qotishni hal
   * qiluvchi), o'shanda `addAll` unga bir xil xabarni IKKI marta yozardi.
   */
  private mergeRecipients(...lists: string[][]): string[] {
    return [...new Set(lists.flat())];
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

  /**
   * KUZATUVCHI nusxasi — rahbar/menejer/operator «xabardor bo'lsin».
   * Shaxsiy sozlama faqat shunga ta'sir qiladi (`notification-levels.ts`).
   * `doers` — ro'yxatda turgan, lekin ishni O'ZI bajaradigan odamlar
   * (masalan yo'qotishni hal qiluvchi): ularning nusxasi o'chirilmaydi.
   */
  private addWatchers(
    result: RoutingResult,
    recipientIds: string[],
    base: Omit<RoutedNotification, 'recipientId'>,
    doers: readonly string[] = [],
  ) {
    const doerSet = new Set(doers);
    for (const recipientId of recipientIds) {
      result.inApp.push({
        recipientId,
        ...base,
        ...(doerSet.has(recipientId) ? {} : { watch: true }),
      });
    }
  }

  /**
   * Mijozga xabar. Telegram'da mijoz tanlagan tilda (`TelegramChannel`
   * `meta.textRu` dan tanlaydi), SMS esa o'zbekcha — u yerda til tanlovi
   * yo'q.
   *
   * Shakl — mijoz boti qoidasi bilan bir xil: sarlavhada bitta emoji,
   * faktlar («To'lanadi: 120 000 so'm») KARTADA (`card` + `fact`), izoh
   * esa karta ostida oddiy matn. Faktlar ikki tilda alohida yig'iladi
   * (`customerFacts`), chunki sana va valyuta ham tilga bog'liq.
   */
  private async notifyCustomer(
    result: RoutingResult,
    order: Order,
    message: string | { uz: string; ru: string },
    topic: string,
    extra?: {
      facts?: CustomerFacts;
      /** Karta ostidagi izoh — Telegram'da ham, SMS'da ham. */
      note?: { uz: string; ru: string };
      /** Faqat Telegram matni ostidagi qator (masalan «Baholang»). */
      telegramFooter?: { uz: string; ru: string };
      replyMarkup?: Record<string, unknown>;
      /** Ruscha tanlagan mijozga tugmalar (yozuvli tugmalar tilga bog'liq). */
      replyMarkupRu?: Record<string, unknown>;
      /** Kabinetdagi «Xabarlar» belgisi uchun tur. */
      kind?: CustomerFeedKind;
      /**
       * SMS — faqat QAT'IY shablon (`sms/customer-sms.ts`, Eskiz
       * moderatsiyasi). Berilmasa SMS ketmaydi; Telegramdagi mijozga —
       * faqat korxona tanlagan bo'lsa (`CustomerSmsService.claim`).
       */
      sms?: {
        template: CustomerSmsKind;
        text: (company: string | null) => string;
      };
    },
  ) {
    const customer = order.customer;
    if (!customer) return;
    const text = typeof message === 'string' ? message : message.uz;
    const textRu = typeof message === 'string' ? null : message.ru;

    const companyName = await this.resolveCompanyName(order.companyId);

    // Telegram nusxasi egasida Telegram bo'lmasa ham yasaladi (`to` bo'sh):
    // `NotificationsService.deliver` uni kartani kuzatadigan oila a'zolariga
    // yuboradi, egasiga esa pastda SMS.
    {
      const emoji = notificationEmoji({ topic });
      const card = (locale: 'uz' | 'ru', heading: string) => {
        const facts = extra?.facts?.[locale] ?? [];
        const note = extra?.note?.[locale];
        const footer = extra?.telegramFooter?.[locale];
        return [
          COPY.notify(companyName, heading, null, emoji),
          facts.length > 0
            ? factCard(facts.map(([label, value]) => fact(label, value)))
            : '',
          note ? esc(note) : '',
          footer ?? '',
        ]
          .filter(Boolean)
          .join('\n\n');
      };
      result.outbound.push({
        channel: NotificationChannel.TELEGRAM,
        topic,
        to: customer.telegramChatId ?? '',
        text: card('uz', text),
        meta: {
          orderId: order.id,
          orderNumber: order.orderNumber,
          audience: 'customer',
          ...(textRu ? { textRu: card('ru', textRu) } : {}),
          ...(extra?.replyMarkup ? { replyMarkup: extra.replyMarkup } : {}),
          ...(extra?.replyMarkupRu ? { replyMarkupRu: extra.replyMarkupRu } : {}),
          // Kabinetdagi «Xabarlar» nusxasi — Telegram qabul qilgach yoziladi.
          feed: {
            customerId: customer.id,
            orderId: order.id,
            orderNumber: order.orderNumber,
            kind: extra?.kind ?? 'other',
            title: { uz: text, ru: textRu ?? text },
            facts: extra?.facts
              ? {
                  uz: extra.facts.uz.map(([l, v]) => [l, v] as [string, string]),
                  ru: extra.facts.ru.map(([l, v]) => [l, v] as [string, string]),
                }
              : null,
            note: extra?.note ?? null,
          } satisfies CustomerFeedDraft,
        },
      });
    }

    // SMS har doim navbatga qo'yiladi: Telegramdagi mijozga ketadimi —
    // korxona sozlamasi, qaror BITTA joyda (`CustomerSmsService.claim`).
    const phone = customer.phoneNumber;
    if (!phone || !extra?.sms) return;
    result.outbound.push({
      channel: NotificationChannel.SMS,
      topic,
      to: phone,
      text: extra.sms.text(await this.resolveSmsName(order.companyId)),
      meta: {
        orderId: order.id,
        orderNumber: order.orderNumber,
        smsKind: extra.sms.template,
        hasTelegram: Boolean(customer.telegramChatId),
      },
    });
  }

  /**
   * Xodim mijozdan olgan avans — mijozning o'ziga, summasi bilan (egasi,
   * 2027-01-02): kam yozilgan pulni faqat bergan odam ko'ra oladi. Keyin
   * summa o'zgarsa yoki avans bekor qilinsa ham aytiladi, aks holda avval
   * to'g'ri yozib, xabar ketgach kamaytirish mumkin edi.
   */
  private async notifyCustomerAdvance(
    result: RoutingResult,
    order: Order,
    event: OrderActivityEvent,
    actor: NotificationActor,
  ): Promise<void> {
    const n = order.orderNumber;
    const amount = this.metaNum(event, 'amount');
    if (!amount || amount <= 0) return;
    const wrongSum = {
      uz: 'Summa siz bergan puldan farq qilsa, bizga ayting.',
      ru: 'Если сумма отличается от той, что вы дали, сообщите нам.',
    };
    const paidSms = {
      template: 'paid' as const,
      text: (company: string | null) =>
        smsPaid({ company, orderNumber: n, amount, paidFor: 'advance' }),
    };

    if (event.metadata?.cancelled === true) {
      await this.notifyCustomer(
        result,
        order,
        {
          uz: `№ ${n}: oldindan to‘lov bekor qilindi`,
          ru: `№ ${n}: предоплата отменена`,
        },
        'customer_status',
        {
          kind: 'refund',
          sms: {
            template: 'refund',
            text: (company) => smsRefund({ company, orderNumber: n, amount }),
          },
          facts: this.customerFacts(() => [
            [L('Summa', 'Сумма'), formatSomL(amount)],
          ]),
          note: {
            uz: 'Pulingiz qaytarilmagan bo‘lsa, bizga ayting.',
            ru: 'Если деньги вам не вернули, сообщите нам.',
          },
        },
      );
      return;
    }

    if (event.metadata?.edited === true) {
      const old = this.metaNum(event, 'oldAmount');
      // Faqat usul o'zgargan — mijoz uchun yangilik emas.
      if (old == null || Math.abs(old - amount) < 0.01) return;
      await this.notifyCustomer(
        result,
        order,
        {
          uz: `№ ${n}: oldindan to‘lov summasi o‘zgartirildi`,
          ru: `№ ${n}: сумма предоплаты изменена`,
        },
        'customer_status',
        {
          kind: 'paid',
          sms: paidSms,
          facts: this.customerFacts(() => [
            [L('Yangi summa', 'Новая сумма'), formatSomL(amount)],
            [L('Avvalgi summa', 'Прежняя сумма'), formatSomL(old)],
          ]),
          note: wrongSum,
        },
      );
      return;
    }

    const tender = this.tenderLines(event);
    const methodL = (method: string | null | undefined) =>
      (method as PaymentMethod) === PaymentMethod.CASH
        ? L('Naqd', 'Наличные')
        : 'Click';
    const name = actor.name?.trim();
    await this.notifyCustomer(
      result,
      order,
      {
        uz: `№ ${n}: oldindan to‘lov qabul qilindi`,
        ru: `№ ${n}: предоплата получена`,
      },
      'customer_status',
      {
        kind: 'paid',
        sms: paidSms,
        facts: this.customerFacts(() => [
          [L('To‘landi', 'Оплачено'), formatSomL(amount)],
          ...(tender.length > 1
            ? tender.map(
                (t) =>
                  [methodL(t.method), formatSomL(t.amount)] as [string, string],
              )
            : [
                [
                  L('Usul', 'Способ'),
                  methodL(
                    tender[0]?.method ?? this.metaStr(event, 'paymentMethod'),
                  ),
                ] as [string, string],
              ]),
          name
            ? [
                (actor.role as UserRole) === UserRole.DRIVER
                  ? L('Haydovchi', 'Водитель')
                  : L('Qabul qildi', 'Принял(а)'),
                name,
              ]
            : null,
        ]),
        note: wrongSum,
      },
    );
  }

  /**
   * Mijoz xabaridagi faktlar ikki tilda. `build` ikki marta chaqiriladi —
   * har tilning ichida, shuning uchun `L(...)`, `formatSomL` va
   * `formatBusinessDate` o'sha tilda yozadi. Bo'sh (`null`) fakt tashlanadi.
   */
  private customerFacts(
    build: () => (readonly [string, string] | null | false)[],
  ): CustomerFacts {
    const pick = () =>
      build().filter((f): f is readonly [string, string] => !!f);
    return {
      uz: withBotLocale('uz', pick),
      ru: withBotLocale('ru', pick),
    };
  }

  /**
   * Mijoz hali to'lashi kerak bo'lgan summa (avans va kechish ayirilgan).
   * Handler buyurtmani commitdan KEYIN o'qiydi, ya'ni qator yangi.
   */
  private amountDue(order: Order): number {
    return Math.max(
      0,
      (Number(order.totalAmount) || 0) -
        (Number(order.paidAmount) || 0) -
        (Number(order.waivedAmount) || 0),
    );
  }

  /**
   * «Haydovchi: Bekzod» + «Telefon: …» — yo'lga chiqqan xodim. Raqam
   * mijozga ATAYLAB beriladi (rahbar qarori): manzilni topolmagan
   * haydovchi va darvoza oldidagi mijoz bir-biriga to'g'ridan-to'g'ri
   * qo'ng'iroq qila olsin, sex orqali emas.
   */
  private comingFacts(
    actor: NotificationActor,
    onSite: boolean,
  ): (readonly [string, string] | null)[] {
    const name = actor.name?.trim();
    if (!name) return [];
    const phone = actor.phone?.trim();
    return [
      [onSite ? L('Yuvuvchi', 'Мойщик') : L('Haydovchi', 'Водитель'), name],
      phone ? [L('Telefon', 'Телефон'), phone] : null,
    ];
  }

  /** «To'lanadi: …» fakti — to'lanadigan narsa bo'lsa. */
  /**
   * Vaqt xabarining SMS'i — vaqt matni o'zbekcha (SMS bitta tilda), GSM ga
   * keltiriladi. Vaqt bo'lmasa SMS yo'q (vaqtsiz «belgilandi» ma'nosiz).
   */
  private scheduleSms(
    order: Order,
    n: number | string,
    what: 'pickup' | 'on_site' | 'delivery',
    changed: boolean,
  ) {
    const when = withBotLocale('uz', () =>
      what === 'on_site'
        ? formatBusinessDate(order.onSiteScheduledAt)
        : formatOrderWindow(order, what),
    );
    if (!when) return undefined;
    return {
      template: 'schedule' as const,
      text: (company: string | null) =>
        smsSchedule({ company, orderNumber: n, what, changed, when: smsPlain(when) }),
    };
  }

  private dueFact(order: Order): readonly [string, string] | null {
    const due = this.amountDue(order);
    return due > 0 ? [L('To‘lanadi', 'К оплате'), formatSomL(due)] : null;
  }

  /** «Taxminiy yetib kelish: 3,9 km · 7 daqiqa» — joyi va GPS bo‘lsa. */
  private etaFact(leg: RouteLeg | null): readonly [string, string] | null {
    if (!leg) return null;
    // `customerFacts` har til uchun alohida chaqiriladi — getBotLocale joriy til.
    return customerEtaFactPair(leg, getBotLocale());
  }

  private async etaLeg(
    order: Order,
    driverId: string | null | undefined,
  ): Promise<RouteLeg | null> {
    if (!this.customerEta) return null;
    return this.customerEta.forOrder(order, driverId);
  }

  private async ratingEnabled(companyId: string): Promise<boolean> {
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
      select: ['id', 'customerBotSettings'],
    });
    return sanitizeCustomerBotSettings(company?.customerBotSettings).rating;
  }

  /** SMS'dagi nom — qisqa nom bo'lsa o'sha (`smsSenderName`); keshsiz, kam chaqiriladi. */
  private async resolveSmsName(companyId: string): Promise<string | null> {
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
      select: ['id', 'name', 'smsName'],
    });
    return smsSenderName(company);
  }

  /**
   * Yakunlangan buyurtmaga tushadigan keshbek — `BonusSweepService` bilan
   * BIR formula: haqiqatan to'langan puldan foiz, pastga yaxlitlab (qarz
   * qismi to'langanda sweep farqini qo'shadi). Dastur
   * o'chiq yoki foiz 0 — 0.
   */
  private async cashbackPreview(
    companyId: string,
    paidPart: number,
  ): Promise<number> {
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
      select: ['id', 'bonusProgram'],
    });
    const p = normalizeBonusProgram(company?.bonusProgram);
    if (!p.enabled || p.cashbackPercent <= 0 || !p.enabledAt) return 0;
    return Math.floor((Math.max(paidPart, 0) * p.cashbackPercent) / 100);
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

  /**
   * Buyurtma ilgari ham TAYYOR bo'lganmi (jurnalda shu hodisadan boshqa
   * `→ packaged` o'tishi bor). Navbat qayta ursa ham joriy hodisa
   * sanalmaydi — `activityLogId` chiqarib tashlanadi.
   */
  private async wasReadyBefore(event: OrderActivityEvent): Promise<boolean> {
    const count = await this.activityRepo.count({
      where: {
        companyId: event.companyId,
        orderId: event.orderId,
        activityType: OrderActivityType.ORDER_STATUS_CHANGED,
        toStatus: OrderLifecycleStatus.PACKAGED,
        ...(event.activityLogId ? { id: Not(event.activityLogId) } : {}),
      },
    });
    return count > 0;
  }

  /**
   * Buyurtma hozirgina TAYYOR bo'ldimi: holat sex bosqichidan `packaged`
   * ga o'tdi. Keyingi bosqichdan qaytish (yetkazishdan qaytgan buyum qayta
   * qadoqlanganda emas, `pending_intake` → `packaged`) sanalmaydi — mijoz
   * «tayyor» xabarini allaqachon olgan, keyingi qadamni operator aytadi.
   */
  private becameReady(event: OrderActivityEvent): boolean {
    return (
      event.toStatus === OrderLifecycleStatus.PACKAGED &&
      !!event.fromStatus &&
      WORKSHOP_STAGES.has(event.fromStatus)
    );
  }

  /**
   * Buyurtma tayyormi — TIRIK buyumlar bo'yicha.
   *
   * Qoida `syncOrderStatus` bilan BIR XIL bo'lishi shart: u ham chiqib
   * ketgan buyumni (bekor qilingan / yo'qolgan) sanamaydi. Ilgari bu yerda
   * `items.every(...)` turardi va bitta bekor qilingan buyum «Buyurtma
   * tayyor» xabarini butunlay o'chirib qo'yardi: buyurtma holati
   * `packaged` bo'lib «Tayyor buyurtmalar» navbatiga tushar, operatorga
   * esa hech qanday xabar bormasdi.
   */
  private allItemsPackaged(order: Order): boolean {
    const live = this.liveItems(order);
    if (live.length === 0) return false;
    return live.every(
      (item) => item.itemStatus === OrderLifecycleStatus.PACKAGED,
    );
  }

  /** Ish hali QO'LIDA bo'lgan maydon xodimi — bekor bo'lsa bormasin. */
  private fieldOnTheWay(
    order: Order,
    from: string | null | undefined,
    event: OrderActivityEvent,
  ): string[] {
    const preIntake =
      from === OrderLifecycleStatus.PENDING ||
      from === OrderLifecycleStatus.IN_TRANSIT;
    const deliveryLeg =
      from === OrderLifecycleStatus.READY_FOR_DELIVERY ||
      from === OrderLifecycleStatus.OUT_FOR_DELIVERY;
    const onSite = order.fulfillmentMode === OrderFulfillmentMode.ON_SITE;
    return [
      ...new Set(
        [
          onSite ? order.onSiteWasherId : preIntake ? order.driverId : null,
          deliveryLeg ? order.deliveryDriverId : null,
        ].filter((id): id is string => !!id && id !== event.performedById),
      ),
    ];
  }

  /** Hisobga kiradigan buyumlar — chiqib ketganlari tashlanadi. */
  private liveItems(order: Order): OrderItem[] {
    return liveOrderItems(order.items);
  }

  private metaId(event: OrderActivityEvent, key: string): string | null {
    const value = event.metadata?.[key];
    return typeof value === 'string' && value ? value : null;
  }

  private metaStr(event: OrderActivityEvent, key: string): string | null {
    const value = event.metadata?.[key];
    return typeof value === 'string' && value ? value : null;
  }

  /**
   * Hodisadagi raqam (`'142500.00'` yoki 142500). Buyurtma qatori tranzaksiya
   * tugamaguncha eskirgan bo'lgani uchun pul/son har doim shu yerdan olinadi.
   */
  private metaNum(event: OrderActivityEvent, key: string): number | null {
    const value = event.metadata?.[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim()) {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) return parsed;
    }
    return null;
  }

  /** `metadata.itemCount` — buyumlar shu tranzaksiyada yaratilgan bo'lishi mumkin. */
  private metaCount(event: OrderActivityEvent): number | null {
    const value = this.metaNum(event, 'itemCount');
    return value != null && value >= 0 ? value : null;
  }

  private metaAmount(event: OrderActivityEvent): string | null {
    const value = event.metadata?.amount;
    if (typeof value === 'number' && Number.isFinite(value)) {
      return String(value);
    }
    if (typeof value === 'string' && value) return value;
    return null;
  }

  /** `metadata.changes.<field>.to` — prioritet o'zgarishi uchun. */
  private metaChangeTo(
    event: OrderActivityEvent,
    field: string,
  ): string | null {
    return this.metaChangeSide(event, field, 'to');
  }

  /** `metadata.changes.<field>.from` — birinchi marta qo'yilganmi, yo'qmi. */
  private metaChangeFrom(
    event: OrderActivityEvent,
    field: string,
  ): string | null {
    return this.metaChangeSide(event, field, 'from');
  }

  private metaChangeSide(
    event: OrderActivityEvent,
    field: string,
    side: 'from' | 'to',
  ): string | null {
    const changes = event.metadata?.changes;
    if (!changes || typeof changes !== 'object') return null;
    const row = (changes as Record<string, unknown>)[field];
    if (!row || typeof row !== 'object') return null;
    const value = (row as Record<string, unknown>)[side];
    if (typeof value === 'string' && value) return value;
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
      return value.toISOString();
    }
    return null;
  }

  /**
   * Shoshilinch/tur o'zgarganda auditoriyani ikkiga bo'ladi:
   * ishni BAJARADIGAN xodimlar (ularga buyruq) va uni KUZATADIGAN
   * operator/rahbar (ularga faqat xabar). Ro'yxatlar kesishmaydi —
   * nazoratchi ayni paytda bajaruvchi bo'lsa, unga faqat bajaruvchi
   * varianti boradi. O'zgartirgan xodimning o'ziga xabar ketmaydi.
   */
  private async splitUrgencyAudience(
    companyId: string,
    order: Order,
    event: OrderActivityEvent,
  ): Promise<{ doers: string[]; watchers: string[] }> {
    const doers = new Set<string>(await this.stageWorkerRecipients(order));
    const watchers = (
      await this.recipients.operatorsAndAdmins(companyId)
    ).filter((id) => !doers.has(id) && id !== event.performedById);
    if (event.performedById) doers.delete(event.performedById);
    return { doers: [...doers], watchers };
  }

  /**
   * Joriy bosqichdagi xodimlar — og'zaki aytish o'rniga.
   * Hali biriktirilmagan ochiq ishda — shu rolning hammasi.
   */
  private async stageWorkerRecipients(order: Order): Promise<string[]> {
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

    // Sexga keldi — qabul qiluvchilar (sozlanadigan amal).
    if (status === OrderLifecycleStatus.PENDING_INTAKE) {
      return this.recipients.intakeReceivers(companyId);
    }

    // Omborga qo'yish / skladda — ombor qabul qiluvchilari.
    if (
      status === OrderLifecycleStatus.PENDING_STORAGE ||
      status === OrderLifecycleStatus.IN_STORAGE
    ) {
      return this.recipients.warehouseReceivers(companyId);
    }

    if (
      status === OrderLifecycleStatus.QUEUED ||
      status === OrderLifecycleStatus.WASHING
    ) {
      for (const item of order.items ?? []) {
        add(item.workerId);
      }
      if (ids.size === 0) {
        for (const id of await this.recipients.forWorkshop(
          companyId,
          'wash',
          (order.items ?? []).map((i) => i.serviceId),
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
        for (const id of await this.recipients.forWorkshop(
          companyId,
          'pack',
          (order.items ?? []).map((i) => i.serviceId),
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

  /**
   * Shoshilinch turdan mustaqil — tezkordan kuchliroq. Matn va kalitlar
   * shu tartibda tanlanadi (🚨 shoshilinch > ⚡ tezkor > oddiy).
   */
  private speedTier(order: Order): 'urgent' | 'express' | 'normal' {
    if (order.isUrgent) return 'urgent';
    if (order.orderType === OrderType.EXPRESS) return 'express';
    return 'normal';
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
}
