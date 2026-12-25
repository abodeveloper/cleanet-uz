import { UserRole } from '../../../common/enums';
import {
  aiBudgetCrossed,
  aiLimitBlock,
  DEFAULT_AI_ROLE_LIMITS,
  personDailyLimit,
  resolveAiRoleLimits,
  sanitizeAiRoleLimits,
  personDailyScope,
  platformKeyFailureText,
  worksWithoutModel,
} from './ai-usage-rules';
import {
  type LlmPriceSettings,
  estimateCostUsd,
  priceFor,
  pricesAfterProviderChange,
} from './llm-pricing';
import {
  currentEmbedUsage,
  currentLlmUsage,
  estimateEmbedTokens,
  recordEmbedUsage,
  recordLlmUsage,
  withLlmMeter,
} from './llm-meter';

describe('AI sarfi chegaralari', () => {
  const zero = { userToday: 0, companyMonthUsd: 0 };
  const staff = {
    isOwner: false,
    personDaily: 15,
    monthlyUsd: 5,
  };
  const owner = { ...staff, isOwner: true, personDaily: 30 };

  it('chegaradan past — ruxsat', () => {
    expect(aiLimitBlock(staff, zero)).toBeNull();
  });

  it('xodimning o‘z chegarasi birinchi', () => {
    expect(
      aiLimitBlock(staff, { ...zero, userToday: 15, companyMonthUsd: 99 }),
    ).toBe('user_daily');
  });

  it('rol chegarasi 0 — shu rolga AI yo‘q', () => {
    expect(aiLimitBlock({ ...staff, personDaily: 0 }, zero)).toBe('role_off');
  });

  it('oylik hisob tugasa xodim to‘xtaydi', () => {
    expect(aiLimitBlock(staff, { ...zero, companyMonthUsd: 5.01 })).toBe(
      'company_monthly',
    );
  });

  it('rahbarni tugagan oylik hisob to‘smaydi', () => {
    expect(
      aiLimitBlock(owner, {
        userToday: 3,
        companyMonthUsd: 9999,
      }),
    ).toBeNull();
  });

  it('rahbar ham platformaning kunlik maksimumiga bo‘ysunadi', () => {
    // Narxi noma'lum modelda va o'z kalitida oylik $ ishlamaydi — faqat shu qoladi.
    expect(aiLimitBlock(owner, { ...zero, userToday: 30 })).toBe('user_daily');
  });

  it('0 — cheklanmagan (platforma raqamlari)', () => {
    expect(
      aiLimitBlock(
        {
          isOwner: false,
          personDaily: null,
          monthlyUsd: 0,
        },
        { userToday: 9999, companyMonthUsd: 9999 },
      ),
    ).toBeNull();
  });
});

describe('rol bo‘yicha chegara', () => {
  const roles = resolveAiRoleLimits({});

  it('defaultlar: menejerga ko‘p, sex va yo‘ldagilarga kam', () => {
    expect(roles[UserRole.MANAGER]).toBeGreaterThan(roles[UserRole.OPERATOR]);
    expect(roles[UserRole.OPERATOR]).toBeGreaterThan(roles[UserRole.DRIVER]);
  });

  it('rahbar rol chegarasiga kirmaydi — faqat platforma maksimumi', () => {
    expect(personDailyLimit(UserRole.COMPANY_ADMIN, roles, 30)).toBe(30);
    expect(personDailyLimit(UserRole.COMPANY_ADMIN, roles, 0)).toBeNull();
  });

  it('rol chegarasi platforma maksimumidan oshmaydi', () => {
    const big = resolveAiRoleLimits({ manager: 200 });
    expect(personDailyLimit(UserRole.MANAGER, big, 50)).toBe(50);
    expect(personDailyLimit(UserRole.MANAGER, big, 0)).toBe(200);
  });

  it('saqlashda faqat defaultdan farqi qoladi, noto‘g‘ri qiymat tashlanadi', () => {
    expect(
      sanitizeAiRoleLimits({
        manager: DEFAULT_AI_ROLE_LIMITS[UserRole.MANAGER],
        driver: 0,
        operator: -3,
        company_admin: 5,
        super_admin: 5,
        cashier: 'x',
      }),
    ).toEqual({ driver: 0 });
  });
});

