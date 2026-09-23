import {
  computeBaseSegments,
  computeDailyBase,
  isMonthAligned,
  normalizeBaseEffectiveFrom,
  prorateMonthlyBase,
  type BaseDay,
} from './payroll-math';

/**
 * Guard: tarif DAVR O'RTASIDA o'zgarganda har kun O'Z tarifida hisoblanadi.
 *
 * Ilgari tarif versiyalanmasdi (`compensation_plans` — bitta joriy qator) va
 * butun davr OXIRGI tarif bilan hisoblanardi. 10-sentabrda 100 000 dan
 * 150 000 ga oshirilgan kunlik xodim 1–19 davri uchun 19 kunning hammasini
 * 150 000 dan olardi — 450 000 ortiqcha. Tarif pasaytirilganda esa xodim
 * allaqachon ishlab bo'lgan kunlari uchun kam olardi.
 */
function days(
  spec: { from: number; to: number; rate: number; worked?: boolean }[],
  wageType: 'daily' | 'monthly',
): BaseDay[] {
  const out: BaseDay[] = [];
  for (const s of spec) {
    for (let d = s.from; d <= s.to; d += 1) {
      out.push({
        key: `2026-09-${String(d).padStart(2, '0')}`,
        wageType,
        baseMonthly: wageType === 'monthly' ? s.rate : 0,
        dailyRate: wageType === 'daily' ? s.rate : 0,
        worked: s.worked ?? true,
      });
    }
  }
  return out;
}

describe('asosiy haq — tarif tarixi', () => {
  describe('kunlik', () => {
    it('o‘rtada oshirilgan tarif: har kun o‘z tarifida', () => {
      const res = computeBaseSegments({
        days: days(
          [
            { from: 1, to: 9, rate: 100_000 },
            { from: 10, to: 19, rate: 150_000 },
          ],
          'daily',
        ),
      });

      // 100 000 × 9 + 150 000 × 10
      expect(res.amount).toBe(2_400_000);
      // Eski (xato) xatti-harakat 150 000 × 19 = 2 850 000 edi.
      expect(res.amount).not.toBe(2_850_000);

      expect(res.segments).toEqual([
        {
          from: '2026-09-01',
          to: '2026-09-09',
          wageType: 'daily',
          rate: 100_000,
          days: 9,
          amount: 900_000,
        },
        {
          from: '2026-09-10',
          to: '2026-09-19',
          wageType: 'daily',
          rate: 150_000,
          days: 10,
          amount: 1_500_000,
        },
      ]);
    });

    it('tarif PASAYTIRILSA eski kunlar eski tarifda qoladi', () => {
      const res = computeBaseSegments({
        days: days(
          [
            { from: 1, to: 9, rate: 150_000 },
            { from: 10, to: 19, rate: 100_000 },
          ],
          'daily',
        ),
      });
      // 150 000 × 9 + 100 000 × 10 = 2 350 000
      expect(res.amount).toBe(2_350_000);
      expect(res.amount).toBeGreaterThan(computeDailyBase(100_000, 19));
    });

    it('faqat ISHLANGAN kunlar sanaladi', () => {
      const res = computeBaseSegments({
        days: days(
          [
            { from: 1, to: 9, rate: 100_000, worked: false },
            { from: 10, to: 19, rate: 150_000 },
          ],
          'daily',
        ),
      });
      expect(res.amount).toBe(1_500_000);
      // Ishlanmagan bo'lak ro'yxatga KIRMAYDI — ekranda «100 000 × 0 kun»
      // degan bo'sh qator turmasin.
      expect(res.segments).toHaveLength(1);
      expect(res.segments[0]?.rate).toBe(150_000);
      expect(res.segments[0]?.days).toBe(10);
    });

    it('tarif o‘zgarmasa — eski formulaning aynan o‘zi', () => {
      const res = computeBaseSegments({
        days: days([{ from: 1, to: 19, rate: 150_000 }], 'daily'),
      });
      expect(res.amount).toBe(computeDailyBase(150_000, 19));
      expect(res.segments).toHaveLength(1);
    });
  });

  describe('oylik', () => {
    it('o‘rtada oshirilgan oklad bo‘laklarga bo‘linadi', () => {
      const res = computeBaseSegments({
        days: days(
          [
            { from: 1, to: 9, rate: 3_000_000 },
            { from: 10, to: 19, rate: 4_000_000 },
          ],
          'monthly',
        ),
      });
      // 3 000 000 × 9/30 + 4 000 000 × 10/30
      expect(res.amount).toBe(900_000 + 1_333_333); // butun so‘m
      // Eski xatti-harakat: 4 000 000 × 19/30 = 2 533 333.33
      expect(res.amount).toBeLessThan(2_533_333.33);
    });

    it('oklad o‘zgarmasa — eski formulaning aynan o‘zi', () => {
      const res = computeBaseSegments({
        days: days([{ from: 1, to: 19, rate: 3_000_000 }], 'monthly'),
      });
      expect(res.amount).toBe(
        prorateMonthlyBase({
          monthlySalary: 3_000_000,
          days: 19,
          daysInMonth: 30,
        }),
      );
    });
  });

  it('kunlikdan oylikka o‘tish ham bo‘lak sifatida ajraladi', () => {
    const res = computeBaseSegments({
      days: [
        ...days([{ from: 1, to: 9, rate: 100_000 }], 'daily'),
        ...days([{ from: 10, to: 19, rate: 3_000_000 }], 'monthly'),
      ],
    });
    expect(res.segments).toHaveLength(2);
    expect(res.segments[0]?.wageType).toBe('daily');
    expect(res.segments[1]?.wageType).toBe('monthly');
    expect(res.amount).toBe(900_000 + 1_000_000);
  });
});

