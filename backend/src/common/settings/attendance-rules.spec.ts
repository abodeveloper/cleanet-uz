import { UserRole } from '../enums';
import {
  withWorkshopLocation,
  ATTENDANCE_RADIUS_LIMITS,
  checkoutReminderDue,
  CHECKOUT_REMINDER_DELAY_MINUTES,
  checkInGate,
  resolveAttendanceRules as resolveRulesForGate,
  isWorkedUnmarked,
  ATTENDANCE_DEFAULTS,
  atMinuteOf,
  earlyLeaveMinutesFor,
  isAttendanceTracked,
  isoWeekdayOf,
  judgeLocation,
  locationRejection,
  lateMinutesFor,
  minuteOfDayOf,
  resolveAttendanceRules,
  attendancePaysOfficeFrom,
  resolveDayState,
  resolveSchedule,
  hasOwnHours,
  isLocationBound,
  sanitizeUserSchedule,
  isOpenCheckIn,
  arrivalWorkDate,
  kioskStep,
  kioskConfirmDirection,
  trackingStartDate,
  workDateOf,
  type AttendanceDayInput,
  isCheckoutMistake,
  workedMinutes,
} from './attendance-rules';

const schedule = resolveSchedule(ATTENDANCE_DEFAULTS); // 09:00–18:00, 10 daq., du–sha
const MONDAY = '2026-10-12';
const SUNDAY = '2026-10-18';
/** Toshkent vaqti bo'yicha shu kunning soat:daqiqasi. */
const at = (date: string, h: number, m = 0) => atMinuteOf(date, h * 60 + m);

