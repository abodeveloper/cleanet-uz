import { DateRangePeriod } from '../../../common/dto/date-range-query.dto';
import { UserRole } from '../../../common/enums';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import {
  AssistantMarketingToolsService,
  reportPeriod,
} from './assistant-marketing-tools.service';

const user = (role: UserRole): AuthUser => ({
  sub: 'u1',
  userId: 'u1',
  role,
  companyId: 'c1',
  fullName: 'X',
});

describe('AssistantMarketingToolsService', () => {
  const report = jest.fn();
  const can = jest.fn();
  const listCampaigns = jest.fn();
  const complaints = { list: jest.fn(), counts: jest.fn(), stats: jest.fn() };
  const service = new AssistantMarketingToolsService(
    {
      overview: jest.fn().mockResolvedValue({
        balance: 45_000,
        serviceSmsPrice: 190,
        promoSmsPrice: 410,
        topupAvailable: true,
      }),
    } as never,
    {
      overview: jest.fn().mockResolvedValue({
        billing: 'included',
        limit: 300,
        used: 120,
        enabled: true,
        notSent: 4,
        noBalance: 0,
        promoConsents: 17,
      }),
    } as never,
    {
      list: jest.fn().mockResolvedValue([
        {
          id: 'p1',
          name: 'Bahor',
          code: 'BAHOR20',
          rewardType: 'percent',
          rewardValue: '20.00',
          status: 'active',
        },
      ]),
      report,
    } as never,
    {
      currentProgram: jest.fn().mockResolvedValue({ enabled: false }),
      summary: jest.fn().mockResolvedValue({}),
    } as never,
    complaints as never,
    { can } as never,
    { listCampaigns } as never,
    {
      query: () =>
        Promise.resolve([
          {
            id: 'e1',
            views: '40',
            clicks: '6',
            requests: '2',
            orders: '1',
            later: '0',
            sent: '30',
          },
        ]),
      getRepository: () => ({
        find: () =>
          Promise.resolve([
            {
              id: 'e1',
              title: 'Bayram ish kuni',
              body: '',
              status: 'published',
              startsAt: new Date('2026-01-01'),
              endsAt: null,
            },
          ]),
      }),
      manager: { query: () => Promise.resolve([]) },
    } as never,
  );

  it('reklama SMS: huquqsiz menejerga raqam berilmaydi', async () => {
    can.mockResolvedValue(false);
    const r = await service.run(user(UserRole.MANAGER), {
      name: 'sms_campaigns',
    });
    expect(r.summary).toContain('huquqi yo‘q');
    expect(listCampaigns).not.toHaveBeenCalled();
  });

  it('reklama SMS: kodsiz jo‘natmada buyurtma soni to‘qilmaydi', async () => {
    can.mockResolvedValue(true);
    const base = {
      text: 'Chegirma',
      status: 'sent',
      total: 10,
      sent: 9,
      delivered: 8,
      cost: '3700',
      startedAt: new Date('2026-12-20T07:00:00Z'),
    };
    listCampaigns.mockResolvedValue([
      { ...base, promo: { days: 14, orders: 3, revenue: 900000 } },
      { ...base, promo: null },
      { ...base, status: 'scheduled', promo: null },
    ]);
    const { summary } = await service.run(user(UserRole.COMPANY_ADMIN), {
      name: 'sms_campaigns',
    });
    const [, withCode, noCode, planned] = summary.split('\n');
    expect(withCode).toContain('3 ta buyurtma');
    expect(noCode).toContain('promokod yo‘q');
    expect(planned).not.toContain('yetib bordi');
  });

  it('e‘lon: ko‘rgan, bosgan va buyurtma', async () => {
    const { summary } = await service.run(user(UserRole.COMPANY_ADMIN), {
      name: 'announcements_report',
    });
    expect(summary).toContain('amalda');
    expect(summary).toContain('ko‘rgan 40');
    expect(summary).toContain('buyurtma 1');
  });

  it('SMS hisobi: balans va tarifdagi qoldiq', async () => {
    const r = await service.run(user(UserRole.COMPANY_ADMIN), {
      name: 'sms_account',
    });
    expect(r.summary).toContain('45 000');
    expect(r.summary).toContain('180 ta qoldi');
  });

  it('aksiya: huquqsiz xodimga raqam berilmaydi', async () => {
    can.mockResolvedValue(false);
    const r = await service.run(user(UserRole.OPERATOR), {
      name: 'promotions_report',
    });
    // Amaldagi shart mijozga aytiladi, natija raqamlari — yo'q.
    expect(r.summary).toContain('mijozga aytish mumkin');
    expect(r.summary).toContain('ochiq emas');
    expect(report).not.toHaveBeenCalled();
  });

  it('aksiya: operator tushumni ko‘rmaydi, rahbar ko‘radi', async () => {
    can.mockResolvedValue(true);
    report.mockResolvedValue({
      totals: { orders: 3, newCustomers: 1, discount: 50_000, revenue: null },
      rows: [],
    });
    await service.run(user(UserRole.OPERATOR), { name: 'promotions_report' });
    expect(report).toHaveBeenLastCalledWith('thisMonth', false);
    await service.run(user(UserRole.COMPANY_ADMIN), {
      name: 'promotions_report',
    });
    expect(report).toHaveBeenLastCalledWith('thisMonth', true);
  });

  it('shikoyat: buyurtma, sabab, mas’ul va muddat', async () => {
    complaints.counts.mockResolvedValue({ open: 1, unowned: 1 });
    complaints.list.mockResolvedValue([
      {
        createdAt: new Date(Date.now() - 50 * 3_600_000),
        reason: 'stain',
        owner: null,
        customer: { fullName: 'Kamola' },
        order: { id: 'o1', orderNumber: 9 },
      },
    ]);
    complaints.stats.mockResolvedValue({
      total: 2,
      resolved: 1,
      medianResolveHours: 5,
      reasons: [{ reason: 'unknown', count: 1 }],
    });
    const r = await service.run(user(UserRole.OPERATOR), {
      name: 'complaints_open',
    });
    expect(r.summary).toContain('24 soatdan oshgan 1 ta');
    expect(r.summary).toContain('dog‘ yoki hid ketmagan, 2 kundan beri');
    expect(r.links?.[0].href).toContain('o1');
  });

  it('davr sahifadagi variantlarga tushadi', () => {
    expect(reportPeriod(undefined)).toBe('thisMonth');
    expect(reportPeriod(DateRangePeriod.LAST_MONTH)).toBe('lastMonth');
    expect(reportPeriod(DateRangePeriod.LAST30)).toBe('last90');
  });
});
