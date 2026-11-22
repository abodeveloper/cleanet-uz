import { normalizeUzPhone } from '../telegram-bot/telegram.types';
import {
  estimateCalc,
  estimateTotalText,
  type CustomerAiReply,
} from '../customer-bot-ai/customer-bot-ai-rules';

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
    : "Xabaringiz uchun rahmat! Savolingizni operatorimizga yetkazdim — tez orada javob beradi.";
}

/**
 * Mijoz xabaridagi O'zbekiston telefon raqami — AI emas, SERVER topadi
 * (model raqamni buzishi yoki o'ylab topishi mumkin). Raqam bo'lak-bo'lak
 * yozilishi odatiy: «+998 90 123 45 67», «90-123-45-67», «(90) 1234567».
 * Ikki xil raqam bo'lsa — birinchisi.
 */
export function findUzPhone(text: string | null | undefined): string | null {
  if (!text) return null;
  const candidates = text.match(/\+?\d[\d\s\-().]{7,18}\d/g) ?? [];
  for (const c of candidates) {
    const digits = c.replace(/\D/g, '');
    // 9 raqam (90 123 45 67) yoki 998 bilan 12 raqam — boshqasi telefon emas
    // (o'lcham «300 400», summa, buyurtma raqami).
    if (digits.length !== 9 && !(digits.length === 12 && digits.startsWith('998'))) {
      continue;
    }
    const phone = normalizeUzPhone(digits);
    if (phone) return phone;
  }
  return null;
}

/**
 * Instagram javobi — ODDIY matn (HTML yo'q, tugma yo'q). Taxminiy narx va
 * kerak bo'lsa korxona telefoni SERVER tomonidan qo'shiladi (model raqam
 * yozmaydi — Telegram'dagi «Aloqa» tugmasining o'rni).
 */
export function instagramReplyText(
  reply: Pick<CustomerAiReply, 'answer' | 'intent' | 'estimate'>,
  locale: 'uz' | 'ru',
  companyPhone: string | null,
): string {
  const parts = [reply.answer.trim()];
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
  return parts.join('\n');
}
