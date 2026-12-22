import { CancelReasonCategory } from '../../../common/enums';
import { extractOrderRef } from '../tools/assistant-message.util';
import {
  extractUzPhone,
  foldText,
  isQuestionLike,
  matchesAny,
  stripPhones,
} from './action-text.util';

/**
 * Buyurtma OCHISH va BEKOR QILISH buyruqlari — sof qoidalar, MODELSIZ
 * (2026-12-22). Ilgari buyruqni model o'qirdi: «yangi buyurtma bor shuni
 * yaratib ber», «901234567 raqamiga buyurtma yaratish kerak» tanilmas, model
 * esa «men buyurtma yaratmayman» derdi. Endi so'z → qoida → karta yoki bitta
 * aniq savol.
 */

const ORDER = '(?:buyurtma|buyrutma|zakaz|zakas)';
/** Buyruq shakli: «och», «ochib ber», «ochish kerak» — «ochilgan», «ochiq» emas. */
const FORM =
  '(?:ing|gin|vor|aylik|amiz|sang\\S*|moqchi\\S*|ib\\s+(?:ber|qoy|yubor)\\S*|i?sh\\s+kerak)?(?![a-z])';
const CREATE_UZ = new RegExp(
  [
    `${ORDER}\\S*(?:\\s+[^.?!]{0,30}?)?\\s(?:och|yarat|rasmiylashtir)${FORM}`,
    `(?<![a-z])(?:och|yarat|rasmiylashtir)${FORM}\\s+[^.?!]{0,25}?${ORDER}`,
    `yangi\\s+${ORDER}(?:ni)?\\s+(?:qosh|kirit|yoz|qabul\\s+qil)${FORM}`,
    // «Sardorga yangi buyurtma: 2 ta gilam» — fe'lsiz.
    `(?:ga|ka|qa|uchun)\\s+yangi\\s+${ORDER}\\s*(?:$|[:,—–-])`,
  ].join('|'),
);
const CREATE_RU_EN =
  /(открой|откройте|создай|создайте|оформи|оформите|сделай|добавь)\s+(\S+\s+){0,3}?заказ(?![а-я])|(?:create|open|make|add)\s+(?:an?\s+|new\s+)*order\b/;
/** «Buyurtma» bor, lekin so'ralgani boshqa narsa (hisobot, izoh, aksiya…). */
const CREATE_NOT =
  /hisobot|jadval|grafik|diagramma|excel|eksel|aksiya|promokod|elon|izoh|eslat|xabar|havola|qoida|kartasi/;

export function isCreateOrderCommand(message: string): boolean {
  const t = foldText(stripPhones(message));
  if (!CREATE_UZ.test(t) && !CREATE_RU_EN.test(message.toLowerCase())) {
    return false;
  }
  if (isQuestionLike(message) || CREATE_NOT.test(t)) return false;
  // «№ 12 buyurtmani och» — mavjud buyurtmani KO'RSATISH, yangisi emas.
  return extractOrderRef(stripPhones(message)) === null;
}

const CANCEL_UZ =
  /bekor\s+qil(?:ing|gin|vor|aylik|amiz|sang\S*|moqchi\S*|ib\s+(?:ber|qoy|yubor)\S*|ish\s+kerak)?(?![a-z])/;
const CANCEL_RU_EN =
  /(?:отмени|отмените|отменить)(?![а-я])|\bcancel\s+(?:the\s+)?order\b/;
/** «Bekor qil» dan OLDINDAGI narsa buyurtma bo'lmasa — bu boshqa amal. */
const CANCEL_OTHER =
  /eslatma|kuzat|ogohlantir|shoshilinch|qongiroq|tolov|chiqim|xarajat|chegirma|haydovchi|aksiya|promokod|elon|buyum|izoh|напомин|наблюд|срочн|звон|оплат|расход|скидк/;

