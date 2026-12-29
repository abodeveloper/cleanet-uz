/**
 * Davomat QOIDALARI — sozlama shakli, jadval, joy hukmi va kun holati.
 *
 * Sof funksiyalar: bazasiz va modelsiz test qilinadi
 * (`attendance-rules.spec.ts`). Servis faqat o'qiydi va yozadi, «kechikdimi»,
 * «sexdami», «bugun kelmaganmi» degan savollarga javob SHU yerda.
 *
 * Modul default O'CHIQ (`companies.attendance_enabled`) — sozlanmagan
 * korxonada hech narsa o'zgarmaydi.
 */
import { UserRole } from '../enums';
import { BUSINESS_UTC_OFFSET_MINUTES } from '../utils/date-range.util';

const MINUTES_IN_DAY = 24 * 60;

/** Belgilash usuli. `device` — tashqi apparat (kelajakda), `manual` — rahbar. */
export const ATTENDANCE_SOURCES = [
  'phone',
  'kiosk',
  'device',
  'manual',
] as const;
export type AttendanceSource = (typeof ATTENDANCE_SOURCES)[number];

export type AttendanceDirection = 'in' | 'out';

/** Kelmagan kunning sababi — rahbar qo'yadi. */
export const ATTENDANCE_ABSENCE_KINDS = ['sick', 'leave', 'unexcused'] as const;
export type AttendanceAbsenceKind = (typeof ATTENDANCE_ABSENCE_KINDS)[number];

export type AttendanceReviewStatus =
  'none' | 'pending' | 'approved' | 'rejected';

export interface AttendanceLocation {
  lat: number;
  lng: number;
  /** Sex atrofidagi ruxsat etilgan doira (metr). */
  radius: number;
}

export interface AttendanceRules {
  /** Qaysi usullar yoqilgan: o'z telefoni va/yoki korxonadagi qurilma. */
  methods: { phone: boolean; kiosk: boolean };
  /** Ish boshlanishi va tugashi — kun boshidan daqiqa (540 = 09:00). */
  workStart: number;
  workEnd: number;
  /** Shuncha daqiqagacha kechikish «vaqtida» sanaladi. */
  graceMinutes: number;
  /** Ish kunlari: 1 = dushanba … 7 = yakshanba. */
  workDays: number[];
  /** Sex joyi. `null` — joy tekshirilmaydi (faqat yoziladi). */
  location: AttendanceLocation | null;
  /**
   * Bayram va maxsus dam olish kunlari — butun korxonaga. Bu kuni hech kim
   * «kelmadi» deb sanalmaydi; kelgan odam esa kechikkan hisoblanmaydi
   * (dam olish kunida ishlagandek). Haftalik jadval bayramni bilmasdi va
   * birinchi bayramdayoq butun jamoa «kelmagan» bo'lib chiqardi.
   */
  holidays: AttendanceHoliday[];
  /**
   * «Faqat ishlagan kuni» maoshli xodimga davomat bilan KELGAN kun ish
   * kuni sanalsinmi. Default `false`.
   * - Sex va maydon xodimi: davomat faqat QO'SHADI (ish yozuvi kuni
   *   avvalgidek sanaladi).
   * - OFIS xodimi (`ATTENDANCE_PAID_OFFICE_ROLES`): davomat YAGONA manba —
   *   tizimdagi amal kun bermaydi (`attendancePaysOfficeFrom`).
   */
  paysWorkDay: boolean;
  /**
   * Telefondagi joy sex doirasiga MOS KELMASA nima bo'ladi:
   * - `strict` (default) — belgilash RAD ETILADI: joy yo'q, noaniq yoki
   *   sexdan tashqarida bo'lsa yozuv yozilmaydi;
   * - `review` — yozuv «rahbar ko'rib chiqadi» belgisi bilan saqlanadi
   *   (GPS yomon ishlaydigan bino uchun).
   * Faqat sex joyi belgilangan bo'lsa va faqat telefonda ishlaydi.
   */
  locationMode: 'strict' | 'review';
  /**
   * Joyi TEKSHIRILMAYDIGAN lavozimlar (joy baribir yoziladi). Default
   * bo'sh — hammada tekshiriladi (`ATTENDANCE_LOCATION_ROLES` dan tanlanadi).
   */
  locationFreeRoles: string[];
  /**
   * Qurilmada kelish yoki ketishdan shuncha daqiqa ichida yuz yana tanilsa
   * HECH NARSA yozilmaydi («allaqachon belgilangan»). Kameraga yana qaragan
   * xodim darrov «ketdi» bo'lib qolmasin (`kioskStep`).
   */
  repeatMinutes: number;
  /**
   * «Ishga kelganingizni belgilang» kartasi ish boshlanishidan shuncha
   * daqiqa OLDIN chiqa boshlaydi (ish tugaguncha turadi). Sex ertaroq
   * ochiladigan korxonada odam kelganda karta hali ko'rinmasdi.
   */
  reminderLeadMinutes: number;
  /**
   * Kelgani belgilanmagan xodim ISH BOSHLAY OLMAYDI (yuvish, qadoqlash,
   * buyurtmani olish, joyida ish). Default `false` — davomat ishni
   * to'smaydi; korxona o'zi yoqadi. Hukm: `checkInGate`.
   */
  requireCheckIn: boolean;
  /**
   * To'siq qaysi lavozimlarga (`ATTENDANCE_GATE_ROLES` dan). Default —
   * sexdagilar (yuvuvchi, qadoqlovchi): haydovchi va joyida yuvuvchi kun
   * bo'yi yo'lda, ularni to'sish birinchi bo'lib ishni to'xtatardi.
   */
  checkInRoles: string[];
}

export interface AttendanceHoliday {
  /** `YYYY-MM-DD`. */
  date: string;
  name: string;
}

/** Ro'yxat cheksiz o'smasin — bir necha yillik bayram sig'adi. */
export const ATTENDANCE_HOLIDAYS_MAX = 120;

export const ATTENDANCE_DEFAULTS: AttendanceRules = {
  methods: { phone: true, kiosk: true },
  workStart: 9 * 60,
  workEnd: 18 * 60,
  graceMinutes: 10,
  workDays: [1, 2, 3, 4, 5, 6],
  location: null,
  holidays: [],
  paysWorkDay: false,
  repeatMinutes: 30,
  reminderLeadMinutes: 60,
  locationMode: 'strict',
  locationFreeRoles: [],
  requireCheckIn: false,
  checkInRoles: [UserRole.WASHER, UserRole.PACKAGER],
};

