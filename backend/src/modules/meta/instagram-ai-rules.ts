import { hasPhotoNote } from '../customer-bot-ai/customer-photo-rules';
import { normalizeUzPhone } from '../telegram-bot/telegram.types';
import {
  estimateCalc,
  inScript,
  estimateTotalText,
  type CustomerAiReply,
} from '../customer-bot-ai/customer-bot-ai-rules';
import { priceAnswerText } from '../customer-bot-ai/price-list';

/**
 * Instagram AI agenti — SOF qoidalar (`InstagramAiAgentService` ishlatadi).
 *
 * Qaror foydalanuvchi bilan kelishilgan (2026-11-19): AI Telegram AI'dan
 * alohida yoqiladi (`companies.instagram_ai_enabled`, standart o'chiq) va
 * operator shu murojaatga BIRINCHI marta yozgach, murojaat yopilguncha jim
 * bo'ladi. Javob qoidalari Telegram bilan bir xil (`customer-bot-ai-rules`).
 *
 * «Operator kerak» (`ai_handoff_at`) — FAQAT belgi va xabar, AI'ni
 * to'xtatmaydi: bitta savolni (chegirma, shikoyat) operator hal qilishi
 * kerakligi suhbatni uzmasin. Jonli sinovda (2026-11-19) aynan shu to'xtash
 * mijozni «nega jim bo'lib qoldingiz?» deb qoldirgan.
 */

/** Mijoz ketma-ket bir nechta xabar yozadi — shuncha kutib BITTA javob. */
export const INSTAGRAM_AI_DEBOUNCE_MS = 4_000;

/** AI nega jim bo'lib operatorga o'tkazdi — kartada belgi va xabar. */
export const INSTAGRAM_AI_HANDOFF_REASONS = [
  'operator', // mijoz odam so'radi / shikoyat / AI bilmaydi
  'failed', // model javob bera olmadi
  'limit', // kunlik AI chegarasi
] as const;
export type InstagramAiHandoffReason =
  (typeof INSTAGRAM_AI_HANDOFF_REASONS)[number];

/**
 * AI shu xabarga javob beradimi. Jim bo'lish sabablari faqat ikki: operator
 * yozgan yoki AI'ni qo'lda to'xtatgan — ikkalasi ham «AI'ga qaytarish» dan
 * KEYIN bo'lsa. Avtomatik qaytish ATAYLAB yo'q: operator «hozir aniqlab
 * aytaman» deb ketgan bo'lishi mumkin, AI aralashsa mijoz chalkashardi.
 */
export function aiShouldAnswer(input: {
  enabled: boolean;
  requestOpen: boolean;
  /** Operator (Cleanet'dan yoki Instagram ilovasidan) qaytarishdan keyin yozgan. */
  humanReplied: boolean;
  /** Operator AI'ni qaytarishdan keyin qo'lda to'xtatgan. */
  paused?: boolean;
}): boolean {
  return (
    input.enabled && input.requestOpen && !input.humanReplied && !input.paused
  );
}

/** Qo'lda to'xtatilganmi: to'xtatish qaytarishdan keyin bo'lsa. */
export function aiPausedNow(
  pausedAt: Date | null,
  resumedAt: Date | null,
): boolean {
  if (!pausedAt) return false;
  return !resumedAt || pausedAt.getTime() > resumedAt.getTime();
}

/**
 * Murojaatni ODAM oldimi — AI shundan keyin jim (2026-11-21, rahbar bilan
 * kelishilgan; Intercom/Kommo naqshi: suhbat xodimga o'tsa bot to'xtaydi).
 * Odam olgani — birinchi bog'lanish (qo'ng'iroq, chatdagi javob), «Olish» /
 * berish (`owner_at`) yoki natija yozilgani (`handled_at`). Ilgari AI faqat
 * operator CHATDA yozsa jim bo'lardi: telefonda «keyinroq qo'ng'iroq
 * qilamiz» deb kelishilgan mijoz yana yozsa AI bundan bexabar javob berar,
 * mas'ulga esa «mijoz yozdi» xabari bormasdi. «AI'ga qaytarish»
 * (`ai_resumed_at`) — faqat undan KEYINGI odam harakati hisoblanadi.
 * SQL aksi — `humanTookOverSql` (`request-inbox.ts`), int-test teng.
 */
