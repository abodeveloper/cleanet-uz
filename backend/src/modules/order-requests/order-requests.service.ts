import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, Brackets, In, MoreThan, Repository } from 'typeorm';
import {
  NotificationCategory,
  NotificationChannel,
  OrderFulfillmentMode,
  UserRole,
} from '../../common/enums';
import {
  buildPaginatedResult,
  resolvePagination,
} from '../../common/dto/pagination.dto';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { TenantService } from '../../common/services/tenant.service';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import {
  CUSTOMER_SUBMITTED_SOURCES,
  CustomerOrderRequest,
  ORDER_REQUEST_BLOCK_DAYS,
  ORDER_REQUEST_CALLING_MINUTES,
  ORDER_REQUEST_MAX_ATTEMPTS,
  type OrderRequestAttempt,
  type OrderRequestStatus,
} from '../../entities/customer-order-request.entity';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { Order } from '../../entities/order.entity';
import { User } from '../../entities/user.entity';
import { notificationEmoji } from '../notifications/notification-emoji';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import { NotificationsService } from '../notifications/notifications.service';
import type { RoutedNotification } from '../notifications/notification.types';
import { COPY } from '../telegram-bot/telegram-copy';
import { phoneMatchKey } from '../telephony/phone-match.util';
import { serviceAreaCheck } from '../../common/settings/service-area';
import { loadServiceArea } from '../../common/settings/service-area.query';
import type {
  OrderRequestOutcomeDto,
  OrderRequestsQueryDto,
} from './dto/order-request.dto';

const CLOSED: OrderRequestStatus[] = [
  'converted',
  'declined',
  'not_order',
  'fake',
  'unreachable',
  'cancelled',
];

/** Qayta qo'ng'iroq eslatmasi shuncha vaqtdan eski bo'lsa yuborilmaydi. */
const CALLBACK_REMINDER_WINDOW_MS = 2 * 60 * 60_000;

/**
 * «Murojaatlar» — mijoz Telegram botdan yuborgan buyurtma so'rovlari.
 *
 * Oqim: operator «Qo'ng'iroq qilish» ni bosadi (kartada «X hozir qo'ng'iroq
 * qilyapti» chiqadi), so'ng NATIJANI yozadi:
 * - kelishildi → buyurtma formasi; buyurtma saqlanganda so'rov O'ZI
 *   `converted` bo'ladi (`convertForOrder`, navbat handler'idan);
 * - javob bermadi → urinish yoziladi, mijozga botda xabar;
 *   `ORDER_REQUEST_MAX_ATTEMPTS` dan keyin `unreachable` bo'lib yopiladi;
 * - keyinroq → qayta qo'ng'iroq vaqti, o'sha payt eslatma;
 * - voz kechdi → sabab kodi bilan yopiladi, mijozga xushmuomala xabar;
 * - soxta → yopiladi, chat `ORDER_REQUEST_BLOCK_DAYS` kun to'siladi va shu
 *   so'rov bilan yaratilgan buyurtmasiz mijoz bazadan tozalanadi.
 * Avval bitta «Rad etish» tugmasi shu beshtasini aralashtirardi va mijoz
 * qorong'ida qolardi (foydalanuvchi rad etgan).
 */
@Injectable()
export class OrderRequestsService {
  private readonly logger = new Logger(OrderRequestsService.name);

  constructor(
    @InjectRepository(CustomerOrderRequest)
    private readonly repo: Repository<CustomerOrderRequest>,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(Customer)
    private readonly customerRepo: Repository<Customer>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(NotificationReminder)
    private readonly reminderRepo: Repository<NotificationReminder>,
    private readonly tenantService: TenantService,
    private readonly notifications: NotificationsService,
    private readonly recipients: NotificationRecipientsService,
  ) {}

  // ─── O'qish ──────────────────────────────────────────────────────────

