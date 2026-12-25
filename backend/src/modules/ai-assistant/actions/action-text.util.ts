import { toLatin } from '../../driver-tracking/geo-place-rules';

/**
 * Hurmat shakli — buyruqning o'zi: «tasdiqlang», «qiling», «belgilangizlar».
 * Regexlar «qilingan», «belgilangan» ni rad etish uchun «n» ni taqiqlaydi va
 * odobli buyruq ham shu bilan birga tushib qolardi (2026-12-25).
 */
const POLITE =
  /(?<!\p{L})(?:(tasdiqla|belgila|tayinla|tashla|qaytarma|rejala|boshla|tekshirma)ng|((?:rejalashtir|biriktir|topshir|aylantir|ozgartir|uzaytir|kechiktir|ogohlantir|kochir|otkaz|qaytar|bildir|yubor|jonat|eslat|korsat|qoldir|qoy|yop|yoz|och|ayt|ber|qil|sur|et))ing)(?:iz)?(?:lar)?(?!\p{L})/gu;

/**
 * Amal buyruqlarini tanish uchun bitta matn ko'rinishi: kichik harf, kirill →
 * lotin, apostroflarsiz («to‘ladi», «to'ladi», «тўлади» → «toladi»). Ilgari
 * har regex o'zicha yozilgan va kirillcha yozgan xodimning «85 минг бензинга
 * кетди» gapi umuman tanilmasdi.
 */
