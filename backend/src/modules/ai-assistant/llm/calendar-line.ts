const DAYS = [
  'yakshanba',
  'dushanba',
  'seshanba',
  'chorshanba',
  'payshanba',
  'juma',
  'shanba',
];
const MONTHS = [
  'yanvar',
  'fevral',
  'mart',
  'aprel',
  'may',
  'iyun',
  'iyul',
  'avgust',
  'sentabr',
  'oktabr',
  'noyabr',
  'dekabr',
];

/**
 * Model bugungi sanani bilmaydi: «indinga» ni ertangi kun deb aytgan (rol
 * sinovi, 2026-12-25). Tayyor sanalar beriladi — hisoblash modelga qolmaydi.
 */
export function calendarLine(now: Date): string {
  const t = new Date(now.getTime() + 5 * 3_600_000);
  const day = (offset: number) => {
    const d = new Date(t.getTime() + offset * 86_400_000);
    return `${d.getUTCDate()}-${MONTHS[d.getUTCMonth()]} (${DAYS[d.getUTCDay()]})`;
  };
  const time = t.toISOString().slice(11, 16);
  return `SANA (Toshkent): bugun ${day(0)} ${t.getUTCFullYear()}, hozir ${time}; kecha ${day(-1)}, ertaga ${day(1)}, indinga ${day(2)}.`;
}
