import type { AttendanceLeaveKind } from './leave';

/**
 * Davomat — backend shartnomasi (`backend/src/modules/attendance`).
 * Hukm serverda: bu yerda faqat tiplar.
 */
export type AttendanceDirection = 'in' | 'out';
export type AttendanceSource = 'phone' | 'kiosk' | 'device' | 'manual';
export type AttendanceAbsenceKind = 'sick' | 'leave' | 'unexcused';
export type AttendanceReviewStatus = 'none' | 'pending' | 'approved' | 'rejected';

export type AttendanceDayState =
  | 'present'
  | 'left'
  | 'not_yet'
  | 'absent'
  | 'excused'
  | 'day_off'
  | 'none';

export interface AttendanceLocation {
  lat: number;
  lng: number;
  radius: number;
}

export interface AttendanceRules {
  methods: { phone: boolean; kiosk: boolean };
  /** Kun boshidan daqiqa (540 = 09:00). */
  workStart: number;
  workEnd: number;
  graceMinutes: number;
  /** 1 = dushanba … 7 = yakshanba. */
  workDays: number[];
  location: AttendanceLocation | null;
  /** Bayram va maxsus dam olish kunlari. */
  holidays: AttendanceHoliday[];
  /** «Faqat ishlagan kuni» maoshda davomat bilan kelgan kun ham ish kuni (faqat qo'shadi). */
  paysWorkDay?: boolean;
  /** Joy mos kelmasa: `strict` — rad etiladi (default), `review` — rahbar ko'rib chiqadi. */
  locationMode?: 'strict' | 'review';
  /** Joyi tekshirilmaydigan lavozimlar; bo'sh — hammada tekshiriladi. */
  locationFreeRoles?: string[];
  /** Qurilmada shu daqiqa ichida qayta qaralsa hech narsa yozilmaydi. */
  repeatMinutes?: number;
  /** Eslatma kartasi ish boshlanishidan shuncha daqiqa oldin chiqadi. */
  reminderLeadMinutes?: number;
  /** Kelgani belgilanmagan xodim ish BOSHLAY OLMAYDI (default o'chiq). */
  requireCheckIn?: boolean;
  /** To'siq qaysi lavozimlarga (yuvuvchi, qadoqlovchi, haydovchi, joyida yuvuvchi). */
  checkInRoles?: string[];
}

export interface AttendanceHoliday {
  /** `YYYY-MM-DD`. */
  date: string;
  name: string;
}

export interface AttendanceUserSchedule {
  exempt?: boolean;
  /** Shaxsiy joy qoidasi; yo'q bo'lsa — lavozimi bo'yicha. */
  location?: 'checked' | 'free';
  workStart?: number;
  workEnd?: number;
  workDays?: number[];
}

/** Belgilash joyi — nuqta, telefon xatoligi va sexga nisbatan holat. */
export interface AttendancePlace {
  lat: number;
  lng: number;
  accuracy: number | null;
  /** Sex nuqtasigacha, metr. */
  distance: number | null;
  /** Belgilash paytidagi hukm; eski yozuvlarda yo'q. */
  zone: 'in' | 'out' | null;
}

export interface AttendanceRecord {
  id: string;
  userId: string;
  workDate: string;
  checkInAt: string | null;
  checkOutAt: string | null;
  checkInSource: AttendanceSource | null;
  checkOutSource: AttendanceSource | null;
  lateMinutes: number;
  earlyLeaveMinutes: number;
  workedMinutes: number | null;
  /** Kun ichidagi tanaffuslar. */
  breaks?: { from: string; to: string }[];
  reviewStatus: AttendanceReviewStatus;
  /** `in:outside_zone`, `out:no_location` … */
  reviewReasons: string[];
  checkInDistance: number | null;
  checkOutDistance: number | null;
  /** Qayerdan belgilangani (telefonda, joy kelgan bo'lsa). */
  checkInPlace?: AttendancePlace | null;
  checkOutPlace?: AttendancePlace | null;
  absenceKind: AttendanceAbsenceKind | null;
  /** Kelmagan kunning izohi. */
  note: string | null;
  /** Qo'lda kiritilgan vaqtning O'Z sababi, kim va qachon (bo'lmasa `null`). */
  checkInEdit?: AttendanceEditInfo | null;
  checkOutEdit?: AttendanceEditInfo | null;
  /** Belgilash surati (bor va saqlanish muddati — 90 kun — o'tmagan bo'lsa). */
  checkInPhotoId?: string | null;
  checkOutPhotoId?: string | null;
  edited: boolean;
}

/** Hodisadan oldingi / keyingi holat. */
export interface AttendanceEventState {
  checkInAt: string | null;
  checkOutAt: string | null;
  absenceKind: string | null;
}

export type AttendanceEventType =
  | 'check_in'
  | 'check_out'
  | 'check_out_undone'
  | 'manual'
  | 'absence'
  | 'removed'
  | 'review_approved'
  | 'review_rejected'
  /** Shu hisobdan belgilashga urinildi, yuz mos kelmadi (belgilash rad etilgan). */
  | 'face_rejected';

