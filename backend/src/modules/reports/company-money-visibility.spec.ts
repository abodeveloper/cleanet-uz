import { readFileSync } from 'fs';
import { join } from 'path';
import { UserRole } from '../../common/enums';
import {
  companyMoneyHidden,
  withoutCompanyMoney,
} from './company-money-visibility';

describe('korxona puli menejer va operatorga yopiq', () => {
  it('menejer va operatorga yopiq, rahbar va kassirga ochiq', () => {
    expect(companyMoneyHidden(UserRole.MANAGER)).toBe(true);
    expect(companyMoneyHidden(UserRole.OPERATOR)).toBe(true);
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

  it('murojaat natijalari: ichma-ich summa ham ketadi, shakli qoladi', () => {
    expect(
      withoutCompanyMoney({
        revenue: { current: 700, previous: 500 },
        sources: [{ source: 'call', total: 4, revenue: 700 }],
        lapsed: { total: 3, revenue: 200 },
      }),
    ).toEqual({
      moneyHidden: true,
      revenue: { current: 0, previous: 0 },
      sources: [{ source: 'call', total: 4, revenue: 0 }],
      lapsed: { total: 3, revenue: 0 },
    });
  });

  it('reklamasiz kelganlar va qaytarilganlar jami ham serverda yopiladi', () => {
    const read = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8');
    for (const f of [
      'marketing/marketing.controller.ts',
      'order-requests/order-requests.controller.ts',
      'ai-assistant/tools/assistant-team-tools.service.ts',
      'ai-assistant/tools/assistant-data-tools.service.ts',
    ]) {
      expect(read(f)).toContain('companyMoneyHidden(user.role)');
    }
  });

  it('menejer oladigan pulli hisobotlarning hammasi shu qoidadan o‘tadi', () => {
    const src = readFileSync(join(__dirname, 'reports.controller.ts'), 'utf8');
    for (const call of [
      'getDashboard()',
      'getOverview(query)',
      'getServicesReport(query)',
      'getCustomersReport(query)',
      'getOrdersReport(query)',
      'getWorkforce(query)',
      'getWorkforceDetail(workerId, query)',
      'getLeadResults(query)',
      'getLeadOperatorResults(userId, query)',
    ]) {
      const at = src.indexOf(`this.reportsService.${call}`);
      expect(at).toBeGreaterThan(0);
      expect(src.slice(at - 260, at)).toContain('withCompanyMoney(');
    }
  });

  it('xodimlar hisoboti: tushum ketadi, ish soni va xodim puli qoladi', () => {
    const r = withoutCompanyMoney({
      rows: [
        {
          orderCount: 77,
          revenueGenerated: '17238000.00',
          revenueDelivered: '8772000.00',
          paymentsAmount: '15606000.00',
          cashCollected: '321000.00',
          earned: '450000.00',
        },
      ],
      roleSummaries: {
        cashier: { paymentsRecorded: 85, amount: '15606000.00' },
      },
      scorecard: {
        kind: 'cashier',
        amount: '15606000.00',
        confirmedAmount: '15606000.00',
        byMethod: { cash: '15606000.00', click: '7000.00' },
      },
      cancelled: { count: 19, value: '3264000.00' },
      payBreakdown: { baseSegments: [{ amount: '2030000.00' }] },
    });
    expect(JSON.stringify(r)).not.toMatch(
      /17238000|8772000|15606000|321000|7000|3264000/,
    );
    expect(r).toMatchObject({
      rows: [{ orderCount: 77, earned: '450000.00' }],
      roleSummaries: { cashier: { paymentsRecorded: 85 } },
      cancelled: { count: 19 },
      // Maosh — alohida sozlama (`stripStaffPay`), bu yerda tegilmaydi.
      payBreakdown: { baseSegments: [{ amount: '2030000.00' }] },
    });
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
