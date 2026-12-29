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
const INTO = '(?:baza|tizim|dastur|programma|sistema|royxat)(?:miz)?ga';
const RECORD = '(?:yoz|kirit|qosh|qoy|sol|tushir)';
const CREATE_UZ = new RegExp(
  [
    `${ORDER}\\S*(?:\\s+[^.?!]{0,30}?)?\\s(?:och|yarat|rasmiylashtir)${FORM}`,
    // «Kamola kartasini ochib ber, buyurtmalari …» — karta ochiladi, buyurtma emas.
    `(?<![a-z])(?<!kartasi(?:ni)?\\s)(?:och|yarat|rasmiylashtir)${FORM}\\s+[^.?!]{0,25}?${ORDER}`,
    // «Buyurtmani bazaga yozing», «tizimga buyurtma kiriting» — «yangi» so'zisiz
    // (ovozli suhbat, 2026-12-27). Yalang «yoz» olinmadi: «izohiga yoz», «xabar yoz».
    `${ORDER}(?:ni|si|sini)?\\s+${INTO}\\s+${RECORD}${FORM}`,
    `(?<![a-z])${INTO}\\s+(?:\\S+\\s+){0,3}?${ORDER}(?:ni|si|sini)?\\s+${RECORD}${FORM}`,
    `${ORDER}(?:ni|si|sini)?\\s+(?:kirit|shakllantir|royxatga\\s+ol|qayd\\s+(?:et|qil))${FORM}`,
    `yangi\\s+${ORDER}(?:ni)?\\s+(?:qosh|kirit|yoz|qabul\\s+qil)${FORM}`,
    // «Sardorga yangi buyurtma: 2 ta gilam» — fe'lsiz.
    `(?:ga|ka|qa|uchun)\\s+yangi\\s+${ORDER}\\s*(?:$|[:,—–-])`,
  ].join('|'),
);
const CREATE_RU_EN =
  /(открой|откройте|создай|создайте|оформи|оформите|сделай|добавь)\s+(\S+\s+){0,3}?заказ(?![а-я])|(?:create|open|make|add)\s+(?:an?\s+|new\s+)*order\b/;
/** «Buyurtma» bor, lekin so'ralgani boshqa narsa (hisobot, izoh, aksiya…). */
const CREATE_NOT =
  /hisobot|jadval|grafik|diagramma|excel|eksel|aksiya|promokod|elon|izoh|eslat|xabar|havola|qoida|(?:buyurtma|zakaz)\S*\s+kartasi/;

/**
 * «Buyurtma» so'zisiz aytilgani ham yangi buyurtma: «901234567 gilam
 * yuvdirmoqchi ekan», «kelib gilamini olib ketish kerak». Xodim mijozning
 * gapini aytib beradi — buyruq fe'li bo'lmasligi mumkin.
 */
const WANTS_WASH =
  /(?:gilam|palos|korpa|parda|adyol|kreslo|divan)\S*\s+(?:\S+\s+){0,2}(?:ber|topshir|yubor|tozalat)moqchi\S*|yuvdir(?:moqchi|ish|sin|ar\s+ekan|adigan|ishi)\S*|yuv(?:ish|ib\s+berish)\S*\s+kerak|yuvib\s+ber(?:sin|ish)\S*/;
const PICKUP_WANTED =
  /(?:gilam|palos|korpa|parda|adyol)\S*\s+(?:\S+\s+){0,4}olib\s+ket(?:ish\s+kerak|ish\S*\s+(?:sora|ayt|kerak)\S*|sin|ing)/;
const ORDER_CAME = new RegExp(
  `${ORDER}\\s+(?:kerak(?!\\s+emas)|yozib\\s+(?:qoy|ber)\\S*|qilib\\s+ber\\S*)(?![a-z])|yangi\\s+${ORDER}\\s+(?:bor|keldi|tushdi)(?![a-z])|${ORDER}\\s+(?:bermoqchi|qilmoqchi|bermoqda|berar\\s+ekan)(?!\\s+emas)` +
    // «Bitta ayol zakaz berdi» — hozir kelgan odam; «Sardor kecha zakaz berdi» emas.
    `|(?:bir|bitta|yangi)\\s+(?:odam|ayol|kishi|mijoz|erkak|qiz|bola|klient)\\S*\\s+(?:\\S+\\s+){0,2}${ORDER}\\s+(?:berdi|qildi|beryapti)(?![a-z])`,
);
const WANTS_WASH_RU =
  /(?:хочет|хотят|просит|нужно|надо)\s+(?:\S+\s+){0,3}(?:почистить|постирать|помыть|забрать)\s+(?:\S+\s+){0,2}(?:ков[её]?р|палас|одеял|штор)/;
