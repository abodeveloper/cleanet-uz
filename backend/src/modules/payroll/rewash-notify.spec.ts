import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Qayta yuvishda xodim PUL tomonini bilsin: qancha jarima, qancha ish haqi
 * qaytdi, oyning nechanchi qaytishi va limit. Ilgari xabar faqat «qayta
 * yuving» deyardi, pul esa «Hisobim» da qatorlar orasida yashirin edi.
 */
const read = (rel: string) => readFileSync(join(__dirname, rel), 'utf8');

describe('qayta yuvish — xodimga xabar', () => {
  it('qaytarish nuqtasi ushlanmani HODISA bo‘lib yozadi (navbat orqali, commitdan keyin)', () => {
    const support = read('../orders/order-support.service.ts');
    const fn = support.slice(support.indexOf('async markWorkCompletionsReturned('));
    expect(fn).toContain('OrderActivityType.REWASH_CHARGED');
    expect(fn).toContain('metadata: { workers }');
    // Raqamlar hisob funksiyalarining O'ZIDAN (commit bo'lmagan qatorni tinglovchi ko'rmaydi).
    expect(fn).toContain('const payBack = await this.payrollService.reverseWorkPayForReturn(');
    expect(fn).toContain('const charges = await this.rewashPenalty.chargeForItemReturn(');
  });

  it('router har xodimga shaxsiy xabar beradi — jarima / limit ichida / faqat ish haqi', () => {
    const router = read('../notifications/notification-router.service.ts');
    const branch = router.slice(router.indexOf('case OrderActivityType.REWASH_CHARGED'));
    for (const msg of ['rewash_charged', 'rewash_charged_free', 'rewash_charged_pay_only']) {
      expect(branch).toContain(`'${msg}'`);
    }
    // «Qayta yuving» vazifa xabaridan alohida — mavzusi «Ish haqi».
    expect(branch).toContain('NotificationCategory.PAYMENT');
  });

  it('qoida o‘zgarsa yoki bekor qilinsa — sex xodimlariga, kuchga kirishidan OLDIN', () => {
    const svc = read('rewash-rule.service.ts');
    const save = svc.slice(svc.indexOf('  async save('), svc.indexOf('  async cancelPending('));
    expect(save).toContain("this.notifyStaff(companyId, toResolvedRule(saved), { from, immediate }, actor, 'changed')");
    const cancel = svc.slice(svc.indexOf('  async cancelPending('));
    expect(cancel).toContain("'cancelled'");
    expect(svc).toContain('UserRole.WASHER');
    expect(svc).toContain('UserRole.PACKAGER');
    expect(svc).toContain('UserRole.ON_SITE_WASHER');
  });

  it('xodim o‘z holatini ko‘radi (`GET /payroll/rewash/me`), boshqalarnikini emas', () => {
    const ctrl = read('payroll.controller.ts');
    expect(ctrl).toContain("@Get('rewash/me')");
    const svc = read('rewash-overview.service.ts');
    const mine = svc.slice(svc.indexOf('  async mine('));
    expect(mine).toContain('charges: e.charges.filter((c) => c.workerId === workerId)');
  });
});
