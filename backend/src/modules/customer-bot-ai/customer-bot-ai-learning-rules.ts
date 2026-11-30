/**
 * AI O'RGANISH — sof qoidalar (bazaga ham, modelga ham tegmaydi).
 *
 * Rahbar (2026-11-30): «AI o'zini o'zi yaxshilab borishi kerak». Korxona
 * bilimi kichik (katalog ≤ 40, savol-javob ≤ `CUSTOMER_BOT_FAQ_MAX`) va
 * HAR savolda to'liq promptga boradi — qidiruv (RAG) muammo emas edi.
 * Yo'q narsa — halqa: AI bilmagan savol va operatorning javobi hech qayerga
 * qaytmasdi. Endi kuniga bir marta ulardan savol-javob QORALAMASI
 * tayyorlanadi, rahbar tasdiqlasa `ai.faq` ga qo'shiladi.
 *
 * Rad etilgan variant — avtomatik o'rganish (rahbar tanlovi): operator bitta
 * mijozga aytgan «sizga 10% qilamiz» hammaga va'da bo'lib qolardi, AI aytgani
 * esa korxonaning va'dasi.
 */
import {
  CUSTOMER_BOT_FAQ_A_MAX,
  CUSTOMER_BOT_FAQ_Q_MAX,
} from '../../common/settings/customer-bot';

/** Qancha kunlik yozishma o'qiladi (kunlik ish, o'tkazib yuborilgan kun ham qoplanadi). */
export const LEARN_DAYS = 7;
/** Modelga ko'pi bilan shuncha savol (narx va prompt hajmi). */
export const LEARN_MAX_PAIRS = 40;
/** Bitta tahlildan ko'pi bilan shuncha taklif. */
export const LEARN_MAX_SUGGESTIONS = 5;
/** Kutayotgan takliflar shundan ko'p bo'lsa yangi tahlil qilinmaydi — rahbar ko'rib ulgursin. */
export const LEARN_PENDING_MAX = 20;
/** «Hozir tahlil qilish» — soatiga bir marta (pul). */
export const LEARN_MANUAL_COOLDOWN_MINUTES = 60;

/** Mijoz savoli va (bo'lsa) operatorning javobi. `answer` null — AI ham, operator ham javob bermagan. */
export type LearnPair = { question: string; answer: string | null };

export type LearnSuggestion = {
  question: string;
  answer: string;
  examples: LearnPair[];
  hits: number;
};