describe('davomat qoidalari', () => {
  describe('sozlama', () => {
    it('bo‘sh sozlama — defaultlar', () => {
      expect(resolveAttendanceRules({})).toEqual(ATTENDANCE_DEFAULTS);
      // Ish haqiga ta'sir — faqat aniq `true` bilan.
      expect(resolveAttendanceRules({ paysWorkDay: 'yes' }).paysWorkDay).toBe(
        false,
      );
      expect(resolveAttendanceRules({ paysWorkDay: true }).paysWorkDay).toBe(
        true,
      );
      expect(resolveAttendanceRules(null)).toEqual(ATTENDANCE_DEFAULTS);
    });

    it('ikkala usul ham o‘chirilsa telefon qoladi — aks holda hech kim belgilay olmasdi', () => {
      const r = resolveAttendanceRules({
        methods: { phone: false, kiosk: false },
      });
      expect(r.methods).toEqual({ phone: true, kiosk: false });
    });

    it('faqat qurilma — telefon o‘chiq qoladi', () => {
      const r = resolveAttendanceRules({
        methods: { phone: false, kiosk: true },
      });
      expect(r.methods).toEqual({ phone: false, kiosk: true });
    });

    it('bema’ni qiymatlar tashlanadi, radius chegaraga qisiladi', () => {
      const r = resolveAttendanceRules({
        workStart: 5000,
        graceMinutes: 999,
        workDays: [0, 8, 'x'],
        location: { lat: 41.3, lng: 69.2, radius: 5 },
      });
      expect(r.workStart).toBe(ATTENDANCE_DEFAULTS.workStart);
      expect(r.graceMinutes).toBe(120);
      expect(r.workDays).toEqual(ATTENDANCE_DEFAULTS.workDays);
      expect(r.location?.radius).toBe(30);
    });

    it('(0, 0) nuqta sex joyi emas — brauzer joy bermagandagi qiymat', () => {
      expect(
        resolveAttendanceRules({ location: { lat: 0, lng: 0 } }).location,
      ).toBeNull();
    });

    it('xodim jadvali faqat berilgan maydonni almashtiradi', () => {
      const own = sanitizeUserSchedule({ workStart: 14 * 60, junk: 1 });
      expect(own).toEqual({ workStart: 14 * 60 });
      const s = resolveSchedule(ATTENDANCE_DEFAULTS, own);
      expect(s.workStart).toBe(14 * 60);
      expect(s.workEnd).toBe(ATTENDANCE_DEFAULTS.workEnd);
      expect(sanitizeUserSchedule({})).toBeNull();
      // Eslatma oldindan: standart 60, 0–240 oralig'iga qisiladi.
      expect(resolveAttendanceRules({}).reminderLeadMinutes).toBe(60);
      expect(resolveAttendanceRules({ reminderLeadMinutes: 0 }).reminderLeadMinutes).toBe(0);
      expect(resolveAttendanceRules({ reminderLeadMinutes: 999 }).reminderLeadMinutes).toBe(240);
      // Joy qoidasi — jadval emas: faqat shu saqlansa ish vaqti korxonaniki.
      expect(sanitizeUserSchedule({ location: 'free' })).toEqual({ location: 'free' });
      expect(sanitizeUserSchedule({ location: 'junk' })).toBeNull();
      expect(hasOwnHours({ location: 'free' })).toBe(false);
      expect(hasOwnHours({ workStart: 600 })).toBe(true);
      // Shaxsiy qoida lavozim sozlamasidan USTUN — ikkala tomonga.
      expect(isLocationBound('driver', ['driver'])).toBe(false);
      expect(isLocationBound('driver', ['driver'], 'checked')).toBe(true);
      expect(isLocationBound('operator', [], 'free')).toBe(false);
    });

    it('rahbardan va ozod qilingan xodimdan davomat so‘ralmaydi', () => {
      expect(isAttendanceTracked(UserRole.COMPANY_ADMIN)).toBe(false);
      expect(isAttendanceTracked(UserRole.WASHER)).toBe(true);
      expect(isAttendanceTracked(UserRole.WASHER, { exempt: true })).toBe(
        false,
      );
    });
  });

  describe('vaqt', () => {
    it('biznes kuni Toshkent bo‘yicha — UTC 20:00 allaqachon ertangi kun', () => {
      expect(workDateOf(new Date('2026-10-11T20:00:00Z'))).toBe(MONDAY);
      expect(minuteOfDayOf(new Date('2026-10-11T20:00:00Z'))).toBe(60);
      expect(isoWeekdayOf(MONDAY)).toBe(1);
      expect(isoWeekdayOf(SUNDAY)).toBe(7);
    });

    it('ruxsat ichida — vaqtida; undan o‘tsa ish BOSHIDAN sanaladi', () => {
      expect(lateMinutesFor(schedule, MONDAY, at(MONDAY, 8, 54))).toBe(0);
      expect(lateMinutesFor(schedule, MONDAY, at(MONDAY, 9, 10))).toBe(0);
      expect(lateMinutesFor(schedule, MONDAY, at(MONDAY, 9, 23))).toBe(23);
    });

    it('dam olish kunida kelgan odam kechikmagan', () => {
      expect(lateMinutesFor(schedule, SUNDAY, at(SUNDAY, 12))).toBe(0);
    });

    it('erta ketishda ham ruxsat bor: ichida — erta emas, undan ko‘p — to‘liq sanaladi', () => {
      expect(
        earlyLeaveMinutesFor(MONDAY, 540, 1080, at(MONDAY, 17, 52), 10),
      ).toBe(0);
      expect(
        earlyLeaveMinutesFor(MONDAY, 540, 1080, at(MONDAY, 16, 40), 10),
      ).toBe(80);
    });

    it('erta ketgan kun belgilanadi — kelgan, lekin ish oxirigacha qolmagan', () => {
      const v = resolveDayState({
        workDate: MONDAY,
        now: at(MONDAY, 17),
        schedule,
        trackedFrom: null,
        record: {
          checkInAt: at(MONDAY, 9),
          checkOutAt: at(MONDAY, 16, 40),
          lateMinutes: 0,
          earlyLeaveMinutes: 80,
          reviewStatus: 'none',
          absenceKind: null,
        },
      });
      expect(v).toMatchObject({ state: 'left', earlyLeave: true });
    });

    it('erta ketish; tungi smenada tugash ertasi kuni', () => {
      expect(earlyLeaveMinutesFor(MONDAY, 540, 1080, at(MONDAY, 17, 30))).toBe(
        30,
      );
      expect(earlyLeaveMinutesFor(MONDAY, 540, 1080, at(MONDAY, 18, 40))).toBe(
        0,
      );
      // 20:00–06:00: ertasi kuni 05:00 da ketgan — bir soat erta.
      expect(earlyLeaveMinutesFor(MONDAY, 1200, 360, at('2026-10-13', 5))).toBe(
        60,
      );
    });
  });

  describe('ochiq kelish (keyingi belgilash — ketishmi)', () => {
    const rec = (workDate: string, start = 540, end = 1080) => ({
      workDate,
      scheduledStart: start,
      scheduledEnd: end,
    });
    it('bugungi kelish ochiq', () => {
      expect(isOpenCheckIn(rec(MONDAY), at(MONDAY, 17))).toBe(true);
    });
    it('kechagi kunduzgi kelish ochiq EMAS — ertasi kuni bu yangi kelish', () => {
      // Kecha 14:00 da kelib ketishni unutgan; bugun 08:50 — «keldi».
      expect(isOpenCheckIn(rec('2026-10-11'), at(MONDAY, 8, 50))).toBe(false);
    });
    it('tungi smena ertalabgacha ochiq, keyin yopiladi', () => {
      const night = rec('2026-10-11', 1200, 360); // 20:00–06:00
      expect(isOpenCheckIn(night, at(MONDAY, 6, 30))).toBe(true);
      expect(isOpenCheckIn(night, at(MONDAY, 13))).toBe(false);
    });
  });

  describe('yarim tundan keyin kelish qaysi kunga (arrivalWorkDate)', () => {
    const SUNDAY = '2026-10-11';
    const DAY = { workStart: 540, workEnd: 1080 };
    const left = (checkOutAt: Date) => ({
      workDate: SUNDAY,
      checkOutAt,
      scheduledStart: 540,
      scheduledEnd: 1080,
      reviewStatus: 'none' as const,
    });
    const of = (now: Date, checkOutAt: Date) =>
      arrivalWorkDate({ schedule: DAY, now, yesterday: left(checkOutAt) });

    it('o‘sha tunda qaytgan — kechagi kun davom etadi', () => {
      expect(of(at(MONDAY, 0, 30), at(SUNDAY, 18))).toBe(SUNDAY);
    });
    it('18:00 da ketib 04:30 da kelgan — yangi kun', () => {
      expect(of(at(MONDAY, 4, 30), at(SUNDAY, 18))).toBe(MONDAY);
    });
    it('tungi smenaga kechikkan — o‘sha smena; keyingisi — bugun', () => {
      const night = { workStart: 1320, workEnd: 360 };
      const arrive = (now: Date) =>
        arrivalWorkDate({ schedule: night, now, yesterday: null });
      expect(arrive(at(MONDAY, 0, 15))).toBe(SUNDAY);
      expect(arrive(at(MONDAY, 21, 55))).toBe(MONDAY);
      // Sutkalik navbat (09:00–09:00): 08:50 — yangi navbat.
      expect(
        arrivalWorkDate({
          schedule: { workStart: 540, workEnd: 540 },
          now: at(MONDAY, 8, 50),
          yesterday: null,
        }),
      ).toBe(MONDAY);
    });
  });

  describe('bayram kunlari', () => {
    const rules = resolveAttendanceRules({
      holidays: [
        { date: '2026-10-12', name: 'Bayram' },
        { date: '2026-02-30', name: 'mavjud emas' },
        { date: 'x', name: 'yaroqsiz' },
        { date: '2026-10-12', name: 'takror' },
      ],
    });
    const s = resolveSchedule(rules);

    it('yaroqsiz va takror sana tashlanadi', () => {
      expect(rules.holidays).toEqual([{ date: '2026-10-12', name: 'takror' }]);
    });

    it('bayram kuni «kelmadi» emas, kelgan odam kechikmagan', () => {
      expect(
        resolveDayState({
          workDate: MONDAY,
          now: at(MONDAY, 12),
          schedule: s,
          trackedFrom: null,
          record: null,
        }).state,
      ).toBe('day_off');
      expect(lateMinutesFor(s, MONDAY, at(MONDAY, 11))).toBe(0);
    });
  });

  describe('joy', () => {
    const location = { lat: 41.3111, lng: 69.2797, radius: 150 };
    const near = { lat: 41.3115, lng: 69.2799, accuracy: 20 }; // ~50 m
    const far = { lat: 41.33, lng: 69.2797, accuracy: 20 }; // ~2 km

    it('sex joyi sozlanmagan — hech narsa tekshirilmaydi', () => {
      expect(
        judgeLocation({ location: null, role: UserRole.WASHER, geo: null })
          .reasons,
      ).toEqual([]);
    });

    it('doira ichida — joyida', () => {
      const r = judgeLocation({ location, role: UserRole.WASHER, geo: near });
      expect(r.reasons).toEqual([]);
      expect(r.distance).toBeLessThan(150);
    });

    it('uzoqda — sexdan tashqarida', () => {
      expect(
        judgeLocation({ location, role: UserRole.WASHER, geo: far }).reasons,
      ).toEqual(['outside_zone']);
    });

    it('joy berilmagan — ko‘rib chiqishga', () => {
      expect(
        judgeLocation({ location, role: UserRole.PACKAGER, geo: null }).reasons,
      ).toEqual(['no_location']);
    });

    it('doiradan biroz tashqarida, lekin GPS xatosi ichida — joyida', () => {
      const edge = { lat: 41.3127, lng: 69.2797, accuracy: 60 }; // ~178 m
      expect(
        judgeLocation({ location, role: UserRole.WASHER, geo: edge }).reasons,
      ).toEqual([]);
    });

    it('juda noaniq joy (kompyuter) aniqlik hisobiga «sexda» bo‘lib qolmaydi', () => {
      const vague = { ...far, accuracy: 5000 };
      expect(
        judgeLocation({ location, role: UserRole.OPERATOR, geo: vague })
          .reasons,
      ).toEqual(['low_accuracy']);
    });

    it('telefon aytgan xatolik faqat 50 m gacha xodim foydasiga', () => {
      // ~300 m uzoqda, «±180 m» — ilgari bu «joyida» bo'lib o'tardi.
      const loose = { lat: 41.3137, lng: 69.2797, accuracy: 180 };
      const r = judgeLocation({ location, role: UserRole.WASHER, geo: loose });
      expect(r.distance).toBeGreaterThan(location.radius + 50);
      expect(r.reasons).toEqual(['outside_zone']);
    });

    it('noaniq nuqta doira ICHIGA tushsa ham ishonchsiz', () => {
      const lucky = { lat: location.lat, lng: location.lng, accuracy: 900 };
      expect(
        judgeLocation({ location, role: UserRole.WASHER, geo: lucky }).reasons,
      ).toEqual(['low_accuracy']);
    });

    it('qat\'iy rejim: mos kelmasa RAD ETILADI va sababi aytiladi', () => {
      const reject = (reasons: Parameters<typeof locationRejection>[0]['reasons'], distance: number | null, accuracy: number | null) =>
        locationRejection({ mode: 'strict', reasons, distance, accuracy });
      expect(reject([], 20, 10)).toBeNull();
      expect(reject(['no_location'], null, null)).toContain('Joylashuv aniqlanmadi');
      expect(reject(['low_accuracy'], 300, 850)).toContain('±850 m');
      expect(reject(['outside_zone'], 350, 12)).toContain('350 m uzoqdasiz');
      expect(reject(['outside_zone'], 2400, 12)).toContain('2,4 km');
      // «Rahbar ko'rib chiqadi» rejimida rad etilmaydi.
      expect(
        locationRejection({ mode: 'review', reasons: ['outside_zone'], distance: 350, accuracy: 12 }),
      ).toBeNull();
      // Default — qat'iy; faqat aniq `review` yumshatadi.
      expect(resolveAttendanceRules({}).locationMode).toBe('strict');
      expect(resolveAttendanceRules({ locationMode: 'review' }).locationMode).toBe('review');
      expect(resolveAttendanceRules({ locationMode: 'x' }).locationMode).toBe('strict');
    });

    it('haydovchi va joyida yuvuvchi ham TEKSHIRILADI — ozod qilish faqat sozlamadan', () => {
      for (const role of [UserRole.DRIVER, UserRole.ON_SITE_WASHER]) {
        // Default: kodda qotirilgan istisno yo'q.
        expect(judgeLocation({ location, role, geo: far }).reasons).toEqual([
          'outside_zone',
        ]);
        // Korxona ozod qilgan bo'lsa — joy yoziladi, hukm qilinmaydi.
        const free = judgeLocation({ location, role, geo: far, freeRoles: [role] });
        expect(free.reasons).toEqual([]);
        expect(free.distance).toBeGreaterThan(1000);
      }
      expect(resolveAttendanceRules({}).locationFreeRoles).toEqual([]);
      // Noma'lum va ruxsat etilmagan lavozim (rahbar) tashlanadi.
      expect(
        resolveAttendanceRules({
          locationFreeRoles: ['driver', 'company_admin', 'x'],
        }).locationFreeRoles,
      ).toEqual(['driver']);
    });
  });

  describe('kun holati', () => {
    const base: AttendanceDayInput = {
      workDate: MONDAY,
      now: at(MONDAY, 12),
      schedule,
      trackedFrom: '2026-10-01',
      record: null,
    };
    const rec = (
      over: Partial<NonNullable<AttendanceDayInput['record']>> = {},
    ) => ({
      checkInAt: at(MONDAY, 8, 55),
      checkOutAt: null,
      lateMinutes: 0,
      reviewStatus: 'none' as const,
      absenceKind: null,
      ...over,
    });

    it('ish boshlanishidan oldin — «hali kelmagan», kelmagan EMAS', () => {
      expect(resolveDayState({ ...base, now: at(MONDAY, 8, 30) }).state).toBe(
        'not_yet',
      );
      expect(resolveDayState({ ...base, now: at(MONDAY, 9, 10) }).state).toBe(
        'not_yet',
      );
    });

    it('ruxsat o‘tgach belgilamagan — kelmagan', () => {
      expect(resolveDayState({ ...base, now: at(MONDAY, 9, 11) }).state).toBe(
        'absent',
      );
    });

    it('kelgan / kechikkan / ketgan', () => {
      expect(resolveDayState({ ...base, record: rec() })).toMatchObject({
        state: 'present',
        late: false,
      });
      expect(
        resolveDayState({ ...base, record: rec({ lateMinutes: 23 }) }).late,
      ).toBe(true);
      expect(
        resolveDayState({
          ...base,
          record: rec({ checkOutAt: at(MONDAY, 18) }),
        }).state,
      ).toBe('left');
    });

    it('rad etilgan yozuv hisobga kirmaydi', () => {
      expect(
        resolveDayState({ ...base, record: rec({ reviewStatus: 'rejected' }) })
          .state,
      ).toBe('absent');
    });

    it('joyi shubhali yozuv — kelgan, lekin qaror kutmoqda', () => {
      expect(
        resolveDayState({ ...base, record: rec({ reviewStatus: 'pending' }) }),
      ).toMatchObject({ state: 'present', review: true });
    });

    it('o‘tgan kunda ketish belgilanmagan — kun YO‘QOLMAYDI, belgi qo‘yiladi', () => {
      const v = resolveDayState({
        ...base,
        now: at('2026-10-13', 10),
        record: rec(),
      });
      expect(v).toMatchObject({ state: 'present', missingCheckout: true });
      expect(resolveDayState({ ...base, record: rec() }).missingCheckout).toBe(
        false,
      );
    });

    it('dam olish kuni kelmagan sanalmaydi; kelgan bo‘lsa — kelgan', () => {
      const sunday = { ...base, workDate: SUNDAY, now: at(SUNDAY, 15) };
      expect(resolveDayState(sunday).state).toBe('day_off');
      expect(
        resolveDayState({
          ...sunday,
          record: rec({ checkInAt: at(SUNDAY, 10) }),
        }).state,
      ).toBe('present');
    });

    it('sababli kun — kelmagan emas', () => {
      const absent = rec({ checkInAt: null, absenceKind: 'sick' });
      expect(resolveDayState({ ...base, record: absent }).state).toBe(
        'excused',
      );
      expect(
        resolveDayState({
          ...base,
          record: { ...absent, absenceKind: 'unexcused' },
        }).state,
      ).toBe('absent');
    });

    it('ish boshlangach yoqilgan kun sanalmaydi — jamoa «kelmagan» bo‘lib chiqmasin', () => {
      expect(trackingStartDate(at(MONDAY, 8), ATTENDANCE_DEFAULTS)).toBe(
        MONDAY,
      );
      expect(trackingStartDate(at(MONDAY, 10, 45), ATTENDANCE_DEFAULTS)).toBe(
        '2026-10-13',
      );
    });

    it('davomat yoqilishidan / ishga kirishdan oldingi kunlar sanalmaydi', () => {
      expect(
        resolveDayState({
          ...base,
          workDate: '2026-09-28',
          trackedFrom: '2026-10-01',
        }).state,
      ).toBe('none');
    });
  });
});

