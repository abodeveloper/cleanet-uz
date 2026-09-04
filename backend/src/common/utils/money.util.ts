/**
 * Pul (so'm) hisob-kitobi uchun yordamchilar.
 *
 * Muammo: ish haqi ko'p qatordan (`earned * share`, foizlar) yig'iladi va
 * JS `number` (suzuvchi nuqta) bilan hisoblanadi. Har qatorni tiyin (0.01)
 * aniqligiga yaxlitlamasdan yig'sak:
 *   1) suzuvchi nuqta xatosi to'planadi;
 *   2) Σ round(xᵢ) ≠ round(Σ xᵢ) — ya'ni oylik jami (SALARY chiqimi) va
 *      alohida xodim qatorlari yig'indisi bir necha tiyinga farq qilishi mumkin.
 *
 * Yechim: har bir summani va komponentni tiyinga yaxlitlab, butun-tiyin
 * arifmetikasi bilan yig'ish. Shunda jami = qatorlar yig'indisi (defter va
 * hisobotlar aniq mos keladi).
 */

/** So'mni eng yaqin tiyinga (0.01) yaxlitlaydi (yarmi yuqoriga). */
export function roundMoney(som: number): number {
  if (!Number.isFinite(som)) return 0;
  // Butun tiyinda yaxlitlash — float artefaktlarini oldini olish uchun.
  return Math.round((som + Number.EPSILON) * 100) / 100;
}

/** So'mni butun tiyinga aylantiradi (integer). */
export function toTiyin(som: number): number {
  if (!Number.isFinite(som)) return 0;
  return Math.round((som + Number.EPSILON) * 100);
}

/** Tiyindan so'mga (2 kasr). */
export function fromTiyin(tiyin: number): number {
  return Math.round(tiyin) / 100;
}

/**
 * Bir nechta so'm qiymatini aniq yig'adi: har birini tiyinga yaxlitlab,
 * butun tiyinlar sifatida qo'shadi. Σ round(xᵢ) ni beradi.
 */
export function sumMoney(values: number[]): number {
  let tiyin = 0;
  for (const v of values) tiyin += toTiyin(v);
  return fromTiyin(tiyin);
}

/**
 * Foydalanuvchiga ko'rsatish uchun: 2500 -> "2 500 so'm".
 *
 * Tiyin ATAYLAB tashlanadi — xodim uchun "2500.00 so'm" shovqin.
 * Bildirishnoma, Telegram va avtomatik izohlar shu bitta funksiyadan
 * foydalanadi, aks holda bir xil summa har joyda boshqacha ko'rinadi.
 */
export function formatSom(amount: string | number | null | undefined): string {
  const n = Math.round(Number(amount) || 0);
  return `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} so'm`;
}
