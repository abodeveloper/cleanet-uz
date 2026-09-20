import type { PayGroup, PayrollListItem, PayrollScope } from './types';

/**
 * Ish haqi yopish ekranining SANA mantig'i — sof funksiyalar, UI'siz.
 *
 * Sahifa ichida turganda uni test qilib bo'lmasdi, holbuki bu yerdagi xato
 * to'g'ridan-to'g'ri pulga tegadi: noto'g'ri oraliq yo allaqachon to'langan
 * kunlarni qayta oladi, yo kelajak kunlarni «yopilgan» qilib qo'yadi.
 */

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function ymd(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Bugungi kalendar kuni (`YYYY-MM-DD`). */
export function todayIso(now: Date = new Date()): string {
  return ymd(now);
}

/** Joriy oyning birinchi kuni. */
export function monthStartIso(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`;
}

/** `YYYY-MM-DD` ga kun qo'shadi. */
export function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y!, m! - 1, d!);
  dt.setDate(dt.getDate() + days);
  return ymd(dt);
}

/** `YYYY-MM-DD` ning oyidagi oxirgi kun. */
export function monthEndOf(isoDate: string): string {
  const [y, m] = isoDate.split('-').map(Number);
  const last = new Date(y!, m!, 0).getDate();
  return `${y}-${pad(m!)}-${pad(last)}`;
}

export function payrollScope(p: PayrollListItem): PayrollScope {
  return p.scope ?? 'period';
}

/**
 * Oraliqning OXIRI: `min(boshlanish oyining oxiri, bugun)`.
 *
 * - boshlanish shu oyda bo'lsa → BUGUN. Kelajak kunni oldindan tanlab qo'yish
 *   xavfli: yopilgan davr kunlari «qamralgan» deb belgilanadi
 *   (`isBusinessDayCovered`) va keyin o'sha kunlarga tushgan ish KUNLIK asosiy
 *   haqqa kirmay qoladi — pul jimgina yo'qoladi;
 * - boshlanish o'tgan oyda bo'lsa → O'SHA OYNING OXIRI. Avgust 25-dan qolgan
 *   quyruq sentabr bilan bitta hujjatga qo'shilib ketmasin: har oy o'z
 *   ro'yxatida yopiladi.
 */
export function periodEndFor(from: string, now: Date = new Date()): string {
  const monthEnd = monthEndOf(from);
  const todayKey = todayIso(now);
  return monthEnd < todayKey ? monthEnd : todayKey;
}

export interface OpenPeriod {
  from: string;
  to: string;
  /**
   * `false` — yopadigan kun QOLMAGAN: bugungacha hammasi yopilgan va
   * `from` hali kelmagan kun. Oraliq baribir qaytariladi, chunki ekranda
   * biror sana turishi kerak — lekin u YOPILMAYDI.
   */
  open: boolean;
}

/**
 * Keyingi oraliq: oxirgi yopilgan DAVR ertasidan, oldin yopilmagan bo'lsa —
 * oy boshidan. Yakka (`worker`) yopishlar hisobga olinmaydi: ular kalendar
 * oralig'ini band qilmaydi.
 *
 * Hammasi yopilgan bo'lsa `{ from: ertangi kun, to: o'sha kun, open: false }`
 * qaytadi. Ilgari bunday holatda `null` qaytar va ekrandagi sanalar ESKI
 * qiymatda — allaqachon yopilgan oraliqda — qolib ketardi: odam «1–19 ni
 * yopdim-ku, nega yana 1–19 turibdi?» deb qolardi.
 */
export function nextOpenPeriod(
  list: PayrollListItem[],
  now: Date = new Date(),
): OpenPeriod {
  const ends = list
    .filter((p) => p.status === 'finalized' && payrollScope(p) === 'period')
    .map((p) => String(p.periodTo).slice(0, 10))
    .sort();

  const from = ends.length
    ? addDaysIso(ends[ends.length - 1]!, 1)
    : monthStartIso(now);
  const to = periodEndFor(from, now);
  return from > to ? { from, to: from, open: false } : { from, to, open: true };
}

/** Ochiq oraliq bo'lsa o'zi, bo'lmasa `null`. */
export function suggestOpenPeriod(
  list: PayrollListItem[],
  now: Date = new Date(),
): { from: string; to: string } | null {
  const next = nextOpenPeriod(list, now);
  return next.open ? { from: next.from, to: next.to } : null;
}

/**
 * Davr OY chegarasiga tushadimi: boshi oyning 1-kuni, oxiri oyning oxirgi
 * kuni. Backenddagi `isMonthAligned` ning ko'zgusi.
 *
 * Oklad guruhi faqat shunday oraliqda yopiladi — oklad oy birligida
 * o'lchanadi va oy o'rtasida yopilsa xodim «yarim oylik» bilan qolardi.
 */
export function isMonthAligned(fromKey: string, toKey: string): boolean {
  const from = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fromKey);
  const to = /^(\d{4})-(\d{2})-(\d{2})$/.exec(toKey);
  if (!from || !to) return false;
  if (from[3] !== '01') return false;
  const lastDay = new Date(Number(to[1]), Number(to[2]), 0).getDate();
  return Number(to[3]) === lastDay;
}

/** Oy chegarasiga to'g'rilangan oraliq — `YYYY-MM` dan. */
export function monthRange(monthKey: string): { from: string; to: string } {
  const [y, m] = monthKey.split('-').map(Number);
  const last = new Date(y!, m!, 0).getDate();
  return {
    from: `${monthKey}-01`,
    to: `${monthKey}-${String(last).padStart(2, '0')}`,
  };
}

/**
 * Yopilgan davr tanlangan GURUH bilan to'qnashadimi.
 *
 * Backenddagi `collidingPayGroups` ning ko'zgusi:
 *  - guruhsiz (eski) yopish HAMMASI bilan to'qnashadi — u paytda hamma
 *    xodim bitta hujjatda edi;
 *  - eski `work` qiymati kunlik VA «faqat ish» xodimlarini birga qamragan,
 *    shuning uchun ikkala yangi guruh ham u bilan to'qnashadi;
 *  - qolganida guruhlar mustaqil: oklad yopilgani kunlikni to'smaydi.
 *
 * Usiz ekranda «bu davr allaqachon yopilgan» degan YOLG'ON ogohlantirish
 * chiqardi: server ruxsat beradigan yopish frontendda bloklanardi.
 */
export function payGroupCollides(
  rowGroup: string | null | undefined,
  selected: PayGroup | undefined,
): boolean {
  if (!selected) return true;
  if (!rowGroup) return true;
  if (rowGroup === selected) return true;
  return (
    rowGroup === 'work' && (selected === 'daily' || selected === 'work_only')
  );
}
