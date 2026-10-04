import {
  affordablePenaltyLines,
  computeAccountBalance,
  computeDailyBase,
  computeEarnedAmount,
  prorateMonthlyBase,
} from './payroll-math';

describe('payroll-math (golden)', () => {
  describe('computeEarnedAmount', () => {
    it('asosiy + ish − jarima', () => {
      expect(
        computeEarnedAmount({
          baseAmount: 1_000_000,
          variableAmount: 250_000,
          bonusAmount: 0,
          penaltyAmount: 50_000,
        }),
      ).toBe(1_200_000);
    });

    it('mukofot qo‘shiladi', () => {
      expect(
        computeEarnedAmount({
          baseAmount: 100,
          variableAmount: 0,
          bonusAmount: 50,
          penaltyAmount: 0,
        }),
      ).toBe(150);
    });

    it('jarima asosiy+ishdan katta bo‘lsa 0 (manfiy emas)', () => {
      expect(
        computeEarnedAmount({
          baseAmount: 10_000,
          variableAmount: 5_000,
          bonusAmount: 0,
          penaltyAmount: 100_000,
        }),
      ).toBe(0);
    });

    it('tiyinga yaxlitlaydi', () => {
      expect(
        computeEarnedAmount({
          baseAmount: 10.004,
          variableAmount: 0.004,
          bonusAmount: 0,
          penaltyAmount: 0,
        }),
      ).toBe(10.01);
    });
  });

  describe('prorateMonthlyBase — butun so‘m', () => {
    it('kunlarga bo‘lingan oklad tiyinsiz', () => {
      expect(
        prorateMonthlyBase({
          monthlySalary: 2_000_000,
          days: 5,
          daysInMonth: 30,
        }),
      ).toBe(333_333);
      expect(
        prorateMonthlyBase({
          monthlySalary: 2_000_000,
          days: 25,
          daysInMonth: 30,
        }),
      ).toBe(1_666_667);
    });
  });

  describe('computeDailyBase', () => {
    it('tarif × kun', () => {
      expect(computeDailyBase(150_000, 22)).toBe(3_300_000);
    });

    it('nol tarif yoki kun — 0', () => {
      expect(computeDailyBase(0, 10)).toBe(0);
      expect(computeDailyBase(100_000, 0)).toBe(0);
    });
  });

  describe('prorateMonthlyBase', () => {
    it('to‘liq oy — to‘liq oylik', () => {
      expect(
        prorateMonthlyBase({
          monthlySalary: 3_100_000,
          days: 31,
          daysInMonth: 31,
        }),
      ).toBe(3_100_000);
    });

    it('yarim oy — mutanosib', () => {
      expect(
        prorateMonthlyBase({
          monthlySalary: 3_000_000,
          days: 15,
          daysInMonth: 30,
        }),
      ).toBe(1_500_000);
    });

    it('oydan ortiq kun — oylikdan oshmaydi', () => {
      expect(
        prorateMonthlyBase({
          monthlySalary: 2_000_000,
          days: 40,
          daysInMonth: 30,
        }),
      ).toBe(2_000_000);
    });
  });

  describe('computeAccountBalance', () => {
    it('yopilgan − to‘langan = qoldiq', () => {
      expect(
        computeAccountBalance({
          accrued: 2_000_000,
          employeeExpenses: 0,
          paid: 500_000,
        }),
      ).toBe(1_500_000);
    });

    it('cho‘ntak chiqim qarzni oshiradi', () => {
      expect(
        computeAccountBalance({
          accrued: 1_000_000,
          employeeExpenses: 200_000,
          paid: 1_000_000,
        }),
      ).toBe(200_000);
    });

    it('ortiqcha to‘lov — manfiy (xodim qarzdor)', () => {
      expect(
        computeAccountBalance({
          accrued: 100_000,
          employeeExpenses: 0,
          paid: 250_000,
        }),
      ).toBe(-150_000);
    });

    it('faqat mukofot (accrued) naqd berilmasa korxona qarzdor', () => {
      // paidInCash=false: adjustment accrued ga kiradi, payment yo‘q
      expect(
        computeAccountBalance({
          accrued: 300_000,
          employeeExpenses: 0,
          paid: 0,
        }),
      ).toBe(300_000);
    });

    it('mukofot naqd (paidInCash): accrued + paid → qoldiq ~0', () => {
      expect(
        computeAccountBalance({
          accrued: 300_000,
          employeeExpenses: 0,
          paid: 300_000,
        }),
      ).toBe(0);
    });

    it('yopilmagan oraliqdagi haq qoldiqqa KIRADI', () => {
      // Kunlik xodim bugun ishladi, davr hali yopilmagan — kassir unga
      // shu kuni to'lashi kerak, ya'ni qoldiq 0 bo'lib turmasin.
      expect(
        computeAccountBalance({
          accrued: 0,
          pending: 180_000,
          employeeExpenses: 0,
          paid: 0,
        }),
      ).toBe(180_000);
    });

    it('jarima yopilmagan haqdan ayiriladi — manfiy ko‘rinmaydi', () => {
      // Jarima hodisa kunida `accrued` ga minus bo'lib tushadi. `pending`
      // formulaga kirmaganda 180 000 ishlagan odam «−20 000 qarzdor»
      // bo'lib ko'rinardi.
      expect(
        computeAccountBalance({
          accrued: -20_000,
          pending: 180_000,
          employeeExpenses: 0,
          paid: 0,
        }),
      ).toBe(160_000);
    });

    it('yopish qoldiqni o‘zgartirmaydi — pending accrued ga ko‘chadi', () => {
      const before = computeAccountBalance({
        accrued: 500_000,
        pending: 180_000,
        employeeExpenses: 0,
        paid: 0,
      });
      const after = computeAccountBalance({
        accrued: 680_000,
        pending: 0,
        employeeExpenses: 0,
        paid: 0,
      });
      expect(after).toBe(before);
    });

    it('pending berilmasa eski xatti-harakat (0)', () => {
      expect(
        computeAccountBalance({
          accrued: 100_000,
          employeeExpenses: 0,
          paid: 0,
        }),
      ).toBe(100_000);
    });
  });

  describe('affordablePenaltyLines', () => {
    const lines = [
      { workLogId: 'a', amount: 30_000 },
      { workLogId: 'b', amount: 30_000 },
      { workLogId: 'c', amount: 30_000 },
    ];

    it('ish haqi yetsa — hammasi ushlanadi', () => {
      expect(affordablePenaltyLines(150_000, lines)).toHaveLength(3);
    });

    it('yetmasa — sig‘gani ushlanadi, qolgani keyingi davrga', () => {
      // 70 000: ikkitasi (60 000) sig'adi, uchinchisiga 10 000 yetmaydi.
      const kept = affordablePenaltyLines(70_000, lines);
      expect(kept.map((l) => l.workLogId)).toEqual(['a', 'b']);
    });

    it('birinchi sig‘maganda TO‘XTAYDI — navbat buzilmaydi', () => {
      // 25 000 arzon qator oxirida tursa ham olinmaydi: aks holda eski
      // jarima yangisidan keyin qolib ketardi.
      const mixed = [
        { workLogId: 'eski', amount: 40_000 },
        { workLogId: 'arzon', amount: 5_000 },
      ];
      expect(affordablePenaltyLines(10_000, mixed)).toEqual([]);
    });

    it('ish haqi 0 yoki manfiy bo‘lsa — hech nima ushlanmaydi', () => {
      expect(affordablePenaltyLines(0, lines)).toEqual([]);
      expect(affordablePenaltyLines(-50_000, lines)).toEqual([]);
    });

    it('aniq teng kelsa — oxirgisi ham ushlanadi', () => {
      expect(affordablePenaltyLines(90_000, lines)).toHaveLength(3);
    });
  });
});
