import { readdirSync, readFileSync } from 'fs';
import { join, resolve } from 'path';
import { describe, expect, it } from 'vitest';
import { en } from '@/i18n/locales/en';
import { ru } from '@/i18n/locales/ru';
import { uzCyrl } from '@/i18n/locales/uz-cyrl';
import { uzLatn } from '@/i18n/locales/uz-latn';
import {
  UZ_FIXED_HOLIDAYS,
  ATTENDANCE_GROUPS,
  eventChanges,
  attendanceGroup,
  dayStatus,
  durationText,
  formatMinuteOfDay,
  formatTimeOf,
  hasOwnHours,
  isReminderTime,
  minutesUntilWorkEnd,
  monthRange,
  monthMetrics,
  monthVerdict,
  personMonthNotes,
  parseMinuteOfDay,
  reviewReasonKey,
  shiftMonth,
  todayMetrics,
  todayVerdict,
  distanceText,
  placeText,
  workshopPosition,
  scheduleDiff,
  weekdaysText,
} from './attendance-text';
import type { AttendanceMe, AttendanceTimesheetTotals, AttendanceTodaySummary } from './types';
import { shouldNudgeWorkStart, WORK_NUDGE_SNOOZE_MS } from './work-start-nudge';

const src = resolve(__dirname, '..', '..');
const read = (...p: string[]) => readFileSync(join(src, ...p), 'utf8');
const locales = { uzLatn, uzCyrl, ru, en } as Record<string, unknown>;

function lookup(root: unknown, key: string): unknown {
  return key.split('.').reduce<unknown>(
    (node, part) =>
      node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined,
    root,
  );
}

const summary = (over: Partial<AttendanceTodaySummary>): AttendanceTodaySummary => ({
  expected: 12,
  arrived: 12,
  late: 0,
  absent: 0,
  notYet: 0,
  excused: 0,
  dayOff: 0,
  review: 0,
  missingCheckout: 0,
  withoutFace: 0,
  ...over,
});

const DAY = { isToday: true, counted: true };