/** Davomat TARIXI qatori — kim, nimani, nimadan nimaga. */
export interface AttendanceEvent {
  id: string;
  at: string;
  type: AttendanceEventType;
  actorName: string | null;
  /** Xodimning o'zi qilgan (belgilash) — yoki boshqa odam (tuzatish). */
  self: boolean;
  source: AttendanceSource | null;
  before: AttendanceEventState | null;
  after: AttendanceEventState | null;
  note: string | null;
  photoId: string | null;
}

export interface AttendanceEditInfo {
  note: string | null;
  byName: string | null;
  at: string | null;
}

export interface AttendanceDay {
  workDate: string;
  /** Bayram nomi — korxona bayrami bo'lsa (nomsiz bo'lsa bo'sh satr). */
  holiday?: string | null;
  /** Jadval bo'yicha ish kunimi (eski serverda yo'q — `undefined`). */
  workDay?: boolean;
  state: AttendanceDayState;
  late: boolean;
  /** Ish vaqti tugashidan oldin ketgan. */
  earlyLeave?: boolean;
  review: boolean;
  missingCheckout: boolean;
  /** Tizimda ishlagan, lekin kelgani belgilanmagan (eski serverda yo'q). */
  workedUnmarked?: boolean;
  /** Shu kuni tizimdagi birinchi amali (buyurtma jurnali). */
  firstActivityAt?: string | null;
  /** Shu kunni qoplagan ta'til (eski serverda yo'q). */
  leave?: AttendanceDayLeave | null;
  record: AttendanceRecord | null;
}

export interface AttendanceDayLeave {
  id: string;
  kind: AttendanceLeaveKind;
  from: string;
  to: string;
  paid: boolean | null;
  /** Ta'tildan keyingi birinchi ish kuni. */
  returnsOn: string | null;
}

export interface AttendanceLeave extends AttendanceDayLeave {
  days: number;
  note: string | null;
  /** Ish haqi yopilgan oydagi ta'til o'zgarmaydi. */
  editable: boolean;
}

export interface AttendanceLeaveList {
  sealedThrough: string | null;
  today: string;
  leaves: AttendanceLeave[];
}

export interface AttendanceLeavePreview {
  days: number;
  workDays: number;
  /** Kunlik haq qanday yoziladi: har kuni, faqat ishlagan kuni, yo'q. */
  basis: 'every' | 'worked' | 'none';
  /** Menejerga `null` — u xodimning haqini ko'rmaydi. */
  amount: number | null;
  before: { days: number; amount: number | null } | null;
  returnsOn: string | null;
}

export interface SaveLeaveInput {
  id?: string;
  userId: string;
  kind: AttendanceLeaveKind;
  from: string;
  to: string;
  paid: boolean | null;
  note: string | null;
}

export type AttendanceMe =
  | { enabled: boolean; tracked: false }
  | {
      enabled: true;
      tracked: true;
      phoneAllowed: boolean;
      kioskAllowed: boolean;
      hasFace: boolean;
      engineReady: boolean;
      next: AttendanceDirection;
      /** Joy sex doirasi bilan solishtiriladimi (haydovchida — yo'q). */
      locationChecked: boolean;
      /** Joy mos kelmasa belgilash RAD ETILADI (qat'iy rejim). */
      locationRequired?: boolean;
      /** Sex nuqtasi va doirasi — joyi tekshiriladigan xodimga. */
      workshop?: { lat: number; lng: number; radius: number } | null;
      schedule: {
        workStart: number;
        workEnd: number;
        graceMinutes: number;
        workDays: number[];
        reminderLeadMinutes?: number;
      };
      day: AttendanceDay;
    };

export interface AttendanceMarkResult {
  direction: AttendanceDirection;
  /** Xato bosilgan «ketdim» bekor qilindi — kun davom etadi. */
  resumed: boolean;
  underReview: boolean;
  reviewReasons: string[];
  record: AttendanceRecord;
}

export interface AttendanceTodaySummary {
  expected: number;
  arrived: number;
  late: number;
  earlyLeave?: number;
  absent: number;
  notYet: number;
  excused: number;
  dayOff: number;
  review: number;
  missingCheckout: number;
  withoutFace: number;
  /** Tizimda ishlagan, lekin kelgani belgilanmagan (eski serverda yo'q). */
  workedUnmarked?: number;
}

export interface AttendanceTodayRow extends AttendanceDay {
  userId: string;
  fullName: string;
  role: string;
  avatarUrl: string | null;
  hasFace: boolean;
  customSchedule: boolean;
  /** Xom shaxsiy sozlama (ish vaqti va/yoki joy qoidasi). */
  ownSchedule?: AttendanceUserSchedule | null;
  /** Bugun shu hisobdan yuz mos kelmay rad etilgan urinishlar soni. */
  rejectedAttempts?: number;
  schedule: { workStart: number; workEnd: number; workDays: number[] };
}