describe('oylik hisob ogohlantirishi', () => {
  it('80% va 100% chegarasini KESIB o‘tganda bir marta', () => {
    expect(aiBudgetCrossed(3.9, 4.1, 5)).toBe('warn');
    expect(aiBudgetCrossed(4.1, 4.5, 5)).toBeNull();
    expect(aiBudgetCrossed(4.9, 5.1, 5)).toBe('exhausted');
    expect(aiBudgetCrossed(3, 6, 5)).toBe('exhausted');
    expect(aiBudgetCrossed(1, 9, 0)).toBeNull();
  });
});

describe('AI narxi — ish bo‘yicha', () => {
  const p1 = { inputPerM: 1, outputPerM: 2 };
  const p2 = { inputPerM: 0.3, outputPerM: 0.6 };
  const settings = (
    over: Partial<LlmPriceSettings> = {},
  ): LlmPriceSettings => ({
    chat: { provider: 'anthropic', price: null },
    embed: { model: 'gemini-embedding-001', price: null },
    speech: { model: 'gemini-3.6-flash', price: null },
    tts: { model: 'uz-UZ-MadinaNeural', price: null },
    ...over,
  });

  it('suhbat: Claude rasmiy jadvaldan; suhbat narxi undan ustun', () => {
    expect(priceFor('chat', 'claude-opus-5-5', null)).toEqual({
      inputPerM: 4,
      outputPerM: 20,
      cachedInputPerM: 0.4,
      cacheWritePerM: 5,
    });
    expect(
      priceFor(
        'chat',
        'claude-opus-5-5',
        settings({ chat: { provider: 'anthropic', price: p1 } }),
      ),
    ).toEqual({ ...p1, cachedInputPerM: 0.1, cacheWritePerM: 1.25 });
  });

  it('Gemini narxi qotirilmagan — sozlamasiz noma’lum', () => {
    expect(priceFor('chat', 'gemini-3.6-flash', null)).toBeNull();
    expect(
      estimateCostUsd({ inputTokens: 100, outputTokens: 100 }, null),
    ).toBeNull();
  });

  it('ovoz suhbat narxi bilan hisoblanmaydi (Claude asosiy, ovoz Gemini)', () => {
    const s = settings({ chat: { provider: 'anthropic', price: p1 } });
    // Ilgari ovoz Claude narxi bilan hisoblanardi.
    expect(priceFor('speech', 'gemini-3.6-flash', s)).toBeNull();
    expect(
      priceFor('speech', 'gemini-3.6-flash', {
        ...s,
        speech: { model: 'gemini-3.6-flash', price: p2 },
      }),
    ).toEqual(p2);
  });

  it('ovoz Gemini va suhbat ham Gemini bo‘lsa — ovoz narxi yo‘qda suhbat narxi', () => {
    const s = settings({ chat: { provider: 'gemini', price: p2 } });
    expect(priceFor('speech', 'gemini-3.6-flash', s)).toEqual(p2);
  });

  it('qidiruv narxi kiritilmagan, Gemini asosiy — suhbat narxi (taxmin)', () => {
    const s = settings({ chat: { provider: 'gemini', price: p2 } });
    expect(priceFor('embed', 'gemini-embedding-001', s)).toEqual(p2);
  });

  it('qidiruv — faqat aynan sozlangan model narxi', () => {
    const s = settings({
      embed: { model: 'Qwen/Qwen3-Embedding-8B', price: p2 },
    });
    expect(priceFor('embed', 'Qwen/Qwen3-Embedding-8B', s)).toEqual(p2);
    // Korxonaning o‘z boshqa modeli — narxsiz, boshqa narx olinmaydi.
    expect(priceFor('embed', 'gemini-embedding-001', s)).toBeNull();
  });

  it('korxonaning o‘z Claude kaliti — rasmiy jadval, platformaning Gemini narxi emas', () => {
    const s = settings({ chat: { provider: 'gemini', price: p2 } });
    expect(priceFor('chat', 'claude-sonnet-5', s)).toMatchObject({
      inputPerM: 2,
      outputPerM: 10,
    });
  });

  it('provayder almashsa suhbat narxi yangi modelga o‘tmaydi', () => {
    // Gemini → Claude: Gemini narxi ovozga (ovoz hamon Gemini’da).
    expect(
      pricesAfterProviderChange(
        { chat: p2, speech: null },
        'gemini',
        'anthropic',
        'gemini',
      ),
    ).toEqual({ chat: null, speech: p2 });
    // Ovoz narxi allaqachon bor — u saqlanadi.
    expect(
      pricesAfterProviderChange(
        { chat: p2, speech: p1 },
        'gemini',
        'deepinfra',
        'gemini',
      ),
    ).toEqual({ chat: null, speech: p1 });
    // Ovoz o‘chiq — Gemini narxi hech qayerga kerak emas.
    expect(
      pricesAfterProviderChange(
        { chat: p2, speech: null },
        'gemini',
        'anthropic',
        'off',
      ),
    ).toEqual({ chat: null, speech: null });
    // O‘zgarmagan — tegilmaydi.
    expect(
      pricesAfterProviderChange(
        { chat: p1, speech: p2 },
        'anthropic',
        'anthropic',
        'gemini',
      ),
    ).toEqual({ chat: p1, speech: p2 });
  });

  it('narx 1 mln token uchun', () => {
    expect(
      estimateCostUsd(
        { inputTokens: 10_000, outputTokens: 1_000 },
        { inputPerM: 4, outputPerM: 20 },
      ),
    ).toBeCloseTo(0.06, 6);
  });

  it('keshdan o‘qilgan va keshga yozilgan qism o‘z narxida', () => {
    // 10 000 kirishdan 8 000 keshdan, 1 000 keshga yozildi, 1 000 oddiy.
    const claude = priceFor('chat', 'claude-opus-5-5', null);
    expect(
      estimateCostUsd(
        {
          inputTokens: 10_000,
          outputTokens: 1_000,
          cachedInputTokens: 8_000,
          cacheWriteTokens: 1_000,
        },
        claude,
      ),
    ).toBeCloseTo((1_000 * 4 + 8_000 * 0.4 + 1_000 * 5 + 1_000 * 20) / 1e6, 8);
  });

  it('kesh narxi noma’lum — keshlangan qism oddiy kirish narxida (kam ko‘rinmaydi)', () => {
    expect(
      estimateCostUsd(
        { inputTokens: 10_000, outputTokens: 0, cachedInputTokens: 9_000 },
        { inputPerM: 1, outputPerM: 2 },
      ),
    ).toBeCloseTo(0.01, 8);
    expect(
      estimateCostUsd(
        { inputTokens: 10_000, outputTokens: 0, cachedInputTokens: 9_000 },
        { inputPerM: 1, outputPerM: 2, cachedInputPerM: 0.1 },
      ),
    ).toBeCloseTo((1_000 * 1 + 9_000 * 0.1) / 1e6, 8);
  });

  it('arzon token narxi (0.03 $/1M) nolga yaxlitlanmasin', () => {
    expect(
      estimateCostUsd(
        { inputTokens: 100_000, outputTokens: 20_000 },
        { inputPerM: 0.03, outputPerM: 0.03 },
      ),
    ).toBeCloseTo(0.0036, 6);
  });
});

