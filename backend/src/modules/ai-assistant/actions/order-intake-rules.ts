import { toLatin } from '../../driver-tracking/geo-place-rules';
import {
  extractUzPhone,
  foldText,
  matchesAny,
  plainCode,
  stripPhones,
} from './action-text.util';
import { parseWindow, type SpokenWindow } from './action-when';
import {
  isCreateOrderCommand,
  isOrderTalk,
  nameAnswerOf,
  nameTokens,
} from './order-action-rules';

/**
 * Yangi buyurtma suhbati: xodim gapidan TAFSILOT (nima yuviladi, manzil,
 * qachon, izoh). Gapni model bo'laklarga ajratadi, lekin har bo'lak xodimning
 * O'Z so'zlaridan bo'lishi shart (`grounded`) va vaqtni QOIDA o'qiydi
 * (`parseWindow`) — uydirilgan manzil yoki soat kartaga tushmaydi. Model
 * ishlamasa `ruleDetails` yetadi. Sof funksiyalar (2026-12-22).
 */
export type OrderDetails = {
  name: string | null;
  items: string | null;
  address: string | null;
  window: SpokenWindow | null;
  /** Aytilgan vaqt o'tib ketgan yoki bunday sana yo'q — qayta so'raladi. */
  windowPast: boolean;
  /** Vaqt bilan KUN ham aytilgan. */
  dayNamed?: boolean;
  note: string | null;
};

export const EMPTY_DETAILS: OrderDetails = {
  name: null,
  items: null,
  address: null,
  window: null,
  windowPast: false,
  note: null,
};

const GOODS =
  'gilam|palos|korpa|adyol|parda|yostiq|matras|divan|kreslo|toshak|chexol|oyinchoq|pled|mebel|stul|ковр|ковер|ковёр|палас|одеял|штор|подуш|матрас|диван|кресл|carpet|rug';
const ITEM = new RegExp(`(?<![a-zа-я])(${GOODS})`);
const ITEM_COUNT = new RegExp(
  `(\\d+|bir|ikki|uch|tort|besh|olti|yetti|sakkiz|toqqiz|on)\\s*(ta|dona|шт)?\\s*(\\S+\\s+){0,2}(${GOODS})|(${GOODS})\\S*\\s*[-–—:]?\\s*\\d+\\s*(ta|dona|шт)`,
);
const PLACE =
  /(?<![a-zа-я])(manzil|adres|tuman|rayon|mfy|mavze|mahalla|maxalla|kocha|kochasi|kvartal|dom|xonadon|podyezd|podezd|etaj|massiv|daha|qishloq|shahar|yonida|yonidagi|oldida|roparasi|orqasida|moljal|orientir|bozori|maktab|\d+\s*-?\s*uy|uy\s*\d+|адрес|район|улиц|ул\.|дом|квартир|кв\.|квартал|массив|мкр|подъезд|этаж|рядом|напротив)/;
const SKIP =
  /(?<![a-zа-я])(bilma|bilmi|malum emas|nomalum|aytmadi|aytmagan|keyin (aniq|ayt|bil|yoz|toldir|soray)|sorab (kor|bil)|shunday(ligicha|icha)? (och|yarat|qoldir)|hozircha (yoq|shu)|не знаю|неизвестно|не сказал|уточн|потом|don.?t know|not sure|unknown|skip|later)/;

