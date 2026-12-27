import { readFileSync } from 'fs';
import { join } from 'path';
import { UserRole } from '../../common/enums';
import {
  companyMoneyHidden,
  withoutCompanyMoney,
} from './company-money-visibility';

describe('korxona puli menejerga yopiq', () => {
  it('faqat menejer lavozimiga', () => {
    expect(companyMoneyHidden(UserRole.MANAGER)).toBe(true);
    expect(companyMoneyHidden(UserRole.COMPANY_ADMIN)).toBe(false);
    expect(companyMoneyHidden(UserRole.CASHIER)).toBe(false);
  });

  it('pul ketadi, ish ko‘rsatkichlari qoladi, sana buzilmaydi', () => {
    const from = new Date('2026-12-01T00:00:00Z');
    const r = withoutCompanyMoney({
      from,
      kpi: {
        revenue: '5000000.00',
        profit: '1200000.00',
        margin: '24.0',
        avgCheck: '400000.00',
        orders: 16,
        newCustomers: 13,
      },
      trend: [{ day: '2026-12-25', revenue: '150000.00', orders: 6 }],
      topServices: [{ name: 'Gilam', revenue: '90000.00' }],
      byFulfillmentMode: {
        workshop: { created: 12, completedRevenue: '408000.00' },
      },
    });
    expect(JSON.stringify(r)).not.toMatch(
      /5000000|1200000|24\.0|400000|150000|90000|408000/,
    );
    expect(r).toMatchObject({
      moneyHidden: true,
      from,
      kpi: { orders: 16, newCustomers: 13 },
      trend: [{ orders: 6 }],
      byFulfillmentMode: { workshop: { created: 12 } },
    });
  });

  it('menejer oladigan pulli hisobotlarning hammasi shu qoidadan o‘tadi', () => {
    const src = readFileSync(join(__dirname, 'reports.controller.ts'), 'utf8');
    for (const call of [
      'getDashboard()',
      'getOverview(query)',
      'getServicesReport(query)',
      'getCustomersReport(query)',
    ]) {
      const at = src.indexOf(`this.reportsService.${call}`);
      expect(at).toBeGreaterThan(0);
      expect(src.slice(at - 260, at)).toContain('withCompanyMoney(');
    }
  });

  it('bosh sahifadagi «kecha shu vaqtda» kirimi ham menejerga chiqmaydi', () => {
    // Yashirish maydon NOMIGA qaraydi: `homeDay` pulni boshqa nom bilan bersa, bu yiqiladi.
    const r = withoutCompanyMoney({
      yesterday: { orders: 4, washed: 7, todayRevenue: '940000.00' },
    });
    expect(r.yesterday).toEqual({ orders: 4, washed: 7, todayRevenue: '0.00' });
    const service = readFileSync(join(__dirname, 'reports.service.ts'), 'utf8');
    expect(service).toMatch(/private async homeDay[\s\S]*todayRevenue: Number/);
  });
});
