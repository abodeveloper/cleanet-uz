import {
  isKabinetChat,
  KABINET_CHAT_PREFIX,
} from '../customer-bot-ai/customer-bot-ai-rules';
import { cardPlaceFromRequest } from '../../common/utils/order-service-address.util';
import { CustomerFeedService } from '../notifications/customer-feed.service';
import { PromotionsService } from '../promotions/promotions.service';
import {
  normalizePromoCode,
  type PromotionRejection,
} from '../promotions/promotion-rules';
import { Company } from '../../entities/company.entity';
import {
  campaignForChat,
  sourceForChannel,
} from '../marketing/marketing-attribution';
import { adoptTelegramName } from './customer-name';
import {
  customerSchedule,
  feasibleWhen,
  type CustomerSchedule,
} from '../../common/settings/customer-schedule';
import { sanitizeCustomerBotSettings } from '../../common/settings/customer-bot';
import { workCalendarOf } from '../../common/settings/work-calendar';
import { resolveAttendanceRules } from '../../common/settings/attendance-rules';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, MoreThan, Repository } from 'typeorm';
import { Order } from '../../entities/order.entity';
import {
  CustomerSource,
  NotificationCategory,
  OrderFulfillmentMode,
  OrderType,
} from '../../common/enums';
import { Customer } from '../../entities/customer.entity';
import {
  CUSTOMER_SUBMITTED_SOURCES,
  CustomerOrderRequest,
  type CustomerCancelReason,
  type OrderRequestService,
  type OrderRequestVia,
  type OrderRequestWhen,
} from '../../entities/customer-order-request.entity';
import {
  CustomerLocationSource,
  CustomerLocationUpdate,
} from '../../entities/customer-location-update.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import type { RoutedNotification } from '../notifications/notification.types';
import { uzPhoneLocalDigits } from './telegram.types';
import { serviceAreaCheck } from '../../common/settings/service-area';
import { loadServiceArea } from '../../common/settings/service-area.query';

export type BotRequestWhen = OrderRequestWhen;

export type BotOrderRequestInput = {
  companyId: string;
  /**
   * Telegram chati. Brauzerdagi Kabinetda (SMS kod) `null` — u holda
   * `customerId` doim bor va chat bo'yicha qidiruvlar o'tkazib yuboriladi
   * (`chat_id IS NULL` boshqa odamning murojaatini topib olardi).
   */
  chatId: string | null;
  /** Bog'langan mijoz. Bo'lmasa — `phone` + `fullName` bilan topiladi/yaratiladi. */
  customerId: string | null;
  phone: string;
  fullName: string;
  telegramUsername: string | null;
  fulfillmentMode: OrderFulfillmentMode | null;
  /** Faqat Kabinet formasi so'raydi (server tekshirgan); boshqa yo'lda yo'q. */
  orderType?: OrderType | null;
  services: OrderRequestService[];
  location: { lat: number; lng: number } | null;
  addressText: string | null;
  when: BotRequestWhen;
  comment: string | null;
  /** Qayerda to'ldirildi — bot qadamlari, Kabinet yoki AI qoralamasi. */
  via: OrderRequestVia;
  /**
   * Brauzerdagi Kabinet: AI suhbati murojaati (`kabinet:<mijoz>`) shu
   * so'rov bilan to'ldiriladi — `chatId` bo'sh (Telegram yo'q), lekin bitta
   * odamga ikki murojaat ochilmasin va suhbat tarixi qatorda qolsin.
   */
  aiChatId?: string | null;
  /** Mijoz kiritgan promokod (ixtiyoriy) — yuborishda tekshiriladi. */
  promoCode?: string | null;
};

export type BotOrderRequestResult =
  | { ok: true; requestId: string; customerId: string }
  | { ok: false; reason: 'pending'; since: Date }
  | { ok: false; reason: 'blocked' }
  /** Promokod yaramadi — murojaat YUBORILMAGAN, mijoz kodni tuzatadi yoki o'chiradi. */
  | { ok: false; reason: 'promo'; promoReason: PromotionRejection }
  /** Joy xizmat hududidan tashqarida va korxona bunday so'rovni olmaydi. */
  | {
      ok: false;
      reason: 'outside_area';
      distanceKm: number;
      phone: string | null;
    };