describe('qurilma qadami (kioskStep)', () => {
  // Toshkent = UTC+5: 09:00 → 04:00Z, ish 09:00–18:00.
  const at = (hhmm: string) => new Date(`2026-10-12T${hhmm}:00+05:00`);
  const open = (checkIn: string) => ({
    checkInAt: at(checkIn),
    workDate: '2026-10-12',
    scheduledStart: 9 * 60,
    scheduledEnd: 18 * 60,
    graceMinutes: 10,
  });

  it('kelmagan odam — kelish', () => {
    expect(
      kioskStep({
        open: null,
        lastCheckOutAt: null,
        repeatMinutes: 30,
        now: at('09:00'),
      }),
    ).toEqual({
      action: 'in',
    });
  });

  it('kelganidan keyin tez orada yana qarasa — HECH NARSA yozilmaydi', () => {
    expect(
      kioskStep({
        open: open('09:00'),
        lastCheckOutAt: null,
        repeatMinutes: 30,
        now: at('09:02'),
      }),
    ).toEqual({
      action: 'repeat',
      direction: 'in',
      at: at('09:00'),
      // Ketish tugmasi uchun: 18:00 gacha 8 soat 58 daqiqa.
      earlyMinutes: 538,
    });
  });

  it(`30 daqiqadan keyin — ketish, erta bo'lsa necha daqiqa`, () => {
    expect(
      kioskStep({
        open: open('09:00'),
        lastCheckOutAt: null,
        repeatMinutes: 30,
        now: at('12:00'),
      }),
    ).toEqual({
      action: 'out',
      earlyMinutes: 360,
    });
    expect(
      kioskStep({
        open: open('09:00'),
        lastCheckOutAt: null,
        repeatMinutes: 30,
        now: at('17:55'),
      }),
    ).toEqual({
      action: 'out',
      earlyMinutes: 0,
    });
  });

  it("oraliq korxona sozlamasidan: 5 daqiqa bo'lsa 09:10 da ketish", () => {
    expect(
      kioskStep({
        open: open('09:00'),
        lastCheckOutAt: null,
        repeatMinutes: 5,
        now: at('09:10'),
      }),
    ).toMatchObject({ action: 'out' });
    expect(resolveAttendanceRules({}).repeatMinutes).toBe(30);
    expect(resolveAttendanceRules({ repeatMinutes: 0 }).repeatMinutes).toBe(1);
    expect(resolveAttendanceRules({ repeatMinutes: 9999 }).repeatMinutes).toBe(
      240,
    );
  });

  it("ketganidan keyin tez orada yana qarasa — ketish bekor bo'lmaydi", () => {
    expect(
      kioskStep({
        open: null,
        lastCheckOutAt: at('18:00'),
        repeatMinutes: 30,
        now: at('18:05'),
      }),
    ).toEqual({
      action: 'repeat',
      direction: 'out',
      at: at('18:00'),
    });
    expect(
      kioskStep({
        open: null,
        lastCheckOutAt: at('13:00'),
        repeatMinutes: 30,
        now: at('14:00'),
      }),
    ).toEqual({
      action: 'in',
    });
  });
});

