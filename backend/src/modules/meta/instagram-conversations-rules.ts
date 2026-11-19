/**
 * «Yozishmalar» — SOF qoidalar (2026-11-19, foydalanuvchi bilan kelishilgan;
 * Intercom / HubSpot / Kommo / respond.io inbox naqshi).
 *
 * Suhbat = ochiq Instagram murojaati (odam bo'yicha bitta). Ko'rinishlar
 * («Javob kutmoqda», «Mas'ulsiz»…) — murojaat maydonlari va oxirgi xabardan
 * hisoblanadi, ustunda saqlanmaydi. Tartib — ENG UZOQ KUTGAN tepada
 * (Intercom «Waiting since»): javob berilgani pastga tushadi.
 */

export const CONVERSATION_VIEWS = [
  'waiting',
  'unassigned',
  'mine',
  'handoff',
  'ai',
  'later',
  'open',
  'closed',
] as const;
export type ConversationView = (typeof CONVERSATION_VIEWS)[number];

export function isConversationView(v: unknown): v is ConversationView {
  return (
    typeof v === 'string' && (CONVERSATION_VIEWS as readonly string[]).includes(v)
  );
}

/**
 * AI shu murojaatda HOZIR javob beradimi — `aiShouldAnswer` ning SQL aksi
 * (korxona yoqqan, ochiq, qaytarishdan keyin operator yozmagan va qo'lda
 * to'xtatilmagan). `r` — `customer_order_requests`, `co` — `companies`.
 */
export function instagramAiActiveSql(r = 'r', co = 'co'): string {
  return `(${co}.instagram_ai_enabled
    AND ${r}.status = 'pending'
    AND NOT (${r}.ai_paused_at IS NOT NULL
             AND (${r}.ai_resumed_at IS NULL OR ${r}.ai_paused_at > ${r}.ai_resumed_at))
    AND NOT EXISTS (SELECT 1 FROM instagram_messages hm
                     WHERE hm.request_id = ${r}.id AND hm.direction = 'out'
                       AND NOT hm.by_ai
                       AND (${r}.ai_resumed_at IS NULL OR hm.sent_at > ${r}.ai_resumed_at)))`;
}

/**
 * Mijoz qachondan beri javob kutmoqda: oxirgi javobimizdan (AI ham
 * javob) keyingi BIRINCHI xabari. Javob berilgan bo'lsa — `null`.
 */
export function waitingSince(
  messages: { direction: 'in' | 'out'; sentAt: Date }[],
): Date | null {
  let since: Date | null = null;
  for (const m of [...messages].sort((a, b) => a.sentAt.getTime() - b.sentAt.getTime())) {
    if (m.direction === 'out') since = null;
    else if (!since) since = m.sentAt;
  }
  return since;
}

export const QUICK_REPLIES_MAX = 50;
export const QUICK_REPLY_TITLE_MAX = 40;
export const QUICK_REPLY_TEXT_MAX = 900;
export type QuickReply = { id: string; title: string; text: string };

/** Tez javoblar — server mijozga ishonmaydi: bo'sh, takror va uzunlar tashlanadi. */
export function sanitizeQuickReplies(raw: unknown): QuickReply[] {
  if (!Array.isArray(raw)) return [];
  const out: QuickReply[] = [];
  const ids = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const title = typeof r.title === 'string' ? r.title.trim().slice(0, QUICK_REPLY_TITLE_MAX) : '';
    const text = typeof r.text === 'string' ? r.text.trim().slice(0, QUICK_REPLY_TEXT_MAX) : '';
    if (!title || !text) continue;
    let id = typeof r.id === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(r.id) ? r.id : '';
    if (!id || ids.has(id)) id = `q${out.length + 1}_${Math.random().toString(36).slice(2, 8)}`;
    ids.add(id);
    out.push({ id, title, text });
    if (out.length >= QUICK_REPLIES_MAX) break;
  }
  return out;
}

export const NOTE_TEXT_MAX = 2000;
