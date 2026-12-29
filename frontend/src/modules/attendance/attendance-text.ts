/**
 * Davomat matni va vaqt formati — web va mobil ulashadigan SOF qatlam
 * (UI import yo'q). «Nima bo'ldi» degan jumla BITTA joyda: ekranlar avval
 * xulosani so'z bilan aytadi, raqamlar uning isboti.
 */
import type {
  AttendanceDay,
  AttendanceEvent,
  AttendanceDayState,
  AttendanceTimesheetTotals,
  AttendanceTodaySummary,
} from './types';

/**
 * O'zbekistonning SANASI QAT'IY bayramlari — backenddagi `UZ_FIXED_HOLIDAYS`
 * bilan bir xil. Ramazon va Qurbon hayiti har yili ko'chadi — qo'lda.
 */
export const UZ_FIXED_HOLIDAYS: { monthDay: string; name: string }[] = [
  { monthDay: '01-01', name: 'Yangi yil' },
  { monthDay: '03-08', name: 'Xalqaro xotin-qizlar kuni' },
  { monthDay: '03-21', name: 'Navro‘z' },
  { monthDay: '05-09', name: 'Xotira va qadrlash kuni' },
  { monthDay: '09-01', name: 'Mustaqillik kuni' },
  { monthDay: '10-01', name: 'O‘qituvchi va murabbiylar kuni' },
  { monthDay: '12-08', name: 'Konstitutsiya kuni' },
];

/** Backenddagi `BUSINESS_UTC_OFFSET_MINUTES` — Toshkent, UTC+5, DST yo'q. */
const BUSINESS_OFFSET_MINUTES = 5 * 60;

