import {
  type VehicleViolationRow,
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
      'Bekzod Ergashev oxirgi 30 kunda 6 marta kechikdi (jami 2 soat 10 daqiqa), 2 kun sababsiz kelmadi',
    );
    expect(f.facts).toEqual(['Har safar o‘rtacha 22 daqiqa kech kelgan']);
    expect(f.severity).toBe('warning');
  });

  it('jamoa bo‘yicha ko‘paygan — hech kim ajralmasa ham', () => {
    const f = judgeAttendance({
      people: [],
      lateTotal: 12,
      prevLateTotal: 4,
    })!;
    expect(f.title).toBe(
      'Kechikishlar ko‘paydi: oxirgi 30 kunda 12 marta, undan oldingi 30 kunda 4 marta',
    );
    expect(f.facts[0]).toBe(
      'Hech kim alohida ajralib turmaydi — kechikish butun jamoada ko‘paygan',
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
      // Bitta xodim — ismi sarlavhada, dalilda takrorlanmaydi.
      'Oxirgi 30 kunda ishlagan 10 kunida kuniga o‘rtacha 4 ta buyum; boshqa yuvuvchilar kuniga 10 ta',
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
      judgeDriverPunctuality([
        { name: 'A', scheduled: 4, late: 4, avgLateMinutes: 90 },
      ]),
    ).toBeNull();
  });

  it('davr, nima va qancha kech — BITTA gapda', () => {
    const f = judgeDriverPunctuality([
      { name: 'Jasur Karimov', scheduled: 10, late: 6, avgLateMinutes: 100 },
    ])!;
    expect(f.severity).toBe('critical');
    expect(f.facts).toEqual([
      'Oxirgi 30 kunda vaqti kelishilgan 10 ta tashrifdan (olib ketish va yetkazish) 6 tasiga 1 soatdan ko‘p kech borgan (60%), o‘rtacha 1 soat 40 daqiqa kech',
    ]);
  });
});

const vehicle = (o: Partial<VehicleViolationRow>): VehicleViolationRow => ({
  title: 'Oq Labo · 85 A 142 AA',
  overspeed: 0,
  maxSpeedKmh: null,
  limitKmh: null,
  afterHours: 0,
  lastAfterHours: null,
  powerCut: 0,
  lastPowerCut: null,
  drivers: [],
  unassigned: 0,
  ...o,
});

describe('mashinalar', () => {
  it('bir-ikki tezlik oshishi — shovqin emas', () => {
    expect(
      judgeVehicleViolations([vehicle({ overspeed: 2, afterHours: 1 })]),
    ).toBeNull();
  });

  it('«8 marta tezlik oshgan» yetmaydi — chegara, eng yuqori tezlik, kim haydagan', () => {
    const f = judgeVehicleViolations([
      vehicle({
        overspeed: 8,
        maxSpeedKmh: 92.4,
        limitKmh: 70,
        drivers: [{ name: 'Jasur Karimov', count: 6 }],
        unassigned: 2,
      }),
    ])!;
    expect(f.title).toBe(
      'Oq Labo · 85 A 142 AA oxirgi 30 kunda 8 marta tezlikni oshirdi',
    );
    expect(f.facts).toEqual([
      '8 marta 70 km/soat chegarasidan oshgan, eng yuqori 92 km/soat',
      'Haydagan: Jasur Karimov (6 marta)',
      '2 tasida haydovchi tizimda belgilanmagan edi',
    ]);
    // Davr alohida qator bo'lib turmaydi.
    expect(f.facts.join(' ')).not.toMatch(/^Oxirgi 30 kun$/m);
  });

  it('tracker o‘chirilishi — qachon va nima degani', () => {
    const f = judgeVehicleViolations([
      vehicle({ powerCut: 1, lastPowerCut: '2026-10-19T09:05:00Z' }),
    ])!;
    expect(f.facts[0]).toBe(
      'Tracker 1 marta quvvatdan uzilgan, oxirgisi 19-oktabr 14:05 — kimdir o‘chirgan bo‘lishi mumkin',
    );
  });
});

describe('bir nechta mashina', () => {
  it('har mashinaga BITTA ixcham qator', () => {
    const f = judgeVehicleViolations([
      vehicle({
        overspeed: 8,
        maxSpeedKmh: 92,
        limitKmh: 70,
        drivers: [{ name: 'Jasur Karimov', count: 7 }],
      }),
      vehicle({ title: 'Damas · 01 D 101 MO', afterHours: 2 }),
    ])!;
    expect(f.facts).toEqual([
      'Oq Labo · 85 A 142 AA — 8 marta tezlik oshgan (eng yuqori 92 km/soat, chegara 70); ko‘pi Jasur Karimov haydaganda',
      'Damas · 01 D 101 MO — 2 marta ish vaqtidan tashqari yurgan',
    ]);
  });
});

describe('davr — gapning ichida, alohida qator emas', () => {
  it('hech bir topilmada yolg‘iz «Oxirgi 30 kun» qatori yo‘q', () => {
    const all = [
      judgeAttendance({
        people: [
          { name: 'A', lateCount: 6, lateMinutes: 60, absentDays: 0 },
          { name: 'B', lateCount: 0, lateMinutes: 0, absentDays: 0 },
          { name: 'C', lateCount: 0, lateMinutes: 0, absentDays: 0 },
        ],
        lateTotal: 6,
        prevLateTotal: 5,
      }),
      judgeProductivity([
        { name: 'A', role: 'w', roleLabel: 'Yuvuvchi', items: 100, days: 10 },
        { name: 'B', role: 'w', roleLabel: 'Yuvuvchi', items: 100, days: 10 },
        { name: 'C', role: 'w', roleLabel: 'Yuvuvchi', items: 30, days: 10 },
      ]),
      judgeDriverPunctuality([
        { name: 'A', scheduled: 10, late: 5, avgLateMinutes: 70 },
      ]),
      judgeVehicleViolations([vehicle({ overspeed: 5 })]),
    ];
    for (const f of all) {
      for (const fact of f!.facts) expect(fact).not.toMatch(/^Oxirgi \d+ kun$/);
    }
  });
});
