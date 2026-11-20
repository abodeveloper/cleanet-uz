/**
 * «Murojaatlar» ish joyi — SOF qoidalar (2026-11-19, foydalanuvchi bilan
 * kelishilgan; Kommo «Chat inbox» + Bitrix24 «leadsiz oddiy CRM» naqshi).
 *
 * Har murojaat — kanalidan qat'i nazar (bot so'rovi, bot AI suhbati,
 * Instagram, javobsiz qo'ng'iroq, operator yozgani) — BITTA ro'yxatda.
 * Ko'rinishlar operator savoli bo'yicha va USTUNDA saqlanmaydi:
 *   Javob kutmoqda — mijoz yozgan/so'ragan, hali hech kim javob bermagan;
 *   Menda — mas'uli men;
 *   Vaqti keldi — kelishilgan qayta qo'ng'iroq vaqti yetgan;
 *   AI gaplashyapti — suhbatni AI olib boryapti;
 *   Hammasi ochiq, Yopilgan.
 * Kanal — filtr (`INBOX_CHANNELS`), alohida sahifa EMAS.
 */

export const INBOX_VIEWS = ['waiting', 'mine', 'due', 'ai', 'open', 'closed'] as const;
export type InboxView = (typeof INBOX_VIEWS)[number];

/** Kanal filtri → manbalar. Telefon — qo'ng'iroqdan kelgan hammasi. */
export const INBOX_CHANNELS = {
  telegram: ['telegram', 'bot_chat'],
  instagram: ['instagram'],
  phone: ['missed_call', 'call', 'outreach'],
} as const;
export type InboxChannel = keyof typeof INBOX_CHANNELS;

export function isInboxView(v: unknown): v is InboxView {
  return typeof v === 'string' && (INBOX_VIEWS as readonly string[]).includes(v);
}
export function isInboxChannel(v: unknown): v is InboxChannel {
  return typeof v === 'string' && v in INBOX_CHANNELS;
}

/**
 * Instagram AI shu murojaatda HOZIR javob beradimi — `aiShouldAnswer` ning SQL
 * aksi (korxona yoqqan, ochiq, qaytarishdan keyin operator yozmagan, qo'lda
 * to'xtatilmagan). `r` — murojaat, `co` — korxona.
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
 * Botdagi AI shu suhbatda javob beradimi — Instagram bilan BIR qoida:
 * korxona bot AI'ni yoqqan (super admin o'chirgichi ham), ochiq, qo'lda
 * to'xtatilmagan va «AI'ga qaytarish» dan keyin operator yozmagan
 * (`TelegramChatService.operatorHandles`).
 */
export function botAiActiveSql(r = 'r', co = 'co'): string {
  return `(${co}.ai_enabled IS DISTINCT FROM false
    AND COALESCE((${co}.customer_bot_settings->'ai'->>'enabled')::boolean, false)
    AND ${r}.status = 'pending'
    AND NOT (${r}.ai_paused_at IS NOT NULL
             AND (${r}.ai_resumed_at IS NULL OR ${r}.ai_paused_at > ${r}.ai_resumed_at))
    AND NOT EXISTS (SELECT 1 FROM telegram_chat_messages hm
                     WHERE hm.request_id = ${r}.id AND hm.direction = 'out'
                       AND NOT hm.by_ai
                       AND (${r}.ai_resumed_at IS NULL OR hm.sent_at > ${r}.ai_resumed_at)))`;
}

/**
 * AI gaplashyaptimi: Instagram va botdagi suhbat (`bot_chat`) — o'z
 * qoidasi bilan. Bot so'rovi (`telegram`) — operator ishi, AI ko'rinishiga
 * kirmaydi.
 */
export function inboxAiActiveSql(r = 'r', co = 'co'): string {
  return `(CASE
    WHEN ${r}.source = 'instagram' THEN ${instagramAiActiveSql(r, co)}
    WHEN ${r}.source = 'bot_chat' THEN ${botAiActiveSql(r, co)}
    ELSE false END)`;
}

/** Botdagi yozishma: oxirgi javobimizdan (AI ham) keyingi birinchi mijoz xabari. */
function telegramWaitingSql(r: string): string {
  return `(SELECT MIN(m.sent_at) FROM telegram_chat_messages m
     WHERE m.company_id = ${r}.company_id AND m.chat_id = ${r}.chat_id AND m.direction = 'in'
       AND m.sent_at > COALESCE((
         SELECT MAX(o.sent_at) FROM telegram_chat_messages o
          WHERE o.company_id = ${r}.company_id AND o.chat_id = ${r}.chat_id
            AND o.direction = 'out'), '-infinity'::timestamptz))`;
}

