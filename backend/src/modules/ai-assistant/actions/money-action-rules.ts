import { ExpenseCategory } from '../../../common/enums';
import { extractOrderRef } from '../tools/assistant-message.util';
import {
  foldText,
  isQuestionLike,
  spokenAmountsToDigits,
  stripPhones,
} from './action-text.util';

/**
 * AI orqali PUL amallari — sof qoidalar (owner 2026-12-07: «Ha, qur»).
 *
 * Asosiy qoida: summa, usul va tur XODIMNING O'Z SO'ZIDAN, modelsiz o'qiladi.
 * Model «1,5 mln» ni 1,5 deb, «85 ming» ni 85 deb o'qishi — eng ehtimolli
 * jim xato, pulda esa uni keyin topib bo'lmaydi. So'zda summa bo'lmasa yoki
 * ikki xil summa bo'lsa — karta chiqmaydi, AI aniqlashtirishni so'raydi.
 *
 * Rad etilgan: modeldan summa olib, kartada ko'rsatib qo'yish — xodim
 * tasdiqlashda raqamga qaramay «Yozish» ni bosadi (karta ko'p, raqam bitta).
 */

/**
 * `order_payment` — mijozning OCHIQ buyurtma to'lovi («№ 12 uchun 200 000
 * to'landi»). AI uni qabul qilmaydi, lekin alohida taniydi: ilgari «to'landi»
 * so'zi bilan CHIQIM kartasi chiqardi — kirim xarajat bo'lib yozilardi.
 */
export type MoneyActionKind = 'expense' | 'debt' | 'pay_link' | 'order_payment';

export type MoneyRequest = {
  kind: MoneyActionKind;
  /** Matndagi BARCHA pul summalari (ketma-ket bir xili bittaga). */
  amounts: number[];
  /** Qarz to'lovi usuli: aytilmasa naqd; karta/o'tkazma — `other` (bu yerda yo'q). */
  method: 'cash' | 'click' | 'other';
  /** Xarajat: xodim o'z cho'ntagidan to'lagan. */
  pocket: boolean;
  category: ExpenseCategory;
  /** Izoh — xodimning so'zi (summa va buyurtma raqamisiz). */
  note: string;
};

const A = "[‘'`’ʻ]?";

export const MONEY_DEBT_INTENT = new RegExp(
  `qarz\\S*.{0,40}(to${A}la|ber|olib kel|oldim|qabul|yopdi|uzdi)|(to${A}la\\S*|olib keldi|oldim|qabul qil\\S*|yopdi|uzdi).{0,40}qarz|долг|задолженност|debt`,
  'i',
);

export const MONEY_PAY_LINK_INTENT = new RegExp(
  `(to${A}lov|click|клик)\\s*(havola|link|ссылк)|havola\\S*\\s*(yubor|jo${A}nat|tashla)|ссылк\\S*\\s*(на )?оплат|payment link|pay link`,
  'i',
);

export const MONEY_EXPENSE_INTENT = new RegExp(
  `xarajat|chiqim|sarf|ketdi|to${A}la(dim|dik)|to${A}landi|ishlat(dim|dik|ildi)|xarjla|sotib (oldim|olindi|oldik)|harajat|расход|потрат|заплатил|оплатил|купил|spent|expense`,
  'i',
);

/** Chiqim ekani ANIQ aytilgan — mijoz to'loviga o'xshasa ham chiqim. */
const EXPENSE_WORD =
  /xarajat|harajat|chiqim|sarf|xarj|расход|потрат|expense|spent/;
const CUSTOMER_PAID =
  /tola(di|ndi)|berdi(?![mk])|berib (?:ketdi|yubordi)|tashlab ketdi|avans|zaklad|click qildi|(?:pul|ming|mln|million|click|klik)\S*\s+(?:\S+\s+){0,2}tushdi|dan\s+(?:\S+\s+){1,4}oldi[mk](?![a-z])|оплатил|заплатил|внес|paid/;
/** Summa bor-u, gap chiqim haqida emas (narx, reja, chegara). */
const NOT_SPENDING =
  /narx|tushum|foyda|limit|chegara|reja|oshsa|bolsa|gilam|buyurtma|mijoz|цен|выручк|клиент/;

/**
 * Pul BIZGA keldi: «Kamola 100 ming berib ketdi», «Dilnozadan 100 ming oldim».
 * «Ketdi» so'zi tufayli bu CHIQIM kartasi bo'lib chiqardi — yo'nalish teskari
 * (pul sinovi, 2026-12-25). Xodimning topshirishi («topshirdi», «olib keldi»)
 * bu yerda emas: u «To'lov qabul qilish» sahifasida.
 */