describe("qurilmada tasdiqlanadigan yo'nalish (kioskConfirmDirection)", () => {
  const t = new Date('2026-10-12T09:00:00+05:00');
  it("odatda — qadamning o'zi, so'ralgani e'tiborsiz", () => {
    expect(kioskConfirmDirection({ action: 'in' }, 'out')).toBe('in');
    expect(
      kioskConfirmDirection({ action: 'out', earlyMinutes: 0 }, 'in'),
    ).toBe('out');
  });
  it("yaqinda kelgan — faqat ATAYLAB bosilgan ketish o'tadi", () => {
    const step = {
      action: 'repeat' as const,
      direction: 'in' as const,
      at: t,
      earlyMinutes: 500,
    };
    expect(kioskConfirmDirection(step, undefined)).toBeNull();
    expect(kioskConfirmDirection(step, 'in')).toBeNull();
    expect(kioskConfirmDirection(step, 'out')).toBe('out');
  });
  it('yaqinda ketgan — hech narsa yozilmaydi', () => {
    const step = {
      action: 'repeat' as const,
      direction: 'out' as const,
      at: t,
    };
    expect(kioskConfirmDirection(step, 'in')).toBeNull();
    expect(kioskConfirmDirection(step, 'out')).toBeNull();
  });
});

describe('isWorkedUnmarked — belgilamasdan ishlagan', () => {
  it('faqat tizimda amal bo\'lsa va kelish yozilmagan bo\'lsa', () => {
    expect(isWorkedUnmarked('absent', true)).toBe(true);
    expect(isWorkedUnmarked('not_yet', true)).toBe(true);
    expect(isWorkedUnmarked('absent', false)).toBe(false);
    // Kelgani yozilgan, sababli yoki dam olish kuni — signal emas.
    expect(isWorkedUnmarked('present', true)).toBe(false);
    expect(isWorkedUnmarked('left', true)).toBe(false);
    expect(isWorkedUnmarked('excused', true)).toBe(false);
    expect(isWorkedUnmarked('day_off', true)).toBe(false);
  });
});