export function humanTookOver(r: {
  firstContactAt?: Date | null;
  ownerAt?: Date | null;
  handledAt?: Date | null;
  aiResumedAt?: Date | null;
}): boolean {
  const at = Math.max(
    r.firstContactAt?.getTime() ?? -Infinity,
    r.ownerAt?.getTime() ?? -Infinity,
    r.handledAt?.getTime() ?? -Infinity,
  );
  if (at === -Infinity) return false;
  return !r.aiResumedAt || at > r.aiResumedAt.getTime();
}

/** Mijoz SO'ZLAGAN narsa bo'lishi mumkin bo'lgan ilovalar (stiker, ulashilgan post emas). */
const REAL_MEDIA = new Set(['audio', 'image', 'video', 'file']);

type ThreadRow = {
  direction: string;
  text: string | null;
  attachments?: { type: string; url: string | null }[] | null;
};

/**
 * Oxirgi chiquvchi xabardan keyingi kiruvchilar. `talked` — undan oldin
 * suhbat bo'lgan (ya'ni «yangi murojaat» xabari bu xabarga tegishli emas).
 */
export function pendingRows<T extends ThreadRow>(
  rows: T[],
): { pending: T[]; talked: boolean } {
  const from = rows.map((r) => r.direction).lastIndexOf('out') + 1;
  return {
    pending: rows.slice(from).filter((r) => r.direction === 'in'),
    talked: from > 0,
  };
}

export const hasRealMedia = (r: ThreadRow): boolean =>
  (r.attachments ?? []).some((a) => REAL_MEDIA.has(a.type));

/** Matnsiz ovozli xabar havolasi; matn bo'lsa (yoki eshitilgan bo'lsa) — `null`. */
export function voiceUrlOf(r: ThreadRow): string | null {
  if (r.text?.trim()) return null;
  return (
    (r.attachments ?? []).find((a) => a.type === 'audio' && a.url)?.url ?? null
  );
}

/**
 * Hali ko'rilmagan rasm havolasi. Izohli rasmda ham matn mijozniki, shuning
 * uchun «ko'rilgan» belgisi — matndagi rasm tavsifi.
 */
export function photoUrlOf(r: ThreadRow): string | null {
  if (hasPhotoNote(r.text ?? '')) return null;
  return (
    (r.attachments ?? []).find((a) => a.type === 'image' && a.url)?.url ?? null
  );
}

/**
 * Faylni faqat Meta CDN'idan yuklaymiz: havola webhook tanasidan keladi,
 * ichki manzilga so'rov yuborib bo'lmasin.
 */
export function isMetaMediaUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return (
      u.protocol === 'https:' &&
      !u.port &&
      /(^|\.)(fbsbx\.com|fbcdn\.net|cdninstagram\.com)$/.test(u.hostname)
    );
  } catch {
    return false;
  }
}

/**
 * Eshitilgani javob TEPASIDA (Telegram'da alohida xabar): mijoz noto'g'ri
 * eshitilgan o'lchamni ko'rib tuzatsin. Alohida xabar bo'lsa u «javob berildi»
 * bo'lib, model yiqilganda mijoz javobsiz qolardi.
 */
export function withHeard(
  answer: string,
  heard: string[],
  locale: 'uz' | 'ru',
): string {
  if (!heard.length) return answer;
  const said = heard.join(' ');
  const short = said.length > 200 ? `${said.slice(0, 199)}…` : said;
  return `🎤 ${locale === 'ru' ? 'Вы сказали' : 'Siz aytdingiz'}: «${short}»\n\n${answer}`;
}

/**
 * Model javob bera olmadi yoki chegara tugadi — mijoz javobsiz qolmasin:
 * shablon (modelsiz) bir marta, operatorga o'tkazilganda.
 */
