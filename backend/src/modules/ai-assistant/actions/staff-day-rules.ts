import type { AttendanceAbsenceKind } from '../../../common/settings/attendance-rules';
import { foldText, isQuestionLike } from './action-text.util';
import { nameHits, peopleIn, wordsOf, type Person } from './people-in-text';

/** «Umid bugun kelmaydi, kasal», «Kamola murojaatini Jasurga ber». Modelsiz. Sof. */
export type AbsenceRequest = {
  /** `null` — sababi aytilmagan. */
  kind: AttendanceAbsenceKind | null;
  /** 0 — bugun, −1 — kecha; `null` — boshqa kun (bu yerdan yozilmaydi). */
  day: 0 | -1 | null;
};

const ABSENT =
  /kelma(di|ydi|yapti|s ekan|gan)|(ishga|bugun|kecha) chiqma(di|ydi)|kel(a olma|olma)|(bugun|kecha|ishda) yoq|не (приш[её]л|прид[её]т|вышел|выйдет|вышла|пришла)|(?<!\p{L})absent|won.?t come|didn.?t come/u;
const WRITE = /deb (yoz|belgila)|yozib qoy|belgilab qoy|отметь|запиши|mark/u;
const KINDS: Array<[RegExp, AttendanceAbsenceKind]> = [
  [/sababsiz|ogohlantirma|без причин|прогул|unexcused/u, 'unexcused'],
  [
    /kasal|shamolla|shifoxona|tobi yoq|боле|заболел|sick|(?<!\p{L})ill/u,
    'sick',
  ],
  [
    /javob (ol|sora)|tatil|ruxsat (ol|sora)|sababli|отпрос|отпуск|(?<!\p{L})leave/u,
    'leave',
  ],
];
const OTHER_DAY =
  /ertaga|indin|kelasi|keyingi|shanba|juma(?!n)|\d+\s*-?\s*(yan|fev|mar|apr|may|iyun|iyul|avg|sen|okt|noy|dek)|завтра|понедельник|вторник|сред[ау]|четверг|пятниц|суббот|воскрес|tomorrow/u;
const NOT_THIS = /eslat|izoh|xabar (yubor|yoz)|напомн|remind/u;

export function parseAbsence(message: string): AbsenceRequest | null {
  const folded = foldText(message);
  const lower = message.toLowerCase();
  const has = (re: RegExp) => re.test(folded) || re.test(lower);
  if (!has(ABSENT) || has(NOT_THIS) || isQuestionLike(message)) return null;
  const kind = KINDS.find(([re]) => has(re))?.[1] ?? null;
  // «Mijoz kelmadi» — gap; yozish so'ralmagan va sababi ham yo'q.
  if (!kind && !has(WRITE)) return null;
  return {
    kind,
    day: has(OTHER_DAY) ? null : has(/kecha(?!si)|вчера|yesterday/u) ? -1 : 0,
  };
}

export type LeadAssign = {
  /** Kimga; `me` — o'ziga. Bir nechta — aniqlashtiriladi. */
  to: Person[] | 'me';
  /** Murojaat egasini izlash uchun qolgan gap. */
  rest: string;
};

const LEAD = /murojaat|zayavka|обращени|заявк|(?<!\p{L})(lead|request)/u;
const GIVE =
  /(?<!\p{L})(ber|topshir|otkaz)ilsin|(?<!\p{L})(ber|topshir|otkaz|biriktir|tayinla)(?!il|gan|di|ish|ma)|передай|назначь|assign|(?<!\p{L})give/u;

/** «… Jasurga ber»: kimga ekani — «-ga» qo'shimchali xodim ismi. */
export function parseLeadAssign(
  message: string,
  staff: Person[],
): LeadAssign | null {
  if (!isLeadAssign(message)) return null;
  const words = message.split(/\s+/);
  const plain = words.map((w) => wordsOf(w).join(''));
  if (plain.some((w) => /^(menga|ozimga|mne|мне|me)$/.test(w))) {
    return {
      to: 'me',
      rest: words
        .filter((_, i) => !/^(menga|ozimga|mne|me)$/.test(plain[i]))
        .join(' '),
    };
  }
  const at = plain.findIndex(
    (w) =>
      /(ga|ka|qa)$/.test(w) && staff.some((p) => nameHits([w], p.name) > 0),
  );
  if (at < 0) return { to: [], rest: message };
  // «Jasur Toshmatovga» — ismi ham shu odamniki.
  const from =
    at > 0 &&
    staff.some((p) => nameHits([plain[at - 1], plain[at]], p.name) > 1)
      ? at - 1
      : at;
  return {
    to: peopleIn(plain.slice(from, at + 1), staff),
    rest: words.filter((_, i) => i < from || i > at).join(' '),
  };
}

export function isLeadAssign(message: string): boolean {
  const folded = foldText(message);
  const lower = message.toLowerCase();
  const has = (re: RegExp) => re.test(folded) || re.test(lower);
  return has(LEAD) && has(GIVE) && !has(NOT_THIS) && !isQuestionLike(message);
}
