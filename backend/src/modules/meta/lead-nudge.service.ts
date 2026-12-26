import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { sanitizeCustomerBotSettings } from '../../common/settings/customer-bot';
import { Company } from '../../entities/company.entity';
import { CustomerOrderRequest } from '../../entities/customer-order-request.entity';
import {
  detectReplyLang,
  inScript,
} from '../customer-bot-ai/customer-bot-ai-rules';
import { saidItems } from '../customer-bot-ai/price-list';
import {
  NUDGE_WINDOW_HOURS,
  leadOwedSql,
  nudgeDue,
  nudgeText,
  refusedIn,
} from '../order-requests/lead-silence';
import { inboxAiActiveSql } from '../order-requests/request-inbox';
import { CustomerBotAiReplyService } from '../telegram-bot/customer-bot-ai-reply.service';
import { TelegramApiService } from '../telegram-bot/telegram-api.service';
import { TelegramChatService } from '../telegram-bot/telegram-chat.service';
import { TelegramCustomerFlowService } from '../telegram-bot/telegram-customer-flow.service';
import { InstagramAiAgentService } from './instagram-ai-agent.service';

/** Shu odamga ikki eslatma orasida kamida shuncha kun. */
const NUDGE_EVERY_DAYS = 30;

type Row = { id: string; last_in: Date; texts: string[] };

/**
 * Narx yoki buyurtma so'rab JIM qolgan mijozga BITTA iliq eslatma (egasi,
 * 2026-12-26): ertasi kuni, kunduzi, bot va Instagram'da. Matni tayyor
 * (`nudgeText`) — model chaqirilmaydi, AI hisobi sarflanmaydi.
 *
 * Yuborilmaydi: suhbatni odam olib boryapti (operator kelishgan bo'lishi
 * mumkin), mijoz bizdan javob kutyapti, «kerak emas» degan, qaysi buyum ekani
 * noma'lum, ochiq buyurtmasi bor yoki e'lonlardan voz kechgan.
 * `nudged_at` YUBORISHDAN OLDIN yoziladi: xato bo'lsa ham ikki marta ketmaydi.
 */
@Injectable()
export class LeadNudgeService {
  private readonly logger = new Logger(LeadNudgeService.name);

  constructor(
    @InjectRepository(CustomerOrderRequest)
    private readonly requests: Repository<CustomerOrderRequest>,
    @InjectRepository(Company)
    private readonly companies: Repository<Company>,
    private readonly replies: CustomerBotAiReplyService,
    private readonly flow: TelegramCustomerFlowService,
    private readonly chat: TelegramChatService,
    private readonly api: TelegramApiService,
    private readonly instagram: InstagramAiAgentService,
  ) {}

  @Cron(CronExpression.EVERY_10_MINUTES)
  async tick(): Promise<void> {
    if (process.env.NODE_ENV === 'test') return;
    await this.run(new Date()).catch((err) =>
      this.logger.warn(`Jim mijozga eslatma: ${String(err)}`),
    );
  }

  /** Bir yurish — test uchun ochiq. Qaytaradi: nechta eslatma ketdi. */
  async run(now: Date): Promise<number> {
    let sent = 0;
    for (const row of await this.candidates(now)) {
      if (!nudgeDue(new Date(row.last_in), now)) continue;
      if (refusedIn(row.texts.slice(0, 3))) continue;
      try {
        if (await this.nudge(row, now)) sent++;
      } catch (err) {
        this.logger.warn(`Jim mijozga eslatma (${row.id}): ${String(err)}`);
      }
    }
    return sent;
  }