describe('checkInGate — kelmasdan ish boshlab bo\'lmaydi', () => {
  const rules = { requireCheckIn: true, checkInRoles: ['washer', 'packager'] };
  const base = {
    enabled: true,
    rules,
    role: 'washer',
    schedule: null,
    countedWorkDay: true,
    canCheckIn: true,
    open: false,
    checkedOutToday: false,
  };

  it('default O\'CHIQ — sozlanmagan korxonada hech kim to\'silmaydi', () => {
    const r = resolveRulesForGate({});
    expect(r.requireCheckIn).toBe(false);
    expect(r.checkInRoles).toEqual(['washer', 'packager']);
    expect(checkInGate({ ...base, rules: r })).toBeNull();
  });

  it('kelgani yozilmagan yuvuvchi to\'siladi, kelgani ochiq bo\'lsa — yo\'q', () => {
    expect(checkInGate(base)).toBe('not_checked_in');
    expect(checkInGate({ ...base, open: true })).toBeNull();
    expect(checkInGate({ ...base, checkedOutToday: true })).toBe('checked_out');
  });

  it('odam o\'zi yecha olmaydigan holatda to\'silmaydi', () => {
    // Yuzi kiritilmagan / model yo'q — belgilay olmaydi.
    expect(checkInGate({ ...base, canCheckIn: false })).toBeNull();
    // Dam olish, bayram, sanoq boshlanmagan kun.
    expect(checkInGate({ ...base, countedWorkDay: false })).toBeNull();
    // Shaxsan ozod.
    expect(checkInGate({ ...base, schedule: { exempt: true } })).toBeNull();
    // Ro'yxatda yo'q lavozim (default: haydovchi, joyida yuvuvchi).
    expect(checkInGate({ ...base, role: 'driver' })).toBeNull();
    expect(checkInGate({ ...base, enabled: false })).toBeNull();
  });

  it('faqat jismoniy ish lavozimlari tanlanadi', () => {
    const r = resolveRulesForGate({
      requireCheckIn: true,
      checkInRoles: ['washer', 'operator', 'cashier', 'driver', 'x'],
    });
    expect(r.checkInRoles).toEqual(['washer', 'driver']);
  });
});

