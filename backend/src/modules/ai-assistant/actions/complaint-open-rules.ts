import type { RatingReason } from '../../../common/settings/customer-bot';
import { extractOrderRef } from '../tools/assistant-message.util';
import { extractUzPhone, foldText, isQuestionLike } from './action-text.util';

/**
 * «Malika Rahimova № 4 gilami uchun shikoyat qildi, dog'i ketmabdi» — mijoz
 * shikoyatini qayd etish. Ilgari AI «avval ekranda qayd eting» deb yo'l
 * ko'rsatardi, xodim esa mijoz bilan telefonda turgan bo'ladi (rol sinovi,
 * 2026-12-25). Sabab va izoh xodimning o'z so'zidan. Sof.
 */
export type ComplaintOpenRequest = {
  orderRef: string | null;
  phone: string | null;
  /** Mijoz ismi qidiriladigan bo'lak — «shikoyat» so'zigacha. */
  who: string;
  reason: RatingReason;
  note: string;
};

const SAID =
  /shikoyat\S*\s+(?:\S+\s+){0,2}(?:qil(?:di|yapti|moqda|ibdi)|bildir(?:di|yapti)|och(?![a-z]|il|iq)|yoz(?!il)|qayd|bor(?![a-z])|tushdi)|(?:mijoz|klient)\S*\s+(?:\S+\s+){0,4}norozi|пожаловал|жалуется|(?:customer|client)\S*\s+(?:\S+\s+){0,4}complain|(?:запиши|оформи|открой)\S*\s+жалоб/u;
const NOT_THIS =
  /shikoyat(?:i|ini|larni|lar|larini)?\s+(?:\S+\s+){0,3}(?:yop|hal(?!i)|korsat|royxat|qancha|nechta)|eslat|necha|qancha|qaysi|закр|покажи|сколько/u;

const REASONS: Array<[RegExp, RatingReason]> = [
  [
    /yirt|teshil|kuy(?:gan|ib|di)|buzil|sin(?:gan|ib)|rang\S* (?:ket|och|ayni|chiq)|kichray|cho.?z|shikast|порва|испорт|полиня/u,
    'damaged',
  ],
  [
    /dog|hid|stain|smell|dirty|iflos|toza emas|yaxshi yuvilma|chala|kir (?:qol|tur)|пятн|запах|гряз/u,
    'stain',
  ],
  [
    /kech(?:ik|di|ir|ga)|vaqtida (?:kel|olib|ber)ma|hali (?:ham )?(?:kel|ber|olib)|kutib qol|kutyap|опозд|задерж|не привез/u,
    'late',
  ],
  [
    /qopol|muomala|xizmat|bad(?:jahl)|gapir|telefon\S* kotarma|javob berma|груб|хам|обслужив/u,
    'service',
  ],
  [/qimmat|narx|pul|hisob|summa|дорог|цен|денег/u, 'price'],
];

export function parseComplaintOpen(
  message: string,
): ComplaintOpenRequest | null {
  const text = message.replace(/\s+/g, ' ').trim();
  const t = foldText(text);
  const lower = text.toLowerCase();
  if (text.length > 600 || text.endsWith('?')) return null;
  const at = SAID.exec(t) ?? SAID.exec(lower);
  if (!at || NOT_THIS.test(t) || NOT_THIS.test(lower)) return null;
  // «Qachon olib kelasizlar» — mijozning gapi, xodimning savoli emas.
  if (isQuestionLike(text.slice(0, at.index + at[0].length))) return null;
  const ref = extractOrderRef(text);
  const cut = text.search(
    /shikoyat|complain|шикоят|жалоб|пожалов|norozi|норози/iu,
  );
  return {
    orderRef: ref && /^\d+$/.test(ref) ? ref : null,
    phone: extractUzPhone(text),
    who: cut > 0 ? text.slice(0, cut) : '',
    reason:
      REASONS.find(([re]) => re.test(t) || re.test(lower))?.[1] ?? 'other',
    note: text.slice(0, 500),
  };
}