const VIA_UZ: Record<OrderRequestVia, string> = {
  bot: 'Botdagi forma',
  app: 'Mijoz ilovasi (Kabinet)',
  ai: 'Botdagi AI suhbati',
};

const WHEN_UZ: Record<BotRequestWhen, string> = {
  today: 'Bugun',
  tomorrow: 'Ertaga',
  agree: 'qo‘ng‘iroqda kelishiladi',
};

/**
 * Mijozning botdan yuborgan buyurtma so'rovi → «Murojaatlar»
 * (`customer_order_requests`). Qo'ng'iroqlar navbatiga YOZILMAYDI: u yerda
 * operatorning o'zi rejalashtirgan qayta qo'ng'iroqlar turadi.
 */
@Injectable()
export class CustomerBotRequestService {
  private readonly logger = new Logger(CustomerBotRequestService.name);

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(CustomerOrderRequest)
    private readonly requestRepo: Repository<CustomerOrderRequest>,
    private readonly notifications: NotificationsService,
    private readonly recipients: NotificationRecipientsService,
    private readonly promotions: PromotionsService,
    private readonly feed: CustomerFeedService,
  ) {}

  /** Mijozning hali ko'rilmagan so'rovi — takror so'rovni to'sish va botda ko'rsatish uchun. */
  pendingRequest(
    companyId: string,
    customerId: string,
  ): Promise<CustomerOrderRequest | null> {
    // Faqat mijozning O'ZI yuborgani: javobsiz qo'ng'iroqdan tizim ochgan
    // so'rov mijozga «sizning so'rovingiz» bo'lib ko'rinmasin va botdan
    // buyurtma berishni to'smasin.
    return this.requestRepo.findOne({
      where: {
        companyId,
        customerId,
        status: 'pending',
        source: In(CUSTOMER_SUBMITTED_SOURCES),
      },
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Shu chat shu korxonada «soxta so'rov» uchun to'silganmi
   * (`blocked_until` kelajakda). To'silgan chatga «Buyurtma berish»
   * ko'rsatilmaydi va server ham qabul qilmaydi.
   */
  /** Mijozga jadval (`customerSchedule`) — bot ish vaqti + sex kalendari. */
  private async scheduleOf(companyId: string): Promise<CustomerSchedule> {
    const company = await this.dataSource.manager.findOne(Company, {
      where: { id: companyId },
      select: ['id', 'customerBotSettings', 'attendanceRules'],
    });
    const holidays = resolveAttendanceRules(company?.attendanceRules).holidays;
    return customerSchedule({
      hours: sanitizeCustomerBotSettings(company?.customerBotSettings).hours,
      calendar: workCalendarOf(company?.attendanceRules),
      holidayNames: Object.fromEntries(holidays.map((h) => [h.date, h.name])),
    });
  }

  /**
   * Chatsiz (brauzer) mijoz — «Soxta» to'sig'i KARTA bo'yicha: shu mijozning
   * yoki uning raqamining to'silgan murojaati.
   */
  async isCustomerBlocked(companyId: string, customerId: string): Promise<boolean> {
    return this.requestRepo
      .createQueryBuilder('r')
      .where('r.company_id = :companyId', { companyId })
      .andWhere('r.blocked_until > now()')
      .andWhere(
        `(r.customer_id = :customerId OR r.customer_phone = (
          SELECT c.phone_number FROM customers c WHERE c.id = :customerId))`,
        { customerId },
      )
      .getExists();
  }

  async isChatBlocked(companyId: string, chatId: string): Promise<boolean> {
    const n = await this.requestRepo.count({
      where: { companyId, chatId, blockedUntil: MoreThan(new Date()) },
    });
    return n > 0;
  }

  /**
   * Mijoz o'z so'rovini botdan bekor qiladi. Faqat O'ZINIKI va faqat hali
   * ko'rilmagan — operator ko'rib chiqqan so'rovga tegilmaydi.
   */
  async cancelByCustomer(
    companyId: string,
    customerId: string,
    requestId: string,
  ): Promise<boolean> {
    const res = await this.requestRepo.update(
      {
        id: requestId,
        companyId,
        customerId,
        status: 'pending',
        source: In(CUSTOMER_SUBMITTED_SOURCES),
      },
      { status: 'cancelled', handledAt: new Date() },
    );
    if (!res.affected) return false;
    // Kabinet «Xabarlar» da bekor qilingani ham ko'rinsin — botdan ham,
    // Kabinetdan ham (ikkalasi shu yerdan o'tadi). Aks holda lentada faqat
    // «qabul qilindi» qolib, so'rov hali ochiqdek ko'rinardi. `request` turi
    // (so'rov natijasi), `cancelled` emas: u buyurtma bekori, inglizcha
    // sarlavhasi «Order … cancelled».
    await this.feed.record(companyId, {
      customerId,
      kind: 'request',
      title: { uz: 'So‘rovingiz bekor qilindi', ru: 'Заявка отменена' },
      note: {
        uz: 'Kerak bo‘lsa, yangi so‘rov yuboring.',
        ru: 'При необходимости отправьте новую заявку.',
      },
      dedupeKey: `req:${requestId}:cancelled`,
    });
    return true;
  }

  /**
   * Bekor qilish SABABI — ixtiyoriy, bekor qilingandan keyin. Faqat o'z
   * so'rovi, faqat bir marta va faqat yaqinda (1 kun) bekor qilingan bo'lsa.
   */
  async setCancelReason(
    companyId: string,
    customerId: string,
    requestId: string,
    reason: CustomerCancelReason,
  ): Promise<boolean> {
    const res = await this.requestRepo
      .createQueryBuilder()
      .update(CustomerOrderRequest)
      .set({ declineReason: reason })
      .where('id = :requestId AND company_id = :companyId AND customer_id = :customerId', {
        requestId,
        companyId,
        customerId,
      })
      .andWhere("status = 'cancelled' AND decline_reason IS NULL")
      .andWhere("handled_at > now() - interval '1 day'")
      .execute();
    return Boolean(res.affected);
  }

  /**
   * Mijoz o'z so'rovini o'zgartiradi — FAQAT operator hali bog'lanmagan
   * bo'lsa (`first_contact_at`, natija, olgan odam yo'q va hozir hech kim
   * qo'ng'iroq qilmayapti). Kelishilgan narsa ekranda jimgina o'zgarib
   * qolmasin: operator gaplashgach tahrir yopiq. Kun tanlovi bot qoidasidan
   * (`feasibleWhen`). Shart bazada — bir vaqtda operator ochsa ham poyga yo'q.
   */
  async updateByCustomer(
    companyId: string,
    customerId: string,
    requestId: string,
    input: Pick<BotOrderRequestInput, 'fulfillmentMode' | 'orderType' | 'services' | 'location' | 'addressText' | 'when' | 'comment'>,
  ): Promise<boolean> {
    const when = feasibleWhen(input.when, await this.scheduleOf(companyId));
    const res = await this.requestRepo
      .createQueryBuilder()
      .update(CustomerOrderRequest)
      .set({
        fulfillmentMode: input.fulfillmentMode,
        orderType: input.orderType ?? null,
        services: input.services,
        locationLat: input.location ? input.location.lat.toFixed(7) : null,
        locationLng: input.location ? input.location.lng.toFixed(7) : null,
        addressText: input.addressText,
        preferredWhen: when,
        comment: input.comment,
      })
      .where('id = :id AND company_id = :companyId AND customer_id = :customerId', { id: requestId, companyId, customerId })
      .andWhere("status = 'pending'")
      .andWhere('source IN (:...sources)', { sources: CUSTOMER_SUBMITTED_SOURCES })
      .andWhere('first_contact_at IS NULL AND handled_at IS NULL AND owner_at IS NULL')
      .andWhere("(calling_at IS NULL OR calling_at < now() - interval '10 minutes')")
      .execute();
    return Boolean(res.affected);
  }

  /** Mijoz hali o'zgartira oladimi — `updateByCustomer` sharti bilan BIR XIL. */
  static customerCanEdit(r: Pick<CustomerOrderRequest, 'firstContactAt' | 'handledAt' | 'ownerAt' | 'callingAt'>): boolean {
    const callingFresh = r.callingAt && Date.now() - new Date(r.callingAt).getTime() < 10 * 60_000;
    return !r.firstContactAt && !r.handledAt && !r.ownerAt && !callingFresh;
  }

  /**
   * Botda AI bilan gaplashgan odam — so'rov qoldirmagan bo'lsa ham MUROJAAT
   * (2026-11-19 kelishilgan, Kommo naqshi: yozgan har odam ko'rinsin, operator
   * «Buyurtma emas» deb yopadi). Bu chatda (yoki shu mijozda) ochiq murojaat
   * bo'lsa yangisi ochilmaydi — o'sha «jonli» bo'ladi (3 kunlik yopish
   * hisoblanmasin). Xabar yuborilmaydi: AI javob beryapti, ro'yxatda «AI
   * gaplashyapti»; AI javob bera olmasa «Javob kutmoqda» ga o'zi o'tadi.
   * Xato AI javobini to'smaydi — chaqiruvchi yutadi.
   */
  async ensureChatRequest(input: {
    companyId: string;
    chatId: string;
    customer: Customer | null;
  }): Promise<void> {
    if (await this.isChatBlocked(input.companyId, input.chatId)) return;
    await this.dataSource.transaction(async (manager) => {
      await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        `bot-chat:${input.companyId}:${input.chatId}`,
      ]);
      const open = await manager.findOne(CustomerOrderRequest, {
        where: input.customer
          ? [
              { companyId: input.companyId, chatId: input.chatId, status: 'pending' },
              {
                companyId: input.companyId,
                customerId: input.customer.id,
                status: 'pending',
              },
            ]
          : { companyId: input.companyId, chatId: input.chatId, status: 'pending' },
        order: { createdAt: 'DESC' },
      });
      const campaign = await campaignForChat(manager, input.companyId, input.chatId);
      if (open) {
        await manager.query(
          `UPDATE customer_order_requests
              SET updated_at = now(),
                  campaign_id = COALESCE(campaign_id, $4),
                  -- Kabinet kaliti o'rniga haqiqiy chat: operator javob yoza olsin.
                  chat_id = CASE WHEN chat_id IS NULL
                                   OR (chat_id LIKE $3 AND $2 NOT LIKE $3)
                                 THEN $2 ELSE chat_id END
            WHERE id = $1`,
          [open.id, input.chatId, `${KABINET_CHAT_PREFIX}%`, campaign?.id ?? null],
        );
        return;
      }
      await manager.save(
        manager.create(CustomerOrderRequest, {
          companyId: input.companyId,
          customerId: input.customer?.id ?? null,
          source: 'bot_chat',
          status: 'pending',
          newCustomer: false,
          customerName: input.customer?.fullName ?? null,
          customerPhone: input.customer?.phoneNumber ?? null,
          chatId: input.chatId,
          services: [],
          preferredWhen: 'agree',
          campaignId: campaign?.id ?? null,
        }),
      );
    });
  }

  async submit(raw: BotOrderRequestInput): Promise<BotOrderRequestResult> {
    const blocked = raw.chatId
      ? await this.isChatBlocked(raw.companyId, raw.chatId)
      : raw.customerId
        ? await this.isCustomerBlocked(raw.companyId, raw.customerId)
        : false;
    if (blocked) {
      return { ok: false, reason: 'blocked' };
    }
    // Bo'lmaydigan kun (dam olish kuni «bugun») — barcha kanal uchun BITTA
    // joyda: bot tugmasi, Kabinet, AI qoralamasi.
    const input: BotOrderRequestInput = {
      ...raw,
      when: feasibleWhen(raw.when, await this.scheduleOf(raw.companyId)),
    };
    /*
     * Xizmat hududi: faqat mijoz JOY yuborgan bo'lsa va korxona «qabul
     * qilinmasin» rejimini tanlagan bo'lsa rad etiladi. Standart rejimda
     * so'rov qabul qilinadi — operator kartada «hududdan tashqarida»
     * belgisini ko'radi. Joysiz so'rovda hukm yo'q (taxmin qilinmaydi).
     */
    if (input.location) {
      const sa = await loadServiceArea(
        this.dataSource.manager,
        input.companyId,
      );
      const check = serviceAreaCheck(sa.area, sa.center, input.location);
      if (check?.outside && sa.area.outside === 'reject') {
        return {
          ok: false,
          reason: 'outside_area',
          distanceKm: check.distanceKm,
          phone: sa.phone,
        };
      }
    }
    // Promokod — murojaat ochilishidan OLDIN: yaroqsiz kod bilan murojaat
    // ketsa, mijoz chegirma kutib qolardi. Bog'lashda baribir qayta
    // tekshiriladi (`applyRequestPromotions`) — bu yerda faqat ogohlantirish.
    const promoCode = input.promoCode ? normalizePromoCode(input.promoCode) : '';
    if (promoCode) {
      const check = await this.promotions.checkCodeForCustomer(
        this.dataSource.manager,
        { companyId: input.companyId, customerId: input.customerId, code: promoCode },
      );
      if (!check.ok) {
        return { ok: false, reason: 'promo', promoReason: check.reason };
      }
    }
    const result = await this.dataSource.transaction(async (manager) => {
      // «Yuborish» ikki marta tez bosilsa ikkala so'rov parallel keladi va
      // «ochiq so'rov bormi» tekshiruvidan birga o'tib ketardi. Shu mijoz
      // (korxona + raqam) bo'yicha tranzaksiya qulfi — ikkinchisi kutadi.
      await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        `bot-request:${input.companyId}:${uzPhoneLocalDigits(input.phone) ?? input.customerId ?? input.chatId}`,
      ]);
      const { customer, isNew } = await this.resolveCustomer(manager, input);

      // Bitta ochiq so'rov yetarli: ikkinchisi dublikat bo'lib, bir
      // mijozga ikki marta qo'ng'iroq qilinardi.
      const pending = await manager.findOne(CustomerOrderRequest, {
        where: {
          companyId: input.companyId,
          customerId: customer.id,
          status: 'pending',
          source: In(CUSTOMER_SUBMITTED_SOURCES),
        },
      });
      if (pending) {
        return {
          ok: false as const,
          reason: 'pending' as const,
          since: pending.createdAt,
        };
      }

      const place = cardPlaceFromRequest(customer, input);
      if (place?.address) customer.address = place.address;
      if (place?.location) {
        customer.locationLat = place.location.lat.toFixed(7);
        customer.locationLng = place.location.lng.toFixed(7);
        // Mijozning o'zi yuborgan joy — haydovchi taxmini emas.
        customer.locationUnverifiedById = null;
        customer.locationSource = 'customer';
      }
      if (place) await manager.save(customer);
      if (place?.location) {
        await manager.save(
          manager.create(CustomerLocationUpdate, {
            companyId: input.companyId,
            customerId: customer.id,
            locationLat: customer.locationLat!,
            locationLng: customer.locationLng!,
            source: CustomerLocationSource.TELEGRAM_CUSTOMER,
            actorUserId: null,
          }),
        );
      }

      // Reklama havolasi orqali kirgan bo'lsa — murojaat o'sha reklamaniki;
      // odamni shu reklama BIRINCHI olib kelgan bo'lsa, manbasi ham.
      const campaign = input.chatId
        ? await campaignForChat(manager, input.companyId, input.chatId)
        : null;
      if (campaign && isNew && !customer.campaignId) {
        customer.campaignId = campaign.id;
        customer.source = sourceForChannel(campaign.channel);
        customer.sourceNote = campaign.name.slice(0, 255);
        await manager.save(customer);
      }

      // Odamning ochiq murojaati bo'lsa (AI suhbati, Instagram, qo'ng'iroq) —
      // yangisi EMAS, o'sha to'ldiriladi: bitta odam, bitta murojaat, mas'uli
      // va suhbat tarixi shu qatorda qoladi. Ilgari Instagram'da gaplashayotgan
      // mijoz ilovadan so'rov yuborsa, ikkinchi, mas'ulsiz murojaat ochilardi.
      const requestChatId = input.chatId ?? input.aiChatId ?? null;
      const chatRequest = requestChatId
        ? await manager.findOne(CustomerOrderRequest, {
            where: {
              companyId: input.companyId,
              chatId: requestChatId,
              status: 'pending',
              source: 'bot_chat',
            },
          })
        : null;
      // Oila a'zosi onasining kartasidan so'rov yuborsa — o'zining AI suhbati
      // murojaati onasiniki bo'lib qolmasin (chat bir, odam boshqa).
      const reuse =
        chatRequest && (!chatRequest.customerId || chatRequest.customerId === customer.id)
          ? chatRequest
          : await manager.findOne(CustomerOrderRequest, {
              where: {
                companyId: input.companyId,
                customerId: customer.id,
                status: 'pending',
                // «Shu odammi?» tasdiqlanmagan — boshqa odamniki bo'lishi mumkin.
                customerMatchCheck: false,
              },
              order: { createdAt: 'DESC' },
            });
      // Suhbat boshqa Telegram'da ketayotgan bo'lsa (yaqini yuborgan) — javob
      // o'sha yerga boradi; o'zi yuborgan bo'lsa hozirgi chatiga.
      const chatId =
        reuse?.chatId &&
        !isKabinetChat(reuse.chatId) &&
        customer.telegramChatId !== input.chatId
          ? reuse.chatId
          : (input.chatId ?? reuse?.chatId ?? null);
      const request = await manager.save(
        manager.create(CustomerOrderRequest, {
          ...(reuse ? { id: reuse.id, createdAt: reuse.createdAt } : {}),
          companyId: input.companyId,
          customerId: customer.id,
          source: 'telegram',
          via: input.via,
          promoCode: promoCode || null,
          submittedAt: new Date(),
          status: 'pending',
          newCustomer: isNew || (reuse?.newCustomer ?? false),
          // Oldingi javobsiz urinishlar yangi so'rovni yopib qo'ymasin.
          attempts: 0,
          // Nusxa: soxta deb tozalansa ham kim yozgani ko'rinsin, chat esa
          // javob yuborish va to'sish uchun.
          customerName: customer.fullName,
          customerPhone: customer.phoneNumber,
          chatId,
          fulfillmentMode: input.fulfillmentMode,
          orderType: input.orderType ?? null,
          services: input.services,
          locationLat: input.location ? input.location.lat.toFixed(7) : null,
          locationLng: input.location ? input.location.lng.toFixed(7) : null,
          addressText: input.addressText,
          preferredWhen: input.when,
          // Mijoz kunni formada endi o'zi tanladi — suhbatdan olingani eskirdi.
          preferredOn: null,
          preferredTime: null,
          comment: input.comment ?? reuse?.comment ?? null,
          campaignId: reuse?.campaignId ?? campaign?.id ?? null,
        }),
      );
      return {
        ok: true as const,
        requestId: request.id,
        customerId: customer.id,
        customerName: customer.fullName,
        customerPhone: customer.phoneNumber,
        isNew,
      };
    });

    if (!result.ok) return result;

    // Xabar yiqilsa so'rov baribir ro'yxatda turadi — amalni yiqitmaymiz.
    try {
      await this.notifyStaff(input, result);
    } catch (err) {
      this.logger.warn(`Bot so'rovi xabari yuborilmadi: ${String(err)}`);
    }
    return {
      ok: true,
      requestId: result.requestId,
      customerId: result.customerId,
    };
  }

  /**
   * Bog'langan mijoz → o'zi. Aks holda telefon bo'yicha (bazada bor, lekin
   * botga hali bog'lanmagan) → topilgani; yo'q bo'lsa YANGI mijoz.
   *
   * Yangi mijoz faqat Telegram «Kontaktni ulashish» bilan kelgan raqamdan
   * yaratiladi (oqim buni talab qiladi): yozib yuborilgan raqam birovniki
   * bo'lishi mumkin va begona odam nomidan buyurtma ochilardi.
   */
  private async resolveCustomer(
    manager: DataSource['manager'],
    input: Omit<BotOrderRequestInput, 'via'>,
  ): Promise<{ customer: Customer; isNew: boolean }> {
    if (input.customerId) {
      const linked = await manager.findOne(Customer, {
        where: { id: input.customerId, companyId: input.companyId },
      });
      if (linked) {
        return { customer: linked, isNew: await isUnusedKabinetSignup(manager, linked) };
      }
    }

    const local = uzPhoneLocalDigits(input.phone);
    const existing = local
      ? await manager
          .createQueryBuilder(Customer, 'c')
          .where('c.companyId = :companyId', { companyId: input.companyId })
          .andWhere(
            `RIGHT(regexp_replace(COALESCE("c"."phone_number", ''), '\\D', '', 'g'), 9) = :local`,
            { local },
          )
          .getOne()
      : null;

    // Chat faqat SHU korxona ichida band bo'lishi mumkin: boshqa korxonada
    // shu odamning o'z mijoz yozuvi bo'lishi normal. Ilgari tekshiruv global
    // edi va boshqa korxona mijozi bu yerda chatga jimgina ULANMASDI —
    // keyingi /start da bot uni tanimay, raqamni qayta so'rardi.
    const chatId = input.chatId;
    const chatTaken = chatId
      ? await manager.findOne(Customer, {
          where: { telegramChatId: chatId, companyId: input.companyId },
          select: ['id'],
        })
      : null;
    const linkChat = (c: Customer) => {
      if (chatId && (!chatTaken || chatTaken.id === c.id)) {
        c.telegramChatId = chatId;
        c.telegramLinkedPhone = input.phone;
        if (input.telegramUsername) c.telegramUsername = input.telegramUsername;
      }
    };

    if (existing) {
      linkChat(existing);
      adoptTelegramName(existing, input.fullName);
      const isNew = await isUnusedKabinetSignup(manager, existing);
      return { customer: await manager.save(existing), isNew };
    }

    const created = manager.create(Customer, {
      companyId: input.companyId,
      fullName: input.fullName.trim().slice(0, 255),
      phoneNumber: input.phone,
      source: CustomerSource.TELEGRAM,
      sourceNote: 'Telegram bot',
    });
    linkChat(created);
    return { customer: await manager.save(created), isNew: true };
  }

  /**
   * Kabinetda «Raqamni ulashish» — bazada yo'q odam DARHOL saqlanadi va
   * chatga ulanadi, aks holda Kabinet ochilmasdi (token faqat ulangan
   * mijozga). Yaratish qoidasi so'rov bilan BITTA (`resolveCustomer`),
   * qulf ham o'sha: shu payt botdan so'rov yuborilsa ikkita odam ochilmasin.
   * Ism Telegram'dan, bo'lmasa ismsiz (`nameUnknown`). Reklama havolasi
   * orqali kirgan bo'lsa — manbasi o'sha reklama. Keyingi so'rov bu odamni
   * hali «yangi» deb biladi (`isUnusedKabinetSignup`): «Soxta» uni
   * o'chira oladi va «Yangi mijoz» belgisi yo'qolmaydi.
   */
  async registerFromKabinet(input: {
    companyId: string;
    chatId: string;
    phone: string;
    fullName: string | null;
    telegramUsername: string | null;
  }): Promise<Customer | null> {
    if (await this.isChatBlocked(input.companyId, input.chatId)) return null;
    return this.dataSource.transaction(async (manager) => {
      await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        `bot-request:${input.companyId}:${uzPhoneLocalDigits(input.phone) ?? input.chatId}`,
      ]);
      const name = input.fullName?.trim() || '';
      const { customer, isNew } = await this.resolveCustomer(manager, {
        companyId: input.companyId,
        chatId: input.chatId,
        customerId: null,
        phone: input.phone,
        fullName: name || input.phone,
        telegramUsername: input.telegramUsername,
        fulfillmentMode: null,
        services: [],
        location: null,
        addressText: null,
        when: 'agree',
        comment: null,
      });
      if (!isNew || customer.sourceNote !== 'Telegram bot') return customer;
      customer.nameUnknown = !name;
      customer.sourceNote = KABINET_SIGNUP_NOTE;
      const campaign = await campaignForChat(manager, input.companyId, input.chatId);
      if (campaign && !customer.campaignId) {
        customer.campaignId = campaign.id;
        customer.source = sourceForChannel(campaign.channel);
        customer.sourceNote = campaign.name.slice(0, 255);
      }
      return manager.save(customer);
    });
  }

  private async notifyStaff(
    input: BotOrderRequestInput,
    created: {
      requestId: string;
      customerId: string;
      customerName: string;
      customerPhone: string;
      isNew: boolean;
    },
  ) {
    // So'rov mas'uli bor murojaatga qo'shilgan bo'lsa (botdagi AI suhbati) —
    // faqat unga; aks holda operatorlar, rahbar va menejer kuzatadi.
    const owned = await this.requestRepo.findOne({
      where: { id: created.requestId, companyId: input.companyId },
      select: ['id', 'ownerId'],
    });
    const { doers, watchers } = await this.recipients.forLead(
      input.companyId,
      owned?.ownerId ?? null,
      { watch: true },
    );

    const body = [
      `Mijoz: ${created.customerName}`,
      `Tel: ${created.customerPhone}`,
      `Qayerdan: ${VIA_UZ[input.via]}`,
      ...(input.promoCode ? [`Promokod: ${normalizePromoCode(input.promoCode)}`] : []),
      ...(input.services.length
        ? [`Xizmatlar: ${input.services.map((x) => (x.detail ? `${x.name} (${x.detail})` : x.name)).join(', ')}`]
        : []),
      ...(input.orderType === OrderType.EXPRESS ? ['Turi: tezkor'] : []),
      // NIMANING vaqti — aniq: «Qulay vaqt» deyilganda nima so'ralgani
      // tushunarsiz edi.
      `${
        input.fulfillmentMode === OrderFulfillmentMode.ON_SITE
          ? 'Yuvuvchi kelishi'
          : input.fulfillmentMode === OrderFulfillmentMode.WORKSHOP
            ? 'Olib ketish'
            : 'Vaqt'
      }: ${WHEN_UZ[input.when]}`,
      "Qo'ng'iroq qilib buyurtma oching",
    ].join(' · ');

    const base = {
      category: NotificationCategory.SYSTEM,
      type: 'bot_order_request',
      title: created.isNew
        ? 'Telegram’dan yangi mijoz buyurtma so‘radi'
        : 'Telegram’dan buyurtma so‘rovi',
      body,
      data: {
        customerId: created.customerId,
        requestId: created.requestId,
        url: `/order-requests?id=${created.requestId}`,
        msg: created.isNew ? 'bot_order_request_new' : 'bot_order_request',
        customerName: created.customerName,
        phone: created.customerPhone,
        // Kod yuboriladi, matni foydalanuvchi tilida (`render-notification`).
        botWhen: input.when,
        botVia: input.via,
        ...(input.orderType === OrderType.EXPRESS ? { botOrderType: input.orderType } : {}),
        ...(input.promoCode
          ? { promoCode: normalizePromoCode(input.promoCode) }
          : {}),
        ...(input.services.length
          ? { services: input.services.map((x) => (x.detail ? `${x.name} (${x.detail})` : x.name)).join(', ') }
          : {}),
      },
    } satisfies Omit<RoutedNotification, 'recipientId'>;

    const inApp: RoutedNotification[] = [
      ...doers.map((recipientId) => ({ recipientId, ...base })),
      ...watchers.map((recipientId) => ({ recipientId, ...base, watch: true })),
    ];
    if (inApp.length) {
      await this.notifications.deliver(input.companyId, inApp, [], null);
    }
  }
}

