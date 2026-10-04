import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Click webhook va cron so'rov kontekstisiz keladi, defter va buyurtma
 * jurnali esa korxonani kontekstdan oladi. Kontekst berilmasa onlayn
 * to'lov «Complete» da yiqilib Click'ka `UPDATE_FAILED` ketardi (Click
 * tranzaksiyani bekor qiladi), muddati o'tgan havolalar esa yopilmasdi.
 */
const src = readFileSync(join(__dirname, 'payments.service.ts'), 'utf8');
const body = (name: string) => {
  const start = src.indexOf(`async ${name}(`);
  const next = src.indexOf('\n  async ', start + 10);
  const nextPrivate = src.indexOf('\n  private async ', start + 10);
  const end = [next, nextPrivate].filter((i) => i > 0).sort((a, b) => a - b)[0];
  return src.slice(start, end);
};

describe('Click — fon yo‘llarida korxona konteksti', () => {
  it('webhook tasdig‘i to‘lov korxonasi kontekstida', () => {
    expect(body('confirmClickPayment')).toContain('this.withPaymentTenant(companyId,');
  });

  it('muddati o‘tgan havola va reconcile rad etishi ham kontekstda', () => {
    expect(body('expireStaleClickPayments')).toContain('this.withPaymentTenant(row.companyId');
    expect(body('reconcileStalePreparedClickPayments')).toContain(
      'this.withPaymentTenant(row.companyId',
    );
  });

  it('yordamchi mavjud kontekstni to‘lov korxonasi bilan almashtiradi', () => {
    const helper = src.slice(src.indexOf('private withPaymentTenant<T>('));
    expect(helper.slice(0, 600)).toContain('TenantContext.run(');
    expect(helper.slice(0, 600)).toContain('companyId }');
  });
});
