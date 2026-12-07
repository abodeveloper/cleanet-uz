import { ExpenseCategory } from '../../../common/enums';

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

export type MoneyActionKind = 'expense' | 'debt' | 'pay_link';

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
  `xarajat|chiqim|sarf|ketdi|to${A}ladim|to${A}landi|sotib (oldim|olindi|oldik)|harajat|расход|потрат|заплатил|оплатил|купил|spent|expense`,
  'i',
);

/**
 * Pul so'rovi turi — qarz va havola xarajatdan OLDIN: «qarzini to'ladi»
 * ham «to'la» so'zini o'z ichiga oladi.
 */
export function moneyKindOf(text: string): MoneyActionKind | null {
  const t = text.toLowerCase();
  if (MONEY_PAY_LINK_INTENT.test(t)) return 'pay_link';
  if (MONEY_DEBT_INTENT.test(t)) return 'debt';
  if (MONEY_EXPENSE_INTENT.test(t)) return 'expense';
  return null;
}

/**
 * Matndan pul summalari. «85 000», «85000», «85.000», «85 ming», «85k»,
 * «1,5 mln», «1 mln 200 ming», «200 000 so'm». Buyurtma raqami (№ 12),
 * o'lcham (3x4), soat (15:30) va telefon raqami summa emas. Kichik son
 * (1000 dan kam, birliksiz) — summa emas: «2 ta gilam».
 */
export function parseMoneyAmounts(text: string): number[] {
  let t = ` ${text.toLowerCase().replace(/[  ]/g, ' ')} `;
  t = t
    .replace(/\+?998[\s-]?\d{2}[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}/g, ' ')
    .replace(/(№|#)\s*\d+/g, ' ')
    .replace(/\d+(?:[.,]\d+)?\s*[x×х*]\s*\d+(?:[.,]\d+)?/g, ' ')
    .replace(/\b\d{1,2}:\d{2}\b/g, ' ')
    .replace(/\b\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b/g, ' ');
  const re =
    /(\d{1,3}(?:[ .,]\d{3})+(?![\d.,]\d)|\d+(?:[.,]\d+)?)\s*(mln|million|миллион\S*|млн|ming|минг|тыс\S*|k(?![a-zа-я])|к(?![a-zа-я]))?/g;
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
    const u = m[2]
      ? /^(mln|million|миллион|млн)/.test(m[2])
        ? 'mln'
        : 'k'
      : null;
    const after = t.slice(m.index + m[0].length, m.index + m[0].length + 6);
    tokens.push({
      value: n,
      unit: u,
      start: m.index,
      end: m.index + m[0].length,
      som: /^\s*(so|сум|sum|uzs)/.test(after),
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
  const t = text.toLowerCase();
  if (/click|клик/.test(t)) return 'click';
  if (
    new RegExp(
      `karta|карт|terminal|терминал|o${A}tkaz|перевод|plastik|uzcard|humo|payme`,
    ).test(t)
  ) {
    return 'other';
  }
  return 'cash';
}

/** Kalit so'z → xarajat turi; topilmasa «boshqa» (kartada ko'rinadi, xodim tuzatadi). */
const CATEGORY_WORDS: Array<[RegExp, ExpenseCategory]> = [
  [/maosh|oylik|ish haqi|зарплат|salary/, ExpenseCategory.SALARY],
  [
    /benzin|yoqil|propan|metan|бензин|топлив|fuel|solyarka|dizel/,
    ExpenseCategory.FUEL,
  ],
  [/svet|elektr|электр|свет/, ExpenseCategory.ELECTRICITY],
  [/\bsuv\b|suvga|suvni|вода|воду/, ExpenseCategory.WATER],
  [/\bgaz\b|gazga|газ\b/, ExpenseCategory.GAS],
  [/ijara|аренд|rent/, ExpenseCategory.RENT],
  [
    /kimyo|poroshok|shampun|vosita|химия|порош|шампун|моющ/,
    ExpenseCategory.CHEMICALS,
  ],
  [/ovqat|tushlik|nonushta|kechki ovqat|обед|еда|food/, ExpenseCategory.FOOD],
  [
    /taksi|transport|yo[‘'`’]?l kira|такси|транспорт/,
    ExpenseCategory.TRANSPORT,
  ],
  [/soliq|налог|tax/, ExpenseCategory.TAX],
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
  const t = text.toLowerCase();
  for (const [re, cat] of CATEGORY_WORDS) if (re.test(t)) return cat;
  return ExpenseCategory.OTHER;
}

export function parseMoneyRequest(message: string): MoneyRequest | null {
  const kind = moneyKindOf(message);
  if (!kind) return null;
  const lower = message.toLowerCase();
  return {
    kind,
    amounts: parseMoneyAmounts(message),
    method: moneyMethodOf(message),
    pocket: new RegExp(
      `o${A}z (pulim|cho${A}ntag)|cho${A}ntagim|своих|своего кармана|own pocket`,
    ).test(lower),
    category: expenseCategoryOf(message),
    note: moneyNote(message),
  };
}

/**
 * Pul BUYRUG'Imi (savol emas): «85 000 benzinga ketdi», «№ 12 ga havola
 * yubor». «Bu oy qancha xarajat bo'ldi?» — tahlil savoli, amal oqimiga
 * TUSHMAYDI: amal oqimi asosiy tool yo'lini chetlab o'tadi va tahlil
 * javobi yomonlashardi. Shuning uchun summa (havolada — buyurtma raqami)
 * bo'lishi va savol shakli bo'lmasligi shart.
 */
export function isMoneyCommand(message: string): boolean {
  const req = parseMoneyRequest(message);
  if (!req) return false;
  if (/\?\s*$|qancha|nechta|сколько|how much/i.test(message)) return false;
  if (req.kind === 'pay_link') return /(№|#)\s*\d+/.test(message);
  return req.amounts.length > 0;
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