describe('checkoutReminderDue — «Ketganingizni belgilang»', () => {
  const day = { workStart: 540, workEnd: 1080, checkedIn: true, checkedOut: false };
  it('ish tugaganidan 30 daqiqa keyin, undan oldin emas', () => {
    expect(CHECKOUT_REMINDER_DELAY_MINUTES).toBe(30);
    expect(checkoutReminderDue({ ...day, nowMinute: 1080 })).toBe(false);
    expect(checkoutReminderDue({ ...day, nowMinute: 1109 })).toBe(false);
    expect(checkoutReminderDue({ ...day, nowMinute: 1110 })).toBe(true);
    expect(checkoutReminderDue({ ...day, nowMinute: 1300 })).toBe(true);
  });
  it('kelmagan, allaqachon ketgan yoki tungi smenada — yo\'q', () => {
    expect(checkoutReminderDue({ ...day, nowMinute: 1200, checkedIn: false })).toBe(false);
    expect(checkoutReminderDue({ ...day, nowMinute: 1200, checkedOut: true })).toBe(false);
    expect(checkoutReminderDue({ workStart: 1200, workEnd: 360, checkedIn: true, checkedOut: false, nowMinute: 1430 })).toBe(false);
  });
});

describe('korxona nuqtasini almashtirish (withWorkshopLocation)', () => {
  it('radius va boshqa qoidalar saqlanadi', () => {
    const next = withWorkshopLocation(
      { workStart: 600, location: { lat: 41.3, lng: 69.2, radius: 400 } },
      { lat: 41.31, lng: 69.25 },
    );
    expect(next).toEqual({
      workStart: 600,
      location: { lat: 41.31, lng: 69.25, radius: 400 },
    });
  });

  it('avval joy bo‘lmasa — standart radius, boshqa kalit qo‘shilmaydi', () => {
    expect(withWorkshopLocation({}, { lat: 41.31, lng: 69.25 })).toEqual({
      location: { lat: 41.31, lng: 69.25, radius: ATTENDANCE_RADIUS_LIMITS.default },
    });
  });

  it('mijoz radius yuborsa ham davomat radiusi o‘zgarmaydi', () => {
    const next = withWorkshopLocation(
      { location: { lat: 41.3, lng: 69.2, radius: 400 } },
      { lat: 41.31, lng: 69.25, radius: 30 },
    );
    expect((next.location as { radius: number }).radius).toBe(400);
  });

  it('null va yaroqsiz nuqta joyni olib tashlaydi', () => {
    expect(withWorkshopLocation({ location: { lat: 41.3, lng: 69.2 } }, null).location).toBeNull();
    expect(withWorkshopLocation({}, { lat: 0, lng: 0 }).location).toBeNull();
  });
});