const GAVE_US =
  /(?:berib|tashlab|qoldirib)\s+ketdi|berib\s+yubordi|berdi(?![a-z])|^(?!.*(?:kassa|bank|seyf|bozor|dokon|magazin|karta|rahbar|xojayin|hisob))(?:\S+\s+){0,2}\S{3,}dan\s+(?:\S+\s+){1,4}oldi[mk](?![a-z])/;

/** Yo'nalishi shubhasiz: «usta 200 ming berib ketdi» ham chiqim emas. */
const LEFT_WITH_US = /(?:berib|tashlab|qoldirib)\s+ketdi|berib\s+yubordi/;

/** Do'kondan olinadigan mayda narsa — summa bilan yozilsa, bu xarid. */
const SMALL_BUY =
  /(?<![a-z])(qogoz|ruchka|paket|skotch|lampochka|perchatka|qolqop|xalat|kley|yelim|shlang|chotka|latta|salfetka|choy|shakar|non(?![a-z])|kabel|zamok|qulf|filtr|balon|shina|stiker|yorliq|kartrij|internet|telefon puli|usta(ga)?|santexnik|yuk tash|moy(ga)?|kanselyar)/;

/** Kirill va apostrof farqisiz tekshiruv (`foldText`) + ruscha asl matn. */
function has(re: RegExp, text: string): boolean {
  return re.test(foldText(text)) || re.test(text.toLowerCase());
}

/**
 * Pul so'rovi turi — qarz va havola xarajatdan OLDIN: «qarzini to'ladi»
 * ham «to'la» so'zini o'z ichiga oladi.
 */
export function moneyKindOf(text: string): MoneyActionKind | null {
  if (has(MONEY_PAY_LINK_INTENT, text)) return 'pay_link';
  if (has(MONEY_DEBT_INTENT, text)) return 'debt';
  const category = expenseCategoryOf(text);
  if (
    has(CUSTOMER_PAID, text) &&
    !has(EXPENSE_WORD, text) &&
    (category === ExpenseCategory.OTHER ||
      (has(/avans|аванс/, text) && !has(/maosh|oylik/, text))) &&
    (extractOrderRef(stripPhones(text)) !== null ||
      has(/mijoz|клиент|customer/, text))
  ) {
    return 'order_payment';
  }
  // Turi aniq bo'lsa («Bekzod benzinga 100 ming berdi») — chiqim bo'lishi mumkin.
  if (
    GAVE_US.test(foldText(text)) &&
    !has(EXPENSE_WORD, text) &&
    ((!has(SMALL_BUY, text) && category === ExpenseCategory.OTHER) ||
      LEFT_WITH_US.test(foldText(text))) &&
    parseMoneyAmounts(text).length > 0
  ) {
    return 'debt';
  }
  if (has(MONEY_EXPENSE_INTENT, text)) return 'expense';
  // «benzin 85 ming», «svetga 300 ming berdim» — fe'lsiz yoki «berdim» bilan:
  // turi ANIQ bo'lsa chiqim. Oylik «berdim» siz tushum haqida ham bo'lishi
  // mumkin («oylik tushum 5 mln») — shuning uchun u alohida.
  // «Qog'oz va ruchka 45 ming» — mayda xarid, turi «Boshqa».
  if (
    has(SMALL_BUY, text) &&
    !has(NOT_SPENDING, text) &&
    !text.trim().endsWith('?') &&
    text.trim().split(/\s+/).length <= 8 &&
    parseMoneyAmounts(text).length === 1
  ) {
    return 'expense';
  }
  const paid = has(/berdi(m|k)(?![a-z])|oldi(m|k)(?![a-z])|olindi/, text);
  const known =
    category !== ExpenseCategory.OTHER &&
    (category !== ExpenseCategory.SALARY || paid);
  if (known && !has(NOT_SPENDING, text) && parseMoneyAmounts(text).length > 0) {
    return 'expense';
  }
  return null;
}

/**
 * Matndan pul summalari. «85 000», «85000», «85.000», «85 ming», «85k»,
 * «1,5 mln», «1 mln 200 ming», «200 000 so'm». Buyurtma raqami (№ 12),
 * o'lcham (3x4), soat (15:30) va telefon raqami summa emas. Kichik son
 * (1000 dan kam, birliksiz) — summa emas: «2 ta gilam».
 */