/** «O'lchamini bilmayman» — odatiy hol, qabulda o'lchanadi: javob emas. */
const SIZE_UNKNOWN =
  /(?:(?:lekin|ammo|faqat|но|а)\s+)?(?:o[‘'`’ʻ]?lcham|hajm|razmer|kvadrat|metr|ўлчам|ҳажм|размер)\p{L}*\s+(?:\S+\s+){0,2}?(?:bilma|билма|aniq emas|не зна|неизв)\p{L}*(?:\s*(?:ekan|экан))?/giu;
const dropSize = (text: string): string => text.replace(SIZE_UNKNOWN, ' ');

/** «Bilmayman», «yo'q», «shundayligicha och» — tafsilotsiz davom etiladi. */
export function isSkipAnswer(text: string): boolean {
  const t = dropSize(text);
  return (
    (matchesAny(SKIP, t) &&
      !/\d/.test(t) &&
      !matchesAny(ITEM, t) &&
      parseWindow(toLatin(t)).window === null) ||
    /^(yoq|yo|shu|hech narsa|hammasi shu|нет|no)[\s.!]*$/.test(foldText(t))
  );
}

export type UnknownField = 'name' | 'address' | 'time' | 'items' | 'all';

const FIELD_WORDS: Array<[RegExp, Exclude<UnknownField, 'all'>]> = [
  [/(?<![a-z])(ismi|ismni|ism)(?!oil)|имя|как зовут|(?<![a-z])name/, 'name'],
  [/manzil|adres|qayer|(?<![a-z])uyi|адрес|где|address|where/, 'address'],
  [/vaqt|qachon|soat|kuni|врем|когда|time|when/, 'time'],
  [/nechta|gilam|buyum|nima yuv|сколько|что стир|how many/, 'items'],
];

/**
 * Xodim NIMANI bilmasligini aytdi: «manzilini aytmadi» — manzil so'ralmaydi,
 * vaqti esa so'raladi. Nimaligi aytilmasa — hammasi.
 */
export function unknownFields(text: string): Set<UnknownField> {
  const out = new Set<UnknownField>();
  for (const part of dropSize(text).split(/[,;.\n]+/)) {
    if (!matchesAny(SKIP, part)) continue;
    const named = FIELD_WORDS.filter(([re]) => matchesAny(re, part));
    if (named.length === 0) out.add('all');
    for (const [, field] of named) out.add(field);
  }
  return out;
}

/**
 * Xato terilgan telefon: 8–13 raqam, lekin o'zbek raqami emas. Ilgari jimgina
 * e'tiborsiz qolib, «Kimga buyurtma ochamiz?» deb so'ralardi.
 */
export function brokenPhoneOf(text: string): string | null {
  if (extractUzPhone(text)) return null;
  for (const m of text.matchAll(
    /(?<![\d№#])\+?\d(?:[\s()-]{0,2}\d){6,13}(?!\d)/g,
  )) {
    const digits = m[0].replace(/\D/g, '');
    if (digits.length === 9 || /^(998|8?9\d|33|88|77|50|20)/.test(digits)) {
      // «1 500 000» — summa: uchtadan guruhlangan nollar.
      if (/^\d{1,3}(?:[\s]\d{3})+$/.test(m[0]) && /000$/.test(digits)) continue;
      return m[0].trim();
    }
  }
  return null;
}

/** Telefonlarsiz matn — xato terilgani ham: u izohga tushmasin. */
export function withoutPhones(text: string, mark = ' '): string {
  const clean = stripPhones(text, mark);
  const broken = brokenPhoneOf(clean);
  return broken ? clean.replace(broken, mark) : clean;
}

/** Matndagi hamma telefonlar — ikkinchisi «qo'shimcha raqam». */
export function allPhones(text: string): string[] {
  const out: string[] = [];
  let rest = plainCode(text);
  for (
    let p = extractUzPhone(rest);
    p && out.length < 5;
    p = extractUzPhone(rest)
  ) {
    if (!out.includes(p)) out.push(p);
    const tail = p.slice(4).split('').join('[\\s()-]*');
    const next = rest.replace(new RegExp(`(?:\\+?998[\\s(-]*)?${tail}`), ' ; ');
    if (next === rest) break;
    rest = next;
  }
  return out;
}

const tokens = (text: string): string[] =>
  foldText(text)
    .replace(/(\d)(\p{L})/gu, '$1 $2')
    .replace(/(\p{L})(\d)/gu, '$1 $2')
    .split(/[^\p{L}\d]+/u)
    .filter(Boolean);

const SUFFIX = /^(?:da|ga|dan|ni|ning|i|si|im)$/;

/**
 * Model qaytargan bo'lak xodim gapida BORMI: raqam — aynan o'zi, so'z — asl
 * so'zning boshi («Sergeli» ← «sergelida»). Bitta begona so'z ham bo'lsa —
 * butun bo'lak rad (model manzilni «to'ldirib» yubormasin).
 */
export function grounded(value: unknown, source: string): string | null {
  if (typeof value !== 'string') return null;
  const text = value.replace(/\s+/g, ' ').trim().slice(0, 300);
  const need = tokens(text);
  if (need.length === 0) return null;
  const have = tokens(source);
  const ok = need.every((w) =>
    /^\d+$/.test(w)
      ? have.includes(w)
      : have.some(
          (h) =>
            h === w ||
            (w.length >= 3 && h.startsWith(w)) ||
            // «12-uy» ← «12 uyda»: ikki harfli so'zga faqat qo'shimcha qo'shiladi.
            (w.length === 2 && h.startsWith(w) && SUFFIX.test(h.slice(2))),
        ),
  );
  return ok ? text : null;
}

/** Vaqt — asl yozuvda, bo'lmasa kirill → lotin nusxasida o'qiladi. */
function windowOf(
  text: string,
  now: Date,
  allowNow: boolean,
): ReturnType<typeof parseWindow> {
  const direct = parseWindow(text, now, allowNow);
  if (direct.window || direct.past || !/[\u0400-\u04FF]/.test(text)) {
    return direct;
  }
  const latin = parseWindow(toLatin(text), now, allowNow);
  return latin.window || latin.past ? latin : direct;
}

/** Kartada alohida qator bo'lgan gap: tur, olib kelish, tezkor. */
const ON_CARD =
  /tezkor|ekspress|экспресс|joyida\s+yuv|на дому|(?<![a-z])ozi\s+(?:\S+\s+)?(?:olib|tashlab|keltir)|haydovchi\S*\s+(?:\S+\s+)?(?:olib|bor)|сам(?:а|и)?\s+(?:привез|принес)/;

/** Izohdan buyruqning o'zi va kartada baribir ko'rinadigan gap olinadi. */
function withoutCommand(note: string | null): string | null {
  const parts = (note ?? '')
    .split(/[,;]+/)
    .map((p) => p.trim())
    .filter(
      (p) =>
        p &&
        // «O'lchamini bilmayman» — izohda foydasiz, o'lcham qabulda olinadi.
        !isSkipAnswer(p) &&
        dropSize(p).trim() !== '' &&
        !isCreateOrderCommand(p) &&
        !isOrderTalk(p) &&
        !(p.split(/\s+/).length <= 6 && matchesAny(ON_CARD, p)),
    );
  return parts.length ? parts.join(', ') : null;
}

/** Model javobi → tekshirilgan tafsilot. Hech narsa o'tmasa ham xato emas. */
export function detailsFromModel(
  data: unknown,
  source: string,
  now = new Date(),
): OrderDetails {
  const d = (data && typeof data === 'object' ? data : {}) as Record<
    string,
    unknown
  >;
  const clean = withoutPhones(source);
  const when = grounded(d.when, clean);
  const parsed = when ? windowOf(when, now, true) : null;
  const name = grounded(d.name, clean);
  const note = [
    withoutCommand(grounded(d.note, clean)),
    // Vaqt deb ajratilgan, lekin o'qib bo'lmagan gap yo'qolmasin.
    when && !parsed?.window && !parsed?.past ? when : null,
  ].filter(Boolean);
  return {
    name: name && nameAnswerOf(name),
    items: grounded(d.items, clean),
    address: grounded(d.address, clean),
    window: parsed?.window ?? null,
    windowPast: parsed?.past ?? false,
    note: note.length ? note.join(', ') : null,
  };
}

const LABEL =
  /^(?:va\s+)?(?:manzili?|adresi?|manzil|izohi?ga\s+yoz|izohi?|vaqti?|адрес|address|мўлжал)\s*[:—–-]?\s*/iu;

/**
 * Gapning KIM va buyruq qismi — manzil emas: «Jasur ismli mijozning telefon
 * raqami va Olmazor tumani», «12-uy manzili bilan kartasini ochib» (2026-12-27).
 */
const NOT_PLACE = [
  /(?<!\p{L})(?:mijoz\s+)?(?:\p{Lu}[\p{L}‘'`’ʻ-]+\s+){1,3}ismli(?:\s+mijoz\p{L}*)?/gu,
  /(?<!\p{L})(?:telefon\s+)?raqam(?:i|li)?\s+(?:va|bilan|orqali)(?!\p{L})/giu,
  /\s+manzil(?:i|da|ida|iga)?(?:\s+(?:bilan|bo[‘'`’ʻ]?yicha))?(?=\s*$|\s+(?:mijoz|karta))/giu,
  /(?<!\p{L})(?:mijoz\p{L}*\s+)?karta(?:si)?(?:ni)?\s+(?:och|yarat)\p{L}*/giu,
];
const withoutWho = (part: string): string =>
  NOT_PLACE.reduce((t, re) => t.replace(re, ' '), part);

/** «Yangi buyurtma och: Jasur, …» — ikki nuqtadan keyingisi tafsilot. */
const afterCommand = (text: string): string =>
  text.replace(/^([^:\n]{0,60}):\s+/, (all, head: string) =>
    isCreateOrderCommand(head) ? `${head}\n` : all,
  );

const isOnlyName = (text: string, words: string[]): boolean =>
  !/\d/.test(text) &&
  nameTokens(text).every((t) => t.variants.some((v) => words.includes(v)));

/**
 * Modelsiz zaxira: gap bo'laklarga (vergul, qator) bo'linadi va har bo'lak
 * bittasiga — buyum, vaqt, manzil yoki izoh. `placeAsked` — manzil so'ralgan:
 * tanilmagan bo'lak ham manzil («Chilonzor 9»).
 */
export function ruleDetails(
  text: string,
  opts: {
    placeAsked?: boolean;
    /** Vaqt so'ralgan: «13 ga», «hozir» ham vaqt. */
    timeAsked?: boolean;
    now?: Date;
    skipWords?: string[];
  } = {},
): OrderDetails {
  const now = opts.now ?? new Date();
  const out: OrderDetails = { ...EMPTY_DETAILS };
  const items: string[] = [];
  const address: string[] = [];
  const note: string[] = [];
  const parts = withoutPhones(afterCommand(dropSize(text)))
    .split(/[,;\n]+|[.!?]+(?=\s|$)/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  for (const raw of parts) {
    const command = isCreateOrderCommand(raw);
    const part = command ? raw : withoutWho(raw).replace(/\s+/g, ' ').trim();
    if (!command && (isSkipAnswer(part) || !/\p{L}{2}|\d/u.test(part)))
      continue;
    const w = windowOf(part, now, !!(opts.placeAsked || opts.timeAsked));
    if (w.window) {
      out.window = w.window;
      out.dayNamed = w.daySaid !== false;
    }
    if (w.past) out.windowPast = true;
    if (command) {
      const folded = foldText(part);
      const item = ITEM_COUNT.exec(folded)?.[0] ?? ITEM.exec(folded)?.[1];
      if (item) items.push(item);
      continue;
    }
    const rest = (w.window ? w.rest : part)
      .replace(/\s+/g, ' ')
      .trim()
      .replace(LABEL, '')
      .replace(
        /\s+(?:turadi|yashaydi|туради|яшайди|(?:bor|бор)(?:\s+(?:ekan|экан))?|ekan|экан)$/iu,
        '',
      );
    const folded = foldText(rest);
    const meat = folded.replace(
      /(?<![a-z])(da|ga|kuni|kelsin|kelib|olib|ket\S*|bor\S*|boring|kerak|ekan|mumkin|boladi|bolsin|vaqt\S*|soat\S*)(?![a-z])/g,
      ' ',
    );
    if (!/[a-zа-я]{3}|\d/.test(meat)) continue;
    // Faqat ism («Yangi mijoz Aziz Karimov», «Nodira») — tafsilot emas.
    if (opts.skipWords && isOnlyName(rest, opts.skipWords)) continue;
    if (matchesAny(ITEM, rest)) items.push(rest);
    else if (matchesAny(PLACE, part)) address.push(rest);
    else if (opts.placeAsked && !w.window) address.push(rest);
    // Manzil vergul bilan davom etadi: «Chilonzor, 9-kvartal, 12».
    else if (address.length && /^\d+\S*$/.test(folded)) address.push(rest);
    else if (!isOrderTalk(rest)) note.push(rest);
  }
  out.items = items.length ? items.join(', ').slice(0, 300) : null;
  out.address = address.length ? address.join(', ').slice(0, 300) : null;
  out.note = note.length ? note.join(', ').slice(0, 300) : null;
  return out;
}

/**
 * «Ertaga 01:00» → «vaqti 13:00»: tuzatishda kun aytilmasa OLDINGI kun
 * qoladi. Ilgari yangi soat bugunga (o'tgan bo'lsa ertaga) tushardi.
 */
export function sameDay(
  next: Pick<OrderDetails, 'window' | 'dayNamed'>,
  before: SpokenWindow | null,
  now = new Date(),
): SpokenWindow | null {
  const w = next.window;
  if (!w || !before || next.dayNamed !== false) return w ?? before;
  const day = (d: Date) =>
    Math.floor((d.getTime() + 5 * 3_600_000) / 86_400_000);
  const shift = (day(before.at) - day(w.at)) * 86_400_000;
  const moved = {
    ...w,
    at: new Date(w.at.getTime() + shift),
    end: w.end && new Date(w.end.getTime() + shift),
  };
  return (moved.end ?? moved.at) > now ? moved : w;
}

/**
 * Keyingi javob oldingisini almashtiradi; izohlar qo'shiladi. `now` — «o'tib
 * ketmaganmi» tekshiruvi uchun (testda qotirilgan kun haqiqiy soatga bog'lanmasin).
 */
export function mergeDetails(
  list: OrderDetails[],
  now = new Date(),
): OrderDetails {
  return list.reduce(
    (a, b) => ({
      name: b.name ?? a.name,
      items: b.items ?? a.items,
      address: b.address ?? a.address,
      window: sameDay(b, a.window, now),
      dayNamed: b.window
        ? b.dayNamed !== false || a.dayNamed === true
        : a.dayNamed,
      windowPast: b.window
        ? false
        : b.windowPast || (a.windowPast && !a.window),
      note: [a.note, b.note].filter(Boolean).join(', ').slice(0, 500) || null,
    }),
    EMPTY_DETAILS,
  );
}

/**
 * Xodim aytgan, lekin hech qayerga tushmagan RAQAM bormi (3 ta, 45-xonadon).
 * Bo'lsa — asl gap izohda qoladi: model bir narsani tushirib qoldirsa ham
 * ma'lumot yo'qolmaydi.
 */
export function lostNumbers(source: string, d: OrderDetails): boolean {
  const kept = new Set(
    tokens([d.name, d.items, d.address, d.note].filter(Boolean).join(' ')),
  );
  const rest = d.window
    ? windowOf(withoutPhones(source), new Date(), true).rest
    : withoutPhones(source);
  return tokens(rest).some((w) => /^\d+$/.test(w) && !kept.has(w));
}

export type FixField = 'time' | 'address' | 'phone' | 'any';
const FIX_WORD =
  /ozgart|almashtir|togirla|tugirla|tuzat|xato|notogri|notugri|boshqa (?:vaqt|manzil|raqam|kun)|измени|исправ|поменя|неправильн|неверн|(?<![a-z])(?:change|fix|wrong|edit)(?![a-z])/;
/**
 * «Vaqtni o'zgartir» — NIMASI aytilgan, qanchaga aytilmagan. Bu ham modelga
 * bormaydi: model «o'zgartirdim» deb yozardi, karta esa eskicha qolardi
 * (owner, 2026-12-25).
 */
export function fixRequestOf(text: string): FixField | null {
  if (text.split(/\s+/).length > 10 || !matchesAny(FIX_WORD, text)) return null;
  if (/№|#\d/.test(text)) return null;
  if (matchesAny(/vaqt|soat|kuni|врем|час|time/, text)) return 'time';
  if (matchesAny(/manzil|adres|адрес|address/, text)) return 'address';
  if (matchesAny(/raqam|telefon|nomer|номер|телефон|phone/, text))
    return 'phone';
  return matchesAny(/buyurtma|zakaz|заказ|order|chiqim|qarz/, text)
    ? null
    : 'any';
}

const FIX_FILLER =
  /(?<![a-zа-я])(?:manzil\S*|adres\S*|адрес\S*|address|ozgart\S*|almashtir\S*|togirla\S*|tugirla\S*|tuzat\S*|xato\S*|notogri\S*|notugri\S*|boshqa\S*|kerak|bolsin|qil\S*|ber\S*|ekan|uni|shuni|iltimos|измени\S*|исправ\S*|поменя\S*|неправильн\S*|неверн\S*|change|fix|wrong|edit|the)(?![a-zа-я])/g;

/** Tuzatish so'rovida QIYMAT ham bormi («vaqtni 13:00 ga o'zgartir»). */
export function fixMissing(text: string, now = new Date()): FixField | null {
  const field = fixRequestOf(text);
  if (!field || allPhones(text).length) return null;
  if (windowOf(text, now, true).window) return null;
  if (field === 'address') {
    const left = foldText(text).replace(FIX_FILLER, ' ');
    return /[a-zа-я]{3}|\d/.test(left) ? null : field;
  }
  return field;
}

/**
 * Yo'qolgan raqam bor gapning faqat O'SHA bo'lagi izohga tushadi. Ilgari butun
 * buyruq tushardi: «… raqamiga buyurtma yarat, 2 ta gilam, Chilonzor 5 …».
 * `addressReplaced` — manzil keyin almashtirilgan: eskisi izohda kerak emas.
 */
export function lostParts(
  source: string,
  d: OrderDetails,
  addressReplaced: boolean,
): string[] {
  return source
    .split(/[,;\n]+|[.!?]+(?=\s|$)/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(
      (p) =>
        p &&
        lostNumbers(p, d) &&
        !(
          addressReplaced &&
          !matchesAny(ITEM, p) &&
          /^\p{L}[\p{L}\s'’‘ʻ-]*\d[\p{L}\d\s/-]*$/u.test(p)
        ),
    );
}

/** Karta chiqqach yozilgan gap uni TUZATADImi («vaqti ertaga 15:00 bo'lsin»). */
export function isOrderCorrection(text: string): boolean {
  if (text.split(/\s+/).length > 25) return false;
  if (extractUzPhone(text)) return true;
  const w = windowOf(text, new Date(), false);
  return (
    w.window !== null ||
    w.past ||
    matchesAny(PLACE, text) ||
    matchesAny(ITEM, text) ||
    matchesAny(
      /(?<![a-z])(ismi|manzil|izoh|tezkor|ekspress|joyida|ozi olib kel|haydovchi olib)|имя|адрес|врем|экспресс|(?<![a-z])(name|address)(?![a-z])/,
      text,
    )
  );
}

/** «Ha», «xo'p», «yarat» — karta tugmasi o'rniga yozilgan rozilik. */
export const isYes = (text: string): boolean =>
  /^(ha|hop|xop|xo|mayli|boldi|togri|tugri|hammasi togri|tasdiqla\S*|bajar\S*|yarat\S*|och(aver|ing|gin)?|да|ок|хорошо|верно|создай|yes|ok|okay)([\s,.!]+(ha|yarat\S*|och\S*|togri|tugri|bajar\S*|mayli))*[\s.!]*$/.test(
    foldText(text),
  ) || /^(да|ок|хорошо|верно|создай|подтверждаю)[\s.!]*$/i.test(text.trim());
