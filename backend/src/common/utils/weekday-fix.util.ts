/**
 * Hafta kuni — hisoblanadigan narsa, model esa uni taxmin qiladi: «28-dekabr
 * (yakshanba)» dedi, aslida dushanba edi (2026-12-25). Sana yonidagi hafta kuni
 * serverda tekshiriladi va noto'g'ri bo'lsa almashtiriladi. Sof.
 *
 * Faqat YONMA-YON turgan juftlik: «dushanba kuni kelasiz, 28-dekabr emas» kabi
 * gapga tegilmaydi. Yil yozilmaydi — bugunga eng yaqini olinadi.
 */
type Lang = { months: string[]; days: string[] };

const LANGS: Lang[] = [
  {
    months:
      'yanvar fevral mart aprel may iyun iyul avgust sentabr oktabr noyabr dekabr'.split(
        ' ',
      ),
    days: 'yakshanba dushanba seshanba chorshanba payshanba juma shanba'.split(
      ' ',
    ),
  },
  {
    months:
      'январ феврал март апрел май июн июл август сентабр октабр ноябр декабр'.split(
        ' ',
      ),
    days: 'якшанба душанба сешанба чоршанба пайшанба жума шанба'.split(' '),
  },
  {
    months:
      'января февраля марта апреля мая июня июля августа сентября октября ноября декабря'.split(
        ' ',
      ),
    days: 'воскресенье понедельник вторник среда четверг пятница суббота'.split(
      ' ',
    ),
  },
];

const DAY_MS = 86_400_000;

function weekdayOf(day: number, month: number, now: Date): number | null {
  const y = new Date(now.getTime() + 5 * 3_600_000).getUTCFullYear();
  const near = [y - 1, y, y + 1]
    .map((year) => new Date(Date.UTC(year, month, day)))
    .filter((d) => d.getUTCMonth() === month && d.getUTCDate() === day)
    .sort(
      (a, b) =>
        Math.abs(a.getTime() - now.getTime()) -
        Math.abs(b.getTime() - now.getTime()),
    )[0];
  // Yarim yildan uzoq sana — yili noma'lum, tegilmaydi.
  if (!near || Math.abs(near.getTime() - now.getTime()) > 150 * DAY_MS) {
    return null;
  }
  return near.getUTCDay();
}

export function fixWeekdays(text: string, now: Date = new Date()): string {
  let out = text;
  for (const { months, days } of LANGS) {
    const date = `(\\d{1,2})(?:-|\\s)(${months.join('|')})(?![\\p{L}])`;
    const name = `(${days.join('|')})(?![\\p{L}])`;
    const right = (d: string, m: string, was: string) => {
      const at = weekdayOf(Number(d), months.indexOf(m.toLowerCase()), now);
      if (at === null || days[at] === was.toLowerCase()) return was;
      const fixed = days[at];
      return /^\p{Lu}/u.test(was)
        ? fixed[0].toUpperCase() + fixed.slice(1)
        : fixed;
    };
    // «28-dekabr (yakshanba)», «**28-dekabr**, yakshanba»
    out = out.replace(
      new RegExp(`(?<!\\d)${date}(\\*{0,2}\\s*[(,]\\s*\\*{0,2})${name}`, 'giu'),
      (_all, d: string, m: string, gap: string, was: string) =>
        _all.slice(0, _all.length - was.length) + right(d, m, was),
    );
    // «yakshanba (28-dekabr)», «Yakshanba, 28-dekabr»
    out = out.replace(
      new RegExp(
        `(?<![\\p{L}])${name}(\\*{0,2}\\s*[(,]\\s*\\*{0,2})${date}`,
        'giu',
      ),
      (all, was: string, _gap: string, d: string, m: string) =>
        right(d, m, was) + all.slice(was.length),
    );
  }
  return out;
}
