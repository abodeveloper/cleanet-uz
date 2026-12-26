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

/**
 * 2026-11-21 dan IKKI o'q (rahbar: «menda 8 ta bor, lekin qaysi bosqichda
 * bilmayman»): DOIRA — kimniki (`INBOX_SCOPES`) va HOLAT — nima qilish
 * kerak (`INBOX_VIEWS`, ochiqlari kesishmaydi). Ilgari «Menda» va
 * «Jarayonda» holat tablari orasida turib, sonlar ustma-ust tushardi.
 */
export const INBOX_SCOPES = ['mine', 'unowned', 'all'] as const;
export type InboxScope = (typeof INBOX_SCOPES)[number];
export function isInboxScope(v: unknown): v is InboxScope {
  return (
    typeof v === 'string' && (INBOX_SCOPES as readonly string[]).includes(v)
  );
}

export const INBOX_VIEWS = [
  'waiting',
  'due',
  'later',
  'ai',
  'working',
  'closed',
] as const;
export type InboxView = (typeof INBOX_VIEWS)[number];
/**
 * «Hammasi ochiq» — holat tablarisiz BITTA ro'yxat (egasi tasdiqlagan maket,
 * 2026-12-25): holatlar ro'yxat ichida sarlavha bo'ladi. Tartibi — ish tartibi:
 * birinchi navbatdagi ish doim tepada, kelishilgan kun kutayotganlar oxirida.
 */
export const INBOX_ACTIVE = 'active';
export type InboxListView = InboxView | typeof INBOX_ACTIVE;
export const INBOX_GROUPS = [
  'waiting',
  'due',
  'working',
  'ai',
  'later',
] as const;
export type InboxGroup = (typeof INBOX_GROUPS)[number];

/** Eski havolalar (`?view=mine`, `?view=open`) — bildirishnoma va xabarlarda qolgan. */
export const LEGACY_INBOX_VIEWS = ['mine', 'open'] as const;

/** Kanal filtri → manbalar. Telefon — qo'ng'iroqdan kelgan hammasi. */
export const INBOX_CHANNELS = {
  telegram: ['telegram', 'bot_chat'],
  instagram: ['instagram'],
  phone: ['missed_call', 'call', 'outreach'],
} as const;
export type InboxChannel = keyof typeof INBOX_CHANNELS;

export function isInboxView(v: unknown): v is InboxView {
  return (
    typeof v === 'string' && (INBOX_VIEWS as readonly string[]).includes(v)
  );
}
export function isInboxChannel(v: unknown): v is InboxChannel {
  return typeof v === 'string' && v in INBOX_CHANNELS;
}

/**
 * Murojaatni odam oldimi — `humanTookOver` (`instagram-ai-rules.ts`) ning SQL
 * aksi: birinchi bog'lanish, «Olish»/berish yoki natija «AI'ga qaytarish»
 * dan keyin bo'lgan. Shunda AI jim.
 */
