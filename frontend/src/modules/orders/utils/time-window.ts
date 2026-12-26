/**
 * KELISHILGAN VAQT — nuqta emas, ORALIQ (backend:
 * `common/utils/time-window.util.ts`, qoidalar o'sha yerda batafsil).
 *
 * Mijoz kamdan-kam aniq soat aytadi: «kun davomida», «soat 14 gacha»,
 * «2 bilan 5 orasida». Bitta soat maydoni bo'lganda operator tasodifiy
 * soat yozardi va haydovchi «kechikdi» bo'lib chiqardi. Kechikish FAQAT
 * oraliq oxiridan sanaladi.
 *
 * Web va mobil ulashadi — UI import qilinmaydi.
 */

export type TimeWindowKind = 'exact' | 'range' | 'until' | 'day';

/** Tanlov tartibi ekranda — eng ko'p uchraydigani birinchi. */
export const TIME_WINDOW_KINDS: TimeWindowKind[] = ['day', 'range', 'until', 'exact'];

/** Backend bilan bir xil (`EXACT_TIME_GRACE_MINUTES`). */
export const EXACT_TIME_GRACE_MINUTES = 30;

/** Kechikishga shuncha qolganda «ulgurish kerak» belgisi. */
export const WINDOW_CLOSING_MINUTES = 60;

/** Serverdagi uchta ustun. */
export interface TimeWindowWire {
  at: string | null;
  end: string | null;
  kind: TimeWindowKind | null;
}

/** Forma holati — biznes mintaqasidagi sana va soatlar. */
export interface TimeWindowDraft {
  kind: TimeWindowKind;
  /** `YYYY-MM-DD` (Toshkent). */
  date: string;
  /** `HH:mm` — `range` boshi va `exact` vaqti. */
  from: string;
  /** `HH:mm` — `range` va `until` oxiri. */
  to: string;
}

/**
 * Tez tanlov oraliqlari. Bu QOIDA emas, faqat yorliq — operator istalgan
 * soatni yozishi mumkin, shuning uchun sozlamaga chiqarilmagan.
 */
export const RANGE_PRESETS = [
  { key: 'morning', from: '09:00', to: '13:00' },
  { key: 'afternoon', from: '13:00', to: '18:00' },
  { key: 'evening', from: '18:00', to: '21:00' },
] as const;

/**
 * Soat faqat shu qadam bilan tanlanadi — 18:00, 18:15, 18:30 … «18:12 —
 * 20:12» kabi tasodifiy daqiqa mijozga aytiladigan vaqt emas (foydalanuvchi
 * ko'rsatgan). Eski yozuvdagi qadamsiz vaqt ro'yxatda ko'rinadi, lekin uni
 * saqlash uchun qadamdagisini tanlash kerak (`timeWindow.errors.step`).
 */
export const TIME_STEP_MINUTES = 15;

const OFFSET_MS = 5 * 60 * 60_000;
const DAY_MS = 86_400_000;

const pad = (n: number) => String(n).padStart(2, '0');