  async list(query: OrderRequestsQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const view = query.view ?? 'open';
    const { page, limit, skip } = resolvePagination(query);
    const qb = this.repo
      .createQueryBuilder('r')
      .leftJoinAndSelect('r.customer', 'customer')
      .leftJoinAndSelect('r.order', 'order')
      .leftJoinAndSelect('r.handledBy', 'handledBy')
      .leftJoinAndSelect('r.callingBy', 'callingBy')
      .where('r.companyId = :companyId', { companyId });
    if (view === 'open') {
      // Navbat tartibi: vaqti KELGANLAR (yangi so'rov yoki vaqti yetgan
      // qayta qo'ng'iroq) eng uzoq kutgani tepada; kelajakdagi qayta
      // qo'ng'iroqlar pastda — ular hozir ish emas.
      // Ifoda select'ga NOMLI ustun bo'lib qo'shiladi: skip/take + join'da
      // TypeORM orderBy'dagi xom ifodani «alias.ustun» deb o'qib yiqiladi
      // («"CASE WHEN r" alias was not found»).
      qb.andWhere('r.status = :status', { status: 'pending' })
        .addSelect(
          'CASE WHEN r.callback_at IS NOT NULL AND r.callback_at > now() THEN 1 ELSE 0 END',
          'later_rank',
        )
        .addSelect('COALESCE(r.callback_at, r.created_at)', 'due_at')
        .orderBy('later_rank', 'ASC')
        .addOrderBy('due_at', 'ASC');
    } else {
      qb.andWhere('r.status IN (:...statuses)', { statuses: CLOSED }).orderBy(
        'r.updatedAt',
        'DESC',
      );
    }
    const [items, total] = await qb.skip(skip).take(limit).getManyAndCount();
    const history = await this.customerHistory(companyId, items);
    const area = await loadServiceArea(this.repo.manager, companyId);
    return {
      ...buildPaginatedResult(
        items.map((r) => this.toView(r, history, area)),
        total,
        page,
        limit,
      ),
      counts: await this.counts(),
    };
  }

  /**
   * Bitta so'rov — buyurtma formasida MA'LUMOTNOMA bo'lib ko'rsatiladi
   * («Kelishildi» → `/orders/new?requestId=`). Ilgari so'rov matni buyurtma
   * izohiga yozib yuborilardi va eskirgan narsa («Olib ketish:
   * Qo'ng'iroqda kelishiladi») haydovchi kartasida qolib ketardi.
   */
  async findOne(id: string) {
    const companyId = this.tenantService.requireCompanyId();
    const r = await this.repo.findOne({
      where: { id, companyId },
      relations: ['customer', 'order', 'handledBy', 'callingBy'],
    });
    if (!r) throw new NotFoundException("So'rov topilmadi");
    const history = await this.customerHistory(companyId, [r]);
    return this.toView(
      r,
      history,
      await loadServiceArea(this.repo.manager, companyId),
    );
  }

  async counts(): Promise<{ open: number; closed: number; due: number }> {
    const companyId = this.tenantService.requireCompanyId();
    const [open, closed, future] = await Promise.all([
      this.repo.count({ where: { companyId, status: 'pending' } }),
      this.repo.count({ where: { companyId, status: In(CLOSED) } }),
      this.repo.count({
        where: {
          companyId,
          status: 'pending',
          callbackAt: MoreThan(new Date()),
        },
      }),
    ]);
    // Badge «hozir qilinadigan» ishni sanaydi: kelajakdagi qayta qo'ng'iroq
    // hali ish emas, u badge'ni bekorga qizil qilib turardi.
    return { open, closed, due: open - future };
  }

  // ─── Amallar ─────────────────────────────────────────────────────────

  /**
   * Operator «Qo'ng'iroq qilish» ni bosdi — boshqalar kartada «X hozir
   * qo'ng'iroq qilyapti» ni ko'radi. To'SIQ EMAS: ikkinchi operator ham
   * bosa oladi (masalan birinchisi ketib qolgan), belgi unga o'tadi.
   */
  async markCalling(id: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const res = await this.repo.update(
      { id, companyId, status: 'pending' },
      { callingById: user.userId, callingAt: new Date() },
    );
    if (!res.affected) throw this.notOpen();
    return { ok: true };
  }

