import { DateRangePeriod } from '../../../common/dto/date-range-query.dto';
import { UserRole } from '../../../common/enums';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { AssistantToolPlannerService } from './assistant-tool-planner.service';

describe('AssistantToolPlannerService', () => {
  const llm = { generateJson: jest.fn() };
  const cfg = {
    provider: 'gemini' as const,
    apiKey: 'key',
    model: 'gemini-3.6-flash',
    embed: null,
    speech: null,
    tts: null,
    keySource: 'platform' as const,
  };
  const service = new AssistantToolPlannerService(llm as never);

  const admin: AuthUser = {
    sub: 'u1',
    userId: 'u1',
    role: UserRole.COMPANY_ADMIN,
    companyId: 'c1',
    fullName: 'Admin',
  };
  const washer: AuthUser = { ...admin, role: UserRole.WASHER };

  const plan = (user: AuthUser, message: string, history = []) =>
    service.plan(message, user, cfg, history);

  const respond = (data: unknown) =>
    llm.generateJson.mockResolvedValue({ data, model: 'm', tried: ['m'] });

  beforeEach(() => jest.clearAllMocks());

  it('korxona konteksti yo‘q bo‘lsa ma’lumot so‘ramaydi', async () => {
    const result = await plan(
      { ...admin, companyId: null },
      'Qancha qarz bor?',
    );
    expect(result).toEqual({ needsData: false, tools: [] });
    expect(llm.generateJson).not.toHaveBeenCalled();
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

  it('«#2 ni kim qabul qilgan va qachon» — holat bilan birga TARIX ham oldindan', () => {
    const calls = service.seedCalls(
      '#2 buyurtmani kim qabul qilgan va qachon?',
      UserRole.COMPANY_ADMIN,
    );
    expect(calls.map((c) => c.name)).toEqual(
      expect.arrayContaining(['order_lookup', 'order_timeline']),
    );
    // Tarix so'ralmasa — faqat holat.
    expect(
      service
        .seedCalls('#2 buyurtma hozir qayerda?', UserRole.COMPANY_ADMIN)
        .map((c) => c.name),
    ).not.toContain('order_timeline');
  });

  it('grafik so‘ralsa grafik beradigan tool oldindan (mavzu bo‘yicha)', () => {
    const names = (q: string, role = UserRole.COMPANY_ADMIN) =>
      service.seedCalls(q, role).map((c) => c.name);
    expect(names('Bugungi buyurtmalarni grafikda ko‘rsat')).toContain(
      'kpi_trend',
    );
    expect(names('Xizmatlar bo‘yicha diagramma chizib ber')).toContain(
      'services_report',
    );
    expect(names('Xodimlar ishini grafikda ko‘rsat')).toContain(
      'staff_performance',
    );
    expect(names('Oxirgi 30 kun tushumi qancha?')).not.toContain('kpi_trend');
    // Ruxsatsiz rolga qo'shilmaydi.
    expect(names('grafik ko‘rsat', UserRole.WASHER)).not.toContain('kpi_trend');
  });

  it('«bo‘lim nega sekin» — sex tahlili oldindan, to‘rt tilda', () => {
    const names = (q: string, role = UserRole.COMPANY_ADMIN) =>
      service.seedCalls(q, role).map((c) => c.name);
    // Kartadagi «Savol berish» matnlari (`workshopBrief.askPrompt`).
    for (const q of [
      '«Nozik buyumlar» bo‘limida buyumlar nega uzoq kutyapti va nima qilsa tezlashadi?',
      'Sexda buyumlar nega uzoq kutyapti va nima qilsa tezlashadi?',
      '«Нозик» бўлимида буюмлар нега узоқ кутяпти ва нима қилса тезлашади?',
      'Почему на участке «Нозик» изделия долго ждут и как это ускорить?',
      'Сехда буюмлар нега узоқ кутяпти ва нима қилса тезлашади?',
      'Why do items wait so long in the “Nozik” wash line and how can we make it faster?',
    ]) {
      expect(names(q)).toEqual(['workshop_analysis']);
      expect(names(q, UserRole.OPERATOR)).toEqual(['workshop_analysis']);
      expect(names(q, UserRole.WASHER)).not.toContain('workshop_analysis');
    }
    expect(names('Sexda nechta buyum bor?')).toEqual([]);
    expect(names('№ 12 yuvishda nega uzoq turibdi?')).not.toContain(
      'workshop_analysis',
    );
    expect(names('Nega mijozlar kamaydi?')).not.toContain('workshop_analysis');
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

  describe('biznes tahlili savoli', () => {
    // Skrinshotdagi haqiqiy savol: reja modeli «nechta/qancha» topmay
    // needsData=false derdi va AI raqamsiz javob berardi.
    const question =
      'Sen menga tizim qanday ishlayotganligi haqida tuliq malumot berolasanmi qayerda kamchilik bulyabdi biznesda';

    it('model «kerak emas» desa ham salomatlik tekshiruvi qo‘shiladi', async () => {
      respond({ needsData: false, tools: [] });
      const result = await plan(admin, question);
      expect(result.needsData).toBe(true);
      expect(result.tools[0].name).toBe('business_health');
    });

    it('reja modeli yiqilganda ham ishlaydi', async () => {
      llm.generateJson.mockRejectedValue(new Error('kvota tugadi'));
      const result = await plan(admin, question);
      expect(result.tools.map((t) => t.name)).toContain('business_health');
    });

    it('ruxsati yo‘q rolga qo‘shilmaydi', async () => {
      respond({ needsData: false, tools: [] });
      const result = await plan(washer, question);
      expect(result.tools.map((t) => t.name)).not.toContain('business_health');
    });

    it('qo‘llanma savoli tahlilni ishga tushirmaydi', async () => {
      respond({ needsData: false, tools: [] });
      const result = await plan(admin, 'To‘lovda muammo bo‘lsa nima qilaman?');
      expect(result.needsData).toBe(false);
    });
  });

  describe('chuqurlashtirish (followUp)', () => {
    const healthResult = {
      name: 'business_health' as const,
      ok: true,
      summary: '1. [JIDDIY] kechikish',
      suggest: ['problem_orders' as const, 'cash_close_history' as const],
    };

    it('model yiqilsa ham natija taklif qilgan tool olinadi', async () => {
      llm.generateJson.mockRejectedValue(new Error('kvota tugadi'));
      const next = await service.followUp('kamchilik?', admin, cfg, [
        healthResult,
      ]);
      expect(next.map((t) => t.name)).toEqual([
        'problem_orders',
        'cash_close_history',
      ]);
    });

    it('model tanlovi qo‘shiladi, olingan tool qaytarilmaydi', async () => {
      respond({
        needsData: true,
        tools: [{ name: 'business_health' }, { name: 'rewash_breakdown' }],
      });
      const next = await service.followUp('kamchilik?', admin, cfg, [
        healthResult,
      ]);
      expect(next.map((t) => t.name)).toEqual([
        'problem_orders',
        'cash_close_history',
        'rewash_breakdown',
      ]);
    });

    it('rolga ruxsatsiz taklif tashlanadi', async () => {
      respond({ needsData: false, tools: [] });
      const manager = { ...admin, role: UserRole.MANAGER };
      const next = await service.followUp('kamchilik?', manager, cfg, [
        healthResult,
      ]);
      // Kassa tarixi — faqat rahbarga.
      expect(next.map((t) => t.name)).toEqual(['problem_orders']);
    });

    it('yiqilgan natijaning taklifi ishlatilmaydi', async () => {
      respond({ needsData: false, tools: [] });
      const next = await service.followUp('kamchilik?', admin, cfg, [
        { ...healthResult, ok: false },
      ]);
      expect(next).toEqual([]);
    });
  });

  describe('reja modeli javob bermaganda (kvota/timeout)', () => {
    beforeEach(() => {
      llm.generateJson.mockRejectedValue(new Error('kvota tugadi'));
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

    it('mashina joyi savolida vehicle_lookup zaxirasi ishlaydi', async () => {
      const result = await plan(
        admin,
        'Men labo mashinam qayerda hozir 85 A 650 AA raqamli',
      );
      expect(result.needsData).toBe(true);
      expect(result.tools[0]).toEqual({
        name: 'vehicle_lookup',
        params: { plateSearch: '85A650AA' },
      });
    });
  });

  it('model «qayerda = qo‘llanma» desa ham mashina raqami tool qo‘shadi', async () => {
    respond({ needsData: false, tools: [] });
    const result = await plan(
      admin,
      'Men labo mashinam qayerda hozir 85 A 650 AA raqamli',
    );
    expect(result.needsData).toBe(true);
    expect(result.tools.some((t) => t.name === 'vehicle_lookup')).toBe(true);
    expect(
      result.tools.find((t) => t.name === 'vehicle_lookup')?.params,
    ).toEqual({ plateSearch: '85A650AA' });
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
    const call = llm.generateJson.mock.calls[0][0];
    expect(call.userText).toContain('Bugungi kirim qancha?');
  });

  it('«yaratildimi?» — baza har doim tekshiriladi, tsex xodimiga berilmaydi', () => {
    const names = (q: string, role: UserRole) =>
      service.seedCalls(q, role).map((c) => c.name);
    expect(names('Buyurtma yaratildimi?', UserRole.COMPANY_ADMIN)).toContain(
      'my_recent_actions',
    );
    expect(names('tasdiqladim', UserRole.OPERATOR)).toContain(
      'my_recent_actions',
    );
    expect(names('Yaratildimi?', UserRole.WASHER)).toEqual([]);
    expect(names('Bugun tushum qancha?', UserRole.COMPANY_ADMIN)).not.toContain(
      'my_recent_actions',
    );
  });
});
