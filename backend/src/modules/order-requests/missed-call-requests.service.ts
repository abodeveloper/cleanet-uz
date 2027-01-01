import { Injectable, Logger } from '@nestjs/common';
import {
  campaignForCalledNumber,
  sourceForChannel,
  type AttributedCampaign,
} from '../marketing/marketing-attribution';
import { Cron, CronExpression } from '@nestjs/schedule';
import { DataSource, type EntityManager } from 'typeorm';
import { CustomerSource, NotificationCategory } from '../../common/enums';
import { Customer } from '../../entities/customer.entity';
import { CustomerOrderRequest } from '../../entities/customer-order-request.entity';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import { NotificationsService } from '../notifications/notifications.service';
import type { RoutedNotification } from '../notifications/notification.types';
import { normalizeUzPhone } from '../telegram-bot/telegram.types';
import { phoneMatchKey } from '../telephony/phone-match.util';
import {
  ANSWERED_CALL_MIN_SECONDS,
  ANSWERED_CALL_SETTLE_MINUTES,
  ANSWERED_CALL_WINDOW_MINUTES,
  MISSED_CALL_BATCH,
  MISSED_CALL_SETTLE_MINUTES,
  MISSED_CALL_WINDOW_MINUTES,
} from './missed-call-rules';

type MissedCallRow = {
  id: string;
  company_id: string;
  caller_number: string;
  callee_number: string | null;
  customer_id: string | null;
  ended_at: Date;
  /** Javob bergan operator (faqat javob berilgan qo'ng'iroqda). */
  operator_id?: string | null;
};

type Created = {
  companyId: string;
  requestId: string;
  customerId: string | null;
  /** Ismi ma'lum bo'lsa (bazada oldindan bor odam). */
  customerName: string | null;
  phone: string;
  /**
   * Shu odamning ochiq murojaati allaqachon bor edi — yangisi ochilmadi,
   * lekin u YANA qo'ng'iroq qildi (2026-11-21): mas'ulga (yo'q bo'lsa
   * operatorlarga) xabar. Ilgari faqat hisoblagich oshardi va mijoz ikkinchi
   * marta qo'ng'iroq qilganini hech kim bilmasdi.
   */
  repeat?: { ownerId: string | null; missedCalls: number };
};

type FoundCustomer = Pick<
  Customer,
  'id' | 'fullName' | 'phoneNumber' | 'nameUnknown'
>;

/**
 * Javobsiz kiruvchi qo'ng'iroq → so'rovlar navbati.
 *
 * Ilgari Zadarma javobsiz qo'ng'iroqni `missed` deb yozardi-yu, undan hech
 * qanday ish chiqmasdi — qayta qo'ng'iroq faqat operatorning xotirasiga
 * bog'liq edi. Endi har daqiqada:
 * - `MISSED_CALL_SETTLE_MINUTES` dan eski (odam darrov qayta qo'ng'iroq qilib
 *   ulangan bo'lsa ish ochilmasin) va `MISSED_CALL_WINDOW_MINUTES` dan yangi
 *   (tarixdan tiklangan eski qo'ng'iroq bugun ish bo'lib chiqmasin)
 *   javobsiz kiruvchi qo'ng'iroqlar olinadi;
 * - keyin shu raqam bilan JAVOB berilgan qo'ng'iroq bo'lsa (u qayta
 *   qo'ng'iroq qildi yoki operator o'zi qo'ng'iroq qildi) — ish yo'q;
 * - xodim va korxonaning o'z raqamlari o'tkaziladi;
 * - raqamda ochiq so'rov bo'lsa (botdan ham) — o'shanga qo'shiladi
 *   (`missed_calls` + 1) va mas'ulga «yana qo'ng'iroq qildi» xabari; aks holda yangi so'rov
 *   (`source = 'missed_call'`) va operatorlarga xabar.
 *
 * Notanish raqam ODAM sifatida SAQLANADI (2026-11-19, rahbar qarori:
 * qiziqqan odam yo'qolmasin): ismi noma'lum (`name_unknown`, ism o'rnida
 * raqam), manbasi `phone`, bosqichi buyurtmasiz — «Qiziqqan». So'rov
 * `new_customer = true` bilan — «Soxta» natijasi uni o'chiradi (spam bazada
 * qolmasin). Qo'ng'iroq `order_request_id` bilan ATOMAR egallanadi — qayta
 * urinishda ikki marta sanalmaydi.
 */
@Injectable()
export class MissedCallRequestsService {
  private readonly logger = new Logger(MissedCallRequestsService.name);
  private running = false;

