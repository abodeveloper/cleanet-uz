import {
  judgeAttendance,
  judgeDriverPunctuality,
  judgeProductivity,
  judgeVehicleViolations,
  minutesText,
} from './staff-health-rules';

describe('davomat', () => {
  it('hammasi joyida — jim', () => {
    expect(
      judgeAttendance({
        people: [{ name: 'A', lateCount: 2, lateMinutes: 20, absentDays: 1 }],
        lateTotal: 2,
        prevLateTotal: 2,
      }),
    ).toBeNull();
  });

  it('tez-tez kechikadigan xodim — ismi va jami vaqti bilan', () => {
    const f = judgeAttendance({
      people: [
        {
          name: 'Bekzod Ergashev',
          lateCount: 6,
          lateMinutes: 130,
          absentDays: 2,
        },
      ],
      lateTotal: 6,
      prevLateTotal: 4,
    })!;
    expect(f.title).toBe(
      'Bekzod Ergashev davomatda tez-tez kamchilik qilyapti',
    );
    expect(f.facts[0]).toBe(
      'Bekzod Ergashev — 6 marta kechikdi (jami 2 soat 10 daqiqa), 2 kun sababsiz kelmadi',
    );
    expect(f.severity).toBe('warning');
  });

  it('jamoa bo‘yicha ko‘paygan — hech kim ajralmasa ham', () => {
    const f = judgeAttendance({
      people: [],
      lateTotal: 12,
      prevLateTotal: 4,
    })!;
    expect(f.title).toBe(
      'Kechikishlar ko‘paydi: oxirgi 30 kunda 12 marta, undan oldin 4 marta',
    );
    expect(f.facts[0]).toBe(
      'Hech kim alohida ajralib turmaydi — jamoa bo‘yicha ko‘paygan',
    );
  });

  it('jamoaning ko‘pi «kelmagan» — odamlar emas, davomat yuritilmayapti', () => {
    const f = judgeAttendance({
      people: [
        { name: 'A', lateCount: 0, lateMinutes: 0, absentDays: 14 },
        { name: 'B', lateCount: 0, lateMinutes: 0, absentDays: 12 },
        { name: 'C', lateCount: 0, lateMinutes: 0, absentDays: 13 },
        { name: 'D', lateCount: 0, lateMinutes: 0, absentDays: 0 },
      ],
      lateTotal: 0,
      prevLateTotal: 0,
    })!;
    expect(f.title).toBe(
      'Davomat yuritilmayapti — 4 xodimdan 3 tasida ko‘p kun «kelmadi» turibdi',
    );
    expect(f.severity).toBe('warning');
    expect(f.facts.join(' ')).not.toContain('A —');
  });

  it('5 kun kelmagan — jiddiy', () => {
    expect(
      judgeAttendance({
        people: [
          { name: 'A', lateCount: 0, lateMinutes: 0, absentDays: 5 },
          { name: 'B', lateCount: 0, lateMinutes: 0, absentDays: 0 },
          { name: 'C', lateCount: 0, lateMinutes: 0, absentDays: 0 },
        ],
        lateTotal: 0,
        prevLateTotal: 0,
      })!.severity,
    ).toBe('critical');
  });

  it('daqiqa matni', () => {
    expect(minutesText(45)).toBe('45 daqiqa');
    expect(minutesText(120)).toBe('2 soat');
  });
});

describe('unumdorlik', () => {
  const w = (name: string, items: number, days = 10, role = 'washer') => ({
    name,
    role,
    roleLabel: role === 'washer' ? 'Yuvuvchi' : 'Qadoqlovchi',
    items,
    days,
  });

  it('o‘z lavozimidagi medianadan ikki baravar kam — signal', () => {
    const f = judgeProductivity([w('A', 100), w('B', 110), w('C', 40)])!;
    expect(f.title).toBe('C hamkasblaridan ancha kam ish bajaryapti');
    expect(f.facts[0]).toBe(
      'C (Yuvuvchi) — kuniga 4 ta buyum, odatda yuvuvchilar kuniga 10 ta',
    );
    expect(f.severity).toBe('warning');
  });

  it('hamkasb kam (2 kishi) yoki ish kuni oz — hukm yo‘q', () => {
    expect(judgeProductivity([w('A', 100), w('C', 10)])).toBeNull();
    expect(
      judgeProductivity([w('A', 100), w('B', 100), w('C', 2, 2)]),
    ).toBeNull();
  });

  it('boshqa lavozim bilan solishtirilmaydi', () => {
    expect(
      judgeProductivity([
        w('A', 100),
        w('B', 100),
        w('C', 100),
        w('P', 10, 10, 'packager'),
      ]),
    ).toBeNull();
  });
});

describe('haydovchi vaqti', () => {
  it('kichik namunada gapirilmaydi', () => {
    expect(
      judgeDriverPunctuality([{ name: 'A', scheduled: 4, late: 4 }]),
    ).toBeNull();
  });

  it('yarmidan ko‘pida kechikkan — jiddiy, foiz bilan', () => {
    const f = judgeDriverPunctuality([
      { name: 'Jasur Karimov', scheduled: 10, late: 6 },
    ])!;
    expect(f.severity).toBe('critical');
    expect(f.facts[0]).toBe(
      'Jasur Karimov — 10 ta kelishilgan tashrifdan 6 tasida 1 soatdan ko‘p kechikkan (60%)',
    );
  });
});

describe('mashinalar', () => {
  it('bir-ikki tezlik oshishi — shovqin emas', () => {
    expect(
      judgeVehicleViolations([
        { title: 'Damas', overspeed: 2, afterHours: 1, powerCut: 0 },
      ]),
    ).toBeNull();
  });

  it('tracker o‘chirilishi — darhol signal', () => {
    const f = judgeVehicleViolations([
      {
        title: 'Damas · 85 A 141 AA',
        overspeed: 0,
        afterHours: 0,
        powerCut: 1,
      },
    ])!;
    expect(f.facts[0]).toBe(
      'Damas · 85 A 141 AA — 1 marta tracker quvvatdan uzilgan',
    );
  });
});
