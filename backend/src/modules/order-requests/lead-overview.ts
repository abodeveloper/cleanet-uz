import {
  inboxAiActiveSql,
  inboxGroupSql,
  inboxWaitingSql,
} from './request-inbox';
import type { InboxGroup } from './request-inbox';
import {
  NO_REPLY_TIMES,
  replyTimes,
  type ReplyClock,
  type ReplyTimes,
} from './reply-deadline';

/**
 * «Murojaatlar → Umumiy» (egasi tasdiqlagan maket, 2026-12-26): ochiq
 * murojaatlar KIMDA va qaysi biriga javob kerak. Holat ro'yxatning o'zi bilan
 * bitta ifodadan (`inboxGroupSql`): ilgari «Jamoa» qayta qo'ng'iroqni o'zicha
 * sanab, 6 derdi, ro'yxatda esa 4 ta turardi.
 */
export const OPEN_LEADS_SQL = `
  SELECT x.id, x.owner_id, x.name, x.username, x.phone, ${inboxGroupSql('x')} AS grp,
         x.waiting_since, x.callback_at
    FROM (
      SELECT r.id, r.owner_id, r.callback_at,
             CASE WHEN c.name_unknown OR (c.id IS NULL AND r.source = 'missed_call') THEN NULL ELSE COALESCE(c.full_name, r.customer_name) END AS name,
             r.instagram_username AS username,
             COALESCE(c.phone_number, r.customer_phone) AS phone,
             ${inboxWaitingSql('r')} AS waiting_since,
             ${inboxAiActiveSql('r', 'co')} AS ai_active
        FROM customer_order_requests r
        JOIN companies co ON co.id = r.company_id
        LEFT JOIN customers c ON c.id = r.customer_id
       WHERE r.company_id = $1 AND r.status = 'pending'
    ) x`;

export type OpenLeadRow = {
  id: string;
  owner_id: string | null;
  name: string | null;
  username: string | null;
  phone: string | null;
  grp: InboxGroup;
  waiting_since: Date | null;
  callback_at: Date | null;
};

/** Javob kerak bo'lgan bitta murojaat: yozib kutyapti yoki qo'ng'iroq va'da qilingan. */
export type TodoLead = {
  id: string;
  name: string | null;
  username: string | null;
  phone: string | null;
  kind: 'waiting' | 'due';
  since: string;
} & ReplyTimes;

export type OwnerLine = {
  open: number;
  waiting: number;
  oldestWaitingSince: string | null;
  dueOverdue: number;
  /** Eng uzoq kutgani tepada. */
  leads: TodoLead[];
};

export function todoLead(row: OpenLeadRow, clock: ReplyClock): TodoLead | null {
  if (row.grp !== 'waiting' && row.grp !== 'due') return null;
  const since = row.grp === 'waiting' ? row.waiting_since : row.callback_at;
  if (!since) return null;
  return {
    id: row.id,
    name: row.name,
    username: row.username,
    phone: row.phone,
    kind: row.grp,
    since: new Date(since).toISOString(),
    ...(row.grp === 'waiting' ? replyTimes(since, clock) : NO_REPLY_TIMES),
  };
}

/** Bitta mas'ulning (yoki hech kim olmaganlarning) qatori. */
export function ownerLine(rows: OpenLeadRow[], clock: ReplyClock): OwnerLine {
  const leads = rows
    .map((r) => todoLead(r, clock))
    .filter((l): l is TodoLead => l !== null)
    .sort((a, b) => a.since.localeCompare(b.since));
  const waiting = leads.filter((l) => l.kind === 'waiting');
  return {
    open: rows.length,
    waiting: waiting.length,
    oldestWaitingSince: waiting[0]?.since ?? null,
    dueOverdue: leads.length - waiting.length,
    leads,
  };
}

/**
 * Signal uchun: `OPEN_LEADS_SQL` ustiga urinish va javob izlari. Operator
 * urinib ko'rgan, gaplashib natijasini yozmagan yoki va'da vaqtidan keyin javob
 * bergan murojaat signal bermaydi — odam ishlayapti.
 */
export const LEAD_SIGNALS_SQL = `
  SELECT l.*
    FROM (${OPEN_LEADS_SQL}) l
    JOIN customer_order_requests r ON r.id = l.id
   WHERE (l.grp = 'waiting'
          AND NOT (r.source = 'call' AND r.first_contact_at IS NULL)
          AND NOT (r.attempts > 0 AND COALESCE(r.handled_at, 'infinity'::timestamptz) >= l.waiting_since))
      OR (l.grp = 'due'
          AND COALESCE(r.handled_at, '-infinity'::timestamptz) < r.callback_at
          AND NOT EXISTS (SELECT 1 FROM instagram_messages im
                           WHERE im.request_id = r.id AND im.direction = 'out'
                             AND NOT im.by_ai AND im.sent_at >= r.callback_at)
          AND NOT EXISTS (SELECT 1 FROM telegram_chat_messages tm
                           WHERE tm.request_id = r.id AND tm.direction = 'out'
                             AND NOT tm.by_ai AND tm.sent_at >= r.callback_at))`;