/** Bular yangi buyurtma emas: qayta yuvish, shikoyat, tugagan ish. */
const WASH_NOT = /qayta\s+yuv|qaytadan|shikoyat|norozi|переч|повторн/;

const PHONE_GOODS =
  /(?<![a-z])(?:gilam|palos|korpa|adyol|parda|matras|divan|kreslo|pled)|olib\s+ket(?:ish|sin|ing)|(?:borib|kelib)\s+olib\s+(?:kel|ket)(?:sin|ing|ish)|(?:kovr|kovyor|palas)/;
const NOT_NEW =
  /tayyor|qarz|tola(?:di|gan|mag)|tolov|yetkaz|yuvil(?:di|gan)|qaytar|topshir|berib\s+yubor|qayer|holat|narx|gotov/;

/** Gapning qaysi bo'lagida buyurtma ochish so'ralgan; yo'q bo'lsa `-1`. */
/** Xabarning O'ZI shu: «yangi zakaz», «yangi buyurtma bor». */
const JUST_NEW = new RegExp(
  `^(?:yana\\s+)?(?:bitta\\s+)?yangi\\s+${ORDER}(?:\\s+(?:bor|kerak|keldi|tushdi|ochamiz|yozamiz))?$`,
);

export function createOrderAt(message: string): number {
  const t = foldText(stripPhones(message));
  if (
    JUST_NEW.test(t.replace(/[\s.!:]+$/, '')) ||
    /^\s*(?:новый\s+заказ|new\s+order)\s*[.!:]*\s*$/i.test(message)
  ) {
    return 0;
  }
  const raw = message.toLowerCase();
  const m = CREATE_UZ.exec(t) ?? ORDER_CAME.exec(t);
  if (m) return m.index;
  const ru = CREATE_RU_EN.exec(raw);
  if (ru) return ru.index;
  if (WASH_NOT.test(t) || WASH_NOT.test(raw)) return -1;
  const wash = WANTS_WASH.exec(t) ?? PICKUP_WANTED.exec(t);
  // Telefon va buyum birga: «90… Aziz, 3 ta gilam bor ekan» — fe'lsiz ham
  // yangi buyurtma. Tayyor, qarz, yetkazish haqidagi gap — yo'q.
  if (!wash && extractUzPhone(message) && !NOT_NEW.test(t)) {
    const goods = PHONE_GOODS.exec(t);
    if (goods) return goods.index;
  }
  if (wash) return wash.index;
  return WANTS_WASH_RU.exec(raw)?.index ?? -1;
}