/**
 * Guard: amal qilish sanasi TUR bo'yicha normallashtiriladi.
 *
 * Oylik oklad oy birligida o'lchanadi — uni «12-sentabrdan» o'zgartirish
 * amalda uchramaydi va oyni ikkiga bo'lib, mutanosiblash qoidasini
 * tushunib bo'lmas qilib qo'yardi. Kunlik tarif esa aynan kun bo'yicha.
 */
describe('amal qilish sanasi — tur bo‘yicha', () => {
  it('oylik: istalgan kun OY BOSHIGA keltiriladi', () => {
    expect(normalizeBaseEffectiveFrom('monthly', '2026-09-12')).toBe(
      '2026-09-01',
    );
    expect(normalizeBaseEffectiveFrom('monthly', '2026-09-30')).toBe(
      '2026-09-01',
    );
    // «Keyingi oydan» — o'sha oyning birinchi kuni.
    expect(normalizeBaseEffectiveFrom('monthly', '2026-10-15')).toBe(
      '2026-10-01',
    );
  });

  it('kunlik: kun O‘ZGARMAYDI', () => {
    expect(normalizeBaseEffectiveFrom('daily', '2026-09-12')).toBe(
      '2026-09-12',
    );
  });

  it('noto‘g‘ri shakl o‘zgartirilmaydi', () => {
    expect(normalizeBaseEffectiveFrom('monthly', 'salom')).toBe('salom');
  });

  /**
   * HAQ TURI o'zgarganda sana QISILMAYDI.
   *
   * Ilgari kalit faqat YANGI turga qarab oy boshiga keltirilardi: 23-sentabrda
   * kunlik xodimni oylikka o'tkazsangiz kalit `2026-09-01` bo'lar va 1–22
   * sentabrda KUNLIK ishlab topilgan haq tarixdan tushib qolardi — odam
   * ishlab bo'lgan puli bitta tugma bilan yo'qolardi.
   */
  it('kunlikdan oylikka o‘tishda kun saqlanadi (oy boshiga qisilmaydi)', () => {
    expect(normalizeBaseEffectiveFrom('monthly', '2026-09-23', 'daily')).toBe(
      '2026-09-23',
    );
    expect(normalizeBaseEffectiveFrom('monthly', '2026-09-23', 'none')).toBe(
      '2026-09-23',
    );
  });

  it('oklad SUMMASI o‘zgarganda esa avvalgidek oy boshiga', () => {
    expect(normalizeBaseEffectiveFrom('monthly', '2026-09-23', 'monthly')).toBe(
      '2026-09-01',
    );
  });
});

