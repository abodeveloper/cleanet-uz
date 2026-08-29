import { DateRangePeriod } from '../../../common/dto/date-range-query.dto';
import { UserRole } from '../../../common/enums';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { AssistantToolPlannerService } from './assistant-tool-planner.service';

describe('AssistantToolPlannerService', () => {
  const gemini = { generateJson: jest.fn() };
  const service = new AssistantToolPlannerService(gemini as never);

  const admin: AuthUser = {
    sub: 'u1',
    userId: 'u1',
    role: UserRole.COMPANY_ADMIN,
    companyId: 'c1',
    fullName: 'Admin',
  };
  const washer: AuthUser = { ...admin, role: UserRole.WASHER };

  const plan = (user: AuthUser, message: string, history = []) =>
    service.plan(message, user, 'key', 'gemini-2.0-flash', history);

  const respond = (data: unknown) =>
    gemini.generateJson.mockResolvedValue({ data, model: 'm', tried: ['m'] });

  beforeEach(() => jest.clearAllMocks());

  it('korxona konteksti yo‘q bo‘lsa ma’lumot so‘ramaydi', async () => {
    const result = await plan(
      { ...admin, companyId: null },
      'Qancha qarz bor?',
    );
    expect(result).toEqual({ needsData: false, tools: [] });
    expect(gemini.generateJson).not.toHaveBeenCalled();
  });

  it('noma’lum tool nomini tashlab yuboradi', async () => {
    respond({ needsData: true, tools: [{ name: 'drop_all_tables' }] });
    const result = await plan(admin, 'Statistika ko‘rsat');
    expect(result).toEqual({ needsData: false, tools: [] });
  });

  it('yaroqsiz expenseStatus va period qiymatlarini olib tashlaydi', async () => {
    respond({
      needsData: true,
      tools: [
        {
          name: 'expenses_period',
          params: { period: 'kecha', expenseStatus: 'kutilmoqda' },
        },
      ],
    });
    const result = await plan(admin, 'Chiqimlar qancha?');
    expect(result.tools).toEqual([
      { name: 'expenses_period', params: undefined },
    ]);
  });

  it('yaroqli parametrlarni saqlaydi va limitni cheklaydi', async () => {
    respond({
      needsData: true,
      tools: [
        {
          name: 'debtors_top',
          params: {
            limit: 999,
            overdueOnly: true,
            period: DateRangePeriod.TODAY,
          },
        },
      ],
    });
    const result = await plan(admin, 'Eng katta qarzdorlar');
    expect(result.tools[0].params).toEqual({
      limit: 10,
      overdueOnly: true,
      period: DateRangePeriod.TODAY,
    });
  });

  it('savoldagi buyurtma raqami model taxminidan ustun turadi', async () => {
    respond({
      needsData: true,
      tools: [{ name: 'order_lookup', params: { orderRef: '999' } }],
    });
    const result = await plan(admin, '#452 buyurtma nima holatda?');
    expect(result.tools[0]).toEqual({
      name: 'order_lookup',
      params: { orderRef: '452' },
    });
  });

  it('rolga ruxsat etilmagan tool hint sifatida qo‘shilmaydi', async () => {
    respond({ needsData: false, tools: [] });
    const result = await plan(washer, 'Mijoz 998901234567 qarzi qancha?');
    expect(result.tools.some((t) => t.name === 'customer_lookup')).toBe(false);
  });

  describe('reja modeli javob bermaganda (kvota/timeout)', () => {
    beforeEach(() => {
      gemini.generateJson.mockRejectedValue(new Error('kvota tugadi'));
    });

    it('qarzdorlar savolida kalit so‘z zaxirasi ishlaydi', async () => {
      const result = await plan(
        admin,
        'Eng katta qarzdorlar kim, muddati o‘tganlari qancha?',
      );
      expect(result.needsData).toBe(true);
      expect(result.failed).toBe(true);
      expect(result.tools.map((t) => t.name)).toContain('debtors_summary');
    });

    it('zaxira ham rolni hurmat qiladi', async () => {
      const result = await plan(washer, 'Eng katta qarzdorlar kim?');
      expect(result.tools.map((t) => t.name)).not.toContain('debtors_top');
      expect(result.tools.map((t) => t.name)).not.toContain('debtors_summary');
    });

    it('mos kalit so‘z bo‘lmasa ma’lumot so‘ramaydi', async () => {
      const result = await plan(admin, 'Buyurtmani qanday yopaman?');
      expect(result.needsData).toBe(false);
      expect(result.failed).toBe(true);
    });

    it('buyurtma raqami zaxirada ham ushlanadi', async () => {
      const result = await plan(admin, '#452 qanday holatda?');
      expect(result.tools[0]).toEqual({
        name: 'order_lookup',
        params: { orderRef: '452' },
      });
    });
  });

  it('model ataylab «kerak emas» desa xato deb belgilanmaydi', async () => {
    respond({ needsData: false, tools: [] });
    const result = await plan(admin, 'Qarzni qanday yopaman?');
    expect(result.failed).toBeUndefined();
    expect(result.needsData).toBe(false);
  });

  it('oldingi suhbatni reja promptiga qo‘shadi', async () => {
    respond({ needsData: false, tools: [] });
    await plan(admin, 'Kechagisi-chi?', [
      { role: 'user', text: 'Bugungi kirim qancha?' },
    ] as never);
    const call = gemini.generateJson.mock.calls[0][0];
    expect(call.userText).toContain('Bugungi kirim qancha?');
  });
});