export function foldText(text: string): string {
  return (
    toLatin(text.toLowerCase())
      .replace(/[‘'`’ʻʼ´]/g, '')
      // Og'zaki qisqartma: «obketing», «opkeldi», «oborvoring».
      .replace(/(?<!\p{L})o[bp]\s?(ket|kel|chiq|bor(?!ot))/gu, 'olib $1')
      .replace(/[\s\u00a0\u202f]+/g, ' ')
      .replace(POLITE, '$1$2')
      .trim()
  );
}

/** Ruscha buyruqlar asl yozuvda, o'zbekchasi `foldText` da — ikkalasi tekshiriladi. */
export function matchesAny(re: RegExp, text: string): boolean {
  return re.test(foldText(text)) || re.test(text.toLowerCase());
}

/** Operator kodlari — «150000000» (summa) telefon deb o'qilmasin. */
const PHONE_SRC =
  '(?<!\\d)(?:\\+?998[\\s-]?)?\\(?(?:20|33|50|55|6\\d|7\\d|88|9\\d)\\)?[\\s-]?\\d{3}[\\s-]?\\d{2}[\\s-]?\\d{2}(?!\\d)';

/** «93lik 522-76-40», «90 talik …» — og'zaki aytilgan operator kodi. */
export const plainCode = (text: string): string =>
  text.replace(
    /(?<!\d)((?:20|33|50|55|6\d|7\d|88|9\d))\s*(?:-?\s*(?:ta)?li(?:k|g|m)\p{L}*|chi)[\s,:-]+(?=\d{3})/giu,
    '$1 ',
  );

/** Matndagi birinchi telefon — `+998XXXXXXXXX`; bo'lmasa `null`. */
export function extractUzPhone(text: string): string | null {
  const m = new RegExp(PHONE_SRC).exec(plainCode(text));
  return m ? `+998${m[0].replace(/\D/g, '').slice(-9)}` : null;
}

export function stripPhones(text: string, mark = ' '): string {
  return plainCode(text).replace(new RegExp(PHONE_SRC, 'g'), mark);
}

/**
 * Savol yoki hisobot so'rovi — BUYRUQ emas. «-mi» faqat fe'l oxirida:
 * «oshdimi», «bormi»; ism («Karimi») tegilmaydi. «Tezkor xizmat ko'rsating» —
 * «ro'yxatni ko'rsat» emas.
 */
const QUESTION =
  /(?<![a-zа-я])(qanday|qanaqa|qayer\S*|qayoq\S*|nega|nimaga|nima|kim|kimga|kimni|kimda|kimlar|kimning|qaysi\S*|qancha\S*|nechta\S*|necha|qachon|(?<!xizmat )korsat\S*|royxat\S*|hisobot\S*|tahlil\S*|solishtir\S*|как|где|почему|зачем|кто|кому|сколько|какие|какой|когда|покажи|список|отч[её]т|how|why|where|who|when|which|what|show|list|report)(?![a-zа-я])|что делать|как быть|(dimi|ganmi|yaptimi|adimi|ydimi|bormi|yoqmi|mumkinmi)(?![a-z])/;

export function isQuestionLike(text: string): boolean {
  return matchesAny(QUESTION, text);
}

export const DIGIT_WORDS: Record<string, number> = {
  bir: 1,
  ikki: 2,
  uch: 3,
  tort: 4,
  besh: 5,
  olti: 6,
  yetti: 7,
  sakkiz: 8,
  toqqiz: 9,
  on: 10,
  yigirma: 20,
  ottiz: 30,
  qirq: 40,
  ellik: 50,
  oltmish: 60,
  yetmish: 70,
  sakson: 80,
  toqson: 90,
};
const MLN = new Set(['million', 'mln', 'milyon']);

/**
 * So'z bilan aytilgan summa → raqam («ellik ming», «bir yarim million»,
 * «ikki yuz ming», «5 yuz ming»): ovozli xabarda shunday keladi. Faqat
 * «ming» yoki «million» bilan tugagan ketma-ketlik — «bir gilam», «uch kun»
 * tegilmaydi. Kirish — `foldText` natijasi.
 */
export function spokenAmountsToDigits(folded: string): string {
  const parts = folded.split(' ');
  const out: string[] = [];
  let i = 0;
  while (i < parts.length) {
    const r = readSpoken(parts, i);
    if (r) {
      out.push(String(r.value));
      i = r.next;
    } else {
      out.push(parts[i]);
      i++;
    }
  }
  return out.join(' ');
}

function readSpoken(
  parts: string[],
  from: number,
): { value: number; next: number } | null {
  let total = 0;
  let current = 0;
  let words = false;
  /** Son raqam bilan boshlangan — undan keyin faqat «yuz», «yarim», «ming». */
  let digits = false;
  let end = -1;
  let i = from;
  for (; i < parts.length; i++) {
    // «mingga», «millionni» — qo'shimcha faqat oxirgi so'zda.
    const raw = parts[i].replace(/[,.;:!?]+$/, '');
    const w = raw.replace(/^(ming|million|mln)(ga|ni|dan|lik)$/, '$1');
    if (w in DIGIT_WORDS && !digits) {
      current += DIGIT_WORDS[w];
      words = true;
    } else if (w === 'yarim') {
      current += 0.5;
      words = true;
    } else if (w === 'yuz') {
      current = (current || 1) * 100;
      words = true;
    } else if (w === 'ming') {
      total += (current || 1) * 1_000;
      current = 0;
      digits = false;
      end = i;
    } else if (MLN.has(w)) {
      total += (current || 1) * 1_000_000;
      current = 0;
      digits = false;
      end = i;
    } else if (/^\d{1,3}$/.test(w) && current === 0) {
      current = Number(w);
      digits = true;
    } else {
      break;
    }
    if (raw !== parts[i] || w !== raw) {
      i++;
      break;
    }
  }
  // «85 ming» (so'zsiz son) — odatdagi yo'l (`parseMoneyAmounts`) o'qiydi.
  if (end < 0 || !words) return null;
  return { value: Math.round(total), next: end + 1 };
}

/** Ikki xonali: «to'qson bir», «qirq», «nol besh». */
function readTwo(w: string[], i: number): [string, number] | null {
  const a = w[i] === 'nol' ? 0 : DIGIT_WORDS[w[i]];
  if (a === undefined) return null;
  const b = DIGIT_WORDS[w[i + 1]];
  if (a === 0 || a >= 10) {
    return b !== undefined && b < 10
      ? [String(a + b).padStart(2, '0'), i + 2]
      : a >= 10
        ? [String(a), i + 1]
        : null;
  }
  return null;
}

/** Uch xonali: «yuz yigirma uch», «besh yuz oltmish», «yetti yuz». */
function readThree(w: string[], i: number): [string, number] | null {
  let n = 1;
  if (w[i] !== 'yuz') {
    n = DIGIT_WORDS[w[i]] ?? 0;
    if (n < 1 || n > 9 || w[i + 1] !== 'yuz') return null;
    i++;
  }
  i++;
  let rest = 0;
  const tens = DIGIT_WORDS[w[i]];
  if (tens !== undefined && tens >= 10) {
    rest = tens;
    i++;
  }
  const unit = DIGIT_WORDS[w[i]];
  if (unit !== undefined && unit < 10 && w[i + 1] !== 'yuz') {
    rest += unit;
    i++;
  }
  return [String(n * 100 + rest), i];
}

/**
 * So'z bilan aytilgan TELEFON → raqam: «to'qson bir yuz yigirma uch qirq besh
 * oltmish yetti» → «911234567». Ovozdan kelgan gapda raqam shunday turadi va
 * AI «telefonini yozing» deb qayta so'rardi (2026-12-25). Faqat to'liq
 * 2+3+2+2 ketma-ketlik; boshqa sonlar tegilmaydi. Gapning qolgani aynan.
 */
export function spokenPhoneToDigits(text: string): string {
  const spans = [...text.matchAll(/[^\s,.;:-]+/g)];
  const words = spans.map((m) => foldText(m[0]));
  for (let i = 0; i < words.length; i++) {
    const op = readTwo(words, i);
    if (!op || !/^(9[0-9]|33|50|55|77|88|20|87)$/.test(op[0])) continue;
    const a = readThree(words, op[1]);
    const b = a && readTwo(words, a[1]);
    const c = b && readTwo(words, b[1]);
    if (!a || !b || !c) continue;
    const from = spans[i].index;
    const last = spans[c[1] - 1];
    return `${text.slice(0, from)}${op[0]}${a[0]}${b[0]}${c[0]}${text.slice(last.index + last[0].length)}`;
  }
  return text;
}

const CYRILLIC = /[\u0400-\u04FF]/;

/**
 * Buyruqni o'zbek lotinida ham tahlil qiladi: `parse` avval asl matnda (lotin,
 * ruscha, inglizcha), bo'lmasa kirill → lotin nusxasida ishlaydi. Topilgan
 * MATN (izoh, xabar) xodimning o'z yozuviga qaytariladi — kirillcha yozgan
 * odamning izohi lotinga aylanib qolmasin.
 */
export function parseAnyScript<T>(
  message: string,
  parse: (text: string) => T | null,
  restore: (value: T, back: (latin: string) => string) => T,
): T | null {
  const direct = parse(message);
  if (direct || !CYRILLIC.test(message)) return direct;
  const latin = parse(toLatin(message));
  return latin && restore(latin, (t) => restoreScript(t, message));
}

/** Lotincha parchani asl (kirill) so'zlarga qaytaradi; mos kelmasa — o'zi. */
export function restoreScript(latin: string, original: string): string {
  const source = original.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let from = 0;
  for (const word of latin.split(/\s+/).filter(Boolean)) {
    let found: string | null = null;
    for (let i = from; i < source.length && found === null; i++) {
      // «yopish» — «ёпишни» ning boshi: kerakli uzunlikdagi bo'lagi olinadi.
      const chars = [...source[i]];
      for (let n = chars.length; n > 0; n--) {
        if (toLatin(chars.slice(0, n).join('')) === word) {
          found = chars.slice(0, n).join('');
          from = i + 1;
          break;
        }
      }
    }
    if (found === null) return latin;
    out.push(found);
  }
  return out.join(' ');
}

/** Buyruqning o'zi: raqam, «shoshilinch qil» va xushmuomalalik so'zlari. */
const URGENT_ORDER_WORDS =
  /№|\d+|(?<![a-z])(ni|ning|ga|chi|nchi|buyurtma\S*|zakaz\S*|gilam\S*|shoshilinch\S*|tezkor\S*|tez|srochn\S*|sdela\S*|qil\S*|qiling\S*|belgila\S*|deb|qoy\S*|ot(?:kaz)?\S*|iltimos|bu|shu|uni|shuni|hozir|zakaz)(?![a-z])/g;

/**
 * Shoshilinchlik sababi — nizoda dalil. Ilgari sabab aytilmasa buyruqning o'zi
 * («№ 12 ni shoshilinch qil») sabab bo'lib yozilardi: buyurtma sahifasida u
 * hech narsa aytmaydi, sabab bordek ko'rinadi (2026-12-25).
 */
export function urgentReasonOf(message: string): string {
  const rest = foldText(message)
    .replace(URGENT_ORDER_WORDS, ' ')
    .replace(/[^a-z]+/g, '');
  return rest.length >= 4
    ? message.trim().replace(/\s+/g, ' ').slice(0, 300)
    : 'Sabab aytilmadi (AI yordamchi orqali)';
}
