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
  READINESS_KEYS,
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
    activeCashiers: 1,
    profile: { customerPhone: '+998', address: 'Toshkent' },
    cashPlacesWithoutOpening: [],
    workshopLocation: true,
    clickEnabled: false,
    customerBot: false,
  };
  const byKey = (input: ReadinessInput) =>
    Object.fromEntries(buildReadiness(input).map((i) => [i.key, i]));

  it('hammasi sozlangan korxona — to‘siq yo‘q, ixtiyoriylar progressga kirmaydi', () => {
    const items = buildReadiness(ready);
    const sum = readinessSummary(items);
    expect(sum.blockersLeft).toBe(0);
    expect(sum.done).toBe(sum.total);
    expect(sum.total).toBe(items.filter((i) => i.level !== 'optional').length);
  });

  it('kassir yo‘q — TO‘SIQ: pulni faqat kassir qabul qiladi (kassa-model.md, 0-qoida)', () => {
    const r = byKey({ ...ready, activeCashiers: 0 });
    expect(r.cashier.level).toBe('blocker');
    expect(r.cashier.done).toBe(false);
    expect(readinessSummary(buildReadiness({ ...ready, activeCashiers: 0 })).blockersLeft).toBe(1);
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

  /**
   * «Sozlangan» ni FAQAT ma'lumot aytadi. Kirish tipida belgi/tasdiq uchun
   * maydonning o'zi yo'q — defaulti to'g'ri ishlaydigan sozlamalar (ish
   * qoidalari, ish haqi umumiy sozlamalari) esa ro'yxatda umuman turmaydi:
   * ularda «sozlanmagan» holati mavjud emas.
   */
  it('ro‘yxatda faqat bazadan aniq ko‘rinadigan bandlar', () => {
    expect([...READINESS_KEYS].sort()).toEqual(
      [
        'cashier',
        'services',
        'pay_plans',
        'service_rates',
        'profile',
        'opening_balance',
        'workshop_location',
        'drivers',
        'click',
        'customer_bot',
      ].sort(),
    );
    const r = byKey({
      ...ready,
      unconfiguredStaff: ['Bekzod'],
      profile: { customerPhone: '+998', address: null },
    });
    expect(r.pay_plans.done).toBe(false);
    expect(r.pay_plans.missing).toEqual(['Bekzod']);
    expect(r.profile.done).toBe(false);
    // Kiritilgan telefon «yetishmaydi» deb aytilmaydi.
    expect(r.profile.missing).toEqual(['address']);
  });

  it('sex nuqtasi ixtiyoriy — usiz ham korxona to‘liq tayyor', () => {
    const items = buildReadiness({ ...ready, workshopLocation: false });
    const loc = items.find((i) => i.key === 'workshop_location')!;
    expect(loc.level).toBe('optional');
    expect(loc.done).toBe(false);
    const sum = readinessSummary(items);
    expect(sum.done).toBe(sum.total);
  });

  it('haydovchi ixtiyoriy — mijoz o‘zi olib keladigan korxona to‘liq tayyor', () => {
    const items = buildReadiness({ ...ready, activeDrivers: 0 });
    const drivers = items.find((i) => i.key === 'drivers')!;
    expect(drivers.level).toBe('optional');
    expect(drivers.done).toBe(false);
    const sum = readinessSummary(items);
    expect(sum.done).toBe(sum.total);
  });

  it('boshlang‘ich pul — qaysi kassalar kiritilmagani bilan', () => {
    const r = byKey({
      ...ready,
      cashPlacesWithoutOpening: ['cash_drawer', 'owner_cash'],
    });
    expect(r.opening_balance.done).toBe(false);
    expect(r.opening_balance.count).toBe(2);
    expect(r.opening_balance.missing).toEqual(['cash_drawer', 'owner_cash']);
  });
});
