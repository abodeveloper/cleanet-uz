import type { OrderRequestDeclineReason } from '../../../entities/customer-order-request.entity';
import { extractUzPhone, foldText } from './action-text.util';
import { parseWhen, readEither, type SpokenWhen } from './action-when';

/**
 * Qo'ng'iroq NATIJASI: «Kamola javob bermadi», «Sardor ertaga soat 11 da qayta
 * qo'ng'iroq qil dedi», «901234567 voz kechdi, qimmat ekan». Modelsiz: natija
 * operatorning ish hisobiga (gaplashgan, buyurtma bo'lgan) kiradi. Sof.
 */
export type LeadOutcomeRequest =
  | { result: 'no_answer' }
  | { result: 'callback'; when: SpokenWhen | null }
  | { result: 'declined'; reason: OrderRequestDeclineReason | null };

const NOT_THIS =
  /eslat|izoh|xabar (yubor|yoz)|shikoyat|haydovchi|напомн|жалоб|remind/u;
const NO_ANSWER =
  /javob ber(ma|may)|(telefon|goshak|trubka)\S*\s+(kotarma|olma)|chiqolma|chiqa olma|tushib bolma|boglana? ?olma|boglanib bolma|aloqaga chiqma|telefoni ochiq|не дозвон|kotarma(di|yapti)|telefoni ochirilgan|не (отвеча|ответил|бер[её]т|взял)|недоступ|did ?n[o']?t answer|no answer/u;
const DECLINED =
  /voz kech|rad et(di|yapti)|kerak emas (ekan|dedi)|(xohlama|olma|berma)(di|yapti|yman)(?= de)|xohlama(di|yapti)|fikridan qayt|отказал|передумал|не нужно|declined|refused/u;
const CALL_BACK =
  /qayta (qongiroq|telefon|aloqa)|keyinroq|(qongiroq|telefon|tel) qil|gaplashamiz|gaplashaylik|перезвон|позвон|call (me )?back|call (him|her) back/u;
/**
 * Odam bilan GAPLASHILGANI aytilishi shart: natija «gaplashildi» deb sanaladi.
 * «Kamolaga ertaga qo'ng'iroq qo'y» — reja, natija emas (`schedule_call`).
 */
const SPOKE =
  /(?<!\p{L})dedi|(?<!\p{L})aytdi|soradi|gaplashdi[mk]|iltimos qildi|просил|сказал|поговорил|asked|said/u;

const REASONS: Array<[RegExp, OrderRequestDeclineReason]> = [
  [
    /boshqa (joy|firma|korxona|yer)|друг(ое|ую|ой) (место|фирм|компан)|elsewhere/u,
    'went_elsewhere',
  ],
  [/qimmat|narx|дорого|цен|expensive|price/u, 'price'],
  [/hudud|uzoq|bormaymiz|далеко|район|area/u, 'out_of_area'],
  [
    /vaqt\S*.{0,20}(togri kelma|toplama|mos kelma)|не подош\S* время|schedule/u,
    'schedule',
  ],
  [/boshqa sabab|другая причина|other reason/u, 'other'],
  [
    /kerak emas|fikridan qayt|ozi yuv|не нужно|передумал|not needed/u,
    'not_needed',
  ],
];

export function parseLeadOutcome(
  message: string,
  now = new Date(),
): LeadOutcomeRequest | null {
  const folded = foldText(message);
  const lower = message.toLowerCase();
  const has = (re: RegExp) => re.test(folded) || re.test(lower);
  if (has(NOT_THIS) || /\?/.test(message)) return null;
  if (has(DECLINED)) {
    return {
      result: 'declined',
      reason: REASONS.find(([re]) => has(re))?.[1] ?? null,
    };
  }
  if (has(CALL_BACK) && has(SPOKE)) {
    const { when } = readEither(message, (text) => parseWhen(text, now));
    return { result: 'callback', when };
  }
  return has(NO_ANSWER) ? { result: 'no_answer' } : null;
}

/**
 * Aytilgan sabab korxona ro'yxatidan. Avval korxonaning O'Z sababi («kimyoviy
 * vositadan qo'rqdi») — nomi gapda bo'lsa; keyin tayyor sabab. O'chirilgan
 * sabab tanlanmaydi: ekranda ham yo'q, saqlashda rad etiladi.
 */
export function pickDeclineReason(
  message: string,
  said: OrderRequestDeclineReason | null,
  active: { code: string; name: string }[],
): { code: string; name: string } | null {
  const text = foldText(message);
  const own = active
    .filter((a) => a.code.startsWith('own_') && text.includes(foldText(a.name)))
    .sort((a, b) => b.name.length - a.name.length)[0];
  return own ?? active.find((a) => a.code === said) ?? null;
}

export type OpenLead = {
  id: string;
  name: string | null;
  phone: string | null;
};

/** Qo'shimchalar: «Kamolaga», «Sardorning», «Alidan». */
export const NAME_SUFFIX = /^(ga|ka|ni|ning|dan|da|la|lar|xon|jon|aka|opa)*$/;
const digits = (v: string | null) => (v ?? '').replace(/\D/g, '').slice(-9);

/**
 * Gapdagi odam OCHIQ murojaatlar orasidan: telefon bo'lsa — faqat telefon,
 * aks holda eng ko'p so'zi mos kelganlar. Bir nechta teng — hammasi (karta
 * chiqmaydi, qaysi biri so'raladi).
 */
export function matchLeads<T extends OpenLead>(
  message: string,
  leads: T[],
): T[] {
  const phone = extractUzPhone(message);
  if (phone) {
    return leads.filter((l) => digits(l.phone) === digits(phone));
  }
  const said = foldText(message).split(/[^\p{L}\d]+/u);
  const tail = said.find((w) => /^\d{4}$/.test(w));
  // Aytilgan familiya (yoki bosh harfli boshqa ism) murojaatda bo'lmasa — bu
  // BOSHQA odam: «Kamola Saidova» ning murojaati yopilgan bo'lsa, natija
  // «Kamola Nazarova» ga yozilib ketardi (baza sinovi, 2026-12-25).
  const named = message
    .split(/[^\p{L}‘'`’ʻ]+/u)
    .filter(
      (w, i) =>
        /(ov|ev|yev|ova|eva|yeva)(ga|ka|ni|ning|dan)?$/.test(foldText(w)) ||
        (i > 0 && /^\p{Lu}\p{Ll}/u.test(w)),
    )
    .map(foldText);
  let best = 0;
  let hits: T[] = [];
  for (const lead of leads) {
    const words = foldText(lead.name ?? '')
      .split(/[^\p{L}]+/u)
      .filter((w) => w.length >= 3);
    const score = words.filter((w) =>
      said.some((s) => s.startsWith(w) && NAME_SUFFIX.test(s.slice(w.length))),
    ).length;
    const stranger = named.some(
      (s) =>
        !words.some(
          (w) => s.startsWith(w) && NAME_SUFFIX.test(s.slice(w.length)),
        ),
    );
    if (!score || stranger || score < best) continue;
    if (score > best) hits = [];
    best = score;
    hits.push(lead);
  }
  const exact = tail ? hits.filter((l) => digits(l.phone).endsWith(tail)) : [];
  return exact.length ? exact : hits;
}