/**
 * O'zbekistonning SANASI QAT'IY bayramlari — «qo'shish» tugmasi uchun
 * namuna, avtomatik qo'llanmaydi (korxona o'zi tanlaydi). Ramazon va
 * Qurbon hayiti har yili ko'chadi — ular qo'lda kiritiladi.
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

/**
 * Belgilash surati shuncha kun saqlanadi, keyin o'chiriladi. Rad etilgan
 * kirish kadrlari bilan bir xil muddat (`FACE_ATTEMPT_RETENTION_DAYS`):
 * xodimga bitta raqam aytiladi va biometrik rasm abadiy yotmaydi.
 */
export const ATTENDANCE_PHOTO_RETENTION_DAYS = 90;
/** Korxona sozlashi mumkin bo'lgan oraliq (kun). Cheksiz YO'Q — yuz surati. */
export const ATTENDANCE_PHOTO_RETENTION_LIMITS = { min: 7, max: 365 } as const;

/** Korxona qiymati — oraliqqa qisilgan; yo'q yoki buzuq bo'lsa standart. */
export function photoRetentionDays(value: unknown): number {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n) || n <= 0) return ATTENDANCE_PHOTO_RETENTION_DAYS;
  const { min, max } = ATTENDANCE_PHOTO_RETENTION_LIMITS;
  return Math.min(max, Math.max(min, n));
}

export const ATTENDANCE_RADIUS_LIMITS = { min: 30, max: 2000, default: 150 };
export const ATTENDANCE_GRACE_MAX = 120;
export const ATTENDANCE_REPEAT_LIMITS = { min: 1, max: 240 };
/** Eslatma oldindan: 0 — aynan ish boshlanishida, ko'pi bilan 4 soat. */
export const ATTENDANCE_REMINDER_LEAD_LIMITS = { min: 0, max: 240 };

/**
 * Xodimning shaxsiy jadvali — korxona jadvalini ALMASHTIRADI (faqat
 * berilgan maydonlar). `exempt` — davomat umuman so'ralmaydi.
 */
/** Xodimning SHAXSIY joy qoidasi; yo'q bo'lsa — lavozimi bo'yicha. */
export type AttendanceLocationOverride = 'checked' | 'free';

export interface AttendanceUserSchedule {
  exempt?: boolean;
  /**
   * Joy tekshiruvi shu xodimga alohida: lavozim sozlamasidan USTUN.
   * Bitta lavozim ichida ham ish turlicha — ba'zi haydovchi sexdan
   * chiqadi, ba'zisi uyidan yo'lga tushadi.
   */
  location?: AttendanceLocationOverride;
  workStart?: number;
  workEnd?: number;
  workDays?: number[];
}

export interface ResolvedSchedule {
  /** Bayram sanalari (`YYYY-MM-DD`) — ish kuni emas. */
  holidays?: readonly string[];
  /** Sana → bayram nomi (ekranda ko'rsatish uchun). */
  holidayNames?: Readonly<Record<string, string>>;
  workStart: number;
  workEnd: number;
  graceMinutes: number;
  workDays: number[];
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function num(v: unknown): number | null {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
}

function minuteOfDay(v: unknown): number | null {
  const n = num(v);
  if (n === null) return null;
  const r = Math.round(n);
  return r >= 0 && r < MINUTES_IN_DAY ? r : null;
}

function weekDays(v: unknown): number[] | null {
  if (!Array.isArray(v)) return null;
  const days = [...new Set(v.map(num))]
    .filter(
      (d): d is number => d !== null && Number.isInteger(d) && d >= 1 && d <= 7,
    )
    .sort((a, b) => a - b);
  return days.length > 0 ? days : null;
}

function sanitizeLocation(v: unknown): AttendanceLocation | null {
  if (!isRecord(v)) return null;
  const lat = num(v.lat);
  const lng = num(v.lng);
  if (lat === null || lng === null) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  // (0, 0) — okean; brauzer joy bermaganda shunday «nuqta» kelib qoladi.
  if (lat === 0 && lng === 0) return null;
  const radius = num(v.radius) ?? ATTENDANCE_RADIUS_LIMITS.default;
  return {
    lat,
    lng,
    radius: Math.min(
      ATTENDANCE_RADIUS_LIMITS.max,
      Math.max(ATTENDANCE_RADIUS_LIMITS.min, Math.round(radius)),
    ),
  };
}

/**
 * Korxona (sex) nuqtasini almashtiradi — «Mijozlar uchun aloqa» kartasidan.
 * Joy BITTA manbada qoladi (`attendance_rules.location`): mijoz botidagi
 * «Aloqa» xaritasi, mijozlar xaritasi va davomat doirasi shuni o'qiydi.
 * Davomat doirasining radiusi va boshqa qoidalar TEGILMAYDI; qolgan
 * kalitlar xom holda qoladi — «kalit yo'q = default» buzilmasin.
 * `null` yoki yaroqsiz nuqta — joy olib tashlanadi.
 */
export function withWorkshopLocation(
  stored: unknown,
  point: unknown,
): Record<string, unknown> {
  const s = isRecord(stored) ? { ...stored } : {};
  const previous = sanitizeLocation(s.location);
  const next = isRecord(point)
    ? sanitizeLocation({ ...point, radius: previous?.radius })
    : null;
  s.location = next;
  return s;
}

/** Saqlangan (yoki mijozdan kelgan) obyektni to'liq, yaroqli qoidaga keltiradi. */
export function resolveAttendanceRules(stored: unknown): AttendanceRules {
  const s = isRecord(stored) ? stored : {};
  const methods = isRecord(s.methods) ? s.methods : {};
  const phone = methods.phone !== false;
  const kiosk = methods.kiosk !== false;
  const grace = num(s.graceMinutes);
  const repeat = num(s.repeatMinutes);
  const lead = num(s.reminderLeadMinutes);
  return {
    // Ikkalasi ham o'chiq bo'lsa hech kim belgilay olmasdi — telefon qoladi.
    methods: { phone: phone || !kiosk, kiosk },
    workStart: minuteOfDay(s.workStart) ?? ATTENDANCE_DEFAULTS.workStart,
    workEnd: minuteOfDay(s.workEnd) ?? ATTENDANCE_DEFAULTS.workEnd,
    graceMinutes:
      grace === null
        ? ATTENDANCE_DEFAULTS.graceMinutes
        : Math.min(ATTENDANCE_GRACE_MAX, Math.max(0, Math.round(grace))),
    workDays: weekDays(s.workDays) ?? ATTENDANCE_DEFAULTS.workDays,
    location: sanitizeLocation(s.location),
    holidays: sanitizeHolidays(s.holidays),
    paysWorkDay: s.paysWorkDay === true,
    locationMode: s.locationMode === 'review' ? 'review' : 'strict',
    locationFreeRoles: Array.isArray(s.locationFreeRoles)
      ? ATTENDANCE_LOCATION_ROLES.filter((role) =>
          (s.locationFreeRoles as unknown[]).includes(role),
        )
      : [],
    repeatMinutes:
      repeat === null
        ? ATTENDANCE_DEFAULTS.repeatMinutes
        : Math.min(
            ATTENDANCE_REPEAT_LIMITS.max,
            Math.max(ATTENDANCE_REPEAT_LIMITS.min, Math.round(repeat)),
          ),
    requireCheckIn: s.requireCheckIn === true,
    checkInRoles: Array.isArray(s.checkInRoles)
      ? ATTENDANCE_GATE_ROLES.filter((role) =>
          (s.checkInRoles as unknown[]).includes(role),
        )
      : [...ATTENDANCE_DEFAULTS.checkInRoles],
    reminderLeadMinutes:
      lead === null
        ? ATTENDANCE_DEFAULTS.reminderLeadMinutes
        : Math.min(
            ATTENDANCE_REMINDER_LEAD_LIMITS.max,
            Math.max(ATTENDANCE_REMINDER_LEAD_LIMITS.min, Math.round(lead)),
          ),
  };
}

function sanitizeHolidays(v: unknown): AttendanceHoliday[] {
  if (!Array.isArray(v)) return [];
  const byDate = new Map<string, AttendanceHoliday>();
  for (const item of v) {
    if (!isRecord(item)) continue;
    const date = typeof item.date === 'string' ? item.date.trim() : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    // `2026-02-30` kabi mavjud bo'lmagan sana tashlanadi.
    const d = new Date(`${date}T00:00:00Z`);
    if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== date)
      continue;
    const name =
      typeof item.name === 'string' ? item.name.trim().slice(0, 60) : '';
    byDate.set(date, { date, name });
  }
  return [...byDate.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-ATTENDANCE_HOLIDAYS_MAX);
}

