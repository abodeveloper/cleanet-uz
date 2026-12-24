import { DateRangePeriod } from '../../../common/dto/date-range-query.dto';
import { UserRole } from '../../../common/enums';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import {
  canOpenAssistantHref,
  collectAssistantLinks,
} from './assistant-nav-links';
import {
  areaOnly,
  cleanNote,
  countNames,
  formatMyAttendance,
  formatMyPay,
  formatMyRates,
  minutesText,
  type PayView,
  type RatesView,
} from './assistant-own-format';
import { isGuideOnlyQuestion, needsLiveData } from './assistant-guide-question';
import { OWN_QUESTIONS } from './assistant-own-questions';
import {
  AssistantOwnToolsService,
  OWN_TOOL_NAMES,
  payMonthOf,
} from './assistant-own-tools.service';
import { toolsForRole } from './assistant-tool.definitions';
import { AssistantToolPlannerService } from './assistant-tool-planner.service';
import { toolSpecsForRole } from './assistant-tool-schemas';

const FIELD = [
  UserRole.DRIVER,
  UserRole.WASHER,
  UserRole.PACKAGER,
  UserRole.ON_SITE_WASHER,
];
const OFFICE = [UserRole.OPERATOR, UserRole.MANAGER, UserRole.CASHIER];
const own = (role: UserRole) =>
  toolsForRole(role)
    .map((t) => t.name)
    .filter((n) => (OWN_TOOL_NAMES as readonly string[]).includes(n));

describe('xodimning o‘zi haqidagi tool’lar', () => {
  // Ro'yxat — endpoint'larning `@Roles` i bilan bir xil bo'lishi shart.
  it('har rol o‘z sahifalaridagini oladi, rahbarda ular yo‘q', () => {
    for (const role of [...FIELD, ...OFFICE]) {
      expect(own(role)).toEqual(
        expect.arrayContaining(['my_pay', 'my_rates', 'my_attendance']),
      );
    }
    for (const role of FIELD) expect(own(role)).toContain('my_tasks');
    for (const role of OFFICE) expect(own(role)).not.toContain('my_tasks');
    expect(own(UserRole.DRIVER)).toContain('my_vehicle');
    expect(own(UserRole.WASHER)).not.toContain('my_vehicle');
    expect(own(UserRole.DRIVER)).not.toContain('my_rewash');
    expect(own(UserRole.COMPANY_ADMIN)).toEqual([]);
  });

  it('sxemada boshqa odamni so‘rash imkoni yo‘q', () => {
    for (const role of [...FIELD, ...OFFICE]) {
      for (const spec of toolSpecsForRole(role)) {
        if (!(OWN_TOOL_NAMES as readonly string[]).includes(spec.name))
          continue;
        const keys = Object.keys(
          (spec.parameters as { properties: object }).properties,
        );
        expect(
          keys.filter((k) => !['period', 'dateFrom', 'dateTo'].includes(k)),
        ).toEqual([]);
      }
    }
  });

  it('model ism bersa ham maosh faqat so‘ragan odamniki', async () => {
    const getStatement = jest.fn().mockRejectedValue(new Error('stop'));
    const service = new AssistantOwnToolsService(
      {} as never,
      {} as never,
      { getStatement } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );
    const user = { userId: 'men', role: UserRole.WASHER } as AuthUser;
    await expect(
      service.run(user, {
        name: 'my_pay',
        params: { staffSearch: 'Umid', period: DateRangePeriod.LAST_MONTH },
      }),
    ).rejects.toThrow('stop');
    expect(getStatement).toHaveBeenCalledTimes(1);
    expect((getStatement.mock.calls as string[][])[0][0]).toBe('men');
  });

  it.each([
    ['maoshim qachon beriladi', 'my_pay'],
    ['Маошим қачон берилади?', 'my_pay'],
    ['avans oldimmi shu oy', 'my_pay'],
    ['моя зарплата за месяц', 'my_pay'],
    ['1 m2 gilam uchun qancha olaman', 'my_rates'],
    ['necha foiz olaman', 'my_rates'],
    ['bu oy necha marta kechikdim', 'my_attendance'],
    ['Бу ой неча марта кечикдим', 'my_attendance'],
    ['hozir nima qilay', 'my_tasks'],
    ['keyingi qayerga boraman', 'my_tasks'],
    ['куда ехать дальше', 'my_tasks'],
    ['qaysi mashinadaman', 'my_vehicle'],
    ['chiqimim tasdiqlandimi', 'my_expenses'],
  ])('«%s» → %s', async (q, tool) => {
    expect(needsLiveData(q)).toBe(true);
    // Model yiqilganda ham (kvota) savol o'z tool'iga boradi.
    const planner = new AssistantToolPlannerService({
      generateJson: jest.fn().mockRejectedValue(new Error('429')),
    } as never);
    const plan = await planner.plan(
      q,
      { userId: 'u', role: UserRole.DRIVER, companyId: 'c' } as AuthUser,
      {} as never,
    );
    expect(plan.tools.map((t) => t.name)).toContain(tool);
  });

  it('qo‘llanma va umumiy savol shaxsiyga aylanmaydi', () => {
    expect(isGuideOnlyQuestion('Avansni qanday beraman?')).toBe(true);
    for (const q of [
      'Xodimlarga qancha maosh to‘lashimiz kerak?',
      'Oxirgi oyda kim necha marta kechikdi?',
      'Bu oy kimga qancha maosh berildi?',
      'Labo mashinasi qayerda turibdi?',
      'Tasdiq kutayotgan chiqimlar bormi?',
    ]) {
      expect(OWN_QUESTIONS.filter(([re]) => re.test(q.toLowerCase()))).toEqual(
        [],
      );
    }
  });

  it('joyida yuvuvchi o‘z vazifalar sahifasini ochadi', () => {
    expect(canOpenAssistantHref(UserRole.ON_SITE_WASHER, '/tasks')).toBe(true);
    expect(canOpenAssistantHref(UserRole.WASHER, '/tasks')).toBe(false);
    const links = (role: UserRole) =>
      collectAssistantLinks({
        role,
        toolResults: [{ name: 'my_tasks', ok: true, summary: '' }],
      }).map((l) => l.label);
    expect(links(UserRole.ON_SITE_WASHER)).toEqual(['Mening vazifalarim']);
    expect(links(UserRole.DRIVER)).toEqual(['Hozir']);
    expect(links(UserRole.WASHER)).toEqual(['Yuvish']);
  });
});