const INTO_LIST =
  /(?<!\p{L})(?:ro[‘'`’ʻ]?yxat|рўйхат|руйхат)(?:ga|га)\s+(?=ol|qo|kirit|yoz|ол|қў|кирит|ёз)/giu;

export function isCreateOrderCommand(message: string): boolean {
  const at = createOrderAt(message);
  if (at < 0) return false;
  // Savolmi — faqat buyruq turgan GAP bo'yicha: «… och. Manzili qayerda
  // bilmayman» ham buyruq. Bitta gap bo'lsa — butun xabar.
  const parts = message.split(/[.!;\n]+(?=\s|$)/).filter((p) => p.trim());
  const own = parts.find((p) => createOrderAt(p) >= 0) ?? message;
  // «Ro'yxatga oling» — buyruq; «ro'yxatni ko'rsat» — savol.
  if (isQuestionLike(own.replace(INTO_LIST, ' '))) return false;
  // «Izohiga yoz: it bor» buyruqdan KEYIN kelsa — shu buyurtmaning izohi.
  const before = foldText(stripPhones(message)).slice(0, at);
  const clause = foldText(stripPhones(own.split(/[,:]/)[0]));
  if (CREATE_NOT.test(before) || CREATE_NOT.test(clause)) return false;
  // «№ 12 buyurtmani och» — mavjud buyurtmani KO'RSATISH, yangisi emas.
  return extractOrderRef(stripPhones(message)) === null;
}

/**
 * Buyurtma ustidagi ish — faqat BUYRUQ shaklida (yoki ruschasi, lotinga
 * o'girilgan). «Buyurtma bermadi, qimmat dedi», «kecha buyurtma bergan edi»,
 * «buyurtmasini olib ketdi» — xabar, so'rov emas.
 */
const DO_ORDER = new RegExp(
  `(?<![a-z])(?:(?:yoz|kirit|qosh|och|yarat|rasmiylashtir|shakllantir|joylashtir|tuz|qil|qayd\\s+et)${FORM}|(?:zapishi|vnesi|oformi|primi|sozday)(?:te)?(?![a-z]))`,
);
const DONE_OR_NOT =
  /(?:ber|qoy|yubor|och|yoz|qil)(?:di|gan|il)\S*|(?<![a-z])emas(?![a-z])|voz\s+kech/;
const ORDER_TALK_WORD =
  /^(?:ha|yangi|bitta|shu|unga|uchun|mijozga|iltimos|(?:buyurtma|buyrutma|zakaz)\S*|(?:qil|joylashtir|yoz|kirit|qosh|qoy|ber|och|yarat|rasmiylashtir|shakllantir|tuz|et)\S*|qabul|qayd|ol|oling|olib|bazaga|tizimga|royxatga)$/;
/**
 * «Buyurtma qilib joylashtirib qo'ysangiz» — so'rovning o'zi, izoh emas. HAR
 * so'zi buyruqniki bo'lsagina: «buyurtmani alohida qadoqlab bering» — izoh.
 */
export const isOrderTalk = (part: string): boolean => {
  const words = foldText(part).match(/[a-z]+/g) ?? [];
  return (
    !/\d/.test(part) &&
    words.some((w) => new RegExp(ORDER).test(w)) &&
    words.every((w) => ORDER_TALK_WORD.test(w))
  );
};
/** Bor buyurtma yoki boshqa ish haqida — yangi buyurtma deb so'ralmaydi. */
const OTHER_ORDER_WORK =
  /bekor|qayta|ochir|ozgart|kochir|surib|biriktir|tayinla|shikoyat|norozi|haqida|qongiroq|chegirma|havola|kartasi(?:ni)?\s+(?:och|kor)|otmen|izmeni|perenes/;

/**
 * Buyruq qoidasiga tushmadi, lekin yangi buyurtma so'ralganga o'xshaydi:
 * telefon + «buyurtma» + ish so'zi. Modelga ketsa «ocholmayman» derdi
 * (2026-12-27) — «Yangi buyurtma ochaymi?» deb so'raladi. Ataylab tor: xato
 * moslik xodimni haqiqiy javobdan mahrum qiladi.
 */
export function looksLikeNewOrder(message: string): boolean {
  const t = foldText(stripPhones(message));
  return (
    extractUzPhone(message) !== null &&
    new RegExp(ORDER).test(t) &&
    DO_ORDER.test(t) &&
    !isQuestionLike(message.replace(INTO_LIST, ' ')) &&
    ![NOT_NEW, WASH_NOT, CREATE_NOT, OTHER_ORDER_WORK, DONE_OR_NOT].some((re) =>
      re.test(t),
    ) &&
    extractOrderRef(stripPhones(message)) === null
  );
}

const CANCEL_UZ =
  /bekor\s+qil(?:ing|gin|vor|aylik|amiz|sang\S*|moqchi\S*|ib\s+(?:ber|qoy|yubor)\S*|ish\s+kerak(?!\s*emas|mas))?(?![a-z])/;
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
      /(?:bekor\s+qil|бекор\s+қил)[^\s,.;:]*(?:\s+(?:ber|qo[‘'`’ʻ]?y|yubor|kerak|бер|қўй|юбор|керак)\S*)?|отмен(?:и|ите|ить)(?![а-яё])|\bcancel(?:\s+the)?(?:\s+order)?\b/gi,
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
  mode: 'workshop' | 'on_site';
  /** Olib kelish: haydovchi yoki mijozning o'zi. */
  pickup: 'driver' | 'customer';
  express: boolean;
};

/**
 * Ism bo'la olmaydigan so'zlar (`foldText` shaklida). Mavjud mijoz bazadagi
 * nom bilan AYNAN solishtiriladi, shuning uchun ro'yxat asosan YANGI mijoz
 * ismini ajratishga kerak.
 */
const NOT_NAME =
  /^(\d.*|.{1,2}|buyurtma\S*|buyrutma\S*|zakaz\S*|yangi|yngi|och|oching|ochib|ochish|ochsang|ochaylik|yarat\S*|rasmiylashtir\S*|qosh|kirit\S*|yoz|yozib|ekan|edi|emas|mana|shu|bitta|bir|ikki|uch|tort|besh|olti|yetti|sakkiz|toqqiz|katta|kichik|qilib|qiling|kelib|kelsin|ketsin|ketish\S*|kelish\S*|ertalab\S*|kechqurun\S*|tushdan|keyin|davomida|bilmayman|bilmadim|malum|noma\S*|kocha\S*|mavze\S*|mahalla\S*|kvartal\S*|tuman\S*|xonadon\S*|uy|uyi\S*|uyda|turadi|yashaydi|qongiroq\S*|aytdi\S*|dedi|hajmi\S*|olchami\S*|kerak|shuni|shunga|unga|uning|ber|bering|bergin|berib|berolasanmi|qoy|qoying|yubor\S*|raqam\S*|telefon\S*|tel|nomer\S*|mijoz\S*|odam\S*|klient\S*|uchun|togri|tugri|mayli|iltimos|menga|biz|bizga|sen|siz|hozir|bugun\S*|ertaga\S*|indinga\S*|soat\S*|kuni|gilam\S*|palos\S*|korpa\S*|adyol\S*|parda\S*|yostiq\S*|matras\S*|divan\S*|kreslo\S*|mebel\S*|toshak\S*|chexol\S*|yuv\S*|dona|joyida|tezkor\S*|ekspress|express|shoshilinch\S*|ozi|olib|keldi|keladi|kelgan|keltir\S*|haydovchi\S*|tsex\S*|manzil\S*|qarz|qarzi\S*|toladi|toladim|toladik|tolandi|tolov\S*|naqd\S*|click|klik|karta\S*|kartasi\S*|ming|mingga|million|mln|som|somga|berdi|berdim|berdik|uzdi|yopdi|oldim|oldik|qabul|qildim|qil|bor|ismi|ism|ismini|ismni|aytmadi|aytmagan|bilmadi|ochamiz|keyinroq|familiyasi|izoh\S*|открой\S*|создай\S*|заказ\S*|клиент\S*|новый|для|otkroy\S*|sozday\S*|klient\S*|noviy|dlya|create|open|order|new|for|customer)$/;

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

const TITLE = /^(opa|aka|xola|amaki|toga|buvi|bobo|kelin|hoji|domla)$/;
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
    /(?<!\p{L})(?:ismi|исми|имя|name)(?!\p{L})(?:\s+is)?\s*[:—–-]?\s*([\p{L}‘'`’ʻ-]+(?:\s+[\p{L}‘'`’ʻ-]+){0,2})/iu.exec(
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

/** «Olmazor tumani», «Gulzor MFY» — bosh harfli, lekin joy nomi. */
const PLACE_AFTER =
  /^\p{L}+\s+(?:tuman|rayon|shahar|viloyat|mfy|mahalla|maxalla|mavze|kocha|kvartal|massiv|daha|qishloq)/u;

/**
 * Mijoz ismi aniq aytilgan: «Jasur ismli mijozning», «901112233 Davron. 6 ta
 * gilam», «Jasur, 90 123 45 67, Olmazor tumani» — raqam yonidagi bosh harfli
 * 1–3 so'z. Raqamdan keyin vergul bilan joy nomi kelishi mumkin, shuning uchun
 * unda oldingi so'z ustun.
 */
export function nameBesidePhone(message: string): string | null {
  const named =
    /((?:\p{Lu}[\p{L}‘'`’ʻ-]+\s+){1,3})(?:ismli|исмли)(?!\p{L})/u.exec(message);
  if (named) {
    const own = nameTokens(named[1]);
    if (own.length) return own.map((t) => t.text).join(' ');
  }
  const phone = stripPhones(message, '\u0001');
  const m =
    /\u0001\s*([,;:—–-]?)\s*(\p{Lu}[\p{L}‘'`’ʻ-]+(?:\s+[\p{L}‘'`’ʻ-]+){0,2})/u.exec(
      phone,
    );
  const place = m !== null && PLACE_AFTER.test(foldText(m[2]));
  if (!m || place || m[1]) {
    const before = /((?:\p{Lu}[\p{L}‘'`’ʻ-]+\s*){1,3})[,:—–-]?\s*\u0001/u.exec(
      phone,
    );
    const own = before ? nameTokens(before[1]) : [];
    if (own.length) return own.map((t) => t.text).join(' ');
  }
  if (!m || place) return null;
  const tokens = nameTokens(m[2]);
  const own: NameToken[] = [];
  for (const t of tokens) {
    // Ism bosh harf bilan; «opa», «aka» kichik bo'lishi mumkin.
    if (t.index !== own.length) break;
    if (!t.capital && !TITLE.test(t.variants[t.variants.length - 1])) break;
    own.push(t);
  }
  return own.length ? own.map((t) => t.text).join(' ') : null;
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
  const folded = foldText(text);
  if (/^(yoq|kerak|kerakmas|bekor|toxta|ha|xop|mayli)(?![a-z])/.test(folded)) {
    return null;
  }
  // «Ismini bilmayman», «keyin ochamiz» — ism emas (mijoz shu nom bilan
  // ochilib qolardi).
  if (
    /(?<![a-z])(bilma\S*|bilmi\S*|aytma(?:di|gan)|ayt\S*|ismini|keyin\S*|noma\S*|malum|och(?:amiz|ing|ib|gin|)|yarat\S*)(?![a-z])|не знаю|потом/.test(
      folded,
    )
  ) {
    return null;
  }
  return text.slice(0, 100);
}