  /**
   * Oyna natijasiz yopildi — belgini olib tashlaydi. Aks holda boshqa
   * operatorlar 10 daqiqa davomida «X hozir qo'ng'iroq qilyapti» ni ko'rib,
   * aslida hech kim gaplashmayotgan mijozni kutib turardi. Faqat O'Z
   * belgisi: boshqaning belgisini bekorga o'chirib yubormasin.
   */
  async releaseCalling(id: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    await this.repo.update(
      { id, companyId, status: 'pending', callingById: user.userId },
      { callingById: null, callingAt: null },
    );
    return { ok: true };
  }

  async outcome(id: string, dto: OrderRequestOutcomeDto, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const request = await this.repo.findOne({
      where: { id, companyId, status: 'pending' },
    });
    if (!request) throw this.notOpen();
    const actor = await this.userRepo.findOne({
      where: { id: user.userId },
      select: ['id', 'fullName'],
    });
    const now = new Date();
    const base = {
      callingById: null,
      callingAt: null,
      handledById: user.userId,
      handledAt: now,
    };
    const note = dto.note?.trim() || null;

    switch (dto.result) {
      case 'no_answer': {
        const attempts = request.attempts + 1;
        const log: OrderRequestAttempt[] = [
          ...(request.attemptLog ?? []),
          {
            at: now.toISOString(),
            byId: user.userId,
            byName: actor?.fullName ?? null,
            result: 'no_answer',
          },
        ];
        const final = attempts >= ORDER_REQUEST_MAX_ATTEMPTS;
        await this.repo.update(
          { id, status: 'pending' },
          {
            ...base,
            attempts,
            attemptLog: log,
            callbackAt: null,
            ...(final ? { status: 'unreachable' as const } : {}),
          },
        );
        await this.tellCustomer(request, final ? 'unreachable' : 'no_answer');
        return {
          ok: true,
          status: final ? 'unreachable' : 'pending',
          attempts,
        };
      }
      case 'callback': {
        const at = dto.callbackAt ? new Date(dto.callbackAt) : null;
        if (
          !at ||
          Number.isNaN(at.getTime()) ||
          at.getTime() < now.getTime() - 60_000
        ) {
          throw new BadRequestException(
            "Qayta qo'ng'iroq vaqti kelajakda bo'lishi kerak",
          );
        }
        const log: OrderRequestAttempt[] = [
          ...(request.attemptLog ?? []),
          {
            at: now.toISOString(),
            byId: user.userId,
            byName: actor?.fullName ?? null,
            result: 'callback',
            callbackAt: at.toISOString(),
          },
        ];
        await this.repo.update(
          { id, status: 'pending' },
          { ...base, callbackAt: at, attemptLog: log },
        );
        return { ok: true, status: 'pending' };
      }
      case 'declined': {
        if (!dto.declineReason) {
          throw new BadRequestException('Voz kechish sababini tanlang');
        }
        await this.repo.update(
          { id, status: 'pending' },
          {
            ...base,
            status: 'declined',
            declineReason: dto.declineReason,
            rejectReason: note,
          },
        );
        await this.tellCustomer(request, 'declined');
        return { ok: true, status: 'declined' };
      }
      case 'not_order': {
        // Gaplashildi, lekin buyurtma so'ralmagan (mavjud buyurtmasi haqida
        // so'radi, xato raqam). Mijozga hech narsa yozilmaydi — u bilan
        // allaqachon gaplashilgan.
        await this.repo.update(
          { id, status: 'pending' },
          { ...base, status: 'not_order', rejectReason: note },
        );
        return { ok: true, status: 'not_order' };
      }
      case 'fake': {
        const blockedUntil = new Date(
          now.getTime() + ORDER_REQUEST_BLOCK_DAYS * 24 * 60 * 60_000,
        );
        await this.repo.update(
          { id, status: 'pending' },
          {
            ...base,
            status: 'fake',
            rejectReason: note,
            blockedUntil: request.chatId ? blockedUntil : null,
          },
        );
        await this.cleanupFakeCustomer(request);
        // Mijozga hech narsa yozilmaydi: soxta yozuvchiga javob bermaymiz.
        return { ok: true, status: 'fake' };
      }
      default:
        throw new BadRequestException("Noma'lum natija");
    }
  }