describe('modelga beriladigan matn', () => {
  it('manzildan faqat hudud, izohdan telefon chiqmaydi', () => {
    expect(areaOnly('Chilonzor tumani, 9-kvartal, Bunyodkor 45, 12-uy')).toBe(
      'Chilonzor tumani, 9-kvartal, Bunyodkor',
    );
    expect(areaOnly('Yunusobod, Amir Temur ko‘chasi 108A, kv 7')).toBe(
      'Yunusobod, Amir Temur ko‘chasi',
    );
    expect(areaOnly(null)).toBe('');
    expect(cleanNote('Eshik kodi 45, tel +998 90 123-45-67')).toBe(
      'Eshik kodi 45, tel [raqam]',
    );
  });

  it('muddat va sanoq odamcha', () => {
    expect(minutesText(45)).toBe('45 daqiqa');
    expect(minutesText(100)).toBe('1 soat 40 daqiqa');
    expect(minutesText(128 * 60 + 30)).toBe('5 kun 8 soat');
    expect(countNames(['Gilam', 'Parda', 'Gilam'])).toBe(
      '2 ta Gilam, 1 ta Parda',
    );
  });

  const pay = (over: Partial<PayView> = {}): PayView => ({
    balance: 60_000,
    reimbursable: 0,
    period: { from: '2026-12-01', to: '2026-12-31' },
    totals: {
      earned: 500_000,
      salary: 0,
      bonus: 50_000,
      penalty: 30_000,
      expenses: 0,
      paid: 400_000,
      cancelledBonus: 0,
      cancelledPenalty: 30_000,
    },
    days: [{ day: '2026-12-10', rows: [{ kind: 'payout', amount: 400_000 }] }],
    pendingWork: null,
    payout: { nextDay: '2026-12-28', components: [] },
    ...over,
  });

  it('hisob: davr oxiri bugundan oshmaydi, bekor qilingan jarima sanalmaydi', () => {
    const text = formatMyPay(pay(), '2026-12-24');
    expect(text).toContain('2026-12-01 — 2026-12-24');
    expect(text).toContain("jarima 0 so'm");
    expect(text).toContain("2026-12-10: 400 000 so'm");
    expect(text).toContain('Keyingi to‘lov kuni: 2026-12-28');
    expect(formatMyPay(pay({ balance: -20_000 }), '2026-12-24')).toContain(
      "20 000 so'm ortiqcha olgansiz",
    );
  });

  it('tarif: ish haqi o‘chiq bo‘lsa va tarif yo‘q bo‘lsa aniq aytiladi', () => {
    const rates = (resolved: Partial<RatesView['resolved']>): RatesView => ({
      workerRole: 'washer',
      resolved: {
        wageType: 'none',
        baseMonthly: 0,
        dailyRate: 0,
        workRatesEnabled: true,
        driverPickupPercent: 0,
        driverDeliveryPercent: 0,
        driverPickupFee: 0,
        driverDeliveryFee: 0,
        operatorCommissionPercent: 0,
        operatorPerOrder: 0,
        operatorMinOrderAmount: 0,
        ...resolved,
      },
      serviceRates: [],
      workRates: [],
    });
    expect(formatMyRates(rates({}))).toContain('tarif hali belgilanmagan');
    expect(
      formatMyRates(
        rates({
          wageType: 'monthly',
          baseMonthly: 3e6,
          workRatesEnabled: false,
        }),
      ),
    ).toContain('alohida haq yozilmaydi');
  });

  it('davomat yuritilmasa kechikish 0 deb aytilmaydi', () => {
    const text = formatMyAttendance(
      { me: { tracked: false, enabled: false }, history: null },
      'shu oy',
    );
    expect(text).toContain('ma’lumot yo‘q');
    expect(text).not.toMatch(/\d/);
  });

  it('davr → oy', () => {
    expect(payMonthOf(undefined, '2027-01-05')).toBeUndefined();
    expect(
      payMonthOf({ period: DateRangePeriod.LAST_MONTH }, '2027-01-05'),
    ).toBe('2026-12');
    expect(payMonthOf({ dateFrom: '2026-11-03' }, '2027-01-05')).toBe(
      '2026-11',
    );
  });
});
