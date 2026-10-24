/**
 * «08:10» — Toshkent vaqti. Intl'ning `timeZone` i Hermes'da to'liq emas,
 * shuning uchun qo'lda (+5 soat, Toshkentda yozgi vaqt yo'q).
 */
export function tashkentHm(iso: string): string {
  return new Date(new Date(iso).getTime() + 5 * 3600_000).toISOString().slice(11, 16);
}