  /** To'siqni olib tashlash — rahbar (xato «soxta» deb belgilangan bo'lsa). */
  async unblock(id: string) {
    const companyId = this.tenantService.requireCompanyId();
    const res = await this.repo.update(
      { id, companyId, status: 'fake' },
      { blockedUntil: null },
    );
    if (!res.affected) throw new NotFoundException("So'rov topilmadi");
    return { ok: true };
  }

  /** Shu chat shu korxonada botdan buyurtma bera oladimi (soxta so'rov to'sig'i). */
  async isChatBlocked(companyId: string, chatId: string): Promise<boolean> {
    const n = await this.repo.count({
      where: { companyId, chatId, blockedUntil: MoreThan(new Date()) },
    });
    return n > 0;
  }

  /**
   * Mijozga buyurtma ochilganda uning eng eski ochiq so'rovini yopadi va
   * mijozga botda xabar beradi. IDEMPOTENT: shu buyurtmaga bog'langan
   * so'rov bo'lsa hech narsa qilinmaydi (navbat qayta yetkazishi mumkin).
   */
  async convertForOrder(order: Order): Promise<void> {
    if (!order.customerId) return;
    const already = await this.repo.findOne({
      where: { companyId: order.companyId, orderId: order.id },
      select: ['id'],
    });
    if (already) return;
    // Mijozning HAMMA ochiq so'rovi shu buyurtmaga aylanadi: bir odamdan
    // ham javobsiz qo'ng'iroq, ham botdagi so'rov ochiq turishi mumkin —
    // bittasi qolsa operator buyurtmasi ochilgan mijozga yana qo'ng'iroq
    // qilardi. Javobsiz qo'ng'iroqdan ochilgan so'rovda mijoz hali bazada
    // bo'lmasligi mumkin (odam faqat «Kelishildi» da mijoz bo'ladi) —
    // shuning uchun RAQAM bo'yicha ham izlanadi va mijoz bog'lanadi.
    const phoneKeys = [
      phoneMatchKey(order.customer?.phoneNumber),
      phoneMatchKey(order.customer?.phoneNumber2),
    ].filter((k): k is string => !!k);
    const qb = this.repo
      .createQueryBuilder('r')
      .select(['r.id', 'r.source'])
      .where('r.companyId = :companyId', { companyId: order.companyId })
      .andWhere("r.status = 'pending'")
      .andWhere(
        new Brackets((w) => {
          w.where('r.customerId = :customerId', {
            customerId: order.customerId,
          });
          if (phoneKeys.length) {
            w.orWhere(
              "(r.customer_id IS NULL AND RIGHT(regexp_replace(COALESCE(r.customer_phone, ''), '\\D', '', 'g'), 9) IN (:...phoneKeys))",
              { phoneKeys },
            );
          }
        }),
      );
    const pending = await qb.getMany();
    if (!pending.length) return;
    const res = await this.repo.update(
      { id: In(pending.map((r) => r.id)), status: 'pending' },
      {
        status: 'converted',
        orderId: order.id,
        customerId: order.customerId,
        handledById: order.operatorId ?? null,
        handledAt: new Date(),
        callingById: null,
        callingAt: null,
      },
    );
    if (!res.affected) return;
    // «So'rovingiz bo'yicha buyurtma ochildi» — faqat mijoz O'ZI so'rov
    // yuborgan bo'lsa. Faqat qo'ng'iroq qilgan odamga bu gap tushunarsiz.
    if (
      pending.some((r) =>
        CUSTOMER_SUBMITTED_SOURCES.includes(r.source as never),
      )
    ) {
      await this.notifyCustomerOrderOpened(order);
    }
  }

