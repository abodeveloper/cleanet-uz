/**
 * MAVSUM — o'tgan yilning SHU davri bilan solishtirish (sof qoida).
 *
 * Gilam yuvish kuchli mavsumiy: bahor va kuz cho'qqi, qish past. Faqat
 * «oxirgi 30 kun ↔ undan oldingi 30 kun» qarasak, har kuz–qish o'tishida
 * «buyurtmalar 30% kamaydi — jiddiy» degan yolg'on signal chiqardi.
 *
 * Shuning uchun pasayish o'tgan yilning AYNAN shu ikki davri orasidagi
 * o'zgarish bilan solishtiriladi: o'tgan yil ham 25% tushgan bo'lsa, bu
 * yilgi 27% — mavsum, muammo emas. 364 kun (52 hafta) orqaga — hafta
 * kunlari mos tushsin (dushanba dushanba bilan).
 *
 * O'tgan yil ma'lumoti bo'lmasa (korxona yangi) mavsumni TAXMIN qilmaymiz:
 * pasayish aytiladi, lekin «jiddiy» deyilmaydi va «mavsumiy bo'lishi
 * mumkin» deb ochiq yoziladi.
 */
export const YEAR_SHIFT_DAYS = 364;

/** O'tgan yil davrida shundan kam bo'lsa — solishtirish ishonchsiz. */
export const SEASON_MIN_BASE = 10;

export type SeasonInput = {
  /** Bu yil: joriy va undan oldingi davr. */
  cur: number;
  prev: number;
  /** O'tgan yil: o'sha ikki davr (364 kun oldin). */
  lyCur: number;
  lyPrev: number;
  /** Korxona o'tgan yilning oldingi davri boshida allaqachon ishlaganmi. */
  hasYear: boolean;
};

export type Season =
  | { known: false }
  | {
      known: true;
      /** O'tgan yil shu davrlar orasidagi o'zgarish, %. */
      lastYearPct: number;
      /** Bu yilgi o'zgarish, %. */
      thisYearPct: number;
      /** Mavsumdan tashqari qism (punkt): bu yil − o'tgan yil. */
      adjustedPct: number;
    };

const pctChange = (cur: number, prev: number) =>
  prev > 0 ? Math.round(((cur - prev) / prev) * 100) : 0;

export function season(i: SeasonInput, minBase = SEASON_MIN_BASE): Season {
  if (!i.hasYear || i.lyPrev < minBase || i.lyCur <= 0 || i.prev <= 0) {
    return { known: false };
  }
  const lastYearPct = pctChange(i.lyCur, i.lyPrev);
  const thisYearPct = pctChange(i.cur, i.prev);
  return {
    known: true,
    lastYearPct,
    thisYearPct,
    adjustedPct: thisYearPct - lastYearPct,
  };
}

/** «O‘tgan yil shu payt ham 25% kamaygan edi». */
export function lastYearText(s: Extract<Season, { known: true }>): string {
  if (Math.abs(s.lastYearPct) < 3)
    return 'O‘tgan yil shu payt deyarli o‘zgarmagan edi';
  return s.lastYearPct < 0
    ? `O‘tgan yil shu payt ham ${Math.abs(s.lastYearPct)}% kamaygan edi`
    : `O‘tgan yil shu payt ${s.lastYearPct}% o‘sgan edi`;
}

export const SEASON_UNKNOWN_TEXT =
  'O‘tgan yil ma’lumoti yo‘q — bu mavsumiy pasayish bo‘lishi mumkin';

/** Kun kalitini yil orqaga suradi (364 kun — hafta kuni saqlanadi). */
export function yearAgo(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d - YEAR_SHIFT_DAYS))
    .toISOString()
    .slice(0, 10);
}