describe('token hisoblagichi', () => {
  it('bir savoldagi hamma chaqiruvni yig‘adi', async () => {
    const total = await withLlmMeter(async () => {
      recordLlmUsage({ inputTokens: 100, outputTokens: 10 });
      await Promise.resolve();
      recordLlmUsage({ inputTokens: 50, outputTokens: 5 });
      return currentLlmUsage();
    });
    expect(total).toEqual({
      inputTokens: 150,
      outputTokens: 15,
      cachedInputTokens: 0,
      cacheWriteTokens: 0,
      calls: 2,
    });
  });

  it('qidiruv tokenlari ALOHIDA — javob modeli sarfiga qo‘shilmaydi', async () => {
    const out = await withLlmMeter(async () => {
      recordLlmUsage({ inputTokens: 100, outputTokens: 10 });
      recordEmbedUsage(estimateEmbedTokens(['abcdef', 'abcd']), 'emb-1');
      await Promise.resolve();
      return { llm: currentLlmUsage(), embed: currentEmbedUsage() };
    });
    expect(out.llm).toMatchObject({
      inputTokens: 100,
      outputTokens: 10,
      calls: 1,
    });
    // 6/3 + ceil(4/3) = 2 + 2
    expect(out.embed).toEqual({ tokens: 4, model: 'emb-1' });
  });

  it('kesh tokenlari ham yig‘iladi', async () => {
    const total = await withLlmMeter(async () => {
      await Promise.resolve();
      recordLlmUsage({
        inputTokens: 100,
        outputTokens: 1,
        cachedInputTokens: 80,
      });
      recordLlmUsage({
        inputTokens: 50,
        outputTokens: 1,
        cachedInputTokens: 40,
        cacheWriteTokens: 5,
      });
      return currentLlmUsage();
    });
    expect(total).toMatchObject({
      cachedInputTokens: 120,
      cacheWriteTokens: 5,
    });
  });

  it('hisoblagichsiz — jim', () => {
    recordLlmUsage({ inputTokens: 1, outputTokens: 1 });
    expect(currentLlmUsage()).toBeNull();
  });
});