  /** AI olib borayotgan, javobi berilgan va mijozi jim suhbatlar. */
  private async candidates(now: Date): Promise<Row[]> {
    const rows: Row[] = await this.requests.query(
      `SELECT r.id, m.last_in, m.texts
         FROM customer_order_requests r
         JOIN companies co ON co.id = r.company_id AND co.is_active = true
         LEFT JOIN customers c ON c.id = r.customer_id
         CROSS JOIN LATERAL (
           SELECT MAX(x.sent_at) AS last_in,
                  (array_agg(x.text ORDER BY x.sent_at DESC))[1:12] AS texts
             FROM (
               SELECT im.sent_at, im.text FROM instagram_messages im
                WHERE r.source = 'instagram' AND im.request_id = r.id AND im.direction = 'in'
               UNION ALL
               SELECT tm.sent_at, tm.text FROM telegram_chat_messages tm
                WHERE r.source = 'bot_chat' AND tm.request_id = r.id AND tm.direction = 'in'
             ) x WHERE COALESCE(x.text, '') <> '') m
        WHERE r.status = 'pending' AND r.nudged_at IS NULL AND r.callback_at IS NULL
          AND r.source IN ('bot_chat', 'instagram')
          AND COALESCE(r.chat_id, '') NOT LIKE 'kabinet:%'
          AND m.last_in BETWEEN $1::timestamptz - make_interval(mins => $2)
                            AND $1::timestamptz - make_interval(mins => $3)
          AND ${inboxAiActiveSql('r', 'co')}
          AND ${leadOwedSql('r')} IS NULL
          AND c.promo_opt_out_at IS NULL
          AND NOT EXISTS (SELECT 1 FROM orders o
                           WHERE o.customer_id = r.customer_id
                             AND o.status NOT IN ('completed', 'cancelled'))
          AND NOT EXISTS (SELECT 1 FROM customer_order_requests p
                           WHERE p.company_id = r.company_id AND p.id <> r.id
                             AND (p.chat_id = r.chat_id
                                  OR (p.instagram_sender_id = r.instagram_sender_id
                                      AND p.instagram_account_id = r.instagram_account_id))
                             AND p.nudged_at > $1::timestamptz - make_interval(days => $4))
        ORDER BY m.last_in ASC
        LIMIT 200`,
      [
        now,
        Math.round(NUDGE_WINDOW_HOURS.max * 60),
        Math.round(NUDGE_WINDOW_HOURS.min * 60),
        NUDGE_EVERY_DAYS,
      ],
    );
    return rows;
  }

  private async nudge(row: Row, now: Date): Promise<boolean> {
    const request = await this.requests.findOne({ where: { id: row.id } });
    if (!request) return false;
    const company = await this.companies.findOne({
      where: { id: request.companyId },
      select: ['id', 'customerBotSettings', 'telegramBotToken'],
    });
    const settings = sanitizeCustomerBotSettings(company?.customerBotSettings);
    if (!company || !settings.ai.nudge) return false;
    const viaInstagram = request.source === 'instagram';
    const token = company.telegramBotToken?.trim();
    if (
      !viaInstagram &&
      (!token ||
        !request.chatId ||
        !(await this.flow.aiChatOn(request.companyId)))
    )
      return false;

    const said = [...row.texts].reverse().join('\n');
    const lang = row.texts.map((t) => detectReplyLang(t)).find((l) => !!l);
    const ui = lang === 'ru' ? 'ru' : 'uz';
    const facts = await this.replies.instagramFacts({
      companyId: request.companyId,
      chatId: request.chatId ?? request.id,
      customer: null,
      customerPhoneKnown: false,
    });
    if (!facts) return false;
    const { items, services } = saidItems(facts.services, said, ui);
    // Nimani so'ragani noma'lum — «qaror qildingizmi?» quruq gap bo'lardi.
    if (!items.length) return false;
    const onSite = services.every((s) => s.onSite && !s.workshop);
    const text = inScript(
      nudgeText({
        lang: ui,
        items,
        onSite,
        free: onSite ? facts.freeVisit === true : facts.freeTrip === true,
        hasAddress: !!request.addressText?.trim(),
      }),
      lang ?? undefined,
    );

    // Xom so'rov: `updated_at` o'zgarmasin va ikki server bir vaqtda yubormasin.
    const res: unknown = await this.requests.query(
      `UPDATE customer_order_requests SET nudged_at = $2
        WHERE id = $1 AND nudged_at IS NULL AND status = 'pending' RETURNING id`,
      [request.id, now],
    );
    const claimed = (
      Array.isArray(res) && Array.isArray(res[0]) ? res[0] : res
    ) as unknown[];
    if (!claimed.length) return false;

    if (viaInstagram) return this.instagram.sendNudge(request, text);
    const ok = await this.api.sendMessage(request.chatId!, text, {
      parseMode: null,
      token,
    });
    if (ok)
      await this.chat.outboundAi(request.companyId, request.chatId!, text);
    return ok;
  }
}