type Params = Record<string, string | number>;
export interface TextKey {
  key: string;
  params?: Params;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** 540 → «09:00». */
export function formatMinuteOfDay(minute: number): string {
  return `${pad(Math.floor(minute / 60))}:${pad(minute % 60)}`;
}

/** «09:30» → 570; yaroqsiz bo'lsa `null`. */
export function parseMinuteOfDay(value: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : null;
}

/**
 * Vaqt Toshkent bo'yicha — brauzer mintaqasiga QARAMAYDI: boshqa
 * mintaqadagi kompyuterda «08:54 da keldi» boshqa soat bo'lib ko'rinmasin.
 */
export function minuteOfDayOf(iso: string): number {
  const d = new Date(new Date(iso).getTime() + BUSINESS_OFFSET_MINUTES * 60_000);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}

export function formatTimeOf(iso: string | null | undefined): string {
  return iso ? formatMinuteOfDay(minuteOfDayOf(iso)) : '—';
}

/** Bugungi biznes kuni, `YYYY-MM-DD`. */
export function businessToday(now: Date = new Date()): string {
  return new Date(now.getTime() + BUSINESS_OFFSET_MINUTES * 60_000)
    .toISOString()
    .slice(0, 10);
}

export function addDays(workDate: string, days: number): string {
  // Faqat kalendar arifmetikasi: sana qismlari UTC'da yig'iladi, mintaqa
  // aralashmaydi.
  const [y, m, d] = workDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Oyning birinchi va oxirgi kuni (`YYYY-MM`). */
export function monthRange(month: string): { from: string; to: string } {
  const [y, m] = month.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${pad(last)}` };
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}

/** Davomiylik: 520 → «8 soat 40 daqiqa», 45 → «45 daqiqa». */
export function durationText(minutes: number): TextKey {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return { key: 'attendance.duration.minutes', params: { m } };
  if (m === 0) return { key: 'attendance.duration.hours', params: { h } };
  return { key: 'attendance.duration.hoursMinutes', params: { h, m } };
}

export type AttendanceTone = 'ok' | 'warn' | 'bad' | 'muted';

const STATE_TONE: Record<AttendanceDayState, AttendanceTone> = {
  present: 'ok',
  left: 'ok',
  not_yet: 'muted',
  absent: 'bad',
  excused: 'muted',
  day_off: 'muted',
  none: 'muted',
};

/**
 * Kun holati — bitta belgi. Kelgan odamda ustuvorlik: qaror kutmoqda >
 * kechikdi > oddiy holat (har biri alohida chip bo'lsa qator o'qilmaydi).
 */
export function dayStatus(
  day: Pick<AttendanceDay, 'state' | 'late' | 'review' | 'earlyLeave' | 'workedUnmarked' | 'leave'>,
): {
  key: string;
  tone: AttendanceTone;
} {
  if (day.state === 'present' || day.state === 'left') {
    if (day.review) return { key: 'attendance.state.review', tone: 'warn' };
    if (day.late) {
      return {
        key: day.state === 'left' ? 'attendance.state.lateLeft' : 'attendance.state.late',
        tone: 'warn',
      };
    }
    if (day.earlyLeave) return { key: 'attendance.state.earlyLeave', tone: 'warn' };
  }
  // Oy ham «Bugun» bilan bir xil aytadi: ishlagan odam «kelmadi» emas.
  if (day.workedUnmarked) return { key: 'attendance.state.unmarked', tone: 'warn' };
  if (day.state === 'excused' && day.leave) {
    return { key: `attendance.leave.state.${day.leave.kind}`, tone: 'muted' };
  }
  return { key: `attendance.state.${day.state}`, tone: STATE_TONE[day.state] };
}

/** `in:outside_zone` → matn kaliti. */
export function reviewReasonKey(reason: string): string {
  const [direction, code] = reason.split(':');
  return `attendance.review.reasons.${direction === 'out' ? 'out' : 'in'}.${code}`;
}

/**
 * Taxtaning XULOSASI — bitta jumla. Tartib ahamiyat bo'yicha: avval
 * yo'qlar, keyin kechikkanlar; hammasi joyida bo'lsa shuni aytadi.
 *
 * `counted: false` — sanoq hali boshlanmagan kun (davomat shu kuni ish
 * boshlangach yoqilgan yoki undan oldingi kun). Uni «hech kim kutilmaydi»
 * deb aytish yolg'on: xodimlar ishda, shunchaki hali sanalmaydi.
 */
export function todayVerdict(
  s: AttendanceTodaySummary,
  day: { isToday: boolean; counted: boolean },
): TextKey & { tone: AttendanceTone } {
  const params = { expected: s.expected, arrived: s.arrived, absent: s.absent, late: s.late, notYet: s.notYet };
  if (!day.counted) {
    return {
      key: day.isToday ? 'attendance.verdict.startsTomorrow' : 'attendance.verdict.notCounted',
      params,
      tone: 'muted',
    };
  }
  if (s.expected === 0) {
    return { key: 'attendance.verdict.nobodyExpected', tone: 'muted' };
  }
  if (s.absent > 0 && s.late > 0) {
    return { key: 'attendance.verdict.absentAndLate', params, tone: 'bad' };
  }
  if (s.absent > 0) return { key: 'attendance.verdict.absent', params, tone: 'bad' };
  if (s.late > 0) return { key: 'attendance.verdict.late', params, tone: 'warn' };
  if ((s.workedUnmarked ?? 0) > 0) {
    return {
      key: 'attendance.verdict.unmarked',
      params: { ...params, count: s.workedUnmarked ?? 0 },
      tone: 'warn',
    };
  }
  if (day.isToday && s.notYet > 0) {
    return { key: 'attendance.verdict.waiting', params, tone: 'muted' };
  }
  return { key: 'attendance.verdict.allPresent', params, tone: 'ok' };
}

// ── «Bugun» taxtasi: bo'limlar ──────────────────────────────────────────

/**
 * Taxta bo'limi. Tartib — ISH tartibi: avval rahbardan amal kutayotganlar
 * (qaror, kelmagan, ketishi belgilanmagan), keyin ishdagilar, oxirida
 * bugun kutilmaydiganlar. Bitta aralash jadvalda rahbar har qatorni o'qib
 * chiqmaguncha kimga e'tibor berishini bilmasdi.
 */
export const ATTENDANCE_GROUPS = [
  'review',
  'unmarked',
  'absent',
  'missingCheckout',
  'present',
  'notYet',
  'left',
  'leave',
  'off',
] as const;
export type AttendanceGroup = (typeof ATTENDANCE_GROUPS)[number];

export function attendanceGroup(
  day: Pick<AttendanceDay, 'state' | 'review' | 'missingCheckout'> & {
    workedUnmarked?: boolean;
  },
): AttendanceGroup | null {
  if (day.state === 'none') return null;
  if (day.review) return 'review';
  // Tizimda ishlagan-u, kelgani yozilmagan: «kelmadi» deyish yolg'on,
  // «hali kelmagan» ham — u allaqachon ishda.
  if (day.workedUnmarked) return 'unmarked';
  if (day.state === 'absent') return 'absent';
  if (day.missingCheckout) return 'missingCheckout';
  if (day.state === 'present') return 'present';
  if (day.state === 'not_yet') return 'notYet';
  if (day.state === 'left') return 'left';
  if (day.state === 'excused') return 'leave';
  return 'off';
}

/** Rahbardan amal kutadigan bo'limlar (+ kechikkanlar). */
export function needsAttention(
  day: Pick<AttendanceDay, 'state' | 'review' | 'missingCheckout' | 'late' | 'earlyLeave'> & {
    workedUnmarked?: boolean;
  },
): boolean {
  const g = attendanceGroup(day);
  return (
    g === 'review' ||
    g === 'unmarked' ||
    g === 'absent' ||
    g === 'missingCheckout' ||
    day.late ||
    day.earlyLeave === true
  );
}

// ── Tabel: oy xulosasi ──────────────────────────────────────────────────

type MonthTotals = AttendanceTimesheetTotals;

/** Xodimning oyida kamchilik bormi (kelmagan, kechikkan, ketishi belgilanmagan). */
export function monthIssueScore(t: MonthTotals): number {
  return (
    t.absentDays * 100 + t.lateCount * 10 + (t.earlyLeaveCount ?? 0) * 10 +
    t.missingCheckout + (t.unmarkedDays ?? 0)
  );
}

/** Oy XULOSASI — bitta jumla: nechta odamda kamchilik bor. */
export function monthVerdict(rows: { totals: MonthTotals }[]): TextKey & { tone: AttendanceTone } {
  const active = rows.filter(
    (r) => r.totals.workedDays + r.totals.absentDays + (r.totals.unmarkedDays ?? 0) > 0,
  );
  if (active.length === 0) return { key: 'attendance.month.verdictEmpty', tone: 'muted' };
  const people = active.filter((r) => monthIssueScore(r.totals) > 0).length;
  if (people === 0) return { key: 'attendance.month.verdictClean', tone: 'ok' };
  const absent = active.some((r) => r.totals.absentDays > 0);
  return {
    key: 'attendance.month.verdictProblems',
    params: { people, total: active.length },
    tone: absent ? 'bad' : 'warn',
  };
}

export type TodayMetricKind =
  | 'arrived'
  | 'late'
  | 'earlyLeave'
  | 'absent'
  | 'notYet'
  | 'missingCheckout'
  | 'unmarked';

/**
 * «Bugun» xulosasi ostidagi ko'rsatkichlar. Oxirgi katak kunga qarab
 * almashadi: BUGUN «hali kelmagan» muhim (odam yo'lda bo'lishi mumkin),
 * o'tgan kunda esa hech kim «hali» kelmaydi — u yerda savol «ketishini
 * kim belgilamadi?». Kataklar soni o'zgarmasin, joyi sakramasin.
 */
export function todayMetrics(
  s: AttendanceTodaySummary,
  isToday: boolean,
): { kind: TodayMetricKind; count: number }[] {
  return [
    { kind: 'arrived', count: s.arrived },
    { kind: 'late', count: s.late },
    { kind: 'earlyLeave', count: s.earlyLeave ?? 0 },
    { kind: 'absent', count: s.absent },
    isToday
      ? { kind: 'notYet', count: s.notYet }
      : { kind: 'missingCheckout', count: s.missingCheckout },
    // Faqat bor bo'lsa: odatda nol va doimiy katak bo'lib joy egallardi.
    ...((s.workedUnmarked ?? 0) > 0
      ? [{ kind: 'unmarked' as const, count: s.workedUnmarked ?? 0 }]
      : []),
  ];
}

export type MonthMetricKind = 'absent' | 'late' | 'earlyLeave' | 'missing' | 'unmarked';

export interface MonthMetric {
  kind: MonthMetricKind;
  /** Oy bo'yicha jami (kun yoki marta). */
  count: number;
  /** Shu kamchilik nechta xodimda bor. */
  people: number;
}

/**
 * Oy xulosasi ostidagi ko'rsatkichlar — xulosa sanagan HAR kamchilik
 * turi (`monthIssueScore` bilan bir xil). Nolga tenglari ham qaytadi
 * («belgilamasdan ishlagan»dan tashqari — «Bugun»dagi kabi faqat borida): kataklar joyi o'zgarmasin, «0» esa «yaxshi» degan javob.
 * Ilgari faqat kelmagan va kechikish sanalardi: «6 tasida kamchilik bor»
 * ostida 3 + 2 turar, erta ketgan va ketishni belgilamaganlar hech
 * qayerda ko'rinmasdi.
 */
export function monthMetrics(rows: { totals: MonthTotals }[]): MonthMetric[] {
  const pick: Record<MonthMetricKind, (t: MonthTotals) => number> = {
    absent: (t) => t.absentDays,
    late: (t) => t.lateCount,
    earlyLeave: (t) => t.earlyLeaveCount ?? 0,
    missing: (t) => t.missingCheckout,
    unmarked: (t) => t.unmarkedDays ?? 0,
  };
  return (Object.keys(pick) as MonthMetricKind[])
    .map((kind) => ({
      kind,
      count: rows.reduce((n, r) => n + pick[kind](r.totals), 0),
      people: rows.filter((r) => pick[kind](r.totals) > 0).length,
    }))
    .filter((m) => m.kind !== 'unmarked' || m.count > 0);
}

/** Xodimning oyi SO'Z bilan: nima bo'lgani, eng og'iri birinchi. */
export function personMonthNotes(t: MonthTotals): (TextKey & { tone: AttendanceTone })[] {
  const notes: (TextKey & { tone: AttendanceTone })[] = [];
  if (t.absentDays > 0) {
    notes.push({ key: 'attendance.month.note.absent', params: { count: t.absentDays }, tone: 'bad' });
  }
  if (t.lateCount > 0) {
    notes.push({ key: 'attendance.month.note.late', params: { count: t.lateCount }, tone: 'warn' });
  }
  if ((t.earlyLeaveCount ?? 0) > 0) {
    notes.push({
      key: 'attendance.month.note.earlyLeave',
      params: { count: t.earlyLeaveCount ?? 0 },
      tone: 'warn',
    });
  }
  if (t.missingCheckout > 0) {
    notes.push({
      key: 'attendance.month.note.missing',
      params: { count: t.missingCheckout },
      tone: 'warn',
    });
  }
  if ((t.unmarkedDays ?? 0) > 0) {
    notes.push({
      key: 'attendance.month.note.unmarked',
      params: { count: t.unmarkedDays ?? 0 },
      tone: 'warn',
    });
  }
  if (t.excusedDays > 0) {
    notes.push({ key: 'attendance.month.note.excused', params: { count: t.excusedDays }, tone: 'muted' });
  }
  if (notes.length === 0 && t.workedDays > 0) {
    notes.push({ key: 'attendance.month.note.clean', tone: 'ok' });
  }
  return notes;
}

/**
 * Hozir ketilsa «erta ketdi» deb yoziladimi — xodimga tugmani bosishdan
 * OLDIN aytiladi. Hukm serverda; bu faqat ogohlantirish.
 */
export function minutesUntilWorkEnd(
  schedule: { workStart: number; workEnd: number; graceMinutes: number },
  nowMinute: number,
): number {
  const end = schedule.workEnd > schedule.workStart ? schedule.workEnd : schedule.workEnd + 24 * 60;
  const now = nowMinute >= schedule.workStart ? nowMinute : nowMinute + 24 * 60;
  const left = end - now;
  return left > schedule.graceMinutes ? left : 0;
}

/** Xodimda O'Z ish vaqti/kunlari bormi (faqat joy qoidasi — jadval emas). */
export function hasOwnHours(
  schedule?: { workStart?: number; workEnd?: number; workDays?: number[] } | null,
): boolean {
  return (
    schedule?.workStart !== undefined ||
    schedule?.workEnd !== undefined ||
    schedule?.workDays !== undefined
  );
}

/** Eslatma ish boshlanishidan shuncha daqiqa OLDIN chiqa boshlaydi. */
export const REMINDER_LEAD_MINUTES = 60;

/**
 * «Ishga kelganingizni belgilang» eslatmasi hozir o'rinlimi: ish
 * boshlanishidan bir soat oldindan ish TUGAGUNCHA. Avval u yarim tundan
 * belgilanmaguncha turardi — soat 02:00 da ham, ish tugagach 22:00 da ham.
 * Tungi smena yarim tungacha (keyingi kalendar kun — boshqa ish kuni).
 * Bu faqat ESLATMA: «Davomat» sahifasidagi tugma vaqtga qaramaydi.
 */
export function isReminderTime(
  schedule: { workStart: number; workEnd: number; reminderLeadMinutes?: number },
  nowMinute: number,
): boolean {
  const end = schedule.workEnd > schedule.workStart ? schedule.workEnd : 24 * 60;
  // Korxona sozlamasi; eski server yubormasa — standart.
  const lead = schedule.reminderLeadMinutes ?? REMINDER_LEAD_MINUTES;
  return nowMinute >= schedule.workStart - lead && nowMinute < end;
}

/** Hozirgi vaqt — kun boshidan daqiqa (Toshkent). */
export function businessNowMinute(now: Date = new Date()): number {
  return minuteOfDayOf(now.toISOString());
}

// ── Tarix ───────────────────────────────────────────────────────────────

/** Tarix qatoridagi bitta o'zgarish: «Keldi: 11:02 → 09:03». */
export interface AttendanceEventChange {
  field: 'checkIn' | 'checkOut';
  from: string | null;
  to: string | null;
}

/**
 * Hodisada NIMA o'zgargani — vaqtlar Toshkent bo'yicha. Belgilashda
 * (`check_in` / `check_out`) bitta qiymat paydo bo'ladi, qo'lda tuzatishda
 * esa eski va yangi yonma-yon turadi: nizoda aynan shu farq kerak.
 */
export function eventChanges(e: Pick<AttendanceEvent, 'before' | 'after'>): AttendanceEventChange[] {
  const time = (iso: string | null | undefined) => (iso ? formatTimeOf(iso) : null);
  const out: AttendanceEventChange[] = [];
  const pairs = [
    ['checkIn', e.before?.checkInAt, e.after?.checkInAt],
    ['checkOut', e.before?.checkOutAt, e.after?.checkOutAt],
  ] as const;
  for (const [field, from, to] of pairs) {
    if ((from ?? null) !== (to ?? null)) out.push({ field, from: time(from), to: time(to) });
  }
  return out;
}

/** Server bilan bir xil (`ATTENDANCE_ACCURACY_CREDIT_M`). */
const ACCURACY_CREDIT_M = 50;

/**
 * Xodim sexga nisbatan qayerda — ekrandagi belgi uchun. Qoida serverdagi
 * `judgeLocation` bilan bir xil; HUKM baribir serverda, bu faqat ko'rsatadi.
 *
 * Belgi telefon ANIQLIGINI («±47 m») emas, shuni aytadi: ilgari yashil
 * «Joy aniqlandi · ±47 m» yonida «3,1 km uzoqdasiz» xatosi chiqib, ikkalasi
 * bir-biriga zid ko'rinardi (foydalanuvchi sinovda topgan).
 */
export function workshopPosition(
  workshop: { lat: number; lng: number; radius: number },
  fix: { lat: number; lng: number; accuracy: number },
): { inside: boolean; distance: number } {
  const R = 6_371_000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(fix.lat - workshop.lat);
  const dLng = rad(fix.lng - workshop.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(workshop.lat)) * Math.cos(rad(fix.lat)) * Math.sin(dLng / 2) ** 2;
  const distance = Math.round(2 * R * Math.asin(Math.min(1, Math.sqrt(h))));
  const credit = Math.min(fix.accuracy, ACCURACY_CREDIT_M);
  return { inside: distance - credit <= workshop.radius, distance };
}

/** «350 m» / «3,1 km» uchun kalit va son. */
export function distanceText(meters: number): TextKey {
  return meters < 1000
    ? { key: 'attendance.distance.m', params: { n: Math.round(meters) } }
    : {
        key: 'attendance.distance.km',
        params: { n: (meters / 1000).toFixed(1).replace('.', ',') },
      };
}

/**
 * Belgilash joyi so'z bilan: «sex hududida» yoki «sexdan 3,1 km uzoqda».
 * Hukm belgilash PAYTIDA yozilgan (`zone`); eski yozuvda faqat masofa bor.
 */
export function placeText(place: {
  distance: number | null;
  zone: 'in' | 'out' | null;
}): TextKey {
  if (place.zone === 'in') return { key: 'attendance.place.inside' };
  if (place.distance == null) return { key: 'attendance.place.recorded' };
  const d = distanceText(place.distance);
  return { key: `attendance.place.away.${d.key.endsWith('km') ? 'km' : 'm'}`, params: d.params };
}

// ── Jadval: kunlar va shaxsiy farq ──────────────────────────────────────

/**
 * Ish kunlari QISQA: ketma-ket uch va undan ko'p kun — oraliq
 * («Du–Sha»), qolgani vergul bilan («Du, Chor, Ju»). «Du, Se, Chor, Pay,
 * Ju» bir qarashda o'qilmasdi. Web jadvallari va xodim sahifasi shu
 * funksiyani ishlatadi — bir jadval ikki xil yozilmasin.
 */
export function weekdaysText(days: readonly number[], label: (day: number) => string): string {
  const sorted = [...new Set(days)].filter((d) => d >= 1 && d <= 7).sort((a, b) => a - b);
  const runs: number[][] = [];
  for (const d of sorted) {
    const last = runs[runs.length - 1];
    if (last && last[last.length - 1] === d - 1) last.push(d);
    else runs.push([d]);
  }
  return runs
    .flatMap((run) =>
      run.length >= 3 ? [`${label(run[0])}–${label(run[run.length - 1])}`] : run.map(label),
    )
    .join(', ');
}

/**
 * Shaxsiy jadvalning korxonanikidan NIMASI farq qiladi. Ekranda faqat
 * farq qilgan qism to'q chiziladi: vaqti bir xil, kunlari boshqa xodimda
 * «nimasi shaxsiy?» degan savolga o'qimasdan javob bo'lsin.
 */
export function scheduleDiff(
  own: { workStart?: number; workEnd?: number; workDays?: number[] } | null | undefined,
  company: { workStart: number; workEnd: number; workDays: readonly number[] },
): { hours: boolean; days: boolean } {
  const hours =
    (own?.workStart != null && own.workStart !== company.workStart) ||
    (own?.workEnd != null && own.workEnd !== company.workEnd);
  const days =
    own?.workDays != null &&
    [...own.workDays].sort().join(',') !== [...company.workDays].sort().join(',');
  return { hours, days };
}
