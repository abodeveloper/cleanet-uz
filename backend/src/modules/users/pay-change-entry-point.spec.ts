import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Xodim rejasidagi PULGA tegadigan o'zgarish bitta eshikdan o'tadi.
 *
 * Ilgari ikkita yo'l bor edi va ikkinchisi jimgina noto'g'ri ishlardi:
 *
 *  - `PATCH /users/:id` dagi `monthlySalary` to'g'ridan-to'g'ri
 *    `compensation_plans.base_monthly` ni yozardi — tarif tarixi
 *    (`compensation_base_rates`) yozilmas, domain auditga tushmas va
 *    to'lanmagan ish haqi saqlanmas edi. Tarixi bor xodimda o'zgarish
 *    UMUMAN ishlamasdi (hisob eski timeline qiymatini olardi), tarixi
 *    yo'q xodimda esa butun ochiq oynaga retroaktiv tushardi.
 *  - ROL o'zgarganda (yuvuvchi → kassir) `resolveRates` yangi rolda
 *    `workRatesEnabled: false` qaytarar va to'lanmagan o'zgaruvchi haq
 *    qoldiqdan jimgina tushib ketardi.
 */
describe('ish haqi o‘zgarishining yagona eshigi', () => {
  const service = readFileSync(join(__dirname, 'users.service.ts'), 'utf8');
  const dto = readFileSync(join(__dirname, 'dto', 'user.dto.ts'), 'utf8');

  it('oklad `PATCH /users/:id` dan o‘zgarmaydi', () => {
    // DTO'da maydon yo'q — mobil/eski mijoz ham shu yo'ldan kira olmaydi.
    expect(dto).not.toContain('monthlySalary?: number');
    expect(service).not.toContain('user.monthlySalary = monthlySalary');
  });

  it('reja yaratish faqat `create` da qoladi', () => {
    const update = service.slice(
      service.indexOf('  async update('),
      service.indexOf('  private async syncPlanBase('),
    );
    expect(update).not.toContain('syncPlanBase');
  });

  it('rol ish tariflarini o‘chirsa — to‘lanmagan haq hisobga yoziladi', () => {
    expect(service).toContain('settleUnpaidWorkPay');
    const update = service.slice(
      service.indexOf('  async update('),
      service.indexOf('  private async syncPlanBase('),
    );
    expect(update).toContain('hasWorkRates(user.role)');
    expect(update).toContain('!hasWorkRates(dto.role)');
    // Settle ESKI rol bazada turganda chaqirilishi shart: aks holda
    // `resolveRates` allaqachon `workRatesEnabled: false` qaytarib,
    // settle 0 so'm topardi.
    expect(update.indexOf('settleUnpaidWorkPay')).toBeLessThan(
      update.indexOf('await this.userRepo.save(user)'),
    );
  });
});