/** Shu kun bayrammi — nomi bilan (nomsiz bo'lsa bo'sh satr). */
export function holidayOn(
  rules: Pick<AttendanceRules, 'holidays'>,
  workDate: string,
): AttendanceHoliday | null {
  return rules.holidays.find((h) => h.date === workDate) ?? null;
}

/** Xodim jadvalini tozalaydi; hech narsa qolmasa `null` (= korxona jadvali). */
export function sanitizeUserSchedule(
  input: unknown,
): AttendanceUserSchedule | null {
  if (!isRecord(input)) return null;
  const out: AttendanceUserSchedule = {};
  if (input.exempt === true) out.exempt = true;
  const start = minuteOfDay(input.workStart);
  const end = minuteOfDay(input.workEnd);
  if (start !== null) out.workStart = start;
  if (end !== null) out.workEnd = end;
  const days = weekDays(input.workDays);
  if (days) out.workDays = days;
  if (input.location === 'checked' || input.location === 'free') {
    out.location = input.location;
  }
  return Object.keys(out).length > 0 ? out : null;
}

/** Xodimda O'Z ish vaqti/kunlari bormi (faqat joy qoidasi — jadval emas). */
export function hasOwnHours(schedule?: AttendanceUserSchedule | null): boolean {
  return (
    schedule?.workStart !== undefined ||
    schedule?.workEnd !== undefined ||
    schedule?.workDays !== undefined
  );
}

export function resolveSchedule(
  rules: AttendanceRules,
  user?: AttendanceUserSchedule | null,
): ResolvedSchedule {
  return {
    workStart: user?.workStart ?? rules.workStart,
    workEnd: user?.workEnd ?? rules.workEnd,
    graceMinutes: rules.graceMinutes,
    workDays: user?.workDays ?? rules.workDays,
    holidays: rules.holidays.map((h) => h.date),
    holidayNames: Object.fromEntries(
      rules.holidays.map((h) => [h.date, h.name]),
    ),
  };
}

/**
 * Rahbar davomat belgilamaydi: u hisobot OLADIGAN odam, beradigan emas
 * (kassani kunlik yopmasligi bilan bir xil sabab).
 */
export function isAttendanceTracked(
  role: UserRole | string,
  schedule?: AttendanceUserSchedule | null,
): boolean {
  if (role === UserRole.COMPANY_ADMIN || role === UserRole.SUPER_ADMIN) {
    return false;
  }
  return schedule?.exempt !== true;
}

/**
 * Joy tekshiruvidan ozod qilish MUMKIN bo'lgan lavozimlar (rahbardan
 * davomat so'ralmaydi). Qaysi biri ozod ekanini KORXONA tanlaydi —
 * `rules.locationFreeRoles`, default BO'SH: hamma lavozimda tekshiriladi.
 *
 * Ilgari haydovchi va joyida yuvuvchi kodda qotirib ozod qilingan edi;
 * foydalanuvchi «kodda hal qilma — ularda ham tekshirsin, kerak bo'lmasa
 * sozlamadan o'chirilsin» degan: korxonaning haydovchisi kunni sexdan
 * boshlashi mumkin, buni tizim bilmaydi.
 */
export const ATTENDANCE_LOCATION_ROLES: readonly string[] = [
  UserRole.MANAGER,
  UserRole.OPERATOR,
  UserRole.CASHIER,
  UserRole.WASHER,
  UserRole.PACKAGER,
  UserRole.DRIVER,
  UserRole.ON_SITE_WASHER,
];

/**
 * «Kelmasdan ish boshlab bo'lmaydi» to'sig'i qo'llanishi MUMKIN bo'lgan
 * lavozimlar — JISMONIY ish qiladiganlar. Operator, kassir va menejer
 * ro'yxatda YO'Q va bu ataylab: ular ish boshlash tugmasini bosmaydi, ular
 * qiladigan amal (buyurtma ochish, to'lov) esa mijoz oldida turganda
 * to'xtab qolmasligi kerak.
 */