describe('davomat matni', () => {
  it('vaqt Toshkent bo‘yicha — brauzer mintaqasiga qaramaydi', () => {
    expect(formatTimeOf('2026-10-12T03:54:00.000Z')).toBe('08:54');
    expect(formatTimeOf(null)).toBe('—');
    expect(formatMinuteOfDay(540)).toBe('09:00');
    expect(parseMinuteOfDay('09:30')).toBe(570);
    expect(parseMinuteOfDay('25:00')).toBeNull();
  });

  it('oy chegaralari', () => {
    expect(monthRange('2026-02')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
  });

  it('davomiylik: nol qism yozilmaydi', () => {
    expect(durationText(45).key).toBe('attendance.duration.minutes');
    expect(durationText(480).key).toBe('attendance.duration.hours');
    expect(durationText(520)).toEqual({
      key: 'attendance.duration.hoursMinutes',
      params: { h: 8, m: 40 },
    });
  });

  it('xulosa avval yo‘qlarni aytadi, keyin kechikkanlarni', () => {
    expect(todayVerdict(summary({ arrived: 10, absent: 1, late: 1 }), DAY).key).toBe(
      'attendance.verdict.absentAndLate',
    );
    expect(todayVerdict(summary({ arrived: 11, absent: 1 }), DAY).tone).toBe('bad');
    expect(todayVerdict(summary({ late: 2 }), DAY).key).toBe('attendance.verdict.late');
    expect(todayVerdict(summary({}), DAY).key).toBe('attendance.verdict.allPresent');
    expect(todayVerdict(summary({ expected: 0, arrived: 0 }), DAY).key).toBe(
      'attendance.verdict.nobodyExpected',
    );
  });

  it('ertalab hali kelmaganlar «yo‘q» emas — kutilmoqda', () => {
    const v = todayVerdict(summary({ arrived: 4, notYet: 8 }), DAY);
    expect(v).toMatchObject({ key: 'attendance.verdict.waiting', tone: 'muted' });
  });

  it('sanoq boshlanmagan kun «hech kim kutilmaydi» EMAS — hali sanalmaydi', () => {
    const s0 = summary({ expected: 0, arrived: 0 });
    expect(todayVerdict(s0, { isToday: true, counted: false }).key).toBe(
      'attendance.verdict.startsTomorrow',
    );
    expect(todayVerdict(s0, { isToday: false, counted: false }).key).toBe(
      'attendance.verdict.notCounted',
    );
  });

  it('kelgan odamda bitta belgi: qaror kutmoqda > kechikdi', () => {
    expect(dayStatus({ state: 'present', late: true, review: true }).key).toBe(
      'attendance.state.review',
    );
    expect(dayStatus({ state: 'left', late: true, review: false }).key).toBe(
      'attendance.state.lateLeft',
    );
    expect(dayStatus({ state: 'absent', late: false, review: false }).tone).toBe('bad');
  });
});

describe('davomat — taxta va tabel mantig‘i', () => {
  const totals = (o: Partial<AttendanceTimesheetTotals> = {}): AttendanceTimesheetTotals => ({
    workedDays: 10, lateCount: 0, lateMinutes: 0, absentDays: 0, excusedDays: 0,
    workedMinutes: 4800, missingCheckout: 0, review: 0, ...o,
  });

  it('bo‘lim: rahbardan amal kutayotgani holatdan ustun', () => {
    const d = { state: 'present' as const, review: false, missingCheckout: false };
    expect(attendanceGroup({ ...d, review: true })).toBe('review');
    expect(attendanceGroup({ ...d, missingCheckout: true })).toBe('missingCheckout');
    expect(attendanceGroup(d)).toBe('present');
    expect(attendanceGroup({ ...d, state: 'excused' })).toBe('leave');
    expect(attendanceGroup({ ...d, state: 'none' })).toBeNull();
  });

  it('erta ketish: ogohlantirish tugma bosilishidan oldin, ruxsat ichida — yo‘q', () => {
    const schedule = { workStart: 540, workEnd: 1080, graceMinutes: 10 };
    expect(minutesUntilWorkEnd(schedule, 1000)).toBe(80);
    expect(minutesUntilWorkEnd(schedule, 1072)).toBe(0);
    expect(minutesUntilWorkEnd(schedule, 1100)).toBe(0);
    expect(dayStatus({ state: 'left', late: false, review: false, earlyLeave: true }).key).toBe(
      'attendance.state.earlyLeave',
    );
    expect(personMonthNotes(totals({ earlyLeaveCount: 2 })).map((n) => n.key)).toEqual([
      'attendance.month.note.earlyLeave',
    ]);
  });

  it('erta ketish hamma joyda ko‘rinadi — yozilib, ko‘rsatilmay qolmasin', () => {
    for (const f of [
      ['components', 'attendance', 'AttendanceTodayBoard.tsx'],
      ['components', 'attendance', 'AttendanceMonthCalendar.tsx'],
      ['components', 'attendance', 'AttendanceCheckScreen.tsx'],
      ['components', 'attendance', 'AttendanceMyCard.tsx'],
      ['pages', 'KioskPage.tsx'],
    ]) {
      expect({ f: f.join('/'), shown: read(...f).includes('earlyLeaveMinutes') }).toEqual({
        f: f.join('/'),
        shown: true,
      });
    }
    expect(read('components', 'attendance', 'AttendanceTimesheet.tsx')).toContain('earlyLeaveCount');
  });

  it('oy xulosasi: nechta odamda kamchilik borligini aytadi', () => {
    expect(monthVerdict([]).key).toBe('attendance.month.verdictEmpty');
    expect(monthVerdict([{ totals: totals() }]).key).toBe('attendance.month.verdictClean');
    const v = monthVerdict([{ totals: totals() }, { totals: totals({ absentDays: 1 }) }]);
    expect(v).toMatchObject({ params: { people: 1, total: 2 }, tone: 'bad' });
    expect(monthVerdict([{ totals: totals({ lateCount: 2 }) }]).tone).toBe('warn');
  });

  it('bugungi ko‘rsatkichlar: oxirgi katak kunga qarab almashadi', () => {
    const s = summary({ arrived: 9, late: 2, absent: 1, notYet: 2, missingCheckout: 3 });
    // Bugun — «hali kelmagan»; o'tgan kunda hech kim «hali» kelmaydi.
    expect(todayMetrics(s, true).map((m) => m.kind)).toEqual([
      'arrived',
      'late',
      'earlyLeave',
      'absent',
      'notYet',
    ]);
    expect(todayMetrics(s, false).at(-1)).toEqual({ kind: 'missingCheckout', count: 3 });
    expect(todayMetrics(s, true)).toHaveLength(todayMetrics(s, false).length);
  });

  it('oy ko‘rsatkichlari xulosa sanagan HAR kamchilik turini aytadi', () => {
    // «6 tasida kamchilik bor» ostida faqat kelmagan + kechikish turardi —
    // erta ketgan va ketishni belgilamagan odam qatorda ko'rinmasdi.
    const rows = [
      { totals: totals({ absentDays: 2 }) },
      { totals: totals({ lateCount: 1 }) },
      { totals: totals({ earlyLeaveCount: 1 }) },
      { totals: totals({ missingCheckout: 1 }) },
      { totals: totals() },
    ];
    expect(monthVerdict(rows).params).toMatchObject({ people: 4 });
    expect(monthMetrics(rows)).toEqual([
      { kind: 'absent', count: 2, people: 1 },
      { kind: 'late', count: 1, people: 1 },
      { kind: 'earlyLeave', count: 1, people: 1 },
      { kind: 'missing', count: 1, people: 1 },
    ]);
    // Nol ham qaytadi — kataklar joyi o'zgarmaydi.
    expect(monthMetrics([{ totals: totals() }]).map((m) => m.count)).toEqual([0, 0, 0, 0]);
  });

  it('xodimning oyi so‘z bilan — eng og‘iri birinchi', () => {
    const notes = personMonthNotes(totals({ absentDays: 1, lateCount: 2 }));
    expect(notes.map((n) => n.key)).toEqual([
      'attendance.month.note.absent',
      'attendance.month.note.late',
    ]);
    // Belgilamasdan ishlagan kun — «kelmadi» emas, alohida kamchilik.
    const unmarked = totals({ unmarkedDays: 2 });
    expect(personMonthNotes(unmarked).map((n) => n.key)).toEqual(['attendance.month.note.unmarked']);
    expect(monthVerdict([{ totals: unmarked }]).tone).toBe('warn');
    expect(monthMetrics([{ totals: unmarked }]).at(-1)).toEqual({
      kind: 'unmarked',
      count: 2,
      people: 1,
    });
    expect(
      dayStatus({ state: 'absent', late: false, review: false, workedUnmarked: true }),
    ).toEqual({ key: 'attendance.state.unmarked', tone: 'warn' });
    expect(personMonthNotes(totals())[0].key).toBe('attendance.month.note.clean');
    expect(personMonthNotes(totals({ workedDays: 0, workedMinutes: 0 }))).toEqual([]);
  });
});

describe('davomat — tarjimalar va ulanish', () => {
  const files = [
    ...readdirSync(join(src, 'components', 'attendance')).map((f) =>
      read('components', 'attendance', f),
    ),
    read('pages', 'AttendancePage.tsx'),
    read('pages', 'KioskPage.tsx'),
    read('modules', 'attendance', 'attendance-text.ts'),
  ].join('\n');

  const states = ['present', 'left', 'not_yet', 'absent', 'excused', 'day_off', 'none'];
  const reasons = ['no_location', 'outside_zone', 'low_accuracy'];
  const dynamic = [
    ...states.map((s) => `attendance.state.${s}`),
    ...['phone', 'kiosk', 'device', 'manual'].map((s) => `attendance.source.${s}`),
    ...['pending', 'ok', 'denied', 'unavailable'].map((s) => `attendance.check.geo.${s}`),
    ...['came', 'sick', 'leave', 'unexcused', 'clear'].map((s) => `attendance.edit.mode.${s}`),
    ...['my', 'today', 'timesheet'].map((s) => `attendance.tabs.${s}`),
    ...[1, 2, 3, 4, 5, 6, 7].map((d) => `attendance.weekdays.${d}`),
    ...['phone', 'kiosk', 'phoneHint', 'kioskHint'].map((s) => `attendance.settings.method.${s}`),
    ...ATTENDANCE_GROUPS.map((g) => `attendance.board.group.${g}`),
    ...[
      'check_in', 'check_out', 'check_out_undone', 'manual', 'absence', 'removed',
      'review_approved', 'review_rejected', 'face_rejected',
    ].map((k) => `attendance.history.type.${k}`),
    'attendance.history.field.checkIn',
    'attendance.history.field.checkOut',
    'attendance.board.manual.in',
    'attendance.board.manual.out',
    ...['came', 'cameIn', 'cameOut', 'excused', 'unexcused', 'clear'].flatMap((k) => [
      `attendance.edit.noteLabel.${k}`,
      `attendance.edit.notePlaceholders.${k}`,
    ]),
    ...['excused', 'unexcused'].flatMap((k) => [
      `attendance.edit.kind.${k}`,
      `attendance.edit.kindHint.${k}`,
    ]),
    ...['forgot', 'phoneDead', 'deviceDown'].map((k) => `attendance.edit.quick.${k}`),
    'attendance.state.earlyLeave',
    'attendance.holidays.dayIs',
    'attendance.holidays.unnamed',
    'attendance.review.approvedToast',
    'attendance.review.rejectedToast',
    ...reasons.map((r) => reviewReasonKey(`in:${r}`)),
    ...reasons.map((r) => reviewReasonKey(`out:${r}`)),
    'nav.attendance',
    'settings.tabs.attendance',
  ];
  const literal = [...files.matchAll(/'(attendance\.[A-Za-z0-9_.]+)'/g)].map((m) => m[1]);
  const keys = [...new Set([...literal, ...dynamic])];

  it('ekranlardagi har kalit to‘rtala tilda bor (xom kalit chiqmasin)', () => {
    expect(keys.length).toBeGreaterThan(100);
    const missing = Object.entries(locales).flatMap(([name, root]) =>
      keys.filter((k) => typeof lookup(root, k) !== 'string').map((k) => `${name}: ${k}`),
    );
    expect(missing).toEqual([]);
  });

  it('ulashilgan qatlam UI import qilmaydi (mobil ham o‘qiy olsin)', () => {
    for (const f of ['types.ts', 'attendance-text.ts', 'hooks/useAttendance.ts', 'api/attendance.api.ts', 'index.ts']) {
      expect(read('modules', 'attendance', f)).not.toMatch(/@\/components|lucide-react/);
    }
    // Qurilma mijozi faqat web'da — barelga kirmaydi.
    expect(read('modules', 'attendance', 'index.ts')).not.toContain('kiosk.api');
  });

  it('qurilma umumiy `api` mijozini ishlatmaydi — uning 401 i sessiyani yopmasin', () => {
    const kiosk = read('modules', 'attendance', 'api', 'kiosk.api.ts');
    expect(kiosk).not.toMatch(/from '@\/api'/);
    expect(kiosk).toContain("'x-kiosk-token'");
    expect(read('pages', 'KioskPage.tsx')).not.toMatch(/useAuthStore|from '@\/api'/);
  });

  it('kadr kirishdagi kamera orqali olinadi — ko‘zgulanmagan', () => {
    for (const f of [read('components', 'attendance', 'AttendanceCheckScreen.tsx'), read('pages', 'KioskPage.tsx')]) {
      expect(f).toContain('useFaceCamera');
      expect(f).not.toMatch(/scaleX|scale\(-1/);
    }
  });

  it('menyu bandi faqat modul yoqilganda; marshrut va sozlama tabi ulangan', () => {
    const access = read('lib', 'role-access.ts');
    expect(access).toContain("if (flags?.attendance !== true) return [];");
    const app = read('App.tsx');
    expect(app).toContain('path="attendance"');
    expect(app).toContain('path="/kiosk"');
    expect(read('pages', 'SettingsPage.tsx')).toContain('<AttendanceSettingsTab />');
    expect(read('components', 'layout', 'DashboardLayout.tsx')).toContain('<AttendanceReminder');
  });

  it('sex joyi xaritada belgilanadi — kenglik/uzunlik qo‘lda kiritilmaydi', () => {
    const tab = read('components', 'attendance', 'AttendanceSettingsTab.tsx');
    expect(tab).toContain('<WorkshopLocationPicker');
    expect(tab).not.toMatch(/set\('lat'|set\('lng'/);
  });

  it('kechikish soat va daqiqa bilan yoziladi — «111 daqiqa» emas', () => {
    expect(files).not.toMatch(/minutes: [a-zA-Z.!]*lateMinutes/);
    for (const [name, root] of Object.entries(locales)) {
      const block = JSON.stringify(lookup(root, 'attendance'));
      expect({ name, raw: block.includes('{{minutes}}') }).toEqual({ name, raw: false });
    }
  });

  it('natija ekranining yo‘nalishi oyna ochilganda muzlatiladi', () => {
    const card = read('components', 'attendance', 'AttendanceMyCard.tsx');
    expect(card).toContain('direction={checking}');
    expect(card).not.toContain('direction={next}');
  });

  it('taxta va tabelda diagramma yo‘q — xulosa va so‘z (ikki marta rad etilgan)', () => {
    const board = read('components', 'attendance', 'AttendanceTodayBoard.tsx');
    const sheet = read('components', 'attendance', 'AttendanceTimesheet.tsx');
    expect(board).not.toMatch(/DayBar|segments|setFilter/);
    // Tabel ro'yxatida kunlar YO'Q — ular xodim bosilganda, bitta kalendarda.
    expect(sheet).toContain('<AttendanceMonthDialog');
    expect(sheet).not.toMatch(/row\.days\.map/);
  });

  it('qo‘lda tuzatish sababi kelish va ketishda ALOHIDA ko‘rsatiladi', () => {
    const dialog = read('components', 'attendance', 'AttendanceMonthCalendar.tsx');
    const board = read('components', 'attendance', 'AttendanceTodayBoard.tsx');
    for (const src of [dialog, board]) {
      expect(src).toContain('checkInEdit');
      expect(src).toContain('checkOutEdit');
    }
    // Tuzatish oynasi qaysi vaqt o'zgarganini biladi va sababni shunga so'raydi.
    const edit = read('components', 'attendance', 'AttendanceRecordDialog.tsx');
    expect(edit).toContain("'cameIn'");
    expect(edit).toContain("'cameOut'");
  });

  it('tarix: nimadan nimaga o‘zgargani — faqat farq qiladigan maydon', () => {
    const changes = eventChanges({
      before: { checkInAt: '2026-10-12T06:02:00.000Z', checkOutAt: null, absenceKind: null },
      after: { checkInAt: '2026-10-12T04:03:00.000Z', checkOutAt: null, absenceKind: null },
    });
    expect(changes).toEqual([{ field: 'checkIn', from: '11:02', to: '09:03' }]);
    // Yangi belgilash: avval yo'q edi.
    expect(
      eventChanges({
        before: { checkInAt: null, checkOutAt: null, absenceKind: null },
        after: { checkInAt: '2026-10-12T04:03:00.000Z', checkOutAt: null, absenceKind: null },
      }),
    ).toEqual([{ field: 'checkIn', from: null, to: '09:03' }]);
  });

  it('tarix kalendar oynasida ko‘rinadi va surati bilan', () => {
    // Kalendar ham, tarix ham BITTA: rahbar (surat va tuzatish bilan) va
    // xodimning o'zi (faqat o'qish) bir xil komponentni ko'radi.
    const calendar = read('components', 'attendance', 'AttendanceMonthCalendar.tsx');
    expect(calendar).toContain('<AttendanceHistoryList');
    expect(calendar).toContain("viewer.kind === 'manager' ? onPhoto : undefined");
    for (const f of ['AttendanceMonthDialog.tsx', 'AttendanceMyMonth.tsx']) {
      expect(read('components', 'attendance', f)).toContain('<AttendanceMonthCalendar');
    }
  });

  it('qat‘iy bayramlar backend bilan bir xil', () => {
    const backend = readFileSync(
      resolve(src, '..', '..', 'backend', 'src', 'common', 'settings', 'attendance-rules.ts'),
      'utf8',
    );
    for (const h of UZ_FIXED_HOLIDAYS) {
      expect(backend).toContain(`{ monthDay: '${h.monthDay}', name: '${h.name}' }`);
    }
    expect(read('components', 'attendance', 'AttendanceSettingsTab.tsx')).toContain('<HolidayEditor');
  });

  it('qurilma ulash kodi bilan ulanadi — planshetda rahbar tizimga kirmaydi', () => {
    const tab = read('components', 'attendance', 'AttendanceSettingsTab.tsx');
    expect(tab).toContain('<KioskPairingDialog');
    // Eski yo'l: rahbar hisobidan chiqib, shu brauzerni qurilma qilish.
    expect(tab).not.toMatch(/kioskToken\.set|logout\(\)/);
    const kiosk = read('pages', 'KioskPage.tsx');
    expect(kiosk).toContain('kioskApi.pair(');
    expect(kiosk).not.toContain("to=\"/login\"");
  });

  it('yorliq bilan maydon orasida joy bor — `space-y` yalang matnga ishlamaydi', () => {
    // `space-y-*` faqat ELEMENTLAR orasiga joy qo'yadi: <label>matn<Input/>
    // da matn element emas, shuning uchun yorliq maydonga yopishib qolardi.
    const dir = join(src, 'components', 'attendance');
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.tsx'))) {
      const text = readFileSync(join(dir, file), 'utf8');
      expect({ file, glued: /<label\b[^>]*\bspace-y-[^>]*>\s*\{t\(/.test(text) }).toEqual({
        file,
        glued: false,
      });
    }
  });

  it('joy tekshiruvi xodim bo‘yicha: jadvalda ko‘rinadi, oynada tanlanadi', () => {
    const tab = read('components', 'attendance', 'AttendanceSettingsTab.tsx');
    expect(tab).toContain("t('attendance.schedule.locationColumn')");
    expect(tab).toContain('s.locationChecked === false');
    const dialog = read('components', 'attendance', 'AttendanceScheduleDialog.tsx');
    // Joyni o'zgartirish ish vaqtini muzlatmasin: vaqt faqat tegilganda yoziladi.
    expect(dialog).toContain('if (hoursTouched) {');
    expect(dialog).toContain("if (location !== 'role') out.location = location;");
    expect(hasOwnHours({ location: 'free' } as never)).toBe(false);
    expect(hasOwnHours({ workDays: [1] })).toBe(true);
  });

  it('«Bugun» dan xodimning kuni TO‘LIQ ochiladi — boshqa tabga o‘tmasdan', () => {
    // Ilgari to'liq ma'lumot (joy, xarita, sabab, tarix) faqat «Oy bo'yicha»
    // da edi va u yerga o'tib, xodimni qayta izlash kerak edi.
    const board = read('components', 'attendance', 'AttendanceTodayBoard.tsx');
    expect(board).toContain('<PersonDayDialog');
    expect(board).not.toContain('view=timesheet&user=');
    // Ikkinchi nusxa yozilmagan — «Oy bo'yicha» dagi o'sha oyna.
    expect(read('components', 'attendance', 'PersonDayDialog.tsx')).toContain(
      '<AttendanceMonthDialog',
    );
  });

  it('ketishi belgilanmagan kun — oyna faqat ketish vaqtini so‘raydi', () => {
    const dialog = read('components', 'attendance', 'AttendanceRecordDialog.tsx');
    expect(dialog).toContain("target.focus === 'checkout'");
    expect(dialog).toContain("t('attendance.edit.workEndQuick'");
    expect(dialog).toContain("t('attendance.edit.moreEdits')");
    // Uchala ochilish joyi ham shu rejimni beradi.
    expect(read('components', 'attendance', 'AttendanceTodayBoard.tsx')).toContain(
      "group === 'missingCheckout' ? 'checkout' : undefined",
    );
    for (const f of ['AttendanceTodayBoard.tsx', 'AttendanceTimesheet.tsx']) {
      expect(read('components', 'attendance', f)).toContain(
        "focus: day.missingCheckout ? 'checkout' : undefined",
      );
    }
  });

  it('eslatma faqat ish vaqti atrofida: bir soat oldindan ish tugaguncha', () => {
    const day = { workStart: 540, workEnd: 1080 };
    expect(isReminderTime(day, 120)).toBe(false); // 02:00
    expect(isReminderTime(day, 479)).toBe(false);
    expect(isReminderTime(day, 480)).toBe(true); // 08:00
    expect(isReminderTime(day, 1079)).toBe(true);
    expect(isReminderTime(day, 1080)).toBe(false); // ish tugadi
    // Tungi smena: yarim tungacha.
    const night = { workStart: 1320, workEnd: 360 };
    expect(isReminderTime(night, 1260)).toBe(true);
    expect(isReminderTime(night, 1439)).toBe(true);
    expect(isReminderTime(night, 120)).toBe(false);
    const src = read('components', 'attendance', 'AttendanceReminder.tsx');
    expect(src).toContain('isReminderTime(me.schedule');
    expect(src).toContain('!me.day.record?.absenceKind');
  });

  it('eslatma ishni to‘smaydi — faqat qator, yo‘naltirish yo‘q', () => {
    expect(read('components', 'attendance', 'AttendanceReminder.tsx')).not.toMatch(
      /Navigate|useNavigate|disabled/,
    );
  });
});

describe('qurilma — faqat KELISH o\'zi yoziladi', () => {
  it('ketish o\'zi yozilmaydi, qayta qarash hech narsa yozmaydi', () => {
    // Kameraga yana qaragan odam darrov «ketdi» bo'lib qolardi (foydalanuvchi topgan).
    const page = read('pages', 'KioskPage.tsx');
    expect(page).toContain("if (step.action === 'in') fire();");
    expect(page).toContain("step.action === 'in' ? AUTO_CONFIRM_SECONDS");
    expect(page).not.toMatch(/confirm\(match, other\)/);
    // Yaqinda kelgan odam ketishni faqat IKKI bosishda yozadi: «Ishdan
    // ketyapman» oddiy ketish qadamini ochadi, o'zi yozmaydi.
    expect(page).toContain('onClick={() => setLeaving(true)}');
    // Tanimasa — faqat qayta urinish. Ism ro'yxati (yumshoq 1:1 chegara,
    // eshik oldida hamma ism) qaytarilmasin.
    expect(page).not.toMatch(/name: 'pick'|kioskApi\.(verify|staff)/);
    expect(read('modules', 'attendance', 'api', 'kiosk.api.ts')).not.toMatch(/kiosk\/(verify|staff)/);
    expect(page).toContain('attendance.kiosk.notRecognizedFinal');
  });
});

describe('joy tekshiruvi — lavozim istisnosi faqat sozlamadan', () => {
  it('kodda qotirilgan ozod lavozim yo\'q, tanlov ro\'yxati server bilan bir xil', () => {
    const rules = readFileSync(
      resolve(src, '..', '..', 'backend', 'src', 'common', 'settings', 'attendance-rules.ts'),
      'utf8',
    );
    // Haydovchi va joyida yuvuvchi ilgari kodda ozod edi — qaytarilmasin.
    expect(rules).not.toContain('LOCATION_FREE_ROLES');
    const backend = [
      ...rules
        .slice(rules.indexOf('export const ATTENDANCE_LOCATION_ROLES'))
        .split('];')[0]
        .matchAll(/UserRole\.([A-Z_]+)/g),
    ].map((m) => m[1].toLowerCase());
    const tab = read('components', 'attendance', 'AttendanceSettingsTab.tsx');
    const web = [
      ...tab.slice(tab.indexOf('const LOCATION_ROLES')).split('] as const')[0].matchAll(/'([a-z_]+)'/g),
    ].map((m) => m[1]);
    expect(web).toEqual(backend);
  });
});

describe('sexga nisbatan joy (ekrandagi belgi)', () => {
  const workshop = { lat: 41.305399, lng: 69.283337, radius: 100 };
  it('belgi telefon aniqligini emas, sexgacha masofani aytadi', () => {
    // «Joy aniqlandi · ±47 m» yonida «3,1 km uzoqdasiz» chiqardi — zid ko'rinardi.
    const far = workshopPosition(workshop, { lat: 41.3334, lng: 69.2833, accuracy: 47 });
    expect(far.inside).toBe(false);
    expect(distanceText(far.distance)).toEqual({ key: 'attendance.distance.km', params: { n: '3,1' } });
    const near = workshopPosition(workshop, { lat: 41.3056, lng: 69.2833, accuracy: 47 });
    expect(near.inside).toBe(true);
    // Aniqlikning faqat 50 m i hisobga olinadi (server bilan bir xil).
    const edge = workshopPosition(workshop, { lat: 41.3072, lng: 69.283337, accuracy: 180 });
    expect(edge.distance).toBeGreaterThan(150);
    expect(edge.inside).toBe(false);
    const screen = read('components', 'attendance', 'AttendanceCheckScreen.tsx');
    expect(screen).not.toContain('okWithin');
  });
});

describe('belgilash joyi ekranda ko\'rinadi', () => {
  it('joy so\'z bilan aytiladi va kalendar uni chizadi', () => {
    expect(placeText({ distance: 18, zone: 'in' })).toEqual({ key: 'attendance.place.inside' });
    expect(placeText({ distance: 932, zone: 'out' })).toEqual({
      key: 'attendance.place.away.m',
      params: { n: 932 },
    });
    expect(placeText({ distance: 3100, zone: 'out' }).key).toBe('attendance.place.away.km');
    // Joy bazada yotib, ekranda ko'rinmasdi (haydovchi qayerdan belgilagani).
    const calendar = read('components', 'attendance', 'AttendanceMonthCalendar.tsx');
    expect(calendar).toContain('r.checkInPlace');
    expect(calendar).toContain('AttendancePlaceDialog');
  });
});

describe('«Xodimlar jadvali» — raqamlar bosiladigan filtr', () => {
  it('sarlavha ostida nuqta bilan tizilgan jumla emas, chiplar va qidiruv', () => {
    const tab = read('components', 'attendance', 'AttendanceSettingsTab.tsx');
    // Avvalgi «12 xodimdan … · 1 tasida … · 1 tasi ozod» qaytmasin.
    expect(tab).not.toContain("attendance.settings.staffCount");
    expect(tab).not.toMatch(/\.join\(' · '\)/);
    // Yuzi kiritilmaganlar — eng kerakli raqam, chip bo'lib turadi.
    expect(tab).toContain("'attendance.settings.staffFilter.noFace'");
    expect(tab).toContain('setStaffFilter');
    expect(tab).toContain("'attendance.settings.staffSearch'");
    expect(tab).toContain('STAFF_SEARCH_MIN');
  });
});

describe('belgilamasdan ishlagan — to\'siq emas, signal', () => {
  it('«Bugun» da alohida bo\'lim, rahbardan amal kutadi', () => {
    const day = { state: 'absent' as const, review: false, missingCheckout: false };
    expect(attendanceGroup({ ...day, workedUnmarked: true })).toBe('unmarked');
    expect(attendanceGroup(day)).toBe('absent');
    // Qarordan keyin, «kelmadi» dan oldin.
    expect(ATTENDANCE_GROUPS.indexOf('unmarked')).toBeLessThan(ATTENDANCE_GROUPS.indexOf('absent'));
  });

  it('xulosa va ko\'rsatkich — faqat bor bo\'lsa', () => {
    const v = todayVerdict(summary({ arrived: 10, workedUnmarked: 2 }), { isToday: true, counted: true });
    expect(v.key).toBe('attendance.verdict.unmarked');
    expect(todayMetrics(summary({}), true).some((m) => m.kind === 'unmarked')).toBe(false);
    expect(todayMetrics(summary({ workedUnmarked: 2 }), true).at(-1)).toEqual({ kind: 'unmarked', count: 2 });
    for (const [name, loc] of Object.entries(locales)) {
      for (const key of [
        'attendance.verdict.unmarked',
        'attendance.board.group.unmarked',
        'attendance.board.metric.unmarked',
        'attendance.board.unmarkedHint',
        'attendance.board.setCheckIn',
        'attendance.edit.firstActivityQuick',
        'attendance.nudge.title',
        'attendance.nudge.text',
        'attendance.nudge.textKiosk',
        'attendance.nudge.later',
        'attendance.nudge.ok',
      ]) {
        expect(typeof lookup(loc, key), `${name}: ${key}`).toBe('string');
      }
    }
  });

  it('ish boshlanganda so\'raladi: faqat kelgani yozilmagan bo\'lsa, «Keyinroq» bir soat', () => {
    const me = (state: string, record: unknown = null) =>
      ({
        enabled: true,
        tracked: true,
        next: 'in',
        day: { workDate: '2026-10-14', state, record, late: false, review: false, missingCheckout: false },
      }) as unknown as AttendanceMe;
    const now = 1_000_000_000;
    expect(shouldNudgeWorkStart(me('not_yet'), null, now)).toBe(true);
    expect(shouldNudgeWorkStart(me('absent'), null, now)).toBe(true);
    expect(shouldNudgeWorkStart(me('present', { checkInAt: 'x' }), null, now)).toBe(false);
    expect(shouldNudgeWorkStart(me('absent', { absenceKind: 'unexcused' }), null, now)).toBe(false);
    expect(shouldNudgeWorkStart(me('day_off'), null, now)).toBe(false);
    expect(shouldNudgeWorkStart({ enabled: true, tracked: false }, null, now)).toBe(false);
    expect(shouldNudgeWorkStart(me('not_yet'), now - 1000, now)).toBe(false);
    expect(shouldNudgeWorkStart(me('not_yet'), now - WORK_NUDGE_SNOOZE_MS, now)).toBe(true);
  });

  it('signal umumiy api qatlamidan — ish boshlanadigan har yo\'l', () => {
    const api = read('modules', 'orders', 'api', 'orders.api.ts');
    for (const route of [
      '/claim`',
      '/on-site/claim`',
      '/on-site/start-work`',
      '/on-site/join`',
      '/measure-and-wash`',
      '/join-wash`',
      '/start-packaging`',
      '/join-packaging`',
    ]) {
      const line = api.split('\n').find((l) => l.includes(route));
      expect(line, route).toContain('.then(workStarted)');
    }
    expect(read('components', 'layout', 'DashboardLayout.tsx')).toContain('<AttendanceWorkNudge');
    // To'siq emas: so'rov ish bajarilgandan KEYIN, faqat muvaffaqiyatda.
    expect(read('modules', 'attendance', 'work-start-nudge.ts')).not.toMatch(/from '.*components/);
  });
});

describe('«Kelmasdan ish boshlab bo\'lmaydi» — sozlama va oyna', () => {
  const rules = readFileSync(
    resolve(src, '..', '..', 'backend', 'src', 'common', 'settings', 'attendance-rules.ts'),
    'utf8',
  );

  it('lavozimlar va kod server bilan bir xil', () => {
    const backend = [
      ...rules
        .slice(rules.indexOf('export const ATTENDANCE_GATE_ROLES'))
        .split('];')[0]
        .matchAll(/UserRole\.([A-Z_]+)/g),
    ].map((m) => m[1].toLowerCase());
    const tab = read('components', 'attendance', 'AttendanceSettingsTab.tsx');
    const web = [
      ...tab.slice(tab.indexOf('const GATE_ROLES')).split('] as const')[0].matchAll(/'([a-z_]+)'/g),
    ].map((m) => m[1]);
    expect(web).toEqual(backend);
    const code = read('modules', 'attendance', 'work-start-nudge.ts').match(
      /CHECK_IN_REQUIRED_CODE = '([A-Z_]+)'/,
    )?.[1];
    expect(rules).toContain(`CHECK_IN_REQUIRED_CODE = '${code}'`);
  });

  it('rad javobi toast emas, belgilash oynasi bo\'ladi', () => {
    expect(read('api', 'axios-instance.ts')).toContain('announceCheckInRequired(');
    expect(read('lib', 'app-toast.ts')).toContain('isHandledByDialog(error)');
    expect(read('components', 'attendance', 'AttendanceWorkNudge.tsx')).toContain('onCheckInRequired(');
  });

  it('matnlar to\'rt tilda', () => {
    for (const [name, loc] of Object.entries(locales)) {
      for (const key of [
        'attendance.gate.title',
        'attendance.gate.block',
        'attendance.gate.blockHint',
        'attendance.gate.remind',
        'attendance.gate.roles',
        'attendance.gate.notBlocked',
        'attendance.gate.mobileNote',
        'attendance.nudge.requiredTitle',
        'attendance.nudge.requiredText',
        'attendance.nudge.requiredKiosk',
        'attendance.nudge.checkedOutTitle',
        'attendance.nudge.checkedOutText',
        'attendance.nudge.cancel',
      ]) {
        expect(typeof lookup(loc, key), `${name}: ${key}`).toBe('string');
      }
    }
  });
});

describe('oy kalendari — dam olish kuni ko\'rinadi', () => {
  it('dam olish kuni kelajak kunlardan ajralib turadi, legendada bor', () => {
    const cal = read('components', 'attendance', 'AttendanceMonthCalendar.tsx');
    expect(cal).toContain("const off = d.state === 'day_off'");
    expect(cal).toContain('OFF_CLASS');
    expect(cal).toContain("'attendance.legend.dayOff'");
    for (const [name, loc] of Object.entries(locales)) {
      expect(typeof lookup(loc, 'attendance.legend.dayOff'), name).toBe('string');
      expect(typeof lookup(loc, 'attendance.legend.holiday'), name).toBe('string');
    }
  });
});

describe('dam olish kunini tuzatish — «kelmadi» yo\'q, «keldi» bor', () => {
  it('oyna dam olish kunida faqat kelgan vaqtni so\'raydi', () => {
    const dlg = read('components', 'attendance', 'AttendanceRecordDialog.tsx');
    expect(dlg).toContain("target.day.workDay === false || target.day.state === 'day_off'");
    expect(dlg).toContain("'attendance.edit.offDay'");
    for (const [name, loc] of Object.entries(locales)) {
      expect(typeof lookup(loc, 'attendance.edit.offDay'), name).toBe('string');
      expect(typeof lookup(loc, 'attendance.edit.offDayHoliday'), name).toBe('string');
    }
  });

  it('server ham dam olish kunida «kelmadi» ni rad etadi', () => {
    const svc = readFileSync(
      resolve(src, '..', '..', 'backend', 'src', 'modules', 'attendance', 'attendance.service.ts'),
      'utf8',
    );
    expect(svc).toContain('dto.absenceKind && !isWorkDay(schedule, dto.workDate)');
    expect(svc).toContain('workDay: isWorkDay(schedule, workDate)');
  });
});

describe('xodim sahifasi — davomat va yuz', () => {
  it('«Davomat» tabi va yuz kartasi mavjud komponentlardan', () => {
    const page = read('pages', 'UserDetailPage.tsx');
    expect(page).toContain('<UserAttendancePanel');
    expect(page).toContain('<UserFaceCard');
    // Menejer ham ko'radi — davomatni u ham boshqaradi.
    expect(page).toMatch(/\(isAdmin \|\| role === "manager"\) &&\s*attendanceEnabled/);
    const panel = read('components', 'attendance', 'UserAttendancePanel.tsx');
    // Yangi kalendar yozilmagan — «Oy bo'yicha» bilan bitta komponent.
    expect(panel).toContain('<AttendanceMyMonth person=');
    expect(panel).toContain('<AttendanceScheduleDialog');
    expect(read('components', 'users', 'UserFaceCard.tsx')).toContain('useStaffFace()');
  });

  it('matnlar to\'rt tilda', () => {
    for (const [name, loc] of Object.entries(locales)) {
      for (const key of [
        'users.tabs.attendance',
        'users.face.title',
        'users.face.description',
        'users.face.missingHint',
        'attendance.person.rulesTitle',
        'attendance.person.notEnabled',
        'attendance.person.owner',
        'attendance.person.hours',
        'attendance.person.face',
        'attendance.person.noFaceHint',
        'attendance.person.noFaceHintManager',
        'attendance.person.noMonth',
        'attendance.person.status',
        'attendance.person.enableLink',
      ]) {
        expect(typeof lookup(loc, key), `${name}: ${key}`).toBe('string');
      }
    }
  });
});

describe('xodimlar ro\'yxati — yuzi yo\'q xodim (faqat yuz orqali kirish yoqilganda)', () => {
  it('«Hisob» ustunida belgi va filtr, sozlama o\'chiq bo\'lsa — yo\'q', () => {
    const page = read('pages', 'UsersPage.tsx');
    expect(page).toContain('u.isActive && u.faceMissing');
    expect(page).toContain("...(face.required ? [{ value: 'no_face'");
    const svc = readFileSync(
      resolve(src, '..', '..', 'backend', 'src', 'modules', 'users', 'users.service.ts'),
      'utf8',
    );
    // Maydon faqat sozlama yoqilganda yuboriladi.
    expect(svc).toContain('company?.faceLoginRequired && workerIds.length > 0');
    expect(svc).toContain("query.isActive === 'no_face'");
    for (const [name, loc] of Object.entries(locales)) {
      for (const k of ['noFace', 'noFaceBadge', 'noFaceHint']) {
        expect(typeof lookup(loc, `users.accountStatus.${k}`), `${name}: ${k}`).toBe('string');
      }
    }
  });
});

describe('jadval — bir xil shakl, faqat farq ajraladi', () => {
  const L = (d: number) => ['', 'Du', 'Se', 'Chor', 'Pay', 'Ju', 'Sha', 'Yak'][d];
  it('kunlar qisqa: oraliq yoki vergul', () => {
    expect(weekdaysText([1, 2, 3, 4, 5, 6], L)).toBe('Du–Sha');
    expect(weekdaysText([1, 2, 3, 4, 5], L)).toBe('Du–Ju');
    expect(weekdaysText([1, 3, 5], L)).toBe('Du, Chor, Ju');
    expect(weekdaysText([1, 2, 4, 5, 6], L)).toBe('Du, Se, Pay–Sha');
    expect(weekdaysText([6, 7], L)).toBe('Sha, Yak');
  });
  it('shaxsiy jadvalning nimasi farq qiladi', () => {
    const company = { workStart: 540, workEnd: 1080, workDays: [1, 2, 3, 4, 5, 6] };
    // Azizbek: vaqti bir xil, kunlari boshqa.
    expect(scheduleDiff({ workStart: 540, workEnd: 1080, workDays: [1, 2, 3, 4, 5] }, company)).toEqual({ hours: false, days: true });
    // Jahongir: faqat vaqt.
    expect(scheduleDiff({ workStart: 600, workEnd: 1140 }, company)).toEqual({ hours: true, days: false });
    expect(scheduleDiff(null, company)).toEqual({ hours: false, days: false });
    expect(scheduleDiff({ location: 'free' } as never, company)).toEqual({ hours: false, days: false });
  });
});
