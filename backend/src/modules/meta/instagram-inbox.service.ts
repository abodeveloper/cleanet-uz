import { Injectable, Logger } from '@nestjs/common';
import { campaignForAd } from '../marketing/marketing-attribution';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository, type EntityManager } from 'typeorm';
import { NotificationCategory } from '../../common/enums';
import { CompanyInstagramAccount } from '../../entities/company-instagram-account.entity';
import { CustomerOrderRequest } from '../../entities/customer-order-request.entity';
import { InstagramMessage } from '../../entities/instagram-message.entity';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import { NotificationsService } from '../notifications/notifications.service';
import type { RoutedNotification } from '../notifications/notification.types';
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import { InstagramAiAgentService } from './instagram-ai-agent.service';
import { MetaGraphClient } from './meta-graph.client';
import {
  parseInstagramMessages,
  parseInstagramReads,
  type InstagramInbound,
} from './meta-webhook-rules';

/** Bitta murojaatda shu daqiqadan tez-tez kelgan xabar uchun qayta xabar yo'q. */
const MESSAGE_NOTIFY_GAP_MINUTES = 10;

type Stored = {
  companyId: string;
  requestId: string | null;
  created: boolean;
  /** Xabar kelgan murojaatning oldingi kiruvchi xabari (xabar oralig'i uchun). */
  previousInboundAt: Date | null;
  /** Murojaat mas'uli — davom xabari faqat unga (`forLead`). */
  ownerId: string | null;
  customerName: string | null;
};

/**
 * Instagram Direct → «Murojaatlar».
 *
 * Korxona FAQAT `entry.id` (Instagram hisobi) bo'yicha topiladi — ochiq
 * marshrutda tenant yo'q. Har xabar bitta tranzaksiyada, yuboruvchi
 * bo'yicha qulf ostida: xabar `mid` bilan yoziladi (Meta qayta yuborsa
 * takror yozilmaydi) va odamning BITTA ochiq murojaatiga bog'lanadi
 * (yo'q bo'lsa `source = 'instagram'` bilan ochiladi).
 *
 * Instagram yuboruvchisida TELEFON yo'q, `customers.phone_number` esa
 * majburiy — shuning uchun murojaat odamsiz ochiladi; operator raqamni
 * yozganda odam bazaga qo'shiladi yoki topiladi (`OrderRequestsService`).
 * Shu IGSID ilgari odamga bog'langan bo'lsa — o'sha odam darrov qo'yiladi.
 *
 * Graph chaqiruvi (ism/username) tranzaksiyadan KEYIN va majburiy emas:
 * Meta javob bermasa ham xabar yo'qolmaydi.
 */