/** Instagram: oxirgi javobimizdan (AI ham javob) keyingi birinchi mijoz xabari. */
function instagramWaitingSql(r: string): string {
  return `(SELECT MIN(m.sent_at) FROM instagram_messages m
     WHERE m.company_id = ${r}.company_id AND m.ig_account_id = ${r}.instagram_account_id
       AND m.igsid = ${r}.instagram_sender_id AND m.direction = 'in'
       AND m.sent_at > COALESCE((
         SELECT MAX(o.sent_at) FROM instagram_messages o
          WHERE o.company_id = ${r}.company_id AND o.ig_account_id = ${r}.instagram_account_id
            AND o.igsid = ${r}.instagram_sender_id AND o.direction = 'out'),
         '-infinity'::timestamptz))`;
}

/**
 * Mijoz qachondan beri JAVOB KUTMOQDA (`null` — kutmayapti). Kanalga qarab:
 *  - Instagram — javobdan keyin yozgan birinchi xabari;
 *  - botdagi yozishma — oxirgi javobimizdan (AI ham, operator ham) keyingi
 *    birinchi xabari (AI javob bera olmasa yoki suhbatni operator olib
 *    borayotgan bo'lsa — kutadi);
 *  - bot so'rovi — yozishmada kutmasa ham, hali hech kim gaplashmagan bo'lsa;
 *  - javobsiz qo'ng'iroq — hali hech kim gaplashmagan;
 *  - operator yozgan qo'ng'iroq va reja — kutish yo'q (navbat — «Vaqti keldi»).
 * Kelajakdagi qayta qo'ng'iroq va yopilgan murojaat kutmaydi.
 */
/**
 * `source = 'call'` va birinchi bog'lanish bo'sh — gaplashilgan, lekin
 * natija yozilmagan qo'ng'iroq (`sweepAnswered`). Operator o'zi yozgan
 * qo'ng'iroqda birinchi bog'lanish doim bor, ular bu shoxga tushmaydi.
 */
export function inboxWaitingSql(r = 'r'): string {
  return `(CASE
    WHEN ${r}.status <> 'pending' THEN NULL
    WHEN ${r}.callback_at IS NOT NULL AND ${r}.callback_at > now() THEN NULL
    WHEN ${r}.source = 'instagram' THEN ${instagramWaitingSql(r)}
    WHEN ${r}.source = 'bot_chat' THEN ${telegramWaitingSql(r)}
    WHEN ${r}.source = 'telegram' THEN COALESCE(
      ${telegramWaitingSql(r)},
      CASE WHEN ${r}.first_contact_at IS NULL THEN ${r}.created_at END)
    WHEN ${r}.source = 'missed_call' AND ${r}.first_contact_at IS NULL
      THEN COALESCE(${r}.last_missed_call_at, ${r}.created_at)
    WHEN ${r}.source = 'call' AND ${r}.first_contact_at IS NULL
      THEN ${r}.created_at
    ELSE NULL END)`;
}

/** Ko'rinish sharti. `me` — joriy xodim parametri nomi (`$2`). */
export function inboxViewWhere(view: InboxView, me: string, r = 'r', co = 'co'): string {
  const open = `${r}.status = 'pending'`;
  switch (view) {
    case 'waiting':
      return `${inboxWaitingSql(r)} IS NOT NULL`;
    case 'mine':
      return `${open} AND ${r}.owner_id = ${me}`;
    case 'due':
      return `${open} AND ${r}.callback_at IS NOT NULL AND ${r}.callback_at <= now()`;
    case 'ai':
      return inboxAiActiveSql(r, co);
    case 'open':
      return open;
    case 'closed':
      // Birlashtirilgan murojaat — boshqasining nusxasi, yopilganlarda ko'rinmaydi.
      return `${r}.status NOT IN ('pending', 'merged')`;
  }
}

/**
 * Kutish (TS aksi, Instagram shakli uchun) — xabarlar ro'yxatidan: oxirgi
 * javobimizdan keyingi birinchi mijoz xabari.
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
