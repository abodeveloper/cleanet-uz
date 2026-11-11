import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { hasRewashExposure } from '@/modules/payroll';

/**
 * Xodim o'z qayta yuvish holatini ko'radi — bosh sahifada va «Hisobim» da,
 * web va mobilda. Ilgari limit, qoida va kelgusi o'zgarish hech qayerda
 * ko'rinmasdi.
 */
const read = (rel: string) => readFileSync(join(__dirname, rel), 'utf8');

describe('«Qayta yuvish» — xodim kartasi', () => {
  it('jarima tushishi mumkin bo‘lgan rollarga', () => {
    for (const r of ['washer', 'packager', 'on_site_washer']) {
      expect(hasRewashExposure(r)).toBe(true);
    }
    for (const r of ['driver', 'operator', 'cashier', 'manager', 'company_admin']) {
      expect(hasRewashExposure(r)).toBe(false);
    }
  });

  it('bosh sahifada — bir qatorli «Bugun» xulosasi (web va mobil)', () => {
    for (const f of [
      '../../pages/dashboard/WasherDashboard.tsx',
      '../../pages/dashboard/PackagerDashboard.tsx',
      '../../pages/dashboard/OnSiteWasherDashboard.tsx',
      '../../../../mobile/src/features/dashboard/WasherDashboard.tsx',
      '../../../../mobile/src/features/dashboard/PackagerDashboard.tsx',
      '../../../../mobile/src/features/dashboard/OnSiteWasherDashboard.tsx',
    ]) {
      const src = read(f);
      expect(src).toContain('<MyTodayCard');
      // To'liq kartalar bosh sahifani to'ldirib yuborardi.
      expect(src).not.toContain('<MyRewashCard');
      expect(src).not.toContain('<IncentiveProgressCard');
    }
  });

  it('to‘liq karta — «Natijalarim → Qayta yuvish», «Hisobim» da bitta qator', () => {
    expect(read('../../pages/MyWorkPage.tsx')).toContain('<MyRewashCard');
    expect(read('../../../../mobile/app/(tabs)/my-work.tsx')).toContain('<MyRewashCard');
    expect(read('../../pages/me/MyAccountSelfPage.tsx')).toContain('<MyRewashCard compact');
    expect(read('../../../../mobile/app/my-account.tsx')).toContain('<MyRewashCard compact');
  });

  it('bildirishnoma qoidani foydalanuvchi tilida chizadi (xom kod emas)', () => {
    const render = read('../../modules/notifications/lib/render-notification.ts');
    expect(render).toContain('rewashRuleSentence(rule)');
    expect(render).toContain('params.penalty');
    expect(render).toContain('params.payBack');
  });
});