export function holdingMessage(locale: 'uz' | 'ru' | 'uz-cyrl'): string {
  if (locale === 'uz-cyrl') {
    return 'Хабарингиз учун раҳмат! Саволингизни операторимизга етказдим — тез орада жавоб беради.';
  }
  return locale === 'ru'
    ? 'Спасибо за сообщение! Передали ваш вопрос оператору — он ответит в ближайшее время.'
    : 'Xabaringiz uchun rahmat! Savolingizni operatorimizga yetkazdim — tez orada javob beradi.';
}

/**
 * Mijoz xabaridagi O'zbekiston telefon raqami — AI emas, SERVER topadi
 * (model raqamni buzishi yoki o'ylab topishi mumkin). Raqam bo'lak-bo'lak
 * yozilishi odatiy: «+998 90 123 45 67», «90-123-45-67», «(90) 1234567».
 * Ikki xil raqam bo'lsa — birinchisi.
 */
export function findUzPhone(text: string | null | undefined): string | null {
  return findUzPhones(text)[0]?.phone ?? null;
}

/**
 * Matndagi HAMMA raqamlar, tartib bilan. Raqam bo'lak-bo'lak yoziladi
 * («93 522 17 76»), ikki raqam esa faqat bo'shliq bilan ajralgan bo'lishi
 * mumkin («935221776 935221777») — guruhlar ketma-ket yig'iladi va 9 raqam
 * (yoki 998 bilan 12) bo'lganda raqam chiqadi. Ilgari ikkinchi holat bitta
 * 18 xonali «raqam» bo'lib, umuman tanilmasdi.
 */
export function findUzPhones(
  text: string | null | undefined,
): { phone: string; start: number; end: number }[] {
  if (!text) return [];
  const out: { phone: string; start: number; end: number }[] = [];
  // Raqamli bo'laklar: orasida faqat bo'shliq, chiziq, qavs, nuqta.
  for (const run of text.matchAll(/\+?\d[\d\s\-().]*\d|\+?\d/g)) {
    const groups = [...run[0].matchAll(/\d+/g)].map((g) => ({
      d: g[0],
      at: run.index! + g.index!,
    }));
    let acc = '';
    let start = -1;
    for (let k = 0; k < groups.length; k++) {
      const g = groups[k];
      if (!acc) start = g.at;
      acc += g.d;
      // «99 812 34 56» — 998 bilan boshlanadigan MAHALLIY raqam: keyingi
      // guruh 12 ga yetkazmasa, shu 9 raqam telefon.
      const next = groups[k + 1]?.d.length ?? 0;
      const done =
        (acc.length === 9 &&
          (!acc.startsWith('998') || !next || acc.length + next > 12)) ||
        (acc.length === 12 && acc.startsWith('998'));
      if (done) {
        const phone = normalizeUzPhone(acc);
        if (phone) out.push({ phone, start, end: g.at + g.d.length });
        acc = '';
      } else if (
        acc.length > 12 ||
        (acc.length > 9 && !acc.startsWith('998'))
      ) {
        // Telefon emas (summa, o'lcham) — shu guruhdan qayta boshlanadi.
        acc = g.d.length <= 9 ? g.d : '';
        start = g.at;
      }
    }
  }
  return out;
}

