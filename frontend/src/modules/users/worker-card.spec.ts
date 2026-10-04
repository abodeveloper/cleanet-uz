import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { canAccessRoute } from '@/lib/role-access';

const read = (rel: string) => readFileSync(join(__dirname, rel), 'utf8');

/**
 * Xodim kartasi (`/users/:id`) — bitta xodim = bitta sahifa: Profil | Hisob |
 * Natijalar. Kassir hisob va natijani, menejer faqat natijani ko'radi;
 * `/users` ro'yxati esa faqat rahbarda.
 */
describe('xodim kartasi', () => {
  const id = '/users/2609da9c-7305-434f-83d0-d6ec16448a30';

  it('kirish huquqi rolga qarab', () => {
    expect(canAccessRoute('company_admin', id)).toBe(true);
    expect(canAccessRoute('cashier', id)).toBe(true);
    expect(canAccessRoute('manager', id)).toBe(true);
    expect(canAccessRoute('operator', id)).toBe(false);
    expect(canAccessRoute('washer', id)).toBe(false);
    // Ro'yxat — faqat rahbar.
    expect(canAccessRoute('cashier', '/users')).toBe(false);
    expect(canAccessRoute('manager', '/users')).toBe(false);
  });

  it('hisob va natija — kartaning tablari, eski sahifalar yo‘naltiriladi', () => {
    const page = read('../../pages/UserDetailPage.tsx');
    expect(page).toContain('<EmployeeAccountPanel');
    expect(page).toContain('<WorkerResultsPanel');
    expect(read('../../pages/EmployeeAccountDetailPage.tsx')).toContain("next.set('tab', 'account')");
    expect(read('../../pages/reports/ReportsWorkerDetailPage.tsx')).toContain("next.set('tab', 'results')");
    // Natijalarda pul yo'q — u «Hisob» tabida.
    expect(read('../../components/reports/WorkerResultsPanel.tsx')).toContain('withPay={false}');
  });

  it('statistika: «ish yo‘q» holati kassir/operatorni yashirmaydi, menejer sex ishi grafikda', () => {
    const stats = read('../../components/reports/WorkerDetailStats.tsx');
    expect(stats).toContain('(isProduction || !!driverScorecard) &&');
    expect(stats).toContain("data.scorecard?.kind === 'washer' || data.scorecard?.kind === 'packager'");
  });

  it('xodim tahriri maosh maydonini yubormaydi (server 400 qaytarardi)', () => {
    const api = read('api/users.api.ts');
    const update = api.slice(api.indexOf('update: (id: string'), api.indexOf('setActive:'));
    expect(update).not.toMatch(/monthlySalary:/);
  });
});
