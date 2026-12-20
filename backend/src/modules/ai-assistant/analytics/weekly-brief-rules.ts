import { shiftDay } from './business-stats-rules';
import type { PeriodSummary } from './business-stats-rules';

/**
 * Haftalik biznes xulosasi — sof qoidalar.
 *
 * Raqamlarni KOD tayyorlaydi, LLM faqat izohlaydi. Model raqam o'ylab
 * topishi yoki noto'g'ri ko'chirishi mumkin, shuning uchun javobdagi HAR
 * raqam ma'lumotda bor-yo'qligi tekshiriladi (`numbersGrounded`); bitta
 * ham mos kelmasa — LLM matni tashlanadi va shablon (`fallbackBrief`)
 * yuboriladi. Yolg'on raqamli chiroyli matndan quruq, lekin to'g'ri matn
 * yaxshi.
 */

/** Haftaning 1-kuni (dushanba) — Toshkent kuni bo'yicha. */
export function weekdayOf(day: string): number {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Bugundan oldingi TO'LIQ hafta (dushanba — yakshanba) va undan oldingisi. */
export function lastFullWeeks(today: string): {
  week: { from: string; to: string };
  prev: { from: string; to: string };
} {
  const sinceMonday = (weekdayOf(today) + 6) % 7;
  const thisMonday = shiftDay(today, -sinceMonday);
  const from = shiftDay(thisMonday, -7);
  return {
    week: { from, to: shiftDay(thisMonday, -1) },
    prev: { from: shiftDay(from, -7), to: shiftDay(from, -1) },
  };
}

/** Yuborish oynasi: dushanba, korxona eslatma soatidan keyingi 3 soat. */
export const WEEKLY_SEND_WINDOW_HOURS = 3;

export function isWeeklyBriefTime(
  today: string,
  hour: number,
  startHour: number,
): boolean {
  return (
    weekdayOf(today) === 1 &&
    hour >= startHour &&
    hour < startHour + WEEKLY_SEND_WINDOW_HOURS
  );
}

/**
 * Matndagi raqamlar, bir xil shaklga keltirilgan: «1 240 000» → «1240000»,
 * «36,8» → «36.8». Minglik ajratgich faqat 3 xonali guruh bo'lsa raqamning
 * bir qismi (aks holda «7 kun 12 ta» bitta raqamga qo'shilib ketardi).
 */
export function numbersIn(text: string): string[] {
  const re = /\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?/g;
  return (text.match(re) ?? []).map((raw) =>
    raw
      .replace(/[ \u00a0\u202f]/g, '')
      .replace(',', '.')
      .replace(/\.0+$/, ''),
  );
}

/**
 * Javobdagi har raqam ma'lumotda bormi. Kichik butun sonlar (≤ 7: «3 ta
 * band», «7 kun») ruxsat — ular matn tuzilishi, hisobot raqami emas. Sex
 * xulosasida «5 soat» — aynan da'voning o'zi, u yerda `freeUpTo` = 0.
 */
export function numbersGrounded(
  answer: string,
  facts: string,
  freeUpTo = 7,
): boolean {
  const allowed = new Set(numbersIn(facts));
  return numbersIn(answer).every((num) => {
    const v = Number(num);
    if (Number.isInteger(v) && v <= freeUpTo) return true;
    return allowed.has(num);
  });
}

/** LLM javobi yaroqlimi: bo'sh emas, juda uzun emas, raqamlari asosli. */
export function acceptBrief(answer: string, facts: string): boolean {
  const text = answer.trim();
  return (
    text.length >= 40 && text.length <= 1500 && numbersGrounded(text, facts)
  );
}

const fmt = (v: number) =>
  Math.round(v)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

function change(cur: number, prev: number): string {
  if (prev <= 0) return '';
  const pct = Math.round(((cur - prev) / prev) * 100);
  if (pct === 0) return ', o‘tgan haftadagidek';
  return `, o‘tgan haftaga nisbatan ${pct > 0 ? '+' : ''}${pct}%`;
}

/** LLM ishlamasa yoki javob rad etilsa — qisqa, faqat raqamlardan matn. */
export function fallbackBrief(
  cur: PeriodSummary,
  prev: PeriodSummary,
  problems: string[],
  showMoney: boolean,
): string {
  const lines = [
    `• Yangi buyurtmalar: ${fmt(cur.ordersCreated)} ta${change(cur.ordersCreated, prev.ordersCreated)}`,
    `• Yopilgan buyurtmalar: ${fmt(cur.ordersCompleted)} ta${change(cur.ordersCompleted, prev.ordersCompleted)}`,
  ];
  if (showMoney && cur.revenue != null) {
    lines.push(
      `• Tushum: ${fmt(cur.revenue)} so‘m${change(cur.revenue, prev.revenue ?? 0)}`,
    );
  }
  lines.push(
    problems.length
      ? `• Ochiq muammolar: ${problems.slice(0, 3).join('; ')}`
      : '• Ochiq muammo yo‘q',
  );
  return lines.join('\n');
}
