/**
 * Xodimning ISH DAVRLARI — sof qoidalar (bazaga, Nest'ga bog'liq emas).
 *
 * Asosiy maosh faqat davr ICHIDAGI kunlar uchun hisoblanadi. Qaror shu
 * yerda BITTA: hisob-kitob (`computeEmployeePay`), to'lov kuni taxmini
 * (`payoutWithForecast`) va sanani tahrirlash tekshiruvi shu funksiyalarni
 * chaqiradi — ular ajralib ketsa hisob va ekran boshqa-boshqa javob berardi.
 *
 * Sanalar — biznes kuni (`YYYY-MM-DD`), ikkala chegara ham KIRADI.
 */
export interface EmploymentSpan {
  startedOn: string;
  /** `null` — hozir ishlayapti. */
  endedOn: string | null;
}

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * `date` ustuni — kalitga. TypeORM uni satr qilib beradi; xom `pg` esa
 * jarayon mintaqasidagi yarim tun `Date` ini qaytaradi. O'shanda
 * `toISOString()` UTC dan oldingi mintaqada kunni BIR KUN ORQAGA surardi,
 * shuning uchun mahalliy qismlar olinadi.
 */
export function toDayKey(value: string | Date): string {
  if (typeof value === 'string') return value.slice(0, 10);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
}

/** Boshlanish bo'yicha o'sish tartibida. */
export function sortSpans<T extends EmploymentSpan>(spans: T[]): T[] {
  return [...spans].sort((a, b) => a.startedOn.localeCompare(b.startedOn));
}

/** Kun biror ish davriga tushadimi. */
export function isEmployedOn(spans: EmploymentSpan[], dayKey: string): boolean {
  return spans.some(
    (s) => s.startedOn <= dayKey && (s.endedOn === null || dayKey <= s.endedOn),
  );
}

/** Ochiq (hozirgi) davr — bo'lmasa `null` (xodim ishdan ketgan). */
export function openSpan<T extends EmploymentSpan>(spans: T[]): T | null {
  return spans.find((s) => s.endedOn === null) ?? null;
}

/** Eng birinchi ishga kirgan kun — ko'chirmaning eng eski oyi uchun. */
export function firstStartedOn(spans: EmploymentSpan[]): string | null {
  return sortSpans(spans)[0]?.startedOn ?? null;
}

/**
 * Davrlar to'plami to'g'rimi. Xato bo'lsa O'ZBEKCHA sabab, aks holda `null`.
 *
 * - oxirgi kun boshlanishdan oldin bo'lmaydi;
 * - davrlar KESISHMAYDI (bitta kun ikki marta to'lanmasin);
 * - ochiq davr faqat bitta va u eng oxirgisi — eski davr «hali davom
 *   etayotgan» bo'lsa, yangisi bilan kesishardi.
 */
export function validateSpans(spans: EmploymentSpan[]): string | null {
  const sorted = sortSpans(spans);
  for (let i = 0; i < sorted.length; i += 1) {
    const s = sorted[i];
    if (
      !DAY_KEY.test(s.startedOn) ||
      (s.endedOn !== null && !DAY_KEY.test(s.endedOn))
    ) {
      return "Sana noto'g'ri";
    }
    if (s.endedOn !== null && s.endedOn < s.startedOn) {
      return "Oxirgi ish kuni ishga kirgan kundan oldin bo'lishi mumkin emas";
    }
    const next = sorted[i + 1];
    if (!next) continue;
    if (s.endedOn === null) {
      return "Xodim hali ishlayapti — avval ishdan bo'shating";
    }
    if (next.startedOn <= s.endedOn) {
      return "Ish davrlari bir-biriga to'g'ri kelib qoldi — bir kun ikki marta hisoblanardi";
    }
  }
  return null;
}

function nextDayKey(dayKey: string): string {
  const d = new Date(`${dayKey}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/**
 * Ikki to'plam orasida «ishlaganmi» javobi o'zgargan ENG ERTA kun.
 * O'zgarish bo'lmasa `null`.
 *
 * Muhrlangan oyni himoya qilish uchun: sanani tuzatish muhrlangan kunga
 * tegsa, oylik varaqa bilan jonli hisob ajralib ketardi (varaqa o'zgarmas).
 * Javob faqat davr CHEGARALARIDA o'zgaradi, shuning uchun hamma kunni
 * emas, faqat chegaralarni tekshirish yetarli.
 */
export function firstChangedDay(
  before: EmploymentSpan[],
  after: EmploymentSpan[],
): string | null {
  const edges = new Set<string>();
  for (const s of [...before, ...after]) {
    edges.add(s.startedOn);
    if (s.endedOn !== null) edges.add(nextDayKey(s.endedOn));
  }
  for (const day of [...edges].sort()) {
    if (isEmployedOn(before, day) !== isEmployedOn(after, day)) return day;
  }
  return null;
}

/**
 * Ishdan ketgan kun — ochiq davr bo'lmasa oxirgi ish kuni, aks holda
 * `null`. Davri umuman yo'q xodim ishlayapti deb o'qiladi (hisob-kitobdagi
 * zaxira bilan bir xil). Xodimlar ro'yxati, xodim hisoblari va hisob
 * sahifasi SHU funksiyadan oladi — ikki joyda ikki qoida bo'lmasin.
 */
export function leftOnOf(spans: EmploymentSpan[]): string | null {
  if (spans.length === 0 || openSpan(spans)) return null;
  return sortSpans(spans).at(-1)?.endedOn ?? null;
}