/** «12 ni bekor qil», «7-buyurtmani bekor qil» — umumiy ajratgich ko'rmaydigan shakllar. */
function cancelRef(message: string): string | null {
  const clean = stripPhones(message);
  const ref = extractOrderRef(clean);
  if (ref && /^\d+$/.test(ref)) return ref;
  const m =
    /(?<!\d)(\d{1,8})\s*-?\s*(?:chi|inchi|nchi|raqamli)?\s*-?(?:ni|sini)?\s*(?:buyurtma\S*|zakaz\S*)?\s*bekor/.exec(
      foldText(clean),
    ) ??
    /(?:отмен\S*)\s+(?:заказ\S*\s+)?(\d{1,8})(?!\d)/.exec(clean.toLowerCase());
  return m ? m[1] : null;
}

export type CancelRequest = {
  orderRef: string | null;
  reason: string;
  category: CancelReasonCategory;
};

export function isCancelOrderCommand(message: string): boolean {
  const t = foldText(message);
  const raw = message.toLowerCase();
  const uz = CANCEL_UZ.exec(t);
  const other = CANCEL_RU_EN.exec(raw);
  if (!uz && !other) return false;
  const before = uz ? t.slice(0, uz.index) : raw;
  if (CANCEL_OTHER.test(before) || isQuestionLike(message)) return false;
  return (
    cancelRef(message) !== null ||
    matchesAny(/buyurtma|zakaz|заказ|order/, message)
  );
}