function toDate(v: string | Date | null | undefined): Date | null {
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** `YYYY-MM-DD` — Toshkent kuni. */
export function businessDayKey(d: Date): string {
  return new Date(d.getTime() + OFFSET_MS).toISOString().slice(0, 10);
}

/** `HH:mm` — Toshkent soati. */
export function businessClock(d: Date): string {
  const b = new Date(d.getTime() + OFFSET_MS);
  return `${pad(b.getUTCHours())}:${pad(b.getUTCMinutes())}`;
}

/** `YYYY-MM-DD` + `HH:mm` (Toshkent) → UTC. */
export function businessInstant(date: string, clock: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(clock)) {
    return null;
  }
  const d = new Date(`${date}T${clock}:00+05:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function addDaysKey(key: string, days: number): string {
  return businessDayKey(new Date(new Date(`${key}T12:00:00+05:00`).getTime() + days * DAY_MS));
}

/** Buyurtmadagi oraliq — `leg` bo'yicha. Turi yo'q eski yozuv — aniq vaqt. */
export function orderTimeWindow(
  o: {
    pickupScheduledAt?: string | null;
    pickupWindowEnd?: string | null;
    pickupWindowKind?: TimeWindowKind | null;
    deliveryScheduledAt?: string | null;
    deliveryWindowEnd?: string | null;
    deliveryWindowKind?: TimeWindowKind | null;
  },
  leg: 'pickup' | 'delivery',
): TimeWindowWire {
  const at = leg === 'pickup' ? o.pickupScheduledAt : o.deliveryScheduledAt;
  const end = leg === 'pickup' ? o.pickupWindowEnd : o.deliveryWindowEnd;
  const kind = leg === 'pickup' ? o.pickupWindowKind : o.deliveryWindowKind;
  return { at: at ?? null, end: end ?? null, kind: kind ?? (at ? 'exact' : null) };
}

/** Kartadagi ixcham shakl (`scheduledAt` + `windowEnd` + `windowKind`). */
export function cardTimeWindow(c: {
  scheduledAt?: string | null;
  windowEnd?: string | null;
  windowKind?: TimeWindowKind | null;
}): TimeWindowWire {
  const at = c.scheduledAt ?? null;
  return { at, end: c.windowEnd ?? null, kind: c.windowKind ?? (at ? 'exact' : null) };
}

/** KECHIKISH CHEGARASI — backenddagi `windowDeadline` bilan bir xil. */
export function timeWindowDeadline(w: TimeWindowWire): Date | null {
  const at = toDate(w.at);
  if (!at) return null;
  const end = toDate(w.end);
  if (w.kind && w.kind !== 'exact' && end) return end;
  return new Date(at.getTime() + EXACT_TIME_GRACE_MINUTES * 60_000);
}

export type TimeWindowState =
  /** Oraliq hali boshlanmagan. */
  | 'later'
  /** Oraliq ichidamiz — hozir borsa bo'ladi. */
  | 'open'
  /** Chegaragacha `WINDOW_CLOSING_MINUTES` dan kam qoldi. */
  | 'closing'
  /** Chegara o'tdi — kechikdi. */
  | 'late';

/** Ish hali bajarilmagan oraliq hozir qaysi holatda. */
export function timeWindowState(
  w: TimeWindowWire,
  now: Date = new Date(),
): TimeWindowState | null {
  const at = toDate(w.at);
  const deadline = timeWindowDeadline(w);
  if (!at || !deadline) return null;
  const t = now.getTime();
  if (t > deadline.getTime()) return 'late';
  if (deadline.getTime() - t <= WINDOW_CLOSING_MINUTES * 60_000) {
    // Aniq vaqtda «ulgurish» — vaqtning o'zi yaqin; oraliq butun kun bo'lsa
    // kechqurun bir soat qolganda.
    return 'closing';
  }
  if (t >= at.getTime()) return 'open';
  return 'later';
}

/** Tilga bog'liq so'zlar — `t()` dan (`timeWindow.*`). */
type T = (key: string, params?: Record<string, string | number>) => string;

const MONTH_KEYS = [
  'jan', 'feb', 'mar', 'apr', 'may', 'jun',
  'jul', 'aug', 'sep', 'oct', 'nov', 'dec',
] as const;

/** «Bugun» / «Ertaga» / «Kecha» / «2-noyabr». */
export function dayLabel(t: T, key: string, now: Date = new Date()): string {
  const today = businessDayKey(now);
  if (key === today) return t('timeWindow.day.today');
  if (key === addDaysKey(today, 1)) return t('timeWindow.day.tomorrow');
  if (key === addDaysKey(today, -1)) return t('timeWindow.day.yesterday');
  const [, m, d] = key.split('-').map(Number);
  return t('timeWindow.day.date', {
    day: d,
    month: t(`timeWindow.month.${MONTH_KEYS[m - 1]}`),
  });
}

/**
 * Faqat VAQT qismi: «kun davomida», «14:00–17:00», «14:00 gacha», «14:00».
 * Kun alohida (`dayLabel`) — kartalarda kun va vaqt alohida qatorda turadi.
 */
export function timeWindowClock(t: T, w: TimeWindowWire): string | null {
  const at = toDate(w.at);
  if (!at) return null;
  const end = toDate(w.end);
  if (w.kind === 'day') return t('timeWindow.clock.day');
  if (w.kind === 'until' && end) {
    return t('timeWindow.clock.until', { to: businessClock(end) });
  }
  if (w.kind === 'range' && end) {
    return t('timeWindow.clock.range', { from: businessClock(at), to: businessClock(end) });
  }
  return businessClock(at);
}

/** To'liq matn — «Bugun, 14:00–17:00», «Ertaga, kun davomida». */
export function describeTimeWindow(
  t: T,
  w: TimeWindowWire,
  now: Date = new Date(),
): string | null {
  const at = toDate(w.at);
  const clock = timeWindowClock(t, w);
  if (!at || !clock) return null;
  const end = toDate(w.end);
  const ref = w.kind === 'until' && end ? end : at;
  return t('timeWindow.full', { day: dayLabel(t, businessDayKey(ref), now), clock });
}

// ===== Forma =====

export function defaultTimeWindowDraft(now: Date = new Date()): TimeWindowDraft {
  return { kind: 'day', date: businessDayKey(now), from: '', to: '' };
}

/** Saqlangan qiymat → forma. Vaqt yo'q bo'lsa `null` («kelishilmagan»). */
export function timeWindowDraftOf(w: TimeWindowWire): TimeWindowDraft | null {
  const at = toDate(w.at);
  if (!at) return null;
  const end = toDate(w.end);
  const kind = w.kind ?? 'exact';
  const ref = kind === 'until' && end ? end : at;
  return {
    kind,
    date: businessDayKey(ref),
    from: kind === 'range' || kind === 'exact' ? businessClock(at) : '',
    to: (kind === 'range' || kind === 'until') && end ? businessClock(end) : '',
  };
}

/** Oxiri ertangi 04:00 gacha: «22:00 – 01:00». */
const OVERNIGHT_LIMIT = '04:00';
const EVENING_FROM = '12:00';

function isOvernightRange(d: TimeWindowDraft): boolean {
  return d.kind === 'range' && d.to <= d.from && d.to < OVERNIGHT_LIMIT && d.from >= EVENING_FROM;
}

/**
 * Vaqtdan tashqari buyurtma: mijoz bilan borish vaqtidan tashqariga
 * kelishilgan (server `isOffHoursOrder` bilan bir xil). Tizim uni o'zi bermaydi.
 */
export function isOffHoursWindow(
  w: TimeWindowWire,
  visitStart: string,
  visitEnd: string,
): boolean {
  if (!w.at || !w.kind || w.kind === 'day' || w.kind === 'until') return false;
  const start = businessClock(new Date(w.at));
  // `00:00` — yarim tungacha.
  if (start < OVERNIGHT_LIMIT || (visitEnd !== '00:00' && start >= visitEnd)) return true;
  return w.end ? businessClock(new Date(w.end)) <= visitStart : start < visitStart;
}

/** Shakl xatosi — vaqtga (hozirga) bog'liq EMAS: to'lmagan / teskari oraliq. */
function draftShapeError(d: TimeWindowDraft): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) return 'timeWindow.errors.date';
  if (d.kind === 'exact' && !d.from) return 'timeWindow.errors.time';
  if (d.kind === 'until' && !d.to) return 'timeWindow.errors.time';
  if (d.kind === 'range') {
    if (!d.from || !d.to) return 'timeWindow.errors.range';
    if (d.to <= d.from && !isOvernightRange(d)) return 'timeWindow.errors.order';
  }
  return null;
}

const clockMinutes = (clock: string) => {
  const [h, m] = clock.split(':').map(Number);
  return h * 60 + m;
};
const minutesClock = (mins: number) => `${pad(Math.floor(mins / 60))}:${pad(mins % 60)}`;
const onStep = (clock: string) => clockMinutes(clock) % TIME_STEP_MINUTES === 0;

/** Draftda haqiqatan ishlatiladigan soatlar (turga qarab). */
function usedClocks(d: TimeWindowDraft): string[] {
  if (d.kind === 'exact') return [d.from];
  if (d.kind === 'until') return [d.to];
  if (d.kind === 'range') return [d.from, d.to];
  return [];
}

/**
 * Bugungi eng erta BOSHLANISH qadami — hozir tushgan qadam (14:07 → 14:00).
 * Undan oldingisi o'tib ketgan: «hozirdan 17:00 gacha» deyish mumkin,
 * «13:00 dan» emas.
 */
function firstStartSlot(now: Date): number {
  const mins = clockMinutes(businessClock(now));
  return mins - (mins % TIME_STEP_MINUTES);
}

/** Forma xatosi — `timeWindow.errors.*` kaliti yoki `null`. */
export function timeWindowDraftError(
  d: TimeWindowDraft,
  now: Date = new Date(),
): string | null {
  const shape = draftShapeError(d);
  if (shape) return shape;
  const today = businessDayKey(now);
  if (d.date < today) return 'timeWindow.errors.past';
  if (usedClocks(d).some((c) => !onStep(c))) return 'timeWindow.errors.step';
  if (d.date === today) {
    // O'tib ketgan vaqt / oraliq — mijozga va'da qilib bo'lmaydi.
    const nowMins = clockMinutes(businessClock(now));
    if (d.kind === 'exact' && clockMinutes(d.from) < firstStartSlot(now)) {
      return 'timeWindow.errors.pastTime';
    }
    if (
      (d.kind === 'until' || d.kind === 'range') &&
      !isOvernightRange(d) &&
      clockMinutes(d.to) <= nowMins
    ) {
      return 'timeWindow.errors.pastTime';
    }
    if (d.kind === 'range' && clockMinutes(d.from) < firstStartSlot(now)) {
      return 'timeWindow.errors.pastTime';
    }
  }
  return null;
}

/**
 * Soat tanlovidagi variantlar — `TIME_STEP_MINUTES` qadami bilan. Bugun
 * bo'lsa o'tib ketganlari YO'Q: boshlanish (`start`) hozirgi qadamdan,
 * tugash (`end`) hozirdan keyingisidan. `after` — oraliq oxiri boshidan
 * keyin. Joriy qiymat qadamsiz yoki o'tgan bo'lsa ham ro'yxatda turadi —
 * aks holda tanlov bo'sh ko'rinib, nima saqlangani yo'qolardi (xato ostida
 * aytiladi).
 */
export function timeSlotOptions(
  date: string,
  role: 'start' | 'end',
  opts: { now?: Date; after?: string; current?: string } = {},
): string[] {
  const now = opts.now ?? new Date();
  let min = 0;
  if (date === businessDayKey(now)) {
    min =
      role === 'start'
        ? firstStartSlot(now)
        : firstStartSlot(now) + TIME_STEP_MINUTES;
  }
  if (opts.after) {
    min = Math.max(min, clockMinutes(opts.after) + 1);
  }
  const slots: string[] = [];
  for (let m = 0; m < 24 * 60; m += TIME_STEP_MINUTES) {
    if (m >= min) slots.push(minutesClock(m));
  }
  // Kechki oraliqning oxiri yarim tundan o'tishi mumkin — ro'yxat oxirida.
  if (role === 'end' && opts.after && opts.after >= EVENING_FROM) {
    for (let m = 0; m < clockMinutes(OVERNIGHT_LIMIT); m += TIME_STEP_MINUTES) {
      slots.push(minutesClock(m));
    }
  }
  if (opts.current && !slots.includes(opts.current)) {
    slots.push(opts.current);
    if (!(opts.after && opts.current < OVERNIGHT_LIMIT)) slots.sort();
  }
  return slots;
}

/**
 * Tez tanlov oralig'i bugun uchun: boshi o'tib ketgan bo'lsa hozirgi
 * qadamga suriladi («Ertalab 09–13» 11:05 da → 11:00–13:00), oxiri ham
 * o'tgan bo'lsa — `null` (tugma o'chiq).
 */
export function presetForDay(
  p: { from: string; to: string },
  date: string,
  now: Date = new Date(),
): { from: string; to: string } | null {
  if (date !== businessDayKey(now)) return { from: p.from, to: p.to };
  const start = firstStartSlot(now);
  if (clockMinutes(p.to) <= clockMinutes(businessClock(now))) return null;
  return { from: minutesClock(Math.max(clockMinutes(p.from), start)), to: p.to };
}

/**
 * Serverga yuboriladigan uchta maydon. Xato bo'lsa `null` — chaqiruvchi
 * tugmani o'chirib qo'yadi (`timeWindowDraftError`).
 */
export function timeWindowPayload(
  d: TimeWindowDraft | null,
): { at: string | null; end: string | null; kind: TimeWindowKind | null } | null {
  if (!d) return { at: null, end: null, kind: null };
  if (draftShapeError(d)) return null;
  const iso = (clock: string) => businessInstant(d.date, clock)?.toISOString() ?? null;
  switch (d.kind) {
    case 'day':
      return { at: iso('12:00'), end: null, kind: 'day' };
    case 'until':
      return { at: null, end: iso(d.to), kind: 'until' };
    case 'range':
      return {
        at: iso(d.from),
        end: isOvernightRange(d)
          ? (businessInstant(addDaysKey(d.date, 1), d.to)?.toISOString() ?? null)
          : iso(d.to),
        kind: 'range',
      };
    default:
      return { at: iso(d.from), end: null, kind: 'exact' };
  }
}

/** Formadan — o'qish uchun (yuborishdan oldingi «Mijozga aytiladi» qatori). */
export function draftAsWire(d: TimeWindowDraft | null): TimeWindowWire | null {
  if (!d || draftShapeError(d)) return null;
  const p = timeWindowPayload(d)!;
  if (d.kind === 'day') {
    const start = businessInstant(d.date, '00:00')!;
    return {
      at: start.toISOString(),
      end: new Date(start.getTime() + DAY_MS - 1).toISOString(),
      kind: 'day',
    };
  }
  if (d.kind === 'until') {
    return { at: businessInstant(d.date, '00:00')!.toISOString(), end: p.end, kind: 'until' };
  }
  return { at: p.at, end: p.end, kind: d.kind };
}

/** API maydon nomlari — `leg` bo'yicha. */
export function timeWindowFields(
  leg: 'pickup' | 'delivery',
  d: TimeWindowDraft | null,
): Record<string, string | null> | null {
  const p = timeWindowPayload(d);
  if (!p) return null;
  return leg === 'pickup'
    ? { pickupScheduledAt: p.at, pickupWindowEnd: p.end, pickupWindowKind: p.kind }
    : { deliveryScheduledAt: p.at, deliveryWindowEnd: p.end, deliveryWindowKind: p.kind };
}

/**
 * Botdagi so'rov («Bugun» / «Ertaga») — bu aynan «kun davomida». Buyurtma
 * formasi shu taklif bilan ochiladi; operator mijoz bilan gaplashib
 * o'zgartiradi. Kun o'tib ketgan bo'lsa taklif yo'q.
 */
export function requestWhenDraft(
  when: 'today' | 'tomorrow' | 'agree',
  createdAt: string,
  now: Date = new Date(),
  /** Yozishmada aytilgan aniq kun va soat — ustun. */
  said: { on?: string | null; time?: string | null } = {},
): TimeWindowDraft | null {
  if (said.on && said.on >= businessDayKey(now))
    return { kind: said.time ? 'exact' : 'day', date: said.on, from: said.time ?? '', to: '' };
  const created = toDate(createdAt);
  if (when === 'agree' || !created) return null;
  const date = addDaysKey(businessDayKey(created), when === 'tomorrow' ? 1 : 0);
  if (date < businessDayKey(now)) return null;
  return { kind: 'day', date, from: '', to: '' };
}

/**
 * Omborga qo'yishdagi TAXMINIY olib berish sanasi → «shu kuni, kun
 * davomida». Taxmin soat emas, kun; o'tib ketgan bo'lsa — bugun.
 */
export function retrievalDayDraft(
  expectedAt: string,
  now: Date = new Date(),
): TimeWindowDraft | null {
  const d = toDate(expectedAt);
  if (!d) return null;
  const today = businessDayKey(now);
  const key = businessDayKey(d);
  return { kind: 'day', date: key < today ? today : key, from: '', to: '' };
}

/**
 * Holat yozuvi — kartadagi belgi uchun («2 soatdan keyin», «Hozir borish
 * mumkin», «45 daqiqa ichida ulgurish kerak», «1 soat kechikdi»). Web
 * (`TimeWindowBadge`) va mobil kartasi bir xil gapirsin.
 */
export function timeWindowStateLabel(
  t: T,
  w: TimeWindowWire,
  purpose: 'pickup' | 'delivery',
  duration: (minutes: number) => string,
  now: Date = new Date(),
  /** Ixcham — bosqich nomisiz (yonida «Olib kelish» belgisi turganda). */
  compact = false,
): { text: string; tone: 'info' | 'open' | 'soon' | 'late' } | null {
  const state = timeWindowState(w, now);
  const at = toDate(w.at);
  const deadline = timeWindowDeadline(w);
  if (!state || !at || !deadline) return null;
  const mins = (d: Date) => Math.abs(d.getTime() - now.getTime()) / 60_000;
  if (state === 'late') {
    return {
      text: compact
        ? t('timeWindow.state.late', { late: duration(mins(deadline)) })
        : t(purpose === 'pickup' ? 'tasks.timing.latePickup' : 'tasks.timing.lateDelivery', {
            time: duration(mins(deadline)),
          }),
      tone: 'late',
    };
  }
  if (state === 'closing') {
    return { text: t('timeWindow.state.closing', { left: duration(mins(deadline)) }), tone: 'soon' };
  }
  if (state === 'open') return { text: t('timeWindow.state.open'), tone: 'open' };
  return {
    text: compact
      ? t('timeWindow.state.later', { left: duration(mins(at)) })
      : t(purpose === 'pickup' ? 'tasks.timing.untilPickup' : 'tasks.timing.untilDelivery', {
          time: duration(mins(at)),
        }),
    tone: 'info',
  };
}

const WEEKDAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;

/** Hafta kuni — kun chipidagi kichik yozuv («Chor»), `timeWindow.weekday.*`. */
export function weekdayLabel(t: T, key: string): string {
  const d = new Date(`${key}T12:00:00+05:00`);
  return t(`timeWindow.weekday.${WEEKDAY_KEYS[d.getUTCDay()]}`);
}