/** «X emas», «X xato», «X не» — rad etilgan raqam. */
const NEGATED_AFTER_RE =
  /^\s*[,.:;)-]?\s*(emas|xato|noto['‘’`]?g['‘’`]?ri|эмас|хато|не\s|не$|неправильн|ошиб)/i;
/** Tuzatish so'zlari — qisman tuzatish («oxiri 77») faqat shular bilan. */
const CORRECTION_RE =
  /uzr|uzur|xato|adash|to['‘’`]?g['‘’`]?ri(si)?|emas|tuzat|узр|хато|адаш|тўғри|эмас|ошиб|неправ|исправ|извин|правильн/i;
const PARTIAL_RE =
  /(oxir(?:i|gi|gisi)?|охири|охирги|последн\w*|в\s+конце|конце)\D{0,25}?(\d{2,4})(?!\d)/i;

/**
 * Mijoz yozgan raqam yoki raqam TUZATISHI — SERVER, model emas.
 *  - to'liq raqam: oxirgi rad etilmagan raqam («76 emas, 77» → 77;
 *    ilgari birinchisi — xato raqam — olinardi);
 *  - qisman: «adashibman, oxiri 77» — joriy raqamning oxirgi raqamlari
 *    almashtiriladi (faqat tuzatish so'zi bo'lsa va joriy raqam ma'lum).
 * `null` — yangi raqam yo'q yoki joriysi bilan bir xil.
 */
export function phoneFromMessage(
  text: string | null | undefined,
  current: string | null,
): string | null {
  if (!text) return null;
  // Bir nechta xabar birga kelsa — ketma-ket, har biri o'zidan oldingi
  // holatga («935221776» keyin «uzr, oxiri 77» → 77; teskari tartibda emas).
  let cur = current;
  for (const line of text.split('\n')) cur = phoneFromLine(line, cur) ?? cur;
  return cur && cur !== current ? cur : null;
}

function phoneFromLine(text: string, current: string | null): string | null {
  const found = findUzPhones(text).filter(
    (p) => !NEGATED_AFTER_RE.test(text.slice(p.end, p.end + 30)),
  );
  const full = found.length ? found[found.length - 1].phone : null;
  if (full) return full === current ? null : full;
  if (!current || !CORRECTION_RE.test(text)) return null;
  const m = PARTIAL_RE.exec(text);
  if (!m) return null;
  const local = current.replace(/^\+998/, '');
  const tail = m[2];
  if (local.length !== 9 || tail.length >= local.length) return null;
  const next = `+998${local.slice(0, 9 - tail.length)}${tail}`;
  return next === current ? null : next;
}

/** Xabar 1000 bayt; ovoz matni va telefonga joy qoladi. */
const PRICE_LIST_MAX_BYTES = 850;

/**
 * Instagram javobi — ODDIY matn (HTML yo'q, tugma yo'q). Taxminiy narx va
 * kerak bo'lsa korxona telefoni SERVER tomonidan qo'shiladi (model raqam
 * yozmaydi — Telegram'dagi «Aloqa» tugmasining o'rni).
 */
export function instagramReplyText(
  reply: Pick<
    CustomerAiReply,
    'answer' | 'intent' | 'estimate' | 'lang' | 'prices'
  >,
  locale: 'uz' | 'ru',
  companyPhone: string | null,
  /** To'lov havolalari (`pay` niyati, server `resolvePayLink` dan). */
  payLinks: { orderNumber: number; amount: number; url: string }[] = [],
): string {
  const parts = [
    reply.prices
      ? priceAnswerText(reply.prices, reply.lang, {
          fits: (t) => Buffer.byteLength(t, 'utf8') <= PRICE_LIST_MAX_BYTES,
        })
      : reply.answer.trim(),
  ];
  if (payLinks.length) {
    const som = locale === 'ru' ? 'сум' : 'so‘m';
    parts.push('');
    for (const p of payLinks) {
      const sum = Math.round(p.amount)
        .toString()
        .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
      parts.push(
        `${locale === 'ru' ? 'Оплатить' : 'To‘lash'} №\u00a0${p.orderNumber}, ${sum} ${som}: ${p.url}`,
      );
    }
  }
  if (reply.estimate) {
    const e = reply.estimate;
    parts.push(
      '',
      `${e.serviceName} — ${locale === 'ru' ? 'примерно' : 'taxminan'} ${estimateTotalText(e, locale)}`,
      estimateCalc(e, locale),
      locale === 'ru'
        ? 'Итоговая сумма — после замера изделия.'
        : 'Yakuniy summa buyum o‘lchangandan keyin aniqlanadi.',
    );
  }
  // Faqat aloqa so'ralganda — har «operator» javobiga raqam qo'shish
  // suhbatni anketaga aylantirardi.
  if (companyPhone && reply.intent === 'contact') {
    parts.push(
      '',
      `${locale === 'ru' ? 'Телефон' : 'Telefon'}: ${companyPhone}`,
    );
  }
  // Birinchi bo'lak — modelniki, qolgani server qo'shgani.
  return [parts[0], ...parts.slice(1).map((p) => inScript(p, reply.lang))].join(
    '\n',
  );
}