/** Kabinetda raqam ulashib saqlangan odam — `customers.source_note`. */
export const KABINET_SIGNUP_NOTE = 'Telegram Kabinet';
/** Brauzerdagi Kabinetda SMS kod bilan ro'yxatdan o'tgan. */
export const KABINET_WEB_SIGNUP_NOTE = 'Kabinet (brauzer)';
const SIGNUP_NOTES = [KABINET_SIGNUP_NOTE, KABINET_WEB_SIGNUP_NOTE];

/**
 * Kabinetda ro'yxatdan o'tgan, lekin hali hech narsa qilmagan odam (na
 * buyurtma, na murojaat) — keyingi so'rov uchun u YANGI mijoz. Busiz
 * oldindan saqlangan odam «Soxta» bilan o'chmasdi va operator kartasida
 * «Yangi mijoz» belgisi chiqmasdi.
 */
export async function isUnusedKabinetSignup(
  manager: EntityManager,
  customer: Pick<Customer, 'id' | 'companyId' | 'sourceNote' | 'campaignId' | 'createdAt'>,
): Promise<boolean> {
  const signup = SIGNUP_NOTES.includes(customer.sourceNote ?? '');
  if (!signup && !customer.campaignId) return false;
  if (!signup) {
    // Reklamadan kelgan Kabinet ro'yxati: belgi reklama nomi bilan almashgan.
    // Faqat yaqinda (30 kun) va hech narsa qilmagan bo'lsa.
    if (Date.now() - new Date(customer.createdAt).getTime() > 30 * 86_400_000) return false;
  }
  const [orders, requests] = await Promise.all([
    manager.count(Order, { where: { companyId: customer.companyId, customerId: customer.id } }),
    manager.count(CustomerOrderRequest, {
      where: { companyId: customer.companyId, customerId: customer.id },
    }),
  ]);
  return orders === 0 && requests === 0;
}
