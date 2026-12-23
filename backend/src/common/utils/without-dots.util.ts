/**
 * Mijozga ko'rsatishda « · » vergulga aylanadi (egasi, 2026-12-22: «nuqta bilan
 * ajratishni yig'ishtir»). Saqlangan manzilda u MA'LUMOT — xodim ekrani ko'cha va
 * tafsilotni shundan ajratadi (frontend `splitFullAddress`); 2026-12-23 gacha
 * yozilgan so'rovlarda ham bor. Bazaga tegilmaydi. Qator boshidagi belgi (ro'yxat)
 * qoladi — AI javobi ham shundan o'tadi.
 */
export function withoutDots<T extends string | null | undefined>(text: T): T {
  return (
    text ? text.replace(/(\S)[ \u00a0]+·[ \u00a0]+(?=\S)/g, '$1, ') : text
  ) as T;
}