@Injectable()
export class InstagramInboxService {
  private readonly logger = new Logger(InstagramInboxService.name);

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(CompanyInstagramAccount)
    private readonly accounts: Repository<CompanyInstagramAccount>,
    private readonly graph: MetaGraphClient,
    private readonly platform: PlatformSettingsService,
    private readonly notifications: NotificationsService,
    private readonly recipients: NotificationRecipientsService,
    private readonly agent: InstagramAiAgentService,
  ) {
    // Agent sotuv murojaatini aniqlaganda «yangi murojaat» xabari shu yerdan
    // (bitta matn — `notify`). Testdagi soxta agentda bu usul yo'q.
    this.agent.setLeadNotifier?.((r) => this.notifyNewLead(r));
  }

  /** Webhook tanasi — qaytaradi: yozilgan yangi xabarlar soni. */
  async handleWebhook(body: unknown): Promise<number> {
    let stored = 0;
    for (const msg of parseInstagramMessages(body)) {
      const account = await this.accounts.findOne({
        where: { igAccountId: msg.igAccountId, disconnectedAt: IsNull() },
        select: ['id', 'companyId', 'igAccountId'],
      });
      if (!account) {
        // Meta panelidagi «Test» namunasi va uzilgan hisob — jim o'tiladi.
        this.logger.log(`Instagram: noma'lum hisob ${msg.igAccountId}`);
        continue;
      }
      const result = await this.dataSource.transaction((m) =>
        this.store(m, account.companyId, msg),
      );
      if (!result) continue;
      stored += 1;
      await this.afterStore(account, msg, result);
    }
    for (const read of parseInstagramReads(body)) {
      await this.markRead(read).catch((err) =>
        this.logger.warn(`Instagram: «ko'rildi» yozilmadi — ${String(err)}`),
      );
    }
    return stored;
  }

  /**
   * «Ko'rildi»: shu xabar (yoki hodisa vaqti) gacha bizning chiquvchi
   * xabarlarimiz o'qilgan. Korxona `entry.id` (hisob) orqali — tenant yo'q.
   */
  private async markRead(read: {
    igAccountId: string;
    igsid: string;
    mid: string | null;
    at: Date;
  }): Promise<void> {
    await this.dataSource.query(
      `UPDATE instagram_messages m
          SET read_at = $4
        WHERE m.ig_account_id = $1 AND m.igsid = $2
          AND m.direction = 'out' AND m.read_at IS NULL
          AND m.sent_at <= COALESCE(
                (SELECT sent_at FROM instagram_messages WHERE mid = $3),
                $4)`,
      [read.igAccountId, read.igsid, read.mid, read.at],
    );
  }

  private async store(
    m: EntityManager,
    companyId: string,
    msg: InstagramInbound,
  ): Promise<Stored | null> {
    await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
      `ig:${companyId}:${msg.igAccountId}:${msg.igsid}`,
    ]);
    // AI javobimizning echo'si — operator yozgani emas (aks holda AI o'z
    // javobidan keyin «operator yozdi» deb jim bo'lib qolardi).
    const byAi =
      msg.echo && this.agent.isOwnEcho(msg.igAccountId, msg.igsid, msg.text);
    const inserted: { id: string }[] = await m.query(
      `INSERT INTO instagram_messages
         (company_id, mid, ig_account_id, igsid, direction, text, attachments, sent_at, by_ai)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9)
       ON CONFLICT (mid) DO NOTHING
       RETURNING id`,
      [
        companyId,
        msg.mid,
        msg.igAccountId,
        msg.igsid,
        msg.echo ? 'out' : 'in',
        msg.text,
        JSON.stringify(msg.attachments),
        msg.sentAt,
        byAi,
      ],
    );
    const messageId = inserted[0]?.id;
    if (!messageId) return null;

    const repo = m.getRepository(CustomerOrderRequest);
    let request = await repo.findOne({
      where: {
        companyId,
        status: 'pending',
        instagramSenderId: msg.igsid,
        instagramAccountId: msg.igAccountId,
      },
      order: { createdAt: 'ASC' },
    });
    let previousInboundAt: Date | null = null;
    let created = false;

    if (request) {
      const prev: { sent_at: Date }[] = await m.query(
        `SELECT sent_at FROM instagram_messages
          WHERE request_id = $1 AND direction = 'in'
          ORDER BY sent_at DESC LIMIT 1`,
        [request.id],
      );
      previousInboundAt = prev[0]?.sent_at ?? null;
    } else if (!msg.echo) {
      // Shu odam ilgari raqami bilan bog'langan bo'lsa — o'sha odam.
      const known: {
        customer_id: string;
        full_name: string;
        phone_number: string;
        unsure: boolean;
      }[] = await m.query(
        // «Shu odammi?» javobsiz qolib murojaat yopilgan bo'lsa — savol yangi
        // murojaatga ham o'tadi: aks holda begona raqam yozgan kishi keyingi
        // safar tasdiqlangan bo'lib, AI unga o'sha odamning qarzini aytardi.
        `SELECT r.customer_id, c.full_name, c.phone_number,
                NOT EXISTS (SELECT 1 FROM customer_order_requests k
                             WHERE k.company_id = r.company_id AND k.customer_id = r.customer_id
                               AND k.instagram_sender_id = r.instagram_sender_id
                               AND (NOT k.customer_match_check OR k.status = 'converted')) AS unsure
             FROM customer_order_requests r
             JOIN customers c ON c.id = r.customer_id
            WHERE r.company_id = $1 AND r.instagram_sender_id = $2
              AND r.customer_id IS NOT NULL
            ORDER BY r.created_at DESC LIMIT 1`,
        [companyId, msg.igsid],
      );
      const person = known[0];
      // Bitta odam — bitta murojaat: shu odamning boshqa kanaldagi ochiq
      // murojaati (Telegram, qo'ng'iroq) bo'lsa yozishma o'shanga qo'shiladi.
      const open =
        person && !person.unsure
          ? await repo.findOne({
              where: {
                companyId,
                customerId: person.customer_id,
                status: 'pending',
                instagramSenderId: IsNull(),
              },
              order: { createdAt: 'DESC' },
            })
          : null;
      if (open) {
        await repo.update(
          { id: open.id },
          { instagramSenderId: msg.igsid, instagramAccountId: msg.igAccountId },
        );
        request = open;
      } else {
        request = await repo.save(
          repo.create({
            companyId,
            source: 'instagram',
            status: 'pending',
            instagramSenderId: msg.igsid,
            instagramAccountId: msg.igAccountId,
            customerId: person?.customer_id ?? null,
            customerName: person?.full_name ?? null,
            customerPhone: person?.phone_number ?? null,
            customerMatchCheck: person?.unsure ?? false,
            newCustomer: false,
            services: [],
            preferredWhen: 'agree',
          }),
        );
        created = true;
        // Shu odamning murojaatsiz yozishmasi (AI o'zi hal qilgan savol —
        // murojaat o'chirilgan edi) — operator suhbatni boshidan ko'rsin.
        await m.query(
          `UPDATE instagram_messages SET request_id = $1
            WHERE company_id = $2 AND ig_account_id = $3 AND igsid = $4
              AND request_id IS NULL AND sent_at > now() - interval '7 days'`,
          [request.id, companyId, msg.igAccountId, msg.igsid],
        );
      }
    }

    if (request) {
      await m.query(
        `UPDATE instagram_messages SET request_id = $1 WHERE id = $2`,
        [request.id, messageId],
      );
      // Reklamadan kelgan Direct — reklama ID si va (tanilsa) reklama.
      // Murojaatning reklamasi bo'lsa o'zgarmaydi; odamga faqat birinchisi.
      if (msg.adId || msg.adRef) {
        const campaign = await campaignForAd(
          m,
          companyId,
          msg.adId ?? null,
          msg.adRef ?? null,
        );
        await m.query(
          `UPDATE customer_order_requests
              SET ad_id = COALESCE(ad_id, $2),
                  campaign_id = COALESCE(campaign_id, $3)
            WHERE id = $1`,
          [request.id, msg.adId ?? null, campaign?.id ?? null],
        );
        if (campaign && request.customerId) {
          await m.query(
            // Faqat hali mijoz bo'lmagan odam: eski mijozni reklamaga yozish
            // «reklama yangi mijoz olib keldi» degan yolg'on bo'lardi.
            `UPDATE customers SET campaign_id = $3
              WHERE id = $1 AND company_id = $2 AND campaign_id IS NULL
                AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = $1
                                  AND o.status <> 'cancelled')`,
            [request.customerId, companyId, campaign.id],
          );
        }
      }
      // Korxona Instagram ilovasidan javob yozgan — bu ham gaplashish va
      // «Operator kerak» hal bo'ldi.
      if (msg.echo && !byAi) {
        await repo.update(
          { id: request.id },
          {
            aiHandoffAt: null,
            aiHandoffReason: null,
            ...(request.firstContactAt ? {} : { firstContactAt: msg.sentAt }),
          },
        );
      }
    }
    return {
      companyId,
      requestId: request?.id ?? null,
      created,
      previousInboundAt,
      ownerId: request?.ownerId ?? null,
      customerName: request?.customerName ?? null,
    };
  }

  private async afterStore(
    account: Pick<CompanyInstagramAccount, 'id' | 'companyId' | 'igAccountId'>,
    msg: InstagramInbound,
    stored: Stored,
  ): Promise<void> {
    if (msg.echo || !stored.requestId) return;
    let name = stored.customerName;
    let username: string | null = null;
    if (stored.created) {
      const profile = await this.profile(account.id, msg.igsid);
      username = profile.username;
      const repo = this.dataSource.getRepository(CustomerOrderRequest);
      await repo.update(
        { id: stored.requestId },
        {
          instagramUsername: profile.username,
          instagramProfilePic: profile.profilePic,
          instagramProfileAt: new Date(),
          ...(name ? {} : { customerName: profile.name ?? profile.username }),
        },
      );
      name = name ?? profile.name ?? profile.username;
    }
    // Raqam / raqam tuzatishi — AI javobidan qat'i nazar (operator olgan
    // murojaatda AI jim, raqam esa baribir yangilansin).
    await this.agent.syncPhone?.(stored.requestId, msg.text).catch(() => false);
    // AI javob beradi (4 soniya kutib, ketma-ket xabarlarga bitta javob).
    this.agent.schedule(stored.requestId);
    // Yangi murojaat + AI yoqiq + matn bor — «yangi murojaat» xabarini AI
    // javobidan keyin agent beradi, faqat sotuv qiziqishi bo'lsa (Telegram
    // bilan bir qoida, `leadNeedOf`); odam kerak bo'lsa — `handOff` xabari.
    // AI o'zi hal qilgan xizmat savolida murojaat o'chiriladi, xabar yo'q.
    if (
      stored.created &&
      msg.text?.trim() &&
      (await this.agent.enabled?.(stored.companyId))
    ) {
      return;
    }
    // AI suhbatni olib borayotganda «mijoz yana yozdi» xabari ketmaydi:
    // operator yozsa AI jim bo'ladi. Yangi murojaat xabari esa doim boradi.
    if (!stored.created && (await this.agent.handlesAlone(stored.requestId))) {
      return;
    }
    const gapOk =
      !stored.previousInboundAt ||
      msg.sentAt.getTime() - stored.previousInboundAt.getTime() >
        MESSAGE_NOTIFY_GAP_MINUTES * 60_000;
    if (!stored.created && !gapOk) return;
    await this.notify({
      companyId: stored.companyId,
      requestId: stored.requestId,
      created: stored.created,
      ownerId: stored.ownerId,
      customer: name ?? (username ? `@${username}` : null),
      text: msg.text,
    });
  }

  /**
   * Profil suratini yangilash (Meta havolasi eskiradi) — suhbat ochilganda,
   * sutkada ko'pi bilan bir marta, fonda. Xato jim.
   */
  async refreshProfile(request: CustomerOrderRequest): Promise<void> {
    if (!request.instagramAccountId || !request.instagramSenderId) return;
    const at = request.instagramProfileAt?.getTime() ?? 0;
    if (Date.now() - at < 24 * 3_600_000) return;
    const account = await this.accounts.findOne({
      where: {
        companyId: request.companyId,
        igAccountId: request.instagramAccountId,
        disconnectedAt: IsNull(),
      },
      select: ['id'],
    });
    if (!account) return;
    // Bir vaqtda ikki marta so'ralmasin — vaqt oldindan belgilanadi.
    await this.dataSource
      .getRepository(CustomerOrderRequest)
      .update({ id: request.id }, { instagramProfileAt: new Date() });
    const p = await this.profile(account.id, request.instagramSenderId);
    if (p.profilePic || p.username) {
      await this.dataSource.getRepository(CustomerOrderRequest).update(
        { id: request.id },
        {
          instagramProfilePic: p.profilePic,
          ...(p.username ? { instagramUsername: p.username } : {}),
        },
      );
    }
  }

  private async profile(
    accountRowId: string,
    igsid: string,
  ): Promise<{
    name: string | null;
    username: string | null;
    profilePic: string | null;
  }> {
    try {
      const row = await this.accounts.findOne({
        where: { id: accountRowId },
        select: ['id', 'accessToken'],
      });
      const token = this.platform.openValue(row?.accessToken);
      if (!token) return { name: null, username: null, profilePic: null };
      return await this.graph.userProfile(token, igsid);
    } catch (err) {
      this.logger.warn(`Instagram profili olinmadi: ${String(err)}`);
      return { name: null, username: null, profilePic: null };
    }
  }

  /** Agent «bu sotuv murojaati» degach — kechiktirilgan «yangi murojaat» xabari. */
  notifyNewLead(input: {
    companyId: string;
    requestId: string;
    ownerId: string | null;
    customer: string | null;
    text: string | null;
  }): Promise<void> {
    return this.notify({ ...input, created: true });
  }

  private async notify(input: {
    companyId: string;
    requestId: string;
    created: boolean;
    ownerId: string | null;
    customer: string | null;
    text: string | null;
  }): Promise<void> {
    // Mas'ul bor — faqat unga; yangi murojaatda rahbar va menejer kuzatadi.
    const { doers, watchers } = await this.recipients.forLead(
      input.companyId,
      input.ownerId,
      { watch: input.created },
    );
    const text = input.text ? input.text.slice(0, 140) : null;
    const msg = input.created ? 'instagram_request' : 'instagram_message';
    const base = {
      category: NotificationCategory.TASK,
      type: msg,
      title: input.created
        ? 'Instagram Direct: yangi murojaat'
        : 'Instagram Direct: mijoz yana yozdi',
      body: [
        input.customer ? `Mijoz: ${input.customer}` : null,
        text ? `Xabar: ${text}` : null,
      ]
        .filter(Boolean)
        .join(' · '),
      data: {
        requestId: input.requestId,
        url: `/order-requests?id=${input.requestId}`,
        msg,
        ...(input.customer ? { customerName: input.customer } : {}),
        ...(text ? { text } : {}),
      },
    } satisfies Omit<RoutedNotification, 'recipientId'>;
    const inApp: RoutedNotification[] = [
      ...doers.map((recipientId) => ({ recipientId, ...base })),
      ...watchers.map((recipientId) => ({ recipientId, ...base, watch: true })),
    ];
    if (!inApp.length) return;
    try {
      await this.notifications.deliver(input.companyId, inApp, [], null);
    } catch (err) {
      this.logger.warn(
        `Instagram xabari bildirishnomasi ketmadi: ${String(err)}`,
      );
    }
  }
}