describe('kun ichidagi tanaffus', () => {
  const at = (hhmm: string) => new Date(`2026-11-02T${hhmm}:00+05:00`);

  it('qaytgan vaqt ishlangan vaqtga kirmaydi', () => {
    const breaks = [{ from: at('12:00').toISOString(), to: at('14:00').toISOString() }];
    expect(workedMinutes(at('09:00'), at('18:00'), breaks)).toBe(7 * 60);
    expect(workedMinutes(at('09:00'), at('18:00'))).toBe(9 * 60);
  });

  it('vaqt qo‘lda tuzatilsa kun tashqarisidagi tanaffus sanalmaydi', () => {
    const breaks = [{ from: at('12:00').toISOString(), to: at('14:00').toISOString() }];
    expect(workedMinutes(at('09:00'), at('13:00'), breaks)).toBe(3 * 60);
  });

  it('15 daqiqa ichida qaytish — xato bosilgan ketish', () => {
    expect(isCheckoutMistake(at('12:00'), at('12:10'))).toBe(true);
    expect(isCheckoutMistake(at('12:00'), at('12:20'))).toBe(false);
  });
});

describe('attendancePaysOfficeFrom — ofisda ish kuni faqat davomatdan', () => {
  const enabledAt = new Date('2026-11-02T03:00:00Z'); // 08:00 Toshkent
  const rules = resolveAttendanceRules({ paysWorkDay: true });
  const base = { enabled: true, enabledAt, rules };

  it('operator, menejer, kassir — sanoq kunidan davomat', () => {
    for (const role of [UserRole.OPERATOR, UserRole.MANAGER, UserRole.CASHIER]) {
      expect(attendancePaysOfficeFrom({ ...base, role })).toBe('2026-11-02');
    }
  });

  it('sex/maydon xodimi va rahbar — amal/ish yozuvi qoladi', () => {
    for (const role of [
      UserRole.WASHER,
      UserRole.PACKAGER,
      UserRole.DRIVER,
      UserRole.ON_SITE_WASHER,
      UserRole.COMPANY_ADMIN,
    ]) {
      expect(attendancePaysOfficeFrom({ ...base, role })).toBeNull();
    }
  });

  it('davomat yoki «Ish haqi» o‘chirgichi o‘chiq, xodim ozod — zaxira (amal)', () => {
    const role = UserRole.MANAGER;
    expect(attendancePaysOfficeFrom({ ...base, role, enabled: false })).toBeNull();
    expect(attendancePaysOfficeFrom({ ...base, role, enabledAt: null })).toBeNull();
    expect(
      attendancePaysOfficeFrom({
        ...base,
        role,
        rules: resolveAttendanceRules({ paysWorkDay: false }),
      }),
    ).toBeNull();
    expect(
      attendancePaysOfficeFrom({ ...base, role, schedule: { exempt: true } }),
    ).toBeNull();
  });
});