export const ATTENDANCE_GATE_ROLES: readonly string[] = [
  UserRole.WASHER,
  UserRole.PACKAGER,
  UserRole.DRIVER,
  UserRole.ON_SITE_WASHER,
];

export type CheckInGateBlock = 'not_checked_in' | 'checked_out';

/**
 * Xodim ish BOSHLAY oladimi (`null`) yoki nega yo'q.
 *
 * To'siq faqat odam uni O'ZI yecha oladigan holatda qo'yiladi — aks holda
 * ish butunlay to'xtardi:
 * - yuzi kiritilmagan yoki yuz modeli serverda yo'q — belgilay olmaydi,
 *   to'silmaydi (ro'yxatdagi «yuzi kiritilmagan» ogohlantirishi bor);
 * - dam olish / bayram kuni va sanoq boshlanmagan kun — to'silmaydi;
 * - shaxsan ozod qilingan xodim (`exempt`) — davomat so'ralmaydi.
 * Belgilay olmagan odam uchun chiqish yo'li — rahbar kelgan vaqtini qo'lda
 * kiritadi (iz qoladi); alohida «ruxsat» mexanizmi yo'q.
 *
 * Faqat ish BOSHLASH: tugatish (yuvib bo'ldim, qadoqladim, topshirdim)
 * hech qachon to'silmaydi — boshlangan buyum oqimda qotib qolardi.
 */
export function checkInGate(input: {
  enabled: boolean;
  rules: Pick<AttendanceRules, 'requireCheckIn' | 'checkInRoles'>;
  role: UserRole | string;
  schedule?: AttendanceUserSchedule | null;
  /** Bugun sanaladigan ish kunimi (jadval, bayram, sanoq boshi). */
  countedWorkDay: boolean;
  canCheckIn: boolean;
  /** Ochiq kelish bor (ketish belgilanmagan). */
  open: boolean;
  /** Bugun kelib, ketishini belgilagan. */
  checkedOutToday: boolean;
}): CheckInGateBlock | null {
  if (!input.enabled || !input.rules.requireCheckIn) return null;
  if (!input.rules.checkInRoles.includes(input.role)) return null;
  if (!isAttendanceTracked(input.role, input.schedule)) return null;
  if (!input.countedWorkDay || !input.canCheckIn) return null;
  if (input.open) return null;
  return input.checkedOutToday ? 'checked_out' : 'not_checked_in';
}

/** To'siq matni — mobil ham, web ham server xabarini ko'rsatadi. */
export function checkInGateMessage(block: CheckInGateBlock): string {
  return block === 'checked_out'
    ? 'Ishdan ketganingiz belgilangan. Ishni davom ettirish uchun qayta «Ishga keldim» deb belgilang.'
    : 'Avval ishga kelganingizni belgilang — «Davomat» sahifasida yoki eshik oldidagi qurilmada. Belgilay olmasangiz, rahbarga ayting: u kelgan vaqtingizni kiritadi.';
}

/** Server javobidagi kod — mijoz belgilash oynasini ochadi. */
export const CHECK_IN_REQUIRED_CODE = 'ATTENDANCE_CHECK_IN_REQUIRED';

/** Joy sex doirasi bilan solishtiriladimi (ozod lavozimda faqat yoziladi). */
export function isLocationBound(
  role: UserRole | string,
  freeRoles: readonly string[] = [],
  /** Xodimning shaxsiy qoidasi — lavozimnikidan ustun. */
  override?: AttendanceLocationOverride | null,
): boolean {
  if (override === 'checked') return true;
  if (override === 'free') return false;
  return !freeRoles.includes(role);
}

// ── Vaqt (Toshkent biznes kuni) ─────────────────────────────────────────

function shifted(at: Date): Date {
  return new Date(at.getTime() + BUSINESS_UTC_OFFSET_MINUTES * 60_000);
}

/** Biznes kuni — `YYYY-MM-DD`. */
export function workDateOf(at: Date): string {
  return shifted(at).toISOString().slice(0, 10);
}

/** Kun boshidan daqiqa (Toshkent vaqti). */
export function minuteOfDayOf(at: Date): number {
  const d = shifted(at);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}

