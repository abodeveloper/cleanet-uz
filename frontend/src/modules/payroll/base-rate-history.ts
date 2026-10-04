import type { BaseRateHistoryRow, WageType } from './types';

/**
 * Tarif tarixi — «NIMADAN NIMAGA va QACHONDAN».
 *
 * Bazada har yozuv faqat O'ZINI biladi («kunlik 100 000, 24-sentabrdan»).
 * Ekranda esa odamning savoli boshqacha: maosh turi kunlikka o'tgani ham,
 * yangi tarif qaysi kundan ishlashi ham ko'rinmasdi — foydalanuvchi buni
 * «qanaqa qilib o'zgardi, bu haqida hech narsa yo'q» deb ko'rsatgan edi.
 *
 * Shuning uchun qo'shni ikki yozuv SOLISHTIRILADI. Fayl UI import
 * qilmaydi: web ham, mobil ham shu mantiqdan o'qiydi, uslubni esa har
 * biri o'zi qo'yadi.
 */

/** «Boshidan beri» belgisi — SANA emas (`recordBaseRateChange` shunday yaratadi). */
export const BASE_RATE_INITIAL_DAY = '1970-01-01';

export function isInitialBaseRate(effectiveFrom: string): boolean {
  return effectiveFrom <= '1970-01-02';
}

/** Bitta holat: qanday maosh va qancha. */
export interface BaseRateState {
  wageType: WageType;
  /** Oylikda oklad, kunlikda kunlik tarif; «faqat ish»da 0. */
  amount: number;
}

export interface BaseRateChange {
  id: string;
  /** `YYYY-MM-DD` — yangi tarif shu kundan ishlaydi. */
  effectiveFrom: string;
  /** Eng eski yozuv: solishtiradigan oldingi holat yo'q. */
  initial: boolean;
  /** Oldingi holat (`initial` bo'lsa `null`). */
  from: BaseRateState | null;
  to: BaseRateState;
  /** Faqat SUMMA o'zgargan (maosh turi o'sha-o'sha). */
  amountOnly: boolean;
  note: string | null;
  byName: string | null;
  /** Qachon YOZILGAN — «qachondan amal qiladi» dan farqli. */
  recordedAt: string;
}

function stateOf(row: BaseRateHistoryRow): BaseRateState {
  return {
    wageType: row.wageType,
    amount:
      row.wageType === 'daily' || row.wageType === 'daily_fixed'
        ? Number(row.dailyRate) || 0
        : row.wageType === 'monthly'
          ? Number(row.baseMonthly) || 0
          : 0,
  };
}

/**
 * Yozuvlarni o'zgarishlarga aylantiradi (yangisidan eskisiga).
 *
 * Kirish `effective_from` bo'yicha KAMAYISH tartibida kutiladi — server
 * shunday qaytaradi. Boshqa tartibda kelsa ham o'zi saralaydi: ikki
 * chaqiruvchi ikki xil natija olmasin.
 */
export function describeRateChanges(
  rows: BaseRateHistoryRow[] | null | undefined,
): BaseRateChange[] {
  const sorted = [...(rows ?? [])].sort((a, b) =>
    a.effectiveFrom < b.effectiveFrom ? 1 : a.effectiveFrom > b.effectiveFrom ? -1 : 0,
  );
  return sorted.map((row, i) => {
    const prev = sorted[i + 1] ?? null;
    const to = stateOf(row);
    const from = prev ? stateOf(prev) : null;
    return {
      id: row.id,
      effectiveFrom: row.effectiveFrom,
      initial: !prev,
      from,
      to,
      amountOnly: !!from && from.wageType === to.wageType,
      note: row.note,
      byName: row.createdByName,
      recordedAt: row.createdAt,
    };
  });
}

/**
 * HOZIR amal qilayotgan tarif qaysi kundan boshlangan.
 *
 * Kelajakdagi yozuv («keyingi oydan») hali amalda emas, shuning uchun
 * bugundan keyingilari tashlab yuboriladi — aks holda karta hali
 * boshlanmagan sanani «amalda» deb ko'rsatardi.
 *
 * `null` — tarix yo'q yoki amaldagisi «boshidan beri» (o'shanda
 * ko'rsatadigan sana yo'q).
 */
export function currentRateSince(
  rows: BaseRateHistoryRow[] | null | undefined,
  todayKey: string,
): string | null {
  const active = (rows ?? [])
    .filter((r) => r.effectiveFrom <= todayKey)
    .sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? 1 : -1))[0];
  if (!active || isInitialBaseRate(active.effectiveFrom)) return null;
  return active.effectiveFrom;
}

/**
 * BUGUN amal qilayotgan holat — rejadan emas, TARIXDAN.
 *
 * Reja qatori (`compensation_plans`) KELAJAKDAGI holatni saqlaydi:
 * «24-sentabrdan kunlik» deb saqlansa, qator o'sha zahoti `daily`
 * bo'ladi-yu, 23-sentabrda hisob hali oylik bo'yicha ketadi
 * (`computeBaseWithHistory` tarixga qaraydi). Shu sababli karta
 * «Kunlik 100 000» deb turar, o'sha kuni esa oylik ulushi
 * hisoblanardi — foydalanuvchi ko'rsatgan chalkashlikning bir qismi.
 *
 * `null` — tarix yo'q (hech qachon tahrirlanmagan) yoki amaldagisi
 * «boshidan beri»: o'shanda rejaning o'ziga ishoniladi.
 */
export function currentRateState(
  rows: BaseRateHistoryRow[] | null | undefined,
  todayKey: string,
): BaseRateState | null {
  const active = (rows ?? [])
    .filter((r) => r.effectiveFrom <= todayKey)
    .sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? 1 : -1))[0];
  return active ? stateOf(active) : null;
}

/**
 * Hali BOSHLANMAGAN tarif (masalan «keyingi oydan»).
 *
 * Rahbar oldindan kelishilgan oshirishni kiritib qo'yishi mumkin —
 * kartada u «amaldagi» bo'lib ko'rinsa, xodim bugun ko'proq oladi deb
 * o'ylardi.
 */
export function upcomingRateChange(
  changes: BaseRateChange[],
  todayKey: string,
): BaseRateChange | null {
  const future = changes
    .filter((c) => !c.initial && c.effectiveFrom > todayKey)
    .sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? -1 : 1));
  return future[0] ?? null;
}