export function humanTookOverSql(r = 'r'): string {
  return `(GREATEST(${r}.first_contact_at, ${r}.owner_at, ${r}.handled_at) IS NOT NULL
    AND (${r}.ai_resumed_at IS NULL
         OR GREATEST(${r}.first_contact_at, ${r}.owner_at, ${r}.handled_at) > ${r}.ai_resumed_at))`;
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
    AND NOT ${humanTookOverSql(r)}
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
    AND NOT ${humanTookOverSql(r)}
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

const NEVER = `'-infinity'::timestamptz`;

/** Botdagi yozishma: oxirgi javobimizdan (AI ham) keyingi birinchi mijoz xabari. */
function telegramWaitingSql(r: string, after = NEVER): string {
  return `(SELECT MIN(m.sent_at) FROM telegram_chat_messages m
     WHERE m.company_id = ${r}.company_id
       AND (m.chat_id = ${r}.chat_id OR m.request_id = ${r}.id) AND m.direction = 'in'
       AND m.sent_at > COALESCE((
         SELECT MAX(o.sent_at) FROM telegram_chat_messages o
          WHERE o.company_id = ${r}.company_id
            AND (o.chat_id = ${r}.chat_id OR o.request_id = ${r}.id)
            AND o.direction = 'out'), ${NEVER})
       AND m.sent_at > ${after})`;
}

/** Instagram: oxirgi javobimizdan (AI ham javob) keyingi birinchi mijoz xabari. */
function instagramWaitingSql(r: string, after = NEVER): string {
  return `(SELECT MIN(m.sent_at) FROM instagram_messages m
     WHERE m.company_id = ${r}.company_id AND m.ig_account_id = ${r}.instagram_account_id
       AND m.igsid = ${r}.instagram_sender_id AND m.direction = 'in'
       AND m.sent_at > COALESCE((
         SELECT MAX(o.sent_at) FROM instagram_messages o
          WHERE o.company_id = ${r}.company_id AND o.ig_account_id = ${r}.instagram_account_id
            AND o.igsid = ${r}.instagram_sender_id AND o.direction = 'out'), ${NEVER})
       AND m.sent_at > ${after})`;
}

/**
 * Ikki kanalli murojaatda QAYSI kanalda javob kutilyapti — ekran o'sha tabni
 * ochadi va nuqta qo'yadi. Bitta umumiy «javob kutmoqda» yetmasdi: javobsiz
 * xabar yopiq tabda yashirinib qolardi.
 */
export function channelWaitingSql(
  channel: 'telegram' | 'instagram',
  r = 'r',
): string {
  return channel === 'telegram'
    ? telegramWaitingSql(r)
    : instagramWaitingSql(r);
}

/** Qayta qo'ng'iroq kelishilgan payt (rejalashtirilganida — ochilgan payt). */
const agreedAt = (r: string) => `COALESCE(${r}.handled_at, ${r}.created_at)`;

/**
 * Operator gaplashgan murojaatga mijoz KEYIN so'rov yubordi (ilovadan yoki
 * botdan): undan keyin natija yozilmagan va odam javob yozmagan bo'lsa kutadi.
 */
function resubmittedSql(r: string): string {
  return `(CASE WHEN ${r}.source = 'telegram'
      AND ${r}.submitted_at > COALESCE(GREATEST(${r}.first_contact_at, ${r}.handled_at), ${r}.created_at)
      AND NOT EXISTS (SELECT 1 FROM telegram_chat_messages h
                       WHERE h.request_id = ${r}.id AND h.direction = 'out'
                         AND NOT h.by_ai AND h.sent_at > ${r}.submitted_at)
      AND NOT EXISTS (SELECT 1 FROM instagram_messages h
                       WHERE h.request_id = ${r}.id AND h.direction = 'out'
                         AND NOT h.by_ai AND h.sent_at > ${r}.submitted_at)
    THEN ${r}.submitted_at END)`;
}

/**
 * Mijoz qachondan beri JAVOB KUTMOQDA (`null` — kutmayapti). Kanalga qarab:
 *  - Instagram — javobdan keyin yozgan birinchi xabari;
 *  - botdagi yozishma — oxirgi javobimizdan (AI ham, operator ham) keyingi
 *    birinchi xabari (AI javob bera olmasa yoki suhbatni operator olib
 *    borayotgan bo'lsa — kutadi);
 *  - bot so'rovi — yozishmada kutmasa ham, hali hech kim gaplashmagan bo'lsa;
 *  - javobsiz qo'ng'iroq — hali hech kim gaplashmagan;
 *  - operator yozgan qo'ng'iroq va reja — o'zi kutmaydi (navbat — «Vaqti keldi»);
 *  - qaysi kanaldan ochilganidan qat'i nazar, odam boshqa kanalda yozib javob
 *    olmagan bo'lsa — kutadi (telefon murojaatiga Telegram xabari qo'shilgan).
 * Yopilgan murojaat kutmaydi. Kelajakdagi qayta qo'ng'iroq ham, LEKIN mijoz
 * kelishuvdan KEYIN yozgan yoki so'rov yuborgan bo'lsa — kutadi: ilgari bunday
 * xabar kelishilgan kungacha «Keyinroq» da ko'rinmay turardi (2026-12-25).
 */
/**
 * `source = 'call'` va birinchi bog'lanish bo'sh — gaplashilgan, lekin
 * natija yozilmagan qo'ng'iroq (`sweepAnswered`). Operator o'zi yozgan
 * qo'ng'iroqda birinchi bog'lanish doim bor, ular bu shoxga tushmaydi.
 */
export function inboxWaitingSql(r = 'r'): string {
  return `(CASE
    WHEN ${r}.status <> 'pending' THEN NULL
    WHEN ${r}.callback_at IS NOT NULL AND ${r}.callback_at > now()
      THEN LEAST(${telegramWaitingSql(r, agreedAt(r))}, ${instagramWaitingSql(r, agreedAt(r))},
                 ${resubmittedSql(r)})
    WHEN ${r}.source = 'instagram'
      THEN LEAST(${instagramWaitingSql(r)}, ${telegramWaitingSql(r)}, ${aiHandoffWaitingSql(r)})
    WHEN ${r}.source = 'bot_chat'
      THEN LEAST(${telegramWaitingSql(r)}, ${instagramWaitingSql(r)}, ${aiHandoffWaitingSql(r)})
    WHEN ${r}.source = 'telegram' THEN COALESCE(
      LEAST(${telegramWaitingSql(r)}, ${instagramWaitingSql(r)}),
      CASE WHEN ${r}.first_contact_at IS NULL THEN ${r}.created_at END,
      ${resubmittedSql(r)})
    WHEN ${r}.source = 'missed_call' AND ${r}.first_contact_at IS NULL
      THEN COALESCE(${r}.last_missed_call_at, ${r}.created_at)
    WHEN ${r}.source = 'call' AND ${r}.first_contact_at IS NULL
      THEN ${r}.created_at
    ELSE LEAST(${telegramWaitingSql(r)}, ${instagramWaitingSql(r)}) END)`;
}

/**
 * AI suhbatni operatorga o'tkazdi («Operator kerak»: chegirma, shikoyat, odam
 * so'radi, AI javob bera olmadi) — mijozga «operator bog'lanadi» deyilgan,
 * ya'ni u ODAM javobini kutmoqda, AI keyin yozgan bo'lsa ham. Ilgari AI
 * javobi «javob berilgan» sanalib, murojaat «AI gaplashyapti» da qolardi.
 * Tugaydi: operator yozsa (belgi tozalanadi), qo'ng'iroq / natija yozilsa
 * (`first_contact_at` / `handled_at` belgidan keyin), «AI'ga qaytarish».
 * «Olish» (`owner_at`) tugatmaydi — olgan odam hali javob bermagan.
 */
export function aiHandoffWaitingSql(r = 'r'): string {
  return `(CASE WHEN ${r}.ai_handoff_at IS NOT NULL
      AND COALESCE(GREATEST(${r}.first_contact_at, ${r}.handled_at), '-infinity'::timestamptz) < ${r}.ai_handoff_at
    THEN ${r}.ai_handoff_at END)`;
}

/** AI shuncha daqiqa javob bermasa — murojaat «Javob kutmoqda» ga o'tadi. */
export const AI_REPLY_GRACE_MINUTES = 3;

/** Doira sharti. `me` — joriy xodim parametri nomi (`$2`). */
export function inboxScopeWhere(
  scope: InboxScope,
  me: string,
  r = 'r',
): string {
  switch (scope) {
    case 'mine':
      return `${r}.owner_id = ${me}`;
    case 'unowned':
      return `${r}.owner_id IS NULL`;
    case 'all':
      return 'true';
  }
}

/**
 * Holat sharti — ochiq murojaat AYNAN BITTA holatda (ustunlik tartibida:
 * javob kutmoqda → vaqti keldi → keyinroq → AI → ishlanmoqda), shuning
 * uchun tablardagi sonlar yig'indisi doiradagi ochiqlarga teng. `me`
 * eski imzo uchun qoldi.
 */
export function inboxViewWhere(
  view: InboxView,
  _me: string,
  r = 'r',
  co = 'co',
): string {
  const open = `${r}.status = 'pending'`;
  const ai = inboxAiActiveSql(r, co);
  // Javob kutmoqda — mijoz kutyapti VA AI javob bermayapti: AI endi
  // yozayotgan suhbat (3 daqiqagacha — `AI_REPLY_GRACE_MINUTES`) «AI
  // gaplashyapti» da; undan ko'p javobsiz — AI to'xtagan, odam kerak.
  const ws = inboxWaitingSql(r);
  const waiting = `(${ws} IS NOT NULL AND (NOT ${ai}
    OR ${ws} < now() - make_interval(mins => ${AI_REPLY_GRACE_MINUTES})))`;
  switch (view) {
    case 'waiting':
      return waiting;
    case 'due':
      return `${open} AND NOT ${waiting} AND ${r}.callback_at IS NOT NULL AND ${r}.callback_at <= now()`;
    case 'later':
      return `${open} AND NOT ${waiting} AND ${r}.callback_at IS NOT NULL AND ${r}.callback_at > now()`;
    case 'ai':
      return `${open} AND NOT ${waiting} AND ${r}.callback_at IS NULL AND ${ai}`;
    case 'working':
      return `${open} AND NOT ${waiting} AND ${r}.callback_at IS NULL AND NOT ${ai}`;
    case 'closed':
      // Birlashtirilgan murojaat — boshqasining nusxasi, yopilganlarda ko'rinmaydi.
      return `${r}.status NOT IN ('pending', 'merged')`;
  }
}

/**
 * Murojaat ro'yxatning qaysi guruhida — `inboxViewWhere` ning o'zi, lekin
 * tayyor ustunlardan (`waiting_since`, `ai_active`, `callback_at`): og'ir ichki
 * so'rovlar har guruh uchun qayta hisoblanmaydi. Tengligi bazali testda.
 */
export function inboxGroupSql(x = 'x'): string {
  return `(CASE
    WHEN ${x}.waiting_since IS NOT NULL AND (NOT ${x}.ai_active
      OR ${x}.waiting_since < now() - make_interval(mins => ${AI_REPLY_GRACE_MINUTES})) THEN 'waiting'
    WHEN ${x}.callback_at <= now() THEN 'due'
    WHEN ${x}.callback_at IS NOT NULL THEN 'later'
    WHEN ${x}.ai_active THEN 'ai'
    ELSE 'working' END)`;
}

/**
 * Kutish (TS aksi, Instagram shakli uchun) — xabarlar ro'yxatidan: oxirgi
 * javobimizdan keyingi birinchi mijoz xabari.
 */
export function waitingSince(
  messages: { direction: 'in' | 'out'; sentAt: Date }[],
): Date | null {
  let since: Date | null = null;
  for (const m of [...messages].sort(
    (a, b) => a.sentAt.getTime() - b.sentAt.getTime(),
  )) {
    if (m.direction === 'out') since = null;
    else if (!since) since = m.sentAt;
  }
  return since;
}

/** Belgi sanaydigan ishlar — doira va holat bo'yicha. */
export interface InboxTodo {
  mineWaiting: number;
  mineDue: number;
  unownedWaiting: number;
  unownedDue: number;
  allWaiting: number;
  allDue: number;
}

/** Doirada nechta mijozga JAVOB KERAK: yozib kutayotgani va qo'ng'iroq vaqti kelgani. */
export function inboxNeed(n: InboxTodo): Record<InboxScope, number> {
  return {
    mine: n.mineWaiting + n.mineDue,
    unowned: n.unownedWaiting + n.unownedDue,
    all: n.allWaiting + n.allDue,
  };
}

/**
 * Sahifa QAYERDA ochiladi: menyu belgisi sanagan ish ko'rinadigan joyda.
 * Ilgari operator doim «Meniki, Javob kutmoqda» ga tushardi: belgida mas'ulsiz
 * 4 ta kutib tursa ham sahifa «Javob kutayotgan mijoz yo'q» derdi (2026-12-23).
 * Avval o'zining ishi, keyin hech kim olmagan mijoz.
 */
export function inboxStart(
  operator: boolean,
  n: InboxTodo,
): { scope: InboxScope; view: InboxView } {
  if (!operator) {
    return {
      scope: 'all',
      view: !n.allWaiting && n.allDue ? 'due' : 'waiting',
    };
  }
  if (n.mineWaiting) return { scope: 'mine', view: 'waiting' };
  if (n.mineDue) return { scope: 'mine', view: 'due' };
  if (n.unownedWaiting) return { scope: 'unowned', view: 'waiting' };
  if (n.unownedDue) return { scope: 'unowned', view: 'due' };
  return { scope: 'mine', view: 'waiting' };
}
