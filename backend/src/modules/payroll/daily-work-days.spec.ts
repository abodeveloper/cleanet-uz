import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Kunlik asosiy ≠ buyurtma COMPLETED.
 * Guard: ish kuni manbalari va o‘zgaruvchidan ajratish yo‘qolmasin.
 */
describe('payroll daily work days', () => {
  const service = readFileSync(
    join(__dirname, 'payroll.service.ts'),
    'utf8',
  );

  it('kunlik kunlarni alohida yig‘adi', () => {
    expect(service).toContain('collectDailyActivityDays');
    expect(service).toContain('Kunlik asosiy — COMPLETED dan MUSTAQIL');
  });

  it('sex ish kuni work_log.completedAt dan', () => {
    expect(service).toContain('log.completedAt BETWEEN :from AND :to');
    expect(service).toMatch(
      /markDay\(log\.workerId,\s*log\.completedAt\)/,
    );
  });

  it('o‘zgaruvchi haq endi order.completedAt bilan kun belgilamaydi', () => {
    expect(service).not.toMatch(
      /markDay\([^)]*completedAtByOrder/,
    );
    expect(service).not.toContain(
      'markDay(o.driverId, o.completedAt)',
    );
    expect(service).not.toContain(
      'markDay(o.operatorId, o.completedAt)',
    );
  });

  it('haydovchi amal sanalari pickedUpAt / deliveredAt', () => {
    expect(service).toContain('o.pickedUpAt BETWEEN :from AND :to');
    expect(service).toContain('o.deliveredAt BETWEEN :from AND :to');
  });

  it('activity-days endpoint xodim kalendari uchun', () => {
    const controller = readFileSync(
      join(__dirname, 'payroll.controller.ts'),
      'utf8',
    );
    expect(controller).toContain("workers/:workerId/activity-days");
    expect(service).toContain('getWorkerActivityDays');
  });
});
