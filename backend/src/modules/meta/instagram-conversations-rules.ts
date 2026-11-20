/**
 * Tez javoblar va ichki izoh — SOF qoidalar («Murojaatlar» ish joyi).
 * Ro'yxat ko'rinishlari — `order-requests/request-inbox.ts`.
 */

export const QUICK_REPLIES_MAX = 50;
export const QUICK_REPLY_TITLE_MAX = 40;
export const QUICK_REPLY_TEXT_MAX = 900;
/** `textRu` — ixtiyoriy ruscha matn: mijoz ruscha yozsa shu tushadi. */
export type QuickReply = { id: string; title: string; text: string; textRu?: string };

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
    const textRu =
      typeof r.textRu === 'string' ? r.textRu.trim().slice(0, QUICK_REPLY_TEXT_MAX) : '';
    let id = typeof r.id === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(r.id) ? r.id : '';
    if (!id || ids.has(id)) id = `q${out.length + 1}_${Math.random().toString(36).slice(2, 8)}`;
    ids.add(id);
    out.push(textRu ? { id, title, text, textRu } : { id, title, text });
    if (out.length >= QUICK_REPLIES_MAX) break;
  }
  return out;
}

export const NOTE_TEXT_MAX = 2000;