/**
 * Guard: oylik oklad HAR KALENDAR OY bo'yicha alohida mutanosiblanadi.
 *
 * Ilgari butun davr BOSHLANISH oyining uzunligi bilan hisoblanar va nisbat
 * 1 ga QISILARDI (`Math.min(days / daysInMonth, 1)`). Oqibati: ikki oylik
 * davr yopilganda xodim bitta oylik oklad olardi — bir oy puli yo'qolardi.
 */
describe('oylik oklad — oy chegarasi', () => {
  function monthDays(
    year: number,
    month: number,
    salary: number,
  ): BaseDay[] {
    const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const out: BaseDay[] = [];
    for (let d = 1; d <= last; d += 1) {
      out.push({
        key: `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
        wageType: 'monthly',
        baseMonthly: salary,
        dailyRate: 0,
        worked: true,
      });
    }
    return out;
  }

  it('ikki to‘liq oy — IKKI oylik oklad', () => {
    const res = computeBaseSegments({
      days: [
        ...monthDays(2026, 9, 3_000_000), // 30 kun
        ...monthDays(2026, 10, 3_000_000), // 31 kun
      ],
    });
    expect(res.amount).toBe(6_000_000);
    // Eski (xato) natija: 1 ga qisilib 3 000 000 chiqardi.
    expect(res.amount).not.toBe(3_000_000);
    expect(res.segments).toHaveLength(2);
  });

  it('har oy O‘Z uzunligiga mutanosib (30 va 31 kun aralashmaydi)', () => {
    // 25 sent – 5 okt: sentabrdan 6 kun (30 kunlik oy), oktabrdan 5 kun (31).
    const days: BaseDay[] = [
      ...monthDays(2026, 9, 3_000_000).slice(24),
      ...monthDays(2026, 10, 3_000_000).slice(0, 5),
    ];
    const res = computeBaseSegments({ days });
    const sep = prorateMonthlyBase({
      monthlySalary: 3_000_000,
      days: 6,
      daysInMonth: 30,
    });
    const oct = prorateMonthlyBase({
      monthlySalary: 3_000_000,
      days: 5,
      daysInMonth: 31,
    });
    expect(res.amount).toBe(sep + oct);
    expect(res.segments.map((x) => x.days)).toEqual([6, 5]);
  });

  it('bitta oy ichida — eski formulaning aynan o‘zi', () => {
    const res = computeBaseSegments({
      days: monthDays(2026, 9, 3_000_000).slice(0, 19),
    });
    expect(res.amount).toBe(
      prorateMonthlyBase({
        monthlySalary: 3_000_000,
        days: 19,
        daysInMonth: 30,
      }),
    );
    expect(res.segments).toHaveLength(1);
  });

  it('kunlik tarif oy chegarasida BO‘LINMAYDI', () => {
    const days: BaseDay[] = [
      ...monthDays(2026, 9, 0).slice(28).map((d) => ({
        ...d,
        wageType: 'daily',
        dailyRate: 100_000,
      })),
      ...monthDays(2026, 10, 0).slice(0, 2).map((d) => ({
        ...d,
        wageType: 'daily',
        dailyRate: 100_000,
      })),
    ];
    const res = computeBaseSegments({ days });
    // Kunlikda oy uzunligi ahamiyatsiz — bitta bo'lak, 4 kun.
    expect(res.segments).toHaveLength(1);
    expect(res.amount).toBe(400_000);
  });
});

/**
 * Guard: oylik guruh faqat OY chegarasida yopiladi.
 */
describe('oylik guruh — oy chegarasi', () => {
  it('to‘liq oy — ha', () => {
    expect(isMonthAligned('2026-09-01', '2026-09-30')).toBe(true);
    expect(isMonthAligned('2026-10-01', '2026-10-31')).toBe(true);
    expect(isMonthAligned('2026-02-01', '2026-02-28')).toBe(true);
    // Kabisa yili
    expect(isMonthAligned('2028-02-01', '2028-02-29')).toBe(true);
  });

  it('bir necha to‘liq oy ham — ha', () => {
    expect(isMonthAligned('2026-09-01', '2026-10-31')).toBe(true);
  });

  it('oy o‘rtasi — yo‘q', () => {
    expect(isMonthAligned('2026-09-01', '2026-09-19')).toBe(false);
    expect(isMonthAligned('2026-09-05', '2026-09-30')).toBe(false);
    expect(isMonthAligned('2026-02-01', '2026-02-29')).toBe(false);
  });
});

/**
 * Guard: «faqat ish» (`wage_type = none`) xodimida BAZA yo'q.
 *
 * Shundan kelib chiqadi: davr BOSHI ularning haqiga ta'sir qilmaydi —
 * pul butunlay o'zgaruvchi qismdan, u esa buyurtma yetkazilganda tushadi.
 * Shuning uchun ular kunlik xodimlar bilan bitta guruhda (istalgan oraliq)
 * yopilaveradi va alohida guruh talab qilmaydi.
 */
describe('«faqat ish» — bazasi yo‘q', () => {
  function noneDays(count: number): BaseDay[] {
    return Array.from({ length: count }, (_, i) => ({
      key: `2026-09-${String(i + 1).padStart(2, '0')}`,
      wageType: 'none',
      baseMonthly: 0,
      dailyRate: 0,
      worked: true,
    }));
  }

  it('baza 0 va bo‘lak yozilmaydi', () => {
    const res = computeBaseSegments({ days: noneDays(19) });
    expect(res.amount).toBe(0);
    expect(res.segments).toEqual([]);
  });

  it('oraliq uzunligi natijani O‘ZGARTIRMAYDI', () => {
    // Aynan shu sababdan ularni istalgan oraliqda yopish mumkin.
    expect(computeBaseSegments({ days: noneDays(3) }).amount).toBe(
      computeBaseSegments({ days: noneDays(30) }).amount,
    );
  });

  it('oklad/kunlik qiymati qolib ketgan bo‘lsa ham hisoblanmaydi', () => {
    // «Faqat ish» ga o'tkazilgan xodimda eski summalar tozalanadi, lekin
    // eski yozuvda qolib ketsa ham TUR hal qiladi.
    const days = noneDays(10).map((d) => ({
      ...d,
      baseMonthly: 3_000_000,
      dailyRate: 100_000,
    }));
    expect(computeBaseSegments({ days }).amount).toBe(0);
  });
});

/**
 * Guard: davr KUNLARI soni.
 *
 * Ilgari u `round((to − from) / kun) + 1` edi va `+1` ikkala chekka ham
 * YARIM TUNDA turishini nazarda tutardi. Chegara kun OXIRIGA
 * (23:59:59.999) qo'yilgach ayirma allaqachon oxirgi kunni qamraydi, ya'ni
 * `+1` ortiqcha: 1–30 sentabr ekranda «davr 31 kun / oy 30 kun» bo'lib
 * ko'rinardi.
 */
describe('davr kunlari soni', () => {
  const OFFSET = 5 * 3_600_000;
  const start = (y: number, m: number, d: number) =>
    new Date(Date.UTC(y, m, d, 0, 0, 0, 0) - OFFSET);
  const end = (y: number, m: number, d: number) =>
    new Date(Date.UTC(y, m, d, 23, 59, 59, 999) - OFFSET);

  /** Servisdagi `listUncoveredBusinessDays(from, to, [])` bilan bir xil. */
  function countDays(from: Date, to: Date): number {
    const key = (d: Date) =>
      new Date(d.getTime() + OFFSET).toISOString().slice(0, 10);
    const endKey = key(to);
    let n = 0;
    let cur = new Date(from.getTime() + OFFSET);
    for (;;) {
      if (cur.toISOString().slice(0, 10) > endKey) break;
      n += 1;
      cur = new Date(cur.getTime() + 86_400_000);
    }
    return n;
  }

  it.each([
    ['1–30 sentabr', start(2026, 8, 1), end(2026, 8, 30), 30],
    ['1–31 oktabr', start(2026, 9, 1), end(2026, 9, 31), 31],
    ['1–19 sentabr', start(2026, 8, 1), end(2026, 8, 19), 19],
    ['bitta kun', start(2026, 8, 20), end(2026, 8, 20), 1],
  ])('%s → %i kun', (_label, from, to, expected) => {
    expect(countDays(from as Date, to as Date)).toBe(expected);
    // Eski (xato) formula bittaga ko'p berardi.
    const old = Math.round(((to as Date).getTime() - (from as Date).getTime()) / 86_400_000) + 1;
    expect(old).toBe((expected as number) + 1);
  });
});