/** «Xuddi oldingidek», «avvalgisiday», «как в прошлый раз». */
export const asksSameAsLast = (message: string): boolean =>
  matchesAny(
    /(oldingi|avvalgi|otgan safargi|otgan galgi)\S*(dek|day)(?![a-z])|как (в )?прошл|same as (last|before)/,
    message,
  );

/** Hamma aytilgan gap tartib bilan: keyingisi oldingisini tuzatadi. */
export function parseCreateOrder(said: string[]): CreateOrderRequest {
  const out: CreateOrderRequest = {
    mode: 'workshop',
    pickup: 'driver',
    express: false,
  };
  for (const message of said) {
    if (
      matchesAny(
        /joyida(?!n)|uyi(?:da|ga borib|ga kelib) yuv|yuv\S* (?:uyida|joyida|uyga kelib)(?![a-z])|на дому|на месте|on.?site/,
        message,
      )
    ) {
      out.mode = 'on_site';
    } else if (matchesAny(/olib ketib yuv|tsexda yuv|в цех/, message)) {
      out.mode = 'workshop';
    }
    if (
      matchesAny(
        /ozi\s+(?:\S+\s+)?(?:olib\s+(?:kel|bor)|tashlab|keltir)|сам(?:а|и)?\s+(?:привез|принес)/,
        message,
      )
    ) {
      out.pickup = 'customer';
    } else if (matchesAny(/haydovchi\S*\s+(?:\S+\s+)?(?:olib|bor)/, message)) {
      out.pickup = 'driver';
    }
    if (matchesAny(/tezkor|ekspress|express|экспресс/, message)) {
      out.express = !matchesAny(
        /(?:tezkor|ekspress|экспресс)\s+(?:emas|kerak emas|не)/,
        message,
      );
    }
  }
  return out;
}