  // ─── Qayta qo'ng'iroq eslatmasi ──────────────────────────────────────

  /**
   * Belgilangan vaqt kelganda — qayta qo'ng'iroqni belgilagan operatorga
   * (u bo'lmasa — operatorlarga) eslatma. Takrorlanmaydi: claim kaliti
   * vaqtni ham o'z ichiga oladi, ya'ni vaqt ko'chirilsa yangi eslatma.
   */
  @Cron(CronExpression.EVERY_5_MINUTES)
  async callbackReminders(): Promise<void> {
    if (process.env.NODE_ENV === 'test') return;
    try {
      const now = new Date();
      const due = await this.repo.find({
        where: {
          status: 'pending',
          callbackAt: Between(
            new Date(now.getTime() - CALLBACK_REMINDER_WINDOW_MS),
            now,
          ),
        },
      });
      for (const r of due) {
        const key = `orderReqCallback:${r.id}:${r.callbackAt!.getTime()}`;
        if (!(await this.claim(r.companyId, key))) continue;
        const lastBy = [...(r.attemptLog ?? [])]
          .reverse()
          .find((a) => a.result === 'callback')?.byId;
        const ids = lastBy
          ? [lastBy]
          : await this.recipients.byRole(r.companyId, UserRole.OPERATOR);
        const inApp: RoutedNotification[] = ids.map((recipientId) => ({
          recipientId,
          category: NotificationCategory.TASK,
          type: 'order_request_callback',
          title: "Murojaat: qayta qo'ng'iroq vaqti keldi",
          body: [
            r.customerName ? `Mijoz: ${r.customerName}` : null,
            r.customerPhone ? `Tel: ${r.customerPhone}` : null,
          ]
            .filter(Boolean)
            .join(' · '),
          data: {
            requestId: r.id,
            url: '/order-requests',
            msg: 'order_request_callback',
            ...(r.customerName ? { customerName: r.customerName } : {}),
            ...(r.customerPhone ? { phone: r.customerPhone } : {}),
          },
        }));
        if (inApp.length) {
          await this.notifications.deliver(r.companyId, inApp, [], null);
        }
      }
    } catch (err) {
      this.logger.warn(`Qayta qo'ng'iroq eslatmasi: ${String(err)}`);
    }
  }

  // ─── Ichki ───────────────────────────────────────────────────────────

  private notOpen() {
    return new NotFoundException(
      "So'rov topilmadi yoki allaqachon ko'rib chiqilgan",
    );
  }