  constructor(
    private readonly dataSource: DataSource,
    private readonly notifications: NotificationsService,
    private readonly recipients: NotificationRecipientsService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async tick(): Promise<void> {
    if (process.env.NODE_ENV === 'test' || this.running) return;
    this.running = true;
    try {
      await this.sweep();
      await this.sweepAnswered();
    } catch (err) {
      this.logger.warn(`Javobsiz qo'ng'iroqlar: ${String(err)}`);
    } finally {
      this.running = false;
    }
  }

  /** Bir yurish. Test va qo'lda chaqirish uchun ochiq. */
  async sweep(now = new Date()): Promise<number> {
    const calls = await this.dueCalls(now);
    if (!calls.length) return 0;
    const ignored = await this.ignoredNumbers([
      ...new Set(calls.map((c) => c.company_id)),
    ]);
    let handled = 0;
    for (const call of calls) {
      const key = phoneMatchKey(call.caller_number);
      if (!key) continue;
      if (ignored.get(call.company_id)?.has(key)) continue;
      try {
        const created = await this.attach(call, key);
        handled += 1;
        if (created) await this.notify(created);
      } catch (err) {
        // Bitta qo'ng'iroq yiqilsa qolganlari to'xtamaydi; u bog'lanmagan
        // qoladi va keyingi daqiqada qayta uriniladi.
        this.logger.warn(
          `Javobsiz qo'ng'iroq ${call.id} so'rovga yozilmadi: ${String(err)}`,
        );
      }
    }
    return handled;
  }

  /**
   * Javob berilgan, natijasi YOZILMAGAN kiruvchi qo'ng'iroqlar → murojaat
   * (`source = 'call'`, birinchi bog'lanish bo'sh — «Javob kutmoqda» da
   * turadi, mas'ul — javob bergan operator). «Yozilgan» = qo'ng'iroq
   * boshlanganidan keyin shu odamning murojaatiga natija yozilgan yoki
   * buyurtma ochilgan. Odamda ochiq murojaat bo'lsa — faqat bog'lanadi.
   */
  async sweepAnswered(now = new Date()): Promise<number> {
    const calls = await this.dueAnsweredCalls(now);
    if (!calls.length) return 0;
    const ignored = await this.ignoredNumbers([
      ...new Set(calls.map((c) => c.company_id)),
    ]);
    let handled = 0;
    for (const call of calls) {
      const key = phoneMatchKey(call.caller_number);
      if (!key || ignored.get(call.company_id)?.has(key)) continue;
      try {
        await this.attachAnswered(call, key);
        handled += 1;
      } catch (err) {
        this.logger.warn(
          `Javob berilgan qo'ng'iroq ${call.id} murojaatga yozilmadi: ${String(err)}`,
        );
      }
    }
    return handled;
  }

  private async dueAnsweredCalls(now: Date): Promise<MissedCallRow[]> {
    const settleBefore = new Date(
      now.getTime() - ANSWERED_CALL_SETTLE_MINUTES * 60_000,
    );
    const windowFrom = new Date(
      now.getTime() - ANSWERED_CALL_WINDOW_MINUTES * 60_000,
    );
    const phone = (col: string) =>
      `RIGHT(regexp_replace(COALESCE(${col}, ''), '\\D', '', 'g'), 9)`;
    return this.dataSource.query(
      `SELECT c.id, c.company_id, c.caller_number, c.callee_number, c.customer_id,
              c.ended_at, c.operator_id
         FROM telephony_calls c
         JOIN companies co ON co.id = c.company_id
        WHERE co.telephony_enabled = true
          AND co.is_active = true
          AND c.direction = 'incoming'
          AND c.status = 'answered'
          AND c.order_request_id IS NULL
          AND c.duration_sec >= ${ANSWERED_CALL_MIN_SECONDS}
          AND c.ended_at BETWEEN $1 AND $2
          AND length(regexp_replace(COALESCE(c.caller_number, ''), '\\D', '', 'g')) >= 9
          AND NOT EXISTS (
            SELECT 1 FROM customer_order_requests r
             WHERE r.company_id = c.company_id
               AND (r.handled_at >= c.started_at
                    OR (r.first_contact_at >= c.started_at AND r.created_at >= c.started_at))
               AND (r.customer_id = c.customer_id
                    OR ${phone('r.customer_phone')} = ${phone('c.caller_number')})
          )
          AND NOT EXISTS (
            SELECT 1 FROM orders o
             WHERE o.company_id = c.company_id
               AND o.customer_id = c.customer_id
               AND o.created_at >= c.started_at
          )
        ORDER BY c.ended_at ASC
        LIMIT ${MISSED_CALL_BATCH}`,
      [windowFrom, settleBefore],
    );
  }

  private attachAnswered(call: MissedCallRow, key: string): Promise<void> {
    return this.dataSource.transaction(async (manager) => {
      await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        `bot-request:${call.company_id}:${key}`,
      ]);
      const still: { id: string }[] = await manager.query(
        `SELECT id FROM telephony_calls
          WHERE id = $1 AND order_request_id IS NULL FOR UPDATE`,
        [call.id],
      );
      if (!still.length) return;
      let customer = await this.findCustomer(
        manager,
        call.company_id,
        call.customer_id,
        key,
      );
      const open = await this.findOpenRequest(
        manager,
        call.company_id,
        customer?.id ?? null,
        key,
      );
      // Reklama raqamiga qo'ng'iroq — ochiq murojaat ham shu reklamaniki.
      const campaign = await campaignForCalledNumber(
        manager,
        call.company_id,
        call.callee_number,
      );
      let requestId: string;
      if (open) {
        requestId = open.id;
        if (campaign) {
          await manager.query(
            `UPDATE customer_order_requests SET campaign_id = $2
              WHERE id = $1 AND campaign_id IS NULL`,
            [open.id, campaign.id],
          );
        }
      } else {
        const canonical = normalizeUzPhone(call.caller_number);
        let isNew = false;
        if (!customer && canonical) {
          customer = await this.createUnknownPerson(
            manager,
            call.company_id,
            canonical,
            campaign,
          );
          isNew = true;
        }
        const row = await manager.save(
          manager.create(CustomerOrderRequest, {
            companyId: call.company_id,
            customerId: customer?.id ?? null,
            customerName:
              customer && !customer.nameUnknown ? customer.fullName : null,
            customerPhone:
              customer?.phoneNumber ?? canonical ?? call.caller_number,
            chatId: null,
            source: 'call',
            channel: 'call',
            status: 'pending',
            newCustomer: isNew,
            services: [],
            preferredWhen: 'agree',
            ownerId: call.operator_id ?? null,
            campaignId: campaign?.id ?? null,
            createdAt: call.ended_at,
          }),
        );
        requestId = row.id;
      }
      await manager.query(
        `UPDATE telephony_calls SET order_request_id = $2
          WHERE id = $1 AND order_request_id IS NULL`,
        [call.id, requestId],
      );
    });
  }

  private async dueCalls(now: Date): Promise<MissedCallRow[]> {
    const settleBefore = new Date(
      now.getTime() - MISSED_CALL_SETTLE_MINUTES * 60_000,
    );
    const windowFrom = new Date(
      now.getTime() - MISSED_CALL_WINDOW_MINUTES * 60_000,
    );
    return this.dataSource.query(
      `SELECT c.id, c.company_id, c.caller_number, c.callee_number, c.customer_id, c.ended_at
         FROM telephony_calls c
         JOIN companies co ON co.id = c.company_id
        WHERE co.telephony_enabled = true
          AND co.is_active = true
          AND c.direction = 'incoming'
          AND c.status = 'missed'
          AND c.order_request_id IS NULL
          AND c.ended_at BETWEEN $1 AND $2
          AND length(regexp_replace(COALESCE(c.caller_number, ''), '\\D', '', 'g')) >= 9
          AND NOT EXISTS (
            SELECT 1 FROM telephony_calls l
             WHERE l.company_id = c.company_id
               AND l.status = 'answered'
               AND l.started_at > c.started_at
               AND RIGHT(regexp_replace(
                     CASE WHEN l.direction = 'outgoing' THEN l.callee_number
                          ELSE l.caller_number END, '\\D', '', 'g'), 9)
                 = RIGHT(regexp_replace(c.caller_number, '\\D', '', 'g'), 9)
          )
        ORDER BY c.ended_at ASC
        LIMIT ${MISSED_CALL_BATCH}`,
      [windowFrom, settleBefore],
    );
  }

  /**
   * Xodimlar va korxonaning o'z raqamlari — ulardan javobsiz qo'ng'iroq
   * mijoz murojaati emas (haydovchi sexga qo'ng'iroq qildi).
   */
  private async ignoredNumbers(
    companyIds: string[],
  ): Promise<Map<string, Set<string>>> {
    const rows: { company_id: string; phone: string | null }[] =
      await this.dataSource.query(
        `SELECT company_id, phone FROM users WHERE company_id = ANY($1)
         UNION ALL
         SELECT id, phone FROM companies WHERE id = ANY($1)
         UNION ALL
         SELECT id, customer_phone FROM companies WHERE id = ANY($1)`,
        [companyIds],
      );
    const map = new Map<string, Set<string>>();
    for (const r of rows) {
      const key = phoneMatchKey(r.phone);
      if (!key) continue;
      const set = map.get(r.company_id) ?? new Set<string>();
      set.add(key);
      map.set(r.company_id, set);
    }
    return map;
  }

  /** Qo'ng'iroqni so'rovga yozadi; YANGI so'rov ochilgan bo'lsa — ma'lumoti. */
  private attach(call: MissedCallRow, key: string): Promise<Created | null> {
    return this.dataSource.transaction(async (manager) => {
      // Botdagi `submit` bilan BIR qulf: bir raqamdan bir vaqtda ikki
      // so'rov ochilmasin.
      await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        `bot-request:${call.company_id}:${key}`,
      ]);
      const still: { id: string }[] = await manager.query(
        `SELECT id FROM telephony_calls
          WHERE id = $1 AND order_request_id IS NULL FOR UPDATE`,
        [call.id],
      );
      if (!still.length) return null;

      let customer = await this.findCustomer(
        manager,
        call.company_id,
        call.customer_id,
        key,
      );
      const open = await this.findOpenRequest(
        manager,
        call.company_id,
        customer?.id ?? null,
        key,
      );

      // Reklama raqamiga qo'ng'iroq — murojaat shu reklamaniki.
      const campaign = await campaignForCalledNumber(
        manager,
        call.company_id,
        call.callee_number,
      );

      let requestId: string;
      let created: Created | null = null;
      if (open) {
        requestId = open.id;
        await manager.query(
          `UPDATE customer_order_requests
              SET missed_calls = missed_calls + 1,
                  last_missed_call_at = GREATEST(COALESCE(last_missed_call_at, $2), $2),
                  campaign_id = COALESCE(campaign_id, $3),
                  updated_at = now()
            WHERE id = $1`,
          [open.id, call.ended_at, campaign?.id ?? null],
        );
        const phone =
          customer?.phoneNumber ??
          normalizeUzPhone(call.caller_number) ??
          call.caller_number;
        created = {
          companyId: call.company_id,
          requestId: open.id,
          customerId: customer?.id ?? null,
          customerName:
            customer && !customer.nameUnknown ? customer.fullName : null,
          phone,
          repeat: {
            ownerId: open.owner_id,
            missedCalls: (Number(open.missed_calls) || 0) + 1,
          },
        };
      } else {
        const canonical = normalizeUzPhone(call.caller_number);
        let isNew = false;
        if (!customer && canonical) {
          customer = await this.createUnknownPerson(
            manager,
            call.company_id,
            canonical,
            campaign,
          );
          isNew = true;
        }
        const phone = customer?.phoneNumber ?? canonical ?? call.caller_number;
        const knownName =
          customer && !customer.nameUnknown ? customer.fullName : null;
        const row = await manager.save(
          manager.create(CustomerOrderRequest, {
            companyId: call.company_id,
            customerId: customer?.id ?? null,
            customerName: knownName,
            customerPhone: phone,
            chatId: null,
            source: 'missed_call',
            status: 'pending',
            newCustomer: isNew,
            services: [],
            preferredWhen: 'agree',
            missedCalls: 1,
            lastMissedCallAt: call.ended_at,
            campaignId: campaign?.id ?? null,
            // Kutish qo'ng'iroq PAYTIDAN sanaladi, tizim ko'rgan paytdan emas.
            createdAt: call.ended_at,
          }),
        );
        requestId = row.id;
        created = {
          companyId: call.company_id,
          requestId: row.id,
          customerId: customer?.id ?? null,
          customerName: knownName,
          phone,
        };
      }
      await manager.query(
        `UPDATE telephony_calls SET order_request_id = $2
          WHERE id = $1 AND order_request_id IS NULL`,
        [call.id, requestId],
      );
      return created;
    });
  }

  /**
   * Notanish raqam — ismsiz odam. Cron'da tenant konteksti yo'q, shuning
   * uchun `CustomersService.create` emas, shu tranzaksiyaning o'zida
   * (raqam qulfi ostida — ikki qo'ng'iroq ikki odam yaratmaydi).
   */
  private async createUnknownPerson(
    manager: EntityManager,
    companyId: string,
    phone: string,
    campaign: AttributedCampaign | null,
  ): Promise<FoundCustomer> {
    const saved = await manager.save(
      manager.create(Customer, {
        companyId,
        fullName: phone,
        nameUnknown: true,
        phoneNumber: phone,
        // Reklama raqamiga qo'ng'iroq qilgan bo'lsa — reklama kanali.
        source: campaign
          ? sourceForChannel(campaign.channel)
          : CustomerSource.PHONE,
        sourceNote: campaign ? campaign.name.slice(0, 255) : null,
        campaignId: campaign?.id ?? null,
      }),
    );
    return {
      id: saved.id,
      fullName: saved.fullName,
      phoneNumber: saved.phoneNumber,
      nameUnknown: true,
    };
  }

  private async findCustomer(
    manager: EntityManager,
    companyId: string,
    customerId: string | null,
    key: string,
  ): Promise<FoundCustomer | null> {
    // Qo'ng'iroq paytida topilmagan mijoz keyin yaratilgan bo'lishi mumkin —
    // raqam bo'yicha qayta izlanadi.
    const rows: {
      id: string;
      full_name: string;
      phone_number: string;
      name_unknown: boolean;
    }[] = await manager.query(
      `SELECT id, full_name, phone_number, name_unknown FROM customers
          WHERE company_id = $1
            AND (id = $2
              OR RIGHT(regexp_replace(phone_number, '\\D', '', 'g'), 9) = $3
              OR (phone_number2 IS NOT NULL
                  AND RIGHT(regexp_replace(phone_number2, '\\D', '', 'g'), 9) = $3))
          ORDER BY (id = $2) DESC NULLS LAST
          LIMIT 1`,
      [companyId, customerId, key],
    );
    const r = rows[0];
    return r
      ? {
          id: r.id,
          fullName: r.full_name,
          phoneNumber: r.phone_number,
          nameUnknown: r.name_unknown,
        }
      : null;
  }

  /** Raqamning ochiq so'rovi — har qanday manbadan (botdagi so'rov ham). */
  private async findOpenRequest(
    manager: EntityManager,
    companyId: string,
    customerId: string | null,
    key: string,
  ): Promise<{
    id: string;
    owner_id: string | null;
    missed_calls: number;
  } | null> {
    const rows: {
      id: string;
      owner_id: string | null;
      missed_calls: number;
    }[] = await manager.query(
      `SELECT id, owner_id, missed_calls FROM customer_order_requests
        WHERE company_id = $1 AND status = 'pending'
          AND (customer_id = $2
            OR RIGHT(regexp_replace(COALESCE(customer_phone, ''), '\\D', '', 'g'), 9) = $3)
        ORDER BY created_at ASC
        LIMIT 1`,
      [companyId, customerId, key],
    );
    return rows[0] ?? null;
  }

  private async notify(c: Created): Promise<void> {
    // Mas'ul bor — faqat unga; yangi murojaatda rahbar va menejer kuzatadi.
    // Takror qo'ng'iroq — faqat bajaruvchiga (rahbarga shovqin bo'lardi).
    const { doers, watchers } = await this.recipients.forLead(
      c.companyId,
      c.repeat?.ownerId ?? null,
      { watch: !c.repeat },
    );
    const base = {
      category: NotificationCategory.TASK,
      type: 'missed_call_request',
      title: c.repeat
        ? `Mijoz yana qo'ng'iroq qildi — ${c.repeat.missedCalls}-marta, javob berilmadi`
        : "Javobsiz qo'ng'iroq — qayta qo'ng'iroq qiling",
      body: [
        c.customerName ? `Mijoz: ${c.customerName}` : null,
        `Tel: ${c.phone}`,
        c.repeat ? "Qayta qo'ng'iroq qiling" : null,
      ]
        .filter(Boolean)
        .join(' · '),
      data: {
        requestId: c.requestId,
        url: `/order-requests?id=${c.requestId}`,
        msg: c.repeat
          ? 'missed_call_request_again'
          : c.customerName
            ? 'missed_call_request'
            : 'missed_call_request_new',
        ...(c.repeat ? { count: c.repeat.missedCalls } : {}),
        phone: c.phone,
        ...(c.customerId ? { customerId: c.customerId } : {}),
        ...(c.customerName ? { customerName: c.customerName } : {}),
      },
    } satisfies Omit<RoutedNotification, 'recipientId'>;
    const inApp: RoutedNotification[] = [
      ...doers.map((recipientId) => ({ recipientId, ...base })),
      ...watchers.map((recipientId) => ({ recipientId, ...base, watch: true })),
    ];
    if (inApp.length) {
      try {
        await this.notifications.deliver(c.companyId, inApp, [], null);
      } catch (err) {
        // So'rov allaqachon yozilgan — xabar yiqilsa ham u navbatda turadi.
        this.logger.warn(`Javobsiz qo'ng'iroq xabari ketmadi: ${String(err)}`);
      }
    }
  }
}
