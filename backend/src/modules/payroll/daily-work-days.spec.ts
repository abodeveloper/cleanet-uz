import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Kunlik asosiy ≠ buyurtma COMPLETED.
 * Guard: ish kuni manbalari va o‘zgaruvchidan ajratish yo‘qolmasin.
 */
describe('payroll daily work days', () => {
  const service = readFileSync(join(__dirname, 'payroll.service.ts'), 'utf8');

  it('kunlik kunlarni alohida yig‘adi', () => {
    expect(service).toContain('collectDailyActivityDays');
    expect(service).toContain('Kunlik asosiy — COMPLETED dan MUSTAQIL');
  });

  it('sex ish kuni work_log.completedAt dan', () => {
    expect(service).toContain('log.completedAt BETWEEN :from AND :to');
    expect(service).toMatch(/markDay\(log\.workerId,\s*log\.completedAt\)/);
  });

  it('o‘zgaruvchi haq endi order.completedAt bilan kun belgilamaydi', () => {
    expect(service).not.toMatch(/markDay\([^)]*completedAtByOrder/);
    expect(service).not.toContain('markDay(o.driverId, o.completedAt)');
    expect(service).not.toContain('markDay(o.operatorId, o.completedAt)');
  });

  it('haydovchi amal sanalari pickedUpAt / deliveredAt', () => {
    expect(service).toContain('o.pickedUpAt BETWEEN :from AND :to');
    expect(service).toContain('o.deliveredAt BETWEEN :from AND :to');
  });

  it('davomat kuni faqat QO‘SHADI va faqat korxona yoqqanda', () => {
    expect(service).toContain("(c.attendance_rules ->> 'paysWorkDay') = 'true'");
    expect(service).toContain('AND c.attendance_enabled');
    // Kun — ish kuni: tungi smenaga yarim tundan keyin kelgan kechagi kunda.
    expect(service).toMatch(/LEAST\(\s*a\.check_in_at,\s*\(\(a\.work_date \+ 1\)::timestamp AT TIME ZONE 'Asia\/Tashkent'\)/);
    // Rad etilgan va qaror kutayotgan belgilash pul bermaydi.
    expect(service).toContain("r.review_status IN ('none', 'approved')");
    expect(service).toContain('r.absence_kind IS NULL');
    expect(service).toContain("markDay(r.user_id, new Date(r.check_in_at), 'attendance')");
    // Davomat hech qayerda kunni olib tashlamaydi.
    expect(service).not.toMatch(/attendance_records[\s\S]{0,400}(unmark|deleteDay|\.delete\()/);
  });

  it('«Ish kunlari» kalendari ish haqi sanaydigan kunlarni AYNAN o\'sha funksiyadan oladi', () => {
    // Avval kalendar o'zicha hisoblardi: davomat bilan kelgan kun to'lanar-u
    // kalendarda chiqmasdi, kassir/rahbarda esa oyning HAMMA kuni chiqardi.
    const card = service.slice(service.indexOf('async getWorkerActivityDays('));
    expect(card).toMatch(
      /rates\.wageType === WageType\.DAILY && rates\.dailyRate > 0\) \{\s*await this\.collectDailyActivityDays\(/,
    );
    // Har kalendar kuni faqat «Har kuni» maoshda.
    expect(card).toContain('!hasWorkRates(worker.role) && rates.wageType === WageType.DAILY_FIXED');
    expect(service).toContain('markOfficeDay(r.actor, new Date(r.at))');
    expect(service).toContain("markDay(workerId, at, 'office')");
    // Ofisda davomat yoqilgan bo'lsa amal kun bermaydi.
    expect(service).toContain('attendancePaysOfficeFrom');
    expect(service).toContain("markDay(r.user_id, new Date(r.check_in_at), 'attendance')");
  });

  it('activity-days endpoint xodim kalendari uchun', () => {
    const controller = readFileSync(
      join(__dirname, 'payroll.controller.ts'),
      'utf8',
    );
    expect(controller).toContain('workers/:workerId/activity-days');
    expect(service).toContain('getWorkerActivityDays');
  });
});
