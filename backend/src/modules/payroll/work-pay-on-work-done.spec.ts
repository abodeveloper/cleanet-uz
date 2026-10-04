import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Sex ishi (yuvish, qadoqlash, joyida yuvish) — ISH TUGAGAN kuni hisobga
 * tushadi, buyurtma yakunlanishini kutmaydi. Qayta yuvishga qaytsa o'sha
 * summa avtomatik jarima bo'lib ayiriladi. Haydovchi foizi va operator
 * komissiyasi esa buyurtma SUMMASIDAN — faqat yakunlanganda (operator
 * soxta buyurtma ochib bekor qilib pul yozib ololmasin).
 */
describe('sex ishi — ish tugagan kuni, qaytsa ayiriladi', () => {
  const read = (f: string) => readFileSync(join(__dirname, f), 'utf8');
  const service = read('payroll.service.ts');
  const support = read('../orders/order-support.service.ts');
  const slice = (start: string, end: string) =>
    service.slice(
      service.indexOf(start),
      service.indexOf(end, service.indexOf(start)),
    );

  it('hisob ish kuni bo‘yicha va buyurtma holatiga qaramaydi (bekor qilinganda ham)', () => {
    const logs = slice(
      '    // 1) Sex ishi',
      '    // 1b) Qayta yuvish jarimasi',
    );
    expect(logs).toContain("'log.completedAt BETWEEN :from AND :to'");
    expect(logs).not.toMatch(/ord\.status|ord\.completedAt/);
    // Qaytarilgani faqat teskari yozuvi bilan (eskilari hech qachon tushmagan).
    expect(logs).toContain('log.payReversalAdjustmentId IS NOT NULL');
  });

  it('qaytarish — o‘sha summa avtomatik jarima, hisob bilan bir qoidada', () => {
    const fn = slice('  async reverseWorkPayForReturn(', '\n  }\n');
    expect(fn).toContain('this.logMeasureAndEarn(');
    expect(fn).toContain('StaffPenaltyType.REWASH_PAY_BACK');
    expect(fn).toContain('payReversalAdjustmentId: adjustment.id');
    // Qaytarish YAGONA nuqtada ulanadi.
    expect(support).toMatch(
      /reverseWorkPayForReturn\([\s\S]*?chargeForItemReturn\(/,
    );
  });

  it('haydovchi va operator — faqat YAKUNLANGAN buyurtmadan', () => {
    for (const name of ['addDriverVariable', 'addOperatorVariable']) {
      const fn = slice(`  private async ${name}(`, '\n  }\n');
      expect(fn).toContain('status: OrderLifecycleStatus.COMPLETED');
    }
  });
});