describe('kunlik chegarani kim qo‘ygan (xabar shunga qarab)', () => {
  const roles = resolveAiRoleLimits({ operator: 15, manager: 50 });
  it('lavozim chegarasi tarifdan kichik — rahbar qo‘ygan (rahbar oshira oladi)', () => {
    expect(personDailyScope(UserRole.OPERATOR, roles, 30)).toBe('role');
  });
  it('lavozim chegarasi tarifdan katta — tarif ushlaydi (Cleanet)', () => {
    expect(personDailyScope(UserRole.MANAGER, roles, 30)).toBe('platform');
  });
  it('rahbarda — faqat tarif; tarif cheklanmagan bo‘lsa — yo‘q', () => {
    expect(personDailyScope(UserRole.COMPANY_ADMIN, roles, 30)).toBe(
      'platform',
    );
    expect(personDailyScope(UserRole.COMPANY_ADMIN, roles, 0)).toBeNull();
  });
  it('lavozimga AI o‘chirilgan — rahbar qarori', () => {
    expect(
      personDailyScope(UserRole.DRIVER, resolveAiRoleLimits({ driver: 0 }), 30),
    ).toBe('role');
  });
});

describe('platformKeyFailureText', () => {
  it('pul tugasa — aniq aytiladi, «o‘zi tiklanadi» deyilmaydi', () => {
    const t = platformKeyFailureText('deepinfra', 'm', 'quota', true);
    expect(t.title).toBe('DeepInfra hisobida pul tugadi');
    expect(t.body).toContain('to‘ldiring');
    expect(t.body).not.toContain('daqiqa');
  });

  it('names the provider, who stopped and where to fix it', () => {
    const t = platformKeyFailureText('gemini', 'gemini-3.6-flash', 'quota');
    expect(t.title).toContain('Gemini');
    expect(t.body).toContain('mijoz boti');
    expect(t.body).toContain('to‘ldiring');
  });

  it('model reason quotes the model; unknown provider keeps its id', () => {
    const t = platformKeyFailureText('qwen', 'x-model', 'model');
    expect(t.title).toContain('qwen');
    expect(t.body).toContain('«x-model»');
    expect(platformKeyFailureText('anthropic', 'm', 'auth').title).toContain(
      'Claude',
    );
  });
});

describe('worksWithoutModel', () => {
  it('chegara tugasa buyruq davom etadi, lavozimga AI berilmagan bo‘lsa — yo‘q', () => {
    expect(worksWithoutModel('user_daily')).toBe(true);
    expect(worksWithoutModel('company_monthly')).toBe(true);
    expect(worksWithoutModel('role_off')).toBe(false);
    expect(worksWithoutModel(undefined)).toBe(false);
  });
});