export function parseMoneyAmounts(text: string): number[] {
  // Kirill → lotin («минг» → «ming»); ruscha «тыс» → «tis», «млн» → «mln».
  let t = ` ${foldText(stripPhones(text))} `;
  t = t
    .replace(/(№|#)\s*\d+/g, ' ')
    .replace(
      /(?<!\d)\d{1,8}\s*-?\s*(chi|inchi|nchi|raqamli)?\s*-?\s*(buyurtma|zakaz)/g,
      ' ',
    )
    .replace(
      /(buyurtma|zakaz|order)\s+\d{1,8}(?![\d ]*\d)(?!\s*(ming|mln|mil|k(?![a-z])|so))/g,
      ' ',
    )
    .replace(/\d+(?:[.,]\d+)?\s*[x×*]\s*\d+(?:[.,]\d+)?/g, ' ')
    .replace(
      /(?<!\d)\d{1,4}(?:[.,]\d+)?\s*(ta|dona|kg|kilo|litr|m2|m²|kv|metr|km|kishi|kun)(?![a-z])/g,
      ' ',
    )
    .replace(/\b\d{1,2}:\d{2}\b/g, ' ')
    .replace(/\b\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b/g, ' ');
  t = ` ${spokenAmountsToDigits(t.trim().replace(/\s+/g, ' '))} `;
  const re =
    /(\d{1,3}(?:[ .,]\d{3})+(?![\d.,]\d)|\d+(?:[.,]\d+)?)\s*(mln|million|milyon|ming|tis\S*|k(?![a-z]))?/g;
  const tokens: Array<{
    value: number;
    unit: 'mln' | 'k' | null;
    end: number;
    start: number;
    som: boolean;
  }> = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) {
    const raw = m[1];
    const grouped = /^\d{1,3}(?:[ .,]\d{3})+$/.test(raw);
    const n = grouped
      ? Number(raw.replace(/[ .,]/g, ''))
      : Number(raw.replace(',', '.'));
    if (!Number.isFinite(n)) continue;
    const u = m[2] ? (/^(mln|mil)/.test(m[2]) ? 'mln' : 'k') : null;
    const after = t.slice(m.index + m[0].length, m.index + m[0].length + 6);
    tokens.push({
      value: n,
      unit: u,
      start: m.index,
      end: m.index + m[0].length,
      som: /^\s*(so|sum|uzs)/.test(after),
    });
  }
  const out: number[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    let value =
      tok.unit === 'mln'
        ? tok.value * 1_000_000
        : tok.unit === 'k'
          ? tok.value * 1_000
          : tok.value;
    // «1 mln 200 ming» — bitta summa.
    const next = tokens[i + 1];
    if (
      tok.unit === 'mln' &&
      next &&
      next.unit === 'k' &&
      next.start - tok.end <= 3
    ) {
      value += next.value * 1_000;
      i++;
    }
    const isMoney = tok.unit != null || tok.som || value >= 1_000;
    if (!isMoney) continue;
    const rounded = Math.round(value);
    if (rounded > 0 && out[out.length - 1] !== rounded) out.push(rounded);
  }
  return [...new Set(out)];
}

/** Qarz to'lovi usuli: Click aniq aytilsa — Click; karta/o'tkazma — bu yerda emas. */
export function moneyMethodOf(text: string): MoneyRequest['method'] {
  if (has(/click|klik/, text)) return 'click';
  if (
    has(
      /kart(a|oy|ochk)|terminal|otkaz|perevod|plastik|uzcard|humo|payme/,
      text,
    )
  ) {
    return 'other';
  }
  return 'cash';
}

/** Kalit so'z → xarajat turi; topilmasa «boshqa» (kartada ko'rinadi, xodim tuzatadi). */
const CATEGORY_WORDS: Array<[RegExp, ExpenseCategory]> = [
  [/maosh|oylik|ish haqi|avans|зарплат|аванс|salary/, ExpenseCategory.SALARY],
  [
    /benzin|yoqil|propan|metan|бензин|топлив|fuel|solyarka|dizel/,
    ExpenseCategory.FUEL,
  ],
  [/svet|elektr|электр|свет/, ExpenseCategory.ELECTRICITY],
  [/\bsuv\b|suvga|suvni|вода|воду/, ExpenseCategory.WATER],
  [/\bgaz\b|gazga|газ\b/, ExpenseCategory.GAS],
  [/ijara|аренд|\brent\b/, ExpenseCategory.RENT],
  [
    /kimyo|poroshok|shampun|vosita(?!s)|химия|порош|шампун|моющ/,
    ExpenseCategory.CHEMICALS,
  ],
  [/ovqat|tushlik|nonushta|kechki ovqat|обед|еда|food/, ExpenseCategory.FOOD],
  [
    /taksi|transport|yo[‘'`’]?l kira|такси|транспорт/,
    ExpenseCategory.TRANSPORT,
  ],
  [/soliq|налог|\btax\b/, ExpenseCategory.TAX],
  [
    /jihoz|uskuna|ta[‘'`’]?mir|zapchast|оборудован|ремонт/,
    ExpenseCategory.EQUIPMENT,
  ],
  [/komissiya|bank xizmati|комисси/, ExpenseCategory.BANK_FEE],
  [/tovon|kompensatsiya|компенсац/, ExpenseCategory.COMPENSATION],
];

/**
 * Tur nomi modelga (u ichki kodni — «other» — javobga ko'chirardi, jonli
 * sinov 2026-12-07). Ekrandagi `expenses.categories` bilan bir xil;
 * `Record` — yangi tur qo'shilsa nomsiz qolmaydi (kompilyator to'xtatadi).
 */
export const EXPENSE_CATEGORY_UZ: Record<ExpenseCategory, string> = {
  [ExpenseCategory.WATER]: 'Suv',
  [ExpenseCategory.ELECTRICITY]: 'Elektr',
  [ExpenseCategory.GAS]: 'Gaz',
  [ExpenseCategory.RENT]: 'Ijara',
  [ExpenseCategory.SALARY]: 'Oylik / ish haqi',
  [ExpenseCategory.CHEMICALS]: 'Kimyoviy vositalar',
  [ExpenseCategory.FUEL]: 'Yoqilg‘i',
  [ExpenseCategory.TRANSPORT]: 'Transport / ta’mirlash',
  [ExpenseCategory.EQUIPMENT]: 'Jihoz / ehtiyot qism',
  [ExpenseCategory.TAX]: 'Soliq / rasmiy to‘lovlar',
  [ExpenseCategory.FOOD]: 'Ovqatlanish',
  [ExpenseCategory.COMPENSATION]: 'Mijozga tovon',
  [ExpenseCategory.BANK_FEE]: 'Bank / to‘lov tizimi komissiyasi',
  [ExpenseCategory.OTHER]: 'Boshqa',
};

export function expenseCategoryOf(text: string): ExpenseCategory {
  for (const [re, cat] of CATEGORY_WORDS) if (has(re, text)) return cat;
  return ExpenseCategory.OTHER;
}

export function parseMoneyRequest(message: string): MoneyRequest | null {
  const kind = moneyKindOf(message);
  if (!kind) return null;
  return {
    kind,
    amounts: parseMoneyAmounts(message),
    method: moneyMethodOf(message),
    pocket: has(
      /oz (pulim|chontag)|chontagim|своих|своего кармана|own pocket/,
      message,
    ),
    category: expenseCategoryOf(message),
    note: moneyNote(message),
  };
}

/** Summasiz, lekin aniq buyruq: «xarajat yoz», «№ 12 qarzini to'ladi». */
const MONEY_ORDERED =
  /(xarajat|harajat|chiqim)\S*\s+(yoz|qosh|kirit|qil)(?![a-z]{2})|qarz\S*\s+(\S+\s+)?(toladi|berdi|uzdi|yopdi|oldim|qabul qil(?![a-z]))|запиши (расход|трат)/;

/**
 * Pul BUYRUG'Imi (savol emas): «85 000 benzinga ketdi», «№ 12 ga havola
 * yubor». «Bu oy qancha xarajat bo'ldi?» — tahlil savoli, amal oqimiga
 * TUSHMAYDI: amal oqimi asosiy tool yo'lini chetlab o'tadi va tahlil
 * javobi yomonlashardi. Shuning uchun summa (havolada — «yubor») bo'lishi va
 * savol shakli bo'lmasligi shart. Summasiz aniq buyruqda summa so'raladi.
 */
export function isMoneyCommand(message: string): boolean {
  if (/\?\s*$/.test(message) || isQuestionLike(message)) return false;
  const req = parseMoneyRequest(message);
  if (!req) return false;
  if (req.kind === 'pay_link') {
    return (
      extractOrderRef(stripPhones(message)) !== null ||
      /(?<!\d)\d{1,8}(?!\d)/.test(stripPhones(message)) ||
      has(/yubor|jonat|tashla|отправ|send/, message)
    );
  }
  return req.amounts.length > 0 || has(MONEY_ORDERED, message);
}

/** Izoh: xodimning gapi, ortiqcha bo'shliqsiz, 200 belgigacha. */
export function moneyNote(message: string): string {
  return (
    message
      // eslint-disable-next-line no-control-regex
      .replace(/[\x00-\x1f\x7f]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 200)
  );
}
