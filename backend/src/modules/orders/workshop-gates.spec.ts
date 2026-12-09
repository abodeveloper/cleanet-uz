import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Drift-guard: SEX BO'SHQICHLARI — quritish, topilmadi, ortiqcha, va'da.
 *
 * Happy path int testi yo'qligi sababli eng xavfli shoxlar manba
 * skani bilan ushlanadi: filtr/API ajralib ketsa, loss case ochilmasa
 * yoki va'da yangilanmasa — shu yerda qizil.
 */
describe('sex darvozalari — quritish, topilmadi, ortiqcha, va’da', () => {
  const read = (rel: string) => readFileSync(join(__dirname, rel), 'utf8');
  const workshop = read('order-workshop.service.ts');
  const query = read('order-query.service.ts');
  const orders = read('orders.service.ts');
  const intake = read('order-intake.service.ts');
  const controller = read('orders.controller.ts');

  it('qadoqlash boshlashda quritish darvozasi chaqiriladi', () => {
    const fn = workshop.slice(workshop.indexOf('async startPackaging'));
    expect(fn).toContain('await this.ensureDried(item, companyId)');
    // Quritish vaqti bitta qoidadan (`dryReadyAtOf`): yuvishda muzlatilgan
    // bo'lim vaqti, eski yozuvda korxona soati; 0 — kutilmaydi.
    expect(workshop).toContain('const readyAt = dryReadyAtOf(item, hours);');
    expect(workshop).toContain('if (!readyAt || readyAt.getTime() <= Date.now()) return;');
  });

  it('qadoqlash navbatida ham quritish filtri bor', () => {
    /*
     * Faqat startPackaging yetmaydi: ro'yxatda tursa odam ho'l buyumni
     * ochib, keyin xato olardi. Filtr va API BIR XIL soatni o'qiydi.
     */
    expect(query).toContain('async applyDryingFilter(');
    expect(query).toContain('COMPANY_TIMINGS.DRYING_HOURS');
    expect(query).toContain('await this.applyDryingFilter(');
    expect(workshop).toContain('COMPANY_TIMINGS.DRYING_HOURS');
  });

  it('sexdan berishda «topilmadi» darrov lost + ish ochadi', () => {
    const fn = orders.slice(orders.indexOf('async markItemMissingAtDispatch'));
    expect(fn).toContain('LossCaseKind.MISSING_AT_DISPATCH');
    expect(fn).toContain('this.lossCases.open(');
    expect(fn).toContain('OrderLifecycleStatus.LOST');
    expect(fn).toContain('COMPANY_ACTIONS.WAREHOUSE_DISPATCH');
    expect(controller).toContain('this.ordersService.markItemMissingAtDispatch');
    expect(controller).toContain(
      '@RequiresAction(COMPANY_ACTIONS.WAREHOUSE_DISPATCH)',
    );
  });

  it('qabulda ortiqcha buyum jurnalga tushadi', () => {
    const fn = intake.slice(intake.indexOf('async addItemsAtIntake'));
    expect(fn).toContain('ORDER_ITEM_EXTRA_ARRIVED');
    expect(fn).toContain('COMPANY_ACTIONS.INTAKE_CONFIRM');
    expect(fn).toContain('PENDING_INTAKE');
    expect(controller).toContain('this.intake.addItemsAtIntake');
  });

  it('qabuldan keyin va’da muddati yangilanadi', () => {
    expect(intake).toContain('async refreshPromiseAfterIntake(');
    // Kamida uch joy: confirmIntake, undoCompletePickup yo'li va
    // receiveCustomer — aks holda muddat null qolib kechikkan bo'lib
    // ko'rinardi.
    const hits = [...intake.matchAll(/refreshPromiseAfterIntake\(/g)];
    expect(hits.length).toBeGreaterThanOrEqual(3);
  });

  it('«Topildi» — LOSS_RESOLVE, chiqarish huquqi emas', () => {
    // Controllerda decorator markItemFound dan OLDIN turadi.
    const foundBlock = controller.slice(
      controller.lastIndexOf(
        '@RequiresAction',
        controller.indexOf('markItemFound'),
      ),
      controller.indexOf('markItemFound') + 80,
    );
    expect(foundBlock).toContain('COMPANY_ACTIONS.LOSS_RESOLVE');
    expect(foundBlock).not.toContain('ORDER_ITEM_REMOVE');
    expect(orders).toContain('COMPANY_ACTIONS.LOSS_RESOLVE');
  });
});