export interface AttendanceToday {
  enabled: boolean;
  workDate: string;
  isToday: boolean;
  /** Sanoq shu kundan boshlanadi; undan oldingi kunlar sanalmaydi. */
  trackedFrom: string | null;
  /** Davomat yoqilgan kun — undan oldinga varaqlanmaydi. */
  enabledDate: string | null;
  summary: AttendanceTodaySummary;
  rows: AttendanceTodayRow[];
}

export interface AttendanceTimesheetTotals {
  workedDays: number;
  lateCount: number;
  lateMinutes: number;
  absentDays: number;
  /** Belgilamasdan ishlagan kunlar — «kelmadi»ga kirmaydi. */
  unmarkedDays?: number;
  excusedDays: number;
  earlyLeaveCount?: number;
  earlyLeaveMinutes?: number;
  workedMinutes: number;
  missingCheckout: number;
  review: number;
}

export interface AttendanceTimesheetRow {
  userId: string;
  fullName: string;
  role: string;
  avatarUrl?: string | null;
  days: AttendanceDay[];
  totals: AttendanceTimesheetTotals;
}

export interface AttendanceTimesheet {
  enabled: boolean;
  from: string;
  to: string;
  days: string[];
  rows: AttendanceTimesheetRow[];
}

export interface AttendanceSettings {
  enabled: boolean;
  enabledAt: string | null;
  /** Yuz modeli serverda o'rnatilganmi — yo'q bo'lsa yoqib bo'lmaydi. */
  engineReady: boolean;
  /** Belgilash surati necha kun saqlanadi (korxona sozlamasi). */
  photoRetentionDays?: number;
  rules: AttendanceRules;
  staff: {
    userId: string;
    fullName: string;
    role: string;
    avatarUrl?: string | null;
    hasFace: boolean;
    /** Telefonda belgilaganda joyi tekshiriladimi (shaxsiy > lavozim). */
    locationChecked?: boolean;
    schedule: AttendanceUserSchedule | null;
  }[];
}

export interface AttendanceKiosk {
  id: string;
  name: string;
  createdAt: string;
  lastSeenAt: string | null;
  /** `false` — ulash kodi berilgan, planshet hali ulanmagan. */
  paired?: boolean;
  pairingExpiresAt?: string | null;
}

/** Yangi qurilma uchun ulash kodi — faqat yaratilgan javobda keladi. */
export interface AttendanceKioskPairing extends AttendanceKiosk {
  code: string;
}

export interface UpsertAttendanceRecordInput {
  userId: string;
  workDate: string;
  checkInMinute?: number | null;
  checkOutMinute?: number | null;
  absenceKind?: AttendanceAbsenceKind | null;
  note: string;
}

// ── Korxonadagi qurilma ─────────────────────────────────────────────────

export interface KioskInfo {
  kioskName: string;
  companyName: string;
  logoUrl: string | null;
  enabled: boolean;
  engineReady: boolean;
}

/**
 * Qurilmada tanilgan odam uchun qadam: kelish (o'zi yoziladi), ketish
 * (faqat tugma bilan) yoki «yaqinda belgilangan» (hech narsa yozilmaydi).
 */
export type KioskStep =
  | { action: 'in' }
  | { action: 'out'; earlyMinutes: number }
  /**
   * Yaqinda belgilangan — hech narsa O'ZI yozilmaydi. Kelganidan keyin
   * ketishni faqat ATAYLAB bosib yozish mumkin (`earlyMinutes` — o'sha uchun).
   */
  | { action: 'repeat'; direction: AttendanceDirection; at: string; earlyMinutes?: number };

export type KioskIdentifyResult =
  | {
      status: 'matched';
      ticket: string;
      user: { id: string; fullName: string; avatarUrl: string | null };
      next: AttendanceDirection;
      /** Server aniqlagan qadam (`kioskStep`); eski serverda yo'q. */
      step?: KioskStep;
    }
  /** Kadr yaroqsiz — odam qayta qaraydi. */
  | { status: 'retry'; message: string }
  /** Tanimadi — xodim ismini o'zi tanlaydi. */
  | { status: 'unknown' };

export interface KioskConfirmResult extends AttendanceMarkResult {
  fullName: string;
}

/** Bitta xodimning davomat qoidalari (`GET /attendance/staff/:userId`). */
export interface AttendanceStaffInfo {
  enabled: boolean;
  tracked: boolean;
  /** Korxona rahbari — undan davomat so'ralmaydi. */
  ownerRole: boolean;
  schedule: AttendanceUserSchedule | null;
  effective: { workStart: number; workEnd: number; workDays: number[] };
  /** Korxona jadvali (eski serverda yo'q). */
  company?: { workStart: number; workEnd: number; workDays: number[] };
  locationApplies: boolean;
  locationChecked: boolean;
  hasFace: boolean;
}