/** Soat:daqiqa (Toshkent) — «09:23». */
export function clockOf(at: Date): string {
  const m = minuteOfDayOf(at);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** 1 = dushanba … 7 = yakshanba. */
export function isoWeekdayOf(workDate: string): number {
  const day = new Date(`${workDate}T00:00:00Z`).getUTCDay();
  return day === 0 ? 7 : day;
}

/** Biznes kunining berilgan daqiqasi — haqiqiy vaqt. */
export function atMinuteOf(workDate: string, minute: number): Date {
  return new Date(
    new Date(`${workDate}T00:00:00Z`).getTime() +
      (minute - BUSINESS_UTC_OFFSET_MINUTES) * 60_000,
  );
}

export function addDays(workDate: string, days: number): string {
  const d = new Date(`${workDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function isWorkDay(
  schedule: ResolvedSchedule,
  workDate: string,
): boolean {
  if (schedule.holidays?.includes(workDate)) return false;
  return schedule.workDays.includes(isoWeekdayOf(workDate));
}

/** Tungi smena — ish ertasi kuni tugaydi. */
export function isOvernight(
  schedule: Pick<ResolvedSchedule, 'workStart' | 'workEnd'>,
): boolean {
  return schedule.workEnd <= schedule.workStart;
}

/**
 * Tizimdagi amal qaysi ish kuniga tegishli: tungi smenada kun chegarasi
 * yarim tunda emas, ikki smena O'RTASIDA (22:00–06:00 da — 14:00).
 */
export function activityDayShift(
  schedule: Pick<ResolvedSchedule, 'workStart' | 'workEnd'>,
): number {
  return isOvernight(schedule)
    ? Math.floor((schedule.workStart + schedule.workEnd) / 2)
    : 0;
}

/** Tungi smena: tugash vaqti boshlanishdan oldin bo'lsa — ertasi kuni. */
export function scheduledEndAt(
  workDate: string,
  workStart: number,
  workEnd: number,
): Date {
  return atMinuteOf(
    workEnd > workStart ? workDate : addDays(workDate, 1),
    workEnd,
  );
}

/**
 * Necha daqiqa kechikdi. Ruxsat ichida — 0; undan o'tsa ish BOSHIDAN
 * sanaladi (10 daqiqa ruxsat bilan 09:23 da kelgan odam 13 emas, 23 daqiqa
 * kechikkan).
 */
export function lateMinutesFor(
  schedule: ResolvedSchedule,
  workDate: string,
  checkInAt: Date,
): number {
  if (!isWorkDay(schedule, workDate)) return 0;
  const diff = Math.floor(
    (checkInAt.getTime() - atMinuteOf(workDate, schedule.workStart).getTime()) /
      60_000,
  );
  return diff > schedule.graceMinutes ? diff : 0;
}

/**
 * Necha daqiqa ERTA ketdi. Kechikish bilan bir xil qoida: ruxsat ichida
 * (masalan 10 daqiqa oldin) — erta emas; undan ko'p bo'lsa ish OXIRIGACHA
 * qolgan vaqt to'liq sanaladi.
 */
export function earlyLeaveMinutesFor(
  workDate: string,
  workStart: number,
  workEnd: number,
  checkOutAt: Date,
  graceMinutes = 0,
): number {
  const diff = Math.floor(
    (scheduledEndAt(workDate, workStart, workEnd).getTime() -
      checkOutAt.getTime()) /
      60_000,
  );
  return diff > graceMinutes ? diff : 0;
}

// ── Joy ─────────────────────────────────────────────────────────────────

export interface GeoFix {
  lat: number;
  lng: number;
  /** Qurilma bergan aniqlik (metr). */
  accuracy: number | null;
}

/** Ikki nuqta orasidagi masofa (metr). */
export function distanceMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const R = 6_371_000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.min(1, Math.sqrt(h))));
}

export function sanitizeGeoFix(input: {
  lat?: unknown;
  lng?: unknown;
  accuracy?: unknown;
}): GeoFix | null {
  const lat = num(input.lat);
  const lng = num(input.lng);
  if (lat === null || lng === null) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  if (lat === 0 && lng === 0) return null;
  const accuracy = num(input.accuracy);
  return {
    lat,
    lng,
    accuracy: accuracy !== null && accuracy >= 0 ? Math.round(accuracy) : null,
  };
}

/**
 * Shundan yomon aniqlikda «doiraga tegadi» degan xulosa ishonchsiz:
 * kompyuter brauzeri joyni IP bo'yicha kilometr xato bilan beradi va
 * aniqlikni hisobga olsak har qanday nuqta «sexda» bo'lib chiqardi.
 */
export const ATTENDANCE_MAX_ACCURACY_M = 200;
/**
 * Telefon aytgan xatolikning xodim foydasiga hisoblanadigan ENG KO'P qismi.
 * Ilgari butun xatolik hisobga olinardi: «±180 m» degan telefon bilan
 * sexdan 250 m uzoqdagi odam ham «joyida» bo'lib o'tardi (foydalanuvchi
 * sinovda topgan).
 */
export const ATTENDANCE_ACCURACY_CREDIT_M = 50;

export type AttendanceReviewReason =
  'no_location' | 'outside_zone' | 'low_accuracy';

/**
 * Joy hukmi. Bo'sh ro'yxat — joy joyida.
 *
 * Tartib: joy yo'q → noaniq → uzoq. Noaniq nuqta (Wi-Fi/antenna bo'yicha,
 * yuzlab metr xato) masofasidan QAT'I NAZAR ishonchsiz: u tasodifan doira
 * ichiga ham tushib qolishi mumkin. Sabab bo'lsa nima qilinishi —
 * `rules.locationMode`: rad etish (`strict`) yoki rahbar ko'rib chiqishi.
 */
export function judgeLocation(input: {
  location: AttendanceLocation | null;
  role: UserRole | string;
  geo: GeoFix | null;
  /** Korxona ozod qilgan lavozimlar (`rules.locationFreeRoles`). */
  freeRoles?: readonly string[];
  /** Xodimning shaxsiy joy qoidasi (`attendance_schedule.location`). */
  override?: AttendanceLocationOverride | null;
}): { reasons: AttendanceReviewReason[]; distance: number | null } {
  const { location, role, geo } = input;
  const distance = location && geo ? distanceMeters(location, geo) : null;
  if (
    !location ||
    !isLocationBound(role, input.freeRoles, input.override)
  ) {
    return { reasons: [], distance };
  }
  if (!geo || distance === null) return { reasons: ['no_location'], distance };

  const accuracy = geo.accuracy ?? 0;
  if (accuracy > ATTENDANCE_MAX_ACCURACY_M) {
    return { reasons: ['low_accuracy'], distance };
  }
  if (isInsideWorkshop(location, geo)) return { reasons: [], distance };
  return { reasons: ['outside_zone'], distance };
}

/**
 * Nuqta sex doirasi ichidami (telefon xatoligining 50 m gacha qismi xodim
 * foydasiga). Hukmdan MUSTAQIL: joyi tekshirilmaydigan lavozimda ham
 * hisoblanadi — rahbar «qayerdan belgiladi?» ni ko'rishi uchun.
 */
export function isInsideWorkshop(
  location: AttendanceLocation,
  geo: GeoFix,
): boolean {
  const credit = Math.min(geo.accuracy ?? 0, ATTENDANCE_ACCURACY_CREDIT_M);
  return distanceMeters(location, geo) - credit <= location.radius;
}

/** «350 m» / «2,4 km» — rad etish xabari uchun. */
function distanceLabel(meters: number): string {
  return meters < 1000
    ? `${Math.round(meters)} m`
    : `${(meters / 1000).toFixed(1).replace('.', ',')} km`;
}

/**
 * Qat'iy rejimda joy mos kelmasa xodimga aytiladigan xabar (o'zbekcha —
 * server xatosi). `null` — rad etilmaydi. Xabar NIMA qilishni ham aytadi.
 */
export function locationRejection(input: {
  mode: AttendanceRules['locationMode'];
  reasons: readonly AttendanceReviewReason[];
  distance: number | null;
  accuracy: number | null;
}): string | null {
  if (input.mode !== 'strict') return null;
  const reason = input.reasons[0];
  if (!reason) return null;
  if (reason === 'no_location') {
    return 'Joylashuv aniqlanmadi. Telefonda joylashuvni (GPS) yoqing, brauzerga ruxsat bering va qaytadan urining.';
  }
  if (reason === 'low_accuracy') {
    return `Joylashuv aniq emas (±${Math.round(input.accuracy ?? 0)} m). GPSni yoqing, ochiq joyga chiqing va qaytadan urining.`;
  }
  return `Siz tsex hududida emassiz — ${distanceLabel(input.distance ?? 0)} uzoqdasiz. Davomat faqat tsexda belgilanadi.`;
}

// ── Kun holati ──────────────────────────────────────────────────────────

/**
 * - `present` — ishda; `left` — kelib, ketgan;
 * - `not_yet` — hali kelmagan, lekin kechikmagan (yoki kelajak kun);
 * - `absent` — kelmagan; `excused` — sababli (kasal, ruxsat bilan);
 * - `day_off` — dam olish kuni;
 * - `none` — bu kun sanalmaydi (xodim hali ishga kirmagan yoki davomat
 *   yoqilmagan edi).
 */
export type AttendanceDayState =
  'present' | 'left' | 'not_yet' | 'absent' | 'excused' | 'day_off' | 'none';

export interface AttendanceDayInput {
  workDate: string;
  /** Hozirgi vaqt — bugungi kunni «hali kelmagan» / «kelmagan» ga ajratadi. */
  now: Date;
  schedule: ResolvedSchedule;
  /** Shu kundan oldin xodim sanalmaydi (ishga kirgan / davomat yoqilgan kun). */
  trackedFrom: string | null;
  record: {
    checkInAt: Date | null;
    checkOutAt: Date | null;
    lateMinutes: number;
    earlyLeaveMinutes?: number;
    reviewStatus: AttendanceReviewStatus;
    absenceKind: AttendanceAbsenceKind | null;
    /** Muzlatilgan jadval — tundagi ish hali davom etyaptimi. */
    scheduledStart?: number | null;
    scheduledEnd?: number | null;
  } | null;
  /** Bu kun sanalmaydi: davomat o'chiq edi yoki xodim ishlamagan/ozod edi. */
  off?: boolean;
  /** Oldindan yozilgan ta'til (`attendance-leave.ts`). */
  onLeave?: boolean;
}

export interface AttendanceDayVerdict {
  state: AttendanceDayState;
  late: boolean;
  /** Ish vaqti tugashidan oldin ketgan. */
  earlyLeave: boolean;
  /** Joyi shubhali — rahbar qarorini kutmoqda. */
  review: boolean;
  /** Ish tugagan, kelgan, lekin ketishi belgilanmagan (tundagi smena davom etsa — yo'q). */
  missingCheckout: boolean;
}

/**
 * Bir xodimning bir kuni. Rad etilgan yozuv «kelmagan» sanaladi — rahbar
 * «bu belgilash sexdan qilinmagan» degan.
 */
export function resolveDayState(
  input: AttendanceDayInput,
): AttendanceDayVerdict {
  const { workDate, now, schedule, trackedFrom, record } = input;
  const today = workDateOf(now);
  const base = {
    late: false,
    earlyLeave: false,
    review: false,
    missingCheckout: false,
  };

  const counted = record && record.reviewStatus !== 'rejected' ? record : null;
  if (counted?.checkInAt) {
    return {
      state: counted.checkOutAt ? 'left' : 'present',
      late: counted.lateMinutes > 0,
      earlyLeave:
        Boolean(counted.checkOutAt) && (counted.earlyLeaveMinutes ?? 0) > 0,
      review: counted.reviewStatus === 'pending',
      missingCheckout:
        !counted.checkOutAt &&
        workDate < today &&
        !isOpenCheckIn(
          {
            workDate,
            scheduledStart: counted.scheduledStart ?? null,
            scheduledEnd: counted.scheduledEnd ?? null,
          },
          now,
        ),
    };
  }

  // Ta'til «sababsiz»dan ustun: rahbar uni o'sha kunni ham qo'shib yozgan.
  // Dam olish kuni dam olish kuni bo'lib qoladi — uni hech kim kutmagan.
  if (input.onLeave && !input.off && isWorkDay(schedule, workDate)) {
    return { ...base, state: 'excused' };
  }
  if (record?.absenceKind === 'sick' || record?.absenceKind === 'leave') {
    return { ...base, state: 'excused' };
  }
  if (record?.absenceKind === 'unexcused') return { ...base, state: 'absent' };

  if (input.off || (trackedFrom && workDate < trackedFrom))
    return { ...base, state: 'none' };
  if (!isWorkDay(schedule, workDate)) return { ...base, state: 'day_off' };
  const deadline = atMinuteOf(
    workDate,
    schedule.workStart + schedule.graceMinutes,
  );
  return {
    ...base,
    state: now.getTime() <= deadline.getTime() ? 'not_yet' : 'absent',
  };
}

/** Ish tugaganidan shuncha daqiqa keyin ketishni eslatadi. */
export const CHECKOUT_REMINDER_DELAY_MINUTES = 30;

/**
 * «Ketganingizni belgilang» — xodimning O'ZIGA, kuniga bir marta.
 *
 * Qachon: BUGUN kelgani belgilangan, ketishi hali belgilanmagan va ish
 * tugaganidan `CHECKOUT_REMINDER_DELAY_MINUTES` o'tgan. Yarim soat — odam
 * kiyinib chiqib ketishiga yetadigan vaqt: ish tugashi bilan yuborilsa,
 * hali sexda turgan odamga keraksiz jiringlardi.
 *
 * Tungi smenada (tugash boshlanishdan oldin) yuborilmaydi — u ertasi kuni
 * tugaydi va bugungi «ish tugadi» degan payt yo'q. Ish tugashi —
 * xodimning amaldagi jadvali (shaxsiy jadval bo'lsa — o'shanisi).
 */
export function checkoutReminderDue(input: {
  nowMinute: number;
  workStart: number;
  workEnd: number;
  checkedIn: boolean;
  checkedOut: boolean;
}): boolean {
  if (!input.checkedIn || input.checkedOut) return false;
  if (input.workEnd <= input.workStart) return false;
  return input.nowMinute >= input.workEnd + CHECKOUT_REMINDER_DELAY_MINUTES;
}

/**
 * «Belgilamasdan ishlagan»: o'sha kuni tizimda ISH bajargan (buyurtma
 * jurnalida uning nomidan amal bor), lekin kelgani belgilanmagan.
 *
 * Davomat ishni TO'SMAYDI, shuning uchun belgilamaslik oqibatsiz qolardi
 * va rahbar uni sezmasdi; «kelmadi» deb turgan qator esa yolg'on edi —
 * odam aslida ishlagan. Bu hukm emas, FAKT: rahbar kelgan vaqtini kiritadi.
 */
export function isWorkedUnmarked(
  state: AttendanceDayVerdict['state'],
  hasActivity: boolean,
): boolean {
  return hasActivity && (state === 'absent' || state === 'not_yet');
}

/**
 * Davomat yoqilgandan keyin sanoq qaysi kundan boshlanadi.
 *
 * Ish boshlanib bo'lgach yoqilgan bo'lsa O'SHA kun sanalmaydi: xodimlar
 * allaqachon ishda, lekin belgilash imkoni endi paydo bo'ldi — aks holda
 * yoqilgan zahoti butun jamoa «kelmagan» bo'lib chiqardi.
 */
export function trackingStartDate(
  enabledAt: Date,
  rules: Pick<AttendanceRules, 'workStart' | 'graceMinutes'>,
): string {
  const day = workDateOf(enabledAt);
  return minuteOfDayOf(enabledAt) > rules.workStart + rules.graceMinutes
    ? addDays(day, 1)
    : day;
}

/** Tungi smenada ish tugaganidan keyin ham ketishni shuncha vaqt belgilash mumkin. */
export const OVERNIGHT_CHECKOUT_GRACE_MS = 6 * 60 * 60_000;

/** Kunduzgi ish yarim tundan o'tsa, ketish ko'pi bilan shu paytgacha (06:00). */
export const LATE_NIGHT_END_MINUTE = 6 * 60;
/** Ish boshlanishiga shuncha qolganda belgilash — YANGI kunning kelishi. */
export const NEXT_SHIFT_LEAD_MINUTES = 4 * 60;

/**
 * Ketishi belgilanmagan kelish HALI OCHIQmi — ya'ni keyingi belgilash
 * «ketish» bo'ladimi.
 *
 * Bugungi kelish ochiq. Kechagisi:
 * - tungi smenada (tugash boshlanishdan oldin) — ish tugaganidan keyin bir
 *   necha soatgacha;
 * - kunduzgi ishda — faqat TUNDA: 06:00 gacha va keyingi ish boshlanishiga
 *   kamida 4 soat qolgan bo'lsa (09:00 dagi ishda — 05:00 gacha). Ishi yarim
 *   tundan o'tgan odam ilgari ketolmasdi, qurilma esa unga yangi kunning
 *   «keldi»sini yozardi.
 * «Oxirgi 20 soat» QAYTARILMAYDI: kecha 14:00 da kelib ketishni unutgan
 * xodim bugun 08:50 da kelganda tizim uni «ishdan ketyapti» deb o'ylardi.
 */
export function isOpenCheckIn(
  record: {
    workDate: string;
    scheduledStart: number | null;
    scheduledEnd: number | null;
  },
  now: Date,
): boolean {
  const today = workDateOf(now);
  if (record.workDate === today) return true;
  if (record.workDate !== addDays(today, -1)) return false;
  const { scheduledStart: start, scheduledEnd: end } = record;
  if (start === null || end === null) return false;
  if (end > start) {
    const until = Math.min(
      LATE_NIGHT_END_MINUTE,
      start - NEXT_SHIFT_LEAD_MINUTES,
    );
    return now.getTime() < atMinuteOf(today, until).getTime();
  }
  return (
    now.getTime() <=
    scheduledEndAt(record.workDate, start, end).getTime() +
      OVERNIGHT_CHECKOUT_GRACE_MS
  );
}

/**
 * Ketganiga shundan ko'p bo'lsa — qaytish emas, yangi kun: 18:00 da ketib
 * 04:30 da kelgan odam kechagi kunga 10 soatlik tanaffus bilan qo'shilardi.
 */
export const SAME_NIGHT_RETURN_MS = 8 * 60 * 60_000;

/**
 * Hozirgi KELISH qaysi ish kuniga yoziladi. Odatda — bugun; kecha bo'ladi:
 * - tungi smenaga kechikib, yarim tundan keyin kelsa (22:00 dagi ishga 00:15
 *   da) — aks holda o'sha smena «kelmadi», keyingisi esa shu yozuvga qo'shilib
 *   ketardi;
 * - kecha ketgan odam o'sha tunning o'zida qaytsa — kun davom etadi.
 * Keyingi ish boshlanishiga oz qolgan bo'lsa — har doim bugun.
 */
export function arrivalWorkDate(input: {
  schedule: Pick<ResolvedSchedule, 'workStart' | 'workEnd'>;
  now: Date;
  /** Kechagi yozuv (bo'lsa). */
  yesterday: {
    workDate: string;
    checkOutAt: Date | null;
    scheduledStart: number | null;
    scheduledEnd: number | null;
    reviewStatus: AttendanceReviewStatus;
  } | null;
}): string {
  const { schedule, now, yesterday } = input;
  const today = workDateOf(now);
  const nextShift = atMinuteOf(
    today,
    schedule.workStart - NEXT_SHIFT_LEAD_MINUTES,
  );
  if (now.getTime() >= nextShift.getTime()) return today;
  const prev = addDays(today, -1);
  if (
    isOvernight(schedule) &&
    now.getTime() <
      scheduledEndAt(prev, schedule.workStart, schedule.workEnd).getTime()
  ) {
    return prev;
  }
  return yesterday?.checkOutAt &&
    now.getTime() - yesterday.checkOutAt.getTime() <= SAME_NIGHT_RETURN_MS &&
    yesterday.reviewStatus !== 'rejected' &&
    isOpenCheckIn(yesterday, now)
    ? prev
    : today;
}

/** Kun ichidagi tanaffus: xodim ketib, keyin qaytgan (ISO vaqtlar). */
export interface AttendanceBreak {
  from: string;
  to: string;
}

/**
 * Ketgandan shuncha daqiqa ichida qayta «keldim» — xato bosilgan ketish,
 * bekor qilinadi. Undan keyin — haqiqiy qaytish, oradagi vaqt tanaffus.
 */
export const CHECKOUT_UNDO_MINUTES = 15;

export function isCheckoutMistake(checkOutAt: Date, now: Date): boolean {
  return now.getTime() - checkOutAt.getTime() <= CHECKOUT_UNDO_MINUTES * 60_000;
}

/**
 * Ishlangan daqiqalar. Ketish belgilanmagan bo'lsa — noma'lum (`null`).
 * Tanaffus ayiriladi; vaqt qo'lda tuzatilgach kun tashqarisida qolgani
 * sanalmaydi.
 */
export function workedMinutes(
  checkInAt: Date | null,
  checkOutAt: Date | null,
  breaks: readonly AttendanceBreak[] = [],
): number | null {
  if (!checkInAt || !checkOutAt) return null;
  const start = checkInAt.getTime();
  const end = checkOutAt.getTime();
  const away = breaks.reduce((sum, b) => {
    const from = Math.max(new Date(b.from).getTime(), start);
    const to = Math.min(new Date(b.to).getTime(), end);
    return sum + Math.max(0, to - from);
  }, 0);
  return Math.max(0, Math.floor((end - start - away) / 60_000));
}

export type KioskStep =
  | { action: 'in' }
  /** `earlyMinutes` > 0 — ish tugashidan oldin ketyapti (ruxsatdan tashqari). */
  | { action: 'out'; earlyMinutes: number }
  /**
   * Yaqinda belgilangan — hech narsa O'ZI yozilmaydi. Kelganidan keyin
   * (`direction: 'in'`) ketishni faqat ATAYLAB tugma bilan yozish mumkin
   * (`earlyMinutes` — o'sha tugma uchun ogohlantirish).
   */
  | { action: 'repeat'; direction: 'in'; at: Date; earlyMinutes: number }
  | { action: 'repeat'; direction: 'out'; at: Date };

/**
 * Qurilma yuzi tanilgan odam uchun NIMA qilishini aytadi — kelish, ketish
 * yoki «allaqachon belgilangan». Qaror BITTA joyda: chipta ham, tasdiqlash
 * ham shuni chaqiradi (ekran bilan server bir-biriga zid bo'lmasin).
 *
 * `open` — hali yopilmagan kelish (`isOpenCheckIn` dan o'tgan);
 * `lastCheckOutAt` — bugungi yozuvning ketish vaqti (ochiq kelish yo'q bo'lsa).
 */
export function kioskStep(input: {
  open: {
    checkInAt: Date | null;
    workDate: string;
    scheduledStart: number | null;
    scheduledEnd: number | null;
    graceMinutes: number;
  } | null;
  lastCheckOutAt: Date | null;
  now: Date;
  /** Korxona sozlamasi — `AttendanceRules.repeatMinutes`. */
  repeatMinutes: number;
}): KioskStep {
  const { open, lastCheckOutAt, now } = input;
  const repeatMs = input.repeatMinutes * 60_000;
  if (open) {
    const { scheduledStart: start, scheduledEnd: end } = open;
    const earlyMinutes =
      start !== null && end !== null
        ? earlyLeaveMinutesFor(
            open.workDate,
            start,
            end,
            now,
            open.graceMinutes,
          )
        : 0;
    if (open.checkInAt && now.getTime() - open.checkInAt.getTime() < repeatMs) {
      // Hech narsa O'ZI yozilmaydi, lekin ketish ATAYLAB bosilsa yoziladi —
      // `earlyMinutes` shu tugma uchun (`kioskStepAllows`).
      return {
        action: 'repeat',
        direction: 'in',
        at: open.checkInAt,
        earlyMinutes,
      };
    }
    return { action: 'out', earlyMinutes };
  }
  if (lastCheckOutAt && now.getTime() - lastCheckOutAt.getTime() < repeatMs) {
    return { action: 'repeat', direction: 'out', at: lastCheckOutAt };
  }
  return { action: 'in' };
}

/**
 * Qurilmada tasdiqlanadigan yo'nalish. Odatda qadamning o'zi; «qayta
 * qarash» da faqat bitta istisno — kelganidan keyin ATAYLAB bosilgan
 * «Ishdan ketyapman». Aks holda `null` (hech narsa yozilmaydi).
 */
export function kioskConfirmDirection(
  step: KioskStep,
  requested: 'in' | 'out' | undefined,
): 'in' | 'out' | null {
  if (step.action !== 'repeat') return step.action;
  return step.direction === 'in' && requested === 'out' ? 'out' : null;
}

/**
 * Ofis lavozimlari — ishi o'lchanmaydi (yuvish/yetkazish yozuvi yo'q), ya'ni
 * «ishlagan kun» ni faqat kelgani aytadi. Rahbar davomatdan ozod.
 */
export const ATTENDANCE_PAID_OFFICE_ROLES: readonly UserRole[] = [
  UserRole.OPERATOR,
  UserRole.MANAGER,
  UserRole.CASHIER,
];

/**
 * Ofis xodimining «faqat ishlagan kuni» maoshida qaysi kundan boshlab ish
 * kuni FAQAT davomatdan olinadi (`YYYY-MM-DD`, Toshkent), aks holda `null` —
 * tizimdagi amal (buyurtma jurnali, to'lov, xarajat…) ishlatiladi.
 *
 * Nega: amal kelganini isbotlamaydi — uydan bitta to'lovni tasdiqlagan
 * odam butun kunlik haq olardi, kelib tizimga tegmagan kun esa yo'qolardi.
 * Davomat ikkala xatoni ham yopadi. Belgilamasdan ishlagan kun YO'QOLMAYDI:
 * rahbar «Bugun» dagi «Belgilamasdan ishlagan» dan kelgan vaqtini kiritadi.
 *
 * Zaxira (amal) qoladi: davomat o'chiq yoki «Ish haqi» o'chirgichi o'chiq,
 * xodim davomatdan ozod, sanoq hali boshlanmagan kunlar.
 */
export function attendancePaysOfficeFrom(input: {
  enabled: boolean;
  enabledAt: Date | null;
  rules: AttendanceRules;
  role: UserRole | string;
  schedule?: AttendanceUserSchedule | null;
}): string | null {
  const { enabled, enabledAt, rules, role, schedule } = input;
  if (!enabled || !enabledAt || !rules.paysWorkDay) return null;
  if (!ATTENDANCE_PAID_OFFICE_ROLES.includes(role as UserRole)) return null;
  if (!isAttendanceTracked(role, schedule)) return null;
  return trackingStartDate(enabledAt, rules);
}
