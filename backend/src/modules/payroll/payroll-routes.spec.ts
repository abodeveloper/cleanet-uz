import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Ish haqi ekranlari tayanadigan marshrutlar joyida turishi kerak.
 *
 * Jarimalar endpointlari olib tashlanganda `accounts`, `payday` va
 * `accounts/:workerId` ham tasodifan o'chib ketgan edi: `/payroll/accounts`
 * so'rovini `/payroll/:id` tutib olib, «invalid input syntax for type uuid»
 * bilan 500 qaytardi va «Xodim hisoblari» umuman ochilmay qoldi. Statik
 * marshrut `:id` dan OLDIN e'lon qilinishi ham shart (Nest tartib bo'yicha
 * moslaydi).
 */
describe('ish haqi marshrutlari', () => {
  const controller = readFileSync(join(__dirname, 'payroll.controller.ts'), 'utf8');
  const idRoute = controller.indexOf("@Get(':id')");

  it.each([
    "@Get('accounts')",
    "@Get('payday')",
    "@Get('accounts/:workerId')",
    "@Get('accounts/:workerId/statement')",
    "@Get('me/statement')",
  ])('%s bor va `:id` dan oldin', (route) => {
    const at = controller.indexOf(route);
    expect(at).toBeGreaterThan(-1);
    expect(idRoute).toBeGreaterThan(-1);
    expect(at).toBeLessThan(idRoute);
  });

  it('eski jarimalar endpointlari qaytib kelmaydi (jarima — hisob tarixida)', () => {
    expect(controller).not.toContain("@Get('me/penalties')");
    expect(controller).not.toContain("@Get('accounts/:workerId/penalties')");
  });
});