const SMALL_TALK_RE =
  /^\s*(assalom\w*|salom\w*|va\s*alaykum\w*|rahmat\w*|raxmat\w*|ok|okey|xo['‘’`]?p|mayli|ha|yo['‘’`]?q|ассалом\w*|салом\w*|рахмат|раҳмат|здравствуйте|привет|спасибо|ок|да|нет|хорошо)(\s+\S+)?\s*[.!?)]*\s*$/i;

/** O'rganishga yaramaydigan xabar: salom, «ha», raqamning o'zi, juda qisqa. */
export function isLearnable(p: LearnPair): boolean {
  const q = p.question.trim();
  if (q.length < 6) return false;
  if (SMALL_TALK_RE.test(q)) return false;
  if (/^[\d\s+()-]+$/.test(q)) return false;
  return true;
}

/** Savolni solishtirish uchun: harf va raqam, kichik harf, apostroflar bir xil. */
export function normQuestion(s: string): string {
  return s
    .toLowerCase()
    .replace(/[‘’`ʻʼ]/g, "'")
    .replace(/[^\p{L}\p{N}']+/gu, ' ')
    .trim();
}

/** Shaxsiy ma'lumot / bir martalik narsa — umumiy bilimga KIRMAYDI. */
const PERSONAL_RE =
  /(\+?998[\s-]?\d{2}|\b\d{2}[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}\b)|https?:\/\/|t\.me\/|www\.|[#№]\s?\d+|@\w{3,}/i;

export function learningSystemPrompt(companyName: string): string {
  return [
    `Siz «${companyName}» gilam va buyum yuvish korxonasi mijoz botining bilim bazasini to'ldiruvchisiz.`,
    "Pastda mijozlarning savollari va (bo'lsa) operatorning javobi. Ulardan KO'P mijozga yaraydigan UMUMIY savol-javoblar tayyorlang — rahbar ko'rib, tasdiqlasa bot shu javobni beradi.",
    'Qoidalar:',
    "- Faqat takrorlanadigan, umumiy savol (xizmat nima, qancha quriydi, dog' ketadimi, qanday to'lanadi). Bitta mijozning shaxsiy ishi (uning buyurtmasi, manzili, vaqti) — CHIQARMANG.",
    "- Javob FAQAT operator yozgan ma'noda. Operator javob bermagan bo'lsa answer — bo'sh qator (rahbar o'zi yozadi). O'zingizdan narx, muddat, chegirma, va'da QO'SHMANG.",
    '- Shu mijozga berilgan chegirma, aniq kun/soat, ism, telefon, manzil, buyurtma raqami, havola — KIRITMANG.',
    "- «MAVJUD» ro'yxatidagi savollarni (ma'nosi bir xil bo'lsa ham) takrorlamang.",
    "- Savol — mijoz tilida qisqa («Gilam qancha vaqtda quriydi?»), javob — 1–3 gap, «siz» bilan, o'zbek tilida, lotin yozuvida.",
    `- Ko'pi bilan ${LEARN_MAX_SUGGESTIONS} ta; arzigulik narsa bo'lmasa — bo'sh ro'yxat.`,
    '- sources — shu savol-javob qaysi qatorlardan (raqamlari) olingan.',
  ].join('\n');
}

export function learningUserText(pairs: LearnPair[], known: string[]): string {
  const lines = ['MIJOZ SAVOLLARI:'];
  pairs.forEach((p, i) => {
    lines.push(`[${i}] Mijoz: ${p.question.slice(0, 400)}`);
    lines.push(
      p.answer
        ? `    Operator: ${p.answer.slice(0, 400)}`
        : '    Operator: (javob yo‘q — AI ham bilmagan)',
    );
  });
  lines.push('', 'MAVJUD (takrorlamang):');
  if (known.length === 0) lines.push('- yo‘q');
  for (const k of known.slice(0, 80)) lines.push(`- ${k.slice(0, 200)}`);
  return lines.join('\n');
}

export function learningSchema(): Record<string, unknown> {
  return {
    type: 'OBJECT',
    properties: {
      items: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            question: { type: 'STRING' },
            answer: { type: 'STRING' },
            sources: { type: 'ARRAY', items: { type: 'NUMBER' } },
          },
          required: ['question', 'answer', 'sources'],
        },
      },
    },
    required: ['items'],
  };
}

const clean = (v: unknown, max: number) =>
  typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';

/**
 * Model qaytargani SERVER tekshiradi: uzunlik, shaxsiy ma'lumot, takror
 * (mavjud savol-javob va avvalgi takliflar), dalil (`sources`) bo'lishi shart.
 * Javobsiz taklif faqat operator javob bermagan savoldan bo'lishi mumkin.
 */
export function judgeSuggestions(
  raw: unknown,
  pairs: LearnPair[],
  known: string[],
): LearnSuggestion[] {
  const items =
    raw &&
    typeof raw === 'object' &&
    Array.isArray((raw as { items?: unknown }).items)
      ? (raw as { items: unknown[] }).items
      : [];
  const seen = new Set(known.map(normQuestion));
  const out: LearnSuggestion[] = [];
  for (const it of items) {
    if (!it || typeof it !== 'object') continue;
    const r = it as Record<string, unknown>;
    const question = clean(r.question, CUSTOMER_BOT_FAQ_Q_MAX);
    const answer = clean(r.answer, CUSTOMER_BOT_FAQ_A_MAX);
    const src = Array.isArray(r.sources)
      ? [...new Set(r.sources.map(Number))].filter(
          (n) => Number.isInteger(n) && n >= 0 && n < pairs.length,
        )
      : [];
    if (question.length < 6 || src.length === 0) continue;
    if (PERSONAL_RE.test(question) || PERSONAL_RE.test(answer)) continue;
    // Javob yozilgan, lekin hech bir manbada operator javobi yo'q — model
    // o'zi to'qigan (va'da bo'lishi mumkin). Bo'sh javob — rahbar yozadi.
    if (answer && !src.some((n) => pairs[n].answer)) continue;
    const key = normQuestion(question);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({
      question,
      answer,
      examples: src.slice(0, 3).map((n) => ({
        question: pairs[n].question.slice(0, 300),
        answer: pairs[n].answer?.slice(0, 300) ?? null,
      })),
      hits: src.length,
    });
    if (out.length >= LEARN_MAX_SUGGESTIONS) break;
  }
  return out;
}