/** Sabab — xodimning o'z gapi, buyruq qismisiz («№ 12 ni bekor qil, …»). */
export function cancelReasonOf(message: string): string {
  const A = "[‘'`’ʻ]?";
  return message
    .replace(
      /(?:buyurtma|zakaz|буюртма|заказ|order)?\s*(?:[#№]\s*\d+|\b\d{1,8}\s*-?\s*(?:chi|inchi|raqamli)?(?=\s*-?(?:ni|buyurtma|zakaz|ни|буюртма)))/gi,
      ' ',
    )
    .replace(
      /(?:bekor\s+qil|бекор\s+қил)\S*(?:\s+(?:ber|qo[‘'`’ʻ]?y|yubor|kerak|бер|қўй|юбор|керак)\S*)?|отмен(?:и|ите|ить)(?![а-яё])|\bcancel(?:\s+the)?(?:\s+order)?\b/gi,
      ' ',
    )
    .replace(
      /(?<![\p{L}])(?:-?ni|-?ни|buyurtma(?:ni|si|sini)?|буюртма(?:ни)?|zakaz(?:ni)?|заказ|iltimos|илтимос|пожалуйста|please)(?![\p{L}‘'`’ʻ])/giu,
      ' ',
    )
    .replace(
      new RegExp(
        `^[\\s,.:;—–-]*(?:(?:sabab(?:i)?|chunki|сабаб(?:и)?|чунки|причина|потому что|because|reason)[\\s,.:;—–-]+)?|${A}[\\s,.:;—–-]+$`,
        'gi',
      ),
      '',
    )
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .trim()
    .slice(0, 300);
}

/** Tartib muhim: «rad javob berdi» — voz kechdi, «javob bermayapti» — aloqa yo'q. */
const CANCEL_CATEGORY: Array<[RegExp, CancelReasonCategory]> = [
  [
    /narx|qimmat|chegirma|дорог|цен[аыу]|price|expensive/,
    CancelReasonCategory.PRICE,
  ],
  [
    /javob ber(may|ma[dyg])|kotarma|boglan|telefon\S* (ochiq|ochir)|uyda yoq|не отвеч|не берет|no answer/,
    CancelReasonCategory.NO_CONTACT,
  ],
  [
    /xato|notogri|dublikat|takror|ikki marta|adash|sinov|ошиб|дубл|mistake|duplicate|test/,
    CancelReasonCategory.ENTRY_ERROR,
  ],
  [
    /sifat|dogi?(?![a-z])|hid(?![a-z])|norozi|shikast|качеств|quality/,
    CancelReasonCategory.QUALITY,
  ],
  [
    /muddat|vaqt|kech(ik|ga)|ulgur|срок|врем|schedule|late/,
    CancelReasonCategory.SCHEDULE,
  ],
  [
    /manzil|uzoq|hudud|zona|адрес|далеко|address/,
    CancelReasonCategory.LOGISTICS,
  ],
  [
    /rad|kerak emas|voz kech|fikr|xohlama|istama|kerakmas|отказ|передум|не нуж|refus|changed/,
    CancelReasonCategory.CUSTOMER_REFUSED,
  ],
];

export function cancelCategoryOf(reason: string): CancelReasonCategory {
  for (const [re, c] of CANCEL_CATEGORY) if (matchesAny(re, reason)) return c;
  return CancelReasonCategory.OTHER;
}

export function parseCancelRequest(message: string): CancelRequest {
  const reason = cancelReasonOf(message);
  // «ha», «xo'p» kabi qoldiq sabab emas — sabab buyurtma tarixida qoladi.
  const ok = reason.replace(/[^\p{L}]/gu, '').length >= 4;
  return {
    orderRef: cancelRef(message),
    reason: ok ? reason : '',
    category: ok ? cancelCategoryOf(reason) : CancelReasonCategory.OTHER,
  };
}

// ─── Buyurtma ochish ───────────────────────────────────────────────────────

export type CreateOrderRequest = {
  phone: string | null;
  mode: 'workshop' | 'on_site';
  /** Olib kelish: haydovchi yoki mijozning o'zi. */
  pickup: 'driver' | 'customer';
  express: boolean;
  /** Xodimning so'zi (buyruq va telefonsiz) — buyurtma izohiga. */
  note: string;
};

/**
 * Ism bo'la olmaydigan so'zlar (`foldText` shaklida). Mavjud mijoz bazadagi
 * nom bilan AYNAN solishtiriladi, shuning uchun ro'yxat asosan YANGI mijoz
 * ismini ajratishga kerak.
 */
const NOT_NAME =
  /^(\d.*|.{1,2}|buyurtma\S*|buyrutma\S*|zakaz\S*|yangi|yngi|och|oching|ochib|ochish|ochsang|ochaylik|yarat\S*|rasmiylashtir\S*|qosh|kirit\S*|yoz|yozib|kerak|shuni|shunga|unga|uning|ber|bering|bergin|berib|berolasanmi|qoy|qoying|yubor\S*|raqam\S*|telefon\S*|tel|nomer\S*|mijoz\S*|odam\S*|klient\S*|uchun|togri|tugri|mayli|iltimos|menga|biz|bizga|sen|siz|hozir|bugun\S*|ertaga\S*|indinga\S*|soat\S*|kuni|gilam\S*|palos\S*|korpa\S*|adyol\S*|parda\S*|yostiq\S*|matras\S*|divan\S*|kreslo\S*|mebel\S*|toshak\S*|chexol\S*|yuv\S*|dona|joyida|tezkor\S*|ekspress|express|shoshilinch\S*|ozi|olib|keldi|keladi|kelgan|keltir\S*|haydovchi\S*|tsex\S*|manzil\S*|qarz|qarzi\S*|toladi|toladim|toladik|tolandi|tolov\S*|naqd\S*|click|klik|karta\S*|kartasi\S*|ming|mingga|million|mln|som|somga|berdi|berdim|berdik|uzdi|yopdi|oldim|oldik|qabul|qildim|qil|bor|ismi|ism|familiyasi|izoh\S*|открой\S*|создай\S*|заказ\S*|клиент\S*|новый|для|otkroy\S*|sozday\S*|klient\S*|noviy|dlya|create|open|order|new|for|customer)$/;

export type NameToken = {
  /** Asl yozilishi (qo'shimchasiz). */
  text: string;
  /** Solishtirish variantlari: to'liq va qo'shimchasiz («sardorga», «sardor»). */
  variants: string[];
  /** Familiya shakli («Rahimov», «Karimova») — mos kelmasa boshqa odam. */
  surname: boolean;
  capital: boolean;
  /** Matndagi o'rni — ketma-ket ism-familiya bitta nom. */
  index: number;
};

const SUFFIX = /(ning|dan|ga|ka|qa|ni)$/;

export function nameTokens(message: string): NameToken[] {
  const words = stripPhones(message)
    .replace(/[^\p{L}\p{N}‘'`’ʻʼ\s-]/gu, ' | ')
    .split(/\s+/)
    .filter(Boolean);
  const out: NameToken[] = [];
  words.forEach((w, index) => {
    const folded = foldText(w).replace(/^-+|-+$/g, '');
    if (!folded || w === '|' || NOT_NAME.test(folded)) return;
    const base = folded.replace(SUFFIX, '');
    const cut = base.length >= 3 && base !== folded;
    const variants = cut ? [folded, base] : [folded];
    out.push({
      text: cut
        ? w.replace(/-?(ning|dan|ga|ka|qa|ni|нинг|дан|га|ка|қа|ни)$/i, '')
        : w,
      variants,
      surname: variants.some((v) =>
        /.{2}(ov|ev|ova|eva|yev|yeva|ogli|qizi|zoda)$/.test(v),
      ),
      capital: /^\p{Lu}/u.test(w),
      index,
    });
  });
  return out;
}

/** «Ismi …» yoki bitta bosh harfli ketma-ketlik; ikkilanilsa `null` (so'raladi). */
export function newCustomerNameOf(message: string): string | null {
  const said =
    /(?<!\p{L})(?:ismi|исми|имя|name)(?:\s+is)?\s*[:—–-]?\s*([\p{L}‘'`’ʻ-]+(?:\s+[\p{L}‘'`’ʻ-]+){0,2})/iu.exec(
      message,
    );
  const tokens = said
    ? nameTokens(said[1])
    : nameTokens(message).filter((t) => t.capital);
  if (tokens.length === 0) return null;
  for (let i = 1; i < tokens.length; i++) {
    if (tokens[i].index !== tokens[i - 1].index + 1) return null;
  }
  return tokens.length <= 3 ? tokens.map((t) => t.text).join(' ') : null;
}

/** «Ismini yozing» savoliga javob — butun gap ism bo'lishi kerak. */
export function nameAnswerOf(message: string): string | null {
  const text = stripPhones(message)
    .replace(
      /(?<!\p{L})(?:mijoz(?:ning)?|uning|ismi|исми|мижоз(?:нинг)?|имя)(?!\p{L})/giu,
      ' ',
    )
    .replace(/[^\p{L}‘'`’ʻʼ\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const words = text.split(' ').filter(Boolean);
  if (words.length === 0 || words.length > 4 || text.length < 2) return null;
  if (
    /^(yoq|kerak|kerakmas|bekor|toxta|ha|xop|mayli|bilmayman)/.test(
      foldText(text),
    )
  )
    return null;
  return text.slice(0, 100);
}

export function parseCreateOrder(message: string): CreateOrderRequest {
  const t = foldText(message);
  return {
    phone: extractUzPhone(message),
    mode: /joyida|uyida yuv|на дому|на месте|on.?site/.test(t)
      ? 'on_site'
      : 'workshop',
    pickup: /ozi (olib kel|tashlab|keltir)|сам привез/.test(t)
      ? 'customer'
      : 'driver',
    express: /tezkor|ekspress|express|экспресс/.test(t),
    note: createNoteOf(message),
  };
}

const DETAIL =
  /gilam|palos|korpa|adyol|parda|yostiq|matras|divan|kreslo|toshak|chexol|oyinchoq|ertaga|indinga|bugun|soat|manzil/;

/** Buyruq qismidan keyingi gap: «… och: 2 ta gilam, ertaga 10 da» → izoh. */
export function createNoteOf(message: string): string {
  const clean = stripPhones(message).replace(/\s+/g, ' ').trim();
  // Buyruq bo'lagi (ikki nuqta, vergul yoki yangi gapgacha) tashlanadi — lekin
  // unda buyum yoki vaqt aytilgan bo'lsa («Sardorga ertaga soat 10 ga buyurtma
  // och, 2 ta gilam») butun gap qoladi: vaqt yo'qolmasin.
  const parts = clean
    .split(/\s*[:;\n]\s*|[,.]\s+|\s[—–]\s/)
    .map((p) => p.trim());
  const command = parts.filter(isCreateOrderCommand);
  if (command.some((p) => DETAIL.test(foldText(p)))) return clean.slice(0, 500);
  return parts
    .filter(
      (p) =>
        p &&
        !command.includes(p) &&
        !/^(raqami|telefoni?|tel|ismi)(?!\p{L})/iu.test(p) &&
        /\d|\p{L}{3}/u.test(p),
    )
    .join(', ')
    .slice(0, 500);
}
