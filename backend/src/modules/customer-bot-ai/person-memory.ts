import type { EntityManager } from 'typeorm';
import {
  CHAT_MEMORY_DAYS,
  KABINET_CHAT_PREFIX,
  kabinetChatId,
  type ChatMemoryRow,
} from './customer-bot-ai-rules';
import { withoutVoiceMark } from '../telegram-bot/telegram-media';

/** Hozir AI javob berayotgan suhbat — uning o'zi «boshqa kanal» emas. */
export type CurrentChat =
  { chatId: string } | { igAccountId: string; igsid: string };

/** Boshqa kanaldan ko'pi bilan shuncha xabar: tarix uzaysa har javob qimmatlashadi. */
export const OTHER_CHANNEL_MESSAGES = 12;

/**
 * Shu ODAMNING boshqa kanallardagi yozishmasi (egasi, 2026-12-26: «mijoz
 * Instagramda aytganini AI Telegramda qayta so'ramaydi»). Botdagi chat, brauzer
 * Kabineti va Instagram — bitta mijoz kartasi orqali.
 *
 * Faqat TASDIQLANGAN Instagram hisobi: «Shu odammi?» javobsiz murojaatda raqamni
 * begona kishi yozgan bo'lishi mumkin — uning gapi mijozga, mijozniki unga
 * o'tib ketardi.
 */
export async function otherChannelRows(
  m: EntityManager,
  companyId: string,
  customerId: string,
  current: CurrentChat,
  range: { from: Date; to?: Date; onlyCustomer?: boolean; limit?: number },
): Promise<ChatMemoryRow[]> {
  const here = 'chatId' in current ? current.chatId : '';
  const ig = 'igsid' in current ? current : { igAccountId: '', igsid: '' };
  const rows: {
    direction: 'in' | 'out';
    text: string | null;
    sent_at: Date;
    by_ai: boolean;
    chat: string | null;
  }[] = await m.query(
    `SELECT * FROM (
       SELECT t.direction, t.text, t.sent_at, t.by_ai, t.chat_id AS chat
         FROM telegram_chat_messages t
        WHERE t.company_id = $1 AND t.chat_id <> $4
          AND t.chat_id IN ($3, (SELECT c.telegram_chat_id FROM customers c
                                  WHERE c.id = $2 AND c.company_id = $1))
       UNION ALL
       SELECT i.direction, i.text, i.sent_at, i.by_ai, NULL AS chat
         FROM instagram_messages i
        WHERE i.company_id = $1 AND NOT (i.ig_account_id = $5 AND i.igsid = $6)
          AND EXISTS (SELECT 1 FROM customer_order_requests r
                       WHERE r.company_id = $1 AND r.customer_id = $2
                         AND r.instagram_account_id = i.ig_account_id
                         AND r.instagram_sender_id = i.igsid
                         AND NOT r.customer_match_check)
     ) x
      WHERE x.sent_at > $7 AND x.sent_at <= $8
        AND btrim(COALESCE(x.text, '')) <> ''
        AND ($9::boolean IS FALSE OR x.direction = 'in')
      ORDER BY x.sent_at DESC LIMIT $10`,
    [
      companyId,
      customerId,
      kabinetChatId(customerId),
      here,
      ig.igAccountId,
      ig.igsid,
      range.from,
      range.to ?? new Date(),
      !!range.onlyCustomer,
      range.limit ?? OTHER_CHANNEL_MESSAGES,
    ],
  );
  return rows.map((r) => ({
    direction: r.direction,
    text: withoutVoiceMark(r.text ?? ''),
    sentAt: new Date(r.sent_at),
    byAi: r.by_ai,
    channel:
      r.chat == null
        ? 'instagram'
        : r.chat.startsWith(KABINET_CHAT_PREFIX)
          ? 'kabinet'
          : 'telegram',
  }));
}

/** Xotira oynasi — hamma kanalda bir xil (`CHAT_MEMORY_DAYS`). */
export const memoryStart = (now = Date.now()) =>
  new Date(now - CHAT_MEMORY_DAYS * 86_400_000);