  private async claim(companyId: string, reminderKey: string) {
    try {
      await this.reminderRepo.insert({ companyId, reminderKey });
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Soxta so'rov bilan YARATILGAN va boshqa izi yo'q mijoz bazadan
   * tozalanadi — aks holda mijozlar ro'yxatida soxta «yangi mijoz» qolardi.
   * Buyurtmasi yoki boshqa so'rovi bo'lsa tegilmaydi. O'chirib bo'lmasa
   * (boshqa jadval bog'langan) — jimgina qoladi, amal yiqilmaydi.
   */
  private async cleanupFakeCustomer(request: CustomerOrderRequest) {
    if (!request.newCustomer || !request.customerId) return;
    const [orders, others] = await Promise.all([
      this.orderRepo.count({ where: { customerId: request.customerId } }),
      this.repo.count({
        where: {
          customerId: request.customerId,
          status: In(['pending', 'converted']),
        },
      }),
    ]);
    if (orders > 0 || others > 0) return;
    try {
      await this.customerRepo.delete({
        id: request.customerId,
        companyId: request.companyId,
      });
    } catch (err) {
      this.logger.warn(
        `Soxta so'rov mijozi o'chirilmadi (${request.customerId}): ${String(err)}`,
      );
    }
  }

  /** Mijozga botda natija haqida xabar (o'z tilida — `meta.textRu`). */
  private async tellCustomer(
    request: CustomerOrderRequest,
    kind: 'no_answer' | 'unreachable' | 'declined',
  ) {
    if (!request.chatId) return;
    const company = await this.companyRepo.findOne({
      where: { id: request.companyId },
      select: ['id', 'name', 'phone', 'customerPhone'],
    });
    const phone =
      company?.customerPhone?.trim() || company?.phone?.trim() || '';
    const texts = {
      no_answer: {
        uz: `Buyurtma so'rovingiz bo'yicha qo'ng'iroq qildik, lekin javob bo'lmadi. Tez orada yana qo'ng'iroq qilamiz${phone ? ` yoki o'zingiz qo'ng'iroq qiling: ${phone}` : ''}.`,
        ru: `Мы звонили по вашей заявке, но не дозвонились. Скоро перезвоним${phone ? ` — или позвоните нам: ${phone}` : ''}.`,
      },
      unreachable: {
        uz: `Sizga bir necha marta qo'ng'iroq qildik, bog'lana olmadik — so'rov yopildi. Qulay paytda «Buyurtma berish» orqali qayta yuboring${phone ? ` yoki qo'ng'iroq qiling: ${phone}` : ''}.`,
        ru: `Мы несколько раз звонили, но не смогли связаться — заявка закрыта. Отправьте новую через «Оформить заказ»${phone ? ` или позвоните: ${phone}` : ''}.`,
      },
      declined: {
        uz: `So'rovingiz yopildi. Kerak bo'lsa, istalgan payt «Buyurtma berish» orqali qayta yuboring — xursand bo'lamiz.`,
        ru: `Ваша заявка закрыта. Если понадобится — отправьте новую через «Оформить заказ», будем рады.`,
      },
    }[kind];
    const card = (text: string) =>
      COPY.notify(
        company?.name ?? null,
        text,
        null,
        notificationEmoji({ topic: 'customer_pickup' }),
      );
    try {
      await this.notifications.deliver(
        request.companyId,
        [],
        [
          {
            channel: NotificationChannel.TELEGRAM,
            topic: 'customer_pickup',
            to: request.chatId,
            text: card(texts.uz),
            meta: { audience: 'customer', textRu: card(texts.ru) },
          },
        ],
      );
    } catch (err) {
      // Xabar yiqilsa natija baribir yozilgan — amalni yiqitmaymiz.
      this.logger.warn(`Mijozga so'rov xabari ketmadi: ${String(err)}`);
    }
  }

  /**
   * Mijoz so'rovi buyurtmaga aylandi — botda xabar. Busiz mijoz so'rovi
   * qayerda ekanini bilmay qolardi (botdagi so'rov kartasi yo'qoladi).
   */
  private async notifyCustomerOrderOpened(order: Order): Promise<void> {
    const chatId = order.customer?.telegramChatId;
    if (!chatId) return;
    const onSite = order.fulfillmentMode === OrderFulfillmentMode.ON_SITE;
    const topic = onSite ? 'customer_onsite_visit' : 'customer_pickup';
    const n = order.orderNumber;
    const company = await this.companyRepo.findOne({
      where: { id: order.companyId },
      select: ['id', 'name'],
    });
    const card = (text: string) =>
      COPY.notify(
        company?.name ?? null,
        text,
        null,
        notificationEmoji({ topic }),
      );
    await this.notifications.deliver(
      order.companyId,
      [],
      [
        {
          channel: NotificationChannel.TELEGRAM,
          topic,
          to: chatId,
          text: card(
            `So'rovingiz bo'yicha № ${n} buyurtma ochildi. Holatini «Buyurtmalarim» da kuzating.`,
          ),
          meta: {
            orderId: order.id,
            orderNumber: n,
            audience: 'customer',
            textRu: card(
              `По вашей заявке оформлен заказ № ${n}. Статус — в «Мои заказы».`,
            ),
          },
        },
      ],
    );
  }

  /** Mijoz tarixi: nechta buyurtma — «yangi yoki doimiy?» savoliga javob. */
  private async customerHistory(
    companyId: string,
    rows: CustomerOrderRequest[],
  ): Promise<Map<string, number>> {
    const ids = [
      ...new Set(rows.map((r) => r.customerId).filter((x): x is string => !!x)),
    ];
    if (!ids.length) return new Map();
    const raw: { customerId: string; n: string }[] = await this.orderRepo
      .createQueryBuilder('o')
      .select('o.customerId', 'customerId')
      .addSelect('COUNT(*)', 'n')
      .where('o.companyId = :companyId', { companyId })
      .andWhere('o.customerId IN (:...ids)', { ids })
      .groupBy('o.customerId')
      .getRawMany();
    return new Map(raw.map((r) => [r.customerId, Number(r.n) || 0]));
  }

  private toView(
    r: CustomerOrderRequest,
    history: Map<string, number>,
    area: Awaited<ReturnType<typeof loadServiceArea>>,
  ) {
    const lat = r.locationLat != null ? Number(r.locationLat) : null;
    const lng = r.locationLng != null ? Number(r.locationLng) : null;
    // Mijoz yuborgan joy xizmat hududidan tashqarida — operator qo'ng'iroqdan
    // OLDIN bilsin (necha km). Joysiz so'rovda hukm yo'q.
    const areaCheck =
      lat != null && lng != null
        ? serviceAreaCheck(area.area, area.center, { lat, lng })
        : null;
    const callingFresh =
      r.callingAt &&
      Date.now() - new Date(r.callingAt).getTime() <
        ORDER_REQUEST_CALLING_MINUTES * 60_000;
    return {
      id: r.id,
      status: r.status,
      source: r.source,
      missedCalls: r.missedCalls ?? 0,
      lastMissedCallAt: r.lastMissedCallAt,
      createdAt: r.createdAt,
      fulfillmentMode: r.fulfillmentMode,
      services: r.services ?? [],
      location:
        lat != null &&
        lng != null &&
        Number.isFinite(lat) &&
        Number.isFinite(lng)
          ? { lat, lng }
          : null,
      outsideAreaKm: areaCheck?.outside ? areaCheck.distanceKm : null,
      addressText: r.addressText,
      preferredWhen: r.preferredWhen,
      comment: r.comment,
      note: r.rejectReason,
      declineReason: r.declineReason,
      attempts: r.attempts,
      maxAttempts: ORDER_REQUEST_MAX_ATTEMPTS,
      attemptLog: r.attemptLog ?? [],
      callbackAt: r.callbackAt,
      calling:
        callingFresh && r.callingBy
          ? {
              id: r.callingBy.id,
              fullName: r.callingBy.fullName,
              at: r.callingAt,
            }
          : null,
      blockedUntil:
        r.blockedUntil && r.blockedUntil.getTime() > Date.now()
          ? r.blockedUntil
          : null,
      handledAt: r.handledAt,
      handledBy: r.handledBy
        ? { id: r.handledBy.id, fullName: r.handledBy.fullName }
        : null,
      order: r.order
        ? { id: r.order.id, orderNumber: r.order.orderNumber }
        : null,
      customer: {
        id: r.customer?.id ?? null,
        fullName: r.customer?.fullName ?? r.customerName ?? '',
        phoneNumber: r.customer?.phoneNumber ?? r.customerPhone ?? '',
        address: r.customer?.address ?? null,
        isNew: r.newCustomer,
        /** Mijoz yozuvi o'chirilgan (soxta so'rov tozalangan). */
        removed: !r.customer && r.source !== 'missed_call',
        /**
         * Notanish raqamdan javobsiz qo'ng'iroq — odam hali bazada yo'q
         * (mijoz faqat «Kelishildi» da yaratiladi).
         */
        unknown: !r.customer && r.source === 'missed_call',
        ordersCount: r.customerId ? (history.get(r.customerId) ?? 0) : 0,
        debt: r.customer ? Number(r.customer.debtBalance) || 0 : 0,
      },
    };
  }
}
