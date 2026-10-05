import {
  OrderFulfillmentMode,
  OrderLogisticsMode,
  ServiceFulfillmentScope,
  UserRole,
  WorkLogRole,
} from '../enums';
import {
  buildReadiness,
  readinessSummary,
  READINESS_REVIEWABLE,
  type ReadinessInput,
  earnsUnitRate,
  isPayPlanConfigured,
  payPlanMissingMessage,
  requiredStaffRoleForOrder,
  requiresPayPlan,
  workRateMissingMessage,
} from './company-readiness';

describe('company-readiness — ishga tayyorlik qoidalari', () => {
  it('rahbar va platformadan ish haqi rejasi talab qilinmaydi', () => {
    expect(requiresPayPlan(UserRole.COMPANY_ADMIN)).toBe(false);
    expect(requiresPayPlan(UserRole.SUPER_ADMIN)).toBe(false);
    for (const role of [
      UserRole.MANAGER,
      UserRole.OPERATOR,
      UserRole.CASHIER,
      UserRole.DRIVER,
      UserRole.WASHER,
      UserRole.PACKAGER,
      UserRole.ON_SITE_WASHER,
    ]) {
      expect(requiresPayPlan(role)).toBe(true);
    }
  });

  it('reja faqat rahbar saqlaganda «sozlangan» (qator borligi yetmaydi)', () => {
    expect(isPayPlanConfigured(null)).toBe(false);
    // Xodim yaratilganda `syncPlanBase` yozgan qator — belgisiz.
    expect(isPayPlanConfigured({ configuredAt: null })).toBe(false);
    expect(isPayPlanConfigured({ configuredAt: new Date() })).toBe(true);
  });

  it('birlik tarifi faqat sex ishchisida va ish tarifi yoqilganda kerak', () => {
    expect(earnsUnitRate(UserRole.WASHER, null)).toBe(true);
    expect(earnsUnitRate(UserRole.PACKAGER, { workRatesEnabled: true })).toBe(
      true,
    );
    // «Faqat asosiy maosh» — xizmat tarifi 0 bo'lishi normal.
    expect(earnsUnitRate(UserRole.WASHER, { workRatesEnabled: false })).toBe(
      false,
    );
    expect(earnsUnitRate(UserRole.DRIVER, null)).toBe(false);
    expect(earnsUnitRate(UserRole.OPERATOR, null)).toBe(false);
  });

  it('buyurtmani faqat o‘sha rol bajara oladigan joyda xodim talab qilinadi', () => {
    expect(
      requiredStaffRoleForOrder(
        OrderFulfillmentMode.ON_SITE,
        OrderLogisticsMode.DRIVER,
      ),
    ).toBe(UserRole.ON_SITE_WASHER);
    expect(
      requiredStaffRoleForOrder(
        OrderFulfillmentMode.WORKSHOP,
        OrderLogisticsMode.DRIVER,
      ),
    ).toBe(UserRole.DRIVER);
    // Mijoz o'zi olib keladi — haydovchi kerak emas.
    expect(
      requiredStaffRoleForOrder(
        OrderFulfillmentMode.WORKSHOP,
        OrderLogisticsMode.CUSTOMER,
      ),
    ).toBeNull();
  });

  it('xabar nima yetishmasligini va qayerda tuzatilishini aytadi', () => {
    expect(payPlanMissingMessage('Bekzod', false)).toContain('«Bekzod»');
    expect(payPlanMissingMessage('Bekzod', false)).toContain(
      '«Ish haqi rejasi»',
    );
    expect(payPlanMissingMessage('Bekzod', true)).toMatch(/^Ish haqingiz/);
    const rate = workRateMissingMessage('Gilam', WorkLogRole.PACKAGER, 'Ali');
    expect(rate).toContain('«Gilam»');
    expect(rate).toContain('qadoqlash');
    expect(rate).toContain('«Xizmat stavkalari»');
  });
});

describe('buildReadiness — rahbar ro‘yxati', () => {
  const ready: ReadinessInput = {
    pricedServiceScopes: [ServiceFulfillmentScope.BOTH],
    onSiteInUse: true,
    unconfiguredStaff: [],
    servicesMissingRates: [],
    activeDrivers: 1,
    profile: { customerPhone: '+998', address: 'Toshkent' },
    cashPlacesWithoutOpening: 0,
    clickEnabled: false,
    customerBot: false,
    reviewed: { work_rules: {}, payroll_settings: {} },
  };
  const byKey = (input: ReadinessInput) =>
    Object.fromEntries(buildReadiness(input).map((i) => [i.key, i]));

  it('hammasi sozlangan korxona — to‘siq yo‘q, ixtiyoriylar progressga kirmaydi', () => {
    const items = buildReadiness(ready);
    const sum = readinessSummary(items);
    expect(sum.blockersLeft).toBe(0);
    expect(sum.done).toBe(sum.total);
    expect(
      items.filter((i) => i.level === 'optional').every((i) => !i.done),
    ).toBe(true);
  });

  it('joyida yuvish ishlatilmasa uning xizmati talab qilinmaydi', () => {
    const r = byKey({
      ...ready,
      onSiteInUse: false,
      pricedServiceScopes: [ServiceFulfillmentScope.WORKSHOP],
    });
    expect(r.services.done).toBe(true);
    const r2 = byKey({
      ...ready,
      pricedServiceScopes: [ServiceFulfillmentScope.WORKSHOP],
    });
    expect(r2.services.done).toBe(false);
    expect(r2.services.missing).toEqual(['on_site']);
  });

  it('to‘siqni «ko‘rib chiqdim» bilan yopib bo‘lmaydi', () => {
    const r = byKey({
      ...ready,
      unconfiguredStaff: ['Bekzod'],
      reviewed: { pay_plans: {}, services: {} },
    });
    expect(r.pay_plans.done).toBe(false);
    expect(r.pay_plans.missing).toEqual(['Bekzod']);
    for (const key of ['services', 'pay_plans', 'service_rates']) {
      expect(READINESS_REVIEWABLE).not.toContain(key);
    }
  });

  it('haydovchisiz korxona — ko‘rib chiqilsa yopiladi (mijoz o‘zi olib keladi)', () => {
    const r = byKey({ ...ready, activeDrivers: 0, reviewed: {} });
    expect(r.drivers.done).toBe(false);
    const r2 = byKey({ ...ready, activeDrivers: 0, reviewed: { drivers: {} } });
    expect(r2.drivers.done).toBe(true);
    expect(r2.drivers.reviewed).toBe(true);
  });

  it('boshlang‘ich qoldiq — son bilan', () => {
    const r = byKey({ ...ready, cashPlacesWithoutOpening: 2 });
    expect(r.opening_balance.done).toBe(false);
    expect(r.opening_balance.count).toBe(2);
  });
});